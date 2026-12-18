<script setup lang="ts">
import ToasterComponent from '@/components/ToasterComponent.vue';
import { useResearchInviteStore } from '@/features/user/stores/researchInvite';

const researchInvite = useResearchInviteStore();
</script>

<template>
  <!-- in App.vue: the kept code of a study link is checked at each start, on any page -->
  <ToasterComponent
    v-if="researchInvite.isEndedNoticeOpen"
    headingTag="h2"
    role="status"
    data-testid="research-invite-ended"
    :title="$t('researchInvite.ended.title')"
    :description="$t('researchInvite.ended.description')"
    isFloating
    isClosable
    @close="researchInvite.closeEndedNotice"
  />
</template>
