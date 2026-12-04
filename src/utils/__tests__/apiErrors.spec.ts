import { describe, expect, it } from 'vitest';
import {
  apiErrorCode,
  apiErrorDetail,
  apiRetryAfter,
  errorMessageKey,
  isAborted,
  isAccountRequired,
  isRateLimited,
  isThreadNotFound,
  isUnreachable
} from '../apiErrors';
import { StreamResponseError } from '../fetch';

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
