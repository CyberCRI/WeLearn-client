import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { CHAT_TITLE_MAX_LENGTH, toChatTitle, useChatHistoryStore } from '../chatHistory';
import { deleteAllChatThreads, deleteChatThread, getChatThreads } from '@/api/chat';
import { whenSessionReady } from '@/features/user/utils/auth';
import type { ChatThread } from '@/types';

vi.mock('@/api/chat', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/api/chat')>()),
  deleteAllChatThreads: vi.fn(),
  deleteChatThread: vi.fn(),
  getChatThreads: vi.fn()
}));

vi.mock('@/features/user/utils/auth', () => ({ whenSessionReady: vi.fn() }));

const thread = (id: string, updatedAt: string, title: string | null = id): ChatThread => ({
  thread_id: id,
  title,
  created_at: updatedAt,
  updated_at: updatedAt
});

const apiError = (status: number, code: string) =>
  Object.assign(new Error(`status ${status}`), {
    response: { status, data: { detail: { message: 'nope', code } } }
  });

// the api's timestamps: utc, without a timezone
const OLDER = thread('older', '2026-12-01T08:00:00');
const NEWER = thread('newer', '2026-12-01T09:00:00');

describe('toChatTitle', () => {
  it('puts the question on one line', () => {
    expect(toChatTitle('  clean\n\twater   now? ')).toBe('clean water now?');
  });

  it('cuts a long question like the api', () => {
    const title = toChatTitle('word '.repeat(40))!;
    expect(title.length).toBeLessThanOrEqual(CHAT_TITLE_MAX_LENGTH);
    expect(title.endsWith('…')).toBe(true);
  });

  it('gives no title to a blank question', () => {
    expect(toChatTitle(' \n ')).toBeNull();
  });
});

describe('chat history store', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    vi.mocked(whenSessionReady).mockResolvedValue();
  });

  afterEach(() => {
    vi.mocked(getChatThreads).mockReset();
    vi.mocked(deleteChatThread).mockReset();
    vi.mocked(deleteAllChatThreads).mockReset();
    vi.restoreAllMocks();
  });

  const loaded = async (threads: ChatThread[]) => {
    vi.mocked(getChatThreads).mockResolvedValue({ threads });
    const store = useChatHistoryStore();
    await store.fetchThreads();
    return store;
  };

  describe('fetchThreads', () => {
    it('lists the chats, latest used first', async () => {
      const store = await loaded([OLDER, NEWER]);

      expect(store.threads.map(({ thread_id }) => thread_id)).toEqual(['newer', 'older']);
      expect(store.isLoading).toBe(false);
      expect(store.hasLoadError).toBe(false);
    });

    it('reads the api time as utc against a local one', async () => {
      const store = await loaded([thread('api', '2026-12-01T09:00:00')]);
      vi.useFakeTimers({ now: new Date('2026-12-01T09:30:00Z') });
      store.touchThread('local', 'q');
      vi.useRealTimers();

      expect(store.threads.map(({ thread_id }) => thread_id)).toEqual(['local', 'api']);
    });

    it('flags a load error', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {});
      vi.mocked(getChatThreads).mockRejectedValue(apiError(500, 'INTERNAL_ERROR'));
      const store = useChatHistoryStore();

      await store.fetchThreads();

      expect(getChatThreads).toHaveBeenCalledOnce();
      expect(store.hasLoadError).toBe(true);
      expect(store.isLoading).toBe(false);
    });

    // the api finds the user from the session: before the boot's user_and_session, a guest who
    // just logged in would get their guest chats
    it('waits for the session before asking the list', async () => {
      let sessionReady!: () => void;
      vi.mocked(whenSessionReady).mockReturnValue(
        new Promise((resolve) => (sessionReady = resolve))
      );
      vi.mocked(getChatThreads).mockResolvedValue({ threads: [OLDER] });
      const store = useChatHistoryStore();

      const loading = store.fetchThreads();
      await Promise.resolve();
      expect(getChatThreads).not.toHaveBeenCalled();
      expect(store.isLoading).toBe(true);

      sessionReady();
      await loading;
      expect(getChatThreads).toHaveBeenCalledOnce();
      expect(store.threads.map(({ thread_id }) => thread_id)).toEqual(['older']);
    });

    // the api ingress's 429 after a login has no cors header: axios throws without a response
    it('tries once more when the list is rate limited', async () => {
      vi.mocked(getChatThreads)
        .mockRejectedValueOnce(new Error('Network Error'))
        .mockResolvedValueOnce({ threads: [OLDER] });
      const store = useChatHistoryStore();

      vi.useFakeTimers();
      try {
        const loading = store.fetchThreads();
        await vi.runAllTimersAsync();
        await loading;
      } finally {
        vi.useRealTimers();
      }

      expect(getChatThreads).toHaveBeenCalledTimes(2);
      expect(store.threads.map(({ thread_id }) => thread_id)).toEqual(['older']);
      expect(store.hasLoadError).toBe(false);
    });
  });

  describe('removeThread', () => {
    it('deletes the chat in the api', async () => {
      vi.mocked(deleteChatThread).mockResolvedValue({} as never);
      const store = await loaded([OLDER, NEWER]);

      await expect(store.removeThread('older')).resolves.toBe(true);

      expect(deleteChatThread).toHaveBeenCalledWith('older');
      expect(store.threads.map(({ thread_id }) => thread_id)).toEqual(['newer']);
    });

    it('takes the chat off the list before the api answers', async () => {
      let answer!: () => void;
      vi.mocked(deleteChatThread).mockReturnValue(
        new Promise((resolve) => (answer = () => resolve({} as never)))
      );
      const store = await loaded([OLDER, NEWER]);

      const removed = store.removeThread('older');
      expect(store.threads).toHaveLength(1);
      answer();
      await removed;
    });

    it('counts a chat already gone in the api as deleted', async () => {
      vi.mocked(deleteChatThread).mockRejectedValue(apiError(404, 'THREAD_NOT_FOUND'));
      const store = await loaded([OLDER]);

      await expect(store.removeThread('older')).resolves.toBe(true);
      expect(store.threads).toEqual([]);
      expect(store.hasDeleteError).toBe(false);
    });

    it('puts the chat back when the api refuses', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {});
      vi.mocked(deleteChatThread).mockRejectedValue(apiError(500, 'INTERNAL_ERROR'));
      const store = await loaded([OLDER, NEWER]);

      await expect(store.removeThread('older')).resolves.toBe(false);

      expect(store.threads.map(({ thread_id }) => thread_id)).toEqual(['newer', 'older']);
      expect(store.hasDeleteError).toBe(true);
    });

    it('does nothing for a chat not in the list', async () => {
      const store = await loaded([OLDER]);

      await expect(store.removeThread('unknown')).resolves.toBe(false);
      expect(deleteChatThread).not.toHaveBeenCalled();
    });
  });

  describe('removeAllThreads', () => {
    it('empties the list before the api answers, and deletes every chat in it', async () => {
      let answer!: () => void;
      vi.mocked(deleteAllChatThreads).mockReturnValue(
        new Promise((resolve) => (answer = () => resolve({ data: { deleted: 2 } } as never)))
      );
      const store = await loaded([OLDER, NEWER]);

      const removing = store.removeAllThreads();
      expect(store.threads).toEqual([]);
      answer();

      await expect(removing).resolves.toBe(true);
      expect(deleteAllChatThreads).toHaveBeenCalledOnce();
      expect(store.threads).toEqual([]);
      expect(store.hasDeleteError).toBe(false);
    });

    // another tab emptied the list meanwhile, or only chats from before the list were left
    it('counts an api with nothing left to take off the list as done', async () => {
      vi.mocked(deleteAllChatThreads).mockResolvedValue({ data: { deleted: 0 } } as never);
      const store = await loaded([OLDER]);

      await expect(store.removeAllThreads()).resolves.toBe(true);
      expect(store.threads).toEqual([]);
      expect(store.hasDeleteError).toBe(false);
    });

    it('puts the chats back when the api refuses', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {});
      vi.mocked(deleteAllChatThreads).mockRejectedValue(apiError(500, 'INTERNAL_ERROR'));
      const store = await loaded([OLDER, NEWER]);

      await expect(store.removeAllThreads()).resolves.toBe(false);

      expect(store.threads.map(({ thread_id }) => thread_id)).toEqual(['newer', 'older']);
      expect(store.hasDeleteError).toBe(true);
    });
  });

  it('forgetThread takes a chat off the list without the api', async () => {
    const store = await loaded([OLDER, NEWER]);

    store.forgetThread('newer');

    expect(store.threads.map(({ thread_id }) => thread_id)).toEqual(['older']);
    expect(deleteChatThread).not.toHaveBeenCalled();
  });

  describe('touchThread', () => {
    it('adds a new chat on top, titled with its question', async () => {
      const store = await loaded([OLDER]);

      store.touchThread('new', 'a\nquestion');

      expect(store.threads[0]).toEqual(
        expect.objectContaining({ thread_id: 'new', title: 'a question' })
      );
    });

    it('moves a listed chat to the top and keeps its title', async () => {
      const store = await loaded([OLDER, NEWER]);

      store.touchThread('older', 'another question');

      expect(store.threads[0]).toEqual(
        expect.objectContaining({ thread_id: 'older', title: 'older' })
      );
      expect(store.threads).toHaveLength(2);
    });
  });

  it('$reset empties the list and its flags', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.mocked(deleteChatThread).mockRejectedValue(apiError(500, 'INTERNAL_ERROR'));
    const store = await loaded([OLDER]);
    await store.removeThread('older');

    store.$reset();

    expect(store.threads).toEqual([]);
    expect(store.hasDeleteError).toBe(false);
    expect(store.hasLoadError).toBe(false);
  });
});
