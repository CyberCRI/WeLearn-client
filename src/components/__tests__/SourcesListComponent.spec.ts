import { describe, expect, it } from 'vitest';
import { mount } from '@vue/test-utils';
import { createPinia } from 'pinia';
import SourcesListComponent from '@/components/SourcesListComponent.vue';
import { citedUrls } from '@/utils/citations';

const doc = (url: string) => ({
  id: url,
  payload: {
    document_id: url,
    document_url: url,
    document_title: url,
    document_corpus: 'openalex',
    document_details: { authors: [] },
    document_sdg: [],
    slice_content: 'passage'
  }
});

const mountList = (cited?: string[]) =>
  mount(SourcesListComponent, {
    props: {
      sourcesList: [doc('https://a.org'), doc('https://b.org')] as never,
      isSourcesError: false,
      isFetchingSources: false,
      cardType: 'simple',
      citedUrls: cited
    },
    global: { plugins: [createPinia()], stubs: { CardSimpleComponent: true } }
  });

describe('SourcesListComponent cited / not cited', () => {
  it('marks the documents no answer cites, keeping every entry and its number', () => {
    const wrapper = mountList(['https://a.org']);
    const rows = wrapper.findAll('[data-source-url]');
    expect(rows).toHaveLength(2);
    expect(rows[0].classes()).not.toContain('is-uncited');
    expect(rows[1].classes()).toContain('is-uncited');
    expect(rows[1].attributes('data-uncited-label')).toBeTruthy();
    // numbering unchanged: the citation numbers of the answer still match the panel
    const cards = wrapper.findAllComponents({ name: 'CardSimpleComponent' });
    expect(cards.map((c) => c.props('number'))).toEqual([1, 2]);
  });

  it('marks nothing outside the chat (no cited list given)', () => {
    const rows = mountList().findAll('[data-source-url]');
    expect(rows.every((r) => !r.classes().includes('is-uncited'))).toBe(true);
  });

  it('reads the cited urls of an answer', () => {
    expect(
      citedUrls(
        "x [[Doc 1]](https://a.org) y [[Doc 3]](https://fr.wikipedia.org/wiki/Agence_de_l'eau_(France))."
      )
    ).toEqual(['https://a.org', "https://fr.wikipedia.org/wiki/Agence_de_l'eau_(France)"]);
  });
});
