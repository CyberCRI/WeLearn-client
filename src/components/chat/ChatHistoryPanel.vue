<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue';
import i18n from '@/localisation/i18n';
import { useChatStore } from '@/stores/chat';
import { useChatHistoryStore } from '@/stores/chatHistory';
import type { ChatThread } from '@/types';
import { track } from '@/utils/analytics';
import { parseApiDate } from '@/utils/time';
import ModalComponent from '@/components/ModalComponent.vue';
import LoadingComponent from '@/components/LoadingComponent.vue';
import DeleteButton from '@/components/DeleteButton.vue';
import CloseIcon from '@/components/icons/CloseIcon.vue';
import EditIcon from '@/components/icons/EditIcon.vue';

const props = defineProps<{ isOpen: boolean }>();
const emit = defineEmits<{ close: [] }>();

const chatStore = useChatStore();
const historyStore = useChatHistoryStore();

const closeButton = ref<HTMLButtonElement | null>(null);
watch(
  () => props.isOpen,
  async (isOpen) => {
    if (!isOpen) return;
    await nextTick();
    closeButton.value?.focus();
  }
);

const DAY_MS = 24 * 60 * 60 * 1000;
const GROUPS = ['today', 'week', 'month', 'older'] as const;
type Group = (typeof GROUPS)[number];

const groupOf = (date: Date, now: number): Group => {
  const age = now - date.getTime();
  if (age < DAY_MS && new Date(now).toDateString() === date.toDateString()) return 'today';
  if (age < 7 * DAY_MS) return 'week';
  if (age < 30 * DAY_MS) return 'month';
  return 'older';
};

const groupedThreads = computed(() => {
  const now = Date.now();
  const groups = new Map<Group, ChatThread[]>();
  for (const thread of historyStore.threads) {
    const group = groupOf(parseApiDate(thread.updated_at), now);
    groups.set(group, [...(groups.get(group) ?? []), thread]);
  }
  return GROUPS.filter((group) => groups.has(group)).map((group) => ({
    group,
    threads: groups.get(group) as ChatThread[]
  }));
});

const formatDate = (value: string) => {
  const date = parseApiDate(value);
  const minutes = Math.round((Date.now() - date.getTime()) / 60000);
  const locale = i18n.global.locale.value;
  const relative = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' });
  if (minutes < 60) return relative.format(-Math.max(minutes, 0), 'minute');
  if (minutes < 24 * 60) return relative.format(-Math.round(minutes / 60), 'hour');
  return date.toLocaleDateString(locale, { day: 'numeric', month: 'short' });
};

const handleNewChat = () => {
  chatStore.startNewChat();
  track('Chat New', {});
  emit('close');
};

const handleOpen = (threadId: string) => {
  if (chatStore.isAnswering) return;
  emit('close');
  if (threadId === chatStore.currentThreadId) return;
  track('Chat Opened', { threadsCount: historyStore.threads.length });
  chatStore.openThread(threadId);
};

const threadToDelete = ref<ChatThread | null>(null);
const handleDelete = async () => {
  const thread = threadToDelete.value;
  threadToDelete.value = null;
  if (!thread) return;
  const isCurrent = thread.thread_id === chatStore.currentThreadId;
  const isDeleted = await historyStore.removeThread(thread.thread_id);
  if (!isDeleted) return;
  track('Chat Deleted', { isCurrent });
  // the open chat is gone: start on a blank one, as after "new conversation"
  if (isCurrent) chatStore.startNewChat();
};
</script>

<template>
  <div v-if="isOpen" class="history-scrim" @click="emit('close')"></div>
  <aside
    class="history-panel"
    :class="{ 'is-open': isOpen }"
    :inert="!isOpen"
    :aria-hidden="!isOpen"
    aria-labelledby="chat-history-title"
    data-testid="chat-history-panel"
    @keydown.esc="emit('close')"
  >
    <div class="history-header">
      <h2 id="chat-history-title" class="history-title">{{ $t('chatHistory.panelTitle') }}</h2>
      <button
        ref="closeButton"
        class="icon-button"
        :aria-label="$t('chatHistory.close')"
        @click="emit('close')"
      >
        <CloseIcon />
      </button>
    </div>

    <div class="history-new">
      <button
        class="button is-primary is-fullwidth"
        :disabled="chatStore.isAnswering"
        data-testid="chat-history-new"
        @click="handleNewChat"
      >
        <EditIcon class="button-icon" />
        <span>{{ $t('chatHistory.newChat') }}</span>
      </button>
    </div>

    <p v-if="historyStore.hasDeleteError" class="history-error" role="alert">
      {{ $t('chatHistory.deleteError') }}
    </p>

    <div class="history-list">
      <LoadingComponent v-if="historyStore.isLoading && !historyStore.threads.length" />

      <div v-else-if="historyStore.hasLoadError" class="history-state">
        <p>{{ $t('chatHistory.loadError') }}</p>
        <button class="button is-small" @click="historyStore.fetchThreads()">
          {{ $t('chatHistory.retry') }}
        </button>
      </div>

      <div v-else-if="!historyStore.threads.length" class="history-state">
        <p class="history-state-title">{{ $t('chatHistory.empty') }}</p>
        <p>{{ $t('chatHistory.emptyHint') }}</p>
      </div>

      <template v-else>
        <section v-for="{ group, threads } in groupedThreads" :key="group">
          <h3 class="history-group">{{ $t(`chatHistory.groups.${group}`) }}</h3>
          <ul>
            <li
              v-for="thread in threads"
              :key="thread.thread_id"
              class="history-row"
              :class="{
                'is-current': thread.thread_id === chatStore.currentThreadId,
                'is-disabled': chatStore.isAnswering
              }"
              data-testid="chat-history-row"
            >
              <button
                class="history-row-main"
                :disabled="chatStore.isAnswering"
                :aria-current="thread.thread_id === chatStore.currentThreadId || undefined"
                @click="handleOpen(thread.thread_id)"
              >
                <span class="history-row-title" :class="{ 'is-untitled': !thread.title }">
                  {{ thread.title || $t('chatHistory.untitled') }}
                </span>
                <span class="history-row-date">{{ formatDate(thread.updated_at) }}</span>
              </button>
              <DeleteButton
                class="history-row-delete"
                toLeft
                :delText="$t('chatHistory.deleteChat')"
                :disabled="chatStore.isAnswering"
                :action="() => (threadToDelete = thread)"
              />
            </li>
          </ul>
        </section>
      </template>
    </div>
  </aside>
  <!-- outside the panel: its transform would trap a fixed modal. v-if: ModalComponent only reads isOpen on mount -->
  <ModalComponent
    v-if="threadToDelete"
    isOpen
    size="small"
    :title="$t('chatHistory.confirmDelete')"
    :message="$t('cannotBeUndone')"
    :onClose="() => (threadToDelete = null)"
  >
    <template #extraInfo>
      <p class="delete-quote">{{ threadToDelete.title || $t('chatHistory.untitled') }}</p>
    </template>
    <template #actions>
      <button class="button" @click="threadToDelete = null">{{ $t('cancel') }}</button>
      <button
        class="button is-danger is-light"
        data-testid="chat-history-confirm-delete"
        @click="handleDelete"
      >
        {{ $t('chatHistory.deleteChat') }}
      </button>
    </template>
  </ModalComponent>
</template>

<style scoped>
.history-scrim {
  position: absolute;
  inset: 0;
  z-index: 20;
  background-color: hsla(221, 14%, 4%, 0.25);
}

.history-panel {
  position: absolute;
  top: 0;
  bottom: 0;
  left: 0;
  z-index: 21;
  display: flex;
  flex-direction: column;
  width: min(22rem, 100%);
  background-color: var(--neutral-0);
  border-right: 1px solid var(--neutral-20);
  box-shadow: 0.5rem 0 1.5rem hsla(221, 14%, 4%, 0.08);
  transform: translateX(-105%);
  transition: transform 0.2s ease;
}

.history-panel.is-open {
  transform: translateX(0);
}

@media (prefers-reduced-motion: reduce) {
  .history-panel {
    transition: none;
  }
}

.history-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 1rem 1rem 0.5rem;
}

.history-title {
  margin: 0;
  font-size: 1rem;
  font-weight: 600;
  color: var(--neutral-90);
}

.icon-button {
  display: grid;
  place-items: center;
  width: 2rem;
  height: 2rem;
  border: none;
  border-radius: 0.25rem;
  background: none;
  color: var(--neutral-70);
  cursor: pointer;
  &:hover {
    background-color: var(--neutral-10);
    color: var(--neutral-90);
  }
}

.history-new {
  padding: 0 1rem 0.75rem;
  border-bottom: 1px solid var(--neutral-15);
}

.button-icon {
  width: 1rem;
  height: 1rem;
  margin-right: 0.5rem;
}

.history-error {
  margin: 0.5rem 1rem 0;
  padding: 0.5rem 0.75rem;
  border-radius: 0.25rem;
  background-color: var(--error-10);
  color: var(--error-100);
  font-size: 0.875rem;
}

.history-list {
  flex: 1;
  overflow-y: auto;
  padding: 0.25rem 0.5rem 1rem;
}

.history-state {
  padding: 2.5rem 1rem;
  text-align: center;
  color: var(--neutral-70);
  font-size: 0.875rem;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.5rem;
}

.history-state-title {
  color: var(--neutral-90);
  font-weight: 600;
}

.history-group {
  padding: 0.75rem 0.5rem 0.25rem;
  font-size: 0.6875rem;
  font-weight: 600;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  color: var(--neutral-70);
}

.history-row {
  position: relative;
  display: flex;
  align-items: center;
  gap: 0.25rem;
  padding-right: 0.25rem;
  border-radius: 0.375rem;
  &:hover {
    background-color: var(--neutral-10);
  }
  &.is-current {
    background-color: var(--primary-lighter);
  }
  &.is-current::before {
    content: '';
    position: absolute;
    left: 0;
    top: 0.5rem;
    bottom: 0.5rem;
    width: 3px;
    border-radius: 2px;
    background-color: var(--primary-dark);
  }
}

.history-row-main {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  padding: 0.5rem 0.25rem 0.5rem 0.75rem;
  border: none;
  background: none;
  text-align: left;
  cursor: pointer;
  &:disabled {
    cursor: not-allowed;
  }
  &:focus-visible {
    outline: 2px solid var(--primary-dark);
    outline-offset: -2px;
    border-radius: 0.375rem;
  }
}

.history-row.is-disabled {
  opacity: 0.6;
}

.history-row-title {
  width: 100%;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
  font-size: 0.875rem;
  color: var(--neutral-90);
  &.is-untitled {
    font-style: italic;
    color: var(--neutral-70);
  }
}

.history-row-date {
  font-size: 0.75rem;
  color: var(--neutral-70);
  font-variant-numeric: tabular-nums;
}

/* the bin shows on hover and on the open chat; always there on touch screens */
.history-row-delete {
  opacity: 0;
  padding: 0.25rem;
  border: none;
  background: none;
  cursor: pointer;
  :deep(.trash-icon) {
    width: 1.1rem;
    height: 1.1rem;
  }
}
.history-row:hover .history-row-delete,
.history-row:focus-within .history-row-delete,
.history-row.is-current .history-row-delete {
  opacity: 1;
}
@media (hover: none) {
  .history-row-delete {
    opacity: 1;
  }
}

.delete-quote {
  margin-bottom: 1rem;
  padding: 0.5rem 0.75rem;
  border-radius: 0.25rem;
  background-color: var(--neutral-10);
  color: var(--neutral-90);
  font-size: 0.875rem;
  overflow-wrap: anywhere;
}

@media (max-width: 950px) {
  .history-panel {
    width: 100%;
  }
}
</style>
