import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { getResearchInvite, postConsents } from '@/api/user';
import { useConsentStore } from '@/features/user/stores/consent';
import {
  RESEARCH_CONSENT_VERSION,
  useResearchInviteStore
} from '@/features/user/stores/researchInvite';
import type { ApiResponse } from '@/types/api';

vi.mock('@/api/user', () => ({ getResearchInvite: vi.fn(), postConsents: vi.fn() }));
vi.mock('@/features/user/utils/auth', () => ({ whenSessionReady: () => Promise.resolve() }));

type Invite = ApiResponse<'/user/research-invites/{code}'>;
const invite = (fields: Partial<Invite>): Invite => ({
  eligible: false,
  answered: false,
  label: 'TEDS 2026-27',
  identity_providers: ['CY-Cergy'],
  reason: null,
  ...fields
});

const RECORDED = {
  research_collection_active: true,
  purposes: { audience: null, replay: null, third_party_content: null, research: null }
} as unknown as ApiResponse<'/user/consents', 'post'>;

const apiError = (status: number, code: string) =>
  Object.assign(new Error('api'), { response: { status, data: { detail: { code } } } });

const keptCode = () => JSON.parse(localStorage.getItem('researchInvite') ?? 'null');

describe('researchInvite store', () => {
  beforeEach(() => {
    localStorage.clear();
    setActivePinia(createPinia());
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.mocked(getResearchInvite).mockReset();
    vi.mocked(postConsents).mockReset();
    vi.restoreAllMocks();
  });

  it('keeps the code of a link, and a new link replaces it', () => {
    const store = useResearchInviteStore();
    store.keep('cy-1');
    store.keep('cy-2');

    expect(keptCode()).toBe('cy-2');
    expect(useResearchInviteStore().code).toBe('cy-2');
  });

  it('checks nothing without a code', async () => {
    await useResearchInviteStore().check();

    expect(getResearchInvite).not.toHaveBeenCalled();
    expect(useResearchInviteStore().status).toBe('idle');
  });

  it('asks an eligible account that has not answered yet', async () => {
    vi.mocked(getResearchInvite).mockResolvedValue(invite({ eligible: true }));
    const store = useResearchInviteStore();
    store.keep('cy-1');

    await store.check();

    expect(getResearchInvite).toHaveBeenCalledWith('cy-1');
    expect(store.status).toBe('asking');
    expect(store.invite?.label).toBe('TEDS 2026-27');
    expect(keptCode()).toBe('cy-1');
  });

  it('checks once when the start-up and the invitation page both ask', async () => {
    vi.mocked(getResearchInvite).mockResolvedValue(invite({ eligible: true }));
    const store = useResearchInviteStore();
    store.keep('cy-1');

    await Promise.all([store.check(), store.check()]);

    expect(getResearchInvite).toHaveBeenCalledTimes(1);
  });

  it('forgets the code of an account that already answered, without asking', async () => {
    vi.mocked(getResearchInvite).mockResolvedValue(invite({ eligible: true, answered: true }));
    const store = useResearchInviteStore();
    store.keep('cy-1');

    await store.check();

    expect(store.status).toBe('done');
    expect(keptCode()).toBeNull();
    expect(store.isEndedNoticeOpen).toBe(false);
  });

  it.each(['STUDY_OVER', 'INVITE_NOT_FOUND'] as const)(
    'forgets the code and says so when the answer is %s',
    async (reason) => {
      vi.mocked(getResearchInvite).mockResolvedValue(invite({ reason, label: null }));
      const store = useResearchInviteStore();
      store.keep('cy-1');

      await store.check();

      expect(store.status).toBe('ended');
      expect(keptCode()).toBeNull();
      expect(store.isEndedNoticeOpen).toBe(true);
      store.closeEndedNotice();
      expect(store.isEndedNoticeOpen).toBe(false);
    }
  );

  // a guest may log in later, an account may log in again with the study's provider
  it.each([
    ['ACCOUNT_REQUIRED', 'loginNeeded'],
    ['WRONG_IDENTITY_PROVIDER', 'wrongProvider']
  ] as const)('keeps the code when the answer is %s', async (reason, status) => {
    vi.mocked(getResearchInvite).mockResolvedValue(invite({ reason }));
    const store = useResearchInviteStore();
    store.keep('cy-1');

    await store.check();

    expect(store.status).toBe(status);
    expect(keptCode()).toBe('cy-1');
  });

  it('keeps the code when the API cannot be reached, and can check again', async () => {
    vi.mocked(getResearchInvite).mockRejectedValue(apiError(500, 'UNKNOWN'));
    const store = useResearchInviteStore();
    store.keep('cy-1');

    await store.check();
    expect(store.status).toBe('error');
    expect(keptCode()).toBe('cy-1');

    vi.mocked(getResearchInvite).mockResolvedValue(invite({ eligible: true }));
    await store.check();
    expect(store.status).toBe('asking');
  });

  describe('the answer', () => {
    const askedStore = async () => {
      vi.mocked(getResearchInvite).mockResolvedValue(invite({ eligible: true }));
      const store = useResearchInviteStore();
      store.keep('cy-1');
      await store.check();
      return store;
    };

    it.each([true, false])(
      'records the choice %s with the code, then forgets it',
      async (granted) => {
        vi.mocked(postConsents).mockResolvedValue({ data: RECORDED } as Awaited<
          ReturnType<typeof postConsents>
        >);
        const store = await askedStore();

        expect(await store.answer(granted)).toBe(true);

        expect(postConsents).toHaveBeenCalledWith({
          choices: [{ purpose: 'research', granted }],
          policy_version: RESEARCH_CONSENT_VERSION,
          source: 'workshop',
          invite_code: 'cy-1'
        });
        expect(store.status).toBe('done');
        expect(keptCode()).toBeNull();
        // the choices page shows the research choice right away
        expect(useConsentStore().recorded).toEqual(RECORDED);
      }
    );

    it('keeps asking when the choice could not be recorded', async () => {
      vi.mocked(postConsents).mockRejectedValue(new Error('Network Error'));
      const store = await askedStore();

      expect(await store.answer(true)).toBe(false);

      expect(store.status).toBe('asking');
      expect(store.hasSendError).toBe(true);
      expect(keptCode()).toBe('cy-1');
    });

    it('forgets the code when the study ended meanwhile', async () => {
      vi.mocked(postConsents).mockRejectedValue(apiError(403, 'STUDY_OVER'));
      const store = await askedStore();

      expect(await store.answer(true)).toBe(false);

      expect(store.status).toBe('ended');
      expect(store.isEndedNoticeOpen).toBe(true);
      expect(keptCode()).toBeNull();
    });

    it('sends nothing without a code', async () => {
      expect(await useResearchInviteStore().answer(true)).toBe(false);
      expect(postConsents).not.toHaveBeenCalled();
    });
  });
});
