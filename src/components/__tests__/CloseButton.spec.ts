import { describe, expect, it } from 'vitest';
import { mount } from '@vue/test-utils';
import CloseButton from '@/components/CloseButton.vue';

describe('CloseButton', () => {
  it('is a button named "close" by default', () => {
    const button = mount(CloseButton).get('button');

    expect(button.attributes('type')).toBe('button');
    expect(button.attributes('aria-label')).toBe('close');
  });

  it('takes a more precise name', () => {
    const wrapper = mount(CloseButton, { props: { label: 'chatHistory.close' } });

    expect(wrapper.get('button').attributes('aria-label')).toBe('chatHistory.close');
  });

  it('passes its clicks on', async () => {
    const wrapper = mount(CloseButton);

    await wrapper.trigger('click');

    expect(wrapper.emitted('click')).toHaveLength(1);
  });
});
