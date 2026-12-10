<script setup lang="ts">
// a tone colours a status (the syllabus path); isFull keeps a status's whole text
defineProps<{ content: string; tone?: 'primary' | 'warning'; isFull?: boolean }>();
</script>

<template>
  <div class="pill" :class="tone && `is-${tone}`">
    {{ !isFull && content.length > 20 ? content.slice(0, 17) + '...' : content }}
    <slot name="actions"> </slot>
  </div>
</template>

<style scoped>
.pill {
  display: inline-flex;
  align-items: center;
  gap: 0.25rem;
  height: 1.625rem;
  padding: 0 0.375rem 0 0.625rem;
  border: 1px solid var(--neutral-15);
  border-radius: 999px;
  background-color: var(--neutral-10);
  color: var(--neutral-90);
  font-size: 0.8rem;
  font-weight: 500;
  line-height: 1;
  cursor: default;
}

.pill.is-primary,
.pill.is-warning {
  padding-right: 0.625rem;
  border-color: transparent;
  font-weight: 600;
}

.pill.is-primary {
  background-color: var(--primary-lighter);
  color: var(--primary-dark);
}

.pill.is-warning {
  background-color: var(--lpi-yellow-lighter);
}
</style>
