import { postClickedDocument } from '@/api/metric';

// the api marks the row of the message, or else the latest answer of the thread that returned
// the document
export const updateClickedDocument = async (
  docId: string,
  messageId: string | null,
  threadId: string | null = null
): Promise<string> => {
  if (!docId) {
    throw new Error('Document ID is required');
  }

  if (!messageId && !threadId) {
    throw new Error('Message or thread ID is required');
  }

  const body = {
    doc_id: docId.trim(),
    ...(messageId && { message_id: messageId.trim() }),
    ...(threadId && { thread_id: threadId.trim() })
  };

  const res = await postClickedDocument(body);
  return res.data;
};

export function addTheConversationTrackerScript(externalId: string): void {
  const tracker = document.createElement('script');
  tracker.type = 'text/javascript';
  tracker.src = 'https://theconversation.com/javascripts/lib/content_tracker_hook.js';

  tracker.id = 'theconversation_tracker_hook';

  tracker.dataset.counter = `https://counter.theconversation.com/content/${externalId}/count`;

  tracker.async = true;

  tracker.addEventListener('load', () => tracker.remove(), { once: true });
  tracker.addEventListener('error', () => tracker.remove(), { once: true });

  document.body.appendChild(tracker);
}
