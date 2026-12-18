<script setup lang="ts">
import ToasterComponent from '@/components/ToasterComponent.vue';
import { useBookmarksStore } from '@/features/user/stores/bookmarks';

const bookmarks = useBookmarksStore();
</script>

<template>
  <!-- in App.vue: a bookmark can be toggled from the chat, the search, the syllabus or the bookmarks page -->
  <ToasterComponent
    v-if="bookmarks.hasBookmarkError"
    level="error"
    headingTag="h2"
    role="alert"
    data-testid="bookmarkError"
    :title="$t('bookmarkError.title')"
    :description="$t('bookmarkError.description')"
    isFloating
    isClosable
    @close="bookmarks.clearBookmarkError"
  />
</template>
