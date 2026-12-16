// calls to the API's search router (/search)
import type { ApiRequestBody, ApiResponse } from '@/types/api';
import type { Corpus } from '@/types';
import { baseGetAxios, basePostAxios } from './requests';

// the API calls the classifier (VU Amsterdam), so it gets the text but not the user's IP or
// browser. it keeps the 3 best SDGs above its confidence threshold, best first
export const getSDGsFromQuery = async (
  query: string
): Promise<ApiResponse<'/search/sdg_classify', 'post'>['sdgs']> => {
  try {
    const body: ApiRequestBody<'/search/sdg_classify'> = { query };
    const result = await basePostAxios<ApiResponse<'/search/sdg_classify', 'post'>>(
      '/search/sdg_classify',
      body
    );

    return result.data.sdgs;
  } catch {
    // the sdgs are a hint next to the results: without them the search goes on
    return [];
  }
};

export const getSearch = async (
  nbResults: number,
  options: ApiRequestBody<'/search/by_document'>,
  { subject, relevanceFactor }: { subject?: string; relevanceFactor?: number } = {}
) => {
  // the API reads these from the query string, not the body
  const result = await basePostAxios<ApiResponse<'/search/by_document', 'post'>>(
    '/search/by_document',
    options,
    { params: { nb_results: nbResults, subject, relevance_factor: relevanceFactor } }
  );

  if (!result) throw new Error('oopss');

  return result;
};

export const getDocumentsByIds = (ids: string[]) =>
  basePostAxios<ApiResponse<'/search/documents/by_ids', 'post'>>('/search/documents/by_ids', ids);

export const getCollections = () => baseGetAxios<Corpus[]>('/search/collections');
