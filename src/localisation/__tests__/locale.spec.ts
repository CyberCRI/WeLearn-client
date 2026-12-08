import { afterEach, describe, expect, it } from 'vitest';
import { resolveLocale, getInitialLocale } from '../locale';

describe('resolveLocale', () => {
  it('keeps a supported locale', () => {
    expect(resolveLocale('en')).toBe('en');
  });

  it('returns undefined when locale is not supported', () => {
    expect(resolveLocale('de')).toBeUndefined();
  });

  it('lowercases a supported locale', () => {
    expect(resolveLocale('EN')).toBe('en');
  });

  it('returns undefined when locale is null', () => {
    expect(resolveLocale(null)).toBeUndefined();
  });
});

describe('getInitialLocale', () => {
  const setUrl = (search: string) => window.history.replaceState({}, '', `/${search}`);

  afterEach(() => {
    setUrl('');
    localStorage.removeItem('language');
  });

  it('returns the first valid locale', () => {
    setUrl('?lang=de');
    localStorage.setItem('language', 'en');
    expect(getInitialLocale()).toBe('en');
  });

  it('returns lowercase valid locale', () => {
    setUrl('?lang=EN');
    localStorage.setItem('language', '');
    expect(getInitialLocale()).toBe('en');
  });

  it('fallsback to fr', () => {
    setUrl('?lang=');
    localStorage.setItem('language', '');
    expect(getInitialLocale()).toBe('fr');
  });
});
