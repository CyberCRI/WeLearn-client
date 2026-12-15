// calls to the API's bibliography router (/bibliography)
import type { ApiRequestBody } from '@/types/api';
import { basePostAxios } from './requests';

export const exportBibliography = async (documentsIds: string[]) => {
  if (!documentsIds.length) throw new Error('No document ids provided');

  const body: ApiRequestBody<'/bibliography/export_bibliography'> = {
    documents_ids: documentsIds
  };
  return basePostAxios<Blob>('/bibliography/export_bibliography', body, {
    responseType: 'blob'
  });
};
