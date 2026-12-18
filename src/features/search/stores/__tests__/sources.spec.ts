import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { useSourcesStore } from '../sources';
import { baseGetAxios } from '@/api/requests';
import { exportBibliography } from '@/api/bibliography';
import type { Corpus, Document } from '@/types';
import { track } from '@/utils/analytics';

vi.mock('@/api/requests', () => ({
  baseGetAxios: vi.fn()
}));
vi.mock('@/api/bibliography', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/api/bibliography')>()),
  exportBibliography: vi.fn()
}));

vi.mock('@/utils/analytics', () => ({ track: vi.fn() }));

const auth = vi.hoisted(() => ({ isGuest: false, askToSignUp: vi.fn() }));
vi.mock('@/features/user/stores/auth', () => ({ useAuthStore: () => auth }));

const corpus = (name: string, category: string | null) => ({ name, category }) as Corpus;
const doc = (id: string) => ({ payload: { document_id: id } }) as Document;
// a server error is not tried again, unlike a request refused with no response
const serverError = () => Object.assign(new Error('status 500'), { response: { status: 500 } });

describe('sources store', () => {
  beforeEach(() => {
    auth.isGuest = false;
    localStorage.clear();
    setActivePinia(createPinia());
  });

  afterEach(() => {
    vi.resetAllMocks();
    vi.restoreAllMocks();
  });

  describe('getSourcesList', () => {
    it('groups the corpora by category, sorted by name', async () => {
      vi.mocked(baseGetAxios).mockResolvedValue([
        corpus('openalex', 'research'),
        corpus('bmj-open', 'research'),
        corpus('ted', 'video'),
        corpus('misc', null)
      ]);
      const store = useSourcesStore();

      const result = await store.getSourcesList();

      expect(baseGetAxios).toHaveBeenCalledWith('/search/collections');
      expect(result).toEqual({
        research: [corpus('bmj-open', 'research'), corpus('openalex', 'research')],
        video: [corpus('ted', 'video')],
        null: [corpus('misc', null)]
      });
      expect(store.sourcesList).toEqual(result);
      expect(store.sourceCategoryMap).toEqual({
        'bmj-open': 'research',
        openalex: 'research',
        ted: 'video',
        misc: 'null'
      });
    });

    it('fetches the corpora only once', async () => {
      vi.mocked(baseGetAxios).mockResolvedValue([corpus('ted', 'video')]);
      const store = useSourcesStore();

      await store.getSourcesList();
      await store.getSourcesList();

      expect(baseGetAxios).toHaveBeenCalledOnce();
    });

    it('rethrows a request error', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {});
      vi.mocked(baseGetAxios).mockRejectedValue(serverError());

      await expect(useSourcesStore().getSourcesList()).rejects.toThrow('status 500');
    });

    // the burst of calls after a login goes over the api's rate limit: refused without cors
    // headers, with no response to read
    it('tries once more when the request is refused', async () => {
      vi.useFakeTimers();
      try {
        vi.mocked(baseGetAxios)
          .mockRejectedValueOnce(new Error('Network Error'))
          .mockResolvedValue([corpus('ted', 'video')]);
        const store = useSourcesStore();

        const loading = store.getSourcesList();
        await vi.runAllTimersAsync();
        await loading;

        expect(baseGetAxios).toHaveBeenCalledTimes(2);
        expect(store.sourcesList).toEqual({ video: [corpus('ted', 'video')] });
      } finally {
        vi.useRealTimers();
      }
    });
  });

  describe('getInfoPerCorpus', () => {
    it('stores the info and adds up the documents', async () => {
      const info = [
        { corpus: 'ted', qty_in_qdrant: 10 },
        { corpus: 'openalex', qty_in_qdrant: 32 }
      ];
      vi.mocked(baseGetAxios).mockResolvedValue(info);
      const store = useSourcesStore();

      await store.getInfoPerCorpus();
      await store.getInfoPerCorpus();

      expect(baseGetAxios).toHaveBeenCalledOnce();
      expect(baseGetAxios).toHaveBeenCalledWith('/metric/nb_docs_info_per_corpus');
      expect(store.infoPerCorpus).toEqual(info);
      expect(store.totalInQdrant).toBe(42);
    });

    it('keeps an empty list when the request fails', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {});
      vi.mocked(baseGetAxios).mockRejectedValue(serverError());
      const store = useSourcesStore();

      await store.getInfoPerCorpus();

      expect(store.infoPerCorpus).toEqual([]);
      expect(store.totalInQdrant).toBe(0);
    });

    it('keeps the last total seen when a later request fails', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {});
      vi.mocked(baseGetAxios).mockResolvedValue([{ corpus: 'ted', qty_in_qdrant: 7 }]);
      await useSourcesStore().getInfoPerCorpus();

      setActivePinia(createPinia());
      vi.mocked(baseGetAxios).mockRejectedValue(serverError());
      const store = useSourcesStore();
      await store.getInfoPerCorpus();

      expect(store.totalInQdrant).toBe(7);
    });
  });

  describe('handleBibliographyExport', () => {
    beforeEach(() => {
      // jsdom does not implement object urls
      window.URL.createObjectURL = vi.fn(() => 'blob:export');
      window.URL.revokeObjectURL = vi.fn();
    });

    it('exports each document once and downloads the file', async () => {
      const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
      vi.mocked(exportBibliography).mockResolvedValue({
        data: 'TY  - JOUR',
        headers: { 'content-type': 'application/x-research-info-systems' }
      } as unknown as Awaited<ReturnType<typeof exportBibliography>>);
      const store = useSourcesStore();

      await store.handleBibliographyExport([doc('doc-1'), doc('doc-2'), doc('doc-1')]);

      expect(exportBibliography).toHaveBeenCalledWith(['doc-1', 'doc-2']);
      expect(window.URL.createObjectURL).toHaveBeenCalledWith(expect.any(Blob));
      expect(click).toHaveBeenCalledOnce();
      expect(window.URL.revokeObjectURL).toHaveBeenCalledWith('blob:export');
      expect(store.isExportingBibliography).toBe(false);
      expect(track).toHaveBeenCalledWith('Bibliography Exported', { count: 2 });
    });

    it('asks a guest to sign up instead of exporting', async () => {
      auth.isGuest = true;

      await useSourcesStore().handleBibliographyExport([doc('doc-1')]);

      expect(auth.askToSignUp).toHaveBeenCalledWith('bibliography');
      expect(exportBibliography).not.toHaveBeenCalled();
    });

    it('does nothing without document ids', async () => {
      await useSourcesStore().handleBibliographyExport([doc('')]);

      expect(exportBibliography).not.toHaveBeenCalled();
    });

    it('does not start a second export while one is running', async () => {
      const store = useSourcesStore();
      store.isExportingBibliography = true;

      await store.handleBibliographyExport([doc('doc-1')]);

      expect(exportBibliography).not.toHaveBeenCalled();
    });

    it('asks to sign up when the API requires an account', async () => {
      vi.mocked(exportBibliography).mockRejectedValue({
        response: {
          status: 401,
          data: { detail: { code: 'ACCOUNT_REQUIRED', message: 'An account is required' } }
        }
      });
      const store = useSourcesStore();

      await store.handleBibliographyExport([doc('doc-1')]);

      expect(auth.askToSignUp).toHaveBeenCalledWith('bibliography');
      expect(store.isExportingBibliography).toBe(false);
      expect(window.URL.createObjectURL).not.toHaveBeenCalled();
    });

    it('ends the export when the request fails', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {});
      vi.mocked(exportBibliography).mockRejectedValue(new Error('Network Error'));
      const store = useSourcesStore();

      await store.handleBibliographyExport([doc('doc-1')]);

      expect(store.isExportingBibliography).toBe(false);
      expect(window.URL.createObjectURL).not.toHaveBeenCalled();
    });
  });
});
