<script setup lang="ts">
import { ref } from 'vue';
import AiNote from '@/features/syllabus/components/AiNote.vue';
import ButtonComponent from '@/components/ButtonComponent.vue';
import EditButton from '@/features/syllabus/components/EditButton.vue';
import ReviewLine from '@/features/syllabus/components/review/ReviewLine.vue';
import { useCourseStore } from '@/features/syllabus/stores/course';

// the main topics, each with its subtopics underneath. one editor for the whole list, saved or
// cancelled at once: a field per topic, its subtopics as small removable tags
const store = useCourseStore();

type Draft = { from: number | null; title: string; subtopics: string[]; newSubtopic: string };
const drafts = ref<Draft[] | null>(null);

const addDraft = () =>
  drafts.value?.push({ from: null, title: '', subtopics: [], newSubtopic: '' });

const startEditing = () => {
  drafts.value = store.courseTopics.map((topic, index) => ({
    from: index,
    title: topic.value,
    subtopics: [...(topic.subtopics || [])],
    newSubtopic: ''
  }));
  if (!drafts.value.length) addDraft();
};

const addSubtopic = (draft: Draft) => {
  const value = draft.newSubtopic.trim();
  if (value) draft.subtopics.push(value);
  draft.newSubtopic = '';
};

const save = () => {
  store.saveTopics(
    (drafts.value || []).map(({ from, title, subtopics, newSubtopic }) => ({
      from,
      title,
      // a subtopic typed but not added yet is kept too
      subtopics: [...subtopics, newSubtopic]
    }))
  );
  drafts.value = null;
};
</script>

<template>
  <ReviewLine :label="$t('tutor.check.topicsLabel')" data-testid="topics">
    <form v-if="drafts" class="topic-editor" @submit.prevent="save">
      <div
        v-for="(draft, index) in drafts"
        :key="index"
        class="topic-row"
        data-testid="topic-draft"
      >
        <div class="topic-fields">
          <input
            v-model="draft.title"
            class="input"
            type="text"
            :placeholder="$t('tutor.check.topicTitle')"
            :aria-label="$t('tutor.check.topicTitle')"
            data-testid="topic-title"
          />
          <div class="tags">
            <span v-for="(subtopic, sub) in draft.subtopics" :key="sub" class="tag mp-sensitive">
              {{ subtopic }}
              <button
                type="button"
                class="delete is-small"
                :aria-label="$t('tutor.check.removeTopic', { topic: subtopic })"
                @click="draft.subtopics.splice(sub, 1)"
              />
            </span>
            <input
              v-model="draft.newSubtopic"
              class="input is-small new-subtopic"
              type="text"
              :placeholder="`+ ${$t('tutor.check.subtopic')}`"
              :aria-label="$t('tutor.check.subtopic')"
              data-testid="topic-subtopics"
              @keydown.enter.prevent="addSubtopic(draft)"
              @blur="addSubtopic(draft)"
            />
          </div>
        </div>
        <button
          type="button"
          class="delete mp-sensitive"
          :aria-label="$t('tutor.check.removeTopic', { topic: draft.title })"
          data-testid="remove-topic"
          @click="drafts.splice(index, 1)"
        />
      </div>
      <ButtonComponent
        type="button"
        is-discreet
        class="is-small mt-2"
        data-testid="add-topic"
        @click="addDraft"
      >
        + {{ $t('tutor.check.addTopic') }}
      </ButtonComponent>
      <div class="editor-actions">
        <ButtonComponent type="submit" color="primary" class="is-small" data-testid="save-topics">
          {{ $t('tutor.check.save') }}
        </ButtonComponent>
        <ButtonComponent
          type="button"
          is-discreet
          class="is-small"
          data-testid="cancel-topics"
          @click="drafts = null"
        >
          {{ $t('tutor.check.cancel') }}
        </ButtonComponent>
      </div>
    </form>

    <template v-else-if="!store.courseTopics.length">
      <p class="muted" data-testid="no-topics">{{ $t('tutor.check.noTopicsFound') }}</p>
      <ButtonComponent
        is-discreet
        class="is-small mt-1"
        data-testid="add-topics"
        @click="startEditing"
      >
        + {{ $t('tutor.check.addTopics') }}
      </ButtonComponent>
    </template>

    <template v-else>
      <EditButton
        class="line-action"
        :label="$t('tutor.check.editField', { field: $t('tutor.check.topicsLabel') })"
        data-testid="edit-topics"
        @click="startEditing"
      />
      <ul class="topic-list">
        <li v-for="(topic, index) in store.courseTopics" :key="index" data-testid="topic">
          <span class="topic-title">{{ topic.value }}</span>
          <AiNote
            v-if="topic.origin === 'extracted' && topic.verification === 'unverified'"
            :label="$t('tutor.check.tag.check')"
            :detail="$t('tutor.check.origin.unverified')"
            data-testid="topic-note"
          />
          <p v-if="topic.subtopics?.length" class="subtopics" data-testid="subtopics">
            {{ topic.subtopics.join(' · ') }}
          </p>
        </li>
      </ul>
    </template>
  </ReviewLine>
</template>

<style scoped>
.muted {
  font-size: 0.85rem;
  color: var(--neutral-70);
}

/* each topic in bold, its subtopics underneath in a smaller, muted line */
.topic-list li + li {
  margin-top: 0.6rem;
}

.topic-title {
  font-weight: 600;
}

.subtopics {
  margin-top: 0.15rem;
  font-size: 0.9rem;
  line-height: 1.45;
  color: var(--neutral-70);
}

.topic-row {
  display: flex;
  align-items: flex-start;
  gap: 0.5rem;
  padding: 0.6rem 0;
  border-bottom: 1px solid var(--neutral-10);
}

.topic-fields {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 0.4rem;
  min-width: 0;
}

.tags {
  align-items: center;
  margin-bottom: 0;
}

.tags .tag {
  margin-bottom: 0;
  background: var(--neutral-10);
}

.new-subtopic {
  width: 12rem;
  box-shadow: none;
}

.topic-row > .delete {
  margin-top: 0.6rem;
}

.editor-actions {
  display: flex;
  gap: 0.5rem;
  margin-top: 0.75rem;
}
</style>
