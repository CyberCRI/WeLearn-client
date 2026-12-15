import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { flushPromises } from '@vue/test-utils';
import router from '../index';
import keycloak from '@/utils/keycloak';
import { useAuthStore } from '@/features/user/stores/auth';

const flags = vi.hoisted(() => ({ hasAuth: false, disabled: [] as string[] }));

vi.mock('@/stores/featureFlip', () => ({
  useFeatureFlipStore: () => ({
    isFeatureEnabled: (feature: string) =>
      feature === 'auth' ? flags.hasAuth : !flags.disabled.includes(feature)
  })
}));

vi.mock('@/utils/keycloak', () => ({
  default: { login: vi.fn(), logout: vi.fn(), updateToken: vi.fn() }
}));

describe('router', () => {
  // the router is a singleton: start each test from a neutral page, so that navigating to the
  // tested route really runs the guards
  beforeEach(async () => {
    flags.hasAuth = false;
    flags.disabled = [];
    setActivePinia(createPinia());
    await router.push('/about');
    // fresh auth store, so shouldAuthenticate is computed with the flags of the test
    setActivePinia(createPinia());
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  // reached from the keycloak login: no header nor nav bar (App.vue)
  it.each(['/register', '/request-university'])('hides the header and nav on %s', async (path) => {
    await router.push(path);

    expect(router.currentRoute.value.meta.hideTemplate).toBe(true);
  });

  it('keeps the header and nav on the other pages', async () => {
    await router.push('/q-and-a');

    expect(router.currentRoute.value.meta.hideTemplate).toBeUndefined();
  });

  it('redirects / to the chat', async () => {
    await router.push('/');

    expect(router.currentRoute.value.name).toBe('q-and-a');
  });

  it('shows the not found page for an unknown path', async () => {
    await router.push('/nowhere');

    expect(router.currentRoute.value.name).toBe('NotFound');
  });

  it.each(['terms', 'profile', 'about'])('lazy loads the %s page', async (name) => {
    // the original record: vue-router swaps the loader for the component once it is resolved
    const route = router.options.routes.find((r) => r.name === name)!;
    const load = route.component as () => Promise<{ default: unknown }>;

    const module = await load();

    expect(module.default).toBeTruthy();
  });

  describe('feature flips', () => {
    it('sends a disabled page back to the chat', async () => {
      flags.disabled = ['tutor'];

      await router.push('/tutor');

      expect(router.currentRoute.value.name).toBe('q-and-a');
    });

    it('opens the hidden features page only where it is on, and never falls back to it', async () => {
      await router.push('/features');
      expect(router.currentRoute.value.name).toBe('features');

      flags.disabled = ['featuresPage'];
      await router.push('/about');
      await router.push('/features');
      expect(router.currentRoute.value.name).toBe('q-and-a');

      flags.disabled = ['chat', 'search', 'bookmarks', 'tutor', 'learn', 'about'];
      await router.push('/tutor');
      expect(router.currentRoute.value.name).not.toBe('features');
    });

    it('falls back to the first enabled page when the chat is disabled', async () => {
      flags.disabled = ['chat'];

      await router.push('/');

      expect(router.currentRoute.value.name).toBe('search-sdg');
    });

    it('cancels the navigation when no page is enabled', async () => {
      flags.disabled = ['chat', 'search', 'bookmarks', 'tutor', 'learn', 'about'];

      await router.push('/tutor');

      expect(router.currentRoute.value.name).toBe('about');
    });

    it('neither asks for a login nor prompts a signup on a disabled page', async () => {
      flags.hasAuth = true;
      flags.disabled = ['bookmarks'];
      const authStore = useAuthStore();
      authStore.isLoading = false;

      await router.push('/bookmarks');

      // the fallback, the chat, is open to guests
      expect(router.currentRoute.value.name).toBe('q-and-a');
      expect(keycloak.login).not.toHaveBeenCalled();
      expect(authStore.signupPromptReason).toBeNull();
    });
  });

  describe('where auth is off', () => {
    it('lets protected routes through without login', async () => {
      await router.push('/bookmarks');

      expect(router.currentRoute.value.name).toBe('bookmarks');
      expect(keycloak.login).not.toHaveBeenCalled();
    });

    it('sends /login to the home page without a keycloak login', async () => {
      await router.push('/login');

      expect(router.currentRoute.value.name).toBe('q-and-a');
      expect(keycloak.login).not.toHaveBeenCalled();
    });

    it('sends the profile page back to the home page', async () => {
      await router.push('/profile');

      expect(router.currentRoute.value.name).toBe('q-and-a');
    });
  });

  describe('where auth is on', () => {
    beforeEach(() => {
      flags.hasAuth = true;
    });

    it('asks a logged out user to log in on a protected route', async () => {
      const authStore = useAuthStore();
      authStore.isLoading = false;

      await router.push('/profile');

      expect(router.currentRoute.value.name).not.toBe('profile');
      expect(keycloak.login).toHaveBeenCalledWith(
        expect.objectContaining({ redirectUri: `${window.location.origin}/profile` })
      );
    });

    it.each(['/q-and-a', '/search', '/tutor', '/learn', '/learn/foundations', '/terms'])(
      'lets a guest open %s',
      async (path) => {
        const authStore = useAuthStore();
        authStore.isLoading = false;

        await router.push(path);

        expect(router.currentRoute.value.path).toBe(path);
        expect(keycloak.login).not.toHaveBeenCalled();
        expect(authStore.signupPromptReason).toBeNull();
      }
    );

    it('shows a guest the signup prompt on the bookmarks page and stays put', async () => {
      const authStore = useAuthStore();
      authStore.isLoading = false;

      await router.push('/bookmarks');

      expect(router.currentRoute.value.name).toBe('about');
      expect(authStore.signupPromptReason).toBe('bookmarks');
      expect(keycloak.login).not.toHaveBeenCalled();
    });

    it('lets a logged out user open a public route', async () => {
      useAuthStore().isLoading = false;

      await router.push('/register');

      expect(router.currentRoute.value.name).toBe('register');
      expect(keycloak.login).not.toHaveBeenCalled();
    });

    it('lets a logged out user open the university request page', async () => {
      useAuthStore().isLoading = false;

      await router.push('/request-university');

      expect(router.currentRoute.value.name).toBe('requestUniversity');
      expect(keycloak.login).not.toHaveBeenCalled();
    });

    it('sends a logged out user from /login straight to the keycloak login', async () => {
      useAuthStore().isLoading = false;

      await router.push('/login');

      expect(router.currentRoute.value.name).toBe('about');
      expect(keycloak.login).toHaveBeenCalledWith(
        expect.objectContaining({ redirectUri: `${window.location.origin}/` })
      );
    });

    it('sends a logged in user from /login to the home page', async () => {
      const authStore = useAuthStore();
      authStore.isLoading = false;
      authStore.isAuthenticated = true;

      await router.push('/login');

      expect(router.currentRoute.value.name).toBe('q-and-a');
      expect(keycloak.login).not.toHaveBeenCalled();
    });

    it('lets a logged in user through and opens the profile page', async () => {
      const authStore = useAuthStore();
      authStore.isLoading = false;
      authStore.isAuthenticated = true;

      await router.push('/profile');

      expect(router.currentRoute.value.name).toBe('profile');
      expect(keycloak.login).not.toHaveBeenCalled();
    });

    it('waits for keycloak to finish loading before deciding', async () => {
      const authStore = useAuthStore();
      authStore.isLoading = true;

      const navigation = router.push('/bookmarks');
      // let the guard start and subscribe to the store
      await flushPromises();
      expect(router.currentRoute.value.name).toBe('about');
      expect(keycloak.login).not.toHaveBeenCalled();

      authStore.isAuthenticated = true;
      authStore.isLoading = false;
      await navigation;

      expect(router.currentRoute.value.name).toBe('bookmarks');
    });
  });

  // last: the carried-over query sticks to every later navigation
  describe('query params', () => {
    it('carries the previous query over when the next route has none', async () => {
      await router.push('/search?lang=en');
      await router.push('/bookmarks');

      expect(router.currentRoute.value.name).toBe('bookmarks');
      expect(router.currentRoute.value.query).toEqual({ lang: 'en' });
    });

    it('keeps the query of the next route when it has one', async () => {
      await router.push('/search?lang=en');
      await router.push('/bookmarks?lang=fr');

      expect(router.currentRoute.value.query).toEqual({ lang: 'fr' });
    });

    it('sends the old micro-learning url to the discipline module, with its params', async () => {
      await router.push('/microlearning?disc=history&lang=en');

      expect(router.currentRoute.value.path).toBe('/learn/discipline');
      expect(router.currentRoute.value.query).toEqual({ disc: 'history', lang: 'en' });
    });

    it('sends a learn module that is off back to the hub', async () => {
      flags.disabled = ['learnFoundations', 'learnFrameworks'];

      await router.push('/learn/foundations');
      expect(router.currentRoute.value.path).toBe('/learn');

      await router.push('/learn/discipline');
      expect(router.currentRoute.value.path).toBe('/learn/discipline');
    });

    it('sends the discipline module back to the hub when it is off', async () => {
      flags.disabled = ['learnDiscipline'];

      await router.push('/microlearning');

      expect(router.currentRoute.value.path).toBe('/learn');
    });

    it('lets an unknown module id through to its not-found page', async () => {
      flags.disabled = ['learnFoundations', 'learnFrameworks', 'learnDiscipline'];

      await router.push('/learn/unknown');

      expect(router.currentRoute.value.path).toBe('/learn/unknown');
    });

    it('keeps the module id when carrying app-wide params', async () => {
      await router.push('/search?lang=en');
      await router.push('/learn/frameworks');

      expect(router.currentRoute.value.path).toBe('/learn/frameworks');
      expect(router.currentRoute.value.query).toEqual({ lang: 'en' });
    });

    it('leaves page-only params behind and carries only app-wide ones', async () => {
      await router.push('/learn/discipline?disc=history&screen=complete&lang=en');
      await router.push('/q-and-a');

      expect(router.currentRoute.value.query).toEqual({ lang: 'en' });
    });
  });
});
