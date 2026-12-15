import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import type { Environment } from '@/types';
import { type Feature, environmentsOf, useFeatureFlipStore } from '../featureFlip';
import featureEnvironments from '@/featureEnvironments.json';

const env = vi.hoisted(() => ({ name: 'prod' as Environment }));

vi.mock('@/utils/env', () => ({
  ENVIRONMENTS: ['dev', 'staging', 'test', 'prod'],
  get ENVIRONMENT_NAME() {
    return env.name;
  }
}));

const PAGE_FEATURES = [
  'chat',
  'tutor',
  'search',
  'bookmarks',
  'about',
  'learn',
  'learnDiscipline'
] as const;

describe('featureFlip store', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
  });

  it.each<Environment>(['dev', 'staging', 'test', 'prod'])('enables every page in %s', (name) => {
    env.name = name;
    const store = useFeatureFlipStore();

    PAGE_FEATURES.forEach((feature) => expect(store.isFeatureEnabled(feature)).toBe(true));
  });

  it.each<[Environment, boolean]>([
    ['dev', true],
    ['staging', false],
    ['test', false],
    ['prod', false]
  ])('workshop in %s: %s', (name, expected) => {
    env.name = name;
    const store = useFeatureFlipStore();

    expect(store.isFeatureEnabled('workshop')).toBe(expected);
  });

  it.each<[Environment, boolean]>([
    ['dev', true],
    ['staging', true],
    ['test', true],
    ['prod', true]
  ])('auth in %s: %s', (name, expected) => {
    env.name = name;
    const store = useFeatureFlipStore();

    expect(store.isFeatureEnabled('auth')).toBe(expected);
  });

  it.each<[Environment, boolean]>([
    ['dev', true],
    ['staging', true],
    ['test', true],
    ['prod', true]
  ])('analytics in %s: %s', (name, expected) => {
    env.name = name;
    const store = useFeatureFlipStore();

    expect(store.isFeatureEnabled('analytics')).toBe(expected);
  });

  it.each<[Environment, boolean]>([
    ['dev', true],
    ['staging', true],
    ['test', false],
    ['prod', false]
  ])('learnFoundations and learnFrameworks in %s: %s', (name, expected) => {
    env.name = name;
    const store = useFeatureFlipStore();

    expect(store.isFeatureEnabled('learnFoundations')).toBe(expected);
    expect(store.isFeatureEnabled('learnFrameworks')).toBe(expected);
  });

  it.each<[Environment, boolean]>([
    ['dev', true],
    ['staging', true],
    ['test', false],
    ['prod', false]
  ])('syllabusV2 in %s: %s', (name, expected) => {
    env.name = name;
    const store = useFeatureFlipStore();

    expect(store.isFeatureEnabled('syllabusV2')).toBe(expected);
  });
});

describe('featureFlip preview', () => {
  const openWith = (search: string) => {
    window.history.replaceState({}, '', `/q-and-a${search}`);
    setActivePinia(createPinia());
    return useFeatureFlipStore();
  };

  beforeEach(() => {
    env.name = 'test';
    localStorage.clear();
  });

  it('keeps every feature off-env as is without the param', () => {
    const store = openWith('');

    expect(store.previewFeatures).toEqual([]);
    expect(store.isFeatureEnabled('syllabusV2')).toBe(false);
  });

  it('turns on only the requested features', () => {
    const store = openWith('?preview=syllabusV2');

    expect(store.isFeatureEnabled('syllabusV2')).toBe(true);
    expect(store.isFeatureEnabled('learnFoundations')).toBe(false);
    expect(store.previewFeatures).toEqual(['syllabusV2']);
  });

  it('takes a comma list and ignores unknown names', () => {
    const store = openWith('?preview=syllabusV2,%20learnFoundations,foo,toString');

    expect(store.previewFeatures).toEqual(['syllabusV2', 'learnFoundations']);
  });

  it('never previews the features page, so test and prod never get it', () => {
    const store = openWith('?preview=featuresPage,syllabusV2');

    expect(store.previewFeatures).toEqual(['syllabusV2']);
    expect(store.isFeatureEnabled('featuresPage')).toBe(false);
  });

  it('keeps the previews chosen on the features page for the next load', () => {
    const store = openWith('');
    store.keepPreviewFeatures(['syllabusV2', 'featuresPage', 'syllabusV2']);
    expect(openWith('').previewFeatures).toEqual(['syllabusV2']);

    openWith('').keepPreviewFeatures([]);
    expect(localStorage.getItem('featurePreview')).toBeNull();
  });

  it('tells a feature its environment turns on from a previewed one', () => {
    const store = openWith('?preview=syllabusV2');

    expect(store.isOnInEnvironment('chat')).toBe(true);
    expect(store.isOnInEnvironment('syllabusV2')).toBe(false);
  });

  it('survives a reload without the param', () => {
    openWith('?preview=syllabusV2');
    const store = openWith('');

    expect(store.isFeatureEnabled('syllabusV2')).toBe(true);
  });

  it('adds to the features already saved', () => {
    openWith('?preview=syllabusV2');
    const store = openWith('?preview=learnFoundations');

    expect(store.previewFeatures).toEqual(['syllabusV2', 'learnFoundations']);
  });

  it('is cleared by preview=off', () => {
    openWith('?preview=syllabusV2');
    openWith('?preview=off');
    const store = openWith('');

    expect(store.isFeatureEnabled('syllabusV2')).toBe(false);
    expect(localStorage.getItem('featurePreview')).toBeNull();
  });

  it('drops unknown names from a tampered storage value', () => {
    localStorage.setItem('featurePreview', JSON.stringify(['foo', 'syllabusV2']));
    const store = openWith('');

    expect(store.previewFeatures).toEqual(['syllabusV2']);
  });

  it('ignores a storage value that is not a list', () => {
    localStorage.setItem('featurePreview', JSON.stringify('syllabusV2'));
    const store = openWith('');

    expect(store.previewFeatures).toEqual([]);
  });
});

describe('featureEnvironments.json', () => {
  // the e2e specs run against the test build: what prod has must be there to be tested
  it.each(
    Object.entries(featureEnvironments).filter(([, entry]) =>
      (entry.environments as readonly string[]).includes('prod')
    )
  )('%s, on in prod, is on in the test build too', (_, entry) => {
    expect(entry.environments).toContain('test');
  });

  // a typo would silently turn a feature off there: the docs script refuses it too
  it.each(Object.entries(featureEnvironments))(
    '%s lists known environments only',
    (name, entry) => {
      expect(environmentsOf(name as Feature)).toEqual(entry.environments);
      expect(entry.description.trim()).not.toBe('');
    }
  );
});
