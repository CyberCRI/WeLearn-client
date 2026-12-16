import { defineStore } from 'pinia';
import { computed, ref } from 'vue';
import i18n from '@/localisation/i18n';
import { useFeatureFlipStore } from '@/stores/featureFlip';
import { grantAnalyticsConsent, revokeAnalyticsConsent } from '@/utils/analytics';
import { retryOnceIfRateLimited } from '@/utils/apiErrors';
import { getConsents, postConsents } from '@/api/user';
import { PRIVACY_POLICY_VERSION } from '@/features/user/utils/privacyPolicy';
import { getFromStorage, isOlderThan, saveToStorage } from '@/utils/storage';
import { parseApiDate } from '@/utils/time';
import type { ApiResponse } from '@/types/api';
import type {
  ConsentSource,
  DeviceConsentPurpose,
  DeviceConsents,
  RecordedConsentPurpose
} from '@/types';

const STORAGE_KEY = 'consents';
const DEVICE_PURPOSES: DeviceConsentPurpose[] = ['audience', 'replay'];
// CNIL recommends asking again after about 6 months
const CONSENT_MAX_AGE_MS = 182 * 24 * 60 * 60 * 1000;

// a choice given against another policy, or too long ago, is asked again
const isCurrent = (consents: DeviceConsents | null): consents is DeviceConsents =>
  !!consents &&
  consents.policyVersion === PRIVACY_POLICY_VERSION &&
  !isOlderThan(consents.date, CONSENT_MAX_AGE_MS);

const hasSamePurposes = (a: DeviceConsents, b: DeviceConsents) =>
  DEVICE_PURPOSES.every((purpose) => a.purposes[purpose] === b.purposes[purpose]);

// the purposes of the consent banner, kept on the device and recorded by the API
export const useConsentStore = defineStore('consent', () => {
  const stored: DeviceConsents | null = getFromStorage(STORAGE_KEY);
  const consents = ref<DeviceConsents | null>(isCurrent(stored) ? stored : null);
  const isAnalyticsEnabled = useFeatureFlipStore().isFeatureEnabled('analytics');
  const shouldAsk = computed(() => isAnalyticsEnabled && consents.value === null);
  // every purpose as the API last recorded it for this user, once read
  const recorded = ref<ApiResponse<'/user/consents'> | null>(null);

  // mixpanel keeps its own opt-in: a missing or outdated choice must switch it off too
  const apply = () => {
    const purposes = consents.value?.purposes;
    if (purposes?.audience) {
      grantAnalyticsConsent({ language: i18n.global.locale.value }, { replay: purposes.replay });
      return;
    }

    revokeAnalyticsConsent();
  };

  const keep = (next: DeviceConsents) => {
    consents.value = next;
    saveToStorage(STORAGE_KEY, next);
  };

  // proof of the choice, a refusal too; it stays pending when the API can't be reached, and
  // before the session exists
  const sendPending = async () => {
    const sent = consents.value;
    if (!sent?.isPending || !getFromStorage('sessionId')) return;

    try {
      const response = await postConsents({
        choices: DEVICE_PURPOSES.map((purpose) => ({ purpose, granted: sent.purposes[purpose] })),
        policy_version: sent.policyVersion,
        source: sent.source
      });
      recorded.value = response.data;
      // a new choice made meanwhile is still to send
      if (consents.value === sent) keep({ ...sent, isPending: false });
    } catch (error) {
      console.error('Failed to record the consent choices:', error);
    }
  };

  // replay records the screen for mixpanel: it makes no sense without audience
  const choose = (purposes: Record<DeviceConsentPurpose, boolean>, source: ConsentSource) => {
    keep({
      purposes: { audience: purposes.audience, replay: purposes.audience && purposes.replay },
      policyVersion: PRIVACY_POLICY_VERSION,
      date: new Date().toISOString(),
      source,
      isPending: true
    });
    apply();
    void sendPending();
  };

  // once the session exists: what this device has not sent goes first, otherwise the API's
  // newer choice (another device) replaces the one here, and a choice the API does not know
  // for this user (a guest who logged in) is sent for them
  const syncWithApi = async () => {
    if (!isAnalyticsEnabled) return;
    if (consents.value?.isPending) return sendPending();
    try {
      recorded.value = await retryOnceIfRateLimited(getConsents);
      const { audience, replay } = recorded.value.purposes;
      const local = consents.value;
      if (audience) {
        const fromApi: DeviceConsents = {
          purposes: { audience: audience.granted, replay: !!replay?.granted },
          policyVersion: audience.policy_version,
          date: parseApiDate(audience.created_at).toISOString(),
          source: audience.source,
          isPending: false
        };
        if (local && hasSamePurposes(local, fromApi)) return;
        if (!local || fromApi.date > local.date) {
          if (isCurrent(fromApi)) {
            keep(fromApi);
            apply();
          }
          return;
        }
      }
      if (local) {
        keep({ ...local, isPending: true });
        await sendPending();
      }
    } catch (error) {
      console.error('Failed to read the consent choices:', error);
    }
  };

  // for the choices page; false when the API can't be read
  const loadRecorded = async () => {
    try {
      recorded.value = await retryOnceIfRateLimited(getConsents);
      return true;
    } catch (error) {
      console.error('Failed to read the consent choices:', error);
      return false;
    }
  };

  // a purpose kept by the API only, changed from the choices page; false when it was not recorded
  const record = async (purpose: RecordedConsentPurpose, granted: boolean) => {
    try {
      const response = await postConsents({
        choices: [{ purpose, granted }],
        policy_version: PRIVACY_POLICY_VERSION,
        source: 'preferences'
      });
      recorded.value = response.data;
      return true;
    } catch (error) {
      console.error('Failed to record the consent choice:', error);
      return false;
    }
  };

  return {
    consents,
    recorded,
    shouldAsk,
    apply,
    choose,
    syncWithApi,
    loadRecorded,
    record
  };
});
