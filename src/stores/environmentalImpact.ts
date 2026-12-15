import { defineStore } from 'pinia';
import { ref, watch } from 'vue';
import { useAuthStore } from '@/stores/auth';
import { useFeatureFlipStore } from '@/stores/featureFlip';
import { apiErrorCode, isAborted } from '@/utils/apiErrors';
import { getEnvironmentalImpact } from '@/utils/fetch';
import type { ApiSchema } from '@/types/api';

export const useEnvironmentalImpactStore = defineStore('environmentalImpact', () => {
  const impact = ref<ApiSchema<'AccountImpactResponse'> | null>(null);
  const isLoading = ref(false);
  const hasLoadError = ref(false);
  const errorCode = ref<string | undefined>(undefined);
  let controller: AbortController | undefined;
  let accountId: string | undefined;

  const clear = () => {
    controller?.abort();
    controller = undefined;
    accountId = undefined;
    impact.value = null;
    isLoading.value = false;
    hasLoadError.value = false;
    errorCode.value = undefined;
  };

  const refresh = async () => {
    const auth = useAuthStore();
    const featureFlip = useFeatureFlipStore();
    const sub = auth.tokenParsed?.sub;
    if (!featureFlip.isFeatureEnabled('environmentalImpact') || !auth.isAuthenticated || !sub) {
      clear();
      return null;
    }

    controller?.abort();
    controller = new AbortController();
    const requestController = controller;
    accountId = sub;
    impact.value = null;
    isLoading.value = true;
    hasLoadError.value = false;
    errorCode.value = undefined;

    try {
      const result = await getEnvironmentalImpact({ signal: requestController.signal });
      if (
        controller !== requestController ||
        accountId !== sub ||
        !useAuthStore().isAuthenticated ||
        useAuthStore().tokenParsed?.sub !== sub
      ) {
        return null;
      }
      impact.value = result;
      return result;
    } catch (caught) {
      if (
        isAborted(caught, requestController.signal) ||
        controller !== requestController ||
        accountId !== sub
      ) {
        return null;
      }
      hasLoadError.value = true;
      errorCode.value = apiErrorCode(caught);
      return null;
    } finally {
      if (controller === requestController) isLoading.value = false;
    }
  };

  const auth = useAuthStore();
  watch(
    [() => auth.isAuthenticated, () => auth.tokenParsed?.sub],
    ([isAuthenticated, sub], [previousAuthenticated, previousSub]) => {
      if (!isAuthenticated || !sub) clear();
      else if (sub !== previousSub || previousAuthenticated !== isAuthenticated) void refresh();
    },
    { immediate: true }
  );

  const $reset = () => clear();

  return {
    impact,
    isLoading,
    hasLoadError,
    errorCode,
    refresh,
    $reset
  };
});
