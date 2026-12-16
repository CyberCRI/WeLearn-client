<script setup lang="ts">
import { computed } from 'vue';
import { storeToRefs } from 'pinia';
import i18n from '@/localisation/i18n';
import LoadingComponent from '@/components/LoadingComponent.vue';
import ButtonComponent from '@/components/ButtonComponent.vue';
import { useEnvironmentalImpactStore } from '@/features/user/stores/environmentalImpact';
import { formatImpactDate, formatImpactRange } from '@/features/user/utils/environmentalImpact';
import type { ApiSchema } from '@/types/api';

const store = useEnvironmentalImpactStore();
const { impact, isLoading, hasLoadError } = storeToRefs(store);
const locale = computed(() => i18n.global.locale.value);

type Metric = ApiSchema<'MetricTotal'>;
const metricValue = (metric: Metric) => {
  const bounds = formatImpactRange(metric.bounds, locale.value);
  return bounds ?? '—';
};
const coverageDate = (value: string | null) => formatImpactDate(value, locale.value);
</script>

<template>
  <section
    class="environmental-impact profile-card p-5"
    aria-labelledby="environmental-impact-title"
    data-testid="environmental-impact-card"
  >
    <h2 id="environmental-impact-title" class="title is-size-5">
      {{ $t('profile.environmentalImpact.title') }}
    </h2>
    <p class="subtitle is-size-7">{{ $t('profile.environmentalImpact.description') }}</p>

    <LoadingComponent v-if="isLoading" :label="$t('profile.environmentalImpact.title')" />

    <div v-else-if="hasLoadError" class="impact-state" data-testid="environmental-impact-error">
      <p>{{ $t('profile.environmentalImpact.unavailable') }}</p>
      <ButtonComponent is-discreet @click="store.refresh()">
        {{ $t('profile.environmentalImpact.retry') }}
      </ButtonComponent>
    </div>

    <template v-else-if="impact">
      <div v-if="impact.status === 'unavailable'" data-testid="environmental-impact-unavailable">
        <p>{{ $t('profile.environmentalImpact.unavailable') }}</p>
      </div>

      <template v-else>
        <p v-if="impact.status === 'no_recorded_usage'" data-testid="environmental-impact-empty">
          {{ $t('profile.environmentalImpact.noRecordedUsage') }}
        </p>

        <template v-else-if="impact.totals">
          <p class="impact-run-count" data-testid="environmental-impact-run-count">
            {{
              $t(
                'profile.environmentalImpact.recordedUsage',
                { n: impact.totals.observed_run_count },
                impact.totals.observed_run_count
              )
            }}
          </p>

          <dl class="impact-metrics">
            <div>
              <dt>{{ $t('profile.environmentalImpact.energy') }}</dt>
              <dd data-testid="environmental-impact-energy">
                {{ metricValue(impact.totals.energy_kwh) }}
                kWh
              </dd>
            </div>
            <div>
              <dt>{{ $t('profile.environmentalImpact.carbon') }}</dt>
              <dd data-testid="environmental-impact-carbon">
                {{ metricValue(impact.totals.gwp_kgco2e) }}
                kg CO₂e
              </dd>
            </div>
            <div>
              <dt>{{ $t('profile.environmentalImpact.water') }}</dt>
              <dd data-testid="environmental-impact-water">
                {{ metricValue(impact.totals.water_l) }}
                L
              </dd>
            </div>
          </dl>
          <p class="is-size-7 has-text-grey">
            {{ $t('profile.environmentalImpact.rangeHint') }}
          </p>
        </template>

        <p
          v-if="impact.partial"
          class="is-size-7 impact-warning"
          data-testid="environmental-impact-partial"
        >
          {{ $t('profile.environmentalImpact.partial') }}
        </p>
      </template>

      <p
        v-if="impact.freshness === 'stale'"
        class="is-size-7 impact-warning"
        data-testid="environmental-impact-stale"
      >
        {{ $t('profile.environmentalImpact.stale') }}
      </p>

      <dl v-if="impact.coverage" class="impact-coverage">
        <div v-if="coverageDate(impact.coverage.coverage_started_at)">
          <dt>{{ $t('profile.environmentalImpact.coverageSince') }}</dt>
          <dd>
            {{ coverageDate(impact.coverage.coverage_started_at) }}
          </dd>
        </div>
        <div v-if="coverageDate(impact.coverage.processed_through)">
          <dt>{{ $t('profile.environmentalImpact.processedThrough') }}</dt>
          <dd>
            {{ coverageDate(impact.coverage.processed_through) }}
          </dd>
        </div>
        <div v-if="coverageDate(impact.coverage.last_success_at)">
          <dt>{{ $t('profile.environmentalImpact.lastSync') }}</dt>
          <dd>
            {{ coverageDate(impact.coverage.last_success_at) }}
          </dd>
        </div>
      </dl>
    </template>
  </section>
</template>

<style scoped>
.environmental-impact {
  margin-top: 1.25rem;
}

.environmental-impact .subtitle {
  margin-bottom: 1rem;
}

.impact-state,
.impact-run-count,
.impact-warning {
  margin-bottom: 0.75rem;
}

.impact-metrics,
.impact-coverage {
  display: grid;
  gap: 0.75rem;
  margin: 1rem 0;
}

.impact-metrics div,
.impact-coverage div {
  display: grid;
  grid-template-columns: minmax(7rem, 1fr) 2fr;
  gap: 1rem;
}

.impact-metrics dd,
.impact-coverage dd {
  margin: 0;
  overflow-wrap: anywhere;
}

@media (max-width: 767px) {
  .impact-metrics div,
  .impact-coverage div {
    grid-template-columns: 1fr;
    gap: 0.25rem;
  }
}
</style>
