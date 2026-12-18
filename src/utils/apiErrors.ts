import axios from 'axios';
import i18n from '@/localisation/i18n';

const UNKNOWN_ERROR_KEY = 'error.UNKNOWN_ERROR';

export const errorMessageKey = (errorCode: string | undefined) => {
  if (!errorCode) return UNKNOWN_ERROR_KEY;
  const errorKey = `error.${errorCode}`;

  return i18n.global.te(`${errorKey}.title`) ? errorKey : UNKNOWN_ERROR_KEY;
};

// the `detail` of an API error. Axios errors and fetchStream's StreamResponseError share
// `error.response.data`; domain errors answer { detail: { message, code, ... } }
export const apiErrorDetail = (error: unknown): Record<string, unknown> | undefined => {
  const detail = (error as { response?: { data?: { detail?: unknown } } })?.response?.data?.detail;
  return detail && typeof detail === 'object' && !Array.isArray(detail)
    ? (detail as Record<string, unknown>)
    : undefined;
};

// statuses that mean the API was not reached or is busy, rather than an answer it could not use
// (an unusable answer is a 502 too, told apart by its code)
const UNREACHABLE_STATUSES = [404, 429, 502, 503, 504];
export const isUnreachable = (error: unknown): boolean => {
  const response = (error as { response?: { status?: number } })?.response;
  return !response || UNREACHABLE_STATUSES.includes(response.status ?? 0);
};

// a request dropped on purpose (a newer one, a reset): nothing to tell the teacher
export const isAborted = (error: unknown, signal: AbortSignal): boolean =>
  axios.isCancel(error) || signal.aborted;

// 403 for an account whose time-limited access (Google or email login) has ended
export const ACCESS_EXPIRED_CODE = 'ACCESS_EXPIRED';

export const apiErrorCode = (error: unknown): string | undefined => {
  const code = apiErrorDetail(error)?.code;
  return typeof code === 'string' ? code : undefined;
};

// the seconds a 429 asks to wait: from the body, since a browser on another origin cannot read
// the Retry-After header, else from that header
export const apiRetryAfter = (error: unknown): number | null => {
  const fromBody = apiErrorDetail(error)?.retry_after;
  const fromHeader = (error as { response?: { headers?: Record<string, unknown> } })?.response
    ?.headers?.['retry-after'];
  const seconds = Number(typeof fromBody === 'number' ? fromBody : fromHeader);
  return Number.isFinite(seconds) && seconds > 0 ? Math.ceil(seconds) : null;
};

// 401 for a guest calling an account-only route (bookmarks, bibliography export, download)
export const isAccountRequired = (error: unknown): boolean =>
  apiErrorCode(error) === 'ACCOUNT_REQUIRED';

// the api ingress refuses a burst of requests (a page load right after a login) with a 429 that has
// no cors header: the browser then reports a network error, with no response to read
export const isRateLimited = (error: unknown): boolean => {
  const response = (error as { response?: { status?: number } })?.response;
  return !response || response.status === 429;
};

// a rate limited request waits this long before its one retry, unless the api says how long
const RATE_LIMIT_WAIT_S = 1;
const RATE_LIMIT_MAX_WAIT_S = 5;
// plus up to this, at random: the requests of one burst retrying together would go over again
const RATE_LIMIT_SPREAD_S = 2;

const waitBeforeRetry = (seconds: number, signal?: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    if (signal?.aborted) return reject(signal.reason);
    const timer = setTimeout(resolve, seconds * 1000);
    signal?.addEventListener(
      'abort',
      () => {
        clearTimeout(timer);
        reject(signal.reason);
      },
      { once: true }
    );
  });

// the boot sends a burst of requests, and right after a login it goes over the api's rate limit:
// a request is refused for about a second, so it is tried once more. an abort stops the wait
export const retryOnceIfRateLimited = async <T>(
  request: () => Promise<T>,
  signal?: AbortSignal
): Promise<T> => {
  try {
    return await request();
  } catch (error) {
    if (!isRateLimited(error)) throw error;
    const retryAfter = apiRetryAfter(error);
    const seconds =
      retryAfter === null
        ? RATE_LIMIT_WAIT_S + Math.random() * RATE_LIMIT_SPREAD_S
        : Math.min(retryAfter, RATE_LIMIT_MAX_WAIT_S);
    await waitBeforeRetry(seconds, signal);
    return request();
  }
};

// 404 THREAD_NOT_FOUND: the chat thread is gone or belongs to someone else, for example a guest
// whose session expired. it can't be continued, and there is nothing left to delete
export const isThreadNotFound = (error: unknown): boolean =>
  (error as { response?: { status?: number } })?.response?.status === 404 &&
  apiErrorCode(error) === 'THREAD_NOT_FOUND';
