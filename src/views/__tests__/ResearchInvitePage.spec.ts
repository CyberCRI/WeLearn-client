import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import ResearchInvitePage from '../ResearchInvitePage.vue';
import { useAuthStore } from '@/features/user/stores/auth';
import {
  useResearchInviteStore,
  type ResearchInviteStatus
} from '@/features/user/stores/researchInvite';

const routing = vi.hoisted(() => ({ replace: vi.fn() }));

vi.mock('vue-router', () => ({
  useRoute: () => ({ params: { code: 'cy-teds-2627' } }),
  useRouter: () => ({ replace: routing.replace })
}));

// the page as the store leaves it after its check
const mountWith = (status: ResearchInviteStatus, providers: string[] = ['CY-Cergy']) => {
  const store = useResearchInviteStore();
  vi.spyOn(store, 'check').mockImplementation(async () => {
    store.invite = {
      eligible: status === 'asking',
      answered: false,
      label: 'TEDS 2026-27',
      identity_providers: providers,
      reason: null
    };
    store.status = status;
  });
  return { store, wrapper: mount(ResearchInvitePage) };
};

describe('ResearchInvitePage', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    localStorage.clear();
  });

  afterEach(() => {
    routing.replace.mockReset();
    vi.restoreAllMocks();
  });

  it('keeps the code of the link and checks it', async () => {
    const { store } = mountWith('asking');
    await flushPromises();

    expect(store.code).toBe('cy-teds-2627');
    expect(JSON.parse(localStorage.getItem('researchInvite')!)).toBe('cy-teds-2627');
    expect(store.check).toHaveBeenCalled();
  });

  it('shows a loading state while it checks', () => {
    const store = useResearchInviteStore();
    vi.spyOn(store, 'check').mockReturnValue(new Promise(() => {}));
    const wrapper = mount(ResearchInvitePage);

    expect(wrapper.findComponent({ name: 'LoadingComponent' }).exists()).toBe(true);
  });

  it("asks a guest to log in, straight through the study's identity provider", async () => {
    const login = vi.spyOn(useAuthStore(), 'login').mockImplementation(() => {});
    const { wrapper } = mountWith('loginNeeded');
    await flushPromises();

    expect(wrapper.text()).toContain('researchInvite.page.group');
    await wrapper.get('[data-testid="research-invite-login"]').trigger('click');

    expect(login).toHaveBeenCalledWith(window.location.href, 'CY-Cergy');
  });

  it('lets keycloak list the logins when the study allows several', async () => {
    const login = vi.spyOn(useAuthStore(), 'login').mockImplementation(() => {});
    const { wrapper } = mountWith('loginNeeded', ['CY-Cergy', 'google']);
    await flushPromises();

    await wrapper.get('[data-testid="research-invite-login"]').trigger('click');

    expect(login).toHaveBeenCalledWith(window.location.href, undefined);
  });

  it('asks an account of another provider to log out, back to the link', async () => {
    const logout = vi.spyOn(useAuthStore(), 'logout').mockResolvedValue();
    const { wrapper } = mountWith('wrongProvider');
    await flushPromises();

    expect(wrapper.find('[data-testid="research-invite-wrong-provider"]').exists()).toBe(true);
    await wrapper.get('[data-testid="research-invite-logout"]').trigger('click');

    expect(logout).toHaveBeenCalledWith({ redirectUri: window.location.href });
  });

  it('points to the consent window while it is open', async () => {
    const { wrapper } = mountWith('asking');
    await flushPromises();

    expect(wrapper.text()).toContain('researchInvite.page.asking');
  });

  it('offers to check again when the API could not answer', async () => {
    const { store, wrapper } = mountWith('error');
    await flushPromises();

    await wrapper.get('[data-testid="research-invite-retry"]').trigger('click');

    expect(store.check).toHaveBeenCalledTimes(2);
  });

  it.each(['done', 'ended'] as const)('goes to the app once the study is %s', async (status) => {
    mountWith(status);
    await flushPromises();

    expect(routing.replace).toHaveBeenCalledWith('/');
  });
});
