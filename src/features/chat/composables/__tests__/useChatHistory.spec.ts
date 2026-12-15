import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { useChatHistory } from '../useChatHistory';
import { CHAT_STATUS, useChatStore } from '@/features/chat/stores/chat';
import { useChatHistoryStore } from '@/features/chat/stores/chatHistory';
import { getChatThreads } from '@/api/chat';
import { track } from '@/utils/analytics';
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
const thread = (id: string, updatedAt: string): ChatThread => ({
  thread_id: id,
  title: `title ${id}`,
  created_at: updatedAt,
  updated_at: updatedAt
});

const TODAY = thread('today', '2026-12-01T11:00:00');
const EARLIER_TODAY = thread('earlier', '2026-12-01T08:00:00');
const OLD = thread('old', '2026-09-01T10:00:00');

describe('useChatHistory', () => {
  let chatStore: ReturnType<typeof useChatStore>;
  let historyStore: ReturnType<typeof useChatHistoryStore>;

  beforeEach(async () => {
    vi.useFakeTimers({ now: NOW, toFake: ['Date'] });
    localStorage.clear();
    localStorage.setItem('chatThreadId', 'today');
    setActivePinia(createPinia());
    chatStore = useChatStore();
    historyStore = useChatHistoryStore();
    vi.mocked(getChatThreads).mockResolvedValue({ threads: [OLD, EARLIER_TODAY, TODAY] });
    await historyStore.fetchThreads();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.mocked(track).mockReset();
    vi.restoreAllMocks();
  });

  it('groups the chats by age, newest first, leaving out empty groups', () => {
    const { groupedThreads } = useChatHistory();

    expect(
      groupedThreads.value.map(({ group, threads }) => [group, threads.map((t) => t.thread_id)])
    ).toEqual([
      ['today', ['today', 'earlier']],
      ['older', ['old']]
    ]);
  });

  it('knows the open chat', () => {
    const { isCurrent } = useChatHistory();

    expect(isCurrent(TODAY)).toBe(true);
    expect(isCurrent(OLD)).toBe(false);
  });

  it('dates a chat relative to now', () => {
    const { dateLabel } = useChatHistory();

    expect(dateLabel(TODAY)).toBe('il y a 1 heure');
  });

  it('opens another chat', () => {
    const openThread = vi.spyOn(chatStore, 'openThread').mockResolvedValue();
    const history = useChatHistory();

    history.openThread(OLD);

    expect(openThread).toHaveBeenCalledWith('old');
    expect(track).toHaveBeenCalledWith('Chat Opened', { threadsCount: 3 });
  });

  it('does not reopen the open chat', () => {
    const openThread = vi.spyOn(chatStore, 'openThread');

    useChatHistory().openThread(TODAY);

    expect(openThread).not.toHaveBeenCalled();
  });

  it('starts a new chat', () => {
    const startNewChat = vi.spyOn(chatStore, 'startNewChat');

    useChatHistory().startNewChat();

    expect(startNewChat).toHaveBeenCalledTimes(1);
    expect(track).toHaveBeenCalledWith('Chat New', {});
  });

  it('does nothing while an answer streams', () => {
    chatStore.chatStatus = CHAT_STATUS.SEARCHED;
    const openThread = vi.spyOn(chatStore, 'openThread');
    const startNewChat = vi.spyOn(chatStore, 'startNewChat');
    const history = useChatHistory();

    history.openThread(OLD);
    history.startNewChat();
    history.askToDelete(OLD);

    expect(history.isLocked.value).toBe(true);
    expect(openThread).not.toHaveBeenCalled();
    expect(startNewChat).not.toHaveBeenCalled();
    expect(history.threadToDelete.value).toBeNull();
  });

  describe('deleting', () => {
    it('asks first, and can be cancelled', () => {
      const history = useChatHistory();

      history.askToDelete(OLD);
      expect(history.threadToDelete.value).toEqual(OLD);
      history.cancelDelete();

      expect(history.threadToDelete.value).toBeNull();
    });

    it('deletes another chat and keeps the open one', async () => {
      const removeThread = vi.spyOn(historyStore, 'removeThread').mockResolvedValue(true);
      const startNewChat = vi.spyOn(chatStore, 'startNewChat');
      const history = useChatHistory();
      history.askToDelete(OLD);

      await history.confirmDelete();

      expect(removeThread).toHaveBeenCalledWith('old');
      expect(track).toHaveBeenCalledWith('Chat Deleted', { isCurrent: false });
      expect(startNewChat).not.toHaveBeenCalled();
      expect(history.threadToDelete.value).toBeNull();
    });

    it('starts a blank chat after deleting the open one', async () => {
      vi.spyOn(historyStore, 'removeThread').mockResolvedValue(true);
      const startNewChat = vi.spyOn(chatStore, 'startNewChat');
      const history = useChatHistory();
      history.askToDelete(TODAY);

      await history.confirmDelete();

      expect(startNewChat).toHaveBeenCalledTimes(1);
      expect(track).toHaveBeenCalledWith('Chat Deleted', { isCurrent: true });
    });

    it('keeps the open chat when the api refuses', async () => {
      vi.spyOn(historyStore, 'removeThread').mockResolvedValue(false);
      const startNewChat = vi.spyOn(chatStore, 'startNewChat');
      const history = useChatHistory();
      history.askToDelete(TODAY);

      await history.confirmDelete();

      expect(startNewChat).not.toHaveBeenCalled();
      expect(track).not.toHaveBeenCalledWith('Chat Deleted', expect.anything());
    });

    it('does nothing without a chat to delete', async () => {
      const removeThread = vi.spyOn(historyStore, 'removeThread');

      await useChatHistory().confirmDelete();

      expect(removeThread).not.toHaveBeenCalled();
    });
  });

  describe('deleting all the chats', () => {
    it('asks first, then deletes them all and starts on a blank chat', async () => {
      const removeAllThreads = vi.spyOn(historyStore, 'removeAllThreads').mockResolvedValue(true);
      // the chat store's reset also forgets the sources it remembers for each chat
      const reset = vi.spyOn(chatStore, '$reset');
      const history = useChatHistory();

      history.askToDeleteAll();
      expect(history.isDeleteAllAsked.value).toBe(true);
      expect(removeAllThreads).not.toHaveBeenCalled();
      await history.confirmDeleteAll();

      expect(history.isDeleteAllAsked.value).toBe(false);
      expect(removeAllThreads).toHaveBeenCalledOnce();
      expect(reset).toHaveBeenCalledOnce();
      expect(track).toHaveBeenCalledWith('Chat All Deleted', { threadsCount: 3 });
    });
  });
});
