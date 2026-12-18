import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import CitationCard from '@/features/chat/components/CitationCard.vue';
import CloseButton from '@/components/CloseButton.vue';
import { useMetricsStore } from '@/stores/metrics';
import { useChatStore } from '@/features/chat/stores/chat';
import type { SourceCard } from '@/utils/citations';

const CARD: SourceCard = {
  title: "Agence de l'eau",
  byline: 'Ada · 2024 · Revue X',
  url: 'https://a.org',
  passage: 'Water agencies fund water management.',
  documentId: 'doc-1'
};

const mountCard = (card: SourceCard = CARD) =>
  mount(CitationCard, { props: { card, top: 10, left: 20 }, attachTo: document.body });

const cardElement = () => document.querySelector<HTMLElement>('[data-testid="citation-card"]');

describe('CitationCard', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
  });

  afterEach(() => {
    document.body.innerHTML = '';
    localStorage.clear();
  });

  it('shows the source under its chip, named by its title', () => {
    mountCard();
    const card = cardElement()!;
    const title = card.querySelector('.citation-card__title')!;
    expect(card.style.top).toBe('10px');
    expect(card.getAttribute('aria-labelledby')).toBe(title.id);
    expect(title.textContent?.trim()).toBe("Agence de l'eau");
    expect(card.querySelector('.citation-card__byline')?.textContent).toBe('Ada · 2024 · Revue X');
    expect(card.querySelector('.citation-card__passage')?.textContent).toContain('agencies');
    expect(card.querySelector('.citation-card__open')?.getAttribute('href')).toBe('https://a.org');
  });

  it('records an opened source with the id of the last answer and the thread', () => {
    localStorage.setItem('chatThreadId', 'thread-1');
    useChatStore().lastMessageId = 'message-1';
    mountCard();
    const record = vi.spyOn(useMetricsStore(), 'recordClickedDocument').mockResolvedValue();
    const link = cardElement()!.querySelector<HTMLElement>('.citation-card__open')!;
    // jsdom does not navigate
    link.addEventListener('click', (event) => event.preventDefault());
    link.click();
    expect(record).toHaveBeenCalledWith('doc-1', 'message-1', 'thread-1');
  });

  it('records a source opened with a middle click', () => {
    useChatStore().lastMessageId = 'message-1';
    mountCard();
    const record = vi.spyOn(useMetricsStore(), 'recordClickedDocument').mockResolvedValue();
    const title = cardElement()!.querySelector<HTMLElement>('.citation-card__title')!;
    title.dispatchEvent(new MouseEvent('auxclick', { button: 1, bubbles: true }));
    expect(record).toHaveBeenCalledWith('doc-1', 'message-1', null);
  });

  it('closes with its button, Escape or a scroll of the page', async () => {
    const wrapper = mountCard();
    await wrapper.findComponent(CloseButton).trigger('click');
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    document.body.dispatchEvent(new Event('scroll'));
    expect(wrapper.emitted('close')).toHaveLength(3);
  });

  it('stays open while its own passage scrolls', () => {
    const wrapper = mountCard();
    cardElement()!.querySelector('.citation-card__passage')!.dispatchEvent(new Event('scroll'));
    expect(wrapper.emitted('close')).toBeUndefined();
  });

  it('has no link without a web url', () => {
    mountCard({ ...CARD, url: '' });
    expect(cardElement()!.querySelector('.citation-card__title')?.hasAttribute('href')).toBe(false);
    expect(cardElement()!.querySelector('.citation-card__open')).toBeNull();
  });
});
