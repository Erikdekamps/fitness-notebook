/** Five years of training, about 6000 lines: it opens, and it stays quick enough to use between two sets. */
import { test, expect } from './fixtures.js';
import { actionButton, lastDay, openApp, openTab, saved, startWith } from './app.js';

const YEARS = 5;
const MACHINES = Array.from({ length: 40 }, (_, i) => ({ id: `big-${i}`, name: `Machine ${String(i).padStart(2, '0')}` }));

/** Three days a week, seven lines a day, a little heavier every month. */
function years() {
  const lines = [];
  for (let day = 0; day < YEARS * 52 * 3; day++) {
    const date = new Date(Date.UTC(2021, 10, 25) + Math.floor((day * 7) / 3) * 864e5).toISOString().slice(0, 10);
    lines.push({ id: `d${day}`, type: 'date', date });
    for (let i = 0; i < 7; i++) {
      const machine = MACHINES[(day * 3 + i) % MACHINES.length];
      lines.push({ id: `l${day}-${i}`, type: 'machine', machineId: machine.id, name: machine.name, weight: 20 + Math.floor(day / 12) * 2.5, sets: 3, reps: 12 });
    }
  }
  return lines;
}

/** Generous on purpose: this is about ten times slower, not about a slow test machine. */
const QUICK_MS = 6000;

test('five years of training: open it, log a set, look at the statistics', async ({ page }) => {
  const lines = years();
  expect(lines.length).toBeGreaterThan(6000);
  await startWith(page, { machines: MACHINES, lines });
  /** Runs a step and says how long it took, on the real clock. */
  const timed = async (step) => {
    const start = performance.now();
    await step();
    return performance.now() - start;
  };

  expect(await timed(() => openApp(page))).toBeLessThan(QUICK_MS);
  await expect(page.getByRole('button', { name: 'tap to add a line' })).toBeInViewport(); // at the bottom, not in 2021
  const before = await lastDay(page);

  expect(await timed(async () => {
    await page.getByRole('button', { name: 'tap to add a line' }).click();
    await expect(actionButton(page)).toHaveText('Log set 4'); // on the machine of the last line
    await actionButton(page).click();
    await expect(actionButton(page)).toBeHidden();
  })).toBeLessThan(QUICK_MS);
  expect(await lastDay(page)).toEqual(before);
  expect((await saved(page)).lines.at(-1).sets).toBe(4);
  expect((await saved(page)).lines).toHaveLength(lines.length);

  expect(await timed(async () => {
    await openTab(page, 'stats');
    await page.locator('#statsBody [data-machine]').first().click();
    await expect(page.locator('#machineStatsBody .chart')).toBeVisible();
  })).toBeLessThan(QUICK_MS);
});
