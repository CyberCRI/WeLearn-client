import { beforeEach, describe, expect, it } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import ResearchInviteNotice from '../ResearchInviteNotice.vue';
import CloseButton from '@/components/CloseButton.vue';
import { useResearchInviteStore } from '@/features/user/stores/researchInvite';

describe('ResearchInviteNotice', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    localStorage.clear();
  });

  it('says once that the study link is no longer valid, until it is closed', async () => {
    const wrapper = mount(ResearchInviteNotice);
    expect(wrapper.find('[data-testid="research-invite-ended"]').exists()).toBe(false);

    const store = useResearchInviteStore();
    store.isEndedNoticeOpen = true;
    await flushPromises();

    const notice = wrapper.get('[data-testid="research-invite-ended"]');
    expect(notice.attributes('role')).toBe('status');
    expect(notice.text()).toContain('researchInvite.ended.title');
    expect(notice.text()).toContain('researchInvite.ended.description');

    await wrapper.findComponent(CloseButton).trigger('click');
    expect(store.isEndedNoticeOpen).toBe(false);
    expect(wrapper.find('[data-testid="research-invite-ended"]').exists()).toBe(false);
  });
});
