import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import ChatComponent from '@/features/chat/components/ChatComponent.vue';
import ChatInput from '@/features/chat/components/ChatInput.vue';
import ChatEmptyContent from '@/features/chat/components/ChatEmptyContent.vue';
import ChatBubble from '@/features/chat/components/ChatBubble.vue';
import { useChatStore, CHAT_STATUS } from '@/features/chat/stores/chat';
import { useChatHistoryStore } from '@/features/chat/stores/chatHistory';
import { useFeatureFlipStore } from '@/stores/featureFlip';
import { useMetricsStore } from '@/stores/metrics';
import { track } from '@/utils/analytics';
import { turnFeatureOff } from '@/__tests__/turnFeatureOff';

vi.mock('@/utils/analytics', () => ({ track: vi.fn() }));

const mountChat = () =>
  mount(ChatComponent, { global: { stubs: { ChatInput: true, ChatBubble: true } } });

describe('ChatComponent', () => {
  beforeEach(() => {
    localStorage.clear();
    setActivePinia(createPinia());
  });

  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('says the answers are written by an AI', () => {
    const wrapper = mountChat();
    expect(wrapper.find('[data-testid="ai-generated-notice"]').text()).toBe('aiNotice.chat');
  });

  it('says a chat is loading until its history is in', async () => {
    const store = useChatStore();
    store.chatStatus = CHAT_STATUS.LOADING_THREAD;
    const wrapper = mountChat();

    expect(wrapper.find('[data-testid="chat-loading-thread"]').text()).toContain('loadingChat');
    expect(wrapper.findComponent(ChatEmptyContent).exists()).toBe(false);
    expect(wrapper.find('.queues-wrapper').exists()).toBe(false);
    // centred like the empty chat, not at the top under the toolbar
    expect(wrapper.find('.chat-area-wrapper').classes()).toContain('empty-chat');

    // the history is in, the sources still on their way: they load in the sources list
    store.chatMessagesList = [{ role: 'user', content: 'hi' }];
    store.chatStatus = CHAT_STATUS.DONE;
    store.isLoadingSources = true;
    await wrapper.vm.$nextTick();
    expect(wrapper.find('[data-testid="chat-loading-thread"]').exists()).toBe(false);
    expect(wrapper.find('.chat-area-wrapper').classes()).not.toContain('empty-chat');
  });

  it('gives each answer the count of citations removed from it', () => {
    const store = useChatStore();
    store.chatMessagesList = [
      { role: 'user', content: 'hi' },
      { role: 'assistant', content: 'An answer', citations_removed: 2 }
    ];
    store.chatStatus = CHAT_STATUS.DONE;
    const bubbles = mountChat().findAllComponents(ChatBubble);

    expect(bubbles.map((bubble) => bubble.props('citationsRemoved'))).toEqual([undefined, 2]);
  });

  describe('citation chips', () => {
    const OLD = 'https://old.org';
    const NEW = 'https://new.org';
    const CHIP = { bottom: 100, left: 40 } as DOMRect;
    const doc = (url: string) => ({
      payload: { document_id: `id-${url}`, document_url: url, document_title: `title ${url}` }
    });
    let store: ReturnType<typeof useChatStore>;
    const card = () => document.querySelector('[data-testid="citation-card"]');
    const cardTitle = () => card()?.querySelector('.citation-card__title')?.textContent?.trim();

    beforeEach(() => {
      vi.useFakeTimers();
      localStorage.setItem('chatThreadId', 'thread-1');
      store = useChatStore();
      // an earlier answer cites a document of an earlier search
      store.sourcesList = [doc(OLD)] as unknown as typeof store.sourcesList;
      store.sourcesList = [doc(NEW)] as unknown as typeof store.sourcesList;
      store.chatMessagesList = [
        { role: 'user', content: 'q1' },
        { role: 'assistant', content: `a1 [[Doc 1]](${OLD})` },
        { role: 'user', content: 'q2' },
        { role: 'assistant', content: `a2 [[Doc 1]](${NEW})` }
      ];
      store.chatStatus = CHAT_STATUS.DONE;
    });

    afterEach(() => {
      vi.useRealTimers();
    });

    const lastBubble = (wrapper: ReturnType<typeof mountChat>) =>
      wrapper.findAllComponents(ChatBubble).at(-1)!;

    it('previews the source while the pointer is on the chip', async () => {
      const wrapper = mountChat();
      lastBubble(wrapper).vm.$emit('citePreview', NEW, CHIP);
      await wrapper.vm.$nextTick();
      expect(cardTitle()).toBe(`title ${NEW}`);
      expect((card() as HTMLElement).style.top).toBe('106px');

      lastBubble(wrapper).vm.$emit('citeLeave');
      vi.advanceTimersByTime(300);
      await wrapper.vm.$nextTick();
      expect(card()).toBeNull();
    });

    it('keeps the preview while the pointer is on the card', async () => {
      const wrapper = mountChat();
      lastBubble(wrapper).vm.$emit('citePreview', NEW, CHIP);
      await wrapper.vm.$nextTick();
      lastBubble(wrapper).vm.$emit('citeLeave');
      card()!.dispatchEvent(new MouseEvent('mouseenter'));
      vi.advanceTimersByTime(300);
      await wrapper.vm.$nextTick();
      expect(card()).not.toBeNull();
    });

    it('shows a source of the last answer in the sources panel', async () => {
      const wrapper = mountChat();
      lastBubble(wrapper).vm.$emit('citeOpen', NEW, CHIP);
      await wrapper.vm.$nextTick();
      expect(store.focusedSource).toEqual({ url: NEW });
      expect(card()).toBeNull();
    });

    it('records a source opened from an answer, with the id of the last answer and the thread', () => {
      const record = vi.spyOn(useMetricsStore(), 'recordClickedDocument').mockResolvedValue();
      store.lastMessageId = 'message-2';
      const wrapper = mountChat();

      lastBubble(wrapper).vm.$emit('sourceOpen', NEW);
      expect(record).toHaveBeenCalledWith(`id-${NEW}`, 'message-2', 'thread-1');

      // a link to a page that is not a source
      lastBubble(wrapper).vm.$emit('sourceOpen', 'https://elsewhere.org');
      expect(record).toHaveBeenCalledTimes(1);
    });

    it("keeps the card of an earlier answer's source open, until it is closed", async () => {
      const wrapper = mountChat();
      const firstAnswer = wrapper.findAllComponents(ChatBubble)[1];
      firstAnswer.vm.$emit('citeOpen', OLD, CHIP);
      await wrapper.vm.$nextTick();
      expect(store.focusedSource).toBeNull();
      expect(cardTitle()).toBe(`title ${OLD}`);

      // pinned: neither leaving nor hovering another chip changes it
      firstAnswer.vm.$emit('citeLeave');
      lastBubble(wrapper).vm.$emit('citePreview', NEW, CHIP);
      vi.advanceTimersByTime(300);
      await wrapper.vm.$nextTick();
      expect(cardTitle()).toBe(`title ${OLD}`);

      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
      await wrapper.vm.$nextTick();
      expect(card()).toBeNull();
    });
  });

  describe('sending a message', () => {
    let store: ReturnType<typeof useChatStore>;
    beforeEach(() => {
      store = useChatStore();
      vi.spyOn(store, 'onSendMessage').mockResolvedValue(true);
    });

    it('sends what is typed in the input', () => {
      const wrapper = mountChat();
      wrapper.findComponent(ChatInput).props('action')('typed');
      expect(store.onSendMessage).toHaveBeenCalledWith('typed');
    });

    it('sends a default message from the empty state', () => {
      const wrapper = mountChat();
      wrapper.findComponent(ChatEmptyContent).props('action')('default');
      expect(store.onSendMessage).toHaveBeenCalledWith('default');
    });

    it('sends a suggested question when its pill is clicked', async () => {
      const wrapper = mountChat();
      // the suggestions are drawn on mount
      await wrapper.vm.$nextTick();
      const pill = wrapper.find('.queues-wrapper .card');
      await pill.trigger('click');
      expect(store.onSendMessage).toHaveBeenCalledWith(pill.text(), true);
    });
  });

  // without the chat history, the chat is cleared instead
  describe('clearing the chat', () => {
    let store: ReturnType<typeof useChatStore>;
    beforeEach(() => {
      turnFeatureOff('chatHistory');
      store = useChatStore();
      store.chatStatus = CHAT_STATUS.DONE;
      store.chatMessagesList = [{ role: 'user', content: 'hello' }];
    });

    const openConfirm = async () => {
      const wrapper = mountChat();
      expect(wrapper.find('.modal').exists()).toBe(false);
      await wrapper.find('.chat-toolbar button').trigger('click');
      expect(wrapper.find('.modal.is-active').exists()).toBe(true);
      return wrapper;
    };

    it('asks for confirmation, then cancels', async () => {
      const wrapper = await openConfirm();
      await wrapper.find('.modal .buttons .button:not(.is-danger)').trigger('click');
      expect(wrapper.find('.modal').exists()).toBe(false);
      expect(store.chatMessagesList).toHaveLength(1);
    });

    it('closes the confirmation with the close button', async () => {
      const wrapper = await openConfirm();
      await wrapper.find('[data-testid="close"]').trigger('click');
      expect(wrapper.find('.modal').exists()).toBe(false);
      expect(store.chatMessagesList).toHaveLength(1);
    });

    it('cannot be cleared while an answer streams', async () => {
      store.chatStatus = CHAT_STATUS.SEARCHED;
      const wrapper = mountChat();
      const button = wrapper.get('.chat-toolbar button');

      expect(button.attributes()).toHaveProperty('disabled');
      await button.trigger('click');
      expect(wrapper.find('.modal').exists()).toBe(false);
    });

    it('deletes the chat once confirmed', async () => {
      const deleteChat = vi.spyOn(store, 'deleteCurrentChat');
      const wrapper = await openConfirm();
      await wrapper.find('.modal .is-danger').trigger('click');
      expect(deleteChat).toHaveBeenCalledTimes(1);
      expect(store.chatMessagesList).toHaveLength(0);
      expect(wrapper.find('.modal').exists()).toBe(false);
    });
  });

  it('scrolls to the sources from the phone link', async () => {
    const store = useChatStore();
    store.chatStatus = CHAT_STATUS.DONE;
    // the link shows once the answer cites a source the panel lists
    store.sourcesList = [
      { payload: { document_url: 'https://a.org' } }
    ] as unknown as typeof store.sourcesList;
    store.chatMessagesList = [
      { role: 'user', content: 'hello' },
      { role: 'assistant', content: 'An answer [[Doc 1]](https://a.org).' }
    ];
    const anchor = document.createElement('div');
    anchor.id = 'sourcesAnchor';
    anchor.scrollIntoView = vi.fn();
    document.body.appendChild(anchor);

    const wrapper = mountChat();
    await wrapper.find('.sourcesListLink').trigger('click');
    expect(anchor.scrollIntoView).toHaveBeenCalledWith({ behavior: 'smooth' });
  });

  describe('with the chat history', () => {
    let store: ReturnType<typeof useChatStore>;
    beforeEach(() => {
      vi.spyOn(useFeatureFlipStore(), 'isFeatureEnabled').mockImplementation(
        (feature) => feature === 'chatHistory'
      );
      store = useChatStore();
      store.chatStatus = CHAT_STATUS.DONE;
      store.chatMessagesList = [{ role: 'user', content: 'hello' }];
    });

    afterEach(() => {
      vi.restoreAllMocks();
    });

    it('offers the history and a new chat instead of clearing', () => {
      const wrapper = mountChat();

      expect(wrapper.find('[data-testid="chat-history-toggle"]').exists()).toBe(true);
      expect(wrapper.find('[data-testid="chat-new"]').exists()).toBe(true);
      expect(wrapper.find('.delete-button').exists()).toBe(false);
    });

    it('opens and closes the history panel', async () => {
      const wrapper = mountChat();
      const toggle = wrapper.get('[data-testid="chat-history-toggle"]');
      const panel = () => wrapper.get('[data-testid="chat-history-panel"]');

      expect(panel().classes()).not.toContain('is-open');
      await toggle.trigger('click');
      expect(panel().classes()).toContain('is-open');
      expect(toggle.attributes('aria-expanded')).toBe('true');
      await wrapper.get('.history-scrim').trigger('click');
      expect(panel().classes()).not.toContain('is-open');
    });

    it('counts the chats in the toggle', async () => {
      useChatHistoryStore().touchThread('thread-1', 'q');
      const wrapper = mountChat();

      expect(wrapper.get('[data-testid="chat-count"]').text()).toBe('1');
    });

    it('starts a new chat without asking: the old one stays in the list', async () => {
      const startNewChat = vi.spyOn(store, 'startNewChat');
      const wrapper = mountChat();

      await wrapper.get('[data-testid="chat-new"]').trigger('click');

      expect(startNewChat).toHaveBeenCalledTimes(1);
      expect(track).toHaveBeenCalledWith('Chat New', {});
      expect(wrapper.find('.modal').exists()).toBe(false);
    });

    it('cannot start a new chat from an empty one or while an answer streams', () => {
      for (const status of [CHAT_STATUS.EMPTY, CHAT_STATUS.SEARCHED]) {
        store.chatStatus = status;
        const wrapper = mountChat();
        expect(wrapper.get('[data-testid="chat-new"]').attributes()).toHaveProperty('disabled');
        wrapper.unmount();
      }
    });
  });
});
