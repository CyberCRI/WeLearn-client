<script setup lang="ts">
import ModalComponent from '@/components/ModalComponent.vue';
import ButtonComponent from '@/components/ButtonComponent.vue';
import { useResearchInviteStore } from '@/features/user/stores/researchInvite';

const researchInvite = useResearchInviteStore();
</script>

<template>
  <!-- no close button: refusing is as easy as accepting, and the app works the same either way.
       v-if: ModalComponent reads isOpen only once -->
  <ModalComponent
    v-if="researchInvite.status === 'asking'"
    data-testid="research-consent"
    :title="$t('researchInvite.consent.title')"
    :isOpen="true"
    size="medium"
  >
    <template #extraInfo>
      <div class="research-consent content">
        <p v-if="researchInvite.invite?.label" class="group">
          {{ $t('researchInvite.page.group', { label: researchInvite.invite.label }) }}
        </p>
        <p>{{ $t('researchInvite.consent.intro') }}</p>
        <p>{{ $t('researchInvite.consent.kept') }}</p>
        <p>{{ $t('researchInvite.consent.choice') }}</p>
        <p v-if="researchInvite.hasSendError" class="help is-danger" role="alert">
          {{ $t('researchInvite.consent.sendError') }}
        </p>
      </div>
    </template>
    <template #actions>
      <!-- the same weight for both answers -->
      <ButtonComponent
        color="primary"
        :disabled="researchInvite.isSending"
        data-testid="research-refuse"
        @click="researchInvite.answer(false)"
      >
        {{ $t('researchInvite.consent.refuse') }}
      </ButtonComponent>
      <ButtonComponent
        color="primary"
        :disabled="researchInvite.isSending"
        data-testid="research-accept"
        @click="researchInvite.answer(true)"
      >
        {{ $t('researchInvite.consent.accept') }}
      </ButtonComponent>
    </template>
  </ModalComponent>
</template>

<style scoped>
.research-consent {
  color: var(--neutral-70);
}

.group {
  font-weight: 600;
  color: var(--neutral-90);
}
</style>
