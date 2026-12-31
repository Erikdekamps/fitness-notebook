/**
 * Checks the site after a deploy: is the new version live, and does it work there?
 *
 *   npm run site && LIVE_URL=https://erikdekamps.github.io/fitness-notebook/ npm run test:live
 *
 * The deploy (.github/workflows/pages.yml) runs this as its last step. It uses a browser of its own, with nothing saved in it.
 */
import { defineConfig, devices } from '@playwright/test';

if (!process.env.LIVE_URL) throw new Error('Say which site to check: LIVE_URL=https://...');

export default defineConfig({
  testDir: '.',
  testMatch: 'live.spec.js',
  retries: 2, // the network is part of this test
  timeout: 90_000,
  outputDir: '../../reports/live/results',
  reporter: [['list']],
  use: {
    baseURL: process.env.LIVE_URL.replace(/\/*$/, '/'),
    timezoneId: 'Europe/Amsterdam',
    locale: 'nl-NL',
  },
  projects: [{ name: 'iphone', use: { ...devices['iPhone 13'] } }],
});
