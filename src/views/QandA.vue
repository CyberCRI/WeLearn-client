<script setup lang="ts">
import { computed, onBeforeMount } from 'vue';
import ColumnTemplate from '@/components/ColumnTemplate.vue';
import { useChatStore, CHAT_STATUS } from '@/stores/chat';
import ChatComponent from '@/components/ChatComponent.vue';
import SourcesListComponentVue from '@/components/SourcesListComponent.vue';
import ReformulatedQuery from '@/components/ReformulatedQuery.vue';
import FiltersComponent from '@/components/FiltersComponent.vue';
import { citedSources, citedUrls } from '@/utils/citations';

const chatstore = useChatStore();
const computedStatus = computed(() => chatstore.chatStatus);
// presentation only: the panel lists the documents cited by the CURRENT answer, with the numbers used in the answer.
// Retrieval is unchanged; earlier answers' chips keep their previews (store.sourcesByUrl) and open the card when
// their document is not listed here.
const currentAnswer = computed(() => {
  const last = chatstore.chatMessagesList[chatstore.chatMessagesList.length - 1];
  return last?.role === 'assistant' ? last.content || '' : '';
});
const showsAnswer = computed(() =>
  [
    CHAT_STATUS.DONE,
    CHAT_STATUS.FORMULATING_ANSWER,
    CHAT_STATUS.FORMULATED_ANSWER
  ].includes(computedStatus.value as never)
);
const cited = computed(() =>
  showsAnswer.value ? citedSources(currentAnswer.value, chatstore.sourcesByUrl) : []
);
const noneCited = computed(
  () =>
    computedStatus.value === CHAT_STATUS.DONE &&
    !!currentAnswer.value &&
    citedUrls(currentAnswer.value).length === 0
);

onBeforeMount(() => {
  chatstore.initializeChat();
});
</script>
<template>
  <ColumnTemplate>
    <template #left-panel>
      <ChatComponent />
    </template>
    <template #right-panel>
      <FiltersComponent :shouldClose="computedStatus === CHAT_STATUS.FORMULATING_ANSWER" />
      <ReformulatedQuery v-if="chatstore.reformulatedQuery" :query="chatstore.reformulatedQuery" />
      <SourcesListComponentVue
        cardType="simple"
        :shouldDisplayScore="!!chatstore.shouldDisplayScore"
        :sourcesList="cited.map((s) => s.doc)"
        :numbers="cited.map((s) => s.number)"
        :isSourcesError="computedStatus === CHAT_STATUS.ERROR"
        :isFetchingSources="computedStatus === CHAT_STATUS.SEARCHING"
        :fetchingAnswer="computedStatus === CHAT_STATUS.FORMULATING_ANSWER"
        :noResults="computedStatus === CHAT_STATUS.NO_RESULTS"
        errorCode="UNKNOWN_ERROR"
      />
      <p v-if="noneCited" class="none-cited" data-testid="none-cited">
        {{ $t('citation.noneCited') }}
      </p>
    </template>
  </ColumnTemplate>
</template>

<style scoped>
.none-cited {
  padding: 0.875rem 0.5rem;
  font-size: 0.875rem;
  color: var(--neutral-70);
}
</style>
