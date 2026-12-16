import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ref } from 'vue';
import { mount, RouterLinkStub } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import FooterComponent from '../FooterComponent.vue';
import type { Environment } from '@/types';
import { turnFeatureOff } from '@/__tests__/turnFeatureOff';

const isAuthenticated = ref(false);

vi.mock('@/features/user/composables/useAuth', () => ({
  useAuth: () => ({ isAuthenticated })
}));

const env = vi.hoisted(() => ({ name: 'dev' as Environment }));

// the analytics feature flag is on in dev only
vi.mock('@/utils/env', () => ({
  ENVIRONMENTS: ['dev', 'staging', 'test', 'prod'],
  get ENVIRONMENT_NAME() {
    return env.name;
  }
}));

const mountFooter = () =>
  mount(FooterComponent, { global: { stubs: { RouterLink: RouterLinkStub } } });

describe('FooterComponent', () => {
  beforeEach(() => {
    env.name = 'dev';
    setActivePinia(createPinia());
    isAuthenticated.value = false;
  });

  it('links to the privacy choices when logged out', () => {
    const wrapper = mountFooter();
    const link = wrapper
      .findAllComponents(RouterLinkStub)
      .find((component) => component.attributes('data-testid') === 'consent-settings');
    expect(link?.props('to')).toBe('/mes-choix');
  });

  it('hides the privacy choices when logged in, they live in the profile', () => {
    isAuthenticated.value = true;
    const wrapper = mountFooter();
    expect(wrapper.find('[data-testid="consent-settings"]').exists()).toBe(false);
  });

  it('hides the privacy choices when the analytics feature is off', () => {
    turnFeatureOff('analytics');
    const wrapper = mountFooter();
    expect(wrapper.find('[data-testid="consent-settings"]').exists()).toBe(false);
  });
});
