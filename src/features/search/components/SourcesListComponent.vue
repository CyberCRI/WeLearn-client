<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import type { Document } from '@/types';
import Card from '@/features/search/components/CardComponent.vue';
import SimpleCard from '@/features/search/components/CardSimpleComponent.vue';
import ToasterComponentVue from '@/components/ToasterComponent.vue';
import { useSourcesStore } from '@/features/search/stores/sources';
import { useMetricsStore } from '@/stores/metrics';
import { useBookmarksStore } from '@/features/user/stores/bookmarks';
import ModalWrapper from '@/components/ModalWrapper.vue';
import Loading from '@/components/LoadingComponent.vue';
import LineIcon from '@/components/icons/LineIcon.vue';
import i18n from '@/localisation/i18n';
import { errorMessageKey } from '@/utils/apiErrors';

const sourcesStore = useSourcesStore();
const metricsStore = useMetricsStore();
const store = useBookmarksStore();

const props = defineProps<{
  hideSteps?: boolean;
  sourcesList: Document[] | [];
  isSourcesError: boolean;
  isFetchingSources: boolean;
  // the sources of a chat opened again, which come after its messages
  isLoadingSources?: boolean;
  fetchingAnswer?: boolean;
  hideRefIndicator?: boolean;
  noResults?: boolean;
  errorCode?: string;
  shouldDisplayScore?: boolean;
  cardType?: 'simple' | 'default';
  hideNumber?: boolean;
  // chat: the number the answer gives each source, shown instead of its place in the list
  numbers?: number[];
  // chat: the source a citation chip asked to see, scrolled to and highlighted for a moment
  focusedSource?: { url: string } | null;
  // the answer or the search these sources came from, sent with a clicked source
  messageId?: string | null;
  // chat: the thread of the answer, sent too, as the message id is lost on a reload
  threadId?: string | null;
}>();

const recordClick = (docId: string) =>
  metricsStore.recordClickedDocument(docId, props.messageId ?? null, props.threadId ?? null);

const HIGHLIGHT_DURATION = 2500;
const listElement = ref<HTMLElement | null>(null);
const highlightedUrl = ref<string | null>(null);
let highlightTimer: number | undefined;
// post: after a closed panel was opened
watch(
  () => props.focusedSource,
  (source) => {
    if (!source) return;
    const row = Array.from(
      listElement.value?.querySelectorAll<HTMLElement>('[data-source-url]') ?? []
    ).find((element) => element.dataset.sourceUrl === source.url);
    if (!row) return;
    row.scrollIntoView?.({ behavior: 'smooth', block: 'center' });
    highlightedUrl.value = source.url;
    window.clearTimeout(highlightTimer);
    highlightTimer = window.setTimeout(() => (highlightedUrl.value = null), HIGHLIGHT_DURATION);
  },
  { flush: 'post' }
);

const errorKey = computed(() => errorMessageKey(props.errorCode));
const Cards = {
  default: Card,
  simple: SimpleCard
};

const ChosenCard = Cards[props.cardType || 'default'];
</script>
<template>
  <div ref="listElement" class="sources-list">
    <!-- fetching -->
    <div v-if="!hideSteps && !sourcesList?.length">
      <h2 v-if="noResults">{{ $t('noResults') }}</h2>
      <h2 v-if="isFetchingSources">
        {{
          $t('sourcesList.fetching', {
            docs_nb: new Intl.NumberFormat(i18n.global.locale.value).format(
              sourcesStore.totalInQdrant
            )
          })
        }}
      </h2>
      <h2 v-else-if="fetchingAnswer">{{ $t('sourcesList.formulatingAnswer') }}</h2>
      <Loading
        v-if="isLoadingSources"
        :label="$t('sourcesList.loading')"
        data-testid="sources-loading"
      />
    </div>
    <!-- results -->

    <div v-if="sourcesList?.length">
      <a id="sourcesAnchor"></a>

      <div class="sources-list__actions">
        <button
          class="button is-small export-button"
          :disabled="sourcesStore.isExportingBibliography"
          @click="sourcesStore.handleBibliographyExport(sourcesList)"
        >
          <LineIcon name="download" />
          {{
            sourcesStore.isExportingBibliography
              ? $t('sourcesList.exportingBibliography')
              : $t('sourcesList.exportBibliography')
          }}
        </button>
      </div>

      <ChosenCard
        :category="sourcesStore.sourceCategoryMap[doc.payload.document_corpus]"
        :shouldDisplayScore="shouldDisplayScore"
        :hideRefIndicator="hideRefIndicator"
        v-for="(doc, index) in sourcesList"
        :key="doc.id ?? doc.payload.document_id"
        :number="!hideNumber ? (numbers?.[index] ?? index + 1) : undefined"
        :data-source-url="doc.payload.document_url"
        :class="{ 'is-focused': doc.payload.document_url === highlightedUrl }"
        :title="doc.payload.document_title"
        :description="doc.payload.document_desc"
        :url="doc.payload.document_url"
        :sdg="doc.payload.document_sdg"
        :details="doc.payload.document_details"
        :corpus="doc.payload.document_corpus"
        :subCorpus="doc.payload.document_sub_corpus"
        :score="doc.score"
        :toggleBookmark="() => store.toggleBookmark(doc)"
        :isBookmarked="store.isBookmarked(doc.payload.document_id)"
        :slice="doc.payload.slice_content"
        :id="doc.payload.document_id"
        :externalId="doc.payload.document_external_id"
        :docMetrics="recordClick"
      >
        <template #modal="scope">
          <ModalWrapper :key="`modal-${doc.id}`" :isOpen="scope.isOpen" :onClose="scope.onClose">
            <Card
              :key="`modal-card-${doc.id}`"
              :category="sourcesStore.sourceCategoryMap[doc.payload.document_corpus]"
              :shouldDisplayScore="shouldDisplayScore"
              :hideRefIndicator="hideRefIndicator"
              :title="doc.payload.document_title"
              :description="doc.payload.document_desc"
              :url="doc.payload.document_url"
              :sdg="doc.payload.document_sdg"
              :details="doc.payload.document_details"
              :corpus="doc.payload.document_corpus"
              :subCorpus="doc.payload.document_sub_corpus"
              :score="doc.score"
              :toggleBookmark="() => store.toggleBookmark(doc)"
              :isBookmarked="store.isBookmarked(doc.payload.document_id)"
              :slice="doc.payload.slice_content"
              :id="doc.payload.document_id"
              :externalId="doc.payload.document_external_id"
              :docMetrics="recordClick"
              hasFullDescription
            />
          </ModalWrapper>
        </template>
        <template #onboard> </template>
      </ChosenCard>
    </div>
    <!-- error  -->
    <ToasterComponentVue
      v-if="isSourcesError"
      level="error"
      :title="$t(`${errorKey}.title`)"
      :description="$t(`${errorKey}.description`)"
    />
  </div>
</template>

<style scoped>
.sources-list {
  position: relative;
  height: auto;
  padding: 0.5rem 0.5rem;
}

/* the source a citation chip of the answer points to */
.sources-list :deep(.is-focused) {
  outline: 2px solid var(--primary);
  outline-offset: 2px;
  border-radius: 0.5rem;
  background-color: var(--neutral-10);
  transition: background-color 0.3s;
}

.sources-list__actions {
  display: flex;
  justify-content: flex-end;
  margin-bottom: 0.75rem;
}

/* secondary action: quiet outline, the results stay the focus */
.export-button {
  gap: 0.375rem;
  border-color: var(--neutral-20);
  color: var(--neutral-80);
  font-weight: 500;
  &:hover {
    border-color: var(--neutral-50);
    color: var(--neutral-100);
  }
}
</style>
