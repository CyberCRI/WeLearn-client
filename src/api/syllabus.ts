// calls to the API's syllabus router (still served under /tutor)
import type { AxiosRequestConfig } from 'axios';
import type { ApiResponse } from '@/types/api';
import { basePostAxios } from './requests';

type Signal = { signal: AbortSignal };

// from scratch: the summaries of the uploaded files (204 = try again)
export const extractFilesContent = (lang: string, files: FormData, { signal }: Signal) =>
  basePostAxios(`/tutor/files/content?lang=${lang}`, files, {
    headers: { 'content-type': 'multipart/form-data' },
    signal
  });

// from scratch: WeLearn resources for the summaries (204 = try again)
export const searchExtracts = (summaries: string[], { signal }: Signal) =>
  basePostAxios('/tutor/search_extracts', { summaries }, { signal });

export const createSyllabus = (lang: string, body: Record<string, unknown>, { signal }: Signal) =>
  basePostAxios(`/tutor/syllabus?lang=${lang}`, body, { signal });

export const sendSyllabusFeedback = (body: Record<string, unknown>, { signal }: Signal) =>
  basePostAxios('/tutor/syllabus/feedback', body, { signal });

// the syllabus as the user edited it
export const saveSyllabusUserUpdate = (syllabus: string) =>
  basePostAxios('/tutor/syllabus/user_update', { syllabus });

// existing course: read the uploaded course file
export const readCourseFile = (form: FormData, config: AxiosRequestConfig) =>
  basePostAxios<ApiResponse<'/tutor/course/read', 'post'>>('/tutor/course/read', form, {
    headers: { 'content-type': 'multipart/form-data' },
    ...config
  });

export const findConnectionIdeas = (body: { course: unknown; lang: string }, { signal }: Signal) =>
  basePostAxios<ApiResponse<'/tutor/course/connection_ideas', 'post'>>(
    '/tutor/course/connection_ideas',
    body,
    { signal }
  );

export const findConnectionEvidence = (
  body: { course: unknown; idea: unknown; lang: string },
  { signal }: Signal
) =>
  basePostAxios<ApiResponse<'/tutor/course/connection_evidence', 'post'>>(
    '/tutor/course/connection_evidence',
    body,
    { signal }
  );

export const adaptCourse = (
  body: { course: unknown; connection: unknown; lang: string },
  { signal }: Signal
) =>
  basePostAxios<ApiResponse<'/tutor/course/adaptation', 'post'>>('/tutor/course/adaptation', body, {
    signal
  });
