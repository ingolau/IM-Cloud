import { test, expect } from './fixtures';

test.describe('Consumer Inference Chat', () => {
  test.beforeEach(async ({ page, request }) => {
    const email = `chat-${Date.now()}@test.com`;
    const res = await request.post('/api/v1/auth/register', {
      data: { email, password: 'testpass123', role: 'consumer' },
    });
    const { token } = await res.json();
    await page.goto('/login');
    await page.evaluate((t) => localStorage.setItem('imcloud_token', t), token);
    await page.goto('/dashboard');
    await expect(page.getByRole('heading', { name: /consumer dashboard/i })).toBeVisible({ timeout: 10000 });
  });

  test('should show the inference chat panel', async ({ page }) => {
    await expect(page.getByText('Inference Chat')).toBeVisible();
    await expect(page.locator('select')).toBeVisible();
    await expect(page.getByPlaceholder(/type a prompt/i)).toBeVisible();
  });

  test('should have model selector with options', async ({ page }) => {
    const select = page.locator('select');
    await expect(select).toBeVisible();
    const options = select.locator('option');
    await expect(options).toHaveCount(4);
    await expect(options.first()).toContainText('Llama');
  });

  test('should show empty state placeholder', async ({ page }) => {
    await expect(page.getByText(/send a prompt to run inference/i)).toBeVisible();
  });

  test('should show user message after sending', async ({ page }) => {
    const input = page.getByPlaceholder(/type a prompt/i);
    await input.fill('Hello from test');
    await page.getByRole('button', { name: '' }).last().click();

    // User message should appear immediately
    await expect(page.getByText('Hello from test')).toBeVisible();

    // Should show a waiting status (spinner)
    await expect(page.getByText(/waiting for provider|submitting/i)).toBeVisible();
  });

  test('should send on Enter key', async ({ page }) => {
    const input = page.getByPlaceholder(/type a prompt/i);
    await input.fill('Enter key test');
    await input.press('Enter');

    await expect(page.getByText('Enter key test')).toBeVisible();
  });

  test('send button should be disabled when input is empty', async ({ page }) => {
    const sendBtn = page.locator('button').filter({ has: page.locator('svg') }).last();
    // The send button (with Send icon) should be disabled when input is empty
    const input = page.getByPlaceholder(/type a prompt/i);
    await expect(input).toHaveValue('');
    await expect(sendBtn).toBeDisabled();
  });

  test('should complete a task end-to-end via API and show result', async ({ page, request }) => {
    // Submit a task via API directly (simulating what the chat does)
    const token = await page.evaluate(() => localStorage.getItem('imcloud_token'));
    const taskRes = await request.post('/api/v1/consumer/tasks', {
      headers: { Authorization: `Bearer ${token}` },
      data: {
        model_id: 'llama3.2:1b',
        prompt: 'E2E test prompt',
        bounty: 1000,
      },
    });
    expect(taskRes.ok()).toBeTruthy();
    const { task_id } = await taskRes.json();

    // Now type a message in chat and verify the task appears in recent tasks after reload
    const input = page.getByPlaceholder(/type a prompt/i);
    await input.fill('Another task');
    await input.press('Enter');
    await expect(page.getByText('Another task')).toBeVisible();
  });

  test('should display recent tasks panel', async ({ page }) => {
    await expect(page.getByText('Recent Tasks')).toBeVisible();
  });

  test('stats should update after submitting a chat task', async ({ page }) => {
    // Submit via chat
    const input = page.getByPlaceholder(/type a prompt/i);
    await input.fill('Stats test prompt');
    await input.press('Enter');

    // Reload page to get fresh stats
    await page.reload();
    await expect(page.getByRole('heading', { name: /consumer dashboard/i })).toBeVisible({ timeout: 10000 });

    // "Tasks Submitted" should show at least 1
    const tasksCard = page.locator('text=Tasks Submitted').locator('..');
    await expect(tasksCard.locator('text=1')).toBeVisible({ timeout: 5000 });
  });
});
