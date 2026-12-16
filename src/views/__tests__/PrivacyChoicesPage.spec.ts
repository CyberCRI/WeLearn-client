import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import PrivacyChoicesPage from '../PrivacyChoicesPage.vue';
import { useConsentStore } from '@/features/user/stores/consent';
import { getConsents, postConsents } from '@/api/user';
import { PRIVACY_POLICY_VERSION } from '@/features/user/utils/privacyPolicy';
import type { Environment } from '@/types';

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

vi.mock('@/utils/env', () => ({
  ENVIRONMENTS: ['dev', 'staging', 'test', 'prod'],
  get ENVIRONMENT_NAME() {
    return env.name;
  }
}));

const state = (granted: boolean) => ({
  granted,
  policy_version: PRIVACY_POLICY_VERSION,
  source: 'workshop' as const,
  created_at: '2026-12-01T09:30:00'
});

const recorded = (isResearchActive = false, research: boolean | null = null) => ({
  research_collection_active: isResearchActive,
  purposes: {
    audience: null,
    replay: null,
    third_party_content: null,
    research: research === null ? null : state(research),
    profile: null
  }
});

const mountPage = async () => {
  const wrapper = mount(PrivacyChoicesPage);
  await flushPromises();
  return wrapper;
};

describe('PrivacyChoicesPage', () => {
  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem('sessionId', JSON.stringify('session-1'));
    setActivePinia(createPinia());
    vi.mocked(getConsents).mockResolvedValue(recorded());
    vi.mocked(postConsents).mockResolvedValue({ data: recorded() } as never);
  });

  afterEach(() => {
    vi.resetAllMocks();
    vi.restoreAllMocks();
  });

  it('shows the banner choice in force, ticked', async () => {
    useConsentStore().choose({ audience: true, replay: false }, 'banner');

    const wrapper = await mountPage();

    const audience = wrapper.get('[data-testid="consent-purpose-audience"] input');
    const replay = wrapper.get('[data-testid="consent-purpose-replay"] input');
    expect((audience.element as HTMLInputElement).checked).toBe(true);
    expect((replay.element as HTMLInputElement).checked).toBe(false);
    expect(wrapper.get('[data-testid="choices-analytics-status"]').text()).toBe(
      'consent.choices.chosenOn'
    );
  });

  it('says when nothing was chosen yet', async () => {
    const wrapper = await mountPage();

    expect(wrapper.get('[data-testid="choices-analytics-status"]').text()).toBe(
      'consent.choices.notChosen'
    );
  });

  it('saves a change as a choice made from the preferences', async () => {
    useConsentStore().choose({ audience: true, replay: true }, 'banner');
    vi.mocked(postConsents).mockClear();
    const wrapper = await mountPage();

    await wrapper.get('[data-testid="consent-purpose-replay"] input').setValue(false);
    await wrapper.get('[data-testid="choices-save"]').trigger('click');
    await flushPromises();

    expect(useConsentStore().consents?.purposes).toEqual({ audience: true, replay: false });
    expect(postConsents).toHaveBeenCalledWith(expect.objectContaining({ source: 'preferences' }));
    expect(wrapper.find('[data-testid="choices-saved"]').exists()).toBe(true);
  });

  it('lists research only while this site collects for a workshop', async () => {
    let wrapper = await mountPage();
    expect(wrapper.find('[data-testid="choices-research"]').exists()).toBe(false);
    // nothing else is kept by the api alone: no empty card
    expect(wrapper.findAll('.choices-card')).toHaveLength(1);

    vi.mocked(getConsents).mockResolvedValue(recorded(true, true));
    wrapper = await mountPage();

    expect(wrapper.find('[data-testid="choices-research"]').exists()).toBe(true);
    expect(wrapper.get('[data-testid="choices-research-toggle"]').text()).toBe(
      'consent.choices.withdraw'
    );
  });

  it('withdraws research', async () => {
    vi.mocked(getConsents).mockResolvedValue(recorded(true, true));
    vi.mocked(postConsents).mockResolvedValue({ data: recorded(true, false) } as never);
    const wrapper = await mountPage();

    await wrapper.get('[data-testid="choices-research-toggle"]').trigger('click');
    await flushPromises();

    expect(postConsents).toHaveBeenCalledWith(
      expect.objectContaining({ choices: [{ purpose: 'research', granted: false }] })
    );
    expect(wrapper.get('[data-testid="choices-research-toggle"]').text()).toBe(
      'consent.choices.allow'
    );
  });

  it('says when the choice could not be recorded', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.mocked(getConsents).mockResolvedValue(recorded(true));
    vi.mocked(postConsents).mockRejectedValue(new Error('down'));
    const wrapper = await mountPage();

    await wrapper.get('[data-testid="choices-research-toggle"]').trigger('click');
    await flushPromises();

    expect(wrapper.text()).toContain('consent.choices.recordError');
  });

  it('says when the API choices can not be loaded', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    // an answer from the api: an error without one counts as rate limited, and is tried again
    vi.mocked(getConsents).mockRejectedValue({ response: { status: 500 } });

    const wrapper = await mountPage();

    expect(wrapper.find('[data-testid="choices-load-error"]').exists()).toBe(true);
  });
});
