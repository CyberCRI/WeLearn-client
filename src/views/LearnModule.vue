<script setup lang="ts">
import { computed, ref, watch, type Component } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import i18n from '@/localisation/i18n';
import ProgressBar from '@/components/ProgressBar.vue';
import TrailNavigation from '@/components/TrailNavigation.vue';
import ButtonComponent from '@/components/ButtonComponent.vue';
import BackLink from '@/components/BackLink.vue';
import ConfidenceCheck from '@/features/learn/components/ConfidenceCheck.vue';
import ConceptExplorer from '@/features/learn/components/steps/ConceptExplorer.vue';
import DimensionsDiagram from '@/features/learn/components/steps/DimensionsDiagram.vue';
import SortActivity from '@/features/learn/components/steps/SortActivity.vue';
import TimelineStep from '@/features/learn/components/steps/TimelineStep.vue';
import SdgMap from '@/features/learn/components/steps/SdgMap.vue';
import GreenCompMap from '@/features/learn/components/steps/GreenCompMap.vue';
import WorkedExample from '@/features/learn/components/steps/WorkedExample.vue';
import {
  getModuleCard,
  isModuleId,
  nextModule,
  useModuleContent,
  visibleModules
} from '@/features/learn/modules';
import { useFeatureFlipStore } from '@/stores/featureFlip';
import { getProgress, saveProgress, type ModuleProgress } from '@/features/learn/progress';
import { SOURCES, sourceUrl, type SourceId } from '@/features/learn/sources';
import type { Cite, Step } from '@/types/learn/modules';
import { calculateProgress } from '@/utils/progress';
import { track } from '@/utils/analytics';
import { scrollToTop } from '@/utils/navigation';

// runs the typed-step modules (foundations, frameworks): intro + confidence, steps, wrap-up
const STEP_COMPONENTS = {
  concepts: ConceptExplorer,
  dimensions: DimensionsDiagram,
  sort: SortActivity,
  timeline: TimelineStep,
  sdgs: SdgMap,
  greencomp: GreenCompMap,
  example: WorkedExample
} as const;

const route = useRoute();
const router = useRouter();
const { t, locale } = i18n.global;
const { isFeatureEnabled } = useFeatureFlipStore();

const moduleId = computed(() => (isModuleId(route.params.id) ? route.params.id : null));
const content = useModuleContent(() => moduleId.value ?? 'foundations');

// the next module on the Learn page, with its title in the current language
const next = computed(() => {
  const mod = moduleId.value && nextModule(moduleId.value, visibleModules(isFeatureEnabled));
  if (!mod) return null;
  return { to: mod.to, title: getModuleCard(mod.id, locale.value).title };
});

// -1 = intro, 0..n-1 = steps, n = wrap-up. steps report "done" once their interaction is completed,
// but can be skipped: the steps bar keeps them unchecked and reopens them on click
const pos = ref(-1);
const reached = ref(-1);
const doneSteps = ref<Record<number, boolean>>({});
const steps = computed(() => content.value.steps);
const step = computed<Step | undefined>(() => steps.value[pos.value]);
const isWrapUp = computed(() => pos.value === steps.value.length);
// in steps-bar indexes (intro = 0), like the ProgressBar props
const skipped = computed(() =>
  steps.value.flatMap((_, i) => (i <= reached.value && !doneSteps.value[i] ? [i + 1] : []))
);

watch(pos, (p) => (reached.value = Math.max(reached.value, p)));

const confidenceBefore = ref<number | null>(null);
const confidenceAfter = ref<number | null>(null);

const labels = computed(() => [
  t('learn.module.introLabel'),
  ...steps.value.map((s) => s.short),
  t('learn.module.wrapUpLabel')
]);

// every source cited in the module, for the list at the end
const allSources = computed(() => {
  const ids = new Set<SourceId>();
  const collect = (cites?: Cite[]) => cites?.forEach((c) => ids.add(c.src));
  for (const s of steps.value) {
    collect(s.cite);
    if (s.type === 'concepts') s.items.forEach((i) => collect(i.cite));
    if (s.type === 'timeline') [...s.events.map((e) => e.cite), s.closingCite].forEach(collect);
    if (s.type === 'sdgs') [s.psCite, s.focus.cite].forEach(collect);
    if (s.type === 'greencomp') collect(s.noteCite);
  }
  return [...ids];
});

watch(
  moduleId,
  (id) => {
    pos.value = -1;
    reached.value = -1;
    doneSteps.value = {};
    confidenceBefore.value = id ? (getProgress(id).confidenceBefore ?? null) : null;
    confidenceAfter.value = null;
  },
  { immediate: true }
);

function save(patch: ModuleProgress) {
  if (moduleId.value) saveProgress(moduleId.value, patch);
}

function handleNext() {
  const id = moduleId.value;
  if (!id) return;
  if (pos.value === -1) {
    track('Learn Module Started', { module: id });
    if (confidenceBefore.value) {
      save({ confidenceBefore: confidenceBefore.value });
      track('Learn Confidence Rated', {
        module: id,
        moment: 'before',
        value: confidenceBefore.value
      });
    }
  }
  pos.value++;
  if (isWrapUp.value) {
    save({ completedAt: new Date().toISOString() });
    track('Learn Module Completed', { module: id });
  }
  scrollToTop();
}

function handleSelect(index: number) {
  pos.value = index - 1;
  scrollToTop();
}

watch(confidenceAfter, (value) => {
  if (!value || !moduleId.value) return;
  save({ confidenceAfter: value });
  track('Learn Confidence Rated', { module: moduleId.value, moment: 'after', value });
});
</script>

<template>
  <BackLink to="/learn" class="page-back">{{ $t('learn.module.backToLearn') }}</BackLink>
  <div class="learn-module py-5 px-4">
    <div v-if="!moduleId" class="box">{{ $t('learn.module.notFound') }}</div>

    <template v-else>
      <ProgressBar
        :currentStep="pos + 1"
        :labels="labels"
        :progress="calculateProgress(reached + 1, labels.length)"
        :reached="reached + 1"
        :skipped="skipped"
        clickable
        @select="handleSelect"
      />

      <header class="module-header">
        <p class="kicker">{{ $t('learn.title') }} · {{ content.duration }}</p>
        <h1 class="title is-4 mb-1">
          {{ pos === -1 || isWrapUp ? content.title : step?.title }}
        </h1>
        <p v-if="step?.instruction" class="instruction">{{ step.instruction }}</p>
      </header>

      <Transition name="screen" mode="out-in">
        <!-- intro -->
        <section v-if="pos === -1" key="intro" class="screen">
          <p class="subtitle is-6 mb-3">{{ content.subtitle }}</p>
          <p class="hook">{{ content.hook }}</p>
          <p class="goal">{{ content.goal }}</p>
          <ConfidenceCheck
            v-model="confidenceBefore"
            :question="content.confidenceBefore"
            name="before"
          />
        </section>

        <!-- wrap-up -->
        <section v-else-if="isWrapUp" key="wrap" class="screen">
          <h2 class="title is-5">{{ $t('learn.module.takeawaysTitle') }}</h2>
          <ul class="takeaways">
            <li
              v-for="(tk, i) in content.takeaways"
              :key="i"
              :style="{ animationDelay: `${i * 0.12}s` }"
            >
              {{ tk }}
            </li>
          </ul>

          <ConfidenceCheck
            v-model="confidenceAfter"
            :question="content.confidenceAfter"
            name="after"
          />
          <p v-if="confidenceAfter && confidenceBefore" class="is-size-7 has-text-grey mt-2">
            {{
              $t('learn.module.confidenceDelta', {
                before: confidenceBefore,
                after: confidenceAfter
              })
            }}
          </p>

          <details class="sources">
            <summary>{{ $t('learn.module.sourcesTitle', { n: allSources.length }) }}</summary>
            <ul>
              <li v-for="id in allSources" :key="id">
                <a
                  :href="sourceUrl(id, locale)"
                  target="_blank"
                  rel="noopener noreferrer"
                  @click="track('Source Opened', { origin: 'learn' })"
                  >{{ SOURCES[id].full }}</a
                >
              </li>
            </ul>
          </details>

          <div class="wrap-up-actions">
            <ButtonComponent color="primary" isDiscreet @click="router.push('/learn')">
              ← {{ $t('learn.module.backToLearn') }}
            </ButtonComponent>
            <ButtonComponent v-if="next" color="primary" @click="router.push(next.to)">
              {{ $t('learn.module.nextModule', { title: next.title }) }} →
            </ButtonComponent>
          </div>
        </section>

        <!-- steps -->
        <section v-else-if="step" :key="step.id" class="screen">
          <component
            :is="STEP_COMPONENTS[step.type] as Component"
            :step="step"
            :moduleId="moduleId"
            @done="doneSteps[pos] = true"
          />
        </section>
      </Transition>

      <TrailNavigation
        v-if="!isWrapUp"
        :showBack="pos > -1"
        :nextLabel="pos === -1 ? 'learn.module.start' : 'next'"
        :hint="step && !doneSteps[pos] ? 'learn.module.nextHint' : undefined"
        @back="pos--"
        @next="handleNext"
      />
    </template>
  </div>
</template>

<style scoped>
.page-back {
  margin: 1rem 0 0 1rem;
}

.learn-module {
  max-width: 60rem;
  margin: 0 auto;
}

.module-header {
  margin: 1rem 0 1.25rem;
}

.kicker {
  font-size: 0.78rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  color: var(--primary-dark);
  margin-bottom: 0.25rem;
}

.instruction {
  color: var(--neutral-70);
}

.hook,
.goal {
  line-height: 1.6;
}

.hook {
  margin-bottom: 0.75rem;
}

.goal {
  margin-bottom: 1.5rem;
}

.takeaways {
  list-style: none;
  margin: 0 0 1.5rem;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.takeaways li {
  padding: 0.6rem 0.9rem 0.6rem 2.2rem;
  border-radius: 8px;
  background: var(--primary-lighter);
  position: relative;
  opacity: 0;
  animation: rise 0.35s ease forwards;
}

.takeaways li::before {
  content: '✓';
  position: absolute;
  left: 0.85rem;
  color: var(--primary-dark);
  font-weight: 700;
}

.wrap-up-actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  gap: 0.75rem;
  margin-top: 1.5rem;
}

.sources {
  margin-top: 1.5rem;
}

.sources summary {
  cursor: pointer;
  font-weight: 600;
}

.sources ul {
  margin: 0.5rem 0 0.5rem 1.25rem;
  list-style: disc;
  font-size: 0.85rem;
}

.screen-enter-active,
.screen-leave-active {
  transition:
    opacity 0.2s,
    transform 0.2s;
}

.screen-enter-from {
  opacity: 0;
  transform: translateX(12px);
}

.screen-leave-to {
  opacity: 0;
  transform: translateX(-12px);
}

@keyframes rise {
  from {
    opacity: 0;
    transform: translateY(6px);
  }
  to {
    opacity: 1;
    transform: none;
  }
}

@media (prefers-reduced-motion: reduce) {
  .takeaways li {
    animation: none;
    opacity: 1;
  }
  .screen-enter-active,
  .screen-leave-active {
    transition: none;
  }
}
</style>
