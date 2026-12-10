import type { Document } from '@/types';

// The API writes verified citations as [[Doc N]](url), where url is exactly the retrieved document's
// URL (citation validation, unchanged), and a reference list whose lines start with "Doc N —".
// They are shown as compact numbered chips; the source details come from the documents the API
// returned, looked up by that same URL.
// URLs may contain balanced parentheses (e.g. Wikipedia "..._(France)").
const CITE_RE = /\[\[Doc (\d+)\]\]\(((?:[^()\s]|\([^()\s]*\))+)\)/g;
const REF_LINE_RE = /^(\s*[-*]\s+)Doc (\d+) — /gm;
// the reference list the API may append ("**Références**" + "- Doc N — ..." lines): the source panel
// already lists (and exports) the documents, so it is not repeated under the answer
const REF_BLOCK_RE =
  /\n+\*\*(?:Références|References)\*\*[ \t]*\n(?:[ \t]*[-*][ \t]+Doc \d+ — .*(?:\n|$))+\s*$/;

const escapeAttr = (s: string): string =>
  s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** URLs of the documents an answer cites (its verified citation markers). */
export const citedUrls = (markdown: string): string[] =>
  Array.from(markdown.matchAll(CITE_RE), (m) => m[2]);

/**
 * The documents an answer cites, for the chat source panel: one entry per cited URL, ordered by citation number,
 * each with the number used in the answer (never renumbered). URLs whose document is unknown are left out.
 */
export const citedSources = (
  markdown: string,
  sources: Record<string, Document>
): { doc: Document; number: number }[] => {
  const byUrl = new Map<string, number>();
  for (const m of markdown.matchAll(CITE_RE)) {
    if (!byUrl.has(m[2])) byUrl.set(m[2], Number(m[1]));
  }
  return Array.from(byUrl, ([url, number]) => ({ doc: sources[url], number }))
    .filter((s) => !!s.doc)
    .sort((a, b) => a.number - b.number);
};

/** The answer without its trailing reference list (the source panel shows the sources). */
export const withoutReferenceList = (markdown: string): string =>
  markdown.replace(REF_BLOCK_RE, '\n');

/** Markdown with the citation markers turned into chip HTML (sanitised later with the rest). */
export const citationsToHtml = (markdown: string): string =>
  withoutReferenceList(markdown)
    .replace(
      CITE_RE,
      (_m, n: string, url: string) =>
        `<a class="cite-chip" data-cite-url="${escapeAttr(url)}" href="${escapeAttr(url)}">${n}</a>`
    )
    .replace(
      REF_LINE_RE,
      (_m, lead: string, n: string) => `${lead}<span class="cite-ref">${n}</span> `
    );

export interface SourceCard {
  title: string;
  byline: string;
  url: string;
  passage: string;
}

const yearOf = (value: unknown): string => {
  if (typeof value === 'number' && value > 0) {
    // seconds (as the API stores them) or milliseconds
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

/** Real metadata of a cited document for the source card (empty fields are left out). */
export const sourceCard = (url: string, doc?: Document): SourceCard => {
  const payload = doc?.payload;
  const details = (payload?.document_details ?? {}) as Record<string, unknown>;
  const names = Array.isArray(details.authors)
    ? (details.authors as Record<string, string>[]).map((a) => a?.name).filter(Boolean)
    : [];
  const authors =
    names.length > 3 ? `${names.slice(0, 3).join(', ')} et al.` : names.join(', ') || '';
  const venue = String(details.journal || details.publisher || details.source || '');
  const byline = [
    authors || (typeof details.author === 'string' ? details.author : ''),
    yearOf(details.publication_date),
    venue,
    payload?.document_corpus || hostOf(url)
  ]
    .filter(Boolean)
    .join(' · ');
  const passage = String(payload?.slice_content || '')
    .replace(/\s+/g, ' ')
    .trim();
  return {
    title: payload?.document_title || hostOf(url) || url,
    byline,
    url: payload?.document_url || url,
    passage: passage.length > 420 ? `${passage.slice(0, 420).trimEnd()}…` : passage
  };
};
