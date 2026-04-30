import { test, expect } from './fixtures';

test.describe('Consumer Spending', () => {
  test.beforeEach(async ({ page, request }) => {
    const email = `cons-spend-${Date.now()}@test.com`;
    const res = await request.post('/api/v1/auth/register', {
      data: { email, password: 'testpass123', role: 'consumer' },
    });
    const { token } = await res.json();
    await page.goto('/login');
    await page.evaluate((t) => localStorage.setItem('imcloud_token', t), token);
    await page.goto('/spending');
    await expect(page.getByRole('heading', { name: 'Spending', exact: true })).toBeVisible({ timeout: 10000 });
  });

  test('should display spending stats', async ({ page }) => {
    await expect(page.locator('text=Total Spent')).toBeVisible();
    await expect(page.locator('text=This Week')).toBeVisible();
    await expect(page.locator('text=Avg Per Day')).toBeVisible();
  });

  test('should display spending chart section', async ({ page }) => {
    await expect(page.getByRole('heading', { name: 'Spending Over Time' })).toBeVisible();
  });

  test('should show IMC token values', async ({ page }) => {
    const imcLabels = page.getByText(/\d+\.\d+ IMC/);
    await expect(imcLabels.first()).toBeVisible();
  });
});