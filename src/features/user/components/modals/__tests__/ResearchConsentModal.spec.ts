import { beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import ResearchConsentModal from '../ResearchConsentModal.vue';
import { useResearchInviteStore } from '@/features/user/stores/researchInvite';

const askingStore = () => {
  const store = useResearchInviteStore();
  store.status = 'asking';
  store.invite = {
    eligible: true,
    answered: false,
    label: 'TEDS 2026-27',
    identity_providers: ['CY-Cergy'],
    reason: null
  };
  return store;
};

describe('ResearchConsentModal', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    localStorage.clear();
  });

  it('is hidden until a participant is asked', async () => {
    const wrapper = mount(ResearchConsentModal);
    expect(wrapper.find('[data-testid="research-consent"]').exists()).toBe(false);

    askingStore();
    await flushPromises();

    const text = wrapper.text();
    expect(text).toContain('researchInvite.consent.title');
    expect(text).toContain('researchInvite.page.group');
    expect(text).toContain('researchInvite.consent.kept');
    expect(text).toContain('researchInvite.consent.choice');
  });

  it.each([
    ['research-accept', true],
    ['research-refuse', false]
  ])('sends the answer of %s', async (testId, granted) => {
    const store = askingStore();
    const answer = vi.spyOn(store, 'answer').mockResolvedValue(true);
    const wrapper = mount(ResearchConsentModal);

    await wrapper.get(`[data-testid="${testId}"]`).trigger('click');

    expect(answer).toHaveBeenCalledWith(granted);
  });

  it('gives both answers the same weight, and no way to skip them', () => {
    askingStore();
    const wrapper = mount(ResearchConsentModal);

    const accept = wrapper.get('[data-testid="research-accept"]');
    const refuse = wrapper.get('[data-testid="research-refuse"]');
    expect(accept.classes()).toEqual(refuse.classes());
    expect(wrapper.find('[aria-label="close"]').exists()).toBe(false);
  });

  it('says when the answer was not recorded, and waits while it is sent', async () => {
    const store = askingStore();
    const wrapper = mount(ResearchConsentModal);

    store.hasSendError = true;
    store.isSending = true;
    await flushPromises();

    expect(wrapper.text()).toContain('researchInvite.consent.sendError');
    expect(wrapper.get('[data-testid="research-accept"]').attributes('disabled')).toBeDefined();
    expect(wrapper.get('[data-testid="research-refuse"]').attributes('disabled')).toBeDefined();
  });
});
