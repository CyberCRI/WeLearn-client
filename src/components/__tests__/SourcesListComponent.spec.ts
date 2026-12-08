import { describe, it, expect, beforeEach } from 'vitest';
import { mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import SourcesListComponent from '@/components/SourcesListComponent.vue';
import type { Document } from '@/types';

const mountList = (props: { sourcesList: Document[]; isLoadingSources?: boolean }) =>
  mount(SourcesListComponent, {
    props: { isSourcesError: false, isFetchingSources: false, cardType: 'simple', ...props },
    global: { stubs: { SimpleCard: true, Card: true } }
  });

describe('SourcesListComponent', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
  });

  it('says the sources of a chat opened again are loading', () => {
    const wrapper = mountList({ sourcesList: [], isLoadingSources: true });

    expect(wrapper.find('[data-testid="sources-loading"]').text()).toContain('sourcesList.loading');
  });

  it('says nothing about loading otherwise', () => {
    expect(mountList({ sourcesList: [] }).find('[data-testid="sources-loading"]').exists()).toBe(
      false
    );
  });
});
