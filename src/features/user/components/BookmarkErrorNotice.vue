<script setup lang="ts">
import ClosableToast from '@/components/ClosableToast.vue';
import { useBookmarksStore } from '@/features/user/stores/bookmarks';

const bookmarks = useBookmarksStore();
</script>

<template>
  <!-- in App.vue: a bookmark can be toggled from the chat, the search, the syllabus or the bookmarks page -->
  <ClosableToast
    v-if="bookmarks.hasBookmarkError"
    level="error"
    :title="$t('bookmarkError.title')"
    :description="$t('bookmarkError.description')"
    data-testid="bookmarkError"
    closeTestId="closeBookmarkError"
    @close="bookmarks.clearBookmarkError"
  />
</template>
