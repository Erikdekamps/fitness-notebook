/** The site as people get it, after a deploy. Run it with `npm run test:live`: see playwright.config.js here. */
import { readFileSync } from 'node:fs';
import { test, expect } from '../e2e/fixtures.js';
import { addLine, lastDay, startDate } from '../e2e/app.js';

const built = readFileSync(new URL('../../_site/index.html', import.meta.url), 'utf8');

/** An address nobody asked for before, so no server on the way hands out an old copy. */
const fresh = () => `index.html?check=${Date.now()}-${Math.random().toString(36).slice(2)}`;

test('the version that is live is the one that was just built', async ({ request }) => {
  test.setTimeout(6 * 60_000);
  await expect(async () => {
    const answer = await request.get(fresh());
    expect(answer.status()).toBe(200);
    expect(await answer.text() === built, 'the live page is the page that was built').toBe(true);
  }).toPass({ timeout: 5 * 60_000, intervals: [2000, 5000, 10_000] }); // a deploy can take a while to reach every server
});

test('it opens, in its own handwriting, and what you write is still there after a reload', async ({ page }) => {
  await page.goto(fresh());
  await expect(page.locator('#lines .row').first()).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  expect(await page.evaluate(() => [...document.fonts].map((font) => font.status))).toEqual(['loaded']);
  await startDate(page);
  await addLine(page, { machine: 'Fly', kg: '20', reps: '10' });
  await page.reload();
  expect(await lastDay(page)).toEqual(['Fly']);
});
