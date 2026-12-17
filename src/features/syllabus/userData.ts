import { clearFromStorage } from '@/utils/storage';
import { PENDING_SYLLABUS_KEY } from '@/features/syllabus/utils/syllabusDownload';
import { DRAFT_KEY } from '@/features/syllabus/utils/courseDraft';

export const clearSyllabusUserData = () => {
  // a guest's syllabus waiting for a login must not download for someone else
  clearFromStorage(PENDING_SYLLABUS_KEY);
  // the draft of a syllabus holds its whole text: it belongs to the account
  clearFromStorage(DRAFT_KEY);
};
