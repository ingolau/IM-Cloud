import { test, expect } from './fixtures';

test.describe('Route Protection', () => {
  test('should redirect unauthenticated users to login', async ({ page }) => {
    await page.goto('/dashboard');
    await expect(page).toHaveURL(/\/login/, { timeout: 10000 });
  });

  test('should redirect unauthenticated users from nodes to login', async ({ page }) => {
    await page.goto('/nodes');
    await expect(page).toHaveURL(/\/login/, { timeout: 10000 });
  });

  test('should redirect unauthenticated users from tasks to login', async ({ page }) => {
    await page.goto('/tasks');
    await expect(page).toHaveURL(/\/login/, { timeout: 10000 });
  });

  test('should redirect unauthenticated users from guide to login', async ({ page }) => {
    await page.goto('/guide');
    await expect(page).toHaveURL(/\/login/, { timeout: 10000 });
  });

  test('should show provider dashboard for authenticated provider', async ({ page, request }) => {
    const email = `route-prov-${Date.now()}@test.com`;
    const res = await request.post('/api/v1/auth/register', {
      data: { email, password: 'testpass123', role: 'provider' },
    });
    const { token } = await res.json();
    await page.goto('/login');
    await page.evaluate((t) => localStorage.setItem('imcloud_token', t), token);

    // Provider can access their own routes
    await page.goto('/nodes');
    await expect(page.getByRole('heading', { name: /my nodes/i })).toBeVisible({ timeout: 10000 });

    // Provider dashboard is shown (not consumer)
    await page.goto('/dashboard');
    await expect(page.getByRole('heading', { name: /provider dashboard/i })).toBeVisible({ timeout: 10000 });
  });

  test('should show consumer dashboard for authenticated consumer', async ({ page, request }) => {
    const email = `route-cons-${Date.now()}@test.com`;
    const res = await request.post('/api/v1/auth/register', {
      data: { email, password: 'testpass123', role: 'consumer' },
    });
    const { token } = await res.json();
    await page.goto('/login');
    await page.evaluate((t) => localStorage.setItem('imcloud_token', t), token);

    // Consumer dashboard is shown (not provider)
    await page.goto('/dashboard');
    await expect(page.getByRole('heading', { name: /consumer dashboard/i })).toBeVisible({ timeout: 10000 });

    // Consumer can access their own routes
    await page.goto('/guide');
    await expect(page.getByRole('heading', { name: /usage guide/i })).toBeVisible({ timeout: 10000 });
  });

  test('should redirect to dashboard when already logged in', async ({ page, request }) => {
    const email = `redirect-test-${Date.now()}@test.com`;
    const res = await request.post('/api/v1/auth/register', {
      data: { email, password: 'testpass123', role: 'consumer' },
    });
    const { token } = await res.json();
    await page.goto('/login');
    await page.evaluate((t) => localStorage.setItem('imcloud_token', t), token);

    // Visiting login page should redirect to dashboard
    await page.goto('/login');
    await expect(page).toHaveURL(/\/dashboard/, { timeout: 10000 });
  });
});
