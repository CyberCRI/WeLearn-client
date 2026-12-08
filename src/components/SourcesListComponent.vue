<script setup lang="ts">
import { computed } from 'vue';
import type { Document } from '@/types';
import Card from '@/components/CardComponent.vue';
import SimpleCard from '@/components/CardSimpleComponent.vue';
import ToasterComponentVue from '@/components/ToasterComponent.vue';
import { useSourcesStore } from '@/stores/sources';
import { useMetricsStore } from '@/stores/metrics';
import { useBookmarksStore } from '@/stores/bookmarks';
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
  // export: when a list is split in two (chat: top 7 + "more"), the first part exports the whole list and the second hides its button
  hideExport?: boolean;
  exportList?: Document[];
}>();

const errorKey = computed(() => errorMessageKey(props.errorCode));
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
      <Loading
        v-if="isLoadingSources"
        :label="$t('sourcesList.loading')"
        data-testid="sources-loading"
      />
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
        :number="!hideNumber ? index + 1 : undefined"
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
