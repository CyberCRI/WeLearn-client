// calls to the API's metric router (/metric)
import type { ApiRequestBody, ApiResponse } from '@/types/api';
import { baseGetAxios, basePostAxios } from './requests';

export const postClickedDocument = (body: ApiRequestBody<'/metric/clicked_document'>) =>
  basePostAxios('/metric/clicked_document', body);

export const postSyllabusDownloaded = () => basePostAxios('/metric/syllabus_downloaded');

// one answer of a self-evaluation form
export const postFormData = (body: {
  form_name: string;
  question: string;
  answer: string;
  answer_type: 'text';
}) => basePostAxios('/metric/form_data', body);

export const getInfoPerCorpus = () =>
  baseGetAxios<ApiResponse<'/metric/nb_docs_info_per_corpus'>>('/metric/nb_docs_info_per_corpus');
