import { test, expect } from './fixtures';

test.describe('API Integration', () => {
  test('auth register endpoint should work', async ({ request }) => {
    const res = await request.post('/api/v1/auth/register', {
      data: {
        email: `api-test-${Date.now()}@test.com`,
        password: 'testpass123',
        role: 'provider',
      },
    });
    expect(res.ok()).toBeTruthy();
    const body = await res.json();
    expect(body).toHaveProperty('token');
    expect(body).toHaveProperty('user');
    expect(body.user.role).toBe('provider');
  });

  test('auth login endpoint should work', async ({ request }) => {
    const email = `login-api-${Date.now()}@test.com`;
    await request.post('/api/v1/auth/register', {
      data: { email, password: 'testpass123', role: 'consumer' },
    });

    const res = await request.post('/api/v1/auth/login', {
      data: { email, password: 'testpass123' },
    });
    expect(res.ok()).toBeTruthy();
    const body = await res.json();
    expect(body).toHaveProperty('token');
    expect(body.user.email).toBe(email);
  });

  test('auth me endpoint should return user with valid token', async ({ request }) => {
    const res = await request.post('/api/v1/auth/register', {
      data: {
        email: `me-test-${Date.now()}@test.com`,
        password: 'testpass123',
        role: 'provider',
      },
    });
    const { token } = await res.json();

    const meRes = await request.get('/api/v1/auth/me', {
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(meRes.ok()).toBeTruthy();
    const meBody = await meRes.json();
    expect(meBody).toHaveProperty('email');
    expect(meBody.role).toBe('provider');
  });

  test('dashboard stats should require auth', async ({ request }) => {
    const res = await request.get('/api/v1/dashboard/stats');
    expect(res.status()).toBe(401);
  });

  test('dashboard stats should return data for authenticated provider', async ({ request }) => {
    const regRes = await request.post('/api/v1/auth/register', {
      data: {
        email: `stats-prov-${Date.now()}@test.com`,
        password: 'testpass123',
        role: 'provider',
      },
    });
    const { token } = await regRes.json();

    const res = await request.get('/api/v1/dashboard/stats', {
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(res.ok()).toBeTruthy();
    const body = await res.json();
    expect(body).toHaveProperty('totalTasks');
    expect(body).toHaveProperty('totalEarnings');
    expect(body).toHaveProperty('activeProviders');
  });

  test('provider nodes CRUD should work', async ({ request }) => {
    const regRes = await request.post('/api/v1/auth/register', {
      data: {
        email: `nodes-api-${Date.now()}@test.com`,
        password: 'testpass123',
        role: 'provider',
      },
    });
    const { token } = await regRes.json();
    const headers = { Authorization: `Bearer ${token}` };

    // List nodes (empty)
    const listRes = await request.get('/api/v1/dashboard/provider/nodes', { headers });
    expect(listRes.ok()).toBeTruthy();
    const nodes = await listRes.json();
    expect(nodes).toHaveLength(0);

    // Register a node
    const createRes = await request.post('/api/v1/dashboard/provider/nodes', {
      headers,
      data: { gpuModel: 'RTX 3060', vramGb: 12, performanceScore: 10000 },
    });
    expect(createRes.ok()).toBeTruthy();
    const node = await createRes.json();
    expect(node.gpuModel).toBe('RTX 3060');
    expect(node.isActive).toBe(true);

    // Toggle node
    const toggleRes = await request.patch(`/api/v1/dashboard/provider/nodes/${node.id}/toggle`, {
      headers,
      data: { active: false },
    });
    expect(toggleRes.ok()).toBeTruthy();
    const toggled = await toggleRes.json();
    expect(toggled.isActive).toBe(false);
  });

  test('consumer endpoints should reject provider tokens', async ({ request }) => {
    const regRes = await request.post('/api/v1/auth/register', {
      data: {
        email: `reject-prov-${Date.now()}@test.com`,
        password: 'testpass123',
        role: 'provider',
      },
    });
    const { token } = await regRes.json();

    const res = await request.get('/api/v1/dashboard/consumer/tasks', {
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(res.status()).toBe(403);
  });

  test('provider endpoints should reject consumer tokens', async ({ request }) => {
    const regRes = await request.post('/api/v1/auth/register', {
      data: {
        email: `reject-cons-${Date.now()}@test.com`,
        password: 'testpass123',
        role: 'consumer',
      },
    });
    const { token } = await regRes.json();

    const res = await request.get('/api/v1/dashboard/provider/nodes', {
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(res.status()).toBe(403);
  });

  test('consumer spending should return daily data', async ({ request }) => {
    const regRes = await request.post('/api/v1/auth/register', {
      data: {
        email: `spend-api-${Date.now()}@test.com`,
        password: 'testpass123',
        role: 'consumer',
      },
    });
    const { token } = await regRes.json();

    const res = await request.get('/api/v1/dashboard/consumer/spending', {
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(res.ok()).toBeTruthy();
    const body = await res.json();
    expect(body).toHaveProperty('daily');
    expect(body.daily.length).toBeGreaterThan(0);
  });

  test('provider earnings should return daily data', async ({ request }) => {
    const regRes = await request.post('/api/v1/auth/register', {
      data: {
        email: `earn-api-${Date.now()}@test.com`,
        password: 'testpass123',
        role: 'provider',
      },
    });
    const { token } = await regRes.json();

    const res = await request.get('/api/v1/dashboard/provider/earnings', {
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(res.ok()).toBeTruthy();
    const body = await res.json();
    expect(body).toHaveProperty('daily');
    expect(body.daily.length).toBeGreaterThan(0);
  });
});
