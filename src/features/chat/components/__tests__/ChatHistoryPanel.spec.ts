import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import ChatHistoryPanel from '@/features/chat/components/ChatHistoryPanel.vue';
import { CHAT_STATUS, useChatStore } from '@/features/chat/stores/chat';
import { useChatHistoryStore } from '@/features/chat/stores/chatHistory';
import { track } from '@/utils/analytics';
import { getChatThreads } from '@/api/chat';
import type { ChatThread } from '@/types';

vi.mock('@/utils/analytics', () => ({ track: vi.fn() }));
// the boot's user_and_session never runs here: the list doesn't wait for it
vi.mock('@/features/user/utils/auth', () => ({ whenSessionReady: () => Promise.resolve() }));
vi.mock('@/api/requests', () => ({
  baseGetAxios: vi.fn(),
  fetchStream: vi.fn()
}));
vi.mock('@/api/chat', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/api/chat')>()),
  deleteChatThread: vi.fn(),
  getChatThreads: vi.fn()
}));
vi.mock('@/api/user', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/api/user')>()),
  getGuestQuota: vi.fn()
}));

const NOW = new Date('2026-12-01T12:00:00Z');

// api timestamps, utc without a timezone
const thread = (id: string, updatedAt: string, title: string | null = `title ${id}`) =>
  ({ thread_id: id, title, created_at: updatedAt, updated_at: updatedAt }) as ChatThread;

const THREADS = [
  thread('today', '2026-12-01T11:00:00'),
  thread('week', '2026-11-28T10:00:00', null),
  thread('old', '2026-09-01T10:00:00')
];

describe('ChatHistoryPanel', () => {
  let chatStore: ReturnType<typeof useChatStore>;
  let historyStore: ReturnType<typeof useChatHistoryStore>;

  beforeEach(async () => {
    vi.useFakeTimers({ now: NOW, toFake: ['Date'] });
    localStorage.clear();
    localStorage.setItem('chatThreadId', 'today');
    setActivePinia(createPinia());
    chatStore = useChatStore();
    historyStore = useChatHistoryStore();
    vi.mocked(getChatThreads).mockResolvedValue({ threads: THREADS });
    await historyStore.fetchThreads();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.mocked(track).mockReset();
    vi.restoreAllMocks();
  });

  const mountPanel = (isOpen = true) => mount(ChatHistoryPanel, { props: { isOpen } });
  const rows = (wrapper: ReturnType<typeof mountPanel>) =>
    wrapper.findAll('[data-testid="chat-history-row"]');

  it('lists the chats by age, the open one marked', () => {
    const wrapper = mountPanel();

    expect(wrapper.findAll('.history-group').map((group) => group.text())).toEqual([
      'chatHistory.groups.today',
      'chatHistory.groups.week',
      'chatHistory.groups.older'
    ]);
    expect(rows(wrapper).map((row) => row.find('.history-row-title').text())).toEqual([
      'title today',
      'chatHistory.untitled',
      'title old'
    ]);
    expect(rows(wrapper)[0].classes()).toContain('is-current');
    expect(rows(wrapper)[0].find('.history-row-main').attributes('aria-current')).toBe('true');
  });

  it('is hidden from assistive tech while closed', () => {
    const wrapper = mountPanel(false);

    expect(wrapper.find('.history-scrim').exists()).toBe(false);
    expect(wrapper.get('[data-testid="chat-history-panel"]').attributes('aria-hidden')).toBe(
      'true'
    );
  });

  it('opens another chat and closes', async () => {
    const openThread = vi.spyOn(chatStore, 'openThread').mockResolvedValue();
    const wrapper = mountPanel();

    await rows(wrapper)[2].find('.history-row-main').trigger('click');

    expect(openThread).toHaveBeenCalledWith('old');
    expect(track).toHaveBeenCalledWith('Chat Opened', { threadsCount: 3 });
    expect(wrapper.emitted('close')).toHaveLength(1);
  });

  it('only closes on the open chat', async () => {
    const openThread = vi.spyOn(chatStore, 'openThread');
    const wrapper = mountPanel();

    await rows(wrapper)[0].find('.history-row-main').trigger('click');

    expect(openThread).not.toHaveBeenCalled();
    expect(wrapper.emitted('close')).toHaveLength(1);
  });

  it('starts a new chat', async () => {
    const startNewChat = vi.spyOn(chatStore, 'startNewChat');
    const wrapper = mountPanel();

    await wrapper.get('[data-testid="chat-history-new"]').trigger('click');

    expect(startNewChat).toHaveBeenCalledTimes(1);
    expect(track).toHaveBeenCalledWith('Chat New', {});
    expect(wrapper.emitted('close')).toHaveLength(1);
  });

  it('locks the list while an answer streams', async () => {
    chatStore.chatStatus = CHAT_STATUS.SEARCHED;
    const openThread = vi.spyOn(chatStore, 'openThread');
    const wrapper = mountPanel();

    const main = rows(wrapper)[2].find('.history-row-main');
    expect(main.attributes()).toHaveProperty('disabled');
    expect(wrapper.get('[data-testid="chat-history-new"]').attributes()).toHaveProperty('disabled');
    await main.trigger('click');
    expect(openThread).not.toHaveBeenCalled();
  });

  describe('deleting a chat', () => {
    const askToDelete = async (index: number) => {
      const wrapper = mountPanel();
      await rows(wrapper)[index].find('.delete-button').trigger('click');
      expect(wrapper.find('.modal.is-active').exists()).toBe(true);
      return wrapper;
    };

    it('asks first, then cancels', async () => {
      const removeThread = vi.spyOn(historyStore, 'removeThread');
      const wrapper = await askToDelete(2);

      expect(wrapper.get('.delete-quote').text()).toBe('title old');
      await wrapper.find('.modal .button:not(.is-danger)').trigger('click');

      expect(wrapper.find('.modal').exists()).toBe(false);
      expect(removeThread).not.toHaveBeenCalled();
    });

    it('deletes another chat and keeps the open one', async () => {
      const removeThread = vi.spyOn(historyStore, 'removeThread').mockResolvedValue(true);
      const startNewChat = vi.spyOn(chatStore, 'startNewChat');
      const wrapper = await askToDelete(2);

      await wrapper.get('[data-testid="chat-history-confirm-delete"]').trigger('click');

      expect(removeThread).toHaveBeenCalledWith('old');
      expect(track).toHaveBeenCalledWith('Chat Deleted', { isCurrent: false });
      expect(startNewChat).not.toHaveBeenCalled();
      expect(wrapper.find('.modal').exists()).toBe(false);
    });

    it('starts a blank chat after deleting the open one', async () => {
      vi.spyOn(historyStore, 'removeThread').mockResolvedValue(true);
      const startNewChat = vi.spyOn(chatStore, 'startNewChat');
      const wrapper = await askToDelete(0);

      await wrapper.get('[data-testid="chat-history-confirm-delete"]').trigger('click');
      await flushPromises();

      expect(startNewChat).toHaveBeenCalledTimes(1);
      expect(track).toHaveBeenCalledWith('Chat Deleted', { isCurrent: true });
    });

    it('keeps the open chat when the api refuses', async () => {
      vi.spyOn(historyStore, 'removeThread').mockResolvedValue(false);
      const startNewChat = vi.spyOn(chatStore, 'startNewChat');
      const wrapper = await askToDelete(0);

      await wrapper.get('[data-testid="chat-history-confirm-delete"]').trigger('click');

      expect(startNewChat).not.toHaveBeenCalled();
      expect(track).not.toHaveBeenCalledWith('Chat Deleted', expect.anything());
    });

    it('says when a deletion failed', async () => {
      historyStore.hasDeleteError = true;
      const wrapper = mountPanel();

      expect(wrapper.get('[role="alert"]').text()).toContain('chatHistory.deleteError');
    });
  });

  describe('deleting all the chats', () => {
    it('asks first, then deletes them all and starts on a blank chat', async () => {
      const removeAllThreads = vi.spyOn(historyStore, 'removeAllThreads').mockResolvedValue(true);
      const reset = vi.spyOn(chatStore, '$reset');
      const wrapper = mountPanel();

      await wrapper.get('[data-testid="chat-history-delete-all"]').trigger('click');
      expect(wrapper.get('.modal.is-active').text()).toContain('chatHistory.confirmDeleteAll');
      expect(removeAllThreads).not.toHaveBeenCalled();
      await wrapper.get('[data-testid="chat-history-confirm-delete-all"]').trigger('click');
      await flushPromises();

      expect(removeAllThreads).toHaveBeenCalledOnce();
      expect(reset).toHaveBeenCalledOnce();
      expect(wrapper.find('.modal').exists()).toBe(false);
    });

    it('can be cancelled', async () => {
      const removeAllThreads = vi.spyOn(historyStore, 'removeAllThreads');
      const wrapper = mountPanel();

      await wrapper.get('[data-testid="chat-history-delete-all"]').trigger('click');
      await wrapper.get('[data-testid="chat-history-cancel-delete-all"]').trigger('click');

      expect(wrapper.find('.modal').exists()).toBe(false);
      expect(removeAllThreads).not.toHaveBeenCalled();
    });

    it('is not offered without a chat, nor while an answer streams', async () => {
      chatStore.chatStatus = CHAT_STATUS.SEARCHED;
      const wrapper = mountPanel();
      const deleteAll = wrapper.get('[data-testid="chat-history-delete-all"]');

      expect(deleteAll.attributes()).toHaveProperty('disabled');

      historyStore.$reset();
      await wrapper.vm.$nextTick();
      expect(wrapper.find('[data-testid="chat-history-delete-all"]').exists()).toBe(false);
    });
  });

  describe('states', () => {
    it('shows the empty state', () => {
      historyStore.$reset();
      const wrapper = mountPanel();

      expect(wrapper.text()).toContain('chatHistory.empty');
      expect(rows(wrapper)).toHaveLength(0);
    });

    it('offers to retry a failed load', async () => {
      historyStore.$reset();
      historyStore.hasLoadError = true;
      const fetchThreads = vi.spyOn(historyStore, 'fetchThreads').mockResolvedValue();
      const wrapper = mountPanel();

      expect(wrapper.text()).toContain('chatHistory.loadError');
      await wrapper.get('[data-testid="chat-history-retry"]').trigger('click');
      expect(fetchThreads).toHaveBeenCalledTimes(1);
    });

    it('shows the loading state before the first list', () => {
      historyStore.$reset();
      historyStore.isLoading = true;
      const wrapper = mountPanel();

      expect(wrapper.findComponent({ name: 'LoadingComponent' }).exists()).toBe(true);
    });
  });

  it('closes on escape and from its close button', async () => {
    const wrapper = mountPanel();

    await wrapper.get('[data-testid="chat-history-panel"]').trigger('keydown', { key: 'Escape' });
    await wrapper.get('[data-testid="chat-history-close"]').trigger('click');

    expect(wrapper.emitted('close')).toHaveLength(2);
  });
});
