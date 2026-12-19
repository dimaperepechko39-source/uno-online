import { defineConfig, devices } from '@playwright/test';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

/**
 * Browser tests against a real server (production build, fresh database each run).
 *   npm run build && npm run test:e2e
 */
// Same value in the runner and its workers (they inherit the environment).
process.env.UNO_E2E_RUN ??= String(Date.now());
const run = process.env.UNO_E2E_RUN;
export const E2E_DATA_DIR = join(tmpdir(), `uno-e2e-${run}`);
export const E2E_SERVER_LOG = join(tmpdir(), `uno-e2e-${run}.log`);
const PORT = Number(process.env.E2E_PORT ?? 3100);
export const E2E_ADMIN = 'admin-e2e@example.com';

export default defineConfig({
  testDir: './e2e',
  // One server, one database: tests run one after another.
  workers: 1,
  fullyParallel: false,
  timeout: 120_000,
  expect: { timeout: 10_000 },
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['github'], ['list']] : 'list',
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: 'off',
    screenshot: 'only-on-failure',
    ...devices['Desktop Chrome'],
    launchOptions: process.env.PW_CHROMIUM_PATH ? { executablePath: process.env.PW_CHROMIUM_PATH } : {},
  },
  webServer: {
    // The server prints emails (verification links) to its log; the tests read them from there.
    command: `npx tsx server/index.ts > "${E2E_SERVER_LOG}" 2>&1`,
    url: `http://localhost:${PORT}/uk`,
    timeout: 120_000,
    reuseExistingServer: false,
    env: {
      PORT: String(PORT),
      DATA_DIR: E2E_DATA_DIR,
      BETTER_AUTH_URL: `http://localhost:${PORT}`,
      ADMIN_EMAILS: E2E_ADMIN,
      DATABASE_URL: '',
      AUTH_RATE_LIMIT: 'off',
      // No web.if.ua portal in the tests: players sign up here through the auth API.
      E2E_LOCAL_AUTH: 'on',
    },
  },
});
