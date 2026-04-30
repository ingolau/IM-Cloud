import { test as base, expect } from '@playwright/test';

// Extend test to provide authenticated state helpers
type DashboardFixtures = {
  authedPage: import('@playwright/test').Page;
  providerToken: string;
  consumerToken: string;
};

const test = base.extend<DashboardFixtures>({
  providerToken: async ({ request }, use) => {
    const res = await request.post('/api/v1/auth/register', {
      data: {
        email: `provider-${Date.now()}@test.com`,
        password: 'testpass123',
        role: 'provider',
      },
    });
    const body = await res.json();
    await use(body.token);
  },
  consumerToken: async ({ request }, use) => {
    const res = await request.post('/api/v1/auth/register', {
      data: {
        email: `consumer-${Date.now()}@test.com`,
        password: 'testpass123',
        role: 'consumer',
      },
    });
    const body = await res.json();
    await use(body.token);
  },
});

export { test, expect };
