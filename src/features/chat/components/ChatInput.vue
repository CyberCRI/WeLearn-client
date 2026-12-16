<script setup lang="ts">
import { useChatStore } from '@/features/chat/stores/chat';
import SendIcon from '../../../components/icons/SendIcon.vue';
import { computed, ref, watch } from 'vue';

const store = useChatStore();
const parent = ref<HTMLElement | null>(null);
// true when the question is accepted: the text is cleared only then
const props = defineProps<{ action: (question: string) => boolean | Promise<boolean> }>();

const isBlank = (value: string) => value.replace(/(\r\n|\n|\r)/gm, '').trim().length === 0;
// the user can type the next question while an answer streams, only sending waits
const canSend = computed(() => !store.isAnswering && !isBlank(store.chatInput));

// the hidden copy in the wrapper sizes the textarea, so it follows every change of the text
watch(
  () => store.chatInput,
  (value) => {
    if (parent.value) {
      parent.value.dataset.replicatedValue = value;
    }
  },
  { flush: 'post' }
);

const handleSend = async () => {
  if (!canSend.value) {
    return;
  }
  const question = store.chatInput;
  const result = props.action(question);
  if (result === false) {
    return;
  }
  // the store refuses a question synchronously, but its promise only settles once the answer has
  // streamed: clear now so the next question can be typed meanwhile, and put the text back if it
  // was refused (the guest quota is used up) and nothing new was typed
  store.clearInput();
  if (result !== true && !(await result) && store.chatInput === '') {
    store.chatInput = question;
  }
};
</script>

<template>
  <div class="chat-input-wrapper">
    <div class="grow-wrap" ref="parent">
      <textarea
        class="chat-input"
        :placeholder="$t('chatInputPlaceholder')"
        :aria-label="$t('chatInputLabel')"
        v-model="store.chatInput"
        @keydown.enter.exact.prevent="handleSend"
      ></textarea>
    </div>
    <button
      type="button"
      class="action"
      :aria-label="$t('chatSendButton')"
      :disabled="!canSend"
      @click="handleSend"
    >
      <SendIcon />
    </button>
  </div>
</template>

<style scoped>
.action {
  display: flex;
  padding: 0;
  border: none;
  background: none;
  color: inherit;
  cursor: pointer;
}
.action:disabled {
  cursor: not-allowed;
  opacity: 0.5;
}
.action:focus-visible {
  outline: 2px solid var(--primary-dark);
  outline-offset: 2px;
  border-radius: 4px;
}
.chat-input-wrapper {
  display: flex;
  align-items: center;
  background-color: var(--neutral-0);
  gap: 0.5rem;
}

.grow-wrap {
  /* easy way to plop the elements on top of each other and have them both sized based on the tallest one's height */
  display: grid;
  width: 100%;
}

.grow-wrap::after {
  /* Note the weird space! Needed to preventy jumpy behavior */
  padding: 0px;
  content: attr(data-replicated-value) ' ';

  /* This is how textarea text behaves */
  white-space: pre-wrap;
  word-break: break-all;

  background-color: yellow;

  min-height: 1.6rem;
  /* Hidden from view, clicks, and screen readers */
  visibility: hidden;
}

.grow-wrap > textarea,
.grow-wrap::after {
  /* Identical styling required!! */
  font: inherit;
  line-height: 1.4;
  font-family: sans-serif;
  overflow: scroll;

  max-height: 300px;
  /* textarea and ::after should occupy the first (and only) cell of the grid: */
  grid-area: 1 / 1 / 2 / 2;
}

.grow-wrap > textarea {
  display: block;
  /* You could leave this, but after a user resizes, then it ruins the auto sizing */
  border: none;
  resize: none;
  line-height: 1.4;
  outline: none;
  padding: 0;
  margin: 0;
  height: 100%;
  scroll-padding: 0;

  /* Firefox shows scrollbar on growth, you can hide like this. */
  overflow-x: hidden;
}
textarea:focus::-webkit-input-placeholder {
  color: transparent;
}
textarea:focus:-moz-placeholder {
  color: transparent;
} /* FF 4-18 */
textarea:focus::-moz-placeholder {
  color: transparent;
} /* FF 19+ */
textarea:focus:-ms-input-placeholder {
  color: transparent;
}

@media (max-width: 950px) {
  .grow-wrap {
    /* easy way to plop the elements on top of each other and have them both sized based on the tallest one's height */
    padding-top: 0.25rem;
    padding-left: 0.25rem;
    display: grid;
    width: 100%;
  }

  .grow-wrap > textarea,
  .grow-wrap::after {
    line-height: 1;
    max-height: 200px;
  }

  .grow-wrap > textarea {
    font-size: 0.95em;
    color: var(--neutral-100);
    line-height: 1;
  }
}
</style>
