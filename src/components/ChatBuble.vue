<!-- chat buble, user is blue, machine is grey -->
<script setup lang="ts">
import AssistantAvatar from './AssistantAvatar.vue';
import DescreteButton from './ButtonComponent.vue';
import UserAvatar from './UserAvatar.vue';
import CopyIcon from './icons/CopyIcon.vue';
import TooltipComponent from './TooltipComponent.vue';
import { renderMarkdown } from '@/utils/markdown';
import { citationsToHtml, sourceCard, type SourceCard } from '@/utils/citations';
import type { Document } from '@/types';
import { computed, onBeforeUnmount, ref, watch, type Ref } from 'vue';

const copied = ref(false);
const timeOut: Ref<null | number> = ref(null);

const props = defineProps<{
  message: string;
  isUSer: boolean;
  isLast: boolean;
  shouldDisable: boolean;
  // documents returned in the conversation, by URL (details of the citation chips)
  sources?: Record<string, Document>;
}>();

// user messages are shown as typed, only the answers are markdown
const answerHtml = computed(() =>
  props.isUSer ? '' : renderMarkdown(citationsToHtml(props.message), { externalLinks: true })
);

// source card of a citation chip: opens on hover (mouse) or tap, closes on leave, Escape or ×
const card: Ref<(SourceCard & { top: number; left: number }) | null> = ref(null);
let closeTimer: number | undefined;
const chipOf = (event: Event) =>
  (event.target as HTMLElement | null)?.closest?.('a.cite-chip') as HTMLAnchorElement | null;
const openCard = (chip: HTMLAnchorElement) => {
  window.clearTimeout(closeTimer);
  const url = chip.dataset.citeUrl || chip.href;
  const rect = chip.getBoundingClientRect();
  const left = Math.max(8, Math.min(rect.left, window.innerWidth - 360));
  card.value = { ...sourceCard(url, props.sources?.[url]), top: rect.bottom + 6, left };
};
// a card opened by a click stays until × or Escape; a hover preview closes when the pointer leaves
let pinned = false;
const closeSoon = () => {
  if (pinned) return;
  window.clearTimeout(closeTimer);
  closeTimer = window.setTimeout(() => (card.value = null), 250);
};
const keepOpen = () => window.clearTimeout(closeTimer);
// the matching entry of the source panel, by the citation's exact URL (never by its number: an earlier
// answer's numbers refer to that turn's documents); opens a collapsed panel, scrolls to it and highlights it
const focusPanelSource = (url: string): boolean => {
  const entry = Array.from(document.querySelectorAll<HTMLElement>('[data-source-url]')).find(
    (el) => el.getAttribute('data-source-url') === url
  );
  if (!entry) return false;
  document.querySelector<HTMLButtonElement>('.sidebar-toggle[aria-expanded="false"]')?.click();
  window.setTimeout(() => {
    entry.scrollIntoView?.({ behavior: 'smooth', block: 'center' });
    entry.classList.add('is-cited');
    window.setTimeout(() => entry.classList.remove('is-cited'), 2500);
  }, 50);
  return true;
};
const onContentClick = (event: MouseEvent) => {
  const chip = chipOf(event);
  if (!chip || event.ctrlKey || event.metaKey) return;
  event.preventDefault();
  // a click shows the source in the panel; a source no longer listed there gets the source card
  card.value = null;
  pinned = false;
  if (!focusPanelSource(chip.dataset.citeUrl || chip.href)) {
    openCard(chip);
    pinned = true;
  }
};
const onContentOver = (event: MouseEvent) => {
  const chip = chipOf(event);
  if (chip && !pinned) openCard(chip);
};
const closeCard = () => {
  pinned = false;
  card.value = null;
};
const onContentOut = (event: MouseEvent) => {
  if (chipOf(event)) closeSoon();
};
// Escape closes an open card wherever the focus is (the card itself is never focused)
const onDocumentKeydown = (event: KeyboardEvent) => {
  if (event.key === 'Escape') closeCard();
};
watch(card, (open, wasOpen) => {
  if (open && !wasOpen) document.addEventListener('keydown', onDocumentKeydown);
  if (!open && wasOpen) document.removeEventListener('keydown', onDocumentKeydown);
});
onBeforeUnmount(() => document.removeEventListener('keydown', onDocumentKeydown));

const copyMessage = (msg: string) => {
  if (timeOut.value) {
    window.clearTimeout(timeOut.value);
  }

  copied.value = true;
  navigator.clipboard.writeText(msg);
  timeOut.value = window.setTimeout(() => {
    copied.value = false;
  }, 1000);
};
</script>
<template>
  <div v-if="message" class="chat-bubble" :class="{ 'last-message': isLast }">
    <div class="cahtAvatar">
      <UserAvatar v-if="isUSer" />
      <AssistantAvatar v-else />
    </div>
    <p v-if="isUSer" class="chat-bubble-content user-message">{{ message }}</p>
    <p
      v-else
      class="chat-bubble-content"
      v-html="answerHtml"
      @click="onContentClick"
      @mouseover="onContentOver"
      @mouseout="onContentOut"
    />
    <Teleport to="body">
      <div
        v-if="card"
        class="cite-card"
        role="dialog"
        :style="{ top: `${card.top}px`, left: `${card.left}px` }"
        @mouseenter="keepOpen"
        @mouseleave="closeSoon"
        @keydown.esc="closeCard"
      >
        <button class="cite-card-close" :aria-label="$t('citation.close')" @click="closeCard">
          ×
        </button>
        <a class="cite-card-title" :href="card.url" target="_blank" rel="noopener noreferrer">
          {{ card.title }}
        </a>
        <div v-if="card.byline" class="cite-card-byline">{{ card.byline }}</div>
        <blockquote v-if="card.passage" class="cite-card-passage">{{ card.passage }}</blockquote>
        <a class="cite-card-open" :href="card.url" target="_blank" rel="noopener noreferrer">
          {{ $t('citation.openSource') }} ↗
        </a>
      </div>
    </Teleport>
    <div class="details">
      <DescreteButton
        class="detail-button"
        :aria-label="$t('copy')"
        isDiscreet
        v-if="!isUSer && !shouldDisable"
        @click="copyMessage(message)"
      >
        <CopyIcon class="icon-action" />
        <TooltipComponent class="tltip" :tooltipText="copied ? $t('copied') : $t('copy')" />
      </DescreteButton>
    </div>
  </div>
</template>

<style scoped>
.tltip {
  display: none;
}

.detail-button {
  position: relative;
  &:hover {
    .tltip {
      display: block;
    }
  }
}
.icon-action {
  width: 1rem;
  color: var(--neutral-80);
  height: 1rem;
}
.chat-bubble {
  display: flex;
  flex-direction: row;
  width: 100%;
  height: auto;
  color: var(--neutral-80);
  padding: 1.25rem 1rem;
  gap: 1rem;
  text-align: left;
}
.chat-bubble.last-message {
  padding-bottom: 5rem;
}

.cahtAvatar {
  flex-shrink: 0;
  height: 1.5rem;
  margin-bottom: 0.9rem;
}

.chat-bubble-content {
  overflow: visible;
  margin: auto 0;
  border-radius: 0;
  flex: 1;
  min-width: 0;
  margin-left: 0;
  & > a {
    color: var(--primary);
  }
  &.user-message {
    white-space: pre-wrap;
  }
  /* markdown comes in via v-html, so lists need :deep to get an indent; otherwise the numbers sit in the margin */
  & :deep(ol),
  & :deep(ul) {
    padding-left: 1.5em;
  }
  /* citation chips (verified sources) and their numbers in the reference list */
  & :deep(a.cite-chip),
  & :deep(.cite-ref) {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-width: 1.15rem;
    height: 1.15rem;
    padding: 0 0.3rem;
    margin: 0 0.1rem;
    border-radius: 999px;
    background: var(--neutral-10);
    border: 1px solid var(--neutral-20);
    color: var(--neutral-70);
    font-size: 0.7rem;
    font-weight: 600;
    line-height: 1;
    text-decoration: none;
    vertical-align: 0.15em;
  }
  & :deep(a.cite-chip) {
    cursor: pointer;
  }
  & :deep(a.cite-chip:hover),
  & :deep(a.cite-chip:focus-visible) {
    border-color: var(--primary);
    color: var(--primary-dark);
  }
}

.cite-card {
  position: fixed;
  z-index: 1000;
  width: min(350px, calc(100vw - 16px));
  padding: 0.75rem 0.9rem;
  border-radius: 0.6rem;
  background: var(--neutral-0, #fff);
  border: 1px solid var(--neutral-20);
  box-shadow: 0 6px 24px rgba(0, 0, 0, 0.12);
  font-size: 0.82rem;
  color: var(--neutral-80);
  text-align: left;
}
.cite-card-close {
  position: absolute;
  top: 0.2rem;
  right: 0.4rem;
  border: none;
  background: none;
  font-size: 1.1rem;
  cursor: pointer;
  color: var(--neutral-60);
}
.cite-card-title {
  display: block;
  padding-right: 1rem;
  font-weight: 600;
  color: var(--primary-dark);
}
.cite-card-byline {
  margin-top: 0.2rem;
  color: var(--neutral-60);
}
.cite-card-passage {
  margin: 0.5rem 0;
  padding-left: 0.6rem;
  border-left: 2px solid var(--neutral-20);
  max-height: 9rem;
  overflow: auto;
  font-style: italic;
}
.cite-card-open {
  font-weight: 600;
  color: var(--primary);
}

@media (max-width: 1450px) {
  .chat-bubble.last-message {
    padding-bottom: 1rem;
  }
}

@media (max-width: 576px) {
  .chat-bubble-content {
    display: flex;
    flex-direction: column;
  }
}

@media (max-width: 992px) {
  /* keep avatar beside the text; the copy button wraps under the message, aligned with the text */
  .chat-bubble {
    flex-wrap: wrap;
    gap: 0.5rem 0.75rem;
    padding: 1rem 0.5rem;
  }

  .details {
    flex-basis: 100%;
    display: flex;
    padding-left: 2.75rem;
  }

  .chat-bubble.last-message {
    padding-bottom: 5rem;
  }
}
</style>
