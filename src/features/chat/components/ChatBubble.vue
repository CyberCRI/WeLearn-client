<!-- chat buble, user is blue, machine is grey -->
<script setup lang="ts">
import AssistantAvatar from './AssistantAvatar.vue';
import DescreteButton from '../../../components/ButtonComponent.vue';
import UserAvatar from './UserAvatar.vue';
import CopyIcon from '../../../components/icons/CopyIcon.vue';
import TooltipComponent from '../../../components/TooltipComponent.vue';
import { renderMarkdown } from '@/utils/markdown';
import i18n from '@/localisation/i18n';
import { computed, ref, type Ref } from 'vue';

const copied = ref(false);
const timeOut: Ref<null | number> = ref(null);

const props = defineProps<{
  message: string;
  isUSer: boolean;
  isLast: boolean;
  // citations the api took out of this answer
  citationsRemoved?: number;
  shouldDisable: boolean;
}>();

// the citation chips of the answer: the chat shows their source (card or sources panel)
const emit = defineEmits<{
  citePreview: [url: string, chip: DOMRect];
  citeLeave: [];
  citeOpen: [url: string, chip: DOMRect];
  // a link of the answer opened in a new tab: a chip by a ctrl/⌘ or middle click, or a plain link
  sourceOpen: [url: string];
}>();

const citationLabel = (number: number) => i18n.global.t('citation.chipLabel', { number });

// user messages are shown as typed, only the answers are markdown
const answerHtml = computed(() =>
  props.isUSer ? '' : renderMarkdown(props.message, { externalLinks: true, citationLabel })
);

const chipOf = (event: Event) =>
  (event.target as Element | null)?.closest?.<HTMLAnchorElement>('a.cite-chip') ?? null;
const handleCitePreview = (event: Event) => {
  const chip = chipOf(event);
  if (chip) emit('citePreview', chip.dataset.citeUrl ?? '', chip.getBoundingClientRect());
};
const handleCiteLeave = (event: Event) => {
  if (chipOf(event)) emit('citeLeave');
};
const linkOf = (event: Event) =>
  (event.target as Element | null)?.closest?.<HTMLAnchorElement>('a[href]') ?? null;
const linkUrl = (link: HTMLAnchorElement) =>
  link.dataset.citeUrl ?? link.getAttribute('href') ?? '';
const handleLinkClick = (event: MouseEvent) => {
  const link = linkOf(event);
  if (!link) return;
  // ctrl/⌘-click still opens the document in a new tab
  if (link.classList.contains('cite-chip') && !event.ctrlKey && !event.metaKey) {
    event.preventDefault();
    emit('citeOpen', linkUrl(link), link.getBoundingClientRect());
    return;
  }
  emit('sourceOpen', linkUrl(link));
};
const handleLinkMiddleClick = (event: MouseEvent) => {
  const link = linkOf(event);
  if (link) emit('sourceOpen', linkUrl(link));
};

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
    <div v-else class="chat-bubble-answer">
      <p
        class="chat-bubble-content"
        v-html="answerHtml"
        @click="handleLinkClick"
        @auxclick.middle="handleLinkMiddleClick"
        @mouseover="handleCitePreview"
        @mouseout="handleCiteLeave"
        @focusin="handleCitePreview"
        @focusout="handleCiteLeave"
      />
      <p
        v-if="(citationsRemoved ?? 0) > 0"
        class="is-size-7 has-text-grey mt-2"
        data-testid="citations-removed-notice"
      >
        {{ $t('citationsRemoved') }}
      </p>
    </div>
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

.chat-bubble-answer {
  flex: 1;
  min-width: 0;
  margin: auto 0;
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
  /* a citation: its number, the document it points to in the card and the sources panel */
  & :deep(a.cite-chip) {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-width: 1.15rem;
    height: 1.15rem;
    padding: 0 0.3rem;
    margin: 0 0.1rem;
    border: 1px solid var(--neutral-20);
    border-radius: 999px;
    background: var(--neutral-10);
    color: var(--neutral-70);
    font-size: 0.7rem;
    font-weight: 600;
    line-height: 1;
    text-decoration: none;
    vertical-align: 0.15em;
    &:hover,
    &:focus-visible {
      border-color: var(--primary);
      color: var(--primary-dark);
    }
  }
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
