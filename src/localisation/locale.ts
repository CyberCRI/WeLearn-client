import { getQueryParamValue } from '@/utils/urlsUtils';

const SUPPORTED_LOCALES = ['fr', 'en'] as const;
export const DEFAULT_LOCALE: Locale = 'fr';
export type Locale = (typeof SUPPORTED_LOCALES)[number];
export const isSupportedLocale = (value: string): value is Locale =>
  (SUPPORTED_LOCALES as readonly string[]).includes(value);

export const resolveLocale = (locale: string | null): Locale | undefined => {
  if (!locale) return undefined;
  const lowercaseLocale = locale.toLowerCase();
  return isSupportedLocale(lowercaseLocale) ? lowercaseLocale : undefined;
};

export const getInitialLocale = () => {
  return (
    resolveLocale(getQueryParamValue('lang')) ??
    resolveLocale(localStorage.getItem('language')) ??
    DEFAULT_LOCALE
  );
};
