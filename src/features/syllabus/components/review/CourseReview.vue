<script setup lang="ts">
import { computed } from 'vue';
import ButtonComponent from '@/components/ButtonComponent.vue';
import CourseChoice from '@/features/syllabus/components/review/CourseChoice.vue';
import CourseInfoLines from '@/features/syllabus/components/review/CourseInfoLines.vue';
import CourseOverviewLine from '@/features/syllabus/components/review/CourseOverviewLine.vue';
import CoursePlanReview from '@/features/syllabus/components/review/CoursePlanReview.vue';
import ObjectivesReview from '@/features/syllabus/components/review/ObjectivesReview.vue';
import TopicsReview from '@/features/syllabus/components/review/TopicsReview.vue';
import TeachingContext from '@/features/syllabus/components/TeachingContext.vue';
import StepFooter from '@/features/syllabus/components/StepFooter.vue';
import { useCourseStore } from '@/features/syllabus/stores/course';

// "check your course": has WeLearn understood the course? a short course card (title,
// discipline, level, overview, main topics and outline), the learning objectives, and how it is
// taught. each part has its own Edit; only a real doubt is marked for the teacher
const store = useCourseStore();

// a syllabus or a course plan are what this screen expects; a lesson or an article are not
const isSyllabus = computed(
  () => !store.detectedType || ['syllabus', 'course_plan'].includes(store.detectedType)
);

// how the course is taught: optional and folded, its summary says what the syllabus stated
const CONTEXT_KEYS = [
  'sessions',
  'sessionLength',
  'sessionType',
  'sessionMode',
  'classSize'
] as const;
const contextSummary = computed(
  () => CONTEXT_KEYS.filter((key) => store.prefilled.includes(key)).length
);
</script>

<template>
  <div class="course-review">
    <h1 class="title is-4 is-size-5-mobile">{{ $t('tutor.steps.check') }}</h1>
    <p class="subtitle is-6">{{ $t('tutor.check.description') }}</p>

    <!-- notes on the reading itself, only when they apply -->
    <p v-if="store.isReadingPartial" class="detected" role="status" data-testid="reading-partial">
      {{ $t('tutor.check.readingPartial') }}
    </p>
    <p v-if="!isSyllabus" class="detected" role="status" data-testid="not-syllabus">
      {{
        $t('tutor.check.notSyllabus', {
          type: $t(`tutor.check.types.${store.detectedType}`, String(store.detectedType))
        })
      }}
    </p>
    <CourseChoice
      v-if="store.coursesFound.length > 1"
      :courses="store.coursesFound"
      @choose="store.chooseCourse"
    />

    <div class="course-card" data-testid="course">
      <dl>
        <CourseInfoLines />
        <CourseOverviewLine />
        <TopicsReview />
        <CoursePlanReview />
      </dl>
    </div>

    <ObjectivesReview />

    <details class="context" data-testid="teaching-context-more">
      <summary>
        {{ $t('tutor.course.contextTitle') }}
        <span class="muted">
          {{ $t('tutor.course.optional') }}
          <template v-if="contextSummary">
            · {{ $t('tutor.course.contextRead', contextSummary) }}
          </template>
        </span>
      </summary>
      <p class="muted mt-2 mb-3">{{ $t('tutor.course.contextHint') }}</p>
      <TeachingContext
        isPlain
        :keys="[...CONTEXT_KEYS]"
        :context="store.teachingContext"
        :prefilled="store.prefilled"
        :evidence="store.contextEvidence"
        :aiFilled="store.aiFilled"
        :updateContext="store.updateContext"
      />
    </details>

    <StepFooter :hint="store.canConfirm ? undefined : $t('tutor.check.needObjective')">
      <ButtonComponent
        color="primary"
        data-testid="confirm-course"
        :disabled="!store.canConfirm"
        @click="store.confirmReview"
      >
        {{ $t('tutor.check.action') }} →
      </ButtonComponent>
    </StepFooter>
  </div>
</template>

<style scoped>
.course-review {
  width: 100%;
}

.muted {
  font-size: 0.85rem;
  color: var(--neutral-70);
}

/* a note on the reading itself: something to check, not an error */
.detected {
  margin-top: 0.75rem;
  padding: 0.5rem 0.75rem;
  border-radius: 4px;
  background: var(--lpi-yellow-lighter);
  font-size: 0.9rem;
}

.course-card {
  margin-top: 1.25rem;
}

/* the objectives below draw their own line */
.course-card :deep(.review-line:last-child) {
  border-bottom: none;
}

.context {
  margin-top: 1.25rem;
  padding-top: 0.9rem;
  border-top: 1px solid var(--neutral-20);
  summary {
    font-weight: 600;
    cursor: pointer;
  }
}
</style>
