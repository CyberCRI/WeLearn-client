<script setup lang="ts">
import { computed } from 'vue';
import ReviewField from '@/features/syllabus/components/ReviewField.vue';
import ReviewLine from '@/features/syllabus/components/review/ReviewLine.vue';
import { useCourseStore } from '@/features/syllabus/stores/course';
import { overviewKind as kindOf } from '@/features/syllabus/utils/courseReview';

// the overview: WeLearn's short summary; without one, the syllabus's own description when it is
// a clear one. a description that holds more (programme information) stays in the store, unshown.
// without either, the line says so and offers to add one
const store = useCourseStore();

const overviewKind = computed(() => kindOf(store.courseSummary, store.courseDescription));
</script>

<template>
  <ReviewLine :label="$t('tutor.check.overviewLabel')" data-testid="description-part">
    <ReviewField
      v-if="!overviewKind"
      :field="null"
      :missingText="$t('tutor.check.notFound')"
      :addLabel="'+ ' + $t('tutor.check.add')"
      data-testid="add-overview-description"
      @save="store.setDescription"
    />
    <ReviewField
      v-else-if="overviewKind === 'summary'"
      :field="store.courseSummary"
      isCollapsible
      :editLabel="$t('tutor.check.editField', { field: $t('tutor.check.overviewLabel') })"
      data-testid="summary"
      @save="store.setSummary"
      @restore="store.restoreSummary"
    />
    <ReviewField
      v-else
      :field="store.courseDescription"
      isCollapsible
      :editLabel="$t('tutor.check.editField', { field: $t('tutor.check.overviewLabel') })"
      data-testid="description"
      @save="store.setDescription"
      @restore="store.restoreDescription"
    />
  </ReviewLine>
</template>
