// Runs with VITE_ENVIRONMENT=dev (chromium-auth project): analytics is feature-flipped off elsewhere,
// see nav.spec.ts
import { test, expect } from './base';
import type { Page } from '@playwright/test';

const storedConsents = (page: Page) =>
  page.evaluate(() => JSON.parse(localStorage.getItem('consents') || 'null'));

const recordedChoices = (page: Page) =>
  page.waitForRequest(
    (request) => request.url().includes('/user/consents') && request.method() === 'POST'
  );

test.describe('consents', () => {
  // the footer link is for logged-out users, and /about does not require auth
  test.use({ startUrl: '/about' });

  test('remembers the refusal made on the first visit, recorded by the API', async ({ page }) => {
    await page.reload();

    await expect(page.getByTestId('consent-banner')).toHaveCount(0);
    expect(await storedConsents(page)).toMatchObject({
      purposes: { audience: false, replay: false },
      source: 'banner',
      isPending: false
    });
  });

  test('can be customized in the banner, unticked by default', async ({ page }) => {
    await page.evaluate(() => localStorage.removeItem('consents'));
    await page.reload();

    await page.getByTestId('consent-customize').click();
    await page.getByTestId('consent-purpose-audience').click();
    const recorded = recordedChoices(page);
    await page.getByTestId('consent-save').click();

    expect((await recorded).postDataJSON()).toMatchObject({
      choices: [
        { purpose: 'audience', granted: true },
        { purpose: 'replay', granted: false }
      ],
      source: 'banner'
    });
    await expect(page.getByTestId('consent-banner')).toHaveCount(0);
  });

  test('can be changed on the choices page, from the footer', async ({ page }) => {
    await page.getByTestId('consent-settings').click();
    await expect(page).toHaveURL(/\/mes-choix/);

    await page.getByTestId('consent-purpose-audience').click();
    await page.getByTestId('consent-purpose-replay').click();
    const recorded = recordedChoices(page);
    await page.getByTestId('choices-save').click();

    expect((await recorded).postDataJSON()).toMatchObject({
      choices: [
        { purpose: 'audience', granted: true },
        { purpose: 'replay', granted: true }
      ],
      source: 'preferences'
    });
    await expect(page.getByTestId('choices-saved')).toBeVisible();
    expect((await storedConsents(page)).purposes).toEqual({ audience: true, replay: true });
  });
});
