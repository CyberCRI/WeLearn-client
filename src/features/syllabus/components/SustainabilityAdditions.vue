<script setup lang="ts">
import { computed, onMounted } from 'vue';
import ButtonComponent from '@/components/ButtonComponent.vue';
import ConnectionCard from '@/features/syllabus/components/ConnectionCard.vue';
import StepFooter from '@/features/syllabus/components/StepFooter.vue';
import WaitingLine from '@/features/syllabus/components/WaitingLine.vue';
import { useConnectionsStore } from '@/features/syllabus/stores/connections';
import { useCourseStore } from '@/features/syllabus/stores/course';
import { evidenceState } from '@/features/syllabus/utils/connections';
import i18n from '@/localisation/i18n';

const { t } = i18n.global;

// step 3 "sustainability additions": a few sustainability connections WeLearn suggests for
// the confirmed course, each backed by WeLearn resources and shown as soon as they are judged.
// failures and empty results are said plainly. nothing here changes the course
const course = useCourseStore();
const store = useConnectionsStore();

const find = () => store.findConnections(course.confirmedCourse, course.language);

// suggestions are made once per confirmed course: confirming a corrected one makes them again,
// unless the teacher already worked on them; then they are kept and the change is said
onMounted(() => {
  if (store.isFor(course.confirmedCourse)) return;
  if (store.hasWork) store.keepFor(course.confirmedCourse);
  else find();
});

const isListed = computed(() => store.status === 'searching' || store.status === 'ready');

const shown = computed(() => store.connections.filter((c) => c.decision !== 'setAside'));
// supported, still being judged, or not judged (a technical failure, with a way to check again)
const main = computed(() =>
  shown.value.filter((c) => ['supported', 'pending', 'unchecked'].includes(evidenceState(c)))
);
// ideas WeLearn could not back with a resource: kept apart, never presented as supported
const unsupported = computed(() => shown.value.filter((c) => evidenceState(c) === 'unsupported'));
const setAside = computed(() => store.connections.filter((c) => c.decision === 'setAside'));
// forced ideas are only counted
const total = computed(() => store.connections.length - store.leftOut);

// the teacher retains links first, then one click develops every retained one that is ready (its
// resources judged); a link retained later is developed with the next click
const toDevelop = computed(() =>
  store.selectedConnections.filter(
    (c) => !c.development && evidenceState(c) !== 'pending' && !c.isChecking
  )
);
const developAll = () => toDevelop.value.forEach((connection) => store.develop(connection.id));

// why the way to the updated syllabus waits, if it does
const nextHint = computed(() => {
  if (store.acceptedChanges.length) return undefined;
  return store.selectedConnections.length
    ? t('tutor.additions.needAccepted')
    : t('tutor.additions.needSelected');
});
</script>

<template>
  <section class="additions" data-testid="additions">
    <h1 class="title is-4 is-size-5-mobile">{{ $t('tutor.steps.additions') }}</h1>
    <p class="subtitle is-6">{{ $t('tutor.additions.intro') }}</p>

    <div
      v-if="store.isCourseChanged && isListed"
      class="course-changed"
      role="status"
      data-testid="course-changed"
    >
      <p>{{ $t('tutor.additions.courseChanged') }}</p>
      <ButtonComponent class="is-small" data-testid="find-again" @click="find">
        {{ $t('tutor.additions.findAgain') }}
      </ButtonComponent>
    </div>

    <div v-if="store.status === 'thinking'" data-testid="thinking">
      <WaitingLine class="waiting">{{ $t('tutor.additions.thinking') }}</WaitingLine>
      <!-- the shape of what is coming -->
      <div class="connection-list" aria-hidden="true">
        <div v-for="n in 3" :key="n" class="skeleton-card">
          <span class="skeleton-line is-title" />
          <span class="skeleton-line" />
          <span class="skeleton-line is-short" />
        </div>
      </div>
    </div>

    <div
      v-else-if="store.status === 'unavailable' || store.status === 'error'"
      class="problem"
      role="alert"
      :data-testid="`additions-${store.status}`"
    >
      <p>{{ $t(`tutor.additions.${store.status}`) }}</p>
      <ButtonComponent class="is-small" data-testid="retry" @click="find">
        {{ $t('tutor.additions.retry') }}
      </ButtonComponent>
    </div>

    <template v-else-if="isListed">
      <WaitingLine v-if="store.status === 'searching'" class="waiting" data-testid="searching">
        {{
          $t('tutor.additions.searching', {
            done: store.checkedCount,
            total: store.connections.length
          })
        }}
      </WaitingLine>
      <p v-if="!store.connections.length" class="empty" data-testid="no-connections">
        {{ $t('tutor.additions.noConnections') }}
        <span v-if="store.noneReason" class="none-reason" data-testid="none-reason">
          {{ $t('tutor.additions.noneReason', { reason: store.noneReason }) }}
        </span>
      </p>
      <p
        v-else-if="store.status === 'ready' && total && !main.length && unsupported.length"
        class="empty"
        data-testid="no-support"
      >
        {{ $t('tutor.additions.noSupport') }}
      </p>

      <div class="connection-list">
        <ConnectionCard v-for="connection in main" :key="connection.id" :connection="connection" />
      </div>
      <p v-if="store.leftOut" class="left-out" data-testid="left-out">
        {{ $t('tutor.additions.leftOut', store.leftOut) }}
      </p>

      <!-- open when they are all there is -->
      <details
        v-if="unsupported.length"
        class="secondary"
        :open="!main.length"
        data-testid="unsupported-list"
      >
        <summary>
          {{ $t('tutor.additions.unsupportedTitle', { count: unsupported.length }) }}
        </summary>
        <div class="connection-list">
          <ConnectionCard
            v-for="connection in unsupported"
            :key="connection.id"
            :connection="connection"
          />
        </div>
      </details>

      <details v-if="setAside.length" class="secondary" data-testid="set-aside-list">
        <summary>{{ $t('tutor.additions.setAsideTitle', { count: setAside.length }) }}</summary>
        <ul class="set-aside">
          <li v-for="connection in setAside" :key="connection.id">
            <span>{{ connection.title }}</span>
            <ButtonComponent
              class="is-small is-text"
              data-testid="bring-back"
              @click="store.reopen(connection.id)"
            >
              {{ $t('tutor.additions.bringBack') }}
            </ButtonComponent>
          </li>
        </ul>
      </details>

      <StepFooter :hint="toDevelop.length ? undefined : nextHint">
        <template #status>
          <span v-if="store.selectedConnections.length" class="counts" data-testid="selected-count">
            {{ $t('tutor.additions.selectedCount', store.selectedConnections.length) }}
            <template v-if="store.selectedConnections.some((c) => c.development)">
              ·
              <span data-testid="accepted-count">{{
                $t('tutor.additions.acceptedShort', store.acceptedChanges.length)
              }}</span>
            </template>
          </span>
        </template>
        <ButtonComponent
          v-if="toDevelop.length"
          color="primary"
          data-testid="develop"
          @click="developAll"
        >
          {{ $t('tutor.additions.developAll', toDevelop.length) }}
        </ButtonComponent>
        <ButtonComponent
          v-else
          color="primary"
          :disabled="!store.acceptedChanges.length"
          data-testid="to-updated"
          @click="course.setStep(4)"
        >
          {{ $t('tutor.additions.toUpdated') }} →
        </ButtonComponent>
      </StepFooter>
    </template>
  </section>
</template>

<style scoped>
.course-changed {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem 1rem;
  margin-top: 1rem;
  padding: 0.6rem 0.9rem;
  border-left: 3px solid var(--primary);
  background: var(--neutral-10);
  font-size: 0.9rem;
}

.waiting {
  margin-top: 1.25rem;
  font-weight: 600;
}

.skeleton-card {
  display: flex;
  flex-direction: column;
  gap: 0.6rem;
  padding: 1.25rem 1.5rem;
  border: 1px solid var(--neutral-20);
  border-radius: 8px;
}

.skeleton-line {
  height: 0.8rem;
  border-radius: 4px;
  background: var(--neutral-10);
  animation: pulse 1.2s ease-in-out infinite;
  &.is-title {
    width: 55%;
    height: 1.1rem;
  }
  &.is-short {
    width: 35%;
  }
}

@keyframes pulse {
  50% {
    opacity: 0.4;
  }
}

@media (prefers-reduced-motion: reduce) {
  .skeleton-line {
    animation: none;
  }
}

.problem {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.75rem;
  margin-top: 1.25rem;
  padding: 0.75rem 1rem;
  border-radius: 4px;
  background: var(--lpi-yellow-lighter);
}

.empty {
  margin-top: 1.25rem;
  color: var(--neutral-80);
}

.none-reason {
  display: block;
  margin-top: 0.25rem;
  font-size: 0.9rem;
  color: var(--neutral-70);
}

.connection-list {
  display: flex;
  flex-direction: column;
  gap: 1rem;
  margin-top: 1.25rem;
}

.left-out {
  margin-top: 0.75rem;
  font-size: 0.9rem;
  color: var(--neutral-70);
}

.secondary {
  margin-top: 1.25rem;
  font-size: 0.95rem;
}

.secondary summary {
  font-weight: 600;
  cursor: pointer;
}

.set-aside li {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  justify-content: space-between;
  gap: 0.5rem;
  margin-top: 0.4rem;
  color: var(--neutral-70);
}

.counts {
  font-size: 0.9rem;
  font-weight: 600;
}
</style>
