import { describe, expect, it, vi } from 'vitest';
import { mount } from '@vue/test-utils';
import CardSimpleComponent from '@/features/search/components/CardSimpleComponent.vue';

const mountCard = (docMetrics = vi.fn().mockResolvedValue(undefined)) =>
  mount(CardSimpleComponent, {
    props: {
      title: 'Article',
      corpus: 'hal',
      url: 'https://example.org',
      id: 'doc-1',
      sdg: [],
      details: { authors: [] },
      docMetrics
    }
  });

describe('CardSimpleComponent open link', () => {
  const openLink = (wrapper: ReturnType<typeof mountCard>) =>
    wrapper.get('a[aria-label="cardArticle.openArticle"]');

  it('records the document metrics when the document is opened', async () => {
    const docMetrics = vi.fn().mockResolvedValue(undefined);
    await openLink(mountCard(docMetrics)).trigger('click');
    expect(docMetrics).toHaveBeenCalledWith('doc-1');
  });

  it('records the document metrics when it is opened with a middle click', async () => {
    const docMetrics = vi.fn().mockResolvedValue(undefined);
    const link = openLink(mountCard(docMetrics));

    // a right click only opens the menu
    await link.trigger('auxclick', { button: 2 });
    expect(docMetrics).not.toHaveBeenCalled();

    await link.trigger('auxclick', { button: 1 });
    expect(docMetrics).toHaveBeenCalledWith('doc-1');
  });
});
