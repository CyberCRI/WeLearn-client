import { describe, it, expect, beforeEach, vi } from 'vitest';
import { mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import SourcesListComponent from '@/features/search/components/SourcesListComponent.vue';
import CardComponent from '@/features/search/components/CardComponent.vue';
import { useMetricsStore } from '@/stores/metrics';
import type { Document } from '@/types';

const mountList = (props: { sourcesList: Document[]; isLoadingSources?: boolean }) =>
  mount(SourcesListComponent, {
    props: { isSourcesError: false, isFetchingSources: false, cardType: 'simple', ...props },
    global: { stubs: { SimpleCard: true, Card: true } }
  });

describe('SourcesListComponent', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
  });

  it('says the sources of a chat opened again are loading', () => {
    const wrapper = mountList({ sourcesList: [], isLoadingSources: true });

    expect(wrapper.find('[data-testid="sources-loading"]').text()).toContain('sourcesList.loading');
  });

  it('says nothing about loading otherwise', () => {
    expect(mountList({ sourcesList: [] }).find('[data-testid="sources-loading"]').exists()).toBe(
      false
    );
  });
});

describe('SourcesListComponent in the chat', () => {
  const doc = (url: string) =>
    ({
      id: url,
      payload: {
        document_id: url,
        document_url: url,
        document_title: url,
        document_corpus: 'openalex',
        document_sdg: [],
        document_details: {}
      }
    }) as unknown as Document;
  const SOURCES = [doc('https://a.org'), doc('https://b.org')];

  beforeEach(() => {
    setActivePinia(createPinia());
  });

  const mountChatList = (
    focusedSource: { url: string } | null = null,
    ids: { messageId?: string | null; threadId?: string | null } = {}
  ) =>
    mount(SourcesListComponent, {
      props: {
        isSourcesError: false,
        isFetchingSources: false,
        cardType: 'simple',
        sourcesList: SOURCES,
        numbers: [2, 5],
        focusedSource,
        ...ids
      },
      global: { stubs: { CardSimpleComponent: true } },
      attachTo: document.body
    });

  it('numbers each source as the answer does', () => {
    const wrapper = mountChatList();
    const cards = wrapper.findAllComponents({ name: 'CardSimpleComponent' });
    expect(cards.map((card) => card.props('number'))).toEqual([2, 5]);
    wrapper.unmount();
  });

  it('scrolls to the source a citation asks for and highlights it for a moment', async () => {
    vi.useFakeTimers();
    const scrollIntoView = vi.fn();
    Element.prototype.scrollIntoView = scrollIntoView;
    const wrapper = mountChatList();
    const rows = () => wrapper.findAll('[data-source-url]');

    await wrapper.setProps({ focusedSource: { url: 'https://b.org' } });
    expect(scrollIntoView).toHaveBeenCalledTimes(1);
    expect(rows()[1].classes()).toContain('is-focused');
    expect(rows()[0].classes()).not.toContain('is-focused');

    vi.advanceTimersByTime(2500);
    await wrapper.vm.$nextTick();
    expect(rows()[1].classes()).not.toContain('is-focused');

    // the same source asked again
    await wrapper.setProps({ focusedSource: { url: 'https://b.org' } });
    expect(scrollIntoView).toHaveBeenCalledTimes(2);

    // a source the list does not hold
    await wrapper.setProps({ focusedSource: { url: 'https://c.org' } });
    expect(scrollIntoView).toHaveBeenCalledTimes(2);
    vi.useRealTimers();
    wrapper.unmount();
  });

  it('records a clicked source with the id of the message the sources came from', () => {
    const record = vi.spyOn(useMetricsStore(), 'recordClickedDocument').mockResolvedValue();
    const wrapper = mount(SourcesListComponent, {
      props: {
        isSourcesError: false,
        isFetchingSources: false,
        cardType: 'simple',
        sourcesList: SOURCES,
        messageId: 'message-1'
      },
      global: { stubs: { CardSimpleComponent: true } }
    });

    wrapper.findComponent({ name: 'CardSimpleComponent' }).props('docMetrics')('https://a.org');

    expect(record).toHaveBeenCalledWith('https://a.org', 'message-1', null);
  });

  it('records a source opened from its details popup', async () => {
    const record = vi.spyOn(useMetricsStore(), 'recordClickedDocument').mockResolvedValue();
    const wrapper = mount(SourcesListComponent, {
      props: {
        isSourcesError: false,
        isFetchingSources: false,
        cardType: 'simple',
        sourcesList: SOURCES,
        messageId: 'message-1'
      },
      attachTo: document.body
    });

    await wrapper.get('button[aria-label="cardArticle.seeDetails"]').trigger('click');
    const popupCard = wrapper.findComponent(CardComponent);
    expect(popupCard.props('id')).toBe('https://a.org');
    popupCard.props('docMetrics')!('https://a.org');

    expect(record).toHaveBeenCalledWith('https://a.org', 'message-1', null);
    wrapper.unmount();
  });

  it('records a clicked source without a message id when it has none (bookmarks)', () => {
    const record = vi.spyOn(useMetricsStore(), 'recordClickedDocument').mockResolvedValue();
    const wrapper = mountChatList();

    wrapper.findComponent({ name: 'CardSimpleComponent' }).props('docMetrics')('https://a.org');

    expect(record).toHaveBeenCalledWith('https://a.org', null, null);
    wrapper.unmount();
  });

  it('records a clicked source of the chat with its thread', () => {
    const record = vi.spyOn(useMetricsStore(), 'recordClickedDocument').mockResolvedValue();
    const wrapper = mountChatList(null, { messageId: null, threadId: 'thread-1' });

    wrapper.findComponent({ name: 'CardSimpleComponent' }).props('docMetrics')('https://a.org');

    expect(record).toHaveBeenCalledWith('https://a.org', null, 'thread-1');
    wrapper.unmount();
  });
});
