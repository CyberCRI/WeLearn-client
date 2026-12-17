<script setup lang="ts">
import CheckboxComponent from '@/components/CheckboxComponent.vue';
import type { DeviceConsentPurpose } from '@/types';

const PURPOSES: DeviceConsentPurpose[] = ['audience', 'replay'];

// the ticked purposes; none by default, so only an explicit tick counts as consent
const selected = defineModel<DeviceConsentPurpose[]>({ required: true });

// replay records the screen for mixpanel: it goes with audience
const update = (value: DeviceConsentPurpose[]) => {
  selected.value = value.includes('audience') ? value : [];
};
</script>

<template>
  <ul class="consent-purposes">
    <li v-for="purpose in PURPOSES" :key="purpose" class="mb-3">
      <CheckboxComponent
        :id="`consent-${purpose}`"
        name="consent-purposes"
        :value="purpose"
        :label="$t(`consent.purposes.${purpose}.label`)"
        :model-value="selected"
        :checked="selected.includes(purpose)"
        :is-disabled="purpose === 'replay' && !selected.includes('audience')"
        :data-testid="`consent-purpose-${purpose}`"
        @update:model-value="update"
      />
      <p class="is-size-7 has-text-grey ml-5">
        {{ $t(`consent.purposes.${purpose}.description`) }}
      </p>
    </li>
  </ul>
</template>
