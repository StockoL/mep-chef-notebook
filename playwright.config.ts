/**
 * Browser tests (GUS_ARCHITECTURE §16): integrated journeys on the built app
 * (`vite preview`, so the service worker and offline behaviour are real), at
 * phone and desk widths, with axe. Browser automation is not device evidence:
 * device checks are in docs/gus/DEVICE_CHECKS.md.
 *
 * Locally this uses the installed Chrome; in CI, Playwright's Chromium.
 */
import { defineConfig, devices } from '@playwright/test';

const channel = process.env.CI ? undefined : 'chrome';

export default defineConfig({
  testDir: './e2e',
  timeout: 30_000,
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: 'http://localhost:4174',
    trace: 'retain-on-failure',
    locale: 'en-GB',
  },
  projects: [
    { name: 'phone-390', use: { ...devices['Pixel 7'], viewport: { width: 390, height: 844 }, channel } },
    { name: 'phone-320', use: { ...devices['Pixel 7'], viewport: { width: 320, height: 640 }, channel } },
    { name: 'desk-1400', use: { ...devices['Desktop Chrome'], viewport: { width: 1400, height: 900 }, channel } },
  ],
  webServer: {
    // A test-kind build, served as production would be.
    command: 'npm run build && npm run preview',
    url: 'http://localhost:4174',
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
    env: { VITE_GUS_DEPLOYMENT: 'test' },
  },
});
