import { test, expect } from './fixtures';

test.describe('Provider Dashboard', () => {
  test.beforeEach(async ({ page, request }) => {
    // Register a provider and set auth
    const email = `prov-dash-${Date.now()}@test.com`;
    const res = await request.post('/api/v1/auth/register', {
      data: { email, password: 'testpass123', role: 'provider' },
    });
    const { token } = await res.json();
    await page.goto('/login');
    await page.evaluate((t) => localStorage.setItem('imcloud_token', t), token);
    await page.goto('/dashboard');
    await expect(page.getByText('Provider Dashboard')).toBeVisible({ timeout: 10000 });
  });

  test('should display provider dashboard stats', async ({ page }) => {
    await expect(page.getByText('Total Earnings')).toBeVisible();
    await expect(page.getByText('Tasks Completed')).toBeVisible();
    await expect(page.getByText('Active Nodes')).toBeVisible();
    await expect(page.getByText('Pending Tasks')).toBeVisible();
  });

  test('should navigate to My Nodes page', async ({ page }) => {
    await page.getByRole('link', { name: /my nodes/i }).click();
    await expect(page).toHaveURL(/\/nodes/);
    await expect(page.getByRole('heading', { name: /my nodes/i })).toBeVisible();
  });

  test('should navigate to Earnings page', async ({ page }) => {
    await page.getByRole('link', { name: /earnings/i }).click();
    await expect(page).toHaveURL(/\/earnings/);
    await expect(page.getByRole('heading', { name: 'Earnings', exact: true })).toBeVisible();
  });

  test('should show provider-specific sidebar navigation', async ({ page }) => {
    await expect(page.getByRole('link', { name: /dashboard/i })).toBeVisible();
    await expect(page.getByRole('link', { name: /my nodes/i })).toBeVisible();
    await expect(page.getByRole('link', { name: /earnings/i })).toBeVisible();
    // Consumer-only links should NOT be visible
    await expect(page.getByRole('link', { name: /usage guide/i })).not.toBeVisible();
  });
});
