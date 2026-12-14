import { describe, expect, it } from 'vitest';
import { renderMarkdown, sanitizeHtml } from '@/utils/markdown';

const payloads = [
  '<img src=x onerror="alert(1)">',
  '<script>alert(1)</script>',
  '<a href="#" onclick="alert(1)">x</a>',
  '[click](javascript:alert(1))',
  '<iframe src="https://evil.example"></iframe>',
  '<svg onload="alert(1)"></svg>'
];

const toDom = (html: string) => {
  const div = document.createElement('div');
  div.innerHTML = html;
  return div;
};

const hasDanger = (html: string) => {
  const dom = toDom(html);
  const all = Array.from(dom.querySelectorAll('*'));
  return (
    dom.querySelector('script, iframe') !== null ||
    all.some((el) =>
      Array.from(el.attributes).some(
        (attr) => attr.name.startsWith('on') || /^\s*javascript:/i.test(attr.value)
      )
    )
  );
};

describe('renderMarkdown', () => {
  it.each(payloads)('strips scripts and event handlers from %s', (payload) => {
    expect(hasDanger(renderMarkdown(`Answer\n\n${payload}`))).toBe(false);
    expect(hasDanger(renderMarkdown(payload, { externalLinks: true }))).toBe(false);
  });

  it('keeps headings, lists, tables and line breaks', () => {
    const dom = toDom(
      renderMarkdown('# Title\n\n- one\n- two\n\n| a | b |\n| - | - |\n| 1 | x<br>y |')
    );
    expect(dom.querySelector('h1')?.textContent).toBe('Title');
    expect(dom.querySelectorAll('li')).toHaveLength(2);
    expect(dom.querySelector('table td br')).not.toBeNull();
  });

  it('opens links in a new tab when asked', () => {
    const link = toDom(
      renderMarkdown('[paper](https://example.org)', { externalLinks: true })
    ).querySelector('a');
    expect(link?.getAttribute('href')).toBe('https://example.org');
    expect(link?.getAttribute('target')).toBe('_blank');
    expect(link?.getAttribute('rel')).toContain('noopener');
  });

  it('leaves links in place otherwise', () => {
    const link = toDom(renderMarkdown('[paper](https://example.org)')).querySelector('a');
    expect(link?.getAttribute('target')).toBeNull();
  });
});

describe('renderMarkdown citations', () => {
  const citationLabel = (number: number) => `Source ${number}`;
  const chipsOf = (markdown: string) =>
    Array.from(
      toDom(renderMarkdown(markdown, { externalLinks: true, citationLabel })).querySelectorAll(
        'a.cite-chip'
      )
    );

  it('turns a citation into a numbered chip that keeps the url as written', () => {
    const url = "https://fr.wikipedia.org/wiki/Économie_de_l'eau_(France)";
    const [chip] = chipsOf(`Water [[Doc 3]](${url}).`);
    expect(chip.textContent).toBe('3');
    expect(chip.getAttribute('data-cite-url')).toBe(url);
    expect(chip.getAttribute('aria-label')).toBe('Source 3');
    expect(chip.getAttribute('target')).toBeNull();
  });

  it('leaves the other links as they are', () => {
    const dom = toDom(
      renderMarkdown('[paper](https://a.org)', { externalLinks: true, citationLabel })
    );
    expect(dom.querySelector('a.cite-chip')).toBeNull();
    expect(dom.querySelector('a')?.getAttribute('target')).toBe('_blank');
  });

  it('makes no chip without a label, nor in code', () => {
    expect(
      toDom(renderMarkdown('[[Doc 1]](https://a.org)')).querySelector('a.cite-chip')
    ).toBeNull();
    expect(chipsOf('`[[Doc 1]](https://a.org)`')).toHaveLength(0);
  });

  it.each([
    'https://e.org/a"onmouseover="alert(1)',
    'javascript:alert(1)',
    'https://e.org/"><img src=x onerror=alert(1)>'
  ])('lets no citation url inject markup: %s', (url) => {
    const html = renderMarkdown(`x [[Doc 1]](${url})`, { externalLinks: true, citationLabel });
    expect(hasDanger(html)).toBe(false);
  });
});

describe('sanitizeHtml', () => {
  it.each(payloads)('strips scripts and event handlers from %s', (payload) => {
    expect(hasDanger(sanitizeHtml(payload))).toBe(false);
  });

  it('keeps safe markup', () => {
    expect(sanitizeHtml('<p><strong>ok</strong></p>')).toBe('<p><strong>ok</strong></p>');
  });
});
