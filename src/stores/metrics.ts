import { updateClickedDocument } from '@/utils/metrics';
import { isInPage } from '@/utils/urlsUtils';
import { track } from '@/utils/analytics';
import type { SourceOrigin } from '@/types';
import { defineStore } from 'pinia';

const PAGE_TO_ORIGIN: [string, SourceOrigin][] = [
  ['q-and-a', 'chat'],
  ['tutor', 'tutor'],
  ['search', 'search'],
  ['bookmarks', 'bookmarks']
];

export const useMetricsStore = defineStore('metrics', () => {
  // implement and move this to a utils file this does not use any state from the store and is only a wrapper around the updateClickedDocument util function
  const getCampaignStatus = async () => {
    // Logic to get campaign status
    return await true;
  };

  // move this to a utils file this does not use any state from the store and is only a wrapper around the updateClickedDocument util function
  // messageId: the answer or the search the clicked source came from, known only until a reload;
  // threadId: the chat thread, known after a reload too; both null where there is none
  // (bookmarks, syllabus)
  const recordClickedDocument = async (
    docId: string,
    messageId: string | null,
    threadId: string | null = null
  ) => {
    const origin = PAGE_TO_ORIGIN.find(([page]) => isInPage(page))?.[1] ?? 'other';
    track('Source Opened', { origin });

    // check if in campaign
    if (!(await getCampaignStatus())) {
      return;
    }

    if (!docId || (!messageId && !threadId)) {
      return;
    }

    await updateClickedDocument(docId, messageId, threadId);
  };

  return {
    recordClickedDocument
  };
});
