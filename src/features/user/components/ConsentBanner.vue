<script setup lang="ts">
import { ref } from 'vue';
import ButtonComponent from '@/components/ButtonComponent.vue';
import ConsentPurposeList from '@/features/user/components/ConsentPurposeList.vue';
import { useConsentStore } from '@/features/user/stores/consent';
import type { DeviceConsentPurpose } from '@/types';

const consent = useConsentStore();
const isCustomizing = ref(false);
const selected = ref<DeviceConsentPurpose[]>([]);

const chooseAll = (granted: boolean) =>
  consent.choose({ audience: granted, replay: granted }, 'banner');

const saveSelected = () =>
  consent.choose(
    { audience: selected.value.includes('audience'), replay: selected.value.includes('replay') },
    'banner'
  );
</script>

<template>
  <section
    v-if="consent.shouldAsk"
    class="consent-banner"
    role="dialog"
    aria-labelledby="consent-title"
    data-testid="consent-banner"
  >
    <div class="consent-content">
      <p id="consent-title" class="has-text-weight-bold mb-1">
        {{ $t('consent.title') }}
      </p>
      <p class="is-size-7">
        {{ $t('consent.text') }}
        <router-link to="/terms">{{ $t('consent.policyLink') }}</router-link>
      </p>
      <ConsentPurposeList v-if="isCustomizing" v-model="selected" class="mt-3" />
    </div>
    <!-- refusing stays one click away, next to accepting; discreet on purpose (product choice) -->
    <div class="buttons consent-actions">
      <ButtonComponent v-if="isCustomizing" data-testid="consent-save" @click="saveSelected">
        {{ $t('consent.save') }}
      </ButtonComponent>
      <ButtonComponent v-else data-testid="consent-customize" @click="isCustomizing = true">
        {{ $t('consent.customize') }}
      </ButtonComponent>
      <ButtonComponent
        color="primary"
        is-discreet
        data-testid="consent-refuse"
        @click="chooseAll(false)"
      >
        {{ $t('consent.refuseAll') }}
      </ButtonComponent>
      <ButtonComponent color="primary" data-testid="consent-accept" @click="chooseAll(true)">
        {{ $t('consent.acceptAll') }}
      </ButtonComponent>
    </div>
  </section>
</template>

<style scoped>
.consent-banner {
  position: fixed;
  bottom: 1rem;
  left: 50%;
  transform: translateX(-50%);
  /* above the welcome modal, so both stay usable */
  z-index: 50;
  width: min(48rem, calc(100% - 2rem));
  max-height: calc(100vh - 2rem);
  overflow-y: auto;
  display: flex;
  align-items: center;
  gap: 1rem;
  padding: 1rem 1.5rem;
  background-color: var(--neutral-0);
  border: 1px solid var(--neutral-20);
  border-radius: 0.4rem;
}

.consent-content {
  flex: 1;
}

.consent-actions {
  flex-direction: column;
  align-items: stretch;
  margin-bottom: 0;
}

@media (max-width: 650px) {
  .consent-banner {
    flex-direction: column;
    align-items: stretch;
  }
}
</style>
