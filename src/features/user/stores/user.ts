import { defineStore } from 'pinia';
import { clearFromStorage, getFromStorage, saveToStorage } from '@/utils/storage';
import { identifyUser, resetAnalytics } from '@/utils/analytics';
import { useBookmarksStore } from '@/features/user/stores/bookmarks';
/* eslint-disable no-restricted-imports -- ponytail: clearUserData resets every feature, so user
   imports features above it and learn. to fix: each feature registers its own reset with the user store */
import { useChatStore } from '@/features/chat/stores/chat';
import { useChatHistoryStore } from '@/features/chat/stores/chatHistory';
import { useSearchStore } from '@/features/search/stores/search';
import { PENDING_SYLLABUS_KEY } from '@/features/syllabus/utils/syllabusDownload';
import { DRAFT_KEY } from '@/features/syllabus/utils/courseDraft';
import { clearProgress } from '@/features/learn/progress';
/* eslint-enable no-restricted-imports */
import { clearSavedForms } from '@/composables/useEvalForms';

export const useUserStore = defineStore('user', () => {
  // the previous user's history must not show up for the next one;
  // language and the consent banner choices are device preferences, they stay
  const clearUserData = () => {
    resetAnalytics();
    useChatStore().$reset();
    useChatHistoryStore().$reset();
    useSearchStore().$reset();
    useBookmarksStore().$reset();
    // a guest's syllabus waiting for a login must not download for someone else
    clearFromStorage(PENDING_SYLLABUS_KEY);
    // the draft of a syllabus holds its whole text: it belongs to the account
    clearFromStorage(DRAFT_KEY);
    // the next user would see the previous one's progress, and not be asked the self-evaluations
    clearProgress();
    clearSavedForms();
  };

  // after a logout: the next user_and_session must start a new guest, not reuse the account's
  // session nor compare against its user id
  const forgetUser = () => {
    clearUserData();
    clearFromStorage('userId');
    clearFromStorage('sessionId');
  };

  // call with every user id the API returns. Without a sessionId, a user change
  // drops the stored session: the next user_and_session stores a new one
  const syncUserId = (userId: string, sessionId?: string) => {
    const storedUserId = getFromStorage('userId');

    if (storedUserId && storedUserId !== userId) {
      clearUserData();
      if (getFromStorage('sessionId') !== sessionId) {
        clearFromStorage('sessionId');
      }
    }

    if (sessionId) saveToStorage('sessionId', sessionId);
    saveToStorage('userId', userId);
    identifyUser(userId);
  };

  return {
    syncUserId,
    forgetUser
  };
});
