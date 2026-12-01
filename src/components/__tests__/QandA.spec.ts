import { describe, it, expect, beforeEach, vi } from 'vitest';
import { mount } from '@vue/test-utils';
import QandAVue from '@/views/QandA.vue';
import { createPinia, setActivePinia } from 'pinia';
import { useChatStore } from '@/stores/chat';
import { useChatHistoryStore } from '@/stores/chatHistory';
import { useFeatureFlipStore } from '@/stores/featureFlip';

describe('QandA', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
  });

  it('renders properly', () => {
    const wrapper = mount(QandAVue);
    expect(wrapper.element).toMatchSnapshot();
  });

  it('should render the reformulated query', () => {
    const chatStore = useChatStore();
    chatStore.setReformulatedQuery('I am the reformulated query');

    const wrapper = mount(QandAVue);

    expect(wrapper.text()).toContain('I am the reformulated query');
  });

  it('loads the chat history where it is on', () => {
    const flags = useFeatureFlipStore();
    vi.spyOn(flags, 'isFeatureEnabled').mockImplementation((feature) => feature === 'chatHistory');
    const fetchThreads = vi.spyOn(useChatHistoryStore(), 'fetchThreads').mockResolvedValue();

    mount(QandAVue);

    expect(fetchThreads).toHaveBeenCalledTimes(1);
  });

  it('does not load it elsewhere', () => {
    const fetchThreads = vi.spyOn(useChatHistoryStore(), 'fetchThreads').mockResolvedValue();

    mount(QandAVue);

    expect(fetchThreads).not.toHaveBeenCalled();
  });
});
