<script setup lang="ts">
import ClosableToast from '@/components/ClosableToast.vue';
import { useResearchInviteStore } from '@/features/user/stores/researchInvite';

const researchInvite = useResearchInviteStore();
</script>

<template>
  <!-- in App.vue: the kept code of a study link is checked at each start, on any page -->
  <ClosableToast
    v-if="researchInvite.isEndedNoticeOpen"
    :title="$t('researchInvite.ended.title')"
    :description="$t('researchInvite.ended.description')"
    data-testid="research-invite-ended"
    closeTestId="research-invite-ended-close"
    @close="researchInvite.closeEndedNotice"
  />
</template>
