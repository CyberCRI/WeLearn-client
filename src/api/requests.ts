import type { AxiosRequestConfig, AxiosResponse } from 'axios';
import http, { API_BASE, API_VERSION, getAuthHeaders, handleUnauthorized } from './http';
import { apiErrorCode } from '@/utils/apiErrors';

// pass the response type from `@/types/api`, e.g. baseGetAxios<ApiResponse<'/user/bookmarks'>>
export const baseGetAxios = async <T = any>(
  endpoint: string,
  config?: AxiosRequestConfig
): Promise<T> => {
  const response = config
    ? await http.get<T>(`${endpoint}`, config)
    : await http.get<T>(`${endpoint}`);

  if (response.status !== 200) throw new Error('Error fetching data');

  return response.data;
};

export const basePostAxios = async <T = any>(
  endpoint: string,
  options: Record<string, any> = {},
  config?: AxiosRequestConfig
): Promise<AxiosResponse<T>> => {
  try {
    const response = await http.post<T>(`${endpoint}`, options, config);

    if (!(response.status >= 200) && !(response.status <= 300)) {
      throw new Error('Error fetching data');
    }

    return response;
  } catch (error) {
    console.error('Error in basePostAxios:', error);
    throw error;
  }
};

export const baseDeleteAxios = async <T = any>(
  endpoint: string,
  config?: AxiosRequestConfig
): Promise<AxiosResponse<T>> => {
  try {
    const response = await http.delete<T>(`${endpoint}`, config);

    if (!(response.status >= 200) && !(response.status <= 300)) {
      throw new Error('Error deleting data');
    }

    return response;
  } catch (error) {
    console.error('Error in baseDeleteAxios:', error);
    throw error;
  }
};

const WL_API_KEY = import.meta.env.VITE_WL_API_KEY;

// same shape as an AxiosError, so stores read `error.response.data.detail.code` the usual way
export class StreamResponseError extends Error {
  response: { status: number; data: unknown };

  constructor(status: number, data: unknown) {
    super(`Stream request failed with status ${status}`);
    this.name = 'StreamResponseError';
    this.response = { status, data };
  }
}

// the API answers errors in json ({ detail: { code } }), a proxy may answer plain text
const readErrorBody = async (response: Response): Promise<unknown> => {
  const text = await response.text().catch(() => '');
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
};

export const fetchStream = async (
  endpoint: string,
  body: { bodyContent: string },
  { signal }: { signal?: AbortSignal } = {}
): Promise<Response['body']> => {
  if (!API_BASE) throw new Error('API_BASE not defined');

  const response = await fetch(`${API_BASE}${API_VERSION}${endpoint}`, {
    method: 'POST',
    body: body.bodyContent,
    credentials: 'include',
    signal,
    headers: {
      Accept: '*/*',
      'Content-Type': 'application/json',
      'X-API-Key': WL_API_KEY,
      ...(await getAuthHeaders())
    }
  });

  // an error body must never be streamed as the answer
  if (!response.ok) {
    const error = new StreamResponseError(response.status, await readErrorBody(response));
    handleUnauthorized(response.status, apiErrorCode(error));
    throw error;
  }

  if (!response.body) throw new Error('Error fetching data');

  return response.body;
};
