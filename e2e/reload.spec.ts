import { test, expect } from './base';

// what a page keeps in the browser: the chat comes back from the API, the search from the tab
const storedKeys = (page: import('@playwright/test').Page) =>
  page.evaluate(() => ({ local: Object.keys(localStorage), session: Object.keys(sessionStorage) }));

test.describe('after a reload', () => {
  test('the chat comes back from the API, with its sources', async ({ page }) => {
    await page.goto('/q-and-a');
    await page.fill('textarea', 'How do forests store carbon?');
    await page.keyboard.press('Enter');
    await expect(page.getByText('An answer from the API')).toBeVisible();
    await expect(page.getByText('Document one test')).toBeVisible();

    // this tab still has the sources: they are not asked again
    const docsRequests: string[] = [];
    page.on('request', (request) => {
      if (request.url().includes('/qna/chat/threads/e2e-thread/docs')) docsRequests.push('docs');
    });
    const history = page.waitForRequest((request) =>
      request.url().includes('/qna/chat/history?thread_id=e2e-thread')
    );
    await page.reload();
    await history;

    // in the conversation, not in the chat history panel that lists it too
    await expect(
      page.locator('.bubbles-wrapper').getByText('How do forests store carbon?')
    ).toBeVisible();
    await expect(page.getByText('An answer from the API')).toBeVisible();
    await expect(page.getByText('Document one test')).toBeVisible();
    const { local, session } = await storedKeys(page);
    expect(local).toContain('chatThreadId');
    for (const key of ['chat', 'chatSources', 'reformulatedQuery', 'chatMessageId']) {
      expect(local).not.toContain(key);
    }
    expect(session).toContain('chatSources');
    expect(docsRequests).toEqual([]);

    // the tab closed: the sources come back from the API too
    await page.evaluate(() => sessionStorage.clear());
    const threadDocs = page.waitForRequest((request) =>
      request.url().includes('/qna/chat/threads/e2e-thread/docs')
    );
    await page.reload();
    await threadDocs;
    await expect(page.getByText('An answer from the API')).toBeVisible();
    await expect(page.getByText('Document one test')).toBeVisible();
  });

  test('says the chat is loading, then its sources', async ({ page }) => {
    await page.goto('/q-and-a');
    await page.fill('textarea', 'How do forests store carbon?');
    await page.keyboard.press('Enter');
    await expect(page.getByText('Document one test')).toBeVisible();

    // the tab closed, and the api is slow to give the history, then the sources, back
    const hold = () => {
      let release!: () => void;
      const held = new Promise<void>((resolve) => (release = resolve));
      return { held, release };
    };
    const history = hold();
    const threadDocs = hold();
    await page.route('**/qna/chat/history**', async (route) => {
      await history.held;
      await route.fallback();
    });
    await page.route('**/qna/chat/threads/*/docs', async (route) => {
      await threadDocs.held;
      await route.fallback();
    });
    await page.evaluate(() => sessionStorage.clear());
    await page.reload();

    const chatLoading = page.getByText('Chargement de la conversation...');
    const sourcesLoading = page.getByText('Chargement des sources...');
    await expect(chatLoading).toBeVisible();

    history.release();
    await expect(page.getByText('An answer from the API')).toBeVisible();
    await expect(chatLoading).toHaveCount(0);
    await expect(sourcesLoading).toBeVisible();

    threadDocs.release();
    await expect(page.getByText('Document one test')).toBeVisible();
    await expect(sourcesLoading).toHaveCount(0);
  });

  test('the search stays while the tab is open, not after', async ({ page }) => {
    const query = 'how do forests store carbon dioxide in their soils';
    await page.goto('/search');
    await page.fill('textarea', query);
    await page.getByLabel('Recherche', { exact: true }).click();
    await expect(page.getByText('Document one test')).toBeVisible();

    await page.reload();
    await expect(page.locator('textarea')).toHaveValue(query);
    await expect(page.getByText('Document one test')).toBeVisible();
    const { local, session } = await storedKeys(page);
    for (const key of ['searchInput', 'searchResults', 'searchMessageId']) {
      expect(local).not.toContain(key);
    }
    expect(session).toEqual(expect.arrayContaining(['searchInput', 'searchResults']));

    await page.evaluate(() => sessionStorage.clear());
    await page.reload();
    await expect(page.locator('textarea')).toHaveValue('');
    await expect(page.getByText('Document one test')).toHaveCount(0);
  });

  test('what older versions kept is removed at boot', async ({ page }) => {
    await page.evaluate(() => {
      for (const key of [
        'chat',
        'chatSources',
        'searchInput',
        'searchResults',
        'userMetricsData'
      ]) {
        localStorage.setItem(key, JSON.stringify('old'));
      }
    });
    await page.reload();

    const { local } = await storedKeys(page);
    for (const key of ['chat', 'chatSources', 'searchInput', 'searchResults', 'userMetricsData']) {
      expect(local).not.toContain(key);
    }
  });
});
