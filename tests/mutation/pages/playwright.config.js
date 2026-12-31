/**
 * The two rounds of the page mutation test. Run it with `npm run test:mutation:pages` (run.js), not on its own.
 *
 *   ROUND=dry      every browser test once, on the page with its bugs switched off: which test runs which code
 *   ROUND=bugs     one Playwright test per planted bug: does any browser test notice it?
 */
import { defineConfig } from '@playwright/test';
import { fileURLToPath } from 'node:url';

const PORT = Number(process.env.MUTATION_PORT) || 4193; // not the browser tests' port: both can run at once
const ROOT = fileURLToPath(new URL('../../..', import.meta.url));

export default defineConfig({
  testDir: '.',
  testMatch: `${process.env.ROUND || 'dry'}.spec.js`,
  fullyParallel: true,
  retries: process.env.ROUND === 'dry' ? 1 : 0,
  workers: Number(process.env.WORKERS) || undefined,
  timeout: 60 * 60_000, // one bug can take every browser test; run-test.js stops a test that hangs
  expect: { timeout: 3000 },
  outputDir: '../../../reports/mutation-pages/results',
  reporter: [[process.env.CI ? 'dot' : 'line']],
  use: { baseURL: `http://127.0.0.1:${PORT}` },
  webServer: {
    command: 'node tests/e2e/server.js',
    cwd: ROOT,
    url: `http://127.0.0.1:${PORT}/index.html`,
    reuseExistingServer: false,
    env: { PORT: String(PORT), APP_ROOT: 'reports/mutation-pages/app' },
  },
});
