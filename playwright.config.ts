import { defineConfig, devices } from '@playwright/test';

/**
 * End-to-end tests run against a production build (`npm run build` first) and a
 * throwaway local MongoDB seeded by `npm run test:e2e:seed`. See tests/e2e/README.md.
 */
const PORT = Number(process.env.E2E_PORT || 3100);
/** Stand-in for the storage of the work timer screenshots. */
const STORE_PORT = PORT + 99;
/** Stand-in for the AI providers, for the Copilot. */
const AI_PORT = PORT + 98;
/** Stand-in for a mail account, see fixtures.ts for its other two ports. */
const MAIL_PORT = PORT + 97;
const baseURL = process.env.E2E_BASE_URL || `http://localhost:${PORT}`;

export default defineConfig({
  testDir: './tests/e2e',
  testMatch: /.*\.spec\.ts$/,
  fullyParallel: false,
  workers: 1,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  timeout: 60_000,
  expect: { timeout: 15_000 },
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'setup', testMatch: /auth\.setup\.ts$/ },
    {
      name: 'chromium',
      dependencies: ['setup'],
      use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } },
    },
  ],
  webServer: process.env.E2E_BASE_URL
    ? undefined
    : [
        {
          command: 'node tests/e2e/picture-store.mjs',
          url: `http://127.0.0.1:${STORE_PORT}/count`,
          env: { PICTURE_STORE_PORT: String(STORE_PORT) },
          reuseExistingServer: !process.env.CI,
        },
        {
          command: 'node tests/e2e/ai-mock.mjs',
          url: `http://127.0.0.1:${AI_PORT}/sent`,
          env: { AI_MOCK_PORT: String(AI_PORT) },
          reuseExistingServer: !process.env.CI,
        },
        {
          command: 'node tests/e2e/mail-mock.mjs',
          url: `http://127.0.0.1:${MAIL_PORT}/sent`,
          env: { MAIL_MOCK_PORT: String(MAIL_PORT) },
          reuseExistingServer: !process.env.CI,
        },
        {
          command: `npx next start -p ${PORT}`,
          url: `${baseURL}/login`,
          env: {
            AI_TEST_URL: `http://127.0.0.1:${AI_PORT}`,
            SCREENSHOT_S3_ENDPOINT: `http://127.0.0.1:${STORE_PORT}`,
            SCREENSHOT_S3_BUCKET: 'e2e',
            SCREENSHOT_S3_KEY_ID: 'e2e',
            SCREENSHOT_S3_SECRET: 'e2e',
          },
          reuseExistingServer: !process.env.CI,
          timeout: 120_000,
        },
      ],
});
