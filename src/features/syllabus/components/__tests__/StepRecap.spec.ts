import { describe, expect, it } from 'vitest';
import { mount } from '@vue/test-utils';
import StepRecap from '@/features/syllabus/components/StepRecap.vue';

describe('StepRecap', () => {
  it('folds a step into its name and details, with a way back into it', async () => {
    const wrapper = mount(StepRecap, { props: { label: 'Check', details: 'Ecology · 2 topics' } });
    expect(wrapper.find('.recap-label').text()).toBe('Check');
    expect(wrapper.find('.recap-text').text()).toBe('Ecology · 2 topics');
    expect(wrapper.find('[data-testid="recap-edit"]').text()).toBe('tutor.edit');
    await wrapper.find('[data-testid="recap-edit"]').trigger('click');
    expect(wrapper.emitted('edit')).toHaveLength(1);
  });

  it('offers to fold the step back when it is open, with an extra link', () => {
    const wrapper = mount(StepRecap, {
      props: { label: 'Course', isOpen: true },
      slots: { default: '<a href="#" data-testid="extra">file</a>' }
    });
    expect(wrapper.find('.recap').classes()).toContain('open');
    expect(wrapper.find('[data-testid="recap-edit"]').text()).toBe('tutor.collapse');
    expect(wrapper.find('[data-testid="extra"]').exists()).toBe(true);
  });
});
