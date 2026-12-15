import { defineStore } from 'pinia';
import { computed, ref, type Ref } from 'vue';
import type { ChatThread } from '@/types';
import { deleteAllChatThreads, deleteChatThread, getChatThreads } from '@/api/chat';
import { isThreadNotFound, retryOnceIfRateLimited } from '@/utils/apiErrors';
import { whenSessionReady } from '@/features/user/utils/auth';
import { parseApiDate } from '@/utils/time';

// the api keeps the first question as the title, on one line and cut to this length
export const CHAT_TITLE_MAX_LENGTH = 80;

export const toChatTitle = (question: string): string | null => {
  const title = question.replace(/\s+/g, ' ').trim();
  if (!title) return null;
  return title.length > CHAT_TITLE_MAX_LENGTH
    ? `${title.slice(0, CHAT_TITLE_MAX_LENGTH - 1).trimEnd()}…`
    : title;
};

// the list of the user's chats. not stored in the browser: the api keeps it, and it is fetched
// when the chat page opens
export const useChatHistoryStore = defineStore('chatHistory', () => {
  const threadsList: Ref<ChatThread[]> = ref([]);
  const isLoading = ref(false);
  const hasLoadError = ref(false);
  const hasDeleteError = ref(false);

  const threads = computed(() =>
    [...threadsList.value].sort(
      (a, b) => parseApiDate(b.updated_at).getTime() - parseApiDate(a.updated_at).getTime()
    )
  );

  async function fetchThreads() {
    isLoading.value = true;
    hasLoadError.value = false;
    try {
      // the api lists the chats of the session's user: right after a login, the stored session
      // is the guest's until the boot's user_and_session answers
      await whenSessionReady();
      // the list loads with the rest of the boot, which a login pushes over the api's rate limit
      const response = await retryOnceIfRateLimited(getChatThreads);
      threadsList.value = response.threads;
    } catch (error) {
      hasLoadError.value = true;
      console.error(error);
    } finally {
      isLoading.value = false;
    }
  }

  // off the list at once, put back if the api refuses. resolves whether the chat is gone
  async function removeThread(threadId: string): Promise<boolean> {
    const index = threadsList.value.findIndex((thread) => thread.thread_id === threadId);
    if (index === -1) return false;
    const [removed] = threadsList.value.splice(index, 1);
    hasDeleteError.value = false;

    try {
      await deleteChatThread(threadId);
      return true;
    } catch (error) {
      // already gone on the api side: nothing to put back
      if (isThreadNotFound(error)) return true;
      threadsList.value.splice(index, 0, removed);
      hasDeleteError.value = true;
      console.error(error);
      return false;
    }
  }

  async function removeAllThreads(): Promise<boolean> {
    hasDeleteError.value = false;
    const removed = threadsList.value;
    threadsList.value = [];
    try {
      await deleteAllChatThreads();
      return true;
    } catch (error) {
      hasDeleteError.value = true;
      threadsList.value = removed;
      console.error(error);
      return false;
    }
  }

  // off the list only, for a chat the chat store deletes itself
  function forgetThread(threadId: string) {
    threadsList.value = threadsList.value.filter((thread) => thread.thread_id !== threadId);
  }

  // once an answer is in: the chat moves to the top without fetching the list again
  function touchThread(threadId: string, firstQuestion: string) {
    const now = new Date().toISOString();
    const existing = threadsList.value.find((thread) => thread.thread_id === threadId);
    if (existing) {
      existing.updated_at = now;
      return;
    }
    threadsList.value.push({
      thread_id: threadId,
      title: toChatTitle(firstQuestion),
      created_at: now,
      updated_at: now
    });
  }

  function $reset() {
    threadsList.value = [];
    isLoading.value = false;
    hasLoadError.value = false;
    hasDeleteError.value = false;
  }

  return {
    threads,
    isLoading,
    hasLoadError,
    hasDeleteError,
    fetchThreads,
    removeThread,
    removeAllThreads,
    forgetThread,
    touchThread,
    $reset
  };
});
