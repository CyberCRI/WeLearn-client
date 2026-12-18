import { afterEach, describe, expect, it, vi } from 'vitest';
import { addTheConversationTrackerScript, updateClickedDocument } from '../metrics';
import { basePostAxios } from '@/api/requests';

vi.mock('@/api/requests', () => ({
  basePostAxios: vi.fn()
}));

describe('updateClickedDocument', () => {
  afterEach(() => {
    vi.mocked(basePostAxios).mockReset();
  });

  it('requires a document id', async () => {
    await expect(updateClickedDocument('', 'message')).rejects.toThrow('Document ID is required');
  });

  it('requires a message or a thread id', async () => {
    await expect(updateClickedDocument('doc', '', null)).rejects.toThrow(
      'Message or thread ID is required'
    );
  });

  it('posts the trimmed ids and returns the response data', async () => {
    vi.mocked(basePostAxios).mockResolvedValue({ data: 'ok' } as Awaited<
      ReturnType<typeof basePostAxios>
    >);

    const result = await updateClickedDocument(' doc ', ' message ', ' thread ');

    expect(basePostAxios).toHaveBeenCalledWith('/metric/clicked_document', {
      doc_id: 'doc',
      message_id: 'message',
      thread_id: 'thread'
    });
    expect(result).toBe('ok');
  });

  it('sends only the ids it has', async () => {
    vi.mocked(basePostAxios).mockResolvedValue({ data: 'ok' } as Awaited<
      ReturnType<typeof basePostAxios>
    >);

    await updateClickedDocument('doc', null, 'thread');
    await updateClickedDocument('doc', 'message');

    expect(basePostAxios).toHaveBeenNthCalledWith(1, '/metric/clicked_document', {
      doc_id: 'doc',
      thread_id: 'thread'
    });
    expect(basePostAxios).toHaveBeenNthCalledWith(2, '/metric/clicked_document', {
      doc_id: 'doc',
      message_id: 'message'
    });
  });
});

describe('addTheConversationTrackerScript', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('adds the tracker script for the given content', () => {
    addTheConversationTrackerScript('12345');

    const tracker = document.getElementById('theconversation_tracker_hook') as HTMLScriptElement;
    expect(tracker.src).toBe('https://theconversation.com/javascripts/lib/content_tracker_hook.js');
    expect(tracker.dataset.counter).toBe('https://counter.theconversation.com/content/12345/count');
    expect(tracker.async).toBe(true);
  });

  it.each(['load', 'error'])('removes the script on %s', (eventName) => {
    addTheConversationTrackerScript('12345');
    const tracker = document.getElementById('theconversation_tracker_hook') as HTMLScriptElement;

    tracker.dispatchEvent(new Event(eventName));

    expect(document.getElementById('theconversation_tracker_hook')).toBeNull();
  });
});
