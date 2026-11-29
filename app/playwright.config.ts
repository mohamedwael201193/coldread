// Playwright e2e (plan §8.9). Runs against the built app served by
// `vite preview` on :4173, or against E2E_URL when set (deployed URL).
// Projects: chromium-390, webkit-390, chromium-1440.
import { defineConfig, devices } from '@playwright/test';

const E2E_URL = process.env.E2E_URL;

export default defineConfig({
  testDir: './e2e',
  timeout: 120_000,
  // WebKit headless shell on this VM cold-loads the 706 kB qore chunk in
  // ~9 s; 15 s is too tight under parallel load. 30 s is the measured need.
  expect: { timeout: 30_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [['list']],
  use: {
    baseURL: E2E_URL ?? 'http://localhost:4180',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  webServer: E2E_URL
    ? undefined
    : {
        // Port 4180: 4173 is taken by another project's preview on this VM.
        // Host is pinned to 127.0.0.1: the default binds ::1 only, which the
        // headless browsers do not resolve for localhost.
        command: 'npm run preview',
        url: 'http://localhost:4180',
        reuseExistingServer: true,
        timeout: 60_000,
      },
  projects: [
    { name: 'chromium-390', use: { ...devices['Pixel 7'], browserName: 'chromium' } },
    { name: 'webkit-390', use: { ...devices['iPhone 14'], browserName: 'webkit' } },
    { name: 'chromium-1440', use: { viewport: { width: 1440, height: 900 }, browserName: 'chromium' } },
  ],
});
