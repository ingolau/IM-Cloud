import { test, expect } from './fixtures';

test.describe('Provider Nodes Management', () => {
  test.beforeEach(async ({ page, request }) => {
    const email = `prov-nodes-${Date.now()}@test.com`;
    const res = await request.post('/api/v1/auth/register', {
      data: { email, password: 'testpass123', role: 'provider' },
    });
    const { token } = await res.json();
    await page.goto('/login');
    await page.evaluate((t) => localStorage.setItem('imcloud_token', t), token);
    await page.goto('/nodes');
    await expect(page.getByText('My Nodes')).toBeVisible({ timeout: 10000 });
  });

  test('should show empty state when no nodes exist', async ({ page }) => {
    await expect(page.getByText(/no nodes registered/i)).toBeVisible();
    await expect(page.getByRole('button', { name: /add your first node/i })).toBeVisible();
  });

  test('should open add node modal', async ({ page }) => {
    await page.getByRole('button', { name: /add node/i }).click();
    await expect(page.getByText('Register New Node')).toBeVisible();
    await expect(page.getByLabel(/gpu model/i)).toBeVisible();
    await expect(page.getByLabel(/vram/i)).toBeVisible();
    await expect(page.getByLabel(/performance score/i)).toBeVisible();
  });

  test('should register a new GPU node', async ({ page }) => {
    await page.getByRole('button', { name: /add node/i }).click();
    await page.getByLabel(/gpu model/i).fill('RTX 3060');
    await page.getByLabel(/vram/i).fill('12');
    await page.getByLabel(/performance score/i).fill('10000');
    await page.getByRole('button', { name: /register node/i }).click();

    // Modal should close and node card should appear
    await expect(page.getByText('RTX 3060')).toBeVisible({ timeout: 10000 });
    await expect(page.getByText('12 GB')).toBeVisible();
    await expect(page.getByText('10,000')).toBeVisible();
    await expect(page.getByText('Active')).toBeVisible();
  });

  test('should toggle node active/inactive', async ({ page, request }) => {
    // First register a node via API
    const email = (await page.evaluate(() => localStorage.getItem('imcloud_token')))!;
    // We need the token to call the API directly
    // Instead, let's register via UI
    await page.getByRole('button', { name: /add node/i }).click();
    await page.getByLabel(/gpu model/i).fill('RTX 4090');
    await page.getByLabel(/vram/i).fill('24');
    await page.getByLabel(/performance score/i).fill('20000');
    await page.getByRole('button', { name: /register node/i }).click();
    await expect(page.getByText('RTX 4090')).toBeVisible({ timeout: 10000 });

    // Click Stop button
    const stopBtn = page.getByRole('button', { name: /stop/i });
    await expect(stopBtn).toBeVisible();
    await stopBtn.click();

    // Status should change to Inactive
    await expect(page.getByText('Inactive')).toBeVisible({ timeout: 5000 });

    // Click Start button
    const startBtn = page.getByRole('button', { name: /start/i });
    await expect(startBtn).toBeVisible();
    await startBtn.click();

    // Status should change back to Active
    await expect(page.getByText('Active')).toBeVisible({ timeout: 5000 });
  });

  test('should cancel adding a node', async ({ page }) => {
    await page.getByRole('button', { name: /add node/i }).click();
    await page.getByLabel(/gpu model/i).fill('Should Not Save');
    await page.getByRole('button', { name: /cancel/i }).click();

    // Modal should close
    await expect(page.getByText('Register New Node')).not.toBeVisible();
    // Node should not appear
    await expect(page.getByText('Should Not Save')).not.toBeVisible();
  });
});
