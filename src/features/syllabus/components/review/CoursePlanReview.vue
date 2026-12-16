<script setup lang="ts">
import { computed, ref } from 'vue';
import ButtonComponent from '@/components/ButtonComponent.vue';
import EditButton from '@/features/syllabus/components/EditButton.vue';
import ReviewLine from '@/features/syllabus/components/review/ReviewLine.vue';
import { useCourseStore } from '@/features/syllabus/stores/course';
import { normalise } from '@/features/syllabus/utils/courseCheck';

// the course outline (sessions, weeks or chapters) as the syllabus lays it out, a line of the
// course card right under the main topics, correctable. not shown when it only repeats them
const store = useCourseStore();

const isShown = computed(() => {
  const plan = store.coursePlan;
  if (!plan.length) return false;
  const topics = store.courseTopics.map(({ value }) => normalise(value));
  const repeated = plan.filter((line) => topics.some((topic) => normalise(line).includes(topic)));
  return plan.length > store.courseTopics.length || repeated.length < plan.length;
});

const draft = ref<string | null>(null);
const save = () => {
  store.setCoursePlan((draft.value || '').split('\n'));
  draft.value = null;
};
</script>

<template>
  <ReviewLine
    v-if="isShown || draft !== null"
    :label="$t('tutor.check.outlineTitle', { n: store.coursePlan.length })"
    data-testid="course-plan"
  >
    <form v-if="draft !== null" @submit.prevent="save">
      <p class="muted mb-1">{{ $t('tutor.check.outlineHint') }}</p>
      <textarea v-model="draft" class="textarea" rows="8" data-testid="outline-editor" />
      <div class="editor-actions">
        <ButtonComponent type="submit" color="primary" class="is-small" data-testid="save-outline">
          {{ $t('tutor.check.save') }}
        </ButtonComponent>
        <ButtonComponent
          type="button"
          is-discreet
          class="is-small"
          data-testid="cancel-outline"
          @click="draft = null"
        >
          {{ $t('tutor.check.cancel') }}
        </ButtonComponent>
      </div>
    </form>
    <template v-else>
      <EditButton
        class="line-action"
        :label="$t('tutor.check.editField', { field: $t('tutor.check.outlineName') })"
        data-testid="edit-outline"
        @click="draft = store.coursePlan.join('\n')"
      />
      <ol class="sessions">
        <li v-for="(line, index) in store.coursePlan" :key="index">{{ line }}</li>
      </ol>
    </template>
  </ReviewLine>
</template>

<style scoped>
.sessions {
  margin-left: 1.25rem;
  list-style: decimal;
  font-size: 0.95rem;
  line-height: 1.6;
}

.muted {
  font-size: 0.85rem;
  color: var(--neutral-70);
}

.editor-actions {
  display: flex;
  gap: 0.5rem;
  margin-top: 0.5rem;
}
</style>
