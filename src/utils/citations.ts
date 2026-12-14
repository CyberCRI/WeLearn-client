import type { Document } from '@/types';

// the api writes each checked citation as [[Doc N]](url), url being the retrieved document's own
// url (WeLearn-api validate_citations). a url may hold balanced parentheses (wikipedia "..._(France)")
const CITE_RE = /\[\[Doc (\d+)\]\]\(((?:[^()\s]|\([^()\s]*\))+)\)/g;

// the label of a citation link once marked has parsed it: "[Doc N]"
export const CITATION_LABEL_RE = /^\[Doc (\d+)\]$/;

// a chip's url ends up in the href of its card, which nothing sanitises after marked
export const isWebUrl = (url: string): boolean => /^https?:\/\//i.test(url.trim());

const MAX_AUTHORS = 3;
const PASSAGE_MAX_LENGTH = 420;

/** The urls an answer cites, in the order they appear. */
export const citedUrls = (markdown: string): string[] =>
  Array.from(markdown.matchAll(CITE_RE), (match) => match[2]);

/**
 * The documents an answer cites, for the chat source panel: one per url, ordered by the number the
 * answer gives it (never renumbered). A url whose document is unknown is left out.
 */
export const citedSources = (
  markdown: string,
  sources: Record<string, Document>
): { doc: Document; number: number }[] => {
  const numberByUrl = new Map<string, number>();
  for (const match of markdown.matchAll(CITE_RE)) {
    if (!numberByUrl.has(match[2])) numberByUrl.set(match[2], Number(match[1]));
  }
  return Array.from(numberByUrl, ([url, number]) => ({ doc: sources[url], number }))
    .filter((source) => !!source.doc)
    .sort((a, b) => a.number - b.number);
};

export interface SourceCard {
  title: string;
  byline: string;
  url: string;
  passage: string;
  documentId?: string;
}

const yearOf = (value: unknown): string => {
  if (typeof value === 'number' && value > 0) {
    // seconds, as the api stores them, or milliseconds
    return String(new Date(value < 1e11 ? value * 1000 : value).getFullYear());
  }
  if (typeof value === 'string') {
    return value.match(/\b(1[89]|20)\d{2}\b/)?.[0] ?? '';
  }
  return '';
};

const hostOf = (url: string): string => {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
};

/** What the source card of a citation shows; an unknown document only has its url. */
export const sourceCard = (url: string, doc?: Document): SourceCard => {
  const payload = doc?.payload;
  // ponytail: publication_date is not in DocumentDetails, the api sends it for some corpora only
  const details = (payload?.document_details ?? {}) as Record<string, unknown>;
  const names = Array.isArray(details.authors)
    ? (details.authors as Record<string, string>[]).map((author) => author?.name).filter(Boolean)
    : [];
  const authors =
    names.length > MAX_AUTHORS
      ? `${names.slice(0, MAX_AUTHORS).join(', ')} et al.`
      : names.join(', ');
  const byline = [
    authors || (typeof details.author === 'string' ? details.author : ''),
    yearOf(details.publication_date),
    String(details.journal || details.publisher || details.source || ''),
    payload?.document_corpus || hostOf(url)
  ]
    .filter(Boolean)
    .join(' · ');
  const passage = String(payload?.slice_content || '')
    .replace(/\s+/g, ' ')
    .trim();
  const link = payload?.document_url || url;
  return {
    title: payload?.document_title || hostOf(url) || url,
    byline,
    url: isWebUrl(link) ? link : '',
    passage:
      passage.length > PASSAGE_MAX_LENGTH
        ? `${passage.slice(0, PASSAGE_MAX_LENGTH).trimEnd()}…`
        : passage,
    documentId: payload?.document_id
  };
};
