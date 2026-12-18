import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  apiErrorCode,
  apiErrorDetail,
  apiRetryAfter,
  errorMessageKey,
  isAborted,
  isAccountRequired,
  isRateLimited,
  retryOnceIfRateLimited,
  isThreadNotFound,
  isUnreachable
} from '../apiErrors';
import { StreamResponseError } from '@/api/requests';

const axiosError = (detail: unknown) => ({ response: { status: 401, data: { detail } } });

describe('apiErrors', () => {
  it('reads the detail of a domain error', () => {
    const detail = { code: 'GUEST_QUOTA_EXCEEDED', feature: 'chat' };

    expect(apiErrorDetail(axiosError(detail))).toEqual(detail);
    expect(apiErrorCode(axiosError(detail))).toBe('GUEST_QUOTA_EXCEEDED');
  });

  it('reads the error of a refused stream like an axios one', () => {
    const error = new StreamResponseError(401, { detail: { code: 'ACCOUNT_REQUIRED' } });

    expect(isAccountRequired(error)).toBe(true);
  });

  it.each([
    ['a string detail', axiosError('Invalid or expired token')],
    ['a validation error', axiosError([{ loc: ['body'], msg: 'missing' }])],
    ['a plain text body', { response: { data: 'Bad gateway' } }],
    ['a network error', new Error('offline')],
    ['nothing', undefined]
  ])('finds no code in %s', (_, error) => {
    expect(apiErrorCode(error)).toBeUndefined();
    expect(isAccountRequired(error)).toBe(false);
  });

  it('reads the seconds a 429 asks to wait, from the body first, then the header', () => {
    const tooMany = (detail: unknown, headers: Record<string, string> = {}) => ({
      response: { status: 429, headers, data: { detail } }
    });
    expect(apiRetryAfter(tooMany({ code: 'RATE_LIMITED', retry_after: 42 }))).toBe(42);
    expect(apiRetryAfter(tooMany({ code: 'RATE_LIMITED' }, { 'retry-after': '7' }))).toBe(7);
    expect(apiRetryAfter(tooMany('m', { 'retry-after': '2.2' }))).toBe(3);
    expect(apiRetryAfter(tooMany({ code: 'RATE_LIMITED' }))).toBeNull();
    expect(
      apiRetryAfter(tooMany('m', { 'retry-after': 'Wed, 21 Oct 2026 07:28:00 GMT' }))
    ).toBeNull();
    expect(apiRetryAfter(new Error('network'))).toBeNull();
  });

  it('tells an API out of reach or busy from an answer it could not give', () => {
    expect(isUnreachable(new Error('Network Error'))).toBe(true);
    expect(isUnreachable({ response: { status: 503 } })).toBe(true);
    expect(isUnreachable({ response: { status: 429 } })).toBe(true);
    expect(isUnreachable({ response: { status: 500 } })).toBe(false);
  });

  it('knows a request dropped on purpose', () => {
    const controller = new AbortController();
    expect(isAborted(new Error('x'), controller.signal)).toBe(false);
    controller.abort();
    expect(isAborted(new Error('x'), controller.signal)).toBe(true);
  });
});

describe('isRateLimited', () => {
  it('is a 429, or no response at all (a 429 without cors header)', () => {
    expect(isRateLimited({ response: { status: 429 } })).toBe(true);
    expect(isRateLimited(new Error('Network Error'))).toBe(true);
    expect(isRateLimited({ response: { status: 500 } })).toBe(false);
    expect(isRateLimited({ response: { status: 401 } })).toBe(false);
  });
});

describe('retryOnceIfRateLimited', () => {
  // what axios throws for the api ingress's 429, which has no cors header: no response
  const rateLimited = () => new Error('Network Error');

  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('answers at once when the request goes through', async () => {
    const request = vi.fn().mockResolvedValue('ok');

    expect(await retryOnceIfRateLimited(request)).toBe('ok');
    expect(request).toHaveBeenCalledOnce();
  });

  it('tries once more a second after a rate limited request', async () => {
    vi.spyOn(Math, 'random').mockReturnValue(0);
    const request = vi.fn().mockRejectedValueOnce(rateLimited()).mockResolvedValue('ok');

    const answer = retryOnceIfRateLimited(request);
    await vi.advanceTimersByTimeAsync(999);
    expect(request).toHaveBeenCalledOnce();
    await vi.advanceTimersByTimeAsync(1);

    expect(await answer).toBe('ok');
    expect(request).toHaveBeenCalledTimes(2);
  });

  // the requests of one burst, retried at the same time, would go over the limit again
  it('spreads the retries of a burst over two more seconds', async () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.5);
    const request = vi.fn().mockRejectedValueOnce(rateLimited()).mockResolvedValue('ok');

    const answer = retryOnceIfRateLimited(request);
    await vi.advanceTimersByTimeAsync(1999);
    expect(request).toHaveBeenCalledOnce();
    await vi.advanceTimersByTimeAsync(1);

    expect(await answer).toBe('ok');
  });

  it('waits what the api asks, five seconds at most', async () => {
    const tooMany = (seconds: number) => ({
      response: { status: 429, data: { detail: { retry_after: seconds } } }
    });
    const request = vi.fn().mockRejectedValueOnce(tooMany(30)).mockResolvedValue('ok');

    const answer = retryOnceIfRateLimited(request);
    await vi.advanceTimersByTimeAsync(4999);
    expect(request).toHaveBeenCalledOnce();
    await vi.advanceTimersByTimeAsync(1);

    expect(await answer).toBe('ok');
  });

  it('throws the second refusal', async () => {
    const second = rateLimited();
    const request = vi.fn().mockRejectedValueOnce(rateLimited()).mockRejectedValueOnce(second);

    const answer = retryOnceIfRateLimited(request);
    const failed = expect(answer).rejects.toBe(second);
    await vi.runAllTimersAsync();

    await failed;
    expect(request).toHaveBeenCalledTimes(2);
  });

  it('throws any other error without trying again', async () => {
    const serverError = { response: { status: 500 } };
    const request = vi.fn().mockRejectedValue(serverError);

    await expect(retryOnceIfRateLimited(request)).rejects.toBe(serverError);
    expect(request).toHaveBeenCalledOnce();
  });

  it('stops waiting when aborted, without trying again', async () => {
    const controller = new AbortController();
    const request = vi.fn().mockRejectedValueOnce(rateLimited()).mockResolvedValue('ok');

    const answer = retryOnceIfRateLimited(request, controller.signal);
    const failed = expect(answer).rejects.toThrow('aborted');
    await vi.advanceTimersByTimeAsync(0);
    controller.abort(new Error('aborted'));

    await failed;
    await vi.runAllTimersAsync();
    expect(request).toHaveBeenCalledOnce();
  });

  it('does not wait when already aborted', async () => {
    const controller = new AbortController();
    controller.abort();
    const request = vi.fn().mockRejectedValue(rateLimited());

    await expect(retryOnceIfRateLimited(request, controller.signal)).rejects.toBe(
      controller.signal.reason
    );
    expect(request).toHaveBeenCalledOnce();
  });
});

describe('isThreadNotFound', () => {
  const error = (status: number, code: string) => ({
    response: { status, data: { detail: { message: 'nope', code } } }
  });

  it('is a 404 THREAD_NOT_FOUND only', () => {
    expect(isThreadNotFound(error(404, 'THREAD_NOT_FOUND'))).toBe(true);
    expect(isThreadNotFound(error(404, 'OTHER'))).toBe(false);
    expect(isThreadNotFound(error(500, 'THREAD_NOT_FOUND'))).toBe(false);
    expect(isThreadNotFound(new Error('network'))).toBe(false);
  });
});

describe('errorMessageKey', () => {
  it('returns the message key of a known error code', () => {
    expect(errorMessageKey('COLL_NOT_FOUND')).toBe('error.COLL_NOT_FOUND');
  });

  it('falls back to the unknown error for a code with no message', () => {
    expect(errorMessageKey('NOT_A_REAL_CODE')).toBe('error.UNKNOWN_ERROR');
  });

  it('falls back to the unknown error for an empty code', () => {
    expect(errorMessageKey('')).toBe('error.UNKNOWN_ERROR');
  });

  it('falls back to the unknown error when there is no code', () => {
    expect(errorMessageKey(undefined)).toBe('error.UNKNOWN_ERROR');
  });
});
