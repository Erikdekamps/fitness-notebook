/**
 * The hand-over: the same browser, with the same saved notebook, first gets main's version of the app and then this one,
 * as happens on a phone after a merge. And the other way around, as happens when that merge is taken back.
 */
import { test, expect, TODAY } from '../e2e/fixtures.js';
import * as here from '../e2e/app.js';

const MAIN = process.env.MAIN_ROOT;
if (!MAIN) throw new Error('Run this with `npm run test:like-main`: it needs main taken out of git.');

/** How to use each version: main with its own helpers, for a button may be called differently there. */
const VERSIONS = {
  here: { root: null, use: here },
  main: { root: MAIN, use: { ...here, ...(await import(`${MAIN}tests/e2e/app.js`)) } },
};

/** Loads a version of the app on the same address, so it finds what the other one saved. */
async function load(page, version) {
  const { root } = VERSIONS[version];
  await page.unroute('**/*');
  if (root) await page.route('**/*', (route) => route.fulfill({ path: root + new URL(route.request().url()).pathname.slice(1) }));
  await page.goto('/index.html');
  await expect(page.locator('#notebook')).toBeVisible();
}

const KEYS = { notebook: 'fitness-notebook.v1', prefs: 'fitness-notebook.prefs.v1', timer: 'fitness-notebook.timer.v1' };
const storage = (page) => page.evaluate((keys) => Object.fromEntries(Object.entries(keys).map(([name, key]) => [name, JSON.parse(localStorage.getItem(key))])), KEYS);

/** Writes a day in a version of the app the way a person does: a plan, a day from it, sets, a line of your own, settings. */
async function write(page, version, { plan, text, reps }) {
  const { use } = VERSIONS[version];
  await use.openMachines(page);
  await page.getByRole('button', { name: 'tap here to add a plan' }).click();
  await page.getByRole('textbox', { name: 'Name of the plan' }).fill(plan);
  await use.actionButton(page).click();
  await page.getByRole('button', { name: 'tap here to add a machine' }).click();
  await use.pick(page, 'Machine', 'Leg press');
  await use.actionButton(page).click();
  await page.keyboard.press('Escape');
  await use.backTo(page, 'machines');
  await use.openSettings(page);
  await page.getByRole('radio', { name: 'Large' }).click();
  await page.getByRole('button', { name: '15 seconds more' }).click();
  await use.backTo(page, 'notebook');
  await use.startDate(page, plan);
  await use.actionButton(page).click(); // a set on the first machine of the plan
  await page.keyboard.press('Escape');
  await use.addLine(page, { text });
  await use.addLine(page, { machine: 'Fly', kg: '20', reps });
}

/** Everything in `before` is still in `after`: every line, plan and machine, in the same order, with every field as it was. */
function expectAllThere(before, after) {
  for (const list of ['lines', 'plans', 'machines']) {
    const kept = after.notebook[list].filter((item) => before.notebook[list].some((old) => old.id === item.id));
    expect(kept.map((item) => item.id), list).toEqual(before.notebook[list].map((item) => item.id));
    before.notebook[list].forEach((old, i) => expect(kept[i], list).toMatchObject(old));
  }
  expect(after.prefs).toMatchObject(before.prefs);
  expect(after.timer).toBe(before.timer); // a rest that is running runs on
}

for (const [from, to, what] of [['main', 'here', 'an update'], ['here', 'main', 'taking an update back']]) {
  test(`${what} keeps everything: lines, plans, machines, settings, the running timer`, async ({ page }) => {
    test.slow();
    await load(page, from);
    await write(page, from, { plan: 'Leg day', text: 'Bike 15 min', reps: '10' });
    const before = await storage(page);
    const day = await VERSIONS[from].use.lastDay(page);
    expect(day).toEqual(['Leg press', 'Bike 15 min', 'Fly']);
    expect(before.timer).toBeGreaterThan(TODAY.getTime());

    await load(page, to);
    expect(await VERSIONS[to].use.lastDay(page)).toEqual(day);
    expectAllThere(before, await storage(page));

    // Write on in the other version, then back once more: what both wrote is there.
    await write(page, to, { plan: 'Push', text: 'Walk 30 min', reps: '8' });
    const both = await storage(page);
    expectAllThere({ ...before, prefs: {}, timer: both.timer }, both);
    await load(page, from);
    expect(await VERSIONS[from].use.lastDay(page)).toEqual(['Leg press', 'Walk 30 min', 'Fly']);
    expectAllThere(both, await storage(page));
  });

  test(`${what}: a copy saved with one version can be brought back in the other`, async ({ page }) => {
    await load(page, from);
    await VERSIONS[from].use.startDate(page);
    await VERSIONS[from].use.addLine(page, { text: 'Bike 15 min' });
    const lines = await VERSIONS[from].use.rows(page).count();
    const copy = await page.evaluate(() => {
      const { FN } = /** @type {any} */ (window);
      return FN.backup.Backup.toJson(FN.app.app.notebook.data, new Date());
    });
    await page.evaluate(() => localStorage.clear());
    await load(page, to);
    const { use } = VERSIONS[to];
    await use.bringBack(page, 'text');
    await page.getByRole('textbox', { name: 'Text of a backup' }).fill(copy);
    await use.actionButton(page).click(); // Check the text
    await use.actionButton(page).click(); // Replace my notebook
    await use.backTo(page, 'notebook');
    await expect(use.rows(page)).toHaveCount(lines);
    expect(await use.lastDay(page)).toEqual(['Bike 15 min']);
  });
}
