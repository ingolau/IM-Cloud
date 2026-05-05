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
    await expect(page.getByRole('button', { name: /add node/i }).first()).toBeVisible();
  });

  test('should open add node modal', async ({ page }) => {
    await page.getByRole('button', { name: /add node/i }).first().click();
    await expect(page.getByText('Register New Node')).toBeVisible();
    await expect(page.getByLabel(/gpu model/i)).toBeVisible();
    await expect(page.getByLabel(/vram/i)).toBeVisible();
    await expect(page.getByLabel(/performance score/i)).toBeVisible();
  });

  test('should register a new GPU node', async ({ page }) => {
    await page.getByRole('button', { name: /add node/i }).first().click();
    await page.getByLabel(/gpu model/i).fill('RTX 3060');
    await page.getByLabel(/vram/i).fill('12');
    await page.getByLabel(/performance score/i).fill('10000');
    await page.getByRole('button', { name: /register node/i }).click();

    // Modal should close and node card should appear
    await expect(page.getByText('RTX 3060')).toBeVisible({ timeout: 10000 });
    await expect(page.getByText('12 GB')).toBeVisible();
    await expect(page.getByText('10,000')).toBeVisible();
    // New node shows Offline since no heartbeat yet
    await expect(page.getByText('Offline')).toBeVisible();
  });

  test('should delete a node', async ({ page }) => {
    // Register a node via UI
    await page.getByRole('button', { name: /add node/i }).first().click();
    await page.getByLabel(/gpu model/i).fill('RTX 4090');
    await page.getByLabel(/vram/i).fill('24');
    await page.getByLabel(/performance score/i).fill('20000');
    await page.getByRole('button', { name: /register node/i }).click();
    await expect(page.getByText('RTX 4090')).toBeVisible({ timeout: 10000 });

    // Find the node card and click its delete button (last button in the card)
    const card = page.locator('.grid > div').filter({ hasText: 'RTX 4090' });
    await card.locator('button').click();

    // Confirm modal should appear
    await expect(page.getByText(/are you sure/i)).toBeVisible({ timeout: 5000 });
    await page.getByRole('button', { name: /delete node/i }).click();

    // Node should disappear from the grid (use heading to avoid modal text match)
    await expect(page.getByRole('heading', { name: 'RTX 4090' })).not.toBeVisible({ timeout: 5000 });
  });

  test('should cancel adding a node', async ({ page }) => {
    await page.getByRole('button', { name: /add node/i }).first().click();
    await page.getByLabel(/gpu model/i).fill('Should Not Save');
    await page.getByRole('button', { name: /cancel/i }).click();

    // Modal should close
    await expect(page.getByText('Register New Node')).not.toBeVisible();
    // Node should not appear
    await expect(page.getByText('Should Not Save')).not.toBeVisible();
  });
});
