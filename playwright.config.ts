// Browser smoke tests, run after each iteration: `pnpm test:e2e`.
//
// Two targets: the production build on 14272, which checks the
// Content-Security-Policy and the app as built and served, and the dev server on
// 14273, which checks the React StrictMode path. One-off test servers take ports
// above 11000, the project's block 4270-4279 shifted by 10000, never the block
// itself, and are not in the hub's manifest (see ~/.claude/CLAUDE.md). The
// user's own dev server on 4270 is left alone.

import { defineConfig, devices } from '@playwright/test';

// E2E_BUILT_PORT and E2E_DEV_PORT move them, so two checkouts can run their tests at once.
export const E2E_PORTS = { built: Number(process.env.E2E_BUILT_PORT ?? 14272), dev: Number(process.env.E2E_DEV_PORT ?? 14273) } as const;
/** `E2E_REUSE=1 pnpm test:e2e` runs against servers already listening on the two ports, for quick repeat runs while writing a test. */
const reuseExistingServer = process.env.E2E_REUSE === '1';

/** The specs that are not for a desktop browser: the phone's, and the command line's. */
const NOT_DESKTOP = /(mobile|cli)\.spec\.ts/;

export default defineConfig({
  testDir: './e2e',
  timeout: 60_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  // Each spec file runs in order in a worker of its own; every test has a fresh browser context.
  workers: process.env.CI ? 2 : 6,
  retries: 0,
  reporter: [['list']],
  use: {
    ...devices['Desktop Chrome'],
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    // The browser specs, against the build and against the dev server.
    { name: 'built', testIgnore: NOT_DESKTOP, use: { baseURL: `http://127.0.0.1:${E2E_PORTS.built}` } },
    { name: 'dev', testIgnore: NOT_DESKTOP, use: { baseURL: `http://127.0.0.1:${E2E_PORTS.dev}` } },
    // A phone against the built app: the three columns collapse into tabs and nothing may scroll sideways.
    { name: 'phone', testMatch: /mobile\.spec\.ts/, use: { ...devices['Pixel 7'], baseURL: `http://127.0.0.1:${E2E_PORTS.built}` } },
    // The command line and the library as built, run as child processes: no browser.
    { name: 'cli', testMatch: /cli\.spec\.ts/ },
  ],
  webServer: [
    {
      command: `pnpm build && pnpm exec vite preview --host 127.0.0.1 --port ${E2E_PORTS.built} --strictPort`,
      url: `http://127.0.0.1:${E2E_PORTS.built}/`,
      reuseExistingServer,
      timeout: 180_000,
    },
    {
      command: `pnpm exec vite --host 127.0.0.1 --port ${E2E_PORTS.dev} --strictPort`,
      url: `http://127.0.0.1:${E2E_PORTS.dev}/`,
      reuseExistingServer,
      timeout: 60_000,
    },
  ],
});
