import { computed, ref } from 'vue';
import i18n from '@/localisation/i18n';
import { useChatStore } from '@/stores/chat';
import { useChatHistoryStore } from '@/stores/chatHistory';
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
    confirmDelete
  };
}
