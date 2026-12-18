<script setup lang="ts">
import { computed, onBeforeMount, ref, watch } from 'vue';
import ColumnTemplate from '@/layouts/ColumnTemplate.vue';
import { useChatStore, CHAT_STATUS } from '@/features/chat/stores/chat';
import ChatComponent from '@/features/chat/components/ChatComponent.vue';
import SourcesListComponentVue from '@/features/search/components/SourcesListComponent.vue';
import ReformulatedQuery from '@/features/chat/components/ReformulatedQuery.vue';
import FiltersComponent from '@/features/search/components/FiltersComponent.vue';
import { useChatHistoryStore } from '@/features/chat/stores/chatHistory';
import { useFeatureFlipStore } from '@/stores/featureFlip';
import { citedUrls } from '@/utils/citations';

const chatstore = useChatStore();
const historyStore = useChatHistoryStore();
const computedStatus = computed(() => chatstore.chatStatus);

// the panel lists the documents the last answer cites, with the numbers it gives them; the search
// itself is unchanged, and the chips of earlier answers show their document in a card
const citedSources = computed(() =>
  [CHAT_STATUS.DONE, CHAT_STATUS.FORMULATING_ANSWER, CHAT_STATUS.FORMULATED_ANSWER].includes(
    computedStatus.value
  )
    ? chatstore.lastAnswerSources
    : []
);
const isNothingCited = computed(() => {
  const last = chatstore.chatMessagesList.at(-1);
  return (
    computedStatus.value === CHAT_STATUS.DONE &&
    last?.role === 'assistant' &&
    !!last.content &&
    citedUrls(last.content).length === 0
  );
});

// a citation chip shows its source in the panel, opened if it was closed
const isPanelOpen = ref(true);
watch(
  () => chatstore.focusedSource,
  (source) => {
    if (source) isPanelOpen.value = true;
  }
);

onBeforeMount(() => {
  chatstore.initializeChat();
  if (useFeatureFlipStore().isFeatureEnabled('chatHistory')) historyStore.fetchThreads();
});
</script>
<template>
  <ColumnTemplate v-model:isOpen="isPanelOpen">
    <template #left-panel>
      <ChatComponent />
    </template>
    <template #right-panel>
      <FiltersComponent :shouldClose="computedStatus === CHAT_STATUS.FORMULATING_ANSWER" />
      <ReformulatedQuery v-if="chatstore.reformulatedQuery" :query="chatstore.reformulatedQuery" />
      <SourcesListComponentVue
        cardType="simple"
        :shouldDisplayScore="!!chatstore.shouldDisplayScore"
        :sourcesList="citedSources.map(({ doc }) => doc)"
        :numbers="citedSources.map(({ number }) => number)"
        :focusedSource="chatstore.focusedSource"
        :messageId="chatstore.lastMessageId"
        :threadId="chatstore.currentThreadId"
        :isSourcesError="computedStatus === CHAT_STATUS.ERROR"
        :isFetchingSources="computedStatus === CHAT_STATUS.SEARCHING"
        :isLoadingSources="chatstore.isLoadingSources"
        :fetchingAnswer="computedStatus === CHAT_STATUS.FORMULATING_ANSWER"
        :noResults="computedStatus === CHAT_STATUS.NO_RESULTS"
        errorCode="UNKNOWN_ERROR"
      />
      <p
        v-if="isNothingCited && !chatstore.isLoadingSources"
        class="nothing-cited"
        data-testid="nothing-cited"
      >
        {{ $t('citation.noneCited') }}
      </p>
    </template>
  </ColumnTemplate>
</template>

<style scoped>
.nothing-cited {
  padding: 0.875rem 0.5rem;
  font-size: 0.875rem;
  color: var(--neutral-70);
}
</style>
