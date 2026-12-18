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
import ResearchConsentModal from '@/features/user/components/modals/ResearchConsentModal.vue';
import ResearchInviteNotice from '@/features/user/components/ResearchInviteNotice.vue';
import BookmarkErrorNotice from '@/features/user/components/BookmarkErrorNotice.vue';
import ErrorComponent from '@/components/ErrorComponent.vue';
import { useSourcesStore } from '@/features/search/stores/sources';
import { useBookmarksStore } from '@/features/user/stores/bookmarks';
import { getQueryParamValue } from '@/utils/urlsUtils';
import { getUserAndSession } from '@/features/user/utils/auth';
import { useAuthStore } from './features/user/stores/auth';
import { useChatStore } from '@/features/chat/stores/chat';
import { useGuestQuotaStore } from '@/features/user/stores/guestQuota';
import { useAccountAccessStore } from '@/features/user/stores/accountAccess';
import { useConsentStore } from '@/features/user/stores/consent';
import { useResearchInviteStore } from '@/features/user/stores/researchInvite';
import { dropExpiredPendingSyllabus } from '@/features/syllabus/utils/syllabusDownload';

const { getSourcesList, getInfoPerCorpus } = useSourcesStore();
const { getBookmarks } = useBookmarksStore();
const chatStore = useChatStore();
const guestQuota = useGuestQuotaStore();
const accountAccess = useAccountAccessStore();
const consent = useConsentStore();
const researchInvite = useResearchInviteStore();
const fetchError = ref(false);

const authStore = useAuthStore();

// no answer, or a server error: the app can't work without a session. a rate-limited guest gets
// the sign-up prompt, and a 401 or an ended access logs out with its own message
const isBootFailure = (error: unknown) => {
  const status = (error as { response?: { status?: number } })?.response?.status;
  return status === undefined || status >= 500;
};

// guests get a session too: the API links their anonymous user to the account when they sign up.
// the session comes first, so every other call carries its id (the research data needs it)
async function initCalls() {
  let hasSession = true;
  try {
    await getUserAndSession(getQueryParamValue('referer') || '');
  } catch (error) {
    hasSession = false;
    if (isBootFailure(error)) fetchError.value = true;
  }

  try {
    await Promise.all([
      getInfoPerCorpus(),
      getSourcesList(),
      // answered for the session's user (a guest who logged in gets the account's user): the
      // latest chat, the guest quota, the privacy choices the API records, and the study of a
      // kept invitation link (its consent is asked on any page)
      ...(hasSession
        ? [
            chatStore.restoreLatestThread(),
            guestQuota.refresh(),
            consent.syncWithApi(),
            researchInvite.check()
          ]
        : []),
      // bookmarks need an account
      ...(authStore.isGuest ? [] : [getBookmarks()]),
      // a Google or email login is limited in time: says so once, the profile shows what is left
      ...(authStore.isAuthenticated ? [accountAccess.refresh()] : [])
    ]);
  } catch (err) {
    console.error(err);
  }
}

onMounted(() => {
  dropExpiredPendingSyllabus();
  void initCalls();
});
</script>

<template>
  <div class="fullscreen">
    <ConsentBanner />
    <SignupPromptModal />
    <SessionExpiredModal />
    <AccessEndedModal />
    <LimitedAccessModal />
    <ResearchConsentModal />
    <ResearchInviteNotice />
    <BookmarkErrorNotice />
    <ErrorComponent v-if="fetchError" />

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
