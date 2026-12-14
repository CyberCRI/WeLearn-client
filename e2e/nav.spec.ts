import { test, expect } from './base';

test.describe('nav', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/q-and-a');
  });
  test('click on search', async ({ page }) => {
    await page.getByTestId('nav-search').click();
    await expect(page).toHaveURL(/\/search/);
  });

  test('click on chat', async ({ page }) => {
    await page.getByTestId('nav-chat').click();
    await expect(page).toHaveURL(/\/q-and-a/);
  });

  // with auth, bookmarks are in the user menu, see auth.spec.ts
  test('has no bookmarks entry', async ({ page }) => {
    await expect(page.getByTestId('nav-bookmarks')).toHaveCount(0);
  });

  test.describe('switch to language', () => {
    test('switch language', async ({ page }) => {
      expect(await page.getByText('Posez une question')).toBeTruthy();
      await page.getByRole('combobox').selectOption('EN');
      expect(await page.getByText('EN')).toBeTruthy();
      expect(await page.getByText('Ask a question')).toBeTruthy();
    });
  });
});
