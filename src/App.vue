<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { RouterView } from 'vue-router';
import AppHeader from '@/layouts/AppHeader.vue';
import NavComponent from '@/layouts/nav/NavComponent.vue';
import FooterComponent from '@/layouts/FooterComponent.vue';
import AppLayout from '@/layouts/AppLayout.vue';
import ConsentBanner from '@/features/user/components/ConsentBanner.vue';
import SignupPromptModal from '@/features/user/components/modals/SignupPromptModal.vue';
import SessionExpiredModal from '@/features/user/components/modals/SessionExpiredModal.vue';
import AccessEndedModal from '@/features/user/components/modals/AccessEndedModal.vue';
import LimitedAccessModal from '@/features/user/components/modals/LimitedAccessModal.vue';
import BookmarkErrorNotice from '@/features/user/components/BookmarkErrorNotice.vue';
import { useSourcesStore } from '@/features/search/stores/sources';
import { useBookmarksStore } from '@/features/user/stores/bookmarks';
import { getQueryParamValue } from '@/utils/urlsUtils';
import { getUserAndSession } from '@/features/user/utils/auth';
import { useAuthStore } from './features/user/stores/auth';
import { useChatStore } from '@/features/chat/stores/chat';
import { useGuestQuotaStore } from '@/features/user/stores/guestQuota';
import { useAccountAccessStore } from '@/features/user/stores/accountAccess';
import { useConsentStore } from '@/features/user/stores/consent';
import { dropExpiredPendingSyllabus } from '@/features/syllabus/utils/syllabusDownload';

const { getSourcesList, getInfoPerCorpus } = useSourcesStore();
const { getBookmarks } = useBookmarksStore();
const chatStore = useChatStore();
const guestQuota = useGuestQuotaStore();
const accountAccess = useAccountAccessStore();
const consent = useConsentStore();
const fetchError = ref(false);

const authStore = useAuthStore();

// guests get a session too: the API links their anonymous user to the account when they sign up
async function initCalls() {
  try {
    await Promise.all([
      getInfoPerCorpus(),
      getSourcesList(),
      // once the session belongs to the account (a guest who logged in gets the account's user):
      // its latest chat is looked up through that session
      // the guest quota is counted per session user, so it is read once the session exists,
      // and so are the privacy choices the API records for that user
      getUserAndSession(getQueryParamValue('referer') || '').then(() =>
        Promise.all([chatStore.restoreLatestThread(), guestQuota.refresh(), consent.syncWithApi()])
      ),
      // bookmarks need an account
      ...(authStore.isGuest ? [] : [getBookmarks()]),
      // a Google or email login is limited in time: says so once, the profile shows what is left
      ...(authStore.isAuthenticated ? [accountAccess.refresh()] : [])
    ]);
  } catch (err) {
    console.error(err);
  }
}

onMounted(async () => {
  dropExpiredPendingSyllabus();
  try {
    await initCalls();
  } catch (error) {
    fetchError.value = true;
  }
});
</script>

<template>
  <div class="fullscreen">
    <ConsentBanner />
    <SignupPromptModal />
    <SessionExpiredModal />
    <AccessEndedModal />
    <LimitedAccessModal />
    <BookmarkErrorNotice />

    <AppLayout>
      <template #header v-if="!$route.meta.hideTemplate">
        <AppHeader />
        <NavComponent />
      </template>
      <template #main>
        <RouterView />
      </template>
      <template #footer>
        <FooterComponent />
      </template>
    </AppLayout>
  </div>
</template>

<style scoped>
.fullscreen {
  width: 100vw;
  height: 100vh;
  /* dvh = height actually visible on phones (address bar shown); 100vh is taller there and lets the page scroll the nav away */
  height: 100dvh;
}
</style>
