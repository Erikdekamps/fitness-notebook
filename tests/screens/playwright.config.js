/**
 * The screenshot check: every main screen of the app, on an iPhone in Safari (WebKit), compared with main.
 * Run it with `npm run test:screens` (tests/screens/run.js), not on its own: run.js first takes the
 * screenshots of main, then the ones of this copy, on the same machine, so fonts and drawing are the same.
 *
 *   SCREENS_SIDE   base: take the screenshots of main (APP_ROOT) and keep them as the ones to compare with
 *                  head: take the screenshots of this copy, keep them too, and compare
 *   APP_ROOT       the copy of the app to serve (tests/e2e/server.js)
 */
import { defineConfig, devices } from '@playwright/test';
import { fileURLToPath } from 'node:url';

export const SCREENS_DIR = fileURLToPath(new URL('../../reports/screens/', import.meta.url));
const PORT = Number(process.env.SCREENS_PORT) || 4183; // not the browser tests' port: both can run at once

export default defineConfig({
  testDir: '.',
  testMatch: '*.spec.js',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: 0, // a screenshot that differs is not a flaky test
  workers: process.env.CI ? 4 : undefined, // a GitHub runner has 4 CPUs
  outputDir: '../../reports/screens/results',
  reporter: [['list'], ['json', { outputFile: `../../reports/screens/${process.env.SCREENS_SIDE || 'head'}.json` }]],
  snapshotPathTemplate: `${SCREENS_DIR}base/{arg}{ext}`,
  expect: {
    toHaveScreenshot: { animations: 'disabled', caret: 'hide', scale: 'device', maxDiffPixels: 0 },
  },
  use: {
    ...devices['iPhone 13'],
    deviceScaleFactor: 2,
    baseURL: `http://127.0.0.1:${PORT}`,
    timezoneId: 'Europe/Amsterdam',
    locale: 'nl-NL',
    trace: 'off',
  },
  webServer: {
    command: 'node tests/e2e/server.js',
    cwd: fileURLToPath(new URL('../..', import.meta.url)),
    url: `http://127.0.0.1:${PORT}/index.html`,
    reuseExistingServer: false,
    env: { PORT: String(PORT), APP_ROOT: process.env.APP_ROOT || '.' },
  },
});
