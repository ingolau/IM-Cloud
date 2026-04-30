import { test, expect } from './fixtures';

test.describe('Consumer Dashboard', () => {
  test.beforeEach(async ({ page, request }) => {
    const email = `cons-dash-${Date.now()}@test.com`;
    const res = await request.post('/api/v1/auth/register', {
      data: { email, password: 'testpass123', role: 'consumer' },
    });
    const { token } = await res.json();
    await page.goto('/login');
    await page.evaluate((t) => localStorage.setItem('imcloud_token', t), token);
    await page.goto('/dashboard');
    await expect(page.getByRole('heading', { name: /consumer dashboard/i })).toBeVisible({ timeout: 10000 });
  });

  test('should display consumer dashboard stats', async ({ page }) => {
    await expect(page.locator('text=Total Spent')).toBeVisible();
    await expect(page.locator('text=Tasks Submitted')).toBeVisible();
    // "Completed" and "Pending" appear in stat cards - use .first() to avoid strict mode
    await expect(page.getByText('Completed', { exact: true }).first()).toBeVisible();
    await expect(page.getByText('Pending', { exact: true }).first()).toBeVisible();
  });

  test('should show quick start section', async ({ page }) => {
    await expect(page.getByText('Quick Start')).toBeVisible();
    await expect(page.getByText(/npm install @im-cloud\/sdk/)).toBeVisible();
  });

  test('should show consumer-specific sidebar navigation', async ({ page }) => {
    await expect(page.getByRole('link', { name: /dashboard/i })).toBeVisible();
    await expect(page.getByRole('link', { name: /my tasks/i })).toBeVisible();
    await expect(page.getByRole('link', { name: /spending/i })).toBeVisible();
    await expect(page.getByRole('link', { name: /usage guide/i })).toBeVisible();
    // Provider-only links should NOT be visible
    await expect(page.getByRole('link', { name: /my nodes/i })).not.toBeVisible();
    await expect(page.getByRole('link', { name: /earnings/i })).not.toBeVisible();
  });

  test('should navigate to My Tasks page', async ({ page }) => {
    await page.getByRole('link', { name: /my tasks/i }).click();
    await expect(page).toHaveURL(/\/tasks/);
    await expect(page.getByRole('heading', { name: /my tasks/i })).toBeVisible();
  });

  test('should navigate to Spending page', async ({ page }) => {
    await page.getByRole('link', { name: /spending/i }).click();
    await expect(page).toHaveURL(/\/spending/);
    await expect(page.getByRole('heading', { name: 'Spending', exact: true })).toBeVisible();
  });

  test('should navigate to Usage Guide page', async ({ page }) => {
    await page.getByRole('link', { name: /usage guide/i }).click();
    await expect(page).toHaveURL(/\/guide/);
    await expect(page.getByRole('heading', { name: /usage guide/i })).toBeVisible();
  });
});
