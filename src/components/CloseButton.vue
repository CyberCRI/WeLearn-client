<script setup lang="ts">
import CloseIcon from '@/components/icons/CloseIcon.vue';

// the label of the button, read by screen readers: "close" unless something more precise fits
defineProps<{ label?: string }>();
</script>

<template>
  <button type="button" class="close-button" :aria-label="label ?? $t('close')">
    <CloseIcon />
  </button>
</template>

<style scoped>
.close-button {
  display: flex;
  padding: 0.25rem;
  border: none;
  border-radius: 0.375rem;
  background: none;
  color: var(--neutral-70);
  cursor: pointer;
  &:hover {
    background-color: var(--neutral-10);
    color: var(--neutral-100);
  }
  &:focus-visible {
    outline: 2px solid var(--primary-dark);
  }
}
</style>
