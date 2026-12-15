<script setup lang="ts">
// the current syllabus creator: files → summaries → resources → syllabus. TutorPage renders it,
// and syllabus v2 makes it the "from scratch" path, with the path choice in its `intro` slot
import { computed, nextTick, onMounted, ref, watch } from 'vue';
import i18n from '@/localisation/i18n';
import CursusInfo from '@/features/syllabus/components/CursusInfo.vue';
import SummariesStep from '@/features/syllabus/components/SummariesStep.vue';
import ResourcesStep from '@/features/syllabus/components/ResourcesStep.vue';
import EditableSyllabus from '@/features/syllabus/components/ThirdStep.vue';
import AutoEvaluationEnd from '@/components/learn/discipline/AutoEvaluationEnd.vue';
import TutorStepsBar from '@/features/syllabus/components/TutorStepsBar.vue';
import StepRecap from '@/features/syllabus/components/StepRecap.vue';
import PathNotices from '@/features/syllabus/components/PathNotices.vue';
import ErrorComponent from '@/components/ErrorComponent.vue';
import { useTutorStore } from '@/features/syllabus/stores/tutor';
import { useSyllabusEvalStore } from '@/features/syllabus/stores/syllabusEval';
import StatusModal from '@/features/syllabus/components/StatusModal.vue';
import ToasterComponent from '@/components/ToasterComponent.vue';
import { scrollToAnchor } from '@/utils/navigation';

const store = useTutorStore();
// off without syllabus v2: the current creator stays as it is
const evaluation = useSyllabusEvalStore();
// the form appears under a long syllabus: brought into view
watch(
  () => evaluation.isPostShown,
  (isShown) => isShown && nextTick(() => scrollToAnchor('syllabus-eval-end'))
);
const { t } = i18n.global;

const STEPS = ['documents', 'summary', 'resources', 'syllabus'] as const;
const stepLabels = computed(() => STEPS.map((s) => t(`tutor.steps.${s}`)));

// which loading / error message the modal shows (feedback runs at step 4)
const loadingKind = computed(
  () => (['extract', 'search', 'syllabus', 'feedback'] as const)[store.step - 1] || 'extract'
);

// finished steps fold into a one-line recap; "Edit" opens one again
const expanded = ref<Record<number, boolean>>({});
const isFolded = (n: number) => n < store.step && !expanded.value[n];

// unchanged files keep the later steps: fold the documents step again and go back to where
// the user was (the step usually stays the same, so the watcher below does not do it)
const continueFromDocuments = async () => {
  if (await store.handleSummaryFiles()) {
    expanded.value[1] = false;
    scrollToAnchor(`target-${store.step}`);
  }
};

const stepToAction: Record<1 | 2 | 3 | 4, (arg?: any) => Promise<void>> = {
  1: continueFromDocuments,
  2: store.retrieveTutorSearch,
  3: store.handleCreateSyllabus,
  4: store.handleDownloadSyllabus
};

const recap = computed(() => ({
  1: t('tutor.documentsStep.recap', {
    files: Object.keys(store.newFilesToSearch).join(', '),
    lang: t(`lang.${store.syllabusLanguage}`)
  }),
  2: t('tutor.summaryStep.recap', store.summaries.length),
  3: store.selectedSources.length
    ? t('tutor.resourcesStep.selected', store.selectedSources.length)
    : t('tutor.resourcesStep.recapAll')
}));

watch(
  () => store.step,
  async (step) => {
    expanded.value = {};
    await nextTick();
    scrollToAnchor(`target-${step}`);
  }
);

onMounted(() => {
  scrollToAnchor(`target-${store.step}`);
});
</script>
<template>
  <div class="content-centered-wrapper">
    <TutorStepsBar :labels="stepLabels" :step="store.step" />
    <PathNotices />
    <ToasterComponent
      v-if="store.hasDownloadError"
      class="download-error"
      role="alert"
      level="error"
      headingTag="h2"
      :title="$t('tutor.downloadError.title')"
      :description="$t('tutor.downloadError.description')"
    />
    <ErrorComponent v-if="store.reloadError" />
    <StatusModal
      :isLoading="store.isLoading"
      :shouldRetryAction="store.shouldRetryAction"
      :action="stepToAction[store.step as 1 | 2 | 3 | 4]"
      :stopAction="store.stopAction"
      :kind="loadingKind"
    />

    <div class="layout-flex">
      <slot name="intro" />
      <template v-for="n in 4" :key="n">
        <section v-if="store.step >= n" :id="`target-${n}`" class="step-section">
          <StepRecap
            v-if="n < store.step"
            :label="stepLabels[n - 1]"
            :details="recap[n as 1 | 2 | 3]"
            :isOpen="expanded[n]"
            @edit="expanded[n] = !expanded[n]"
          />

          <template v-if="!isFolded(n)">
            <CursusInfo
              v-if="n === 1"
              data-test="fist-step"
              :files="store.newFilesToSearch"
              :addFiles="store.addFiles"
              :removeFile="store.removeFile"
              :fileError="store.fileError"
              :selectLang="store.selectSyllabusLanguage"
              :storedLanguage="store.syllabusLanguage"
              v-model:courseTitle="store.courseTitle"
              v-model:level="store.level"
              v-model:duration="store.duration"
              v-model:description="store.description"
              :action="stepToAction[1]"
            />
            <SummariesStep
              v-else-if="n === 2"
              :updateSummary="store.updateSummary"
              :summaries="store.summaries"
              :files="store.newFilesToSearch"
              :action="stepToAction[2]"
            />
            <ResourcesStep
              v-else-if="n === 3"
              data-test="second-step"
              :sources="store.tutorSearch?.documents"
              :searchError="store.hasSearchError"
              :appendSource="store.appendSource"
              :selectedSources="store.selectedSources"
              :action="stepToAction[3]"
            />
            <template v-else>
              <EditableSyllabus
                data-test="third-step"
                :syllabus="store.syllabi"
                :updateSyllabus="store.updateSyllabus"
                :giveFeedback="store.giveFeedback"
                :feedbackHistory="store.feedbackHistory"
                :action="stepToAction[4]"
                :restart="store.restart"
                :updateSyllabusInDB="store.updateSyllabusInDB"
              />
              <!-- the first time only, once the syllabus is downloaded: what the teacher takes away -->
              <AutoEvaluationEnd
                v-if="evaluation.isPostShown"
                id="syllabus-eval-end"
                class="mt-6"
                data-testid="syllabus-eval-end"
                :answers="evaluation.postAnswers"
                :linkQuestion="$t('autoEvaluation.syllabus.linkQuestion')"
                :willUseQuestion="$t('autoEvaluation.syllabus.willUse')"
                :showBack="false"
                @start="evaluation.submitPost('scratch')"
                @skip="evaluation.skipPost"
              />
            </template>
          </template>
        </section>
      </template>
    </div>
  </div>
</template>

<style scoped>
.content-centered-wrapper {
  display: flex;
  flex-direction: column;
  align-items: center;
  height: 100%;
  overflow: hidden;
}

.download-error {
  width: min(100% - 2rem, 40rem);
  margin-bottom: 0.75rem;
}

.layout-flex {
  width: 100%;
  overflow-y: auto;
  padding: 1rem 20%;
}

.step-section {
  padding: 1.5rem 0;
  scroll-margin-top: 0.5rem;
}

.step-section + .step-section {
  border-top: 1px solid var(--neutral-20);
}

@media (max-width: 1024px) {
  .layout-flex {
    padding-inline: 10%;
  }
}

@media (max-width: 768px) {
  .layout-flex {
    padding-inline: 1rem;
  }
}
</style>
