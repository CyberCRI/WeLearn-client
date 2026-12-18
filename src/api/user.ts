// calls to the API's user router (/user)
import type { ApiRequestBody, ApiResponse } from '@/types/api';
import http from './http';
import { baseGetAxios, basePostAxios } from './requests';
import { getDocumentsByIds } from './search';

// guests get a session too; the referer tells where a new visitor comes from
export const postUserAndSession = (referer?: string) => {
  const parts: string[] = [];
  if (referer) parts.push(`referer=${encodeURIComponent(referer)}`);

  const query = parts.length ? `?${parts.join('&')}` : '';
  return basePostAxios<ApiResponse<'/user/user_and_session', 'post'>>(
    `/user/user_and_session${query}`
  );
};

export const postLogout = () => basePostAxios<ApiResponse<'/user/logout', 'post'>>('/user/logout');

export const postSignup = (body: ApiRequestBody<'/user/signup'>) =>
  basePostAxios<ApiResponse<'/user/signup', 'post'>>('/user/signup', body);

export const postUniversityRequest = (body: ApiRequestBody<'/user/university-request'>) =>
  basePostAxios<ApiResponse<'/user/university-request', 'post'>>('/user/university-request', body);

export const postBookmark = async (documentId: string) => {
  const resp = await basePostAxios<ApiResponse<'/user/bookmarks/{document_id}', 'post'>>(
    `/user/bookmarks/${documentId}`
  );
  return resp;
};

export const deleteBookmark = async (documentId: string) => {
  const resp = await http.delete<ApiResponse<'/user/bookmarks/{document_id}', 'delete'>>(
    `/user/bookmarks/${documentId}`
  );
  return resp;
};

export const deleteAllBookmarks = async () => {
  await http.delete(`/user/bookmarks`);
};

// the bookmarked ids, then their documents from the search router
export const getBookmarks = async () => {
  const bookmarksIds = await baseGetAxios<ApiResponse<'/user/bookmarks'>>(`/user/bookmarks`);
  const ids = bookmarksIds.bookmarks.map((bookmark) => bookmark.document_id);
  return getDocumentsByIds(ids);
};

// the daily guest quotas left; `limited` is false for an account
export const getGuestQuota = () =>
  baseGetAxios<ApiResponse<'/user/guest_quota'>>('/user/guest_quota');

export const getAccountAccess = () => baseGetAxios<ApiResponse<'/user/access'>>('/user/access');

// the user's privacy choices in force, and whether this site collects research data now
export const getConsents = () => baseGetAxios<ApiResponse<'/user/consents'>>('/user/consents');

// whether the caller can join the study of a research invitation link, and has answered it
export const getResearchInvite = (code: string) =>
  baseGetAxios<ApiResponse<'/user/research-invites/{code}'>>(
    `/user/research-invites/${encodeURIComponent(code)}`
  );

// each choice is recorded as proof, a refusal too
export const postConsents = (body: ApiRequestBody<'/user/consents'>) =>
  basePostAxios<ApiResponse<'/user/consents', 'post'>>('/user/consents', body);
