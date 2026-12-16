import axios from 'axios';
import http, { onSessionEnd } from '../http';
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  baseDeleteAxios,
  baseGetAxios,
  basePostAxios,
  fetchStream,
  StreamResponseError
} from '@/api/requests';
import { deleteAllChatThreads, deleteChatThread, getChatThreadDocs } from '@/api/chat';
import { getSDGsFromQuery, getSearch } from '@/api/search';
import {
  deleteAllBookmarks,
  deleteBookmark,
  getBookmarks,
  getEnvironmentalImpact,
  postBookmark
} from '@/api/user';
import { exportBibliography } from '@/api/bibliography';

const keycloakMock = vi.hoisted(() => ({
  authenticated: false as boolean,
  token: 'token-1',
  updateToken: vi.fn(async () => true)
}));
const { logout } = vi.hoisted(() => ({ logout: vi.fn() }));

vi.mock('@/utils/keycloak', () => ({ default: keycloakMock }));

onSessionEnd(logout);

const mockResolved = {
  status: 200
};

describe('fetch', () => {
  afterAll(() => {
    vi.clearAllMocks();
  });
  describe('postApi', () => {
    describe('success', () => {
      beforeEach(() => {
        vi.spyOn(http, 'post').mockResolvedValue(mockResolved);
      });

      it('should call axios.post', async () => {
        await basePostAxios('/endpoint');
        expect(http.post).toHaveBeenCalledTimes(1);
        expect(http.post).toHaveBeenCalledWith(`/endpoint`, {}, undefined);
      });

      it('should call axios.post with filter', async () => {
        await basePostAxios('/endpoint', { filter: 'i am a filter' });

        expect(http.post).toHaveBeenCalledWith(
          `/endpoint`,
          {
            filter: 'i am a filter'
          },
          undefined
        );
      });
    });

    describe('error', () => {
      beforeEach(() => {
        vi.spyOn(http, 'post').mockRejectedValue(new Error('Error fetching data'));
        vi.spyOn(console, 'error').mockImplementation(() => {});
      });

      it('should throw an error', async () => {
        await expect(basePostAxios('/endpoint')).rejects.toThrow('Error fetching data');
      });
    });
  });

  describe('getApi', () => {
    describe('success', () => {
      beforeEach(() => {
        vi.spyOn(http, 'get').mockResolvedValue(mockResolved);
      });
      it('should call window.fetch', async () => {
        await baseGetAxios('/endpoint');
        expect(http.get).toHaveBeenCalledTimes(1);
        expect(http.get).toHaveBeenCalledWith(`/endpoint`);
      });
    });

    describe('error', () => {
      beforeEach(() => {
        vi.spyOn(http, 'get').mockRejectedValue(new Error('Error fetching data'));
      });

      it('should throw an error', async () => {
        await expect(baseGetAxios('/endpoint')).rejects.toThrow('Error fetching data');
      });
    });
  });

  describe('exportBibliography', () => {
    beforeEach(() => {
      vi.spyOn(http, 'post').mockResolvedValue(mockResolved);
    });

    it('should send documents_ids to the bibliography endpoint', async () => {
      const documentsIds = [
        'a4a8911f-007f-4353-a362-a25b6673f738',
        'a4eeeba0-a965-4edf-8fe7-ee4c7fa01338'
      ];

      await exportBibliography(documentsIds);

      expect(http.post).toHaveBeenCalledWith(
        `/bibliography/export_bibliography`,
        { documents_ids: documentsIds },
        {
          responseType: 'blob'
        }
      );
    });

    it('should throw when documentsIds is empty', async () => {
      await expect(exportBibliography([])).rejects.toThrow('No document ids provided');
    });
  });
});

describe('fetch helpers', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('getEnvironmentalImpact', () => {
    it('uses the typed account endpoint and forwards cancellation', async () => {
      const impact = {
        status: 'recorded_usage',
        coverage: null,
        totals: null,
        freshness: 'fresh',
        partial: false
      } as const;
      vi.spyOn(http, 'get').mockResolvedValue({ status: 200, data: impact });
      const controller = new AbortController();

      await expect(getEnvironmentalImpact({ signal: controller.signal })).resolves.toEqual(impact);

      expect(http.get).toHaveBeenCalledWith('/user/environmental-impact', {
        signal: controller.signal
      });
    });
  });

  describe('getSDGsFromQuery', () => {
    it('asks the API, which applies the confidence threshold', async () => {
      vi.spyOn(http, 'post').mockResolvedValue({ status: 200, data: { sdgs: [13, 6] } });

      expect(await getSDGsFromQuery('forests and water')).toEqual([13, 6]);
      expect(http.post).toHaveBeenCalledWith(
        '/search/sdg_classify',
        { query: 'forests and water' },
        undefined
      );
    });

    it('never calls the classifier from the browser', async () => {
      vi.spyOn(http, 'post').mockResolvedValue({ status: 200, data: { sdgs: [] } });
      const directPost = vi.spyOn(axios, 'post');

      await getSDGsFromQuery('forests and water');

      expect(directPost).not.toHaveBeenCalled();
    });

    it('returns no sdg when the classifier is unavailable', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {});
      vi.spyOn(http, 'post').mockRejectedValue({
        response: { status: 503, data: { detail: { code: 'SDG_CLASSIFIER_UNAVAILABLE' } } }
      });

      expect(await getSDGsFromQuery('forests and water')).toEqual([]);
    });
  });

  describe('getSearch', () => {
    it('sends the options in the body and the settings in the query string', async () => {
      vi.spyOn(http, 'post').mockResolvedValue({ status: 200, data: { docs: [] } });
      const options = { query: 'forests', lang: ['en'], sdg_filter: [13], corpora: [] };

      const result = await getSearch(30, options, { subject: 'biology', relevanceFactor: 0.5 });

      expect(http.post).toHaveBeenCalledWith('/search/by_document', options, {
        params: { nb_results: 30, subject: 'biology', relevance_factor: 0.5 }
      });
      expect(result).toEqual({ status: 200, data: { docs: [] } });
    });
  });

  describe('bookmarks', () => {
    it('adds a bookmark', async () => {
      vi.spyOn(http, 'post').mockResolvedValue({ status: 200 });

      await postBookmark('doc-1');

      expect(http.post).toHaveBeenCalledWith('/user/bookmarks/doc-1', {}, undefined);
    });

    it('deletes a bookmark', async () => {
      vi.spyOn(http, 'delete').mockResolvedValue({ status: 200 });

      await deleteBookmark('doc-1');

      expect(http.delete).toHaveBeenCalledWith('/user/bookmarks/doc-1');
    });

    it('deletes every bookmark', async () => {
      vi.spyOn(http, 'delete').mockResolvedValue({ status: 200 });

      await deleteAllBookmarks();

      expect(http.delete).toHaveBeenCalledWith('/user/bookmarks');
    });

    it('fetches the bookmarked ids, then their documents', async () => {
      vi.spyOn(http, 'get').mockResolvedValue({
        status: 200,
        data: { bookmarks: [{ document_id: 'doc-1' }, { document_id: 'doc-2' }] }
      });
      vi.spyOn(http, 'post').mockResolvedValue({ status: 200, data: [{ id: 'doc-1' }] });

      const result = await getBookmarks();

      expect(http.get).toHaveBeenCalledWith('/user/bookmarks');
      expect(http.post).toHaveBeenCalledWith(
        '/search/documents/by_ids',
        ['doc-1', 'doc-2'],
        undefined
      );
      expect(result.data).toEqual([{ id: 'doc-1' }]);
    });
  });
  describe('chat threads', () => {
    it('deletes a thread, its id encoded in the url', async () => {
      vi.spyOn(http, 'delete').mockResolvedValue({ status: 200, data: { thread_id: 'a/b' } });

      const response = await deleteChatThread('a/b');

      expect(http.delete).toHaveBeenCalledWith('/qna/chat/threads/a%2Fb', undefined);
      expect(response.data).toEqual({ thread_id: 'a/b' });
    });

    it('deletes all the chats of the user', async () => {
      vi.spyOn(http, 'delete').mockResolvedValue({ status: 200, data: { deleted: 3 } });

      const response = await deleteAllChatThreads();

      expect(http.delete).toHaveBeenCalledWith('/qna/chat/threads', undefined);
      expect(response.data).toEqual({ deleted: 3 });
    });

    it('gets the documents of a thread, its id encoded in the url', async () => {
      const body = { thread_id: 'a/b', docs: [{ id: 'doc-1' }] };
      vi.spyOn(http, 'get').mockResolvedValue({ status: 200, data: body });

      const response = await getChatThreadDocs('a/b');

      expect(http.get).toHaveBeenCalledWith('/qna/chat/threads/a%2Fb/docs');
      expect(response).toEqual(body);
    });
  });
});

describe('baseDeleteAxios', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('calls http.delete and returns the response', async () => {
    vi.spyOn(http, 'delete').mockResolvedValue({ status: 200, data: 'ok' });

    const response = await baseDeleteAxios('/endpoint', { params: { id: 1 } });

    expect(http.delete).toHaveBeenCalledWith('/endpoint', { params: { id: 1 } });
    expect(response).toEqual({ status: 200, data: 'ok' });
  });

  it('logs and rethrows the error', async () => {
    const error = new Error('Error deleting data');
    vi.spyOn(http, 'delete').mockRejectedValue(error);
    vi.spyOn(console, 'error').mockImplementation(() => {});

    await expect(baseDeleteAxios('/endpoint')).rejects.toThrow('Error deleting data');
    expect(console.error).toHaveBeenCalledWith('Error in baseDeleteAxios:', error);
  });
});

describe('fetchStream', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('posts the body and returns the streamed response body', async () => {
    localStorage.setItem('sessionId', JSON.stringify('session-1'));
    const body = new ReadableStream({
      start(controller) {
        controller.enqueue(new TextEncoder().encode('data: hello'));
        controller.close();
      }
    });
    const fetchMock = vi.fn().mockResolvedValue(new Response(body, { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    const result = await fetchStream('/qna/chat/agent_stream', { bodyContent: '{"query":"q"}' });

    const { value } = await result!.getReader().read();
    expect(new TextDecoder().decode(value)).toBe('data: hello');

    const apiVersion = import.meta.env.VITE_API_VERSION || '/api/v1';
    expect(fetchMock).toHaveBeenCalledWith(
      `${import.meta.env.VITE_API_BASE}${apiVersion}/qna/chat/agent_stream`,
      expect.objectContaining({
        method: 'POST',
        body: '{"query":"q"}',
        credentials: 'include',
        headers: expect.objectContaining({
          'Content-Type': 'application/json',
          'X-API-Key': import.meta.env.VITE_WL_API_KEY,
          'X-Session-Id': 'session-1'
        })
      })
    );
  });

  it('throws when the response has no body', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, status: 200, body: null }));

    await expect(fetchStream('/endpoint', { bodyContent: '{}' })).rejects.toThrow(
      'Error fetching data'
    );
  });

  it('passes the abort signal to fetch', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response('data: hi', { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    const controller = new AbortController();

    await fetchStream('/endpoint', { bodyContent: '{}' }, { signal: controller.signal });

    expect(fetchMock).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({ signal: controller.signal })
    );
  });

  describe('when the API answers an error', () => {
    beforeEach(() => {
      keycloakMock.authenticated = false;
      logout.mockClear();
    });

    const failWith = (status: number, body: string) =>
      vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(body, { status })));

    it('throws with the status and the error code instead of streaming the body', async () => {
      failWith(422, JSON.stringify({ detail: { code: 'EMPTY_QUERY', message: 'm' } }));

      const error = await fetchStream('/endpoint', { bodyContent: '{}' }).catch((e) => e);

      expect(error).toBeInstanceOf(StreamResponseError);
      expect(error.response.status).toBe(422);
      expect(error.response.data.detail.code).toBe('EMPTY_QUERY');
    });

    it('keeps a plain-text error body', async () => {
      failWith(500, 'Internal Server Error');

      const error = await fetchStream('/endpoint', { bodyContent: '{}' }).catch((e) => e);

      expect(error.response).toEqual({ status: 500, data: 'Internal Server Error' });
    });

    it('logs a signed-in user out on a 401', async () => {
      keycloakMock.authenticated = true;
      failWith(401, JSON.stringify({ detail: 'Unauthorized' }));

      const error = await fetchStream('/endpoint', { bodyContent: '{}' }).catch((e) => e);

      expect(error.response.status).toBe(401);
      expect(logout).toHaveBeenCalledWith({ isExpired: true });
    });

    it('logs a signed-in user out when their time-limited access has ended', async () => {
      keycloakMock.authenticated = true;
      failWith(403, JSON.stringify({ detail: { message: 'ended', code: 'ACCESS_EXPIRED' } }));

      const error = await fetchStream('/endpoint', { bodyContent: '{}' }).catch((e) => e);

      expect(error.response.status).toBe(403);
      expect(logout).toHaveBeenCalledWith({ isAccessEnded: true });
    });

    it('does not log a guest out on a 401', async () => {
      failWith(401, '');

      const error = await fetchStream('/endpoint', { bodyContent: '{}' }).catch((e) => e);

      expect(error.response).toEqual({ status: 401, data: '' });
      expect(logout).not.toHaveBeenCalled();
    });
  });
});
