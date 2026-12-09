<script setup lang="ts">
import { computed } from 'vue';
import { useSourcesStore } from '@/stores/sources';
import { useFeatureFlipStore } from '@/stores/featureFlip';
import i18n from '@/localisation/i18n';
import { idToLabel } from '@/utils/strings';
import SearchIcon from '@/components/icons/SearchIcon.vue';
import QnAIcon from '@/components/icons/QnAIcon.vue';
import BookIcon from '@/components/icons/BookIcon.vue';
import LinesLeaningIcon from '@/components/icons/LinesLeaningIcon.vue';

const sourcesStore = useSourcesStore();
const { isFeatureEnabled } = useFeatureFlipStore();

// same icons and flags as the nav, so a tool hidden there is hidden here too
const TOOLS = [
  { id: 'search', to: '/search', icon: SearchIcon, color: '--learn-blue' },
  { id: 'chat', to: '/q-and-a', icon: QnAIcon, color: '--learn-green' },
  { id: 'tutor', to: '/tutor', icon: BookIcon, color: '--learn-violet' },
  { id: 'learn', to: '/learn', icon: LinesLeaningIcon, color: '--learn-orange' }
] as const;
const tools = computed(() => TOOLS.filter((t) => isFeatureEnabled(t.id)));

const STATS = ['documents', 'analysed', 'sdgs'] as const;
const CRITERIA = [
  { id: 'open', color: '--learn-green' },
  { id: 'reliable', color: '--learn-blue' },
  { id: 'relevant', color: '--learn-violet' }
] as const;
const DIFFERENTIATORS = ['grounded', 'sdg', 'teaching', 'open', 'frugal', 'sovereign'] as const;
const DIFF_COLORS = ['--learn-green', '--learn-blue', '--learn-violet', '--learn-orange'];
const ACCESS = ['universities', 'others'] as const;

const formatNumber = (n: number) => new Intl.NumberFormat(i18n.global.locale.value).format(n);
</script>

<template>
  <div class="about-page py-5 px-4">
    <header class="hero-block">
      <p class="kicker">{{ $t('about.kicker') }}</p>
      <h1 class="title is-3 is-size-4-mobile">{{ $t('about.title') }}</h1>
      <p class="subtitle is-6">{{ $t('about.intro') }}</p>
      <dl class="stats">
        <div v-for="stat in STATS" :key="stat" class="stat">
          <dt>{{ $t(`about.stats.${stat}.label`) }}</dt>
          <dd>{{ $t(`about.stats.${stat}.value`) }}</dd>
        </div>
      </dl>
    </header>

    <section aria-labelledby="about-tools">
      <h2 id="about-tools" class="title is-5">{{ $t('about.tools.title') }}</h2>
      <p class="subtitle is-6">{{ $t('about.tools.intro') }}</p>
      <div class="grid-2">
        <RouterLink
          v-for="tool in tools"
          :key="tool.id"
          :to="tool.to"
          class="tool-card"
          :style="{ '--c': `var(${tool.color})` }"
        >
          <span class="icon-bubble" aria-hidden="true"><component :is="tool.icon" /></span>
          <span>
            <strong class="tool-name">{{ $t(`about.tools.${tool.id}.title`) }}</strong>
            <span class="tool-text">{{ $t(`about.tools.${tool.id}.text`) }}</span>
          </span>
        </RouterLink>
      </div>
      <p class="note">{{ $t('about.tools.audience') }}</p>
    </section>

    <section aria-labelledby="about-resources">
      <h2 id="about-resources" class="title is-5">{{ $t('about.resources.title') }}</h2>
      <p class="subtitle is-6">{{ $t('about.resources.intro') }}</p>
      <div class="grid-3">
        <div
          v-for="c in CRITERIA"
          :key="c.id"
          class="criterion"
          :style="{ '--c': `var(${c.color})` }"
        >
          <strong>{{ $t(`about.resources.${c.id}.title`) }}</strong>
          <p>{{ $t(`about.resources.${c.id}.text`) }}</p>
        </div>
      </div>

      <details v-if="sourcesStore.infoPerCorpus?.length" class="sources">
        <summary>
          {{
            $t('about.resources.sourcesToggle', { total: formatNumber(sourcesStore.totalInQdrant) })
          }}
        </summary>
        <div class="table-container">
          <table class="table is-fullwidth is-narrow">
            <thead>
              <tr>
                <th>{{ $t('about.resources.sourceName') }}</th>
                <th>{{ $t('about.resources.sourceUrl') }}</th>
                <th class="has-text-right">{{ $t('about.resources.sourceCount') }}</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="source in sourcesStore.infoPerCorpus" :key="source.corpus">
                <td>{{ $t(`corpus.${source.corpus}`, idToLabel(source.corpus)) }}</td>
                <td class="url">
                  <a target="_blank" rel="noopener noreferrer" :href="source.url">{{
                    source.url
                  }}</a>
                </td>
                <td class="has-text-right">{{ formatNumber(source.qty_in_qdrant) }}</td>
              </tr>
            </tbody>
            <tfoot>
              <tr>
                <th colspan="2" scope="row">{{ $t('about.resources.total') }}</th>
                <th class="has-text-right">{{ formatNumber(sourcesStore.totalInQdrant) }}</th>
              </tr>
            </tfoot>
          </table>
        </div>
      </details>
    </section>

    <section aria-labelledby="about-why">
      <h2 id="about-why" class="title is-5">{{ $t('about.why.title') }}</h2>
      <p class="subtitle is-6">{{ $t('about.why.intro') }}</p>
      <ol class="grid-2 differentiators">
        <li
          v-for="(d, i) in DIFFERENTIATORS"
          :key="d"
          :style="{ '--c': `var(${DIFF_COLORS[i % DIFF_COLORS.length]})` }"
        >
          <span class="num" aria-hidden="true">{{ i + 1 }}</span>
          <span>
            <strong>{{ $t(`about.why.${d}.title`) }}</strong>
            <span class="diff-text">{{ $t(`about.why.${d}.text`) }}</span>
          </span>
        </li>
      </ol>
    </section>

    <section class="frugal" aria-labelledby="about-frugal">
      <h2 id="about-frugal" class="title is-5">{{ $t('about.frugal.title') }}</h2>
      <p class="subtitle is-6">{{ $t('about.frugal.intro') }}</p>
      <dl class="stats">
        <div class="stat">
          <dt>{{ $t('about.frugal.energyLabel') }}</dt>
          <dd>{{ $t('about.frugal.energyValue') }}</dd>
        </div>
        <div class="stat">
          <dt>{{ $t('about.frugal.carbonLabel') }}</dt>
          <dd>{{ $t('about.frugal.carbonValue') }}</dd>
        </div>
      </dl>
      <p class="note">
        {{ $t('about.frugal.source') }}
        <a href="https://ecologits.ai/" target="_blank" rel="noopener noreferrer">EcoLogits</a>.
      </p>
    </section>

    <section aria-labelledby="about-access">
      <h2 id="about-access" class="title is-5">{{ $t('about.access.title') }}</h2>
      <ul class="access">
        <li v-for="a in ACCESS" :key="a">
          <strong>{{ $t(`about.access.${a}.title`) }}</strong>
          <span>{{ $t(`about.access.${a}.text`) }}</span>
        </li>
      </ul>
    </section>

    <section class="partners" aria-labelledby="about-partners">
      <h2 id="about-partners" class="title is-5">{{ $t('about.partners.title') }}</h2>
      <div class="logos">
        <img alt="Learning Planet Institute" src="@/assets/lpi_logo.png" />
        <img alt="Fondation UVED" src="@/assets/uved.png" />
        <img alt="CY Cergy Paris Université" src="@/assets/cy_logo.png" />
        <img alt="France 2030" src="@/assets/france2030.png" />
      </div>
      <p class="note">
        {{ $t('about.partners.text') }}
        <a
          href="https://doi.org/10.67599/ANR-17-NCUN-0116"
          target="_blank"
          rel="noopener noreferrer"
          >ANR-17-NCUN-0116</a
        >).
      </p>
    </section>
  </div>
</template>

<style scoped>
.about-page {
  max-width: 60rem;
  margin: 0 auto;
  display: flex;
  flex-direction: column;
  gap: 3.5rem;
}

.kicker {
  margin-bottom: 0.5rem;
  font-size: 0.8rem;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--primary-dark);
}

.hero-block {
  padding: 2rem;
  border-radius: 16px;
  background: linear-gradient(135deg, var(--primary-lighter), var(--neutral-0) 70%);
  border: 1px solid var(--primary-light);
}

.hero-block .subtitle {
  max-width: 44rem;
  color: var(--neutral-80);
}

.stats {
  display: flex;
  flex-wrap: wrap;
  gap: 1rem;
  margin-top: 1.5rem;
}

.stat {
  flex: 1 1 10rem;
  display: flex;
  /* value first visually, label first for screen readers (dt before dd); top-aligned */
  flex-direction: column-reverse;
  justify-content: flex-end;
  padding: 1rem 1.25rem;
  border-radius: 12px;
  background: var(--neutral-0);
  border: 1px solid var(--neutral-20);
}

.stat dd {
  font-size: 1.75rem;
  font-weight: 700;
  line-height: 1.2;
  color: var(--primary-dark);
}

.stat dt {
  font-size: 0.85rem;
  color: var(--neutral-70);
}

.grid-2,
.grid-3 {
  display: grid;
  gap: 1rem;
  margin-top: 1.25rem;
}

.grid-2 {
  grid-template-columns: repeat(2, 1fr);
}

.grid-3 {
  grid-template-columns: repeat(3, 1fr);
}

/* same card as the learn hub (LearnModuleCard) */
.tool-card {
  display: flex;
  gap: 1rem;
  padding: 1.25rem;
  border: 1px solid var(--neutral-20);
  border-radius: 12px;
  background: var(--neutral-0);
  color: inherit;
  transition:
    border-color 0.15s,
    box-shadow 0.15s;
}

.tool-card:hover,
.tool-card:focus-visible {
  border-color: var(--c);
  box-shadow: 0 2px 8px rgb(0 0 0 / 8%);
}

.icon-bubble {
  flex: none;
  display: grid;
  place-items: center;
  width: 2.5rem;
  height: 2.5rem;
  border-radius: 50%;
  background: color-mix(in srgb, var(--c) 15%, var(--neutral-0));
  color: var(--c);
}

.icon-bubble :deep(svg) {
  width: 1.25rem;
  height: 1.25rem;
}

.tool-name,
.differentiators strong {
  display: block;
}

.tool-text,
.diff-text {
  display: block;
  margin-top: 0.25rem;
  font-size: 0.9rem;
  color: var(--neutral-70);
}

.note {
  margin-top: 1rem;
  font-size: 0.9rem;
  color: var(--neutral-70);
}

/* the same colored top edge as the numbered cards of the learn modules */
.criterion {
  padding: 1.25rem;
  border-radius: 12px;
  border-top: 4px solid var(--c);
  background: color-mix(in srgb, var(--c) 6%, var(--neutral-0));
}

.criterion p {
  margin-top: 0.4rem;
  font-size: 0.9rem;
  color: var(--neutral-80);
}

.sources {
  margin-top: 1.25rem;
  border: 1px solid var(--neutral-20);
  border-radius: 12px;
  padding: 0.75rem 1.25rem;
}

.sources summary {
  cursor: pointer;
  font-weight: 600;
  color: var(--primary-dark);
}

.sources .table-container {
  margin-top: 1rem;
}

.sources .url {
  word-break: break-all;
}

.differentiators {
  list-style: none;
  margin-left: 0;
}

.differentiators li {
  display: flex;
  gap: 0.85rem;
  padding: 1.1rem 1.25rem;
  border: 1px solid var(--neutral-20);
  border-radius: 12px;
}

.num {
  flex: none;
  display: grid;
  place-items: center;
  width: 1.8rem;
  height: 1.8rem;
  border-radius: 50%;
  background: var(--c);
  color: #fff;
  font-weight: 700;
}

.frugal {
  padding: 2rem;
  border-radius: 16px;
  background: var(--primary-lighter);
}

.access {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  margin-top: 1rem;
}

.access li {
  display: flex;
  flex-direction: column;
  padding-left: 1rem;
  border-left: 3px solid var(--primary);
}

.access span {
  color: var(--neutral-70);
  font-size: 0.9rem;
}

.logos {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  align-items: center;
  gap: clamp(1rem, 4vw, 3rem);
  margin-top: 1.25rem;
}

.logos img {
  height: clamp(2.5rem, 5vw, 4rem);
  width: auto;
  max-width: 40%;
  object-fit: contain;
}

@media (max-width: 767px) {
  .about-page {
    gap: 2.5rem;
  }

  .hero-block,
  .frugal {
    padding: 1.25rem;
  }

  .grid-2,
  .grid-3 {
    grid-template-columns: 1fr;
  }
}
</style>
