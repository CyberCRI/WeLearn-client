<script setup lang="ts">
import AiNotice from '@/components/AiNotice.vue';
import GuestQuotaNotice from '@/features/user/components/GuestQuotaNotice.vue';

// under the steps bar of both syllabus paths: the AI notice and, for a guest, what is left today,
// grouped in one quiet block
</script>

<template>
  <div class="path-notices">
    <AiNotice feature="syllabus" />
    <GuestQuotaNotice feature="syllabus" />
  </div>
</template>

<style scoped>
.path-notices {
  display: flex;
  flex-direction: column;
  gap: 0.15rem;
  padding: 0.4rem 1rem;
}
</style>
