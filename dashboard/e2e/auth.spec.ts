import { test, expect } from './fixtures';

test.describe('Auth Flow', () => {
  test('should show login page by default', async ({ page }) => {
    await page.goto('/');
    await expect(page).toHaveURL(/\/login/);
    await expect(page.getByRole('heading', { name: /sign in/i })).toBeVisible();
    await expect(page.getByLabel(/email/i)).toBeVisible();
    await expect(page.getByLabel(/password/i)).toBeVisible();
  });

  test('should navigate to register page', async ({ page }) => {
    await page.goto('/login');
    await page.getByRole('link', { name: /create one/i }).click();
    await expect(page).toHaveURL(/\/register/);
    await expect(page.getByRole('heading', { name: /create your account/i })).toBeVisible();
  });

  test('should register a new provider account', async ({ page }) => {
    await page.goto('/register');
    const email = `provider-e2e-${Date.now()}@test.com`;

    await page.getByLabel(/email/i).fill(email);
    await page.getByLabel(/^password/i).fill('testpass123');
    await page.getByLabel(/confirm password/i).fill('testpass123');

    // Select provider role
    await page.getByRole('button', { name: /gpu provider/i }).click();

    await page.getByRole('button', { name: /create account/i }).click();

    // Should redirect to dashboard
    await expect(page).toHaveURL(/\/dashboard/, { timeout: 10000 });
    await expect(page.getByRole('heading', { name: /provider dashboard/i })).toBeVisible();
  });

  test('should register a new consumer account', async ({ page }) => {
    await page.goto('/register');
    const email = `consumer-e2e-${Date.now()}@test.com`;

    await page.getByLabel(/email/i).fill(email);
    await page.getByLabel(/^password/i).fill('testpass123');
    await page.getByLabel(/confirm password/i).fill('testpass123');

    // Select consumer role
    await page.getByRole('button', { name: /ai consumer/i }).click();

    await page.getByRole('button', { name: /create account/i }).click();

    // Should redirect to dashboard
    await expect(page).toHaveURL(/\/dashboard/, { timeout: 10000 });
    await expect(page.getByRole('heading', { name: /consumer dashboard/i })).toBeVisible();
  });

  test('should login with existing account', async ({ page, request }) => {
    // Register first via API
    const email = `login-test-${Date.now()}@test.com`;
    await request.post('/api/v1/auth/register', {
      data: { email, password: 'testpass123', role: 'consumer' },
    });

    // Then login via UI
    await page.goto('/login');
    await page.getByLabel(/email/i).fill(email);
    await page.getByLabel(/password/i).fill('testpass123');
    await page.getByRole('button', { name: /sign in/i }).click();

    await expect(page).toHaveURL(/\/dashboard/, { timeout: 10000 });
  });

  test('should show error on invalid credentials', async ({ page }) => {
    await page.goto('/login');
    await page.getByLabel(/email/i).fill('nonexistent@test.com');
    await page.getByLabel(/password/i).fill('wrongpassword');
    await page.getByRole('button', { name: /sign in/i }).click();

    // Error message should appear (from API or frontend)
    await expect(page.locator('.text-red-700, .text-red-600')).toBeVisible({ timeout: 10000 });
    await expect(page).toHaveURL(/\/login/);
  });

  test('should show error on password mismatch during registration', async ({ page }) => {
    await page.goto('/register');
    await page.getByLabel(/email/i).fill('mismatch@test.com');
    await page.getByLabel(/^password/i).fill('password1');
    await page.getByLabel(/confirm password/i).fill('password2');
    await page.getByRole('button', { name: /create account/i }).click();

    await expect(page.getByText(/passwords do not match/i)).toBeVisible();
  });

  test('should logout and redirect to login', async ({ page, request }) => {
    // Register and get token
    const email = `logout-test-${Date.now()}@test.com`;
    const res = await request.post('/api/v1/auth/register', {
      data: { email, password: 'testpass123', role: 'consumer' },
    });
    const { token } = await res.json();

    // Set token in localStorage and navigate
    await page.goto('/login');
    await page.evaluate((t) => localStorage.setItem('imcloud_token', t), token);
    await page.goto('/dashboard');
    await expect(page.getByRole('heading', { name: /consumer dashboard/i })).toBeVisible({ timeout: 10000 });

    // Logout
    await page.getByRole('button', { name: /sign out/i }).click();
    await expect(page).toHaveURL(/\/login/);
  });
});
