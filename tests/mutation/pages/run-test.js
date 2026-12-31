/** Runs one collected test (collector.js) on a fresh page, with one planted bug switched on, or none. */
import config from '../../../playwright.config.js';
import { RULES, watchPage } from '../../e2e/fixtures.js';
import { Skipped } from './collector.js';

/** The devices of the browser tests that are in Chrome, by project name: { desktop, 'iphone-chrome' }. */
export const DEVICES = Object.fromEntries(
  config.projects
    .filter((project) => project.use.defaultBrowserType === 'chromium')
    .map(({ name, use: { defaultBrowserType: _, ...use } }) => [name, { ...use, timezoneId: config.use.timezoneId, locale: config.use.locale }]),
);

/** A bug can make a test wait for something that never comes. A page without bugs is ready long before this. */
const TEST_MS = 60_000;
const ACTION_MS = 4000;

/** Whether a test is not for this device: a rule of the app runs on the desktop only, and some skip themselves. */
function isSkipped(entry, project) {
  if (project !== 'desktop' && entry.tag === RULES.tag) return true;
  return entry.scope.skips.some((when) => when({ isMobile: project !== 'desktop', browserName: 'chromium' }));
}

/**
 * Runs `entry` on a device. `bug`: the id of the mutant to switch on, or null; `limit`: how often its code may run,
 * so a loop that never ends stops. Returns { skipped }, or { ok, error, ms, seen }: `seen` counts, without a bug,
 * how often the place of each mutant ran (mutant id → times).
 */
export async function runTest(entry, project, { browser, baseURL, testInfo, bug = null, limit = 0 }) {
  if (isSkipped(entry, project)) return { skipped: true };
  const use = { ...DEVICES[project], baseURL, ...entry.scope.use };
  const contexts = [];
  const pages = [];
  const seen = {};

  const newContext = async (more = {}) => {
    const made = await browser.newContext({ ...use, ...more });
    made.setDefaultTimeout(ACTION_MS);
    contexts.push(made);
    return made;
  };
  /** Adds up what a page ran, before it is gone. */
  const count = async (page) => {
    if (bug !== null || page.isClosed()) return;
    const ran = await page.evaluate(() => /** @type {any} */ (window).__stryker__?.mutantCoverage?.static ?? {}).catch(() => ({}));
    for (const [id, times] of Object.entries(ran)) seen[id] = (seen[id] || 0) + times;
  };
  const watched = async (page) => {
    const errors = await watchPage(page);
    await page.addInitScript(([activeMutant, hitLimit]) => {
      /** @type {any} */ (window).__stryker__ = activeMutant === null ? {} : { activeMutant, hitCount: 0, hitLimit };
    }, /** @type {[string | null, number]} */ ([bug, limit]));
    for (const load of ['goto', 'reload']) {
      const original = page[load].bind(page);
      page[load] = async (...args) => { await count(page); return original(...args); };
    }
    pages.push({ page, errors });
    return page;
  };

  const run = async () => {
    const context = await newContext();
    const args = {
      page: await watched(await context.newPage()),
      context,
      // A test that asks the browser for another page or context gets one like its own.
      browser: { newContext, newPage: async (more) => (await newContext(more)).newPage() },
      watched,
      newTab: async () => watched(await context.newPage()),
      isMobile: project !== 'desktop',
      browserName: 'chromium',
    };
    const info = { project: { name: project, use }, outputPath: (...parts) => testInfo.outputPath(...parts) };
    for (const hook of entry.scope.hooks) await hook(args, info);
    await entry.body(args, info);
    for (const { page } of pages) await count(page);
    const errors = pages.flatMap((p) => p.errors);
    if (errors.length) throw new Error(`errors on the page: ${errors[0]}`);
  };

  const started = Date.now();
  let timer;
  try {
    const tooLong = new Promise((_resolve, reject) => { timer = setTimeout(() => reject(new Error('took too long')), TEST_MS); });
    await Promise.race([run(), tooLong]);
    return { ok: true, ms: Date.now() - started, seen };
  } catch (error) {
    if (error instanceof Skipped) return { skipped: true };
    return { ok: false, ms: Date.now() - started, error: String(error.message).split('\n')[0] };
  } finally {
    clearTimeout(timer);
    await Promise.all(contexts.map((c) => c.close().catch(() => {})));
  }
}
