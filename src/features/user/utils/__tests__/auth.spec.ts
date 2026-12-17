import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { getUserAndSession } from '../auth';
import { basePostAxios } from '@/api/requests';

vi.mock('@/api/requests', () => ({
  basePostAxios: vi.fn()
}));

const auth = vi.hoisted(() => ({ isGuest: true, askToSignUp: vi.fn() }));
vi.mock('@/features/user/stores/auth', () => ({ useAuthStore: () => auth }));

const tooManyGuests = {
  response: {
    status: 429,
    data: { detail: { code: 'RATE_LIMITED', message: 'Too many new sessions' } }
  }
};

type PostResponse = Awaited<ReturnType<typeof basePostAxios>>;

describe('getUserAndSession', () => {
  beforeEach(() => {
    auth.isGuest = true;
    localStorage.clear();
    setActivePinia(createPinia());
    vi.spyOn(console, 'warn').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.mocked(basePostAxios).mockReset();
    auth.askToSignUp.mockReset();
    vi.restoreAllMocks();
  });

  it('stores the session and user ids and returns the message', async () => {
    vi.mocked(basePostAxios).mockResolvedValue({
      data: { session_id: 'session-1', user_id: 'user-1', message: 'user and session created' }
    } as PostResponse);

    const message = await getUserAndSession();

    expect(basePostAxios).toHaveBeenCalledWith('/user/user_and_session');
    expect(message).toBe('user and session created');
    expect(localStorage.getItem('sessionId')).toBe('"session-1"');
    expect(localStorage.getItem('userId')).toBe('"user-1"');
  });

  it("clears the previous user's data when the user changed", async () => {
    localStorage.setItem('userId', JSON.stringify('user-1'));
    localStorage.setItem('sessionId', JSON.stringify('session-1'));
    localStorage.setItem('evalForm:syllabus_v2_pre', JSON.stringify({ answered: true }));
    vi.mocked(basePostAxios).mockResolvedValue({
      data: { session_id: 'session-2', user_id: 'user-2', message: 'ok' }
    } as PostResponse);

    await getUserAndSession();

    expect(localStorage.getItem('evalForm:syllabus_v2_pre')).toBeNull();
    expect(localStorage.getItem('sessionId')).toBe('"session-2"');
    expect(localStorage.getItem('userId')).toBe('"user-2"');
  });

  it('sends the encoded referer', async () => {
    vi.mocked(basePostAxios).mockResolvedValue({
      data: { session_id: 'session-1', user_id: 'user-1', message: 'ok' }
    } as PostResponse);

    await getUserAndSession('https://example.org/?a=1&b=2');

    expect(basePostAxios).toHaveBeenCalledWith(
      '/user/user_and_session?referer=https%3A%2F%2Fexample.org%2F%3Fa%3D1%26b%3D2'
    );
  });

  it('rejects an empty response without touching the session', async () => {
    vi.mocked(basePostAxios).mockResolvedValue({} as PostResponse);

    await expect(getUserAndSession()).rejects.toThrow('Invalid response from server');
    expect(localStorage.getItem('sessionId')).toBeNull();
  });

  it('rethrows a request error', async () => {
    vi.mocked(basePostAxios).mockRejectedValue(new Error('Network Error'));

    await expect(getUserAndSession()).rejects.toThrow('Network Error');
    expect(console.warn).toHaveBeenCalled();
    expect(auth.askToSignUp).not.toHaveBeenCalled();
  });

  it('asks a guest refused as one too many new guests to sign up', async () => {
    vi.mocked(basePostAxios).mockRejectedValue(tooManyGuests);

    await expect(getUserAndSession()).rejects.toBe(tooManyGuests);
    expect(auth.askToSignUp).toHaveBeenCalledWith('tooManyGuests');
    expect(localStorage.getItem('sessionId')).toBeNull();
  });

  it('does not ask to sign up where there is no guest access', async () => {
    auth.isGuest = false;
    vi.mocked(basePostAxios).mockRejectedValue(tooManyGuests);

    await expect(getUserAndSession()).rejects.toBe(tooManyGuests);
    expect(auth.askToSignUp).not.toHaveBeenCalled();
  });
});

describe('whenSessionReady', () => {
  // a fresh module each time: the promise is made once, when the module loads
  const loadAuth = async () => {
    vi.resetModules();
    return import('../auth');
  };

  const isSettled = async (promise: Promise<unknown>) => {
    let settled = false;
    promise.then(() => (settled = true));
    await new Promise((resolve) => setTimeout(resolve, 0));
    return settled;
  };

  beforeEach(() => {
    localStorage.clear();
    setActivePinia(createPinia());
    vi.spyOn(console, 'warn').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.mocked(basePostAxios).mockReset();
    vi.restoreAllMocks();
  });

  it('waits while user_and_session has not been asked', async () => {
    const { whenSessionReady } = await loadAuth();

    expect(await isSettled(whenSessionReady())).toBe(false);
  });

  it('waits while user_and_session has not answered', async () => {
    vi.mocked(basePostAxios).mockReturnValue(new Promise(() => {}));
    const { getUserAndSession, whenSessionReady } = await loadAuth();

    getUserAndSession();

    expect(await isSettled(whenSessionReady())).toBe(false);
  });

  it('is ready once user_and_session answered', async () => {
    vi.mocked(basePostAxios).mockResolvedValue({
      data: { session_id: 'session-1', user_id: 'user-1', message: 'ok' }
    } as PostResponse);
    const { getUserAndSession, whenSessionReady } = await loadAuth();

    await getUserAndSession();

    expect(await isSettled(whenSessionReady())).toBe(true);
  });

  // a failed session must not keep what waits for it loading forever
  it('is ready when user_and_session failed too', async () => {
    vi.mocked(basePostAxios).mockRejectedValue(tooManyGuests);
    const { getUserAndSession, whenSessionReady } = await loadAuth();

    await expect(getUserAndSession()).rejects.toBe(tooManyGuests);

    expect(await isSettled(whenSessionReady())).toBe(true);
  });
});
