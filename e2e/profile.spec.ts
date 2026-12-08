// Runs with VITE_ENVIRONMENT=dev (chromium-auth project); without auth /profile redirects, see nav.spec.ts
import { test, expect } from './base';
import { fakeUser, signInOnKeycloak } from './keycloak';

test.describe('profile', () => {
  test.describe('logged in', () => {
    test.use({ loggedIn: true });

    test('opens from the user menu', async ({ page }) => {
      await page.getByTestId('user-menu-trigger').click();
      await page.getByTestId('user-menu-profile').click();

      await expect(page).toHaveURL(/\/profile/);
      await expect(page.getByRole('heading', { name: 'Mon profil' })).toBeVisible();
    });

    test('shows the user information', async ({ page }) => {
      await page.goto('/profile');

      await expect(page.getByTestId('profile-name')).toHaveText(
        `${fakeUser.firstName} ${fakeUser.lastName}`
      );
      await expect(page.getByTestId('profile-email')).toHaveText(fakeUser.email);
    });

    test('switches the language', async ({ page }) => {
      await page.goto('/profile');

      await page.locator('.profile').getByRole('combobox').selectOption('en');

      await expect(page.getByRole('heading', { name: 'My profile' })).toBeVisible();
    });

    test('opens the privacy choices from the profile, not the footer', async ({ page }) => {
      await page.goto('/profile');

      await expect(page.getByTestId('consent-settings')).toHaveCount(0);
      await page.getByTestId('profile-consent-settings').click();
      await expect(page).toHaveURL(/\/mes-choix/);
      await expect(page.getByTestId('choices-analytics')).toBeVisible();
    });

    test('tells a Google or email account once that its access is limited', async ({ page }) => {
      await page.route('**/user/access', (route) =>
        route.fulfill({ json: { limited: true, access_until: '2027-05-20', days_left: 184 } })
      );
      await page.goto('/profile');

      const notice = page.getByTestId('limited-access');
      await expect(notice).toContainText('compte personnel');
      await page.getByTestId('limited-access-ok').click();
      await expect(notice).toHaveCount(0);
      await expect(page.getByTestId('profile-access')).toContainText(
        "Jusqu'au 20 mai 2027 (184 jours restants)"
      );

      await page.reload();
      await expect(page.getByTestId('profile-access')).toBeVisible();
      await expect(notice).toHaveCount(0);
    });

    test('logs out', async ({ page, keycloak }) => {
      await page.goto('/profile');

      await page.getByTestId('profile-logout').click();

      // back home as a guest
      await page.getByTestId('user-menu-trigger').click();
      await expect(page.getByTestId('user-menu-login')).toBeVisible();
      expect(keycloak.logoutCalls).toBe(1);
    });
  });

  test.describe('logged out', () => {
    test.use({ startUrl: '/about' });

    test('asks to log in, then shows the user information', async ({ page }) => {
      await page.goto('/profile');
      await signInOnKeycloak(page);

      await expect(page).toHaveURL(/\/profile/);
      await expect(page.getByTestId('profile-email')).toHaveText(fakeUser.email);
    });
  });
});
