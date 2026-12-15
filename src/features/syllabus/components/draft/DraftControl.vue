<script setup lang="ts">
import { computed } from 'vue';
import i18n from '@/localisation/i18n';
import AiNote from '@/features/syllabus/components/AiNote.vue';
import ButtonComponent from '@/components/ButtonComponent.vue';
import { useCourseDraftStore } from '@/features/syllabus/stores/courseDraft';

// the save status of the "I have a course" path, in the bottom bar of each step: saved on its own
// (see the courseDraft store), with a way to remove it, or to save again once removed
const draft = useCourseDraftStore();

const savedTime = computed(() =>
  draft.savedAt
    ? new Date(draft.savedAt).toLocaleTimeString(i18n.global.locale.value, {
        hour: '2-digit',
        minute: '2-digit'
      })
    : ''
);
</script>

<template>
  <span class="draft-control" data-testid="draft-control">
    <span v-if="draft.problem" class="problem" role="alert" data-testid="draft-problem">
      {{ $t(`tutor.draft.problem.${draft.problem}`) }}
    </span>
    <template v-else-if="draft.isOn">
      <span class="saved" data-testid="draft-saved">
        ✓
        {{ savedTime ? $t('tutor.draft.savedAt', { time: savedTime }) : $t('tutor.draft.saving') }}
      </span>
      <ButtonComponent class="is-small is-text" data-testid="remove-draft" @click="draft.discard()">
        {{ $t('tutor.draft.remove') }}
      </ButtonComponent>
    </template>
    <template v-else>
      <span>{{ $t('tutor.draft.notSaved') }}</span>
      <ButtonComponent class="is-small is-text" data-testid="save-draft" @click="draft.keep()">
        {{ $t('tutor.draft.save') }}
      </ButtonComponent>
    </template>
    <AiNote label="" :detail="$t('tutor.draft.explain')" class="what" />
  </span>
</template>

<style scoped>
.draft-control {
  display: inline-flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.25rem 0.6rem;
  font-size: 0.85rem;
  color: var(--neutral-70);
}

.saved {
  color: var(--primary-dark);
}

.what {
  margin-left: 0;
}

.problem {
  color: var(--neutral-80);
}
</style>
