/**
 * The hand-over of a notebook between main's version of the app and this one. Run it with `npm run test:like-main`
 * (run.js), which takes main out of git first and says where it is in MAIN_ROOT.
 */
import { defineConfig, devices } from '@playwright/test';
import { fileURLToPath } from 'node:url';

const PORT = Number(process.env.HAND_OVER_PORT) || 4213; // not the browser tests' port: both can run at once

export default defineConfig({
  testDir: '.',
  testMatch: '*.spec.js',
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  outputDir: '../../reports/like-main/results',
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    timezoneId: 'Europe/Amsterdam',
    locale: 'nl-NL',
  },
  webServer: {
    command: 'node tests/e2e/server.js',
    cwd: fileURLToPath(new URL('../..', import.meta.url)),
    url: `http://127.0.0.1:${PORT}/index.html`,
    reuseExistingServer: false,
    env: { PORT: String(PORT) },
  },
  projects: [{ name: 'desktop', use: { ...devices['Desktop Chrome'] } }],
});
