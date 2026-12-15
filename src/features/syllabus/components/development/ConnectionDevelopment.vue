<script setup lang="ts">
import { computed, ref } from 'vue';
import ButtonComponent from '@/components/ButtonComponent.vue';
import ChangeActions from '@/features/syllabus/components/development/ChangeActions.vue';
import ChangeEvidence from '@/features/syllabus/components/development/ChangeEvidence.vue';
import SupportBadge from '@/features/syllabus/components/development/SupportBadge.vue';
import WaitingLine from '@/features/syllabus/components/WaitingLine.vue';
import ChangeNotes from '@/features/syllabus/components/development/ChangeNotes.vue';
import ChangePlacement from '@/features/syllabus/components/development/ChangePlacement.vue';
import ChangeWording from '@/features/syllabus/components/development/ChangeWording.vue';
import { type Connection, useConnectionsStore } from '@/features/syllabus/stores/connections';
import { isDecided as isChangeDecided } from '@/features/syllabus/utils/connections';

// the one syllabus change WeLearn suggests for a connection, inside its card, read in four parts:
// where it fits, the suggested wording, why it could be useful, and one sentence on how well it
// is supported. the sources and the check are one click away. the teacher accepts it, edits it
// before accepting, or skips it; the course itself is not changed here
const props = defineProps<{ connection: Connection }>();
const store = useConnectionsStore();

const development = computed(() => props.connection.development);
const proposal = computed(() => development.value?.proposal || null);

// once decided, only where it goes, its wording and the decision stay
const isDecided = computed(() => isChangeDecided(development.value));

const isEditing = ref(false);
const handleSave = (text: string) => {
  store.acceptChange(props.connection.id, text);
  isEditing.value = false;
};
</script>

<template>
  <section v-if="development" class="development" data-testid="development">
    <WaitingLine v-if="development.status === 'thinking'">
      {{ $t('tutor.additions.change.thinking') }}
    </WaitingLine>

    <div v-else-if="development.status !== 'ready'" class="problem" role="alert">
      <span data-testid="development-problem">{{
        development.status === 'busy' && development.retryAfter
          ? $t('tutor.additions.change.busyFor', development.retryAfter)
          : $t(`tutor.additions.change.${development.status}`)
      }}</span>
      <ButtonComponent
        class="is-small"
        data-testid="retry-develop"
        @click="store.develop(connection.id)"
      >
        {{ $t('tutor.additions.retry') }}
      </ButtonComponent>
    </div>

    <template v-else-if="proposal">
      <div class="change-head">
        <h4 class="change-title">{{ $t('tutor.additions.change.title') }}</h4>
        <SupportBadge v-if="!isDecided" :proposal="proposal" />
      </div>

      <dl class="change">
        <dt>{{ $t('tutor.additions.change.placement') }}</dt>
        <dd data-testid="change-placement">
          <ChangePlacement :connection="connection" />
        </dd>

        <dt>{{ $t('tutor.additions.change.suggested') }}</dt>
        <dd data-testid="change-suggested">
          <ChangeWording
            :suggested="proposal.suggested"
            :edited="development.edited"
            :is-editing="isEditing"
            @save="handleSave"
            @cancel="isEditing = false"
          />
        </dd>

        <template v-if="!isDecided">
          <dt>{{ $t('tutor.additions.change.why') }}</dt>
          <dd data-testid="change-why">{{ proposal.why }}</dd>
        </template>
      </dl>

      <template v-if="!isDecided">
        <ChangeEvidence :proposal="proposal" />
        <ChangeNotes :guidance="proposal.guidance" />
      </template>

      <ChangeActions
        v-if="!isEditing"
        :decision="development.decision"
        :is-revision="proposal.kind === 'objective'"
        @accept="store.acceptChange(connection.id)"
        @edit="isEditing = true"
        @keep="store.keepOriginal(connection.id)"
        @reconsider="store.reconsider(connection.id)"
      />
    </template>
  </section>
</template>

<style scoped>
.development {
  margin-top: 1rem;
  padding-top: 1rem;
  border-top: 1px solid var(--neutral-20);
}

.problem {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.75rem;
  padding: 0.5rem 0.75rem;
  border-radius: 4px;
  background: var(--lpi-yellow-lighter);
}

.change-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem 0.75rem;
}

.change-title {
  font-size: 1rem;
  font-weight: 700;
}

.change {
  display: grid;
  grid-template-columns: 10rem minmax(0, 1fr);
  gap: 0.5rem 1rem;
  margin-top: 0.75rem;
}

.change dt {
  font-size: 0.85rem;
  font-weight: 600;
  color: var(--neutral-70);
}

@media (max-width: 600px) {
  .change {
    grid-template-columns: minmax(0, 1fr);
    gap: 0.25rem;
  }
}
</style>
