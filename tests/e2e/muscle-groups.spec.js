/**
 * Muscle groups: every machine has a main group, and maybe second groups. The tab with plans and machines
 * lists the six groups; each group has a page with its machines; a machine's page links to its groups.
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

test('the tab lists the six muscle groups between the plans and the machines, each with how many machines it is the main group of', async ({ page }) => {
  await openApp(page);
  await openMachines(page);
  await expect(page.locator('#machines h2')).toHaveText(['plans', 'muscle groups', /^machines/]);
  await expect(groupRows(page)).toHaveText(['chest14 machines', 'back26 machines', 'shoulders18 machines', 'arms27 machines', 'legs51 machines', 'core10 machines']);
});

test('every machine in the list says its main group after its name; Dumbbells has none', async ({ page }) => {
  await openApp(page);
  await openMachines(page);
  await expect(machineRow(page, 'Abdominal').locator('.machine-group')).toHaveText('core');
  await expect(machineRow(page, 'Leg press').locator('.machine-group')).toHaveText('legs');
  await expect(machineRow(page, 'Dumbbells').locator('.machine-group')).toHaveCount(0);
  await expect(page.locator('#machineList .machine-group')).toHaveCount(146);
  // A screen reader hears the group too: "Leg press, main group legs".
  await expect(machineRow(page, 'Leg press')).toHaveAccessibleName('Leg press, main group legs');
});

test("a group's page: the machines it is the main group of, by muscle; then the ones it is a second group of, each with its own main group", async ({ page }) => {
  await openApp(page);
  await openGroup(page, 'legs', 'Legs');
  await expect(page.locator('#groupBody h2')).toHaveText(['main group51 machines', 'second group9 machines']);
  await expect(page.locator('#groupBody .sub-title')).toHaveText(['quads', 'glutes', 'hamstrings', 'calves', 'inner thighs']);
  const links = await linksOnGroupPage(page);
  expect(links.slice(0, 3)).toEqual(['Belt squat', 'Bulgarian split squat', 'Elevated split squat']);
  expect(links.slice(-9)).toEqual([
    'Back extension back', 'Cable Pallof hold core', 'DB sumo deadlift back', 'Deadlift back', 'Kneeling Pallof press core',
    'Push press shoulders', 'Rack pull back', 'Sumo deadlift back', 'Trap bar deadlift back',
  ]);
  expect(links).toHaveLength(60);
});

test('a group that works one muscle has no lines for its muscles', async ({ page }) => {
  await openApp(page);
  await openGroup(page, 'chest', 'Chest');
  await expect(page.locator('#groupBody .sub-title')).toHaveCount(0);
  await expect(page.locator('#groupBody h2')).toHaveText(['main group14 machines', 'second group7 machines']);
});

test("a group's page is below the tab: a back arrow, no tabs; a machine opens its page, and back comes back", async ({ page }) => {
  await openApp(page);
  await openGroup(page, 'core', 'Core');
  await expect(page.getByRole('navigation', { name: 'Pages' })).toBeHidden();
  await machineRow(page, 'Russian twist', '#groupBody').click();
  await expect(page.locator('#machineStatsTitle')).toHaveText('Russian twist');
  await page.locator('section:not([hidden]) .back-btn').click();
  await expect(page.locator('#groupTitle')).toHaveText('Core');
  await backTo(page, 'machines');
  await expect(page.locator('#machines')).toBeVisible();
});

test("a machine's page: its main group, then its second groups; each opens the group's page", async ({ page }) => {
  await openApp(page);
  await openMachines(page);
  await machineRow(page, 'Bench press').click();
  const groups = page.locator('#machineStatsBody [data-group]');
  await expect(groups).toHaveText(['mainchest', 'secondshoulders', 'arms']);
  await groups.filter({ hasText: 'shoulders' }).click();
  await expect(page.locator('#groupTitle')).toHaveText('Shoulders');
  await page.locator('section:not([hidden]) .back-btn').click();
  await expect(page.locator('#machineStatsTitle')).toHaveText('Bench press');
});

test('a machine with no second group shows only its main group', async ({ page }) => {
  await openApp(page);
  await openMachines(page);
  await machineRow(page, 'Leg press').click();
  await expect(page.locator('#machineStatsBody [data-group]')).toHaveText(['mainlegs']);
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
  await expect(groupRows(page)).toHaveText(['chest14 machines', 'back26 machines', 'shoulders18 machines', 'arms27 machines', 'legs51 machines', 'core10 machines']);
});

test('the page of a group that is not one, as an old history entry might ask for, is plans and machines', async ({ page }) => {
  await openApp(page);
  await page.evaluate(() => {
    history.pushState({ view: 'group', group: 'cardio' }, '');
    history.pushState({ view: 'notebook' }, '');
  });
  await page.goBack();
  await expect(page.locator('#machines')).toBeVisible();
});
