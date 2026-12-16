import { postUserAndSession } from '@/api/user';
import { useUserStore } from '@/features/user/stores/user';
import { useAuthStore } from '@/features/user/stores/auth';
import { apiErrorCode } from '@/utils/apiErrors';

// made when the module loads, so a page that asks before App.vue's boot call waits for it too
let markSessionReady: () => void;
const sessionReady = new Promise<void>((resolve) => (markSessionReady = resolve));

// for calls the API answers for the session's user (the chat list): after a login, the stored
// session is still the guest's until user_and_session answers. also ready when that call failed
export const whenSessionReady = (): Promise<void> => sessionReady;

export const getUserAndSession = async (referer?: string): Promise<string> => {
  try {
    const status = await handleUserAndSessionPost(referer);

    return status;
  } catch (error) {
    console.warn('Failed to get user and session:', error);
    // 429 RATE_LIMITED: too many new guests from this network. the guest has no session, so the
    // tools would fail; an account is never limited, hence the signup prompt
    const authStore = useAuthStore();
    if (authStore.isGuest && apiErrorCode(error) === 'RATE_LIMITED') {
      authStore.askToSignUp('tooManyGuests');
    }
    throw error;
  } finally {
    markSessionReady();
  }
};

const handleUserAndSessionPost = async (referer?: string): Promise<string> => {
  const response = await postUserAndSession(referer);

  if (!response || !response.data) {
    throw new Error('Invalid response from server');
  }
  // saves the session, and clears the previous user's data if the user changed
  useUserStore().syncUserId(response.data.user_id, response.data.session_id);
  return response.data.message;
};
