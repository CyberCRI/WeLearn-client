<script setup lang="ts">
import { nextTick, ref, watch } from 'vue';
import { useChatHistoryStore } from '@/features/chat/stores/chatHistory';
import { useChatHistory } from '@/features/chat/composables/useChatHistory';
import type { ChatThread } from '@/types';
import ButtonComponent from '@/components/ButtonComponent.vue';
import CloseButton from '@/components/CloseButton.vue';
import DeleteButton from '@/components/DeleteButton.vue';
import LoadingComponent from '@/components/LoadingComponent.vue';
import ModalComponent from '@/components/ModalComponent.vue';
import ToasterComponent from '@/components/ToasterComponent.vue';
import EditIcon from '@/components/icons/EditIcon.vue';
import TrashIcon from '@/components/icons/TrashIcon.vue';

const props = defineProps<{ isOpen: boolean }>();
const emit = defineEmits<{ close: [] }>();

const historyStore = useChatHistoryStore();
const history = useChatHistory();

// the focus moves into the panel when it opens
const closeButton = ref<InstanceType<typeof CloseButton> | null>(null);
watch(
  () => props.isOpen,
  async (isOpen) => {
    if (!isOpen) return;
    await nextTick();
    (closeButton.value?.$el as HTMLElement | undefined)?.focus();
  }
);

const handleNewChat = () => {
  history.startNewChat();
  emit('close');
};

const handleOpen = (thread: ChatThread) => {
  emit('close');
  history.openThread(thread);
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
      <CloseButton
        ref="closeButton"
        :label="$t('chatHistory.close')"
        data-testid="chat-history-close"
        @click="emit('close')"
      />
    </div>

    <div class="history-new">
      <ButtonComponent
        color="primary"
        class="is-fullwidth"
        :disabled="history.isLocked.value"
        data-testid="chat-history-new"
        @click="handleNewChat"
      >
        <span class="icon is-small"><EditIcon /></span>
        <span>{{ $t('chatHistory.newChat') }}</span>
      </ButtonComponent>
    </div>

    <div v-if="historyStore.hasDeleteError" class="history-notice" role="alert">
      <ToasterComponent level="error" headingTag="h3" :title="$t('chatHistory.deleteError')" />
    </div>

    <div class="history-list">
      <LoadingComponent v-if="historyStore.isLoading && !historyStore.threads.length" />

      <div v-else-if="historyStore.hasLoadError" class="history-notice" role="alert">
        <ToasterComponent level="error" headingTag="h3" :title="$t('chatHistory.loadError')">
          <ButtonComponent
            class="is-small"
            data-testid="chat-history-retry"
            @click="historyStore.fetchThreads()"
          >
            {{ $t('chatHistory.retry') }}
          </ButtonComponent>
        </ToasterComponent>
      </div>

      <div v-else-if="!historyStore.threads.length" class="history-empty">
        <p class="history-empty-title">{{ $t('chatHistory.empty') }}</p>
        <p>{{ $t('chatHistory.emptyHint') }}</p>
      </div>

      <template v-else>
        <section v-for="{ group, threads } in history.groupedThreads.value" :key="group">
          <h3 class="history-group">{{ $t(`chatHistory.groups.${group}`) }}</h3>
          <ul>
            <li
              v-for="thread in threads"
              :key="thread.thread_id"
              class="history-row"
              :class="{
                'is-current': history.isCurrent(thread),
                'is-disabled': history.isLocked.value
              }"
              data-testid="chat-history-row"
            >
              <!-- ponytail: a plain button, the whole row (title and date) is what is clicked -->
              <button
                type="button"
                class="history-row-main"
                :disabled="history.isLocked.value"
                :aria-current="history.isCurrent(thread) || undefined"
                @click="handleOpen(thread)"
              >
                <span
                  class="history-row-title mp-sensitive"
                  :class="{ 'is-untitled': !thread.title }"
                >
                  {{ thread.title || $t('chatHistory.untitled') }}
                </span>
                <span class="history-row-date">{{ history.dateLabel(thread) }}</span>
              </button>
              <DeleteButton
                class="history-row-delete"
                toLeft
                :delText="$t('chatHistory.deleteChat')"
                :disabled="history.isLocked.value"
                :action="() => history.askToDelete(thread)"
              />
            </li>
          </ul>
        </section>
      </template>
    </div>

    <!-- at the bottom, away from "new conversation": it can't be undone -->
    <div v-if="historyStore.threads.length" class="history-footer">
      <ButtonComponent
        class="is-small is-fullwidth delete-all"
        :disabled="history.isLocked.value"
        data-testid="chat-history-delete-all"
        @click="history.askToDeleteAll"
      >
        <span class="icon is-small"><TrashIcon /></span>
        <span>{{ $t('chatHistory.deleteAll') }}</span>
      </ButtonComponent>
    </div>
  </aside>
  <!-- outside the panel: its transform would trap a fixed modal. v-if: ModalComponent only reads isOpen on mount -->
  <ModalComponent
    v-if="history.threadToDelete.value"
    isOpen
    size="small"
    :title="$t('chatHistory.confirmDelete')"
    :message="$t('cannotBeUndone')"
    :onClose="history.cancelDelete"
  >
    <template #extraInfo>
      <p class="delete-quote mp-sensitive">
        {{ history.threadToDelete.value.title || $t('chatHistory.untitled') }}
      </p>
    </template>
    <template #actions>
      <ButtonComponent
        isDiscreet
        data-testid="chat-history-cancel-delete"
        @click="history.cancelDelete"
      >
        {{ $t('cancel') }}
      </ButtonComponent>
      <ButtonComponent
        class="is-danger is-light"
        data-testid="chat-history-confirm-delete"
        @click="history.confirmDelete"
      >
        {{ $t('chatHistory.deleteChat') }}
      </ButtonComponent>
    </template>
  </ModalComponent>
  <ModalComponent
    v-if="history.isDeleteAllAsked.value"
    isOpen
    size="small"
    :title="$t('chatHistory.confirmDeleteAll')"
    :message="$t('cannotBeUndone')"
    :onClose="history.cancelDeleteAll"
  >
    <template #actions>
      <ButtonComponent
        isDiscreet
        data-testid="chat-history-cancel-delete-all"
        @click="history.cancelDeleteAll"
      >
        {{ $t('cancel') }}
      </ButtonComponent>
      <ButtonComponent
        class="is-danger is-light"
        data-testid="chat-history-confirm-delete-all"
        @click="history.confirmDeleteAll"
      >
        {{ $t('chatHistory.deleteAll') }}
      </ButtonComponent>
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

.history-new {
  padding: 0 1rem 0.75rem;
  border-bottom: 1px solid var(--neutral-15);
}

.history-notice {
  margin: 0.5rem 1rem 0;
}

.history-footer {
  padding: 0.75rem 1rem;
  border-top: 1px solid var(--neutral-15);
}

.delete-all {
  color: var(--tertiary);
  &:hover:not(:disabled) {
    color: var(--tertiary-hover);
  }
}

.history-list {
  flex: 1;
  overflow-y: auto;
  padding: 0.25rem 0.5rem 1rem;
}

.history-empty {
  padding: 2.5rem 1rem;
  text-align: center;
  color: var(--neutral-70);
  font-size: 0.875rem;
}

.history-empty-title {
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
  &.is-disabled {
    opacity: 0.6;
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
