/**
 * Muscle groups: every machine has a main group, and maybe second groups. The tab with plans and machines
 * lists the twelve groups; each group has a page with its machines; a machine's page links to its groups.
 */
import { test, expect } from './fixtures.js';
import { backTo, machineRow, openApp, openMachines, startWith } from './app.js';

const groupRows = (page) => page.locator('#groupList [data-group]');

/** Opens the page of a muscle group from the tab with plans and machines. */
async function openGroup(page, group, title) {
  await openMachines(page);
  await page.locator(`#groupList [data-group="${group}"]`).click();
  await expect(page.locator('#groupTitle')).toHaveText(title);
}

/** The names on a group's page, and the main group written after each, if any: ['Deadlift back', ...]. */
const linksOnGroupPage = (page) =>
  page.locator('#groupBody [data-machine]').evaluateAll((links) =>
    links.map((link) => [link.querySelector('.machine-name'), link.querySelector('.machine-group')].filter(Boolean).map((el) => el.textContent).join(' ')),
  );

test('the tab lists the twelve muscle groups between the plans and the machines, each with how many machines it is the main group of', async ({ page }) => {
  await openApp(page);
  await openMachines(page);
  await expect(page.locator('#machines h2')).toHaveText(['plans', 'muscle groups', /^machines/]);
  await expect(groupRows(page)).toHaveText(['chest14 machines', 'back26 machines', 'shoulders18 machines', 'biceps12 machines', 'triceps12 machines', 'forearms3 machines', 'abs10 machines', 'glutes15 machines', 'quads20 machines', 'hamstrings10 machines', 'inner thighs2 machines', 'calves4 machines']);
});

test('every machine in the list says its main group after its name; Dumbbells has none', async ({ page }) => {
  await openApp(page);
  await openMachines(page);
  await expect(machineRow(page, 'Abdominal').locator('.machine-group')).toHaveText('abs');
  await expect(machineRow(page, 'Leg press').locator('.machine-group')).toHaveText('quads');
  await expect(machineRow(page, 'Dumbbells').locator('.machine-group')).toHaveCount(0);
  await expect(page.locator('#machineList .machine-group')).toHaveCount(146);
  // A screen reader hears the group too, as it is written.
  await expect(machineRow(page, 'Leg press')).toHaveAccessibleName('Leg press quads');
});

test("a group's page: the machines it is the main group of, by muscle; then the ones it is a second group of, each with its own main group", async ({ page }) => {
  await openApp(page);
  await openGroup(page, 'back', 'Back');
  await expect(page.locator('#groupBody h2')).toHaveText(['main group26 machines', 'second group18 machines']);
  await expect(page.locator('#groupBody .sub-title')).toHaveText(['back', 'lats', 'back of the body', 'upper back', 'lower back']);
  const links = await linksOnGroupPage(page);
  expect(links.slice(0, 3)).toEqual(['Barbell row', 'Chest supported row', 'Dumbbell row']);
  expect(links.slice(-3)).toEqual(['Smith deadlift hamstrings', 'Upright row shoulders', 'Weighted chin-up biceps']);
  expect(links).toHaveLength(44);
});

test('a group that works one muscle has no lines for its muscles', async ({ page }) => {
  await openApp(page);
  await openGroup(page, 'chest', 'Chest');
  await expect(page.locator('#groupBody .sub-title')).toHaveCount(0);
  await expect(page.locator('#groupBody h2')).toHaveText(['main group14 machines', 'second group7 machines']);
});

test("a group's page is below the tab: a back arrow, no tabs; a machine opens its page, and back comes back", async ({ page }) => {
  await openApp(page);
  await openGroup(page, 'abs', 'Abs');
  await expect(page.getByRole('navigation', { name: 'Pages' })).toBeHidden();
  await machineRow(page, 'Russian twist', '#groupBody').click();
  await expect(page.locator('#machineStatsTitle')).toHaveText('Russian twist');
  await page.locator('section:not([hidden]) .back-btn').click();
  await expect(page.locator('#groupTitle')).toHaveText('Abs');
  await backTo(page, 'machines');
  await expect(page.locator('#machines')).toBeVisible();
});

test("a machine's page: its main group, then its second groups; each opens the group's page", async ({ page }) => {
  await openApp(page);
  await openMachines(page);
  await machineRow(page, 'Bench press').click();
  const groups = page.locator('#machineStatsBody [data-group]');
  await expect(groups).toHaveText(['mainchest', 'secondshoulders', 'triceps']);
  await groups.filter({ hasText: 'shoulders' }).click();
  await expect(page.locator('#groupTitle')).toHaveText('Shoulders');
  await page.locator('section:not([hidden]) .back-btn').click();
  await expect(page.locator('#machineStatsTitle')).toHaveText('Bench press');
});

test('a machine with no second group shows only its main group', async ({ page }) => {
  await openApp(page);
  await openMachines(page);
  await machineRow(page, 'Leg extension').click();
  await expect(page.locator('#machineStatsBody [data-group]')).toHaveText(['mainquads']);
});

test('Dumbbells, and a machine of your own, have no muscle groups', async ({ page }) => {
  await openApp(page);
  await openMachines(page);
  await machineRow(page, 'Dumbbells').click();
  await expect(page.locator('#machineStatsBody [data-group]')).toHaveCount(0);
  await expect(page.locator('#machineStatsBody h2')).toHaveText(['your weights']);
});

test('a notebook from before the list: a machine of its own is in no group; the groups count the machines of the list', async ({ page }) => {
  await startWith(page, {
    machines: [{ id: 'm-leg-press', name: 'Leg press' }, { id: 'm-sled', name: 'Sled push' }],
    lines: [{ id: 'd', type: 'date', date: '2026-11-20' }, { id: 'l', type: 'machine', machineId: 'm-sled', name: 'Sled push', weight: 40, sets: 3, reps: 10 }],
  });
  await openApp(page);
  await openMachines(page);
  await expect(machineRow(page, 'Sled push').locator('.machine-group')).toHaveCount(0);
  await expect(groupRows(page)).toHaveText(['chest14 machines', 'back26 machines', 'shoulders18 machines', 'biceps12 machines', 'triceps12 machines', 'forearms3 machines', 'abs10 machines', 'glutes15 machines', 'quads20 machines', 'hamstrings10 machines', 'inner thighs2 machines', 'calves4 machines']);
});

test('the page of a group that is not one, as an old history entry might ask for, is plans and machines', async ({ page }) => {
  await openApp(page);
  await page.evaluate(() => {
    history.pushState({ view: 'group', group: 'legs' }, '');
    history.pushState({ view: 'notebook' }, '');
  });
  await page.goBack();
  await expect(page.locator('#machines')).toBeVisible();
});
