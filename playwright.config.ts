// Browser smoke tests, run after each iteration: `pnpm test:e2e`.
//
// Two targets: the production build on 14272, which checks the
// Content-Security-Policy and the app as built and served, and the dev server on
// 14273, which checks the React StrictMode path. One-off test servers take ports
// above 11000, the project's block 4270-4279 shifted by 10000, never the block
// itself, and are not in the hub's manifest (see ~/.claude/CLAUDE.md). The
// user's own dev server on 4270 is left alone.

import { defineConfig, devices } from '@playwright/test';

export const E2E_PORTS = { built: 14272, dev: 14273 } as const;

export default defineConfig({
  testDir: './e2e',
  timeout: 60_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [['list']],
  use: {
    ...devices['Desktop Chrome'],
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'built', testMatch: /smoke\.spec\.ts/, use: { baseURL: `http://127.0.0.1:${E2E_PORTS.built}` } },
    { name: 'dev', testMatch: /smoke\.spec\.ts/, use: { baseURL: `http://127.0.0.1:${E2E_PORTS.dev}` } },
    // A phone against the built app: the three columns collapse into tabs and nothing may scroll sideways.
    { name: 'phone', testMatch: /mobile\.spec\.ts/, use: { ...devices['Pixel 7'], baseURL: `http://127.0.0.1:${E2E_PORTS.built}` } },
  ],
  webServer: [
    {
      command: `pnpm build && pnpm exec vite preview --host 127.0.0.1 --port ${E2E_PORTS.built} --strictPort`,
      url: `http://127.0.0.1:${E2E_PORTS.built}/`,
      reuseExistingServer: false,
      timeout: 180_000,
    },
    {
      command: `pnpm exec vite --host 127.0.0.1 --port ${E2E_PORTS.dev} --strictPort`,
      url: `http://127.0.0.1:${E2E_PORTS.dev}/`,
      reuseExistingServer: false,
      timeout: 60_000,
    },
  ],
});
