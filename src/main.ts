import 'bulma/css/bulma.min.css';
import './assets/base.css';

import { createApp } from 'vue';
import { createPinia } from 'pinia';

import App from './App.vue';
import router from './router';
import i18n from './localisation/i18n';
import { useAuthStore } from './features/user/stores/auth';
import { useFeatureFlipStore } from './stores/featureFlip';
import { useConsentStore } from './features/user/stores/consent';
import { allowReplayStart, initAnalytics, track } from './utils/analytics';
import { clearLegacyKeys } from './utils/storage';
import { registerUserDataResets } from './userDataResets';

// what older versions kept in this browser and this one no longer does
clearLegacyKeys();

const pinia = createPinia();
const app = createApp(App);

app.use(pinia).use(router).use(i18n);

registerUserDataResets();

// mixpanel only starts once the user accepts in the consent banner; left off, every call no-ops
if (useFeatureFlipStore().isFeatureEnabled('analytics')) initAnalytics();

// a missing or outdated choice switches off what an earlier one left on
useConsentStore().apply();
// route name only: the full path can carry query params
router.afterEach((to) => track('Page Viewed', { routeName: String(to.name ?? 'unknown') }));

const authStore = useAuthStore();

authStore.init().then(() => {
  // keycloak has taken its login callback out of the url, which the replay sends
  allowReplayStart();
  app.mount('#app');
});
