import { describe, expect, it, vi } from 'vitest';
import { mount } from '@vue/test-utils';
import ChatBuble from '@/components/ChatBuble.vue';

const mountBubble = (message: string, isUSer = false) =>
  mount(ChatBuble, {
    props: { message, isUSer, isLast: false, shouldDisable: false }
  });

describe('ChatBuble', () => {
  it('renders the answer markdown', () => {
    const wrapper = mountBubble('**bold** answer');
    expect(wrapper.find('.chat-bubble-content strong').text()).toBe('bold');
  });

  it('drops event handlers injected in an answer', () => {
    const wrapper = mountBubble('Look <img src=x onerror="alert(1)"> here');
    const img = wrapper.find('.chat-bubble-content img');
    expect(img.exists()).toBe(true);
    expect(img.attributes('onerror')).toBeUndefined();
  });

  it('opens answer links in a new tab', () => {
    const link = mountBubble('[paper](https://example.org)').find('.chat-bubble-content a');
    expect(link.attributes('target')).toBe('_blank');
    expect(link.attributes('rel')).toContain('noopener');
  });

  it('shows a user message as typed, without rendering html or markdown', () => {
    const wrapper = mountBubble('<b>hi</b> **there**', true);
    const content = wrapper.find('.chat-bubble-content');
    expect(content.find('b').exists()).toBe(false);
    expect(content.find('strong').exists()).toBe(false);
    expect(content.text()).toBe('<b>hi</b> **there**');
  });
});

describe('ChatBuble citations', () => {
  const url = "https://fr.wikipedia.org/wiki/Agence_de_l'eau_(France)";
  const doc = {
    payload: {
      document_title: "Agence de l'eau",
      document_url: url,
      document_corpus: 'wikipedia',
      document_details: { authors: [], publication_date: 1708646400, journal: 'Revue X' },
      slice_content: 'Les agences de l’eau financent des actions de gestion de l’eau.'
    }
  };
  const answer = `Les agences financent la gestion [[Doc 3]](${url}).\n\n**Références**\n- Doc 3 — *Agence de l'eau*. ${url}`;

  it('shows verified citations as numbered chips, without the reference list under the answer', () => {
    const content = mountBubble(answer).find('.chat-bubble-content');
    const chip = content.find('a.cite-chip');
    expect(chip.text()).toBe('3');
    expect(chip.attributes('data-cite-url')).toBe(url);
    expect(content.text()).not.toContain('Références');
    expect(content.text()).not.toContain('Doc 3');
    // an answer without citations is shown as written
    expect(mountBubble('Bonjour ! Comment puis-je aider ?').text()).toContain(
      'Comment puis-je aider'
    );
  });

  it('highlights the matching entry of the source panel, found by the exact url', async () => {
    const panel = document.createElement('div');
    panel.innerHTML = `<div data-source-url="https://other.org/x">other</div><div data-source-url="${url}">match</div>`;
    document.body.appendChild(panel);
    vi.useFakeTimers();
    const wrapper = mountBubble(answer);
    await wrapper.find('a.cite-chip').trigger('click');
    vi.advanceTimersByTime(60);
    const match = panel.querySelector(`[data-source-url="${url}"]`) as HTMLElement;
    expect(match.classList.contains('is-cited')).toBe(true);
    expect(panel.firstElementChild?.classList.contains('is-cited')).toBe(false);
    expect(document.querySelector('.cite-card')).toBeNull();
    vi.useRealTimers();
    panel.remove();
    wrapper.unmount();
  });

  it('opens a source card with the real metadata and passage', async () => {
    const wrapper = mount(ChatBuble, {
      props: {
        message: answer,
        isUSer: false,
        isLast: false,
        shouldDisable: false,
        sources: { [url]: doc } as never
      },
      attachTo: document.body
    });
    await wrapper.find('a.cite-chip').trigger('click');
    const card = document.querySelector('.cite-card');
    expect(card?.querySelector('.cite-card-title')?.textContent?.trim()).toBe("Agence de l'eau");
    expect(card?.querySelector('.cite-card-byline')?.textContent).toContain('2024');
    expect(card?.querySelector('.cite-card-byline')?.textContent).toContain('Revue X');
    expect(card?.querySelector('.cite-card-passage')?.textContent).toContain('financent');
    expect(card?.querySelector('.cite-card-open')?.getAttribute('href')).toBe(url);
    wrapper.unmount();
  });

  it('closes a pinned source card with Escape while the focus is elsewhere', async () => {
    const wrapper = mount(ChatBuble, {
      props: { message: answer, isUSer: false, isLast: false, shouldDisable: false, sources: { [url]: doc } as never },
      attachTo: document.body
    });
    await wrapper.find('a.cite-chip').trigger('click');
    expect(document.querySelector('.cite-card')).not.toBeNull();
    document.body.focus();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await wrapper.vm.$nextTick();
    expect(document.querySelector('.cite-card')).toBeNull();
    wrapper.unmount();
  });

  it('never lets a citation url inject markup', () => {
    const content = mountBubble('x [[Doc 1]](https://e.org/a"onmouseover="alert(1))').find(
      '.chat-bubble-content'
    );
    const chip = content.find('a.cite-chip');
    if (chip.exists()) expect(chip.attributes('onmouseover')).toBeUndefined();
  });
});
