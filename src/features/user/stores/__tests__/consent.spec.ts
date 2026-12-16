import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { useConsentStore } from '../consent';
import { grantAnalyticsConsent, revokeAnalyticsConsent } from '@/utils/analytics';
import { getConsents, postConsents } from '@/api/user';
import { PRIVACY_POLICY_VERSION } from '@/features/user/utils/privacyPolicy';
import type { DeviceConsents, Environment } from '@/types';
import { turnFeatureOff } from '@/__tests__/turnFeatureOff';

vi.mock('@/utils/analytics', () => ({
  grantAnalyticsConsent: vi.fn(),
  revokeAnalyticsConsent: vi.fn()
}));

vi.mock('@/api/user', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/api/user')>()),
  getConsents: vi.fn(),
  postConsents: vi.fn()
}));

const env = vi.hoisted(() => ({ name: 'dev' as Environment }));

// the analytics feature flag is on in dev only
vi.mock('@/utils/env', () => ({
  ENVIRONMENTS: ['dev', 'staging', 'test', 'prod'],
  get ENVIRONMENT_NAME() {
    return env.name;
  }
}));

const DAY_MS = 86_400_000;
const daysAgo = (days: number) => new Date(Date.now() - days * DAY_MS).toISOString();

const deviceConsents = (overrides: Partial<DeviceConsents> = {}): DeviceConsents => ({
  purposes: { audience: true, replay: false },
  policyVersion: PRIVACY_POLICY_VERSION,
  date: daysAgo(1),
  source: 'banner',
  isPending: false,
  ...overrides
});

const storeOnDevice = (consents: DeviceConsents) =>
  localStorage.setItem('consents', JSON.stringify(consents));
const storedOnDevice = (): DeviceConsents | null =>
  JSON.parse(localStorage.getItem('consents') || 'null');

// what GET /user/consents answers; dates in utc without a time zone, as the API writes them
const recorded = (
  audience: { granted: boolean; created_at: string } | null,
  replay: boolean | null = null
) => {
  const state = (granted: boolean, createdAt: string) => ({
    granted,
    policy_version: PRIVACY_POLICY_VERSION,
    source: 'banner' as const,
    created_at: createdAt
  });
  return {
    research_collection_active: false,
    purposes: {
      audience: audience && state(audience.granted, audience.created_at),
      replay: audience && replay !== null ? state(replay, audience.created_at) : null,
      third_party_content: null,
      research: null,
      profile: null
    }
  };
};
const apiDate = (iso: string) => iso.replace(/Z$/, '');
// an error the API answered: not retried
const serverError = () => ({ response: { status: 500 } });
// what axios throws for the api ingress's 429, which has no cors header: no response
const rateLimited = () => new Error('Network Error');

// runs an action with the wait before its retry run out
const withRetry = async <T>(action: () => Promise<T>): Promise<T> => {
  vi.useFakeTimers();
  try {
    const running = action();
    await vi.runAllTimersAsync();
    return await running;
  } finally {
    vi.useRealTimers();
  }
};

describe('consent store', () => {
  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem('sessionId', JSON.stringify('session-1'));
    env.name = 'dev';
    setActivePinia(createPinia());
    vi.mocked(postConsents).mockResolvedValue({ data: recorded(null) } as never);
  });

  afterEach(() => {
    vi.resetAllMocks();
    vi.restoreAllMocks();
  });

  describe('asking', () => {
    it('asks when no choice is stored', () => {
      expect(useConsentStore().shouldAsk).toBe(true);
    });

    it('never asks when the analytics feature is off', () => {
      turnFeatureOff('analytics');

      expect(useConsentStore().shouldAsk).toBe(false);
    });

    it('restores a recent choice', () => {
      storeOnDevice(deviceConsents());

      const store = useConsentStore();

      expect(store.shouldAsk).toBe(false);
      expect(store.consents?.purposes).toEqual({ audience: true, replay: false });
    });

    it('asks again after six months', () => {
      storeOnDevice(deviceConsents({ date: daysAgo(200) }));

      expect(useConsentStore().shouldAsk).toBe(true);
    });

    it('asks again when the policy changed', () => {
      storeOnDevice(deviceConsents({ policyVersion: '0.9' }));

      expect(useConsentStore().shouldAsk).toBe(true);
    });
  });

  describe('apply', () => {
    it('opts out when there is no valid choice', () => {
      useConsentStore().apply();

      expect(revokeAnalyticsConsent).toHaveBeenCalled();
      expect(grantAnalyticsConsent).not.toHaveBeenCalled();
    });

    it('passes the replay choice on to mixpanel', () => {
      storeOnDevice(deviceConsents({ purposes: { audience: true, replay: true } }));

      useConsentStore().apply();

      expect(grantAnalyticsConsent).toHaveBeenCalledWith({ language: 'fr' }, { replay: true });
    });
  });

  describe('choose', () => {
    it('keeps the choice with the policy version, applies it and records it', async () => {
      const store = useConsentStore();

      store.choose({ audience: true, replay: true }, 'banner');
      await flushPromises();

      expect(storedOnDevice()).toMatchObject({
        purposes: { audience: true, replay: true },
        policyVersion: PRIVACY_POLICY_VERSION,
        source: 'banner',
        isPending: false
      });
      expect(store.shouldAsk).toBe(false);
      expect(grantAnalyticsConsent).toHaveBeenCalledWith({ language: 'fr' }, { replay: true });
      expect(postConsents).toHaveBeenCalledWith({
        choices: [
          { purpose: 'audience', granted: true },
          { purpose: 'replay', granted: true }
        ],
        policy_version: PRIVACY_POLICY_VERSION,
        source: 'banner'
      });
    });

    it('records a refusal too', () => {
      useConsentStore().choose({ audience: false, replay: false }, 'preferences');

      expect(revokeAnalyticsConsent).toHaveBeenCalled();
      expect(postConsents).toHaveBeenCalledWith(
        expect.objectContaining({
          choices: [
            { purpose: 'audience', granted: false },
            { purpose: 'replay', granted: false }
          ],
          source: 'preferences'
        })
      );
    });

    it('never keeps replay without audience', () => {
      const store = useConsentStore();

      store.choose({ audience: false, replay: true }, 'banner');

      expect(store.consents?.purposes).toEqual({ audience: false, replay: false });
    });

    it('keeps the choice pending when the API fails', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {});
      vi.mocked(postConsents).mockRejectedValue(new Error('offline'));

      useConsentStore().choose({ audience: true, replay: false }, 'banner');
      await flushPromises();

      expect(console.error).toHaveBeenCalled();
      expect(storedOnDevice()?.isPending).toBe(true);
    });

    it('waits for the session before sending', () => {
      localStorage.removeItem('sessionId');

      useConsentStore().choose({ audience: true, replay: false }, 'banner');

      expect(postConsents).not.toHaveBeenCalled();
      expect(storedOnDevice()?.isPending).toBe(true);
    });

    it('leaves a newer choice made meanwhile pending', async () => {
      let answer: (value: unknown) => void = () => {};
      vi.mocked(postConsents).mockReturnValueOnce(
        new Promise((resolve) => (answer = resolve)) as never
      );
      const store = useConsentStore();
      store.choose({ audience: true, replay: false }, 'banner');
      localStorage.removeItem('sessionId');
      store.choose({ audience: false, replay: false }, 'preferences');

      answer({ data: recorded(null) });
      await flushPromises();

      expect(store.recorded).toEqual(recorded(null));
      expect(storedOnDevice()).toMatchObject({
        purposes: { audience: false, replay: false },
        isPending: true
      });
    });
  });

  describe('syncWithApi', () => {
    it('does nothing where the analytics feature is off', async () => {
      turnFeatureOff('analytics');

      await useConsentStore().syncWithApi();

      expect(getConsents).not.toHaveBeenCalled();
    });

    it('sends a pending choice first', async () => {
      storeOnDevice(deviceConsents({ isPending: true }));

      await useConsentStore().syncWithApi();

      expect(postConsents).toHaveBeenCalledOnce();
      expect(getConsents).not.toHaveBeenCalled();
      expect(storedOnDevice()?.isPending).toBe(false);
    });

    it('sends the choice of this device when the API has none for the user', async () => {
      storeOnDevice(deviceConsents());
      vi.mocked(getConsents).mockResolvedValue(recorded(null));

      await useConsentStore().syncWithApi();

      expect(postConsents).toHaveBeenCalledWith(
        expect.objectContaining({
          choices: [
            { purpose: 'audience', granted: true },
            { purpose: 'replay', granted: false }
          ]
        })
      );
      expect(storedOnDevice()?.isPending).toBe(false);
    });

    it('takes a newer choice made on another device', async () => {
      storeOnDevice(deviceConsents({ date: daysAgo(3) }));
      const createdAt = daysAgo(1);
      vi.mocked(getConsents).mockResolvedValue(
        recorded({ granted: true, created_at: apiDate(createdAt) }, true)
      );
      const store = useConsentStore();

      await store.syncWithApi();

      expect(store.consents).toEqual({
        purposes: { audience: true, replay: true },
        policyVersion: PRIVACY_POLICY_VERSION,
        date: createdAt,
        source: 'banner',
        isPending: false
      });
      expect(grantAnalyticsConsent).toHaveBeenCalledWith({ language: 'fr' }, { replay: true });
      expect(postConsents).not.toHaveBeenCalled();
    });

    it('fills a device without a choice from the API', async () => {
      vi.mocked(getConsents).mockResolvedValue(
        recorded({ granted: false, created_at: apiDate(daysAgo(1)) }, false)
      );
      const store = useConsentStore();

      await store.syncWithApi();

      expect(store.shouldAsk).toBe(false);
      expect(revokeAnalyticsConsent).toHaveBeenCalled();
    });

    it('sends the choice of this device when it is newer than the API one', async () => {
      storeOnDevice(deviceConsents({ purposes: { audience: false, replay: false } }));
      vi.mocked(getConsents).mockResolvedValue(
        recorded({ granted: true, created_at: apiDate(daysAgo(5)) }, false)
      );

      await useConsentStore().syncWithApi();

      expect(postConsents).toHaveBeenCalledOnce();
    });

    it('does nothing when both say the same, whatever the dates', async () => {
      storeOnDevice(deviceConsents({ date: daysAgo(1) }));
      vi.mocked(getConsents).mockResolvedValue(
        recorded({ granted: true, created_at: apiDate(daysAgo(3)) }, false)
      );

      await useConsentStore().syncWithApi();

      expect(postConsents).not.toHaveBeenCalled();
      expect(grantAnalyticsConsent).not.toHaveBeenCalled();
    });

    it('ignores an API choice made against another policy, so the banner asks again', async () => {
      vi.mocked(getConsents).mockResolvedValue({
        ...recorded(null),
        purposes: {
          ...recorded(null).purposes,
          audience: {
            granted: true,
            policy_version: '0.9',
            source: 'banner',
            created_at: apiDate(daysAgo(1))
          }
        }
      });
      const store = useConsentStore();

      await store.syncWithApi();

      expect(store.shouldAsk).toBe(true);
    });

    it('keeps the device choice when the API can not be read', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {});
      storeOnDevice(deviceConsents());
      vi.mocked(getConsents).mockRejectedValue(serverError());
      const store = useConsentStore();

      await store.syncWithApi();

      expect(store.consents?.purposes).toEqual({ audience: true, replay: false });
      expect(console.error).toHaveBeenCalled();
    });

    it('reads the API once more when the boot burst was rate limited', async () => {
      const createdAt = daysAgo(1);
      vi.mocked(getConsents)
        .mockRejectedValueOnce(rateLimited())
        .mockResolvedValue(recorded({ granted: true, created_at: apiDate(createdAt) }, true));
      const store = useConsentStore();

      await withRetry(() => store.syncWithApi());

      expect(getConsents).toHaveBeenCalledTimes(2);
      expect(store.consents?.purposes).toEqual({ audience: true, replay: true });
    });

    it('keeps the device choice when the retry is rate limited too', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {});
      storeOnDevice(deviceConsents());
      vi.mocked(getConsents).mockRejectedValue(rateLimited());
      const store = useConsentStore();

      await withRetry(() => store.syncWithApi());

      expect(getConsents).toHaveBeenCalledTimes(2);
      expect(store.consents?.purposes).toEqual({ audience: true, replay: false });
      expect(console.error).toHaveBeenCalled();
    });
  });

  describe('recorded purposes', () => {
    it('loads what the API keeps', async () => {
      vi.mocked(getConsents).mockResolvedValue(recorded(null));
      const store = useConsentStore();

      expect(await store.loadRecorded()).toBe(true);

      expect(store.recorded).toEqual(recorded(null));
    });

    it('reads what the API keeps once more after a rate limit', async () => {
      vi.mocked(getConsents).mockRejectedValueOnce(rateLimited()).mockResolvedValue(recorded(null));
      const store = useConsentStore();

      expect(await withRetry(() => store.loadRecorded())).toBe(true);

      expect(getConsents).toHaveBeenCalledTimes(2);
    });

    it('says so when the API can not be read', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {});
      vi.mocked(getConsents).mockRejectedValue(serverError());

      expect(await useConsentStore().loadRecorded()).toBe(false);
    });

    it('records a purpose kept by the API only, from the choices page', async () => {
      const store = useConsentStore();

      expect(await store.record('research', false)).toBe(true);

      expect(postConsents).toHaveBeenCalledWith({
        choices: [{ purpose: 'research', granted: false }],
        policy_version: PRIVACY_POLICY_VERSION,
        source: 'preferences'
      });
      expect(store.recorded).toEqual(recorded(null));
    });

    it('says so when the purpose could not be recorded', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {});
      vi.mocked(postConsents).mockRejectedValue(new Error('down'));

      expect(await useConsentStore().record('research', true)).toBe(false);
    });
  });
});
