import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, shallowMount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import App from '@/App.vue';
import ErrorComponent from '@/components/ErrorComponent.vue';
import { getUserAndSession } from '@/features/user/utils/auth';
import { useAuthStore } from '@/features/user/stores/auth';
import { useSourcesStore } from '@/features/search/stores/sources';
import { useBookmarksStore } from '@/features/user/stores/bookmarks';
import { useChatStore } from '@/features/chat/stores/chat';
import { useGuestQuotaStore } from '@/features/user/stores/guestQuota';
import { useAccountAccessStore } from '@/features/user/stores/accountAccess';
import { useConsentStore } from '@/features/user/stores/consent';
import { useResearchInviteStore } from '@/features/user/stores/researchInvite';

vi.mock('@/features/user/utils/auth', () => ({ getUserAndSession: vi.fn() }));
vi.mock('@/features/syllabus/utils/syllabusDownload', () => ({
  dropExpiredPendingSyllabus: vi.fn()
}));

const deferred = () => {
  let resolve!: (value: string) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<string>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
};

// every boot call but the session
const spyBootCalls = () => ({
  getInfoPerCorpus: vi.spyOn(useSourcesStore(), 'getInfoPerCorpus').mockResolvedValue(undefined),
  getSourcesList: vi.spyOn(useSourcesStore(), 'getSourcesList').mockResolvedValue(undefined),
  getBookmarks: vi.spyOn(useBookmarksStore(), 'getBookmarks').mockResolvedValue(undefined),
  accessRefresh: vi.spyOn(useAccountAccessStore(), 'refresh').mockResolvedValue(undefined),
  restoreLatestThread: vi.spyOn(useChatStore(), 'restoreLatestThread').mockResolvedValue(),
  quotaRefresh: vi.spyOn(useGuestQuotaStore(), 'refresh').mockResolvedValue(undefined),
  syncWithApi: vi.spyOn(useConsentStore(), 'syncWithApi').mockResolvedValue(undefined),
  researchCheck: vi.spyOn(useResearchInviteStore(), 'check').mockResolvedValue()
});

const mountApp = () => shallowMount(App, { global: { mocks: { $route: { meta: {} } } } });

const apiError = (status: number, code?: string) =>
  Object.assign(new Error('api'), {
    response: { status, data: { detail: code ? { code } : 'error' } }
  });

describe('App boot', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.mocked(getUserAndSession).mockReset();
    vi.restoreAllMocks();
  });

  it('asks for the session before any other call, so every call carries it', async () => {
    useAuthStore().isAuthenticated = true;
    const calls = spyBootCalls();
    const session = deferred();
    vi.mocked(getUserAndSession).mockReturnValue(session.promise);

    mountApp();
    await flushPromises();
    for (const call of Object.values(calls)) expect(call).not.toHaveBeenCalled();

    session.resolve('ok');
    await flushPromises();
    for (const call of Object.values(calls)) expect(call).toHaveBeenCalledOnce();
  });

  it('loads no bookmarks and no access for a guest', async () => {
    const calls = spyBootCalls();
    vi.mocked(getUserAndSession).mockResolvedValue('ok');

    mountApp();
    await flushPromises();

    expect(calls.getBookmarks).not.toHaveBeenCalled();
    expect(calls.accessRefresh).not.toHaveBeenCalled();
    expect(calls.getSourcesList).toHaveBeenCalledOnce();
    expect(calls.quotaRefresh).toHaveBeenCalledOnce();
  });

  it.each([
    ['the API cannot be reached', new Error('Network Error')],
    ['the API fails', apiError(500)]
  ])('shows the error modal when %s at boot', async (_, error) => {
    const calls = spyBootCalls();
    vi.mocked(getUserAndSession).mockRejectedValue(error);

    const wrapper = mountApp();
    await flushPromises();

    expect(wrapper.findComponent(ErrorComponent).exists()).toBe(true);
    // the calls made for the session's user are skipped, the sources still load
    expect(calls.restoreLatestThread).not.toHaveBeenCalled();
    expect(calls.syncWithApi).not.toHaveBeenCalled();
    expect(calls.researchCheck).not.toHaveBeenCalled();
    expect(calls.getSourcesList).toHaveBeenCalledOnce();
  });

  // each already says what happened: the sign-up prompt, the end of the session or of the access
  it.each([
    ['a rate-limited guest', apiError(429, 'RATE_LIMITED')],
    ['an expired login', apiError(401)],
    ['an ended access', apiError(403, 'ACCESS_EXPIRED')]
  ])('shows no error modal for %s', async (_, error) => {
    spyBootCalls();
    vi.mocked(getUserAndSession).mockRejectedValue(error);

    const wrapper = mountApp();
    await flushPromises();

    expect(wrapper.findComponent(ErrorComponent).exists()).toBe(false);
  });

  it('shows no error modal when the session is made', async () => {
    spyBootCalls();
    vi.mocked(getUserAndSession).mockResolvedValue('ok');

    const wrapper = mountApp();
    await flushPromises();

    expect(wrapper.findComponent(ErrorComponent).exists()).toBe(false);
  });
});
