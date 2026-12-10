<script setup lang="ts">
import { ref } from 'vue';
import ButtonComponent from '@/components/ButtonComponent.vue';
import ModalComponent from '@/components/ModalComponent.vue';
import type { CoursePath } from '@/types';

// "do you already have a course?": two cards, then one discreet line with "change".
// changing asks first when something was already added for the course, with the same
// confirmation as "start over" in the syllabus step
const props = defineProps<{
  path: CoursePath | null;
  hasStarted: boolean;
}>();

const emit = defineEmits<{
  choose: [path: CoursePath];
  reset: [];
}>();

const OPTIONS: { path: CoursePath; key: 'yes' | 'no' }[] = [
  { path: 'existing', key: 'yes' },
  { path: 'scratch', key: 'no' }
];

const isConfirmingChange = ref(false);

const handleChange = () => {
  if (props.hasStarted) isConfirmingChange.value = true;
  else emit('reset');
};

const handleDiscard = () => {
  isConfirmingChange.value = false;
  emit('reset');
};
</script>

<template>
  <div v-if="path" class="chosen-path" data-testid="chosen-path">
    <span>
      {{ $t('tutor.start.pathLabel') }}
      <strong>{{
        path === 'existing' ? $t('tutor.start.working') : $t('tutor.start.workingNew')
      }}</strong>
    </span>
    <span aria-hidden="true">·</span>
    <ButtonComponent class="is-small is-text" data-testid="change-path" @click="handleChange">
      {{ $t('tutor.start.change') }}
    </ButtonComponent>

    <!-- v-if: ModalComponent only reads isOpen on mount -->
    <ModalComponent
      v-if="isConfirmingChange"
      isOpen
      size="small"
      :title="$t('tutor.start.changeTitle')"
      :message="$t('tutor.start.changeWarning')"
      :onClose="() => (isConfirmingChange = false)"
    >
      <template #actions>
        <ButtonComponent data-testid="keep-working" @click="isConfirmingChange = false">
          {{ $t('tutor.start.keepWorking') }}
        </ButtonComponent>
        <ButtonComponent
          class="is-danger is-light"
          data-testid="discard-change"
          @click="handleDiscard"
        >
          {{ $t('tutor.start.discard') }}
        </ButtonComponent>
      </template>
    </ModalComponent>
  </div>

  <div v-else class="question" role="group" aria-labelledby="course-question">
    <h1 id="course-question" class="title is-4 is-size-5-mobile">
      {{ $t('tutor.start.question') }}
    </h1>
    <div class="options">
      <button
        v-for="option in OPTIONS"
        :key="option.path"
        class="option"
        :data-testid="`option-${option.path}`"
        @click="emit('choose', option.path)"
      >
        <span class="option-title">{{ $t(`tutor.start.${option.key}`) }}</span>
        <span class="option-hint">{{ $t(`tutor.start.${option.key}Hint`) }}</span>
        <span class="option-go" aria-hidden="true">→</span>
      </button>
    </div>
  </div>
</template>

<style scoped>
.question {
  padding: 1.5rem 0;
}

.options {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 1rem;
}

.option {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
  padding: 1.25rem 2.75rem 1.25rem 1.25rem;
  border: 1px solid var(--neutral-20);
  border-radius: 8px;
  background: var(--neutral-0);
  font: inherit;
  text-align: left;
  cursor: pointer;
  transition:
    border-color 0.15s,
    background 0.15s;
}

.option:hover,
.option:focus-visible {
  border-color: var(--primary);
  background: var(--primary-lighter);
}

.option-title {
  font-weight: 700;
  color: var(--neutral-90);
}

.option-hint {
  font-size: 0.9rem;
  color: var(--neutral-70);
}

.option-go {
  position: absolute;
  top: 50%;
  right: 1.25rem;
  color: var(--primary-dark);
  transform: translateY(-50%);
}

@media (max-width: 600px) {
  .options {
    grid-template-columns: minmax(0, 1fr);
  }
}

/* a small label above the first step: which path, and a way to change it */
.chosen-path {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.25rem 0.5rem;
  font-size: 0.85rem;
  color: var(--neutral-70);
}

.chosen-path strong {
  color: var(--neutral-80);
}
</style>
