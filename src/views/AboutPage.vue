<script setup lang="ts">
import { useSourcesStore } from '@/stores/sources';
import i18n from '@/localisation/i18n';
import { idToLabel } from '@/utils/strings';

const sourcesStore = useSourcesStore();
</script>
<template>
  <div class="wrapper py-6">
    <div class="presentation is-flex is-fullwidth is-justify-content-center is-align-items-center">
      <div class="call-to-action is-flex is-flex-direction-column is-justify-content-space-between">
        <h1
          class="title is-size-1 is-size-4-mobile has-text-weight-bold has-text-centered is-uppercase"
        >
          {{ $t('landing.slogan') }}
        </h1>
        <p class="subtitle is-size-6-mobile has-text-centered mb-6">
          {{ $t('landing.description') }}
        </p>
      </div>
    </div>

    <div class="partnership">
      <div class="logos my-4">
        <img alt="Learning Planet Institute" class="partner-logo" src="@/assets/lpi_logo.png" />
        <img alt="Fondation UVED" class="partner-logo" src="@/assets/uved.png" />
        <img alt="CY Cergy Paris Université" class="partner-logo" src="@/assets/cy_logo.png" />
        <img alt="France 2030" class="partner-logo" src="@/assets/france2030.png" />
      </div>
      <p class="subtitle is-6 mt-6">{{ $t('landing.partnership') }}</p>
    </div>

    <div class="product-description">
      <h2 class="title is-size-4 pt-6 has-text-centered">{{ $t('landing.aboutTitle') }}</h2>
      <p class="subtitle is-size-6-mobile">
        {{ $t('landing.aboutDescription') }}
      </p>
    </div>

    <div class="section mt-6" v-if="sourcesStore?.infoPerCorpus?.length > 0">
      <div class="description mx-auto">
        <h2 class="subtitle has-text-weight-bold mb-2">{{ $t('landing.sourcesTitle') }}</h2>
        <p class="subtitle is-size-6">
          {{ $t('landing.sourcesDescription_1') }}
        </p>
        <p class="subtitle is-size-6">
          {{ $t('landing.sourcesDescription_2') }}
        </p>
        <p class="subtitle is-size-6 pb-2">
          {{ $t('landing.sourcesDescription_3') }}
        </p>
        <div class="table-wrapper">
          <table class="sources-table">
            <thead>
              <tr>
                <th>{{ $t('landing.sourceNameTitle') }}</th>
                <th>{{ $t('landing.sourceUrlTitle') }}</th>
                <th class="qty-sources">{{ $t('landing.sourceNumberTitle') }}</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="source in sourcesStore.infoPerCorpus" :key="source.corpus">
                <td>{{ $t(`corpus.${source.corpus}`, idToLabel(source.corpus)) }}</td>
                <td>
                  <a target="_blank" rel="noopener noreferrer" :href="source.url">{{
                    source.url
                  }}</a>
                </td>
                <td class="qty-sources">
                  {{ new Intl.NumberFormat(i18n.global.locale.value).format(source.qty_in_qdrant) }}
                </td>
              </tr>
            </tbody>
            <tfoot>
              <tr>
                <th colspan="2" scope="row">Total</th>
                <th>
                  {{
                    new Intl.NumberFormat(i18n.global.locale.value).format(
                      sourcesStore.totalInQdrant
                    )
                  }}
                </th>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>
    </div>
    <div class="section mt-6">
      <div class="is-flex is-fullwidth is-justify-content-space-evenly">
        <div class="description">
          <p class="subtitle is-size-6-mobile has-text-weight-bold mb-2">
            {{ $t('landing.horizontal.section_one.title') }}
          </p>
          <p class="subtitle is-size-6 pb-6">
            {{ $t('landing.horizontal.section_one.content') }}
          </p>
        </div>
      </div>
    </div>
    <div class="section">
      <div class="is-flex is-fullwidth is-justify-content-space-evenly">
        <div class="description">
          <p class="subtitle is-size-6-mobile has-text-weight-bold mb-2">
            {{ $t('landing.horizontal.section_two.title') }}
          </p>
          <p class="subtitle is-size-6 is-size-6-mobile pb-6">
            {{ $t('landing.horizontal.section_two.content') }}
          </p>
        </div>
      </div>
    </div>
    <div class="section">
      <div class="is-flex is-fullwidth is-justify-content-space-evenly">
        <div class="description">
          <p class="subtitle is-size-6-mobile has-text-weight-bold mb-2">
            {{ $t('landing.horizontal.section_three.title') }}
          </p>
          <p class="subtitle is-size-6 pb-6">
            {{ $t('landing.horizontal.section_three.content') }}
          </p>
        </div>
      </div>
    </div>

    <div class="section">
      <div class="description mx-auto">
        <h2 class="subtitle has-text-weight-bold mb-2">
          {{ $t('landing.environmentalTitle') }}
        </h2>
        <p class="subtitle is-size-6">
          {{ $t('landing.environmentalDescription_1') }}
        </p>
        <p class="subtitle is-size-6">
          {{ $t('landing.environmentalDescription_2') }}
        </p>
        <i18n-t
          keypath="landing.environmentalDisclaimer"
          tag="p"
          class="subtitle is-size-6 disclaimer"
        >
          <template #ecologits>
            <a href="https://ecologits.ai/" target="_blank" rel="noopener noreferrer">EcoLogits</a>
          </template>
        </i18n-t>
        <div class="environmental-impact-charts">
          <img
            class="environmental-impact-chart"
            src="@/assets/electricity-by-model-wh.png"
            :alt="$t('landing.electricityByModelAlt')"
          />
          <img
            class="environmental-impact-chart"
            src="@/assets/carbon-footprint-by-model-gco2eq.png"
            :alt="$t('landing.carbonFootprintByModelAlt')"
          />
        </div>
      </div>
    </div>

    <div class="section px-6 pb-6">
      <div class="bottom-section">
        <div>
          <p class="subtitle is-size-6-mobile has-text-weight-bold">
            {{ $t('landing.vertical.section_one.title') }}
          </p>
          <p class="subtitle is-size-6-mobile">{{ $t('landing.vertical.section_one.content') }}</p>
        </div>
        <div>
          <p class="subtitle is-size-6-mobile has-text-weight-bold">
            {{ $t('landing.vertical.section_two.title') }}
          </p>
          <p class="subtitle is-size-6-mobile">{{ $t('landing.vertical.section_two.content') }}</p>
        </div>
        <div>
          <p class="subtitle is-size-6-mobile has-text-weight-bold">
            {{ $t('landing.vertical.section_three.title') }}
          </p>
          <p class="subtitle is-size-6-mobile">
            {{ $t('landing.vertical.section_three.content') }}
          </p>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.sources-table th {
  text-align: left;
  padding-left: 0;
}

.sources-table td {
  padding-left: 0;
  padding-right: 0;
}

.sources-table .qty-sources {
  text-align: right;
}

.sources-table tfoot th {
  padding-top: 1rem;
  border-top: 1px solid black;
  padding-left: 0;
  padding-right: 0;
  text-align: right;
}

.sources-table {
  width: 90%;
}

.wrapper {
  width: 100%;
}

.presentation {
  width: 60%;
  height: 100%;
  margin: auto;
}

.partnership {
  width: 90%;
  margin: auto;
  text-align: left;
}

/* the logos get the full width (the old 45% box made them spill out to the right) and scale with
   the screen: one row on wide screens, centered rows when they wrap */
.logos {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  align-items: center;
  gap: clamp(1rem, 4vw, 3.5rem);
}

.partner-logo {
  height: clamp(2.5rem, 6vw, 5rem);
  width: auto;
  max-width: 40%;
  object-fit: contain;
}

.partnership .subtitle {
  max-width: 40rem;
  margin-inline: auto;
}

/* too narrow for one row: an invisible full-width break after the second logo gives 2 + 2 rows,
   each centred at the logos' own width, rather than three logos and an orphan */
@media (max-width: 400px) {
  .logos {
    row-gap: 0.5rem;
  }

  .logos::after {
    content: '';
    flex-basis: 100%;
    order: 1;
  }

  .partner-logo:nth-child(n + 3) {
    order: 2;
  }
}

.product-description {
  width: 60%;
  margin: auto;
  text-align: left;
}

.section {
  width: 100%;
  margin: auto;
}

.environmental-impact-charts {
  display: flex;
  flex-direction: column;
  justify-content: center;
  align-items: center;
  gap: 1.5rem;
  width: 90%;
  margin: 1.5rem auto 0;
}

.environmental-impact-chart {
  display: block;
  flex: 0 1 auto;
  width: 100%;
  max-width: 723px;
  height: auto;
}

.description {
  width: 40%;
  border-bottom: 1px solid #e0e0e0;
}

.disclaimer {
  font-style: italic;
}

.call-to-action {
  height: 60%;
}

.is-local-size-1 {
  font-size: 4rem;
}

.bottom-section {
  display: flex;
  margin-inline: 3rem;
  gap: 3rem;
}

@media (max-width: 767px) {
  .presentation {
    width: 90%;
  }

  .product-description {
    width: 90%;
    text-align: left;
  }

  .section.mt-6 {
    --bulma-section-padding: 1.5rem;
    margin-top: 1rem !important;
  }

  .section {
    --bulma-section-padding: 1.5rem;
  }

  .px-6 {
    padding-left: 1.5rem !important;
    padding-right: 1.5rem !important;
  }

  .description {
    width: 100%;
  }

  .bottom-section {
    display: flex;
    flex-direction: column;
    margin-inline: 0rem;
    gap: 2rem;
  }
}
</style>
