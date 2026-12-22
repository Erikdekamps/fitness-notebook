/** The tab with plans and machines: the plans in your own order and their names, and the list of machines. */
import { test, expect, RULES } from './fixtures.js';
import { HOLD_MS, actionButton, addLine, backTo, holdAndDrag, lastDay, machineNames, openApp, openMachines, startDate } from './app.js';

test.beforeEach(async ({ page }) => {
  await openApp(page);
  await openMachines(page);
});

test('a line written in the panel is no machine', async ({ page }) => {
  await backTo(page, 'notebook');
  await startDate(page);
  await addLine(page, { text: 'Bike 15 min' });
  await openMachines(page);
  expect(await machineNames(page)).not.toContain('Bike 15 min');
});

test('the tab has the plans and the muscle groups; no list of every machine', async ({ page }) => {
  await expect(page.locator('#machinesTitle')).toHaveText('Plans & machines');
  await expect(page.locator('#machines h2')).toHaveText(['plans', 'muscle groups', 'your own machines']);
  await expect(page.locator('#machines [data-machine]')).toHaveCount(0);
});

test('add a machine of your own, log it, then remove it: its line stays; Undo brings it back', async ({ page }) => {
  await page.getByRole('button', { name: 'tap here to add a machine' }).click();
  await page.getByRole('textbox', { name: 'Name of the machine' }).fill('Horizontal leg press');
  await actionButton(page).click();
  const own = page.locator('#ownList .row').filter({ hasText: 'Horizontal leg press' });
  await expect(own).toHaveCount(1);

  await backTo(page, 'notebook');
  await addLine(page, { machine: 'Horizontal leg press', kg: '40', reps: '12' });
  expect((await lastDay(page)).at(-1)).toBe('Horizontal leg press');

  await openMachines(page);
  await own.focus();
  await page.keyboard.press('Delete');
  await expect(own).toHaveCount(0);
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(own).toHaveCount(1);
  await own.click();
  await expect(page.locator('#machineStatsTitle')).toHaveText('Horizontal leg press');
  await expect(page.locator('#machineStatsBody .chart')).toBeVisible();
});

test('a machine that is there already is not added again', RULES, async ({ page }) => {
  const before = await machineNames(page);
  await page.getByRole('button', { name: 'tap here to add a machine' }).click();
  await page.getByRole('textbox', { name: 'Name of the machine' }).fill('leg  PRESS');
  await actionButton(page).click();
  await expect(page.getByText('Leg press is there already')).toBeVisible();
  expect(await machineNames(page)).toEqual(before);
});

test('the machines of the list are not removed', async ({ page }) => {
  await expect(page.locator('#groupList .row-delete')).toHaveCount(0);
  await expect(page.locator('#ownList .row')).toHaveText([/Dumbbells/]);
});

test('rename a plan by tapping its name', async ({ page }) => {
  await page.getByRole('button', { name: 'tap here to add a plan' }).click();
  await page.getByRole('textbox', { name: 'Name of the plan' }).fill('Arms');
  await actionButton(page).click();
  await page.getByRole('button', { name: /Arms: tap to change the name/ }).click();
  const field = page.locator('#planTitle').getByRole('textbox', { name: 'Name of the plan' });
  await field.fill('Arm day');
  await field.press('Enter');
  await expect(page.locator('#planTitle')).toHaveText('Arm day');
  await backTo(page, 'machines');
  await expect(page.locator('#planList')).toContainText('Arm day');
});

test('a plan name that is taken is refused', RULES, async ({ page }) => {
  for (const attempt of [1, 2]) {
    await page.getByRole('button', { name: 'tap here to add a plan' }).click();
    await page.getByRole('textbox', { name: 'Name of the plan' }).fill('Arms');
    await actionButton(page).click();
    if (attempt === 1) await backTo(page, 'machines');
  }
  await expect(page.getByText('There is a plan with that name already')).toBeVisible();
});

test('the machine wheel lists cardio, then the machines, each A to Z', RULES, async ({ page }) => {
  await backTo(page, 'notebook');
  await page.getByRole('button', { name: 'tap to add a line' }).click();
  const items = await page.getByRole('spinbutton', { name: 'Machine', exact: true }).locator('.wheel-item').allTextContents();
  const cardio = ['Bike', 'Biking Basics New Zealand', 'Cross trainer', 'Rowing machine', 'Stair climber', 'Treadmill'];
  expect(items.slice(0, cardio.length)).toEqual(cardio);
  const machines = items.slice(cardio.length);
  expect(machines).toEqual([...machines].sort((a, b) => a.localeCompare(b)));
});

/* ---- Plans in your own order ---- */

const planNames = (page) => page.locator('#planList .row .name').allTextContents();

/** Adds plans by name, coming back to settings after each. */
async function addPlans(page, names) {
  for (const name of names) {
    await page.getByRole('button', { name: 'tap here to add a plan' }).click();
    await page.getByRole('textbox', { name: 'Name of the plan' }).fill(name);
    await actionButton(page).click();
    await backTo(page, 'machines');
  }
}

test('plans stay in the order they were made, not A to Z', RULES, async ({ page }) => {
  await addPlans(page, ['Push', 'Pull', 'Legs']);
  expect(await planNames(page)).toEqual(['Push', 'Pull', 'Legs']);
});

const planRow = (page, name) => page.locator('#planList .row').filter({ hasText: name });

test('plans have no handle: the room is for the number of machines', async ({ page }) => {
  await addPlans(page, ['Push']);
  await expect(page.locator('#planList .row-handle')).toHaveCount(0);
  await expect(planRow(page, 'Push')).toContainText('0 machines');
});

test('hold a plan, then drag it to another place; it stays there after a reload', async ({ page, isMobile }) => {
  await addPlans(page, ['Push', 'Pull', 'Legs']);
  await holdAndDrag(page, planRow(page, 'Legs'), planRow(page, 'Push'), { touch: isMobile });
  await expect.poll(() => planNames(page)).toEqual(['Legs', 'Push', 'Pull']);
  await expect(page.locator('#plan')).toBeHidden(); // a drag is not a tap: the plan did not open

  await page.reload();
  await openMachines(page);
  expect(await planNames(page)).toEqual(['Legs', 'Push', 'Pull']);
});

test('while a plan is held it shows the drag icon; let go and it is gone', async ({ page }) => {
  await addPlans(page, ['Push', 'Pull']);
  const held = planRow(page, 'Pull');
  const icon = () => held.locator('.row-content').evaluate((el) => getComputedStyle(el, '::before').content);
  expect(await icon()).toBe('none');
  const box = await held.boundingBox();
  await page.mouse.move(box.x + box.width / 3, box.y + box.height / 2);
  await page.mouse.down();
  await page.waitForTimeout(HOLD_MS);
  await expect(held).toHaveClass(/is-moving/);
  expect(await icon()).not.toBe('none');
  await page.mouse.up();
  await expect(page.locator('#planList .row.is-moving')).toHaveCount(0);
});

test('Alt with arrow up or down moves the focused plan one place, and keeps the focus on it', async ({ page }) => {
  await addPlans(page, ['Push', 'Pull']);
  await planRow(page, 'Pull').focus();
  await page.keyboard.press('Alt+ArrowUp');
  expect(await planNames(page)).toEqual(['Pull', 'Push']);
  await expect(planRow(page, 'Pull')).toBeFocused();
});

test('the plan wheel of a new date follows your order', async ({ page }) => {
  await addPlans(page, ['Push', 'Pull']);
  await planRow(page, 'Pull').focus();
  await page.keyboard.press('Alt+ArrowUp');
  await backTo(page, 'notebook');
  await page.getByRole('button', { name: 'Start a new date' }).click();
  const items = await page.getByRole('spinbutton', { name: 'Plan', exact: true }).locator('.wheel-item').allTextContents();
  expect(items).toEqual(['No plan', 'Pull', 'Push']);
});

test('a quick tap on a plan still opens it', async ({ page }) => {
  await addPlans(page, ['Push']);
  await page.locator('#planList .row .name').filter({ hasText: 'Push' }).click();
  await expect(page.locator('#planTitle')).toHaveText('Push');
});

test('remove a plan, and Undo puts it back', async ({ page }) => {
  await addPlans(page, ['Push', 'Pull']);
  await planRow(page, 'Push').focus();
  await page.keyboard.press('Delete');
  await expect.poll(() => planNames(page)).toEqual(['Pull']);
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect.poll(() => planNames(page)).toEqual(['Push', 'Pull']);
});
