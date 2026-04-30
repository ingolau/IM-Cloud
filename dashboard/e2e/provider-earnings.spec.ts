import { test, expect } from './fixtures';

test.describe('Provider Earnings', () => {
  test.beforeEach(async ({ page, request }) => {
    const email = `prov-earn-${Date.now()}@test.com`;
    const res = await request.post('/api/v1/auth/register', {
      data: { email, password: 'testpass123', role: 'provider' },
    });
    const { token } = await res.json();
    await page.goto('/login');
    await page.evaluate((t) => localStorage.setItem('imcloud_token', t), token);
    await page.goto('/earnings');
    await expect(page.getByRole('heading', { name: 'Earnings', exact: true })).toBeVisible({ timeout: 10000 });
  });

  test('should display earnings stats', async ({ page }) => {
    await expect(page.locator('text=Total Earnings')).toBeVisible();
    await expect(page.locator('text=This Week')).toBeVisible();
    await expect(page.locator('text=Avg Per Day')).toBeVisible();
  });

  test('should display earnings chart section', async ({ page }) => {
    await expect(page.getByRole('heading', { name: 'Earnings Over Time' })).toBeVisible();
  });

  test('should show IMC token values', async ({ page }) => {
    const imcLabels = page.getByText(/\d+\.\d+ IMC/);
    await expect(imcLabels.first()).toBeVisible();
  });
});