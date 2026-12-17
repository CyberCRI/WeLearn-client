import { useUserStore } from '@/features/user/stores/user';
import { clearChatUserData } from '@/features/chat/userData';
import { clearSearchUserData } from '@/features/search/userData';
import { clearSyllabusUserData } from '@/features/syllabus/userData';
import { clearProgress } from '@/features/learn/progress';

// at boot, not when each store loads: a feature not opened in this tab may still keep the
// previous user's data in localStorage (a guest's syllabus draft, the learn progress)
export const registerUserDataResets = () => {
  const userStore = useUserStore();
  [clearChatUserData, clearSearchUserData, clearSyllabusUserData, clearProgress].forEach(
    userStore.registerUserDataReset
  );
};
