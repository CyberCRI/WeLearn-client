import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount, RouterLinkStub } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import ConsentBanner from '../ConsentBanner.vue';
import { useConsentStore } from '@/features/user/stores/consent';
import { grantAnalyticsConsent, revokeAnalyticsConsent } from '@/utils/analytics';
import { postConsents } from '@/api/user';
import { PRIVACY_POLICY_VERSION } from '@/features/user/utils/privacyPolicy';
import type { Environment } from '@/types';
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

const mountBanner = () =>
  mount(ConsentBanner, { global: { stubs: { RouterLink: RouterLinkStub } } });

const tick = (wrapper: ReturnType<typeof mountBanner>, purpose: string) =>
  wrapper.get(`[data-testid="consent-purpose-${purpose}"] input`).setValue(true);

describe('ConsentBanner', () => {
  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem('sessionId', JSON.stringify('session-1'));
    env.name = 'dev';
    setActivePinia(createPinia());
    vi.mocked(postConsents).mockResolvedValue({ data: {} } as never);
  });

  afterEach(() => {
    vi.resetAllMocks();
  });

  it('shows refuse all, discreet, next to accept all until a choice is made', () => {
    const wrapper = mountBanner();

    expect(wrapper.find('[data-testid="consent-banner"]').exists()).toBe(true);
    expect(wrapper.get('[data-testid="consent-refuse"]').classes()).toContain('is-outlined');
    expect(wrapper.get('[data-testid="consent-accept"]').classes()).not.toContain('is-outlined');
    expect(wrapper.findComponent(RouterLinkStub).props('to')).toBe('/terms');
  });

  it('never shows when the analytics feature is off', () => {
    turnFeatureOff('analytics');

    expect(mountBanner().find('[data-testid="consent-banner"]').exists()).toBe(false);
  });

  it('is hidden when a current choice is stored', () => {
    localStorage.setItem(
      'consents',
      JSON.stringify({
        purposes: { audience: false, replay: false },
        policyVersion: PRIVACY_POLICY_VERSION,
        date: new Date().toISOString(),
        source: 'banner',
        isPending: false
      })
    );

    expect(mountBanner().find('[data-testid="consent-banner"]').exists()).toBe(false);
  });

  it('grants both purposes and records them on accept all', async () => {
    const wrapper = mountBanner();

    await wrapper.get('[data-testid="consent-accept"]').trigger('click');

    expect(grantAnalyticsConsent).toHaveBeenCalledWith(expect.any(Object), { replay: true });
    expect(postConsents).toHaveBeenCalledWith(
      expect.objectContaining({
        choices: [
          { purpose: 'audience', granted: true },
          { purpose: 'replay', granted: true }
        ],
        source: 'banner'
      })
    );
    expect(wrapper.find('[data-testid="consent-banner"]').exists()).toBe(false);
  });

  it('opts out and records the refusal on refuse all', async () => {
    const wrapper = mountBanner();

    await wrapper.get('[data-testid="consent-refuse"]').trigger('click');

    expect(revokeAnalyticsConsent).toHaveBeenCalled();
    expect(useConsentStore().consents?.purposes).toEqual({ audience: false, replay: false });
    expect(postConsents).toHaveBeenCalled();
    expect(wrapper.find('[data-testid="consent-banner"]').exists()).toBe(false);
  });

  describe('customize', () => {
    it('lists the purposes unticked, replay waiting for audience', async () => {
      const wrapper = mountBanner();
      expect(wrapper.find('[data-testid="consent-purpose-audience"]').exists()).toBe(false);

      await wrapper.get('[data-testid="consent-customize"]').trigger('click');

      const audience = wrapper.get('[data-testid="consent-purpose-audience"] input');
      const replay = wrapper.get('[data-testid="consent-purpose-replay"] input');
      expect((audience.element as HTMLInputElement).checked).toBe(false);
      expect((replay.element as HTMLInputElement).checked).toBe(false);
      expect(replay.attributes()).toHaveProperty('disabled');
    });

    it('saves audience without replay', async () => {
      const wrapper = mountBanner();
      await wrapper.get('[data-testid="consent-customize"]').trigger('click');

      await tick(wrapper, 'audience');
      await wrapper.get('[data-testid="consent-save"]').trigger('click');

      expect(grantAnalyticsConsent).toHaveBeenCalledWith(expect.any(Object), { replay: false });
      expect(useConsentStore().consents?.purposes).toEqual({ audience: true, replay: false });
    });

    it('drops replay when audience is unticked', async () => {
      const wrapper = mountBanner();
      await wrapper.get('[data-testid="consent-customize"]').trigger('click');
      await tick(wrapper, 'audience');
      await tick(wrapper, 'replay');

      await wrapper.get('[data-testid="consent-purpose-audience"] input').setValue(false);
      await wrapper.get('[data-testid="consent-save"]').trigger('click');
      await flushPromises();

      expect(useConsentStore().consents?.purposes).toEqual({ audience: false, replay: false });
      expect(revokeAnalyticsConsent).toHaveBeenCalled();
    });

    it('saves nothing ticked as a refusal', async () => {
      const wrapper = mountBanner();
      await wrapper.get('[data-testid="consent-customize"]').trigger('click');

      await wrapper.get('[data-testid="consent-save"]').trigger('click');

      expect(useConsentStore().consents?.purposes).toEqual({ audience: false, replay: false });
      expect(wrapper.find('[data-testid="consent-banner"]').exists()).toBe(false);
    });
  });
});
