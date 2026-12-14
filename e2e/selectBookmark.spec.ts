import { test, expect } from './base';

test.describe('select bookmark', () => {
  // a guest is asked to sign up instead, see auth.spec.ts
  test.use({ loggedIn: true });

  test('click on select a bookmark', async ({ page }) => {
    await page.goto('/search');

    await page.fill('textarea', 'this is a longer text for testing');

    await page.getByLabel('Recherche', { exact: true }).click();

    await expect(page.getByText('Document one test')).toBeVisible();

    await page
      .getByTestId('result-row')
      .filter({ hasText: 'Document one test' })
      .getByTestId('toggleBookmark')
      .click();
    await page.goto('/bookmarks');
    await expect(page.getByText('Document one test').first()).toBeVisible();
  });
});
