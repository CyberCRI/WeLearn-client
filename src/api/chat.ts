// calls to the API's chat router (/qna)
import type { ApiRequestBody, ApiResponse } from '@/types/api';
import { baseDeleteAxios, baseGetAxios, fetchStream } from './requests';

// the answer is streamed: the caller reads the body chunk by chunk
export const streamChatAnswer = (
  body: ApiRequestBody<'/qna/chat/agent_stream'>,
  options: { signal?: AbortSignal } = {}
) => fetchStream('/qna/chat/agent_stream', { bodyContent: JSON.stringify(body) }, options);

// each answer comes with its count of removed citations
export const getChatHistory = (threadId: string) =>
  baseGetAxios<ApiResponse<'/qna/chat/history'>>(
    `/qna/chat/history?thread_id=${encodeURIComponent(threadId)}`
  );

export const getLatestChatThread = () =>
  baseGetAxios<ApiResponse<'/qna/chat/threads/latest'>>('/qna/chat/threads/latest');

// the caller's chats, most recently used first (the api's first 50)
export const getChatThreads = async () =>
  baseGetAxios<ApiResponse<'/qna/chat/threads'>>('/qna/chat/threads');

// 404 THREAD_NOT_FOUND when the thread is already gone or not the caller's
export const deleteChatThread = async (threadId: string) =>
  baseDeleteAxios<ApiResponse<'/qna/chat/threads/{thread_id}', 'delete'>>(
    `/qna/chat/threads/${encodeURIComponent(threadId)}`
  );

export const deleteAllChatThreads = async () =>
  baseDeleteAxios<ApiResponse<'/qna/chat/threads', 'delete'>>('/qna/chat/threads');

export const getChatThreadDocs = async (threadId: string) =>
  baseGetAxios<ApiResponse<'/qna/chat/threads/{thread_id}/docs'>>(
    `/qna/chat/threads/${encodeURIComponent(threadId)}/docs`
  );
