<!-- the source card of a citation chip: one for the whole chat, placed under the chip -->
<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, useId } from 'vue';
import CloseButton from '@/components/CloseButton.vue';
import { useMetricsStore } from '@/stores/metrics';
import { useChatStore } from '@/features/chat/stores/chat';
import type { SourceCard } from '@/utils/citations';

const props = defineProps<{ card: SourceCard; top: number; left: number }>();
const emit = defineEmits<{ close: []; mouseenter: []; mouseleave: [] }>();

const titleId = useId();
const metricsStore = useMetricsStore();
const chatStore = useChatStore();

// an open source counts like one opened from the sources panel
const handleOpen = () => {
  if (props.card.documentId) {
    metricsStore.recordClickedDocument(
      props.card.documentId,
      chatStore.lastMessageId,
      chatStore.currentThreadId
    );
  }
};

// placed once: a scroll would leave it away from its chip
const handleKeydown = (event: KeyboardEvent) => {
  if (event.key === 'Escape') emit('close');
};
const cardElement = ref<HTMLElement | null>(null);
const handleScroll = (event: Event) => {
  // its own passage scrolls too
  if (!cardElement.value?.contains(event.target as Node)) emit('close');
};
onMounted(() => {
  document.addEventListener('keydown', handleKeydown);
  document.addEventListener('scroll', handleScroll, true);
});
onBeforeUnmount(() => {
  document.removeEventListener('keydown', handleKeydown);
  document.removeEventListener('scroll', handleScroll, true);
});
</script>

<template>
  <Teleport to="body">
    <div
      ref="cardElement"
      class="citation-card"
      role="dialog"
      :aria-labelledby="titleId"
      data-testid="citation-card"
      :style="{ top: `${top}px`, left: `${left}px` }"
      @mouseenter="emit('mouseenter')"
      @mouseleave="emit('mouseleave')"
    >
      <CloseButton class="citation-card__close" @click="emit('close')" />
      <a
        :id="titleId"
        class="citation-card__title"
        :href="card.url || undefined"
        target="_blank"
        rel="noopener noreferrer"
        @click="handleOpen"
        @auxclick.middle="handleOpen"
      >
        {{ card.title }}
      </a>
      <p v-if="card.byline" class="citation-card__byline">{{ card.byline }}</p>
      <blockquote v-if="card.passage" class="citation-card__passage">{{ card.passage }}</blockquote>
      <a
        v-if="card.url"
        class="citation-card__open"
        :href="card.url"
        target="_blank"
        rel="noopener noreferrer"
        @click="handleOpen"
        @auxclick.middle="handleOpen"
      >
        {{ $t('citation.openSource') }}
      </a>
    </div>
  </Teleport>
</template>

<style scoped>
.citation-card {
  position: fixed;
  z-index: 1000;
  width: min(22rem, calc(100vw - 1rem));
  padding: 0.75rem 0.9rem;
  border: 1px solid var(--neutral-20);
  border-radius: 0.6rem;
  background: var(--neutral-0);
  box-shadow: 0.25rem 0.25rem 0.75rem var(--neutral-20);
  font-size: 0.82rem;
  color: var(--neutral-80);
}
.citation-card__close {
  position: absolute;
  top: 0.25rem;
  right: 0.25rem;
}
.citation-card__title {
  display: block;
  padding-right: 1.75rem;
  font-weight: 600;
  color: var(--primary-dark);
}
.citation-card__byline {
  margin-top: 0.2rem;
  color: var(--neutral-70);
}
.citation-card__passage {
  max-height: 9rem;
  margin: 0.5rem 0;
  padding-left: 0.6rem;
  overflow: auto;
  border-left: 2px solid var(--neutral-20);
  font-style: italic;
}
.citation-card__open {
  font-weight: 600;
  color: var(--primary);
}
</style>
