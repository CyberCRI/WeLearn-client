import { useSearchStore } from '@/features/search/stores/search';

export const clearSearchUserData = () => {
  useSearchStore().$reset();
};
