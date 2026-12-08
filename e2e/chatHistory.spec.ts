// the chat history, behind the chatHistory flag (off in this project, so opened with ?preview).
// the chat api, its list of chats included, is mocked in base.ts
import { test, expect, type Page } from './base';

const ask = async (page: Page, question: string) => {
  await page.fill('textarea', question);
  await page.keyboard.press('Enter');
  await expect(messages(page).getByText('An answer from the API')).toBeVisible();
};

const rows = (page: Page) => page.getByTestId('chat-history-row');
// the conversation on screen, not the titles of the (hidden) history panel
const messages = (page: Page) => page.locator('.bubbles-wrapper');

const openHistory = async (page: Page) => {
  await page.getByTestId('chat-history-toggle').click();
  await expect(page.getByTestId('chat-history-panel')).toHaveClass(/is-open/);
};

test.describe('Chat history', () => {
  test('is not there without the flag: the chat is cleared instead', async ({ page }) => {
    await page.goto('/q-and-a');
    await ask(page, 'How do forests store carbon?');

    await expect(page.getByTestId('chat-history-toggle')).toHaveCount(0);
    await expect(page.locator('.chat-toolbar .delete-button')).toBeVisible();
  });

  test('keeps each chat, reopens one and deletes them', async ({ page }) => {
    await page.goto('/q-and-a?preview=chatHistory');
    await ask(page, 'How do forests store carbon?');
    await expect(page.getByTestId('chat-history-toggle')).toContainText('1');

    // a new chat leaves the first one in the list
    await page.getByTestId('chat-new').click();
    await expect(messages(page).getByText('How do forests store carbon?')).toHaveCount(0);
    await ask(page, 'What is a circular economy?');
    await expect(page.getByTestId('chat-history-toggle')).toContainText('2');

    await openHistory(page);
    await expect(rows(page)).toHaveCount(2);
    await expect(rows(page).first()).toContainText('What is a circular economy?');
    await expect(rows(page).first()).toHaveClass(/is-current/);

    // the first chat comes back from the api, with its sources: this tab still has them in memory
    const docsAsked: string[] = [];
    page.on('request', (request) => {
      if (request.url().includes('/docs')) docsAsked.push(request.url());
    });
    const history = page.waitForRequest((request) =>
      request.url().includes('/qna/chat/history?thread_id=e2e-thread')
    );
    await rows(page)
      .filter({ hasText: 'How do forests store carbon?' })
      .locator('button')
      .first()
      .click();
    await history;
    await expect(page.getByTestId('chat-history-panel')).not.toHaveClass(/is-open/);
    await expect(messages(page).getByText('How do forests store carbon?')).toBeVisible();
    await expect(page.getByText('Document one test')).toBeVisible();
    expect(docsAsked).toEqual([]);

    // the other chat is deleted in the api, the open one stays
    await openHistory(page);
    const deleted = page.waitForRequest(
      (request) =>
        request.method() === 'DELETE' && request.url().endsWith('/qna/chat/threads/e2e-thread-2')
    );
    await rows(page)
      .filter({ hasText: 'What is a circular economy?' })
      .getByRole('button', { name: 'Supprimer la conversation' })
      .click();
    await page.getByTestId('chat-history-confirm-delete').click();
    await deleted;
    await expect(rows(page)).toHaveCount(1);
    await expect(messages(page).getByText('How do forests store carbon?')).toBeVisible();

    // deleting the open chat leaves a blank one
    await rows(page).getByRole('button', { name: 'Supprimer la conversation' }).click();
    await page.getByTestId('chat-history-confirm-delete').click();
    await expect(rows(page)).toHaveCount(0);
    await expect(page.getByText('Aucune conversation pour l’instant')).toBeVisible();
    await page.getByTestId('chat-history-panel').press('Escape');
    await expect(messages(page).getByText('How do forests store carbon?')).toHaveCount(0);
  });

  test('deletes all the chats at once, after asking', async ({ page }) => {
    await page.goto('/q-and-a?preview=chatHistory');
    await ask(page, 'How do forests store carbon?');
    await page.getByTestId('chat-new').click();
    await ask(page, 'What is a circular economy?');
    await openHistory(page);
    await expect(rows(page)).toHaveCount(2);

    // cancelled: nothing goes
    await page.getByTestId('chat-history-delete-all').click();
    await page.getByTestId('chat-history-cancel-delete-all').click();
    await expect(rows(page)).toHaveCount(2);

    const deleted = page.waitForRequest(
      (request) => request.method() === 'DELETE' && /\/qna\/chat\/threads$/.test(request.url())
    );
    await page.getByTestId('chat-history-delete-all').click();
    await page.getByTestId('chat-history-confirm-delete-all').click();
    await deleted;

    await expect(rows(page)).toHaveCount(0);
    await expect(page.getByText('Aucune conversation pour l’instant')).toBeVisible();
    await expect(page.getByTestId('chat-history-delete-all')).toHaveCount(0);
    await page.getByTestId('chat-history-panel').press('Escape');
    await expect(messages(page).getByText('What is a circular economy?')).toHaveCount(0);

    // gone in the api too: a reload lists nothing
    await page.reload();
    await openHistory(page);
    await expect(page.getByText('Aucune conversation pour l’instant')).toBeVisible();
  });

  test('comes back from the api after a reload', async ({ page }) => {
    await page.goto('/q-and-a?preview=chatHistory');
    await ask(page, 'How do forests store carbon?');

    const list = page.waitForResponse((response) => /\/qna\/chat\/threads$/.test(response.url()));
    await page.reload();
    await list;

    await openHistory(page);
    await expect(rows(page)).toHaveCount(1);
    await expect(rows(page)).toContainText('How do forests store carbon?');
  });
});
