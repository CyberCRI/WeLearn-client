import { describe, expect, it } from 'vitest';
import { citedSources, citedUrls, sourceCard } from '@/utils/citations';
import type { Document } from '@/types';

const WIKI_URL = "https://fr.wikipedia.org/wiki/Agence_de_l'eau_(France)";

const doc = (url: string, details: Record<string, unknown> = {}, slice = 'passage') =>
  ({
    id: url,
    payload: {
      document_id: `id-${url}`,
      document_url: url,
      document_title: `title of ${url}`,
      document_corpus: 'openalex',
      document_details: { authors: [], ...details },
      slice_content: slice
    }
  }) as unknown as Document;

describe('citedUrls', () => {
  it('reads the urls of the citations, balanced parentheses included', () => {
    expect(citedUrls(`x [[Doc 1]](https://a.org) y [[Doc 3]](${WIKI_URL}).`)).toEqual([
      'https://a.org',
      WIKI_URL
    ]);
  });

  it('ignores ordinary links and plain [Doc N]', () => {
    expect(citedUrls('[paper](https://a.org) and [Doc 2] and [[Doc 4]]')).toEqual([]);
  });
});

describe('citedSources', () => {
  const sources = Object.fromEntries(
    ['https://a.org', 'https://c.org'].map((url) => [url, doc(url)])
  );

  it('keeps one entry per url, ordered by its number in the answer, unknown urls left out', () => {
    const answer =
      'a [[Doc 5]](https://c.org) b [[Doc 2]](https://a.org) c [[Doc 5]](https://c.org) ' +
      'd [[Doc 1]](https://unknown.org)';
    expect(
      citedSources(answer, sources).map(({ number, doc }) => [number, doc.payload.document_url])
    ).toEqual([
      [2, 'https://a.org'],
      [5, 'https://c.org']
    ]);
  });

  it('is empty without a citation', () => {
    expect(citedSources('no citation', sources)).toEqual([]);
  });
});

describe('sourceCard', () => {
  it('shows the authors, the year, the venue and the corpus', () => {
    const card = sourceCard(
      'https://a.org',
      doc('https://a.org', {
        authors: [{ name: 'Ada' }, { name: 'Bob' }],
        publication_date: 1708646400,
        journal: 'Revue X'
      })
    );
    expect(card.title).toBe('title of https://a.org');
    expect(card.byline).toBe('Ada, Bob · 2024 · Revue X · openalex');
    expect(card.documentId).toBe('id-https://a.org');
  });

  it('cuts long author lists and reads a year in milliseconds or in a string', () => {
    const authors = ['A', 'B', 'C', 'D'].map((name) => ({ name }));
    expect(
      sourceCard('https://a.org', doc('https://a.org', { authors, publication_date: 1.7e12 }))
        .byline
    ).toBe('A, B, C et al. · 2023 · openalex');
    expect(
      sourceCard('https://a.org', doc('https://a.org', { publication_date: 'Spring 2019' })).byline
    ).toBe('2019 · openalex');
  });

  it('shortens a long passage on one line', () => {
    const card = sourceCard('https://a.org', doc('https://a.org', {}, `a\n\n${'b'.repeat(500)}`));
    expect(card.passage.startsWith('a b')).toBe(true);
    expect(card.passage.endsWith('…')).toBe(true);
    expect(card.passage.length).toBeLessThanOrEqual(421);
  });

  it('never links to a url that is not a web page', () => {
    expect(sourceCard('javascript:alert(1)').url).toBe('');
  });

  it('shows the host of an unknown document', () => {
    expect(sourceCard('https://www.e.org/x')).toEqual({
      title: 'e.org',
      byline: 'e.org',
      url: 'https://www.e.org/x',
      passage: '',
      documentId: undefined
    });
  });
});
