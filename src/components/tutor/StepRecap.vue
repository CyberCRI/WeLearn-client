<script setup lang="ts">
import ButtonComponent from '@/components/ButtonComponent.vue';

// a finished step of a syllabus path, folded into one line: ✓, the step's name, what it holds and
// a way back into it. both paths use it, so a finished step looks the same everywhere
defineProps<{ label: string; details?: string; isOpen?: boolean }>();
const emit = defineEmits<{ edit: [] }>();
</script>

<template>
  <div class="recap" :class="{ open: isOpen }">
    <span class="recap-check" aria-hidden="true">✓</span>
    <strong class="recap-label">{{ label }}</strong>
    <span class="recap-text mp-sensitive">{{ details }}</span>
    <slot />
    <ButtonComponent class="is-small is-text" data-testid="recap-edit" @click="emit('edit')">
      {{ isOpen ? $t('tutor.collapse') : $t('tutor.edit') }}
    </ButtonComponent>
  </div>
</template>

<style scoped>
.recap {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  color: var(--neutral-70);
}

.recap.open {
  margin-bottom: 1.5rem;
}

.recap-check {
  color: var(--primary-dark);
  font-weight: bold;
}

.recap-label {
  flex-shrink: 0;
  color: var(--neutral-90);
}

.recap-text {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.recap :deep(a) {
  flex-shrink: 0;
  font-size: 0.85rem;
}
</style>
