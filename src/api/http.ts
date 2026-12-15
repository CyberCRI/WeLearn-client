import axios from 'axios';
import keycloak from '@/utils/keycloak';
import { ACCESS_EXPIRED_CODE } from '@/utils/apiErrors';

export type SessionEndReason = { isExpired: true } | { isAccessEnded: true };

// the auth store registers its logout here. the api layer never imports the stores, which
// import it: a cycle that also deadlocks tests mocking an api module with importOriginal
let endSession: (reason: SessionEndReason) => unknown = () => {};
export const onSessionEnd = (handler: typeof endSession): void => {
  endSession = handler;
};

const getSessionIdFromStorage = () => {
  try {
    const sessionId = localStorage.getItem('sessionId');
    return sessionId ? JSON.parse(sessionId) : '';
  } catch (error) {
    return '';
  }
};

// without its trailing slash, which would give urls like https://api.example//api/v1
export const API_BASE = (import.meta.env.VITE_API_BASE ?? '').replace(/\/+$/, '');
export const API_VERSION = import.meta.env.VITE_API_VERSION || '/api/v1';
const WL_API_KEY = import.meta.env.VITE_WL_API_KEY;

// refreshes the keycloak token if needed: shared by the axios instance and fetchStream
export const getAuthHeaders = async (): Promise<Record<string, string>> => {
  const headers: Record<string, string> = { 'X-Session-Id': getSessionIdFromStorage() };

  if (!keycloak.authenticated) return headers;

  try {
    await keycloak.updateToken(30);
  } catch (error) {
    // the session is over: don't send the request without a token while the page redirects
    endSession({ isExpired: true });
    throw error;
  }
  if (keycloak.token) headers.Authorization = `Bearer ${keycloak.token}`;

  return headers;
};

const http = axios.create({
  baseURL: `${API_BASE}${API_VERSION}`,
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
    'X-API-Key': WL_API_KEY
  }
});

http.interceptors.request.use(
  async (config) => {
    config.headers.set(await getAuthHeaders());
    return config;
  },
  (error) => Promise.reject(error)
);

// shared by the axios instance and fetchStream. a 401 means the token no longer works, a 403
// ACCESS_EXPIRED that the access of a time-limited account (Google or email login) has ended:
// both log the user out and the app goes on as a guest. a guest's error is just an error, and
// logging out must never throw, so the caller always gets the original error
export const handleUnauthorized = (status?: number, code?: string): void => {
  if (!keycloak.authenticated) return;
  const isAccessEnded = status === 403 && code === ACCESS_EXPIRED_CODE;
  if (status !== 401 && !isAccessEnded) return;
  try {
    endSession(isAccessEnded ? { isAccessEnded } : { isExpired: true });
  } catch (logoutError) {
    console.error(`Logout after a ${status} failed:`, logoutError);
  }
};

http.interceptors.response.use(
  (response) => response,
  (error) => {
    handleUnauthorized(error.response?.status, error.response?.data?.detail?.code);
    return Promise.reject(error);
  }
);

export default http;
