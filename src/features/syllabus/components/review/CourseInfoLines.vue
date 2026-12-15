<script setup lang="ts">
import { ref } from 'vue';
import AiNote from '@/features/syllabus/components/AiNote.vue';
import ButtonComponent from '@/components/ButtonComponent.vue';
import EditButton from '@/features/syllabus/components/EditButton.vue';
import TeachingContext from '@/features/syllabus/components/TeachingContext.vue';
import ReviewLine from '@/features/syllabus/components/review/ReviewLine.vue';
import { useCourseStore } from '@/features/syllabus/stores/course';
import { OVERVIEW_KEYS, type OverviewKey } from '@/features/syllabus/utils/courseReview';
import { capitalise } from '@/utils/strings';

// the title, discipline and level, always on their own line in the same order: what WeLearn
// found, correctable, or "not found" with a way to add it. nothing moves while the teacher types
const store = useCourseStore();

const editingKey = ref<OverviewKey | null>(null);

// a level is one of the quick choices (its label); a discipline shows with a capital, stored as
// the syllabus wrote it
const levelKey = (key: OverviewKey) =>
  key === 'level' ? `tutor.course.levels.${store.teachingContext.level}` : null;
const displayValue = (key: OverviewKey) => {
  const value = String(store.teachingContext[key] || '');
  return key === 'discipline' ? capitalise(value) : value;
};
</script>

<template>
  <ReviewLine
    v-for="key in OVERVIEW_KEYS"
    :key="key"
    :label="$t(`tutor.course.fields.${key}`)"
    :data-testid="`overview-${key}`"
  >
    <template v-if="editingKey === key">
      <TeachingContext
        isPlain
        :keys="[key]"
        :context="store.teachingContext"
        :prefilled="store.prefilled"
        :updateContext="store.updateContext"
      />
      <ButtonComponent class="is-small mt-1" data-testid="done-overview" @click="editingKey = null">
        {{ $t('tutor.check.done') }}
      </ButtonComponent>
    </template>
    <template v-else-if="!store.teachingContext[key]">
      <span class="muted" :data-testid="`missing-${key}`">{{ $t('tutor.check.notFound') }}</span>
      <ButtonComponent
        is-discreet
        class="is-small ml-2"
        :data-testid="`add-overview-${key}`"
        @click="editingKey = key"
      >
        + {{ $t('tutor.check.add') }}
      </ButtonComponent>
    </template>
    <template v-else>
      <EditButton
        class="line-action"
        :label="$t('tutor.check.editField', { field: $t(`tutor.course.fields.${key}`) })"
        data-testid="edit-overview"
        @click="editingKey = key"
      />
      <span data-testid="overview-value">{{
        levelKey(key) ? $t(levelKey(key)!) : displayValue(key)
      }}</span>
      <AiNote
        v-if="store.aiFilled.includes(key)"
        :label="$t('tutor.check.tag.check')"
        :detail="$t('tutor.check.why.aiRead')"
        data-testid="ai-filled"
      />
    </template>
  </ReviewLine>
</template>

<style scoped>
.muted {
  font-size: 0.9rem;
  color: var(--neutral-70);
}
</style>
