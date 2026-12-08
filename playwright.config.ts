import { defineConfig, devices } from '@playwright/test';
import { API_PORT, E2E_DEMO_PASSCODE, E2E_SESSION_SECRET } from './tests/e2e/demo-env.js';

const PORT = 4173;
const isCI = Boolean(process.env['CI']);
// Hosted smoke (T-015): set only by Andrei against the deployed demo, never in CI.
const BASE_URL = process.env['BASE_URL'];

export default BASE_URL
  ? defineConfig({
      testDir: 'tests/e2e',
      testMatch: /smoke\.spec\.ts/,
      retries: 0,
      // The passcode must never be persisted: list reporter only, no trace, video or screenshot.
      reporter: 'list',
      use: { baseURL: BASE_URL, trace: 'off', video: 'off', screenshot: 'off' },
      projects: [{ name: 'smoke', use: { ...devices['Desktop Chrome'] } }],
    })
  : defineConfig({
      testDir: 'tests/e2e',
      forbidOnly: isCI,
      retries: isCI ? 1 : 0,
      reporter: isCI ? [['list'], ['html', { open: 'never' }]] : 'list',
      use: { baseURL: `http://127.0.0.1:${String(PORT)}`, trace: 'retain-on-failure' },
      // One shared in-memory API per run. `editing` writes to Harbor, so it starts only after
      // every read-only spec has finished (T-012 isolation). The hosted smoke is ignored here.
      projects: [
        {
          name: 'chromium',
          use: { ...devices['Desktop Chrome'] },
          testIgnore: /(editing|smoke)\.spec\.ts/,
        },
        {
          name: 'editing',
          use: { ...devices['Desktop Chrome'] },
          testMatch: /editing\.spec\.ts/,
          dependencies: ['chromium'],
        },
        {
          // Present only so `npm run test:e2e -- smoke` reports the spec as skipped locally.
          name: 'smoke',
          use: { ...devices['Desktop Chrome'] },
          testMatch: /smoke\.spec\.ts/,
        },
      ],
      webServer: [
        {
          // Real API on in-memory PGlite seeded with the C-07 demo. Fake values only (T-010).
          command: 'npx tsx --conditions=@cg/source apps/api/src/main.ts',
          url: `http://127.0.0.1:${String(API_PORT)}/api/health`,
          env: {
            CG_LOCAL_DEV: '1',
            DEMO_MODE: 'true',
            DEMO_PASSCODE: E2E_DEMO_PASSCODE,
            SESSION_SECRET: E2E_SESSION_SECRET,
          },
          // Never reuse: a running API may hold real data, and reuse accumulates sign-in
          // failures until the 10/10-min rate limit trips (T-010 review/security).
          reuseExistingServer: false,
          timeout: 120_000,
        },
        {
          // Builds first so `npm run test:e2e` works on its own. Preview proxies /api to the API.
          command:
            'npm run build -w packages/core && npm run build -w apps/web && npm run preview -w apps/web',
          url: `http://127.0.0.1:${String(PORT)}`,
          reuseExistingServer: !isCI,
          timeout: 120_000,
        },
      ],
    });
