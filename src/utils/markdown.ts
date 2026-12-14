import DOMPurify from 'dompurify';
import { marked } from 'marked';
import { CITATION_LABEL_RE, isWebUrl } from '@/utils/citations';

// marked passes raw HTML through, and the markdown comes from the LLM, documents or user edits,
// so every string that ends up in a v-html must go through here first
export const sanitizeHtml = (html: string): string =>
  // target is dropped by default, external links need it
  DOMPurify.sanitize(html, { ADD_ATTR: ['target'] });

const escapeAttribute = (value: string): string =>
  value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const linkRenderer = (
  externalLinks: boolean,
  citationLabel?: (number: number) => string
): InstanceType<typeof marked.Renderer> => {
  const renderer = new marked.Renderer();
  const defaultLink = renderer.link;
  renderer.link = (href, title, text) => {
    // marked escapes the href; the chip keeps the url as written, to find its document by it
    const html = defaultLink.call(renderer, href, title, text);
    const citation = citationLabel && isWebUrl(href) && text.match(CITATION_LABEL_RE);
    if (citation) {
      return html
        .replace(
          /^<a /,
          `<a class="cite-chip" data-cite-url="${escapeAttribute(href)}" aria-label="${escapeAttribute(citationLabel(Number(citation[1])))}" `
        )
        .replace(/>[^<]*<\/a>$/, `>${citation[1]}</a>`);
    }
    return externalLinks
      ? html.replace(/^<a /, '<a target="_blank" rel="noopener noreferrer nofollow" ')
      : html;
  };
  return renderer;
};

const externalLinkRenderer = linkRenderer(true);

export const renderMarkdown = (
  markdown: string,
  {
    externalLinks = false,
    citationLabel
  }: {
    externalLinks?: boolean;
    // the chat: [[Doc N]](url) citations become numbered chips, with this accessible label
    citationLabel?: (number: number) => string;
  } = {}
): string => {
  const renderer = citationLabel
    ? linkRenderer(externalLinks, citationLabel)
    : externalLinks
      ? externalLinkRenderer
      : undefined;
  const html = marked.parse(markdown, { async: false, ...(renderer && { renderer }) }) as string;
  return sanitizeHtml(html);
};
