import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { useUserStore } from '../user';
import { useChatStore } from '../chat';
import { useBookmarksStore } from '../bookmarks';
import { basePostAxios } from '@/utils/fetch';
import {
  grantAnalyticsConsent,
  identifyUser,
  resetAnalytics,
  revokeAnalyticsConsent,
  track
} from '@/utils/analytics';
import type { Environment } from '@/types';

vi.mock('@/utils/fetch', () => ({
  basePostAxios: vi.fn()
}));

vi.mock('@/utils/analytics', () => ({
  grantAnalyticsConsent: vi.fn(),
  identifyUser: vi.fn(),
  resetAnalytics: vi.fn(),
  revokeAnalyticsConsent: vi.fn(),
  track: vi.fn()
}));

const env = vi.hoisted(() => ({ name: 'dev' as Environment }));

// the analytics feature flag is on in dev only
vi.mock('@/utils/env', () => ({
  ENVIRONMENTS: ['dev', 'staging', 'test', 'prod'],
  get ENVIRONMENT_NAME() {
    return env.name;
  }
}));

const storedOnboarding = () => JSON.parse(localStorage.getItem('onboardingState') || 'null');

describe('user store', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    env.name = 'dev';
    setActivePinia(createPinia());
  });

  afterEach(() => {
    vi.resetAllMocks();
    vi.restoreAllMocks();
  });

  it('starts with nothing seen', () => {
    expect(useUserStore().onboardingState).toEqual({
      hasSeenWelcome: false,
      hasSeenMetricsData: false
    });
  });

  it('restores the onboarding state from storage', () => {
    localStorage.setItem(
      'onboardingState',
      JSON.stringify({ hasSeenWelcome: true, hasSeenMetricsData: false })
    );

    expect(useUserStore().onboardingState.hasSeenWelcome).toBe(true);
  });

  it('remembers that the welcome was seen', () => {
    const store = useUserStore();

    store.setHasSeenWelcome(true);

    expect(store.onboardingState.hasSeenWelcome).toBe(true);
    expect(storedOnboarding().hasSeenWelcome).toBe(true);
  });

  it('remembers the metrics step without sending anything when there is no data', async () => {
    const store = useUserStore();

    await store.userMetricsDataAction(true);

    expect(store.onboardingState.hasSeenMetricsData).toBe(true);
    expect(storedOnboarding().hasSeenMetricsData).toBe(true);
    expect(basePostAxios).not.toHaveBeenCalled();
  });

  it('sends the user data when consent is given, without keeping it', async () => {
    const userData = { institution: 'LPI', role: 'teacher', consentRefused: false };

    await useUserStore().userMetricsDataAction(true, userData);

    expect(basePostAxios).toHaveBeenCalledWith('/user/institution-data', {
      role: 'teacher',
      institution: 'LPI'
    });
    expect(localStorage.getItem('userMetricsData')).toBeNull();
  });

  it('neither sends nor stores the user data when consent is refused', async () => {
    await useUserStore().userMetricsDataAction(true, {
      institution: 'LPI',
      role: 'teacher',
      consentRefused: true
    });

    expect(basePostAxios).not.toHaveBeenCalled();
    expect(localStorage.getItem('userMetricsData')).toBeNull();
  });

  it('logs a failed request without throwing', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.mocked(basePostAxios).mockRejectedValue(new Error('Network Error'));

    await expect(
      useUserStore().userMetricsDataAction(true, {
        institution: 'LPI',
        role: 'teacher',
        consentRefused: false
      })
    ).resolves.toBeUndefined();
    expect(console.error).toHaveBeenCalled();
  });

  describe('syncUserId', () => {
    const stored = (key: string) => JSON.parse(localStorage.getItem(key) || 'null');
    const USER_DATA_KEYS = [
      'chatThreadId',
      'pendingSyllabus',
      'courseDraft',
      'learnProgress',
      'evalForm:syllabus_v2_pre',
      'evalForm:math_microlearning_post',
      // the self-evaluation keys of older versions
      'history_microlearning_pre'
    ];
    const TAB_KEYS = ['searchInput', 'searchResults'];

    beforeEach(() => {
      USER_DATA_KEYS.forEach((key) => localStorage.setItem(key, JSON.stringify(`old-${key}`)));
      TAB_KEYS.forEach((key) => sessionStorage.setItem(key, JSON.stringify(`old-${key}`)));
      localStorage.setItem('language', 'fr');
      localStorage.setItem('onboardingState', JSON.stringify({ hasSeenWelcome: true }));
      localStorage.setItem('sessionId', JSON.stringify('session-1'));
    });

    it('saves the first user id without clearing anything', () => {
      useUserStore().syncUserId('user-1', 'session-1');

      expect(stored('userId')).toBe('user-1');
      USER_DATA_KEYS.forEach((key) => expect(stored(key)).toBe(`old-${key}`));
    });

    it('keeps the data of the same user and saves a new session', () => {
      localStorage.setItem('userId', JSON.stringify('user-1'));

      useUserStore().syncUserId('user-1', 'session-2');

      expect(stored('sessionId')).toBe('session-2');
      USER_DATA_KEYS.forEach((key) => expect(stored(key)).toBe(`old-${key}`));
    });

    it("clears the previous user's data but keeps the device preferences", () => {
      localStorage.setItem('userId', JSON.stringify('user-1'));

      useUserStore().syncUserId('user-2', 'session-2');

      expect(stored('userId')).toBe('user-2');
      USER_DATA_KEYS.forEach((key) => expect(localStorage.getItem(key)).toBeNull());
      TAB_KEYS.forEach((key) => expect(sessionStorage.getItem(key)).toBeNull());
      expect(localStorage.getItem('language')).toBe('fr');
      expect(stored('onboardingState')).toEqual({ hasSeenWelcome: true });
      expect(resetAnalytics).toHaveBeenCalled();
    });

    it('identifies the user for analytics', () => {
      useUserStore().syncUserId('user-1', 'session-1');

      expect(identifyUser).toHaveBeenCalledWith('user-1');
    });

    it('replaces the session of the previous user', () => {
      localStorage.setItem('userId', JSON.stringify('user-1'));

      useUserStore().syncUserId('user-2', 'session-2');

      expect(stored('sessionId')).toBe('session-2');
    });

    it('drops the session of the previous user when none is given (sign-up)', () => {
      localStorage.setItem('userId', JSON.stringify('user-1'));

      useUserStore().syncUserId('user-2');

      expect(localStorage.getItem('sessionId')).toBeNull();
      expect(stored('userId')).toBe('user-2');
    });

    it('keeps the session when the user did not change and none is given', () => {
      localStorage.setItem('userId', JSON.stringify('user-1'));

      useUserStore().syncUserId('user-1');

      expect(stored('sessionId')).toBe('session-1');
    });
  });

  describe('forgetUser', () => {
    beforeEach(() => {
      localStorage.setItem('userId', JSON.stringify('user-1'));
      localStorage.setItem('sessionId', JSON.stringify('session-1'));
      localStorage.setItem('chatThreadId', 'thread-1');
      localStorage.setItem('language', 'fr');
      localStorage.setItem('onboardingState', JSON.stringify({ hasSeenWelcome: true }));
    });

    it('drops the user and session ids so the next visit starts a new guest', () => {
      useUserStore().forgetUser();

      expect(localStorage.getItem('userId')).toBeNull();
      expect(localStorage.getItem('sessionId')).toBeNull();
    });

    it('empties the chat but keeps the device preferences', () => {
      const chat = useChatStore();
      chat.chatMessagesList = [{ role: 'user', content: 'q' }];

      useUserStore().forgetUser();

      expect(chat.chatMessagesList).toEqual([]);
      expect(localStorage.getItem('chatThreadId')).toBeNull();
      expect(localStorage.getItem('language')).toBe('fr');
      expect(localStorage.getItem('onboardingState')).not.toBeNull();
      expect(resetAnalytics).toHaveBeenCalled();
    });

    it("empties the previous user's bookmarks", () => {
      const reset = vi.spyOn(useBookmarksStore(), '$reset');

      useUserStore().forgetUser();

      expect(reset).toHaveBeenCalledTimes(1);
    });
  });

  describe('analytics consent', () => {
    const storedConsent = () => JSON.parse(localStorage.getItem('analyticsConsent') || 'null');
    const daysAgo = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString();

    it('asks when no choice is stored', () => {
      expect(useUserStore().shouldAskAnalyticsConsent).toBe(true);
    });

    it('never asks when the analytics feature is off', () => {
      env.name = 'test';

      expect(useUserStore().shouldAskAnalyticsConsent).toBe(false);
    });

    it('restores a recent choice', () => {
      localStorage.setItem(
        'analyticsConsent',
        JSON.stringify({ status: 'granted', date: daysAgo(10) })
      );

      expect(useUserStore().shouldAskAnalyticsConsent).toBe(false);
    });

    it('asks again after six months', () => {
      localStorage.setItem(
        'analyticsConsent',
        JSON.stringify({ status: 'granted', date: daysAgo(200) })
      );

      expect(useUserStore().shouldAskAnalyticsConsent).toBe(true);
    });

    it('stores an acceptance, opts in and keeps a proof of it', () => {
      const store = useUserStore();

      store.setAnalyticsConsent(true);

      expect(storedConsent().status).toBe('granted');
      expect(store.shouldAskAnalyticsConsent).toBe(false);
      expect(grantAnalyticsConsent).toHaveBeenCalledWith({ language: 'fr' });
      expect(track).toHaveBeenCalledWith('Analytics Consent', { granted: true });
    });

    it('stores a refusal, opts out and sends nothing', () => {
      const store = useUserStore();

      store.setAnalyticsConsent(false);

      expect(storedConsent().status).toBe('denied');
      expect(revokeAnalyticsConsent).toHaveBeenCalled();
      expect(grantAnalyticsConsent).not.toHaveBeenCalled();
      expect(track).not.toHaveBeenCalled();
    });

    it('opts out on boot when there is no valid choice', () => {
      useUserStore().applyAnalyticsConsent();

      expect(revokeAnalyticsConsent).toHaveBeenCalled();
      expect(grantAnalyticsConsent).not.toHaveBeenCalled();
    });

    it('reopens the banner and keeps the stored choice until a new one is made', () => {
      const store = useUserStore();
      store.setAnalyticsConsent(true);

      store.reviewAnalyticsConsent();

      expect(store.shouldAskAnalyticsConsent).toBe(true);
      expect(storedConsent().status).toBe('granted');
    });
  });
});
