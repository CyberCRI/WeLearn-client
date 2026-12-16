import { beforeEach, describe, expect, it, vi } from 'vitest';
import { mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import i18n from '@/localisation/i18n';
import EnvironmentalImpactCard from '../EnvironmentalImpactCard.vue';
import { useEnvironmentalImpactStore } from '@/features/user/stores/environmentalImpact';

const auth = vi.hoisted(() => ({
  isAuthenticated: true,
  tokenParsed: { sub: 'account-1' } as { sub?: string } | undefined
}));
vi.mock('@/stores/auth', () => ({ useAuthStore: () => auth }));
vi.mock('@/stores/featureFlip', () => ({
  useFeatureFlipStore: () => ({ isFeatureEnabled: () => true })
}));
vi.mock('@/api/user', () => ({ getEnvironmentalImpact: vi.fn() }));

const metric = (bounds: { minimum: string; maximum: string } | null, count = 0) => ({
  bounds,
  contributing_run_count: count,
  missing_run_count: 0,
  error_run_count: 0,
  invalid_run_count: 0,
  unavailable_run_count: 0
});

describe('EnvironmentalImpactCard', () => {
  beforeEach(() => {
    auth.isAuthenticated = false;
    auth.tokenParsed = undefined;
    setActivePinia(createPinia());
  });

  it('shows unavailable state', () => {
    const store = useEnvironmentalImpactStore();
    store.impact = {
      status: 'unavailable',
      coverage: null,
      totals: null,
      freshness: 'unavailable',
      partial: null
    };

    const wrapper = mount(EnvironmentalImpactCard, { global: { plugins: [i18n] } });
    expect(wrapper.find('[data-testid="environmental-impact-unavailable"]').exists()).toBe(true);
  });

  it('shows no recorded usage', () => {
    const store = useEnvironmentalImpactStore();
    store.impact = {
      status: 'no_recorded_usage',
      coverage: null,
      totals: null,
      freshness: 'fresh',
      partial: false
    };

    const wrapper = mount(EnvironmentalImpactCard, { global: { plugins: [i18n] } });
    expect(wrapper.find('[data-testid="environmental-impact-empty"]').exists()).toBe(true);
  });

  it('shows exact ranges, stale and partial notices', () => {
    const store = useEnvironmentalImpactStore();
    store.impact = {
      status: 'recorded_usage',
      coverage: {
        coverage_started_at: '2026-11-14T12:00:00Z',
        processed_through: '2026-12-14T11:58:00Z',
        last_success_at: '2026-12-14T12:00:00Z'
      },
      totals: {
        observed_run_count: 4,
        energy_kwh: metric({ minimum: '1E-50', maximum: '2E-50' }, 4),
        gwp_kgco2e: metric({ minimum: '0', maximum: '0' }, 4),
        water_l: metric(null)
      },
      freshness: 'stale',
      partial: true
    };

    const wrapper = mount(EnvironmentalImpactCard, { global: { plugins: [i18n] } });
    expect(wrapper.find('[data-testid="environmental-impact-run-count"]').exists()).toBe(true);
    expect(wrapper.get('[data-testid="environmental-impact-energy"]').text()).toContain('10');
    expect(wrapper.get('[data-testid="environmental-impact-carbon"]').text()).toContain('0');
    expect(wrapper.get('[data-testid="environmental-impact-water"]').text()).toContain('—');
    expect(wrapper.find('[data-testid="environmental-impact-stale"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="environmental-impact-partial"]').exists()).toBe(true);
  });

  it('shows load failure and offers retry', async () => {
    const store = useEnvironmentalImpactStore();
    store.hasLoadError = true;
    const refresh = vi.spyOn(store, 'refresh').mockResolvedValue(null);

    const wrapper = mount(EnvironmentalImpactCard, { global: { plugins: [i18n] } });
    expect(wrapper.find('[data-testid="environmental-impact-error"]').exists()).toBe(true);

    await wrapper.get('[data-testid="environmental-impact-error"] button').trigger('click');
    expect(refresh).toHaveBeenCalledOnce();
  });

  it('shows loading, fresh totals and coverage dates', () => {
    const store = useEnvironmentalImpactStore();
    store.isLoading = true;
    let wrapper = mount(EnvironmentalImpactCard, { global: { plugins: [i18n] } });
    expect(wrapper.text()).toContain('profile.environmentalImpact.title');

    store.isLoading = false;
    store.impact = {
      status: 'recorded_usage',
      coverage: {
        coverage_started_at: '2026-11-14T12:00:00Z',
        processed_through: null,
        last_success_at: null
      },
      totals: {
        observed_run_count: 1,
        energy_kwh: metric({ minimum: '0', maximum: '0' }),
        gwp_kgco2e: metric(null),
        water_l: metric({ minimum: '0.000001', maximum: '0.000001' })
      },
      freshness: 'fresh',
      partial: false
    };
    wrapper = mount(EnvironmentalImpactCard, { global: { plugins: [i18n] } });
    expect(wrapper.find('[data-testid="environmental-impact-stale"]').exists()).toBe(false);
    expect(wrapper.find('[data-testid="environmental-impact-partial"]').exists()).toBe(false);
  });

  it('does not render malformed coverage timestamps', () => {
    const store = useEnvironmentalImpactStore();
    store.impact = {
      status: 'unavailable',
      coverage: {
        coverage_started_at: 'not-a-date',
        processed_through: 'also-not-a-date',
        last_success_at: 'never'
      },
      totals: null,
      freshness: 'unavailable',
      partial: null
    };

    const wrapper = mount(EnvironmentalImpactCard, { global: { plugins: [i18n] } });
    expect(wrapper.find('.impact-coverage dd').exists()).toBe(false);
  });

  it('shows a recorded state safely when totals are not yet available', () => {
    const store = useEnvironmentalImpactStore();
    store.impact = {
      status: 'recorded_usage',
      coverage: null,
      totals: null,
      freshness: 'fresh',
      partial: false
    };

    const wrapper = mount(EnvironmentalImpactCard, { global: { plugins: [i18n] } });
    expect(wrapper.find('[data-testid="environmental-impact-run-count"]').exists()).toBe(false);
    expect(wrapper.find('[data-testid="environmental-impact-stale"]').exists()).toBe(false);
  });
});
