<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import ButtonComponent from '@/components/ButtonComponent.vue';
import ConsentPurposeList from '@/features/user/components/ConsentPurposeList.vue';
import i18n from '@/localisation/i18n';
import { useConsentStore } from '@/features/user/stores/consent';
import { parseApiDate } from '@/utils/time';
import type { DeviceConsentPurpose, RecordedConsentPurpose } from '@/types';

const consent = useConsentStore();

const selected = ref<DeviceConsentPurpose[]>([]);
const isSaved = ref(false);
const hasLoadError = ref(false);
const failedPurpose = ref<RecordedConsentPurpose | null>(null);

// the choice in force, also when it changes from the API (another device)
watch(
  () => consent.consents,
  (consents) => {
    selected.value = consents
      ? (['audience', 'replay'] as const).filter((purpose) => consents.purposes[purpose])
      : [];
  },
  { immediate: true }
);

const { t } = i18n.global;
const formatDate = (date: Date) =>
  date.toLocaleDateString(i18n.global.locale.value, { dateStyle: 'long' });

const save = () => {
  consent.choose(
    { audience: selected.value.includes('audience'), replay: selected.value.includes('replay') },
    'preferences'
  );
  isSaved.value = true;
};

// research only where this site collects for a workshop now
const recordedPurposes = computed<RecordedConsentPurpose[]>(() =>
  consent.recorded?.research_collection_active ? ['research'] : []
);

const stateOf = (purpose: RecordedConsentPurpose) => consent.recorded?.purposes[purpose] ?? null;

const statusOf = (purpose: RecordedConsentPurpose) => {
  const state = stateOf(purpose);
  if (!state) return t('consent.choices.notChosen');
  const date = formatDate(parseApiDate(state.created_at));
  return t(state.granted ? 'consent.choices.grantedOn' : 'consent.choices.refusedOn', { date });
};

const toggle = async (purpose: RecordedConsentPurpose) => {
  failedPurpose.value = null;
  const isRecorded = await consent.record(purpose, !stateOf(purpose)?.granted);
  if (!isRecorded) failedPurpose.value = purpose;
};

onMounted(async () => {
  hasLoadError.value = !(await consent.loadRecorded());
});
</script>

<template>
  <div class="choices py-6">
    <h1 class="title is-size-3 is-size-4-mobile">{{ $t('consent.choices.title') }}</h1>
    <p class="mb-5">{{ $t('consent.choices.intro') }}</p>

    <section class="choices-card p-5 mb-5" data-testid="choices-analytics">
      <h2 class="has-text-weight-semibold mb-1">{{ $t('consent.choices.analytics') }}</h2>
      <p class="is-size-7 has-text-grey mb-4" data-testid="choices-analytics-status">
        <template v-if="consent.consents">
          {{
            $t('consent.choices.chosenOn', {
              date: formatDate(new Date(consent.consents.date))
            })
          }}
        </template>
        <template v-else>{{ $t('consent.choices.notChosen') }}</template>
      </p>
      <ConsentPurposeList v-model="selected" @update:model-value="isSaved = false" />
      <div class="is-flex is-align-items-center mt-4">
        <ButtonComponent color="primary" data-testid="choices-save" @click="save">
          {{ $t('consent.save') }}
        </ButtonComponent>
        <p v-if="isSaved" class="is-size-7 ml-3" role="status" data-testid="choices-saved">
          {{ $t('consent.choices.saved') }}
        </p>
      </div>
    </section>

    <section v-if="hasLoadError || recordedPurposes.length" class="choices-card p-5">
      <p v-if="hasLoadError" class="has-text-danger" data-testid="choices-load-error">
        {{ $t('consent.choices.loadError') }}
      </p>
      <ul v-else-if="consent.recorded">
        <li
          v-for="purpose in recordedPurposes"
          :key="purpose"
          class="recorded-purpose mb-4"
          :data-testid="`choices-${purpose}`"
        >
          <div>
            <h2 class="has-text-weight-semibold">{{ $t(`consent.purposes.${purpose}.label`) }}</h2>
            <p class="is-size-7 has-text-grey">
              {{ $t(`consent.purposes.${purpose}.description`) }}
            </p>
            <p class="is-size-7 mt-1" :data-testid="`choices-${purpose}-status`">
              {{ statusOf(purpose) }}
            </p>
            <p v-if="failedPurpose === purpose" class="is-size-7 has-text-danger mt-1">
              {{ $t('consent.choices.recordError') }}
            </p>
          </div>
          <ButtonComponent
            color="primary"
            is-discreet
            :data-testid="`choices-${purpose}-toggle`"
            @click="toggle(purpose)"
          >
            {{
              $t(stateOf(purpose)?.granted ? 'consent.choices.withdraw' : 'consent.choices.allow')
            }}
          </ButtonComponent>
        </li>
      </ul>
    </section>
  </div>
</template>

<style scoped>
.choices {
  width: 60%;
  max-width: 40rem;
  margin: auto;
}

.choices-card {
  border: 1px solid var(--neutral-20);
  border-radius: 8px;
}

.recorded-purpose {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 1rem;
}

@media (max-width: 767px) {
  .choices {
    width: 90%;
  }

  .recorded-purpose {
    flex-direction: column;
  }
}
</style>
