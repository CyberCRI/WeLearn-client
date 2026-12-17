import { describe, it, expect, beforeEach, vi } from 'vitest';
import { mount } from '@vue/test-utils';
import QandAVue from '@/views/QandA.vue';
import { createPinia, setActivePinia } from 'pinia';
import { CHAT_STATUS, useChatStore } from '@/features/chat/stores/chat';
import { useChatHistoryStore } from '@/features/chat/stores/chatHistory';
import { useFeatureFlipStore } from '@/stores/featureFlip';
import { turnFeatureOff } from '@/__tests__/turnFeatureOff';

describe('QandA', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
  });

  it('renders properly', () => {
    vi.spyOn(useChatHistoryStore(), 'fetchThreads').mockResolvedValue();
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

  it('does not load it where it is off', () => {
    turnFeatureOff('chatHistory');
    const fetchThreads = vi.spyOn(useChatHistoryStore(), 'fetchThreads').mockResolvedValue();

    mount(QandAVue);

    expect(fetchThreads).not.toHaveBeenCalled();
  });
});

describe('QandA sources panel', () => {
  const doc = (url: string) => ({
    id: url,
    payload: {
      document_id: url,
      document_url: url,
      document_title: url,
      document_corpus: 'openalex',
      document_sdg: [],
      document_details: { authors: [] }
    }
  });

  beforeEach(() => {
    setActivePinia(createPinia());
    vi.spyOn(useChatHistoryStore(), 'fetchThreads').mockResolvedValue();
  });

  const mountWithAnswer = (content: string) => {
    const store = useChatStore();
    vi.spyOn(store, 'initializeChat').mockResolvedValue();
    store.sourcesList = ['https://a.org', 'https://b.org', 'https://c.org'].map(
      doc
    ) as unknown as typeof store.sourcesList;
    store.chatMessagesList = [
      { role: 'user', content: 'q' },
      { role: 'assistant', content }
    ];
    store.chatStatus = CHAT_STATUS.DONE;
    return {
      store,
      wrapper: mount(QandAVue, { global: { stubs: { ChatComponent: true } } })
    };
  };
  const listedUrls = (wrapper: ReturnType<typeof mount>) =>
    wrapper.findAll('[data-source-url]').map((row) => row.attributes('data-source-url'));

  it('lists only the documents the answer cites, with its numbers', () => {
    const { wrapper } = mountWithAnswer(
      'x [[Doc 3]](https://c.org) y [[Doc 1]](https://a.org) z [[Doc 3]](https://c.org)'
    );
    expect(listedUrls(wrapper)).toEqual(['https://a.org', 'https://c.org']);
    expect(wrapper.findAll('[data-source-url] .number').map((n) => n.text())).toEqual(['1', '3']);
    expect(wrapper.find('[data-testid="nothing-cited"]').exists()).toBe(false);
  });

  it('gives the sources panel the id of the last answer, sent with a clicked source', async () => {
    const { store, wrapper } = mountWithAnswer('x [[Doc 1]](https://a.org)');
    store.lastMessageId = 'message-1';
    await wrapper.vm.$nextTick();

    expect(wrapper.findComponent({ name: 'SourcesListComponent' }).props('messageId')).toBe(
      'message-1'
    );
  });

  it('says so when the answer cites nothing', () => {
    const { wrapper } = mountWithAnswer('An answer without a source.');
    expect(listedUrls(wrapper)).toEqual([]);
    expect(wrapper.find('[data-testid="nothing-cited"]').text()).toBe('citation.noneCited');
  });

  it('opens the closed panel when a citation asks for a source', async () => {
    const { store, wrapper } = mountWithAnswer('x [[Doc 1]](https://a.org)');
    await wrapper.find('.sidebar-toggle').trigger('click');
    expect(wrapper.find('.sidebar-toggle').attributes('aria-expanded')).toBe('false');

    store.focusSource('https://a.org');
    await wrapper.vm.$nextTick();
    expect(wrapper.find('.sidebar-toggle').attributes('aria-expanded')).toBe('true');
  });
});
