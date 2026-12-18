import { defineStore } from 'pinia';
import { ref } from 'vue';
import { getResearchInvite, postConsents } from '@/api/user';
import { useConsentStore } from '@/features/user/stores/consent';
import { whenSessionReady } from '@/features/user/utils/auth';
import { apiErrorCode, retryOnceIfRateLimited } from '@/utils/apiErrors';
import { clearFromStorage, getFromStorage, saveToStorage } from '@/utils/storage';
import type { ApiResponse } from '@/types/api';

const STORAGE_KEY = 'researchInvite';
// the research consent text the participant is shown (the CY study's, 2027); a new text gets a
// new version, recorded with each choice
export const RESEARCH_CONSENT_VERSION = 'research-cy-2027';
// the study can't be joined with this code any more
const ENDED_REASONS = ['STUDY_OVER', 'INVITE_NOT_FOUND'];

export type ResearchInviteStatus =
  | 'idle'
  | 'checking'
  // a guest: the study needs an account
  | 'loginNeeded'
  // logged in through another identity provider than the study's
  | 'wrongProvider'
  // the research consent modal is open
  | 'asking'
  // answered, now or before: the code is forgotten
  | 'done'
  // the study is over or the code unknown: the code is forgotten
  | 'ended'
  // the api could not answer: the code stays for the next start
  | 'error';

// the code of a research study's invitation link (/etude/:code), kept until the participant
// answers the research consent; a logged-in participant is asked on any page
export const useResearchInviteStore = defineStore('researchInvite', () => {
  const code = ref<string | null>(getFromStorage(STORAGE_KEY));
  const invite = ref<ApiResponse<'/user/research-invites/{code}'> | null>(null);
  const status = ref<ResearchInviteStatus>('idle');
  const isEndedNoticeOpen = ref(false);
  const isSending = ref(false);
  const hasSendError = ref(false);
  let checking: { code: string; done: Promise<void> } | null = null;

  const forget = () => {
    code.value = null;
    clearFromStorage(STORAGE_KEY);
  };

  const end = () => {
    forget();
    status.value = 'ended';
    isEndedNoticeOpen.value = true;
  };

  // a new link replaces the code kept before
  const keep = (next: string) => {
    if (next === code.value) return;
    code.value = next;
    saveToStorage(STORAGE_KEY, next);
    status.value = 'idle';
  };

  const runCheck = async (checked: string) => {
    status.value = 'checking';
    // the api answers for the session's user: after a login, the account's
    await whenSessionReady();
    try {
      const answer = await retryOnceIfRateLimited(() => getResearchInvite(checked));
      if (checked !== code.value) return;
      invite.value = answer;
      if (answer.eligible) {
        if (answer.answered) {
          forget();
          status.value = 'done';
        } else {
          status.value = 'asking';
        }
      } else if (answer.reason === 'ACCOUNT_REQUIRED') {
        status.value = 'loginNeeded';
      } else if (answer.reason === 'WRONG_IDENTITY_PROVIDER') {
        status.value = 'wrongProvider';
      } else {
        end();
      }
    } catch (error) {
      console.error('Failed to check the research invitation:', error);
      status.value = 'error';
      checking = null;
    }
  };

  // once per code: the start-up check and the invitation page share it
  const check = (): Promise<void> => {
    const current = code.value;
    if (!current) return Promise.resolve();
    if (checking?.code !== current) checking = { code: current, done: runCheck(current) };
    return checking.done;
  };

  // the research choice, tied to the study of the code; false when it was not recorded
  const answer = async (granted: boolean): Promise<boolean> => {
    const answered = code.value;
    if (!answered) return false;
    isSending.value = true;
    hasSendError.value = false;
    try {
      const response = await postConsents({
        choices: [{ purpose: 'research', granted }],
        policy_version: RESEARCH_CONSENT_VERSION,
        source: 'workshop',
        invite_code: answered
      });
      useConsentStore().recorded = response.data;
      forget();
      status.value = 'done';
      return true;
    } catch (error) {
      console.error('Failed to record the research choice:', error);
      if (ENDED_REASONS.includes(apiErrorCode(error) ?? '')) end();
      else hasSendError.value = true;
      return false;
    } finally {
      isSending.value = false;
    }
  };

  const closeEndedNotice = () => {
    isEndedNoticeOpen.value = false;
  };

  return {
    code,
    invite,
    status,
    isEndedNoticeOpen,
    isSending,
    hasSendError,
    keep,
    check,
    answer,
    closeEndedNotice
  };
});
