<script setup lang="ts">
import DraftControl from '@/features/syllabus/components/draft/DraftControl.vue';
import { useCourseDraftStore } from '@/features/syllabus/stores/courseDraft';

// the bottom bar of a step of the "I have a course" path, always in reach: the save status on the
// left, why the main button waits (if it does) and the main button on the right
defineProps<{ hint?: string }>();
const draft = useCourseDraftStore();
</script>

<template>
  <div class="step-footer" data-testid="step-footer">
    <DraftControl v-if="draft.isSavable" />
    <div class="actions">
      <slot name="status" />
      <span v-if="hint" class="hint" data-testid="footer-hint">{{ hint }}</span>
      <slot />
    </div>
  </div>
</template>

<style scoped>
/* sticks to the bottom of the scrolling page, so the next step is never out of sight */
.step-footer {
  position: sticky;
  bottom: 0;
  z-index: 2;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem 1rem;
  margin-top: 1.5rem;
  padding: 0.75rem 0;
  border-top: 1px solid var(--neutral-20);
  background: var(--neutral-0);
}

/* kept on the right, also when it wraps under the save status */
.actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: flex-end;
  gap: 0.5rem 1rem;
  margin-left: auto;
}

.hint {
  font-size: 0.85rem;
  color: var(--neutral-70);
}
</style>
