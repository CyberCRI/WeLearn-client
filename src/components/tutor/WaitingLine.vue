<script setup lang="ts">
// a part of the syllabus path still working: a pulsing dot and what it is doing, announced to
// screen readers
</script>

<template>
  <p class="waiting" role="status"><span class="dot" aria-hidden="true" /><slot /></p>
</template>

<style scoped>
.waiting {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  color: var(--neutral-80);
}

.dot {
  flex-shrink: 0;
  width: 0.6rem;
  height: 0.6rem;
  border-radius: 50%;
  background: var(--lpi-violet);
  animation: pulse 1.2s ease-in-out infinite;
}

@keyframes pulse {
  50% {
    opacity: 0.3;
  }
}

@media (prefers-reduced-motion: reduce) {
  .dot {
    animation: none;
  }
}
</style>
