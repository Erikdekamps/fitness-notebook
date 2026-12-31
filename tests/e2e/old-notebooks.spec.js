/**
 * An update never loses a notebook. old-notebooks/ holds what older versions of the app really saved, each made by
 * running that version (its index.html from git) and writing in it. This version must open every one of them whole.
 *
 * The app saves something new? Add a notebook saved by that version. Never change or remove an old one:
 * somebody's phone still has it.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { test, expect, RULES } from './fixtures.js';
import { actionButton, addLine, backTo, bringBack, openApp, openMachines, openSettings, openTab, rows, saved, startDate } from './app.js';

const FOLDER = new URL('./old-notebooks/', import.meta.url);
const NOTEBOOK = 'fitness-notebook.v1';
const PREFS = 'fitness-notebook.prefs.v1';
const OLD = readdirSync(FOLDER).sort().map((file) => ({ file, ...JSON.parse(readFileSync(new URL(file, FOLDER), 'utf8')) }));

/** Starts the app on what an old version had saved. */
async function openOld(page, { storage }) {
  await page.addInitScript((items) => {
    if (localStorage.length) return; // a reload keeps what the test did since
    for (const [key, value] of Object.entries(items)) localStorage.setItem(key, JSON.stringify(value));
  }, storage);
  await openApp(page);
}

/** How a saved line reads on the paper. Worked out here on purpose, not with the app's own code. */
function asWritten(line) {
  if (line.type === 'date') {
    const [, month, day] = line.date.split('-');
    const weekday = ['zo', 'ma', 'di', 'wo', 'do', 'vr', 'za'][new Date(`${line.date}T12:00:00`).getDay()];
    return `${day}/${month} ${weekday}${line.plan ? ` (${line.plan})` : ''}`;
  }
  if (line.type === 'text') return line.text;
  return line.type === 'plan' ? line.name : `${line.name} ${line.weight} × ${line.reps} × ${line.sets}`;
}

/** The lines on the screen, without the marks (↑, –2) at the end of a machine line. */
const onScreen = (page) =>
  rows(page).locator('.row-content').evaluateAll((all) =>
    all.map((content) => (content.children.length ? [...content.children].filter((el) => !el.matches('.mark')).map((el) => el.textContent).join(' ') : content.textContent)),
  );

test('there is an old notebook for every kind of notebook the app ever saved', RULES, async () => {
  expect(OLD.length).toBeGreaterThanOrEqual(6);
  expect(OLD.filter((old) => !old.storage[NOTEBOOK].plans)).toHaveLength(1); // from before plans
  expect(OLD.filter((old) => !old.storage[PREFS])).toHaveLength(1); // from before settings
  expect(OLD.filter((old) => old.storage[NOTEBOOK].machines.some((m) => m.picture))).toHaveLength(1); // with drawings
});

for (const old of OLD) {
  const before = old.storage[NOTEBOOK];

  test.describe(`a notebook saved by ${old.savedBy}`, () => {
    test('every line is on the paper, in its place; every plan and machine is there', async ({ page }) => {
      await openOld(page, old);
      expect(await onScreen(page)).toEqual(before.lines.map(asWritten));

      const now = await saved(page);
      expect(now.lines).toEqual(before.lines); // not one field changed or gone
      expect(now.plans).toEqual(before.plans || []);
      const names = new Map(now.machines.map((m) => [m.id, m.name]));
      expect(before.machines.map((m) => names.get(m.id))).toEqual(before.machines.map((m) => m.name));

      await openMachines(page);
      await expect(page.locator('#planList .name')).toHaveText((before.plans || []).map((plan) => plan.name));
    });

    test('its settings still hold', RULES, async ({ page }) => {
      await openOld(page, old);
      await openSettings(page);
      const { restSeconds = 90, kgStep = 2.5, textSize = 'normal' } = old.storage[PREFS] || {};
      await expect(page.locator('#restTimeValue')).toHaveText(restSeconds === 120 ? '2:00' : '1:30');
      await expect(page.locator(`[data-kg-step="${kgStep}"]`)).toHaveAttribute('aria-checked', 'true');
      await expect(page.locator(`[data-text-size="${textSize}"]`)).toHaveAttribute('aria-checked', 'true');
    });

    test('you can go on writing in it, and its machines keep their history', RULES, async ({ page }) => {
      await openOld(page, old);
      await startDate(page);
      await addLine(page, { machine: 'Leg press' }); // the kg and reps of the last time
      const last = before.lines.filter((line) => line.name === 'Leg press' && line.type === 'machine').at(-1);
      expect((await onScreen(page)).at(-1)).toBe(`Leg press ${last.weight} × ${last.reps} × 1`);
      expect((await saved(page)).lines.slice(0, 5)).toEqual(before.lines.slice(0, 5));

      await openTab(page, 'stats');
      await page.locator('#statsBody').getByRole('button', { name: 'Leg press', exact: true }).click();
      const times = before.lines.filter((line) => line.name === 'Leg press' && line.type === 'machine').length;
      await expect(page.locator('#machineStatsBody .chart circle')).toHaveCount(times + 1);
    });

    test('saved as a copy and brought back, it is the same notebook', RULES, async ({ page }) => {
      await openOld(page, old);
      const copy = await page.evaluate(() => {
        const { FN } = /** @type {any} */ (window);
        return FN.backup.Backup.toJson(FN.app.app.notebook.data, new Date());
      });
      const lines = await onScreen(page);
      await page.evaluate(() => localStorage.setItem('fitness-notebook.v1', JSON.stringify({ version: 1, machines: [], lines: [] })));
      await page.reload();
      await expect(rows(page)).toHaveCount(0);
      await bringBack(page, 'text');
      await page.getByRole('textbox', { name: 'Text of a backup' }).fill(copy);
      await actionButton(page).click(); // Check the text
      await actionButton(page).click(); // Replace my notebook
      await backTo(page, 'notebook');
      expect(await onScreen(page)).toEqual(lines);
    });
  });
}
