import { computed, ref, type Ref } from 'vue';
import i18n from '@/localisation/i18n';
import { useChatStore } from '@/features/chat/stores/chat';
import { useChatHistoryStore } from '@/features/chat/stores/chatHistory';
import type { ChatThread } from '@/types';
import { track } from '@/utils/analytics';
import {
  AGE_GROUPS,
  ageGroupOf,
  formatRelativeDate,
  parseApiDate,
  type AgeGroup
} from '@/utils/time';

// the chat history as the chat page shows it: the chats by age, and what the user can do with
// them. one chat at a time: opening, starting or deleting waits while an answer streams
export function useChatHistory() {
  const chatStore = useChatStore();
  const historyStore = useChatHistoryStore();
  const isDeleteAllAsked: Ref<boolean> = ref(false);

  const isLocked = computed(() => chatStore.isAnswering);

  const groupedThreads = computed(() => {
    const now = new Date();
    const groups = new Map<AgeGroup, ChatThread[]>();
    for (const thread of historyStore.threads) {
      const group = ageGroupOf(parseApiDate(thread.updated_at), now);
      groups.set(group, [...(groups.get(group) ?? []), thread]);
    }
    return AGE_GROUPS.filter((group) => groups.has(group)).map((group) => ({
      group,
      threads: groups.get(group)!
    }));
  });

  const isCurrent = (thread: ChatThread) => thread.thread_id === chatStore.currentThreadId;

  const dateLabel = (thread: ChatThread) =>
    formatRelativeDate(parseApiDate(thread.updated_at), i18n.global.locale.value);

  function startNewChat() {
    if (isLocked.value) return;
    chatStore.startNewChat();
    track('Chat New', {});
  }

  function openThread(thread: ChatThread) {
    if (isLocked.value || isCurrent(thread)) return;
    track('Chat Opened', { threadsCount: historyStore.threads.length });
    void chatStore.openThread(thread.thread_id);
  }

  // the chat waiting for the user to confirm its deletion
  const threadToDelete = ref<ChatThread | null>(null);

  function askToDelete(thread: ChatThread) {
    if (!isLocked.value) threadToDelete.value = thread;
  }

  function cancelDelete() {
    threadToDelete.value = null;
  }

  async function confirmDelete() {
    const thread = threadToDelete.value;
    threadToDelete.value = null;
    if (!thread) return;
    const wasCurrent = isCurrent(thread);
    if (!(await historyStore.removeThread(thread.thread_id))) return;
    track('Chat Deleted', { isCurrent: wasCurrent });
    // the open chat is gone: start on a blank one, as after "new conversation"
    if (wasCurrent) chatStore.startNewChat();
  }

  function askToDeleteAll() {
    if (!isLocked.value) isDeleteAllAsked.value = true;
  }

  async function confirmDeleteAll() {
    isDeleteAllAsked.value = false;
    const threadsCount = historyStore.threads.length;
    const isDeleted = await historyStore.removeAllThreads();
    if (isDeleted) {
      track('Chat All Deleted', { threadsCount });
      chatStore.$reset();
    }
  }

  function cancelDeleteAll() {
    isDeleteAllAsked.value = false;
  }

  return {
    isLocked,
    groupedThreads,
    isCurrent,
    dateLabel,
    startNewChat,
    openThread,
    threadToDelete,
    askToDelete,
    cancelDelete,
    confirmDelete,
    isDeleteAllAsked,
    askToDeleteAll,
    confirmDeleteAll,
    cancelDeleteAll
  };
}
