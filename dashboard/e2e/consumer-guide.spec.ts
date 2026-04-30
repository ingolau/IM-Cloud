import { test, expect } from './fixtures';

test.describe('Consumer Usage Guide', () => {
  test.beforeEach(async ({ page, request }) => {
    const email = `cons-guide-${Date.now()}@test.com`;
    const res = await request.post('/api/v1/auth/register', {
      data: { email, password: 'testpass123', role: 'consumer' },
    });
    const { token } = await res.json();
    await page.goto('/login');
    await page.evaluate((t) => localStorage.setItem('imcloud_token', t), token);
    await page.goto('/guide');
    await expect(page.getByRole('heading', { name: /usage guide/i })).toBeVisible({ timeout: 10000 });
  });

  test('should display all guide sections', async ({ page }) => {
    await expect(page.locator('section').getByText('Overview')).toBeVisible();
    await expect(page.getByText('Install the SDK')).toBeVisible();
    await expect(page.getByText('Initialize the Client')).toBeVisible();
    await expect(page.getByText('Submit an Inference Task')).toBeVisible();
    await expect(page.getByText('Retrieve Results')).toBeVisible();
    await expect(page.getByText('Available Models')).toBeVisible();
    await expect(page.getByText('REST API Reference')).toBeVisible();
  });

  test('should show code blocks with copy buttons', async ({ page }) => {
    const copyButtons = page.getByRole('button', { name: /copy/i });
    await expect(copyButtons.first()).toBeVisible();
    const count = await copyButtons.count();
    expect(count).toBeGreaterThan(3);

    await copyButtons.first().click();
    await expect(page.getByText('Copied!')).toBeVisible();
  });

  test('should display model reference table', async ({ page }) => {
    // Use cell role to target table cells specifically
    await expect(page.getByRole('cell', { name: 'llama3-8b', exact: true })).toBeVisible();
    await expect(page.getByRole('cell', { name: 'stable-diffusion-v1-5', exact: true })).toBeVisible();
    await expect(page.getByRole('cell', { name: 'Llama 3 8B Instruct' })).toBeVisible();
    await expect(page.getByRole('cell', { name: 'Stable Diffusion v1.5' })).toBeVisible();
  });
});
