import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { useUserStore } from '../user';
import { useBookmarksStore } from '../bookmarks';
import { identifyUser, resetAnalytics } from '@/utils/analytics';

vi.mock('@/utils/analytics', () => ({
  identifyUser: vi.fn(),
  resetAnalytics: vi.fn()
}));

describe('user store', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    setActivePinia(createPinia());
  });

  afterEach(() => {
    vi.resetAllMocks();
    vi.restoreAllMocks();
  });

  describe('syncUserId', () => {
    const stored = (key: string) => JSON.parse(localStorage.getItem(key) || 'null');
    const USER_DATA_KEYS = [
      'evalForm:syllabus_v2_pre',
      'evalForm:math_microlearning_post',
      // the self-evaluation keys of older versions
      'history_microlearning_pre'
    ];

    beforeEach(() => {
      USER_DATA_KEYS.forEach((key) => localStorage.setItem(key, JSON.stringify(`old-${key}`)));
      localStorage.setItem('language', 'fr');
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
      expect(localStorage.getItem('language')).toBe('fr');
      expect(resetAnalytics).toHaveBeenCalled();
    });

    it('runs the resets the features registered when the user changes', () => {
      localStorage.setItem('userId', JSON.stringify('user-1'));
      const reset = vi.fn();
      useUserStore().registerUserDataReset(reset);

      useUserStore().syncUserId('user-2', 'session-2');

      expect(reset).toHaveBeenCalledTimes(1);
    });

    it('does not run the registered resets when the same user comes back', () => {
      localStorage.setItem('userId', JSON.stringify('user-1'));
      const reset = vi.fn();
      useUserStore().registerUserDataReset(reset);

      useUserStore().syncUserId('user-1', 'session-2');

      expect(reset).not.toHaveBeenCalled();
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
      localStorage.setItem('language', 'fr');
    });

    it('drops the user and session ids so the next visit starts a new guest', () => {
      useUserStore().forgetUser();

      expect(localStorage.getItem('userId')).toBeNull();
      expect(localStorage.getItem('sessionId')).toBeNull();
    });

    it('runs the registered resets but keeps the device preferences', () => {
      const reset = vi.fn();
      useUserStore().registerUserDataReset(reset);

      useUserStore().forgetUser();

      expect(reset).toHaveBeenCalledTimes(1);
      expect(localStorage.getItem('language')).toBe('fr');
      expect(resetAnalytics).toHaveBeenCalled();
    });

    it('runs a reset registered twice only once', () => {
      const reset = vi.fn();
      useUserStore().registerUserDataReset(reset);
      useUserStore().registerUserDataReset(reset);

      useUserStore().forgetUser();

      expect(reset).toHaveBeenCalledTimes(1);
    });

    it("empties the previous user's bookmarks", () => {
      const reset = vi.spyOn(useBookmarksStore(), '$reset');

      useUserStore().forgetUser();

      expect(reset).toHaveBeenCalledTimes(1);
    });
  });
});
