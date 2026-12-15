import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { useEnvironmentalImpactStore } from '../environmentalImpact';

const auth = vi.hoisted(() => ({
  isAuthenticated: true,
  tokenParsed: { sub: 'account-1' } as { sub?: string } | undefined
}));
vi.mock('@/stores/auth', () => ({ useAuthStore: () => auth }));

const fetchMocks = vi.hoisted(() => ({ getEnvironmentalImpact: vi.fn() }));
vi.mock('@/utils/fetch', () => ({
  getEnvironmentalImpact: fetchMocks.getEnvironmentalImpact
}));
const featureFlip = vi.hoisted(() => ({
  isFeatureEnabled: vi.fn(() => true)
}));
vi.mock('@/stores/featureFlip', () => ({ useFeatureFlipStore: () => featureFlip }));

const recorded = (runs: number) =>
  ({
    status: 'recorded_usage',
    coverage: null,
    totals: {
      observed_run_count: runs,
      energy_kwh: {
        bounds: null,
        contributing_run_count: 0,
        missing_run_count: 0,
        error_run_count: runs,
        invalid_run_count: 0,
        unavailable_run_count: runs
      },
      gwp_kgco2e: {
        bounds: null,
        contributing_run_count: 0,
        missing_run_count: 0,
        error_run_count: runs,
        invalid_run_count: 0,
        unavailable_run_count: runs
      },
      water_l: {
        bounds: null,
        contributing_run_count: 0,
        missing_run_count: 0,
        error_run_count: runs,
        invalid_run_count: 0,
        unavailable_run_count: runs
      }
    },
    freshness: 'fresh',
    partial: true
  }) as const;

describe('environmental impact store', () => {
  beforeEach(() => {
    auth.isAuthenticated = true;
    auth.tokenParsed = { sub: 'account-1' };
    featureFlip.isFeatureEnabled.mockReturnValue(true);
    setActivePinia(createPinia());
  });

  afterEach(() => {
    vi.resetAllMocks();
  });

  it('loads only for an authenticated account', async () => {
    fetchMocks.getEnvironmentalImpact.mockResolvedValue(recorded(3));

    const store = useEnvironmentalImpactStore();
    await store.refresh();

    expect(store.impact).toEqual(recorded(3));
    expect(store.isLoading).toBe(false);
    expect(store.hasLoadError).toBe(false);
  });

  it('does not call the API for a guest and clears old data', async () => {
    fetchMocks.getEnvironmentalImpact.mockResolvedValue(recorded(3));
    const store = useEnvironmentalImpactStore();
    await store.refresh();
    auth.isAuthenticated = false;
    auth.tokenParsed = undefined;
    const callsBeforeGuest = fetchMocks.getEnvironmentalImpact.mock.calls.length;

    await store.refresh();

    expect(fetchMocks.getEnvironmentalImpact).toHaveBeenCalledTimes(callsBeforeGuest);
    expect(store.impact).toBeNull();
  });

  it('clears old data when an authenticated account has no subject claim', async () => {
    auth.isAuthenticated = true;
    auth.tokenParsed = {};
    const store = useEnvironmentalImpactStore();
    store.impact = recorded(2);

    await store.refresh();

    expect(fetchMocks.getEnvironmentalImpact).not.toHaveBeenCalled();
    expect(store.impact).toBeNull();
  });

  it('does not call the API while the frontend feature is off', async () => {
    featureFlip.isFeatureEnabled.mockReturnValue(false);
    const store = useEnvironmentalImpactStore();

    await store.refresh();

    expect(fetchMocks.getEnvironmentalImpact).not.toHaveBeenCalled();
    expect(store.impact).toBeNull();
  });

  it('cancels the old account request and ignores its result', async () => {
    let resolveFirst!: (value: unknown) => void;
    let firstSignal!: AbortSignal;
    fetchMocks.getEnvironmentalImpact
      .mockImplementationOnce(
        (_config: { signal: AbortSignal }) =>
          new Promise((resolve) => {
            resolveFirst = resolve;
            firstSignal = _config.signal;
          })
      )
      .mockResolvedValue(recorded(7));
    const store = useEnvironmentalImpactStore();
    const first = store.refresh();

    auth.tokenParsed = { sub: 'account-2' };
    const second = store.refresh();
    resolveFirst(recorded(3));
    await first;
    await second;

    expect(firstSignal.aborted).toBe(true);
    expect(store.impact).toEqual(recorded(7));
  });

  it('logs out-style clearing aborts and empties the request', async () => {
    let resolveRequest!: (value: unknown) => void;
    let signal!: AbortSignal;
    fetchMocks.getEnvironmentalImpact.mockImplementation(
      (config: { signal: AbortSignal }) =>
        new Promise((resolve) => {
          signal = config.signal;
          resolveRequest = resolve;
        })
    );
    const store = useEnvironmentalImpactStore();
    const loading = store.refresh();

    store.$reset();
    resolveRequest(recorded(9));
    await loading;

    expect(signal.aborted).toBe(true);
    expect(store.impact).toBeNull();
    expect(store.isLoading).toBe(false);
  });

  it('keeps an API error code and exposes load failure', async () => {
    fetchMocks.getEnvironmentalImpact.mockRejectedValue({
      response: { status: 503, data: { detail: { code: 'ENVIRONMENTAL_IMPACT_UNAVAILABLE' } } }
    });
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const store = useEnvironmentalImpactStore();

    await store.refresh();

    expect(store.impact).toBeNull();
    expect(store.hasLoadError).toBe(true);
    expect(store.errorCode).toBe('ENVIRONMENTAL_IMPACT_UNAVAILABLE');
  });
});
