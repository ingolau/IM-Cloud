import { test, expect } from './fixtures';

test.describe('Consumer Spending After Task Completion', () => {
  let consumerToken: string;

  test.beforeEach(async ({ page, request }) => {
    const email = `spend-flow-${Date.now()}@test.com`;
    const res = await request.post('/api/v1/auth/register', {
      data: { email, password: 'testpass123', role: 'consumer' },
    });
    const body = await res.json();
    consumerToken = body.token;

    await page.goto('/login');
    await page.evaluate((t) => localStorage.setItem('imcloud_token', t), consumerToken);
    await page.goto('/spending');
    await expect(page.getByRole('heading', { name: 'Spending', exact: true })).toBeVisible({ timeout: 10000 });
  });

  test('should show zero spending for a new consumer', async ({ page }) => {
    // Total Spent card should show 0.000000 IMC
    const totalSpentCard = page.locator('text=Total Spent').locator('..');
    await expect(totalSpentCard.locator('text=0.000000 IMC')).toBeVisible();

    // Empty state message should be visible
    await expect(page.getByText(/no spending data yet/i)).toBeVisible();
  });

  test('should show spending after creating a task via API', async ({ request, page }) => {
    // Create a task via the API (simulates dashboard chat submission)
    const bounty = 2_000_000_000; // 2 IMC
    const taskRes = await request.post('/api/v1/consumer/tasks', {
      headers: { Authorization: `Bearer ${consumerToken}` },
      data: {
        model_id: 'llama3-8b',
        prompt: 'Spending E2E test',
        bounty,
      },
    });
    expect(taskRes.ok()).toBeTruthy();

    // Reload the spending page to fetch fresh data
    await page.reload();
    await expect(page.getByRole('heading', { name: 'Spending', exact: true })).toBeVisible({ timeout: 10000 });

    // Total Spent should now reflect the bounty (2 IMC = 2,000,000,000 lamports / 1e9)
    const totalSpentCard = page.locator('text=Total Spent').locator('..');
    await expect(totalSpentCard.locator('text=2.000000 IMC')).toBeVisible({ timeout: 5000 });

    // The empty state message should be gone
    await expect(page.getByText(/no spending data yet/i)).not.toBeVisible();

    // The chart section should be visible (not the empty state)
    await expect(page.getByRole('heading', { name: 'Spending Over Time' })).toBeVisible();
  });

  test('should accumulate spending across multiple tasks', async ({ request, page }) => {
    // Create two tasks
    const bounty1 = 1_500_000_000; // 1.5 IMC
    const bounty2 = 500_000_000;   // 0.5 IMC

    await request.post('/api/v1/consumer/tasks', {
      headers: { Authorization: `Bearer ${consumerToken}` },
      data: { model_id: 'llama3-8b', prompt: 'First task', bounty: bounty1 },
    });

    await request.post('/api/v1/consumer/tasks', {
      headers: { Authorization: `Bearer ${consumerToken}` },
      data: { model_id: 'llama3-8b', prompt: 'Second task', bounty: bounty2 },
    });

    // Reload the spending page
    await page.reload();
    await expect(page.getByRole('heading', { name: 'Spending', exact: true })).toBeVisible({ timeout: 10000 });

    // Total should be 2 IMC (1.5 + 0.5)
    const totalSpentCard = page.locator('text=Total Spent').locator('..');
    await expect(totalSpentCard.locator('text=2.000000 IMC')).toBeVisible({ timeout: 5000 });
  });

  test('should update spending stat on dashboard after task creation', async ({ request, page }) => {
    // Create a task
    const bounty = 3_000_000_000; // 3 IMC
    await request.post('/api/v1/consumer/tasks', {
      headers: { Authorization: `Bearer ${consumerToken}` },
      data: { model_id: 'llama3-8b', prompt: 'Dashboard stat test', bounty },
    });

    // Navigate to the consumer dashboard
    await page.goto('/dashboard');
    await expect(page.getByRole('heading', { name: /consumer dashboard/i })).toBeVisible({ timeout: 10000 });

    // The Total Spent stat on the dashboard should reflect the task bounty
    await expect(page.locator('text=3.000000 IMC').first()).toBeVisible({ timeout: 5000 });
  });
});
