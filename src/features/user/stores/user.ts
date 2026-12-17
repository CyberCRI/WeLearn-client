import { defineStore } from 'pinia';
import { clearFromStorage, getFromStorage, saveToStorage } from '@/utils/storage';
import { identifyUser, resetAnalytics } from '@/utils/analytics';
import { useBookmarksStore } from '@/features/user/stores/bookmarks';
import { clearSavedForms } from '@/composables/useEvalForms';

export const useUserStore = defineStore('user', () => {
  // the features above user clear their own data: user never imports them
  const userDataResets = new Set<() => void>();
  const registerUserDataReset = (reset: () => void) => {
    userDataResets.add(reset);
  };

  // the previous user's history must not show up for the next one;
  // language and the consent banner choices are device preferences, they stay
  const clearUserData = () => {
    resetAnalytics();
    useBookmarksStore().$reset();
    // the next user must be asked the self-evaluations again
    clearSavedForms();
    userDataResets.forEach((reset) => reset());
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
    registerUserDataReset,
    syncUserId,
    forgetUser
  };
});
