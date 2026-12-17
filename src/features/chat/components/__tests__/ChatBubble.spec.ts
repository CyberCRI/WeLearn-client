import { describe, expect, it } from 'vitest';
import { mount } from '@vue/test-utils';
import ChatBubble from '@/features/chat/components/ChatBubble.vue';

const mountBubble = (message: string, isUSer = false, citationsRemoved?: number) =>
  mount(ChatBubble, {
    props: { message, isUSer, isLast: false, shouldDisable: false, citationsRemoved }
  });

describe('ChatBubble', () => {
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

  it('says under an answer that references were removed from it', () => {
    const notice = mountBubble('An answer', false, 2).find(
      '[data-testid="citations-removed-notice"]'
    );
    expect(notice.text()).toBe('citationsRemoved');
  });

  it('says nothing when no reference was removed', () => {
    for (const count of [undefined, 0]) {
      const wrapper = mountBubble('An answer', false, count);
      expect(wrapper.find('[data-testid="citations-removed-notice"]').exists()).toBe(false);
    }
  });
});

describe('ChatBubble citations', () => {
  const URL = "https://fr.wikipedia.org/wiki/Agence_de_l'eau_(France)";
  const answer = `Water agencies fund it [[Doc 3]](${URL}).`;

  it('shows a citation as a numbered chip', () => {
    const chip = mountBubble(answer).find('a.cite-chip');
    expect(chip.text()).toBe('3');
    expect(chip.attributes('data-cite-url')).toBe(URL);
    expect(chip.attributes('aria-label')).toBe('Source 3');
  });

  it('asks the chat to preview the source on hover or focus, and to drop it after', async () => {
    const wrapper = mountBubble(answer);
    const chip = wrapper.find('a.cite-chip');
    await chip.trigger('mouseover');
    await chip.trigger('focusin');
    expect(wrapper.emitted('citePreview')?.map(([url]) => url)).toEqual([URL, URL]);
    await chip.trigger('mouseout');
    expect(wrapper.emitted('citeLeave')).toHaveLength(1);
    // the rest of the answer asks nothing
    await wrapper.find('.chat-bubble-content').trigger('mouseover');
    expect(wrapper.emitted('citePreview')).toHaveLength(2);
  });

  it('asks the chat to show the source on a click, but lets a ctrl-click open a new tab', async () => {
    const wrapper = mountBubble(answer);
    const chip = wrapper.find('a.cite-chip');
    await chip.trigger('click', { ctrlKey: true });
    expect(wrapper.emitted('citeOpen')).toBeUndefined();
    await chip.trigger('click');
    expect(wrapper.emitted('citeOpen')?.[0][0]).toBe(URL);
  });

  it('tells the chat a source was opened by a ctrl-click or a middle click on its chip', async () => {
    const wrapper = mountBubble(answer);
    const chip = wrapper.find('a.cite-chip');
    await chip.trigger('click');
    expect(wrapper.emitted('sourceOpen')).toBeUndefined();

    await chip.trigger('click', { ctrlKey: true });
    await chip.trigger('click', { metaKey: true });
    await chip.trigger('auxclick', { button: 1 });
    expect(wrapper.emitted('sourceOpen')?.map(([url]) => url)).toEqual([URL, URL, URL]);

    // a right click only opens the menu
    await chip.trigger('auxclick', { button: 2 });
    expect(wrapper.emitted('sourceOpen')).toHaveLength(3);
  });

  it('tells the chat a link of the answer was opened', async () => {
    const wrapper = mountBubble('See [paper](https://example.org) and **this**.');
    const link = wrapper.find('.chat-bubble-content a');
    await link.trigger('click');
    await link.trigger('auxclick', { button: 1 });
    expect(wrapper.emitted('sourceOpen')?.map(([url]) => url)).toEqual([
      'https://example.org',
      'https://example.org'
    ]);
    expect(wrapper.emitted('citeOpen')).toBeUndefined();

    // the rest of the answer opens nothing
    await wrapper.find('.chat-bubble-content strong').trigger('click');
    expect(wrapper.emitted('sourceOpen')).toHaveLength(2);
  });

  it('leaves the citations of a user message as typed', () => {
    expect(mountBubble(answer, true).find('a.cite-chip').exists()).toBe(false);
  });
});
