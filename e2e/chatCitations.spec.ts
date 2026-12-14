import { test, expect } from './base';

test.describe('chat citations', () => {
  test('a citation previews its source and shows it in the sources panel', async ({ page }) => {
    await page.goto('/q-and-a');
    await page.fill('textarea', 'How do forests store carbon?');
    await page.keyboard.press('Enter');

    const chip = page.locator('.bubbles-wrapper a.cite-chip', { hasText: '2' });
    await expect(chip).toHaveAccessibleName('Source 2');

    // hover: the source card, closed by Escape
    await chip.hover();
    const card = page.getByTestId('citation-card');
    await expect(card).toContainText('Document two test');
    await page.keyboard.press('Escape');
    await expect(card).toHaveCount(0);

    // click: the source in the panel, opened if it was closed
    await page.getByRole('button', { name: 'Masquer la barre latérale' }).click();
    await chip.click();
    const row = page.locator('.sources-list [data-source-url="https://documenttwotest.com"]');
    await expect(row).toBeInViewport();
    await expect(row).toHaveClass(/is-focused/);
    await expect(page).toHaveURL(/\/q-and-a/);
  });
});
