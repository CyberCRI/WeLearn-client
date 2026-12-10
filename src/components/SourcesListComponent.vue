<script setup lang="ts">
import type { Document } from '@/types';
import Card from '@/components/CardComponent.vue';
import SimpleCard from '@/components/CardSimpleComponent.vue';
import ToasterComponentVue from '@/components/ToasterComponent.vue';
import { useSourcesStore } from '@/stores/sources';
import { useMetricsStore } from '@/stores/metrics';
import { useBookmarksStore } from '@/stores/bookmarks';
import ModalWrapper from '@/components/ModalWrapper.vue';
import LineIcon from '@/components/icons/LineIcon.vue';
import i18n from '@/localisation/i18n';

const sourcesStore = useSourcesStore();
const metricsStore = useMetricsStore();
const store = useBookmarksStore();

const props = defineProps<{
  hideSteps?: boolean;
  sourcesList: Document[] | [];
  isSourcesError: boolean;
  isFetchingSources: boolean;
  fetchingAnswer?: boolean;
  hideRefIndicator?: boolean;
  noResults?: boolean;
  errorCode?: string;
  shouldDisplayScore?: boolean;
  cardType?: 'simple' | 'default';
  hideNumber?: boolean;
  // export: when a list is split in two (chat: top 7 + "more"), the first part exports the whole list and the second hides its button
  hideExport?: boolean;
  exportList?: Document[];
  // chat: URLs cited by the answers; the other documents are shown as retrieved but not cited
  citedUrls?: string[];
  // chat: the citation number of each entry in the answer (shown instead of the list position)
  numbers?: number[];
}>();

const isUncited = (doc: Document) =>
  !!props.citedUrls && !props.citedUrls.includes(doc.payload.document_url);

const Cards = {
  default: Card,
  simple: SimpleCard
};

const ChosenCard = Cards[props.cardType || 'default'];
</script>
<template>
  <div class="sources-list">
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
    </div>
    <!-- results -->

    <div v-if="sourcesList?.length">
      <a id="sourcesAnchor"></a>

      <div class="sources-list__actions" v-if="!hideExport">
        <button
          class="button is-small export-button"
          :disabled="sourcesStore.isExportingBibliography"
          @click="sourcesStore.handleBibliographyExport(exportList || sourcesList)"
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
        :data-source-url="doc.payload.document_url"
        :class="{ 'is-uncited': isUncited(doc) }"
        :data-uncited-label="isUncited(doc) ? $t('citation.notCited') : undefined"
        :number="!hideNumber ? (numbers?.[index] ?? index + 1) : undefined"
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
        :docMetrics="metricsStore.recordClickedDocumentFromchat"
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
              :externalId="doc.payload.document_external_id"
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
      :title="$t(`error.${errorCode}.title`)"
      :description="$t(`error.${errorCode}.description`)"
    />
  </div>
</template>

<style scoped>
.sources-list {
  position: relative;
  height: auto;
  padding: 0.5rem 0.5rem;
}

/* the source a citation number in the answer points to (set briefly by the chat bubble) */
.sources-list :deep([data-source-url].is-cited) {
  outline: 2px solid var(--primary);
  outline-offset: 2px;
  border-radius: 0.5rem;
  background-color: var(--neutral-10);
  transition: background-color 0.3s;
}

/* retrieved by the search but cited by no answer: kept (and exported), visibly secondary */
.sources-list :deep([data-source-url].is-uncited) {
  position: relative;
  opacity: 0.55;
}
.sources-list :deep([data-source-url].is-uncited)::after {
  content: attr(data-uncited-label);
  position: absolute;
  top: 0.4rem;
  right: 0.4rem;
  padding: 0.05rem 0.4rem;
  border-radius: 999px;
  border: 1px solid var(--neutral-20);
  background: var(--neutral-10);
  color: var(--neutral-70);
  font-size: 0.68rem;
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
