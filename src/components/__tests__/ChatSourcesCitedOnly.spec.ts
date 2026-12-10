import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import QandAVue from '@/views/QandA.vue';
import { useChatStore, CHAT_STATUS } from '@/stores/chat';
import { citedSources } from '@/utils/citations';

// Chat source panel, presentation only: it lists the documents cited by the CURRENT answer, with their numbers.
const doc = (url: string, title: string) => ({
  id: url,
  score: 0.5,
  payload: {
    document_id: url,
    document_url: url,
    document_title: title,
    document_corpus: 'openalex',
    document_details: { authors: [] },
    document_sdg: [],
    slice_content: `passage of ${title}`
  }
});
const A = doc('https://a.org/1', 'Doc A');
const B = doc('https://b.org/2', 'Doc B');
const C = doc('https://c.org/3', 'Doc C');
const D = doc('https://d.org/4', 'Doc D');

let wrapper: VueWrapper | undefined;
const panelUrls = () =>
  Array.from(document.querySelectorAll('.sources-list [data-source-url]')).map((e) =>
    e.getAttribute('data-source-url')
  );
const panelNumbers = () =>
  Array.from(document.querySelectorAll('.sources-list [data-source-url] .number')).map((e) =>
    e.textContent?.trim()
  );

const setup = (messages: { role: 'user' | 'assistant'; content: string }[], retrieved = [A, B, C]) => {
  const store = useChatStore();
  store.sourcesList = retrieved as never;
  store.sourcesByUrl = Object.fromEntries([A, B, C, D].map((d) => [d.payload.document_url, d])) as never;
  store.chatMessagesList = messages as never;
  store.chatStatus = CHAT_STATUS.DONE as never;
  wrapper = mount(QandAVue, { attachTo: document.body });
  return store;
};

describe('chat source panel: cited documents only', () => {
  beforeEach(() => {
    localStorage.clear();
    setActivePinia(createPinia());
  });
  afterEach(() => {
    wrapper?.unmount();
    wrapper = undefined;
    document.querySelectorAll('.cite-card').forEach((e) => e.remove());
  });

  it('lists only the cited documents, with the numbers used in the answer, and no "more documents" section', async () => {
    setup([
      { role: 'user', content: 'q' },
      { role: 'assistant', content: `x [[Doc 3]](${C.payload.document_url}) y [[Doc 2]](${B.payload.document_url}) z [[Doc 3]](${C.payload.document_url}).` }
    ]);
    await flushPromises();
    expect(panelUrls()).toEqual([B.payload.document_url, C.payload.document_url]);
    expect(panelNumbers()).toEqual(['2', '3']);
    expect(document.querySelector('.more-sources')).toBeNull();
    expect(document.querySelector('[data-testid="none-cited"]')).toBeNull();
    // chips keep their numbers and urls
    const chips = Array.from(document.querySelectorAll('a.cite-chip'));
    expect(chips.map((c) => [c.textContent, c.getAttribute('data-cite-url')])).toEqual([
      ['3', C.payload.document_url],
      ['2', B.payload.document_url],
      ['3', C.payload.document_url]
    ]);
  });

  it('says that no source was cited when the answer has no citation', async () => {
    setup([
      { role: 'user', content: 'q' },
      { role: 'assistant', content: 'Une réponse sans source.' }
    ]);
    await flushPromises();
    expect(panelUrls()).toEqual([]);
    expect(document.querySelector('[data-testid="none-cited"]')).not.toBeNull();
  });

  it('shows the current answer only; an earlier chip still opens its preview, a current chip highlights the panel', async () => {
    vi.useFakeTimers();
    setup(
      [
        { role: 'user', content: 'q1' },
        { role: 'assistant', content: `t1 [[Doc 1]](${A.payload.document_url}).` },
        { role: 'user', content: 'q2' },
        { role: 'assistant', content: `t2 [[Doc 1]](${D.payload.document_url}).` }
      ],
      [D, B]
    );
    await flushPromises();
    expect(panelUrls()).toEqual([D.payload.document_url]);
    const [earlier, current] = Array.from(document.querySelectorAll<HTMLAnchorElement>('a.cite-chip'));
    // earlier turn: same number "1" but another document, not in the panel -> its own preview card
    earlier.click();
    await flushPromises();
    expect(document.querySelector('.cite-card-title')?.textContent?.trim()).toBe('Doc A');
    expect(document.querySelector('.is-cited')).toBeNull();
    (document.querySelector('.cite-card-close') as HTMLButtonElement).click();
    await flushPromises();
    // current turn: highlights its entry, found by url
    current.click();
    vi.advanceTimersByTime(60);
    await flushPromises();
    const hit = document.querySelector('.sources-list [data-source-url].is-cited');
    expect(hit?.getAttribute('data-source-url')).toBe(D.payload.document_url);
    expect(document.querySelector('.cite-card')).toBeNull();
    vi.useRealTimers();
  });
});

describe('citedSources', () => {
  const sources = Object.fromEntries([A, B, C].map((d) => [d.payload.document_url, d])) as never;
  it('keeps one entry per cited url, ordered by citation number, never renumbered; unknown urls left out', () => {
    const md = `a [[Doc 5]](${C.payload.document_url}) b [[Doc 2]](${A.payload.document_url}) c [[Doc 5]](${C.payload.document_url}) d [[Doc 1]](https://unknown.org)`;
    expect(citedSources(md, sources).map((s) => [s.number, s.doc.payload.document_url])).toEqual([
      [2, A.payload.document_url],
      [5, C.payload.document_url]
    ]);
    expect(citedSources('no citation', sources)).toEqual([]);
  });
});
