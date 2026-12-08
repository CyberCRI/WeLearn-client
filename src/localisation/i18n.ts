import { createI18n } from 'vue-i18n';
import { messages } from './messages';
import { DEFAULT_LOCALE, getInitialLocale } from './locale';

const i18n = createI18n({
  locale: getInitialLocale(),
  fallbackLocale: DEFAULT_LOCALE,
  messages,
  globalInjection: true,
  legacy: false,
  sync: true,
  missingWarn: false,
  fallbackWarn: false
});

export default i18n;
