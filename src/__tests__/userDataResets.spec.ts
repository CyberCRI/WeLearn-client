import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { registerUserDataResets } from '@/userDataResets';
import { useUserStore } from '@/features/user/stores/user';
import { useChatStore } from '@/features/chat/stores/chat';
import { useChatHistoryStore } from '@/features/chat/stores/chatHistory';
import { useSearchStore } from '@/features/search/stores/search';

vi.mock('@/utils/analytics', () => ({
  identifyUser: vi.fn(),
  resetAnalytics: vi.fn()
}));

const stored = (key: string) => localStorage.getItem(key);

describe('registerUserDataResets', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    setActivePinia(createPinia());
    registerUserDataResets();
    localStorage.setItem('userId', JSON.stringify('user-1'));
    localStorage.setItem('language', 'fr');
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("empties the previous user's chat and chat list", () => {
    localStorage.setItem('chatThreadId', JSON.stringify('thread-1'));
    const chat = useChatStore();
    chat.chatMessagesList = [{ role: 'user', content: 'q' }];
    const resetHistory = vi.spyOn(useChatHistoryStore(), '$reset');

    useUserStore().forgetUser();

    expect(chat.chatMessagesList).toEqual([]);
    expect(stored('chatThreadId')).toBeNull();
    expect(resetHistory).toHaveBeenCalledTimes(1);
  });

  it("empties the previous user's search", () => {
    sessionStorage.setItem('searchInput', JSON.stringify('climate'));
    sessionStorage.setItem('searchResults', JSON.stringify([]));
    const resetSearch = vi.spyOn(useSearchStore(), '$reset');

    useUserStore().syncUserId('user-2', 'session-2');

    expect(resetSearch).toHaveBeenCalledTimes(1);
    expect(sessionStorage.getItem('searchInput')).toBeNull();
    expect(sessionStorage.getItem('searchResults')).toBeNull();
  });

  it("drops the previous user's syllabus draft and pending download, never loaded in this tab", () => {
    localStorage.setItem('courseDraft', JSON.stringify({ title: 'draft' }));
    localStorage.setItem('pendingSyllabus', JSON.stringify({ title: 'pending' }));

    useUserStore().forgetUser();

    expect(stored('courseDraft')).toBeNull();
    expect(stored('pendingSyllabus')).toBeNull();
  });

  it("drops the previous user's learn progress", () => {
    localStorage.setItem('learnProgress', JSON.stringify({ math: { done: true } }));

    useUserStore().syncUserId('user-2', 'session-2');

    expect(stored('learnProgress')).toBeNull();
  });

  it('keeps the device preferences', () => {
    useUserStore().forgetUser();

    expect(stored('language')).toBe('fr');
  });
});
