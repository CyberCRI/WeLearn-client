import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { useMetricsStore } from '../metrics';
import { updateClickedDocument } from '@/utils/metrics';
import { track } from '@/utils/analytics';

vi.mock('@/utils/metrics', () => ({
  updateClickedDocument: vi.fn()
}));

vi.mock('@/utils/analytics', () => ({ track: vi.fn() }));

describe('metrics store', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    localStorage.clear();
  });

  afterEach(() => {
    vi.mocked(updateClickedDocument).mockReset();
    window.history.pushState({}, '', '/');
  });

  it('records the clicked document with the message it came from', async () => {
    await useMetricsStore().recordClickedDocument('doc-1', 'message-1');

    expect(updateClickedDocument).toHaveBeenCalledWith('doc-1', 'message-1');
  });

  // bookmarks and the syllabus have no message id to send
  it('does nothing without a message id', async () => {
    await useMetricsStore().recordClickedDocument('doc-1', null);

    expect(updateClickedDocument).not.toHaveBeenCalled();
  });

  it('does nothing without a document id', async () => {
    await useMetricsStore().recordClickedDocument('', 'message-1');

    expect(updateClickedDocument).not.toHaveBeenCalled();
  });

  it.each([
    ['/q-and-a', 'chat'],
    ['/tutor', 'tutor'],
    ['/search', 'search'],
    ['/bookmarks', 'bookmarks'],
    ['/about', 'other']
  ])('tracks a source opened on %s as %s', async (path, origin) => {
    window.history.pushState({}, '', path);

    await useMetricsStore().recordClickedDocument('doc-1', null);

    expect(track).toHaveBeenLastCalledWith('Source Opened', { origin });
  });
});
