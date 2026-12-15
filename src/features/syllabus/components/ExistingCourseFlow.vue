<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import i18n from '@/localisation/i18n';
import TutorStepsBar from '@/features/syllabus/components/TutorStepsBar.vue';
import PathNotices from '@/features/syllabus/components/PathNotices.vue';
import CourseUpload from '@/features/syllabus/components/CourseUpload.vue';
import ReadingProgress from '@/features/syllabus/components/ReadingProgress.vue';
import CourseReview from '@/features/syllabus/components/review/CourseReview.vue';
import SustainabilityAdditions from '@/features/syllabus/components/SustainabilityAdditions.vue';
import UpdatedSyllabus from '@/features/syllabus/components/updated/UpdatedSyllabus.vue';
import StepRecap from '@/features/syllabus/components/StepRecap.vue';
import AutoEvaluationEnd from '@/components/learn/discipline/AutoEvaluationEnd.vue';
import { useConnectionsStore } from '@/features/syllabus/stores/connections';
import { useCourseStore } from '@/features/syllabus/stores/course';
import { useCourseDraftStore } from '@/features/syllabus/stores/courseDraft';
import { useSyllabusEvalStore } from '@/features/syllabus/stores/syllabusEval';
import { scrollToAnchor } from '@/utils/navigation';

const SCREENS = ['course', 'check', 'additions', 'updated'] as const;

const { t } = i18n.global;
const stepLabels = computed(() => SCREENS.map((s) => t(`tutor.steps.${s}`)));

const course = useCourseStore();
const connections = useConnectionsStore();
const evaluation = useSyllabusEvalStore();
const draft = useCourseDraftStore();

// the new step is brought into view, as in the "from scratch" path
watch(
  () => course.step,
  async (step) => {
    await nextTick();
    scrollToAnchor(`target-${step}`);
  }
);
// the form appears under a long syllabus: brought into view
watch(
  () => evaluation.isPostShown,
  (isShown) => isShown && nextTick(() => scrollToAnchor('syllabus-eval-end'))
);

// work that is not kept as a draft (a guest, or a draft removed) is lost with the page: the
// browser asks before leaving
const warnBeforeLeaving = (event: BeforeUnloadEvent) => {
  if (course.step < 2 || !course.reading || draft.isOn) return;
  event.preventDefault();
};
onMounted(() => window.addEventListener('beforeunload', warnBeforeLeaving));
onBeforeUnmount(() => window.removeEventListener('beforeunload', warnBeforeLeaving));

const progressProps = computed(() => ({
  fileName: course.file?.name ?? '',
  phase: course.phase === 'reading' ? ('reading' as const) : ('sending' as const),
  uploadProgress: course.uploadProgress,
  startedAt: course.readingStartedAt
}));

// a local link to the teacher's own file, from the recap of step 1 (it never leaves the device)
const originalUrl = ref<string | null>(null);
watch(
  () => course.file,
  (file) => {
    if (originalUrl.value) URL.revokeObjectURL(originalUrl.value);
    originalUrl.value = file && URL.createObjectURL ? URL.createObjectURL(file) : null;
  },
  { immediate: true }
);
onBeforeUnmount(() => {
  if (originalUrl.value) URL.revokeObjectURL(originalUrl.value);
});

const recap = computed(() => ({
  1: course.fileName ?? '',
  2: [
    course.courseToUpdate.title,
    t('tutor.check.recapTopics', course.courseToUpdate.topics.length),
    t(
      'tutor.check.recap',
      course.courseToUpdate.objectives.length + course.courseToUpdate.competencies.length
    )
  ]
    .filter(Boolean)
    .join(' · '),
  3: `${t('tutor.additions.selectedCount', connections.selectedConnections.length)} · ${t('tutor.additions.acceptedShort', connections.acceptedChanges.length)}`
}));
</script>
<template>
  <div class="content-centered-wrapper">
    <TutorStepsBar :labels="stepLabels" :step="course.step" @select="course.setStep" />
    <PathNotices />
    <div class="layout-flex">
      <slot name="intro" />

      <section id="target-1" class="step-section">
        <template v-if="course.isReading && course.step === 1">
          <h1 class="title is-4 is-size-5-mobile">{{ stepLabels[0] }}</h1>
          <ReadingProgress v-bind="progressProps" @cancel="course.cancelReading" />
        </template>
        <CourseUpload
          v-else-if="course.step === 1"
          :file="course.file"
          :fileError="course.fileError"
          :language="course.language"
          :readError="course.readError"
          :setFile="course.setFile"
          :removeFile="course.removeFile"
          :selectLanguage="course.selectLanguage"
          :action="course.readCourse"
        />
        <StepRecap
          v-else
          :label="stepLabels[0]"
          :details="recap[1]"
          data-testid="course-recap"
          @edit="course.setStep(1)"
        >
          <a
            v-if="originalUrl"
            :href="originalUrl"
            target="_blank"
            rel="noopener"
            data-testid="original"
          >
            {{ $t('tutor.check.openOriginal') }}
          </a>
        </StepRecap>
      </section>

      <section v-if="course.step >= 2 && course.reading" id="target-2" class="step-section">
        <!-- one course of several being read again -->
        <ReadingProgress
          v-if="course.isReading"
          v-bind="progressProps"
          @cancel="course.cancelReading"
        />
        <CourseReview v-else-if="course.step === 2" />
        <StepRecap
          v-else
          :label="stepLabels[1]"
          :details="recap[2]"
          data-testid="review-recap"
          @edit="course.setStep(2)"
        />
      </section>

      <section v-if="course.step >= 3 && course.reading" id="target-3" class="step-section">
        <SustainabilityAdditions v-if="course.step === 3" />
        <StepRecap
          v-else
          :label="stepLabels[2]"
          :details="recap[3]"
          data-testid="additions-recap"
          @edit="course.setStep(3)"
        />
      </section>

      <section v-if="course.step === 4 && course.reading" id="target-4" class="step-section">
        <UpdatedSyllabus />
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
          @start="evaluation.submitPost('existing')"
          @skip="evaluation.skipPost"
        />
      </section>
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

.layout-flex {
  width: 100%;
  overflow-y: auto;
  padding: 1rem 20% 0;
}

.step-section {
  padding: 1.5rem 0;
  scroll-margin-top: 0.5rem;
}

.step-section + .step-section {
  border-top: 1px solid var(--neutral-20);
}

/* finished steps are one line each: kept close together */
.step-section:has(> .recap) {
  padding: 0.9rem 0;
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
