<script setup lang="ts">
import TooltipComponent from '@/components/TooltipComponent.vue';

// the one way the syllabus path marks a doubt: a small "To check" badge, its reason on hover or
// keyboard focus. without a label, only the ⓘ (an explanation, not a doubt)
defineProps<{ label: string; detail: string }>();
</script>

<template>
  <span
    class="ai-note"
    :class="{ 'is-badge': label }"
    tabindex="0"
    :aria-label="`${label}: ${detail}`"
  >
    {{ label }} <span class="info" aria-hidden="true">ⓘ</span>
    <TooltipComponent class="tltip" :tooltipText="detail" />
  </span>
</template>

<style scoped>
.ai-note {
  position: relative;
  display: inline-flex;
  align-items: center;
  gap: 0.2rem;
  margin-left: 0.4rem;
  font-size: 0.8rem;
  color: var(--neutral-70);
  white-space: nowrap;
  cursor: help;
  &.is-badge {
    padding: 0.05rem 0.5rem;
    border-radius: 999px;
    background: var(--lpi-yellow-lighter);
    color: var(--neutral-90);
    font-weight: 600;
  }
  &:hover .tltip,
  &:focus-visible .tltip {
    display: block;
  }
  &:focus-visible {
    outline: 2px solid var(--primary-dark);
    outline-offset: 2px;
  }
}

.tltip {
  display: none;
}

.info {
  font-size: 0.85rem;
}
</style>
