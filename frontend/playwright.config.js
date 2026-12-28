import { defineConfig } from '@playwright/test';

// Run through `npm run test:e2e` (e2e/run.mjs prepares the database and backend binary).
const API_PORT = process.env.E2E_API_PORT || '8090';
const WEB_PORT = process.env.E2E_WEB_PORT || '5190';

export default defineConfig({
  testDir: 'e2e',
  workers: 1,
  timeout: 60_000,
  expect: { timeout: 7_000 },
  reporter: 'list',
  use: {
    baseURL: `http://localhost:${WEB_PORT}`,
    // Installed browser, so no Playwright browser download.
    channel: process.env.E2E_CHANNEL || (process.platform === 'win32' ? 'msedge' : 'chrome'),
    trace: 'retain-on-failure',
  },
  webServer: [
    {
      command: `"${process.env.E2E_SERVER_BIN}"`,
      url: `http://localhost:${API_PORT}/health`,
      reuseExistingServer: false,
    },
    {
      command: `npm run dev -- --port ${WEB_PORT} --strictPort`,
      url: `http://localhost:${WEB_PORT}`,
      reuseExistingServer: false,
      env: { API_PROXY_TARGET: `http://localhost:${API_PORT}` },
    },
  ],
});
