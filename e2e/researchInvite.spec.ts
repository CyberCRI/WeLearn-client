// a research study's invitation link: /etude/:code, then the research consent once logged in
import type { Page, Request } from '@playwright/test';
import { test, expect } from './base';
import { signInOnKeycloak } from './keycloak';

const CODE = 'cy-teds-2627';
const STUDY = { label: 'TEDS 2026-27', identity_providers: ['CY-Cergy'] };

type Answer = 'eligible' | 'answered' | 'WRONG_IDENTITY_PROVIDER' | 'STUDY_OVER';

// the api's answer for an account; a guest (no bearer token) is always ACCOUNT_REQUIRED
const answerInvite = (page: Page, forAccount: Answer) =>
  page.route('**/user/research-invites/**', async (route) => {
    const isAccount = !!(await route.request().headerValue('authorization'));
    const answer: Answer | 'ACCOUNT_REQUIRED' = isAccount ? forAccount : 'ACCOUNT_REQUIRED';
    const isEligible = answer === 'eligible' || answer === 'answered';
    await route.fulfill({
      json: {
        ...STUDY,
        eligible: isEligible,
        answered: answer === 'answered',
        reason: isEligible ? null : answer
      }
    });
  });

const keptCode = (page: Page) =>
  page.evaluate(() => JSON.parse(localStorage.getItem('researchInvite') ?? 'null'));

const isResearchChoice = (request: Request) =>
  request.url().includes('/user/consents') &&
  request.method() === 'POST' &&
  request.postDataJSON()?.choices?.[0]?.purpose === 'research';

test.describe('research invitation', () => {
  test.describe('as a guest', () => {
    test.use({ startUrl: '/about' });

    test("logs in through the study's provider, then is asked", async ({ page }) => {
      await answerInvite(page, 'eligible');
      await page.goto(`/etude/${CODE}`);

      await expect(page.getByTestId('research-invite')).toContainText('TEDS 2026-27');
      const loginRequest = page.waitForRequest((request) => request.url().includes('/auth?'));
      await page.getByTestId('research-invite-login').click();
      expect(new URL((await loginRequest).url()).searchParams.get('kc_idp_hint')).toBe('CY-Cergy');
      await signInOnKeycloak(page);

      await expect(page.getByTestId('research-consent')).toBeVisible();
      expect(await keptCode(page)).toBe(CODE);
    });

    test('is sent to the app, with a message, when the study is over', async ({ page }) => {
      await page.route('**/user/research-invites/**', (route) =>
        route.fulfill({
          json: { eligible: false, answered: false, reason: 'STUDY_OVER', identity_providers: [] }
        })
      );
      await page.goto(`/etude/${CODE}`);

      await expect(page).toHaveURL(/\/q-and-a/);
      await expect(page.getByTestId('research-invite-ended')).toBeVisible();
      expect(await keptCode(page)).toBeNull();
    });
  });

  test.describe('logged in', () => {
    test.use({ loggedIn: true, startUrl: '/about' });

    test('accepts: the choice is sent with the code, then the code is forgotten', async ({
      page
    }) => {
      await answerInvite(page, 'eligible');
      await page.goto(`/etude/${CODE}`);

      const recorded = page.waitForRequest(isResearchChoice);
      await page.getByTestId('research-accept').click();

      expect((await recorded).postDataJSON()).toMatchObject({
        choices: [{ purpose: 'research', granted: true }],
        source: 'workshop',
        invite_code: CODE
      });
      await expect(page.getByTestId('research-consent')).toHaveCount(0);
      await expect(page).toHaveURL(/\/q-and-a/);
      expect(await keptCode(page)).toBeNull();
    });

    test('refuses as easily, and the app works the same', async ({ page }) => {
      await answerInvite(page, 'eligible');
      await page.goto(`/etude/${CODE}`);

      const recorded = page.waitForRequest(isResearchChoice);
      await page.getByTestId('research-refuse').click();

      expect((await recorded).postDataJSON()).toMatchObject({
        choices: [{ purpose: 'research', granted: false }],
        invite_code: CODE
      });
      await expect(page).toHaveURL(/\/q-and-a/);
    });

    test('is asked on any page when a code was kept before logging in', async ({ page }) => {
      await answerInvite(page, 'eligible');
      await page.evaluate(
        (code) => localStorage.setItem('researchInvite', JSON.stringify(code)),
        CODE
      );
      await page.goto('/search');

      await expect(page.getByTestId('research-consent')).toBeVisible();
    });

    test('is not asked without the link', async ({ page }) => {
      let checks = 0;
      await page.route('**/user/research-invites/**', (route) => {
        checks += 1;
        return route.fallback();
      });
      await page.goto('/q-and-a');

      // the boot calls are done
      await page.waitForLoadState('networkidle');
      await expect(page.getByTestId('research-consent')).toHaveCount(0);
      expect(checks).toBe(0);
    });

    test('is told to log in with the university account, and the code is kept', async ({
      page
    }) => {
      await answerInvite(page, 'WRONG_IDENTITY_PROVIDER');
      await page.goto(`/etude/${CODE}`);

      await expect(page.getByTestId('research-invite-wrong-provider')).toBeVisible();
      await expect(page.getByTestId('research-consent')).toHaveCount(0);
      expect(await keptCode(page)).toBe(CODE);
    });

    test('is not asked again once answered', async ({ page }) => {
      await answerInvite(page, 'answered');
      await page.goto(`/etude/${CODE}`);

      await expect(page).toHaveURL(/\/q-and-a/);
      await expect(page.getByTestId('research-consent')).toHaveCount(0);
      expect(await keptCode(page)).toBeNull();
    });
  });
});
