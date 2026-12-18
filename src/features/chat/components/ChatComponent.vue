<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import ChatArea from '@/features/chat/components/ChatArea.vue';
import ChatBubble from '@/features/chat/components/ChatBubble.vue';
import ChatInput from '@/features/chat/components/ChatInput.vue';
import AiNotice from '@/components/AiNotice.vue';
import ChatError from '@/features/chat/components/ChatError.vue';
import ChatEmptyContent from '@/features/chat/components/ChatEmptyContent.vue';
import ChatQueuesPills from '@/features/chat/components/ChatQueuesPills.vue';
import Loading from '@/components/LoadingComponent.vue';
import { useChatStore, CHAT_STATUS } from '@/features/chat/stores/chat';
import DeleteButton from '@/components/DeleteButton.vue';
import ModalComponent from '@/components/ModalComponent.vue';
import GuestQuotaNotice from '@/features/user/components/GuestQuotaNotice.vue';
import { track } from '@/utils/analytics';
import ButtonComponent from '@/components/ButtonComponent.vue';
import ChatHistoryPanel from '@/features/chat/components/ChatHistoryPanel.vue';
import ClockIcon from '@/components/icons/ClockIcon.vue';
import EditIcon from '@/components/icons/EditIcon.vue';
import { useChatHistoryStore } from '@/features/chat/stores/chatHistory';
import { useFeatureFlipStore } from '@/stores/featureFlip';
import { useChatHistory } from '@/features/chat/composables/useChatHistory';
import CitationCard from '@/features/chat/components/CitationCard.vue';
import { sourceCard, type SourceCard } from '@/utils/citations';
import { useMetricsStore } from '@/stores/metrics';

const store = useChatStore();
const historyStore = useChatHistoryStore();
// with the history, "new conversation" replaces "clear chat": the chat stays in the list, and is
// deleted from there
const hasHistory = useFeatureFlipStore().isFeatureEnabled('chatHistory');
const history = useChatHistory();
const isHistoryOpen = ref(false);

onMounted(() => store.getRandomQuestionNumber());

const computedStatus = computed(() => store.chatStatus);

// plain hash jumps get lost in the nested scroll containers on phones, so scroll explicitly
const scrollToSources = () =>
  document.getElementById('sourcesAnchor')?.scrollIntoView({ behavior: 'smooth' });

// the source card of a citation chip: a preview while the pointer or the focus is on the chip,
// kept open by a click when the sources panel does not list its document
const CARD_WIDTH = 360;
const CARD_CLOSE_DELAY = 250;
const citation = ref<{ card: SourceCard; top: number; left: number } | null>(null);
let isCardPinned = false;
let closeTimer: number | undefined;

const showCard = (url: string, chip: DOMRect) => {
  window.clearTimeout(closeTimer);
  citation.value = {
    card: sourceCard(url, store.sourcesByUrl[url]),
    top: chip.bottom + 6,
    left: Math.max(8, Math.min(chip.left, window.innerWidth - CARD_WIDTH - 8))
  };
};
const closeCard = () => {
  window.clearTimeout(closeTimer);
  isCardPinned = false;
  citation.value = null;
};
const handleCitePreview = (url: string, chip: DOMRect) => {
  if (!isCardPinned) showCard(url, chip);
};
const keepCard = () => window.clearTimeout(closeTimer);
const handleCiteLeave = () => {
  if (isCardPinned) return;
  window.clearTimeout(closeTimer);
  closeTimer = window.setTimeout(closeCard, CARD_CLOSE_DELAY);
};
// a document of the last answer is shown in the sources panel; an earlier answer's gets the card
const handleCiteOpen = (url: string, chip: DOMRect) => {
  closeCard();
  if (store.lastAnswerSources.some(({ doc }) => doc.payload.document_url === url)) {
    store.focusSource(url);
    return;
  }
  showCard(url, chip);
  isCardPinned = true;
};

// a document opened from an answer counts like one opened from the sources panel; other links
// of the answer are not sources
const metricsStore = useMetricsStore();
const handleSourceOpen = (url: string) => {
  const documentId = store.sourcesByUrl[url]?.payload.document_id;
  if (documentId) {
    metricsStore.recordClickedDocument(documentId, store.lastMessageId, store.currentThreadId);
  }
};

const confirmClear = ref(false);
const clearChat = () => {
  store.deleteCurrentChat();
  track('Chat Reset', {});
  confirmClear.value = false;
};
</script>
<template>
  <div class="chat-template">
    <div v-if="hasHistory" class="chat-toolbar has-history">
      <ButtonComponent
        class="is-small"
        :aria-label="$t('chatHistory.open')"
        :aria-expanded="isHistoryOpen"
        data-testid="chat-history-toggle"
        @click="isHistoryOpen = !isHistoryOpen"
      >
        <span class="icon is-small"><ClockIcon /></span>
        <span>{{ $t('chatHistory.title') }}</span>
        <span v-if="historyStore.threads.length" class="tag is-rounded" data-testid="chat-count">
          {{ historyStore.threads.length }}
        </span>
      </ButtonComponent>
      <ButtonComponent
        class="is-small"
        :disabled="history.isLocked.value || computedStatus === CHAT_STATUS.EMPTY"
        data-testid="chat-new"
        @click="history.startNewChat"
      >
        <span class="icon is-small"><EditIcon /></span>
        <span>{{ $t('chatHistory.newChat') }}</span>
      </ButtonComponent>
    </div>
    <ChatHistoryPanel v-if="hasHistory" :isOpen="isHistoryOpen" @close="isHistoryOpen = false" />
    <div class="chat-toolbar" v-else-if="computedStatus !== CHAT_STATUS.EMPTY">
      <!-- disabled while an answer streams: one answer at a time, cleared once it is there -->
      <DeleteButton
        :action="() => (confirmClear = true)"
        :delText="$t('clearChat')"
        :disabled="store.isAnswering"
      />
    </div>
    <!-- v-if: ModalComponent only reads isOpen on mount -->
    <ModalComponent
      v-if="confirmClear"
      isOpen
      size="small"
      :title="$t('confirmClearChat')"
      :message="$t('cannotBeUndone')"
      :onClose="() => (confirmClear = false)"
    >
      <template #actions>
        <ButtonComponent isDiscreet @click="confirmClear = false">{{
          $t('cancel')
        }}</ButtonComponent>
        <ButtonComponent class="is-danger is-light" @click="clearChat">
          {{ $t('clearChat') }}
        </ButtonComponent>
      </template>
    </ModalComponent>
    <!-- a chat being loaded has nothing on screen yet: laid out like the empty chat -->
    <ChatArea :isEmpty="[CHAT_STATUS.EMPTY, CHAT_STATUS.LOADING_THREAD].includes(computedStatus)">
      <template #message-list>
        <ChatEmptyContent
          :defaultMessages="[$t('defaultQueues[0]'), $t('defaultQueues[1]')]"
          v-if="computedStatus === CHAT_STATUS.EMPTY"
          :action="(content: string) => store.onSendMessage(content)"
        />
        <div class="bubbles-wrapper">
          <ChatBubble
            :key="`${index}-${role}`"
            v-for="({ content, role, citations_removed }, index) in store.chatMessagesList"
            :message="content"
            :isUSer="role === 'user'"
            :citationsRemoved="citations_removed"
            :isLast="index === store.chatMessagesList.length - 1"
            :shouldDisable="computedStatus !== CHAT_STATUS.DONE"
            @citePreview="handleCitePreview"
            @citeLeave="handleCiteLeave"
            @citeOpen="handleCiteOpen"
            @sourceOpen="handleSourceOpen"
          />
        </div>
        <!-- until the history is in: the sources then load in the sources list -->
        <Loading
          v-if="computedStatus === CHAT_STATUS.LOADING_THREAD"
          class="thread-loading"
          :label="$t('loadingChat')"
          data-testid="chat-loading-thread"
        />
        <ChatError v-if="store.hasChatAnswerError" />
      </template>
      <template #loading>
        <Loading
          v-if="
            [
              CHAT_STATUS.REFORMULATING,
              CHAT_STATUS.SEARCHING,
              CHAT_STATUS.SEARCHED,
              CHAT_STATUS.FORMULATING_ANSWER
            ].includes(computedStatus)
          "
          :label="store.processingStatusLabel"
        />
      </template>
      <template #queues>
        <div
          v-if="CHAT_STATUS.EMPTY === computedStatus && store.questionNumbers"
          class="queues-wrapper"
        >
          <ChatQueuesPills
            :shouldDisable="computedStatus === CHAT_STATUS.FORMULATING_ANSWER"
            :messageList="[
              $t(`defaultQueues[${store.questionNumbers[0]}]`),
              $t(`defaultQueues[${store.questionNumbers[1]}]`)
            ]"
            :action="(content: string) => store.onSendMessage(content, true)"
          />
        </div>
      </template>
    </ChatArea>
    <CitationCard
      v-if="citation"
      v-bind="citation"
      @close="closeCard"
      @mouseenter="keepCard"
      @mouseleave="handleCiteLeave"
    />
    <a
      v-if="computedStatus === CHAT_STATUS.DONE && store.lastAnswerSources.length"
      class="sourcesListLink phone"
      href="#sourcesAnchor"
      @click.prevent="scrollToSources"
      >{{ $t('goToSources') }}</a
    >

    <div class="input-area">
      <ChatInput
        class="is-flex is-full-width is-flex-grow-1"
        type="text"
        :action="(content: string) => store.onSendMessage(content)"
      />
    </div>
    <AiNotice feature="chat" class="chat-ai-notice mt-2" />
    <GuestQuotaNotice feature="chat" class="quota-notice mt-2" />
  </div>
</template>
<style scoped>
.chat-template {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  padding-bottom: 1rem;
  height: 100%;
}

.chat-toolbar {
  width: 80%;
  display: flex;
  justify-content: flex-end;
  padding: 0.5rem 0;
  margin-bottom: 0.5rem;
}

/* a bar across the chat, its buttons lined up with the messages (80% wide): the messages scroll
   under its border instead of running into the buttons */
.chat-toolbar.has-history {
  flex-shrink: 0;
  width: 100%;
  justify-content: space-between;
  gap: 0.5rem;
  margin-bottom: 0;
  padding: 0.5rem 10%;
  border-bottom: 1px solid var(--neutral-15);
  background-color: var(--neutral-0);
}

.trash-icon {
  color: var(--tertiary);
  height: 1.4em;
  &:hover {
    color: var(--tertiary-hover);
  }
}

.quota-notice,
.chat-ai-notice {
  width: 80%;
}

.input-area {
  height: auto;
  width: 80%;
  box-shadow: inset 0 0.0625em 0.125em hsla(221, 14%, 4%, 0.05);
  border-style: solid;
  border-width: 1px;
  border-color: var(--neutral-50);
  padding: calc(0.5em - 1px) calc(0.75em - 1px);
  border-radius: 0.375rem;

  line-height: 1.5;
  height: fit-content;
}

.input-area:has(div div textarea:focus) {
  border-color: var(--primary);
}
.bubbles-wrapper {
  width: 80%;
  overflow-x: auto;
}

/* room for the dots to bounce */
.thread-loading {
  padding-top: 1rem;
}

.phone {
  display: none;

  & > .trash-icon {
    display: none;
  }
}

.chat-delete-button:has(.trash-icon) {
  width: auto;
  background-color: transparent;
}

.queues-wrapper {
  width: 80%;
  display: block;
  padding-top: 0.5rem;
  margin: auto;
  margin-top: auto;
}

@media (max-width: 950px) {
  .chat-toolbar,
  .chat-toolbar.has-history {
    width: 100%;
    padding-inline: 0.5rem;
  }

  .queues-wrapper {
    width: 95%;
    display: block;
    padding-top: 0.5rem;
    margin: auto;
    margin-top: auto;
  }

  .input-area {
    width: calc(100% - 1rem);
    padding: 0.25rem 0.25rem;
    border-radius: 0.375rem;
    margin: 0 0.5rem;

    line-height: 1;
    height: fit-content;
  }

  .sourcesListLink {
    height: 2rem;
    color: var(--tertiary);
  }

  .phone {
    display: inline-block;

    & > .trash-icon {
      display: inline-block;
    }
  }

  .chat-delete-button:has(.trash-icon).phone {
    opacity: 0.8;
  }

  .bubbles-wrapper {
    width: 100%;
  }
}
</style>
