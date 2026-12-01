// Runs with VITE_ENVIRONMENT=dev (chromium-auth project), like staging and prod (auth is on there)
import { test, expect } from './base';
import { fakeUser, keycloakSignIn, signInOnKeycloak } from './keycloak';

const fullName = `${fakeUser.firstName} ${fakeUser.lastName}`;

test.describe('auth', () => {
  test.describe('logged out', () => {
    test.use({ startUrl: '/about' });

    test('user menu offers to log in', async ({ page }) => {
      await page.getByTestId('user-menu-trigger').click();
      await expect(page.getByTestId('user-menu-login')).toBeVisible();
      await expect(page.getByTestId('user-menu-logout')).toHaveCount(0);
      await expect(page.getByTestId('user-menu-profile')).toHaveCount(0);
    });

    test('bookmarks in the user menu ask to sign up', async ({ page }) => {
      await page.getByTestId('user-menu-trigger').click();
      await page.getByTestId('user-menu-bookmarks').click();

      await expect(page.getByTestId('signup-prompt-register')).toBeVisible();
      await page.getByTestId('signup-prompt-register').click();
      await expect(page).toHaveURL(/\/register/);
    });

    test('logs in from the user menu', async ({ page, keycloak }) => {
      await page.getByTestId('user-menu-trigger').click();
      await page.getByTestId('user-menu-login').click();
      await signInOnKeycloak(page);

      await expect(page.getByTestId('user-menu').getByText(fullName)).toBeAttached();
      expect(keycloak.loggedIn).toBe(true);
      // logged in shows on the trigger: the initials replace the empty user icon
      await expect(page.getByTestId('user-menu-initials')).toHaveText(
        `${fakeUser.firstName[0]}${fakeUser.lastName[0]}`
      );

      await page.getByTestId('user-menu-trigger').click();
      await expect(page.getByTestId('user-menu-logout')).toBeVisible();
    });

    test('a protected page asks to log in, then opens', async ({ page }) => {
      await page.goto('/profile');
      await signInOnKeycloak(page);

      await expect(page).toHaveURL(/\/profile/);
      await expect(page.getByTestId('user-menu').getByText(fullName)).toBeAttached();
    });
  });

  test.describe('guest', () => {
    test.use({ startUrl: '/about' });

    test.beforeEach(async ({ page }) => {
      // let the first search run as a guest
      await page.goto('/search');
    });

    test('can search, and is asked to sign up to bookmark', async ({ page }) => {
      await expect(keycloakSignIn(page)).toHaveCount(0);
      await page.fill('textarea', 'this is a longer text for testing');
      await page.getByLabel('Recherche', { exact: true }).click();
      await expect(page.getByText('Document one test')).toBeVisible();

      await page
        .getByTestId('result-row')
        .filter({ hasText: 'Document one test' })
        .getByTestId('toggleBookmark')
        .click();

      await expect(page.getByTestId('signup-prompt-login')).toBeVisible();
    });

    test('opening the bookmarks page asks to sign up', async ({ page }) => {
      await page.goto('/bookmarks');

      await expect(page.getByTestId('signup-prompt-register')).toBeVisible();
      await expect(page).not.toHaveURL(/\/bookmarks/);
    });

    test('sees how many free questions and syllabi are left', async ({ page }) => {
      await page.goto('/q-and-a');
      await expect(page.getByTestId('guest-quota-text')).toContainText('5');

      await page.goto('/tutor');
      await expect(page.getByTestId('guest-quota-text')).toContainText('1 syllabus');
    });

    test('is asked to sign up after the last free question', async ({ page }) => {
      await page.route('**/user/guest_quota', (route) =>
        route.fulfill({
          json: {
            limited: true,
            chat: { limit: 5, remaining: 0, resets_in: 3600 },
            syllabus: { limit: 1, remaining: 1, resets_in: 0 }
          }
        })
      );
      await page.goto('/q-and-a');
      await expect(page.getByTestId('guest-quota-text')).toContainText('5');

      await page.fill('textarea', 'one more question');
      await page.keyboard.press('Enter');

      await expect(page.getByTestId('signup-prompt-register')).toBeVisible();
    });

    // the browser thought there was one left (another tab or device used it): the API decides
    test('is asked to sign up when the API refuses the question', async ({ page }) => {
      await page.route('**/qna/chat/agent_stream', (route) =>
        route.fulfill({
          status: 403,
          json: { detail: { code: 'GUEST_QUOTA_EXCEEDED', feature: 'chat', retry_after: 3600 } }
        })
      );
      await page.goto('/q-and-a');

      await page.fill('textarea', 'one more question');
      await page.keyboard.press('Enter');

      await expect(page.getByTestId('signup-prompt-register')).toBeVisible();
      await expect(page.locator('textarea')).toHaveValue('one more question');
    });

    test('is asked to sign up when the API refuses the file summaries', async ({ page }) => {
      await page.route('**/tutor/files/content**', (route) =>
        route.fulfill({
          status: 403,
          json: { detail: { code: 'GUEST_QUOTA_EXCEEDED', feature: 'files', retry_after: 3600 } }
        })
      );
      await page.goto('/tutor');
      // dev asks first whether the teacher already has a course
      await page.getByTestId('option-scratch').click();

      await page.getByTestId('file-input').setInputFiles('./e2e/files/test_tutor.pdf');
      await page.getByTestId('tutor-next-button').click();
      // no course details were filled in: dev warns first
      await page.getByRole('button', { name: 'Continuer quand même' }).click();

      await expect(page.getByTestId('signup-prompt')).toContainText('documents gratuits du jour');
    });

    test('is asked to sign up when the API refuses a new guest', async ({ page }) => {
      await page.route('**/user/user_and_session', (route) =>
        route.fulfill({
          status: 429,
          headers: { 'Retry-After': '3600' },
          json: { detail: { code: 'RATE_LIMITED', message: 'Too many new sessions' } }
        })
      );
      await page.goto('/q-and-a');

      await expect(page.getByTestId('signup-prompt')).toContainText('nouveaux invités');
      await expect(page.getByTestId('signup-prompt-login')).toBeVisible();
    });

    test('logs in from the signup prompt and comes back to the page', async ({ page }) => {
      await page.getByTestId('user-menu-trigger').click();
      await page.getByTestId('user-menu-bookmarks').click();
      await page.getByTestId('signup-prompt-login').click();
      await signInOnKeycloak(page);

      await expect(page).toHaveURL(/\/search/);
      await expect(page.getByTestId('user-menu').getByText(fullName)).toBeAttached();
    });
  });

  test.describe('logged in', () => {
    test.use({ loggedIn: true });

    test('restores the session and shows the user name', async ({ page }) => {
      await page.getByTestId('user-menu-trigger').click();
      await expect(page.getByTestId('user-menu').getByText(fullName)).toBeVisible();
      await expect(page.getByTestId('user-menu-login')).toHaveCount(0);
    });

    test('the user menu opens from the keyboard and closes after a choice', async ({ page }) => {
      const trigger = page.getByTestId('user-menu-trigger');
      const profile = page.getByTestId('user-menu-profile');

      await trigger.focus();
      await page.keyboard.press('Enter');
      await expect(trigger).toHaveAttribute('aria-expanded', 'true');
      await expect(profile).toBeVisible();

      await page.keyboard.press('Escape');
      await expect(profile).toBeHidden();
      await expect(trigger).toBeFocused();

      await page.keyboard.press('Enter');
      await profile.click();
      await expect(page).toHaveURL(/\/profile/);
      // still hovered and focused, but closed
      await expect(profile).toBeHidden();
      await expect(trigger).toHaveAttribute('aria-expanded', 'false');
    });

    test.describe('with a chat on the account', () => {
      test.beforeEach(async ({ page }) => {
        await page.route('**/qna/chat/threads/latest', (route) =>
          route.fulfill({ json: { thread_id: 'account-thread' } })
        );
        await page.route('**/qna/chat/history**', (route) =>
          route.fulfill({
            json: [
              { role: 'user', content: 'A question asked on another device' },
              { role: 'assistant', content: 'Its answer' }
            ]
          })
        );
        // the dev build lists the account's chats, until this one is deleted
        let accountChats = [
          {
            thread_id: 'account-thread',
            title: 'A question asked on another device',
            created_at: '2026-12-01T09:00:00',
            updated_at: '2026-12-01T09:00:00'
          }
        ];
        await page.route(/\/qna\/chat\/threads(\?.*)?$/, (route) =>
          route.fulfill({ json: { threads: accountChats } })
        );
        page.on('request', (request) => {
          if (request.method() === 'DELETE' && request.url().endsWith('/account-thread')) {
            accountChats = [];
          }
        });
        // the first boot of the fixture already looked up the latest chat (none) for this login:
        // forget it, as on a device this account never logged in on
        await page.evaluate(() => localStorage.removeItem('chatRestoredFor'));
        await page.reload();
      });

      test('gets it back', async ({ page }) => {
        await expect(
          page.locator('.bubbles-wrapper').getByText('A question asked on another device')
        ).toBeVisible();
        await expect(page.locator('.bubbles-wrapper').getByText('Its answer')).toBeVisible();
      });

      test('erases it in the api too', async ({ page }) => {
        // the dev build has the chat history: a chat is deleted from its list
        await page.getByTestId('chat-history-toggle').click();
        await page
          .getByTestId('chat-history-row')
          .getByRole('button', { name: 'Supprimer la conversation' })
          .click();
        const deletion = page.waitForRequest(
          (request) =>
            request.method() === 'DELETE' &&
            request.url().endsWith('/qna/chat/threads/account-thread')
        );
        await page.getByTestId('chat-history-confirm-delete').click();

        await deletion;
        await expect(
          page.locator('.bubbles-wrapper').getByText('A question asked on another device')
        ).toHaveCount(0);

        // restored once per login: a reload does not look the latest chat up again
        const latestCalls: string[] = [];
        page.on('request', (request) => {
          if (request.url().includes('/qna/chat/threads/latest')) latestCalls.push(request.url());
        });
        await page.reload();
        await page.waitForLoadState('networkidle');
        expect(latestCalls).toHaveLength(0);
        await expect(
          page.locator('.bubbles-wrapper').getByText('A question asked on another device')
        ).toHaveCount(0);
      });
    });

    test('logs out from the user menu', async ({ page, keycloak }) => {
      await page.fill('textarea', 'a question before the logout');
      await page.keyboard.press('Enter');
      await expect(page.getByText('An answer from the API')).toBeVisible();
      const apiLogout = page.waitForRequest(
        (request) => request.url().includes('/user/logout') && request.method() === 'POST'
      );
      await page.getByTestId('user-menu-trigger').click();
      await page.getByTestId('user-menu-logout').click();
      await apiLogout;

      // back home as a guest, with an empty chat
      await page.getByTestId('user-menu-trigger').click();
      await expect(page.getByTestId('user-menu-login')).toBeVisible();
      expect(keycloak.logoutCalls).toBe(1);
      expect(keycloak.loggedIn).toBe(false);
      await expect(page.getByText('a question before the logout')).toHaveCount(0);
      expect(await page.evaluate(() => localStorage.getItem('chatThreadId'))).toBeNull();
      // the user asked for it, so no "session expired" message
      await expect(page.getByTestId('session-expired')).toHaveCount(0);
    });

    test('explains a forced logout after a 401, and offers to log in again', async ({
      page,
      keycloak
    }) => {
      // the API refuses the session: the bookmarks loaded at boot get a 401
      await page.route('**/user/bookmarks**', (route) => route.fulfill({ status: 401 }));
      await page.reload();

      await expect(page.getByTestId('session-expired')).toBeVisible();
      expect(keycloak.logoutCalls).toBe(1);
      expect(keycloak.loggedIn).toBe(false);

      // the API accepts the new session, otherwise the boot 401 would log out again
      await page.unroute('**/user/bookmarks**');
      await page.getByTestId('session-expired-login').click();
      await signInOnKeycloak(page);

      await page.getByTestId('user-menu-trigger').click();
      await expect(page.getByTestId('user-menu').getByText(fullName)).toBeVisible();
      await expect(page.getByTestId('session-expired')).toHaveCount(0);
    });
  });
});
