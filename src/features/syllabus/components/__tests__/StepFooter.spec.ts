import { beforeEach, describe, expect, it, vi } from 'vitest';
import { mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import StepFooter from '@/features/syllabus/components/StepFooter.vue';
import DraftControl from '@/features/syllabus/components/draft/DraftControl.vue';
import { useCourseStore } from '@/features/syllabus/stores/course';
import { useTutorStore } from '@/features/syllabus/stores/tutor';
import { seedReading } from '@/features/syllabus/__tests__/coursePathFixtures';

vi.mock('@/api/requests', () => ({
  basePostAxios: vi.fn()
}));
vi.mock('@/api/user', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/api/user')>()),
  getGuestQuota: vi.fn()
}));
const auth = vi.hoisted(() => ({ isAuthenticated: false, isGuest: true, askToSignUp: vi.fn() }));
vi.mock('@/features/user/stores/auth', () => ({ useAuthStore: () => auth }));

describe('StepFooter', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    auth.isAuthenticated = false;
  });

  it('holds the main button and says why it waits, if it does', () => {
    const wrapper = mount(StepFooter, {
      props: { hint: 'Add an objective.' },
      slots: { default: '<button data-testid="next">Next</button>' }
    });
    expect(wrapper.find('[data-testid="footer-hint"]').text()).toBe('Add an objective.');
    expect(wrapper.find('[data-testid="next"]').exists()).toBe(true);
    // nothing to keep for a guest
    expect(wrapper.findComponent(DraftControl).exists()).toBe(false);

    expect(mount(StepFooter).find('[data-testid="footer-hint"]').exists()).toBe(false);
  });

  it('shows the save status once a logged-in teacher works on a course read', () => {
    auth.isAuthenticated = true;
    useTutorStore().path = 'existing';
    seedReading();
    useCourseStore().step = 2;
    expect(mount(StepFooter).findComponent(DraftControl).exists()).toBe(true);
  });
});
