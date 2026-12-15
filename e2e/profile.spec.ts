// auth is on in the test build, as in prod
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

    test('shows recorded tiny environmental ranges and stale coverage', async ({ page }) => {
      await page.route('**/user/environmental-impact', (route) =>
        route.fulfill({
          json: {
            status: 'recorded_usage',
            coverage: {
              coverage_started_at: '2026-11-14T12:00:00Z',
              processed_through: '2026-12-14T11:58:00Z',
              last_success_at: '2026-12-14T12:00:00Z'
            },
            totals: {
              observed_run_count: 4,
              energy_kwh: {
                bounds: { minimum: '1E-50', maximum: '2E-50' },
                contributing_run_count: 2,
                missing_run_count: 1,
                error_run_count: 1,
                invalid_run_count: 0,
                unavailable_run_count: 2
              },
              gwp_kgco2e: {
                bounds: { minimum: '0', maximum: '0' },
                contributing_run_count: 4,
                missing_run_count: 0,
                error_run_count: 0,
                invalid_run_count: 0,
                unavailable_run_count: 0
              },
              water_l: {
                bounds: null,
                contributing_run_count: 0,
                missing_run_count: 4,
                error_run_count: 0,
                invalid_run_count: 0,
                unavailable_run_count: 4
              }
            },
            freshness: 'stale',
            partial: true
          }
        })
      );
      await page.goto('/profile?preview=environmentalImpact');

      await expect(page.getByTestId('environmental-impact-card')).toBeVisible();
      await expect(page.getByTestId('environmental-impact-energy')).toContainText('10');
      await expect(page.getByTestId('environmental-impact-carbon')).toContainText('0');
      await expect(page.getByTestId('environmental-impact-water')).toContainText('—');
      await expect(page.getByTestId('environmental-impact-stale')).toBeVisible();
      await expect(page.getByTestId('environmental-impact-partial')).toBeVisible();
    });

    test('shows no usage and unavailable responses', async ({ page }) => {
      await page.route('**/user/environmental-impact', (route) =>
        route.fulfill({
          json: {
            status: 'no_recorded_usage',
            coverage: null,
            totals: null,
            freshness: 'fresh',
            partial: false
          }
        })
      );
      await page.goto('/profile?preview=environmentalImpact');
      await expect(page.getByTestId('environmental-impact-empty')).toBeVisible();

      await page.route('**/user/environmental-impact', (route) =>
        route.fulfill({
          json: {
            status: 'unavailable',
            coverage: null,
            totals: null,
            freshness: 'unavailable',
            partial: null
          }
        })
      );
      await page.reload();
      await expect(page.getByTestId('environmental-impact-unavailable')).toBeVisible();
    });

    test('keeps tiny values readable on a mobile viewport', async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 844 });
      await page.route('**/user/environmental-impact', (route) =>
        route.fulfill({
          json: {
            status: 'recorded_usage',
            coverage: null,
            totals: {
              observed_run_count: 1,
              energy_kwh: {
                bounds: { minimum: '1E-50', maximum: '2E-50' },
                contributing_run_count: 1,
                missing_run_count: 0,
                error_run_count: 0,
                invalid_run_count: 0,
                unavailable_run_count: 0
              },
              gwp_kgco2e: {
                bounds: { minimum: '0', maximum: '0' },
                contributing_run_count: 1,
                missing_run_count: 0,
                error_run_count: 0,
                invalid_run_count: 0,
                unavailable_run_count: 0
              },
              water_l: {
                bounds: { minimum: '0', maximum: '0' },
                contributing_run_count: 1,
                missing_run_count: 0,
                error_run_count: 0,
                invalid_run_count: 0,
                unavailable_run_count: 0
              }
            },
            freshness: 'fresh',
            partial: false
          }
        })
      );
      await page.goto('/profile?preview=environmentalImpact');

      await expect(page.getByTestId('environmental-impact-card')).toBeVisible();
      await expect(page.getByTestId('environmental-impact-energy')).toContainText('10');
      await expect(page.locator('.profile')).toBeVisible();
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
