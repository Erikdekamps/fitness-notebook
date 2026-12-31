/** Making a plan in settings, then a day from it: the machines in pencil, logged one after the other. */
import { test, expect, RULES } from './fixtures.js';
import { actionButton, addLine, backTo, expectWheel, holdAndDrag, lastDay, numbers, openApp, openMachines, otherButton, pick, row, saved, sheet, startDate } from './app.js';

/** Makes "Leg day" with Leg press and Leg curl, and goes back to the notebook. */
async function makeLegDay(page) {
  await openMachines(page);
  await page.getByRole('button', { name: 'tap here to add a plan' }).click();
  await page.getByRole('textbox', { name: 'Name of the plan' }).fill('Leg day');
  await actionButton(page).click();
  await expect(page.locator('#planTitle')).toHaveText('Leg day');

  await page.getByRole('button', { name: 'tap here to add a machine' }).click();
  for (const machine of ['Leg press', 'Leg curl']) {
    await pick(page, 'Machine', machine);
    await expect(actionButton(page)).toHaveText('Add to Leg day');
    await actionButton(page).click();
  }
  await page.keyboard.press('Escape');
  await expect(page.locator('#planMachines .name')).toHaveText(['Leg press', 'Leg curl']);

  await backTo(page, 'machines');
  await expect(page.locator('#planList')).toContainText('Leg day');
  await backTo(page, 'notebook');
}

test.beforeEach(async ({ page }) => {
  await openApp(page);
  await makeLegDay(page);
});

const planMachine = (page, name) => page.locator('#planMachines .row').filter({ hasText: name });

test('a plan keeps its machines in the order you put them; Alt with arrow up moves the focused one', async ({ page }) => {
  await openMachines(page);
  await page.locator('#planList .row').filter({ hasText: 'Leg day' }).click();
  await planMachine(page, 'Leg curl').focus();
  await page.keyboard.press('Alt+ArrowUp');
  await expect(page.locator('#planMachines .name')).toHaveText(['Leg curl', 'Leg press']);
  await expect(planMachine(page, 'Leg curl')).toBeFocused();
});

test('hold a machine in a plan, then drag it to another place; there is no handle to drag', async ({ page, isMobile }) => {
  await openMachines(page);
  await page.locator('#planList .row').filter({ hasText: 'Leg day' }).click();
  await expect(page.locator('#planMachines button')).toHaveCount(2); // only each row's Delete, out of sight
  await holdAndDrag(page, planMachine(page, 'Leg curl'), planMachine(page, 'Leg press'), { touch: isMobile });
  await expect(page.locator('#planMachines .name')).toHaveText(['Leg curl', 'Leg press']);
  await expect(page.locator('#machineStats')).toBeHidden(); // a drag is not a tap: the machine's page did not open
});

test('a day from a plan: log each machine in turn, the pencil lines turn into pen', async ({ page }) => {
  await startDate(page, 'Leg day');
  await expect(page.locator('#lines .row--date').last()).toContainText('Leg day');

  // The panel opens on the first machine of the plan.
  await expect(sheet(page)).toHaveClass(/is-open/);
  await expect(actionButton(page)).toHaveText('Log set 1');
  await actionButton(page).click();
  await expect(numbers(row(page, 'Leg press'))).toHaveText('80 × 12 × 1');

  // It comes back for the next set, with a button to the next machine.
  await expect(actionButton(page)).toHaveText('Log set 2');
  await expect(otherButton(page)).toHaveText('Next: Leg curl');
  await actionButton(page).click();
  await expect(numbers(row(page, 'Leg press'))).toHaveText('80 × 12 × 2');
  await otherButton(page).click();

  await expect(actionButton(page)).toHaveText('Log set 1');
  await actionButton(page).click();
  await expect(otherButton(page)).toHaveText('Done');
  await otherButton(page).click();
  await expect(sheet(page)).not.toHaveClass(/is-open/);

  expect(await lastDay(page)).toEqual(['Leg press', 'Leg curl']);
  await expect(page.locator('#lines .row-content.is-pencil')).toHaveCount(0);
});

test('cardio first: a line you write goes under the machines, then drag it above them', async ({ page, isMobile }) => {
  await startDate(page, 'Leg day');
  await page.keyboard.press('Escape'); // not now: first the bike
  await addLine(page, { text: 'Bike 15 min' });
  expect(await lastDay(page)).toEqual(['Leg press', 'Leg curl', 'Bike 15 min']);

  await holdAndDrag(page, row(page, 'Bike 15 min'), row(page, 'Leg press'), { touch: isMobile });
  await expect.poll(() => lastDay(page)).toEqual(['Bike 15 min', 'Leg press', 'Leg curl']);

  // The machines are still the plan's pencil lines, ready to log.
  await row(page, 'Leg press').click();
  await expect(actionButton(page)).toHaveText('Log set 1');
});

test('removing the date of a plan day removes the whole day; Undo brings it back', async ({ page }) => {
  await startDate(page, 'Leg day');
  await page.keyboard.press('Escape');
  const date = page.locator('#lines .row--date').last();
  await date.focus();
  await page.keyboard.press('Delete');
  await expect(page.locator('#lines .row--date').last()).not.toContainText('Leg day');
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(page.locator('#lines .row--date').last()).toContainText('Leg day');
  expect(await lastDay(page)).toEqual(['Leg press', 'Leg curl']);
});

test('in a plan day, other reps show in pencil right under the line, and become a line of their own', async ({ page }) => {
  await startDate(page, 'Leg day');
  await actionButton(page).click(); // Log set 1 of Leg press
  await expect(actionButton(page)).toHaveText('Log set 2');

  await pick(page, 'Reps', '10');
  const preview = page.locator('#lines [data-preview]');
  await expect(preview).toHaveText(/Leg press\s*80 × 10 × 1/);
  await expect(preview.locator('.row-content')).toHaveClass(/is-pencil/);
  await expect(actionButton(page)).toHaveText('Log set 1');

  await pick(page, 'Reps', '12'); // back to the same reps: no line of its own any more
  await expect(preview).toHaveCount(0);
  await expect(actionButton(page)).toHaveText('Log set 2');

  await pick(page, 'Reps', '10');
  await actionButton(page).click();
  await expect(preview).toHaveCount(0);
  await page.keyboard.press('Escape');
  expect(await lastDay(page)).toEqual(['Leg press', 'Leg press', 'Leg curl']);
  await expect(page.locator('#lines .row--machine .nums').last()).toHaveText('80 × 10 × 1');
});

test('the panel to add a machine to a plan has the machines, and no field to write a new one', async ({ page }) => {
  await openMachines(page);
  await page.locator('#planList .row').filter({ hasText: 'Leg day' }).click();
  await page.getByRole('button', { name: 'tap here to add a machine' }).click();
  await expect(page.getByRole('spinbutton', { name: 'Machine', exact: true })).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'New machine' })).toBeHidden();
  await pick(page, 'Machine', 'Hip thrust');
  await actionButton(page).click();
  await expect(page.locator('#planMachines .name')).toHaveText(['Leg press', 'Leg curl', 'Hip thrust']);
});

test('take a machine out of a plan, and Undo puts it back', async ({ page }) => {
  await openMachines(page);
  await page.locator('#planList .row').filter({ hasText: 'Leg day' }).click();
  await page.locator('#planMachines .row').filter({ hasText: 'Leg press' }).focus();
  await page.keyboard.press('Delete');
  await expect(page.locator('#planMachines .name')).toHaveText(['Leg curl']);
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(page.locator('#planMachines .name')).toHaveText(['Leg press', 'Leg curl']);
});

test('renaming a plan: a tap in the field keeps it open, a tap somewhere else saves the name', async ({ page }) => {
  await openMachines(page);
  await page.locator('#planList .row').filter({ hasText: 'Leg day' }).click();
  await page.getByRole('button', { name: 'Leg day: tap to change the name' }).click();
  const field = page.getByRole('textbox', { name: 'Name of the plan' });
  await field.fill('Legs');
  await field.click();
  await expect(field).toBeVisible();
  await page.getByRole('heading', { name: 'machines, in order' }).click();
  await expect(field).toHaveCount(0);
  await expect(page.locator('#planTitle')).toHaveText('Legs');
});

test('rename a plan on its own screen: the same name changes nothing, a taken name is refused', async ({ page }) => {
  await openMachines(page);
  await page.getByRole('button', { name: 'tap here to add a plan' }).click();
  await page.getByRole('textbox', { name: 'Name of the plan' }).fill('Arms');
  await actionButton(page).click();
  await expect(page.locator('#planTitle')).toHaveText('Arms');

  const field = page.locator('#planTitle').getByRole('textbox', { name: 'Name of the plan' });
  await page.getByRole('button', { name: /Arms: tap to change the name/ }).click();
  await field.press('Enter'); // the same name: the field just closes
  await expect(field).toHaveCount(0);
  await expect(page.locator('#planTitle')).toHaveText('Arms');

  await page.getByRole('button', { name: /Arms: tap to change the name/ }).click();
  await field.fill('leg day'); // taken, whatever the capitals
  await field.press('Enter');
  await expect(field).toHaveValue('leg day'); // the field stays, with what was typed
  await field.press('Escape');
  await expect(page.locator('#planTitle')).toHaveText('Arms');
});

test('a changed date keeps the plan it was started from', async ({ page }) => {
  await startDate(page, 'Leg day');
  await page.keyboard.press('Escape'); // the panel for the first machine
  await page.locator('#lines .row--date').last().click();
  await expect(actionButton(page)).toHaveText('Save');
  await pick(page, 'Day', '22');
  await actionButton(page).click();
  await expect(page.locator('#lines .row--date').last()).toHaveText(/22\/11.*Leg day/);
});

test('adding machines: the wheel stays where you were, so the next one down is one tap', async ({ page }) => {
  await openMachines(page);
  await page.locator('#planList .row').filter({ hasText: 'Leg day' }).click();
  await page.getByRole('button', { name: 'tap here to add a machine' }).click();
  const wheel = page.getByRole('spinbutton', { name: 'Machine', exact: true });
  expect(await wheel.locator('.wheel-item').allTextContents()).not.toContain('Leg press'); // in the plan already
  await pick(page, 'Machine', 'Goblet squat');
  await expect(page.locator('#planAddRow')).toHaveText('Goblet squat'); // in pencil on the paper
  await expect(page.locator('#planAddRow .row-content')).toHaveClass(/is-pencil/);
  await actionButton(page).click();
  await expectWheel(page, 'Machine', 'Good morning'); // the next one, A to Z
  await expect(page.locator('#planAddRow')).toHaveText('Good morning');
  await actionButton(page).click();
  await page.keyboard.press('Escape');
  await expect(page.locator('#planAddRow')).toHaveText('tap here to add a machine');
  await expect(page.locator('#planMachines .name')).toHaveText(['Leg press', 'Leg curl', 'Goblet squat', 'Good morning']);
});

test('a plan with every machine: there is nothing left to add, and it says so', RULES, async ({ page }) => {
  await page.evaluate(() => {
    const { FN } = /** @type {any} */ (window);
    const { notebook } = FN.app.app;
    const last = notebook.machinesAZ().at(-1).id;
    for (const { id } of notebook.machines) if (id !== last) notebook.addPlanMachine(notebook.plans[0].id, id);
  });
  await openMachines(page);
  await expect(page.locator('#planList .row')).toContainText('148 machines');
  await page.locator('#planList .row').click();
  await page.getByRole('button', { name: 'tap here to add a machine' }).click();
  await actionButton(page).click(); // the last one
  await expect(sheet(page)).not.toHaveClass(/is-open/); // no panel for the next: there is none
  await expect(page.locator('#toast')).toBeHidden(); // and no message: you did not ask for more
  await page.getByRole('button', { name: 'tap here to add a machine' }).click();
  await expect(page.getByText('Every machine is in this plan')).toBeVisible();
  await expect(sheet(page)).not.toHaveClass(/is-open/);
});

test('a day from a plan: skip a machine with Next, and do it later from its pencil line', async ({ page }) => {
  await startDate(page, 'Leg day');
  await actionButton(page).click();
  await otherButton(page).click(); // Next: Leg curl
  await expect(page.getByRole('dialog', { name: 'Log a set' })).toBeVisible();
  await expectWheel(page, 'Machine', 'Leg curl');
  await page.keyboard.press('Escape'); // the bench is taken
  await expect(row(page, 'Leg curl').locator('.row-content')).toHaveClass(/is-pencil/); // still to do
  await expect(row(page, 'Leg curl').locator('.nums')).toHaveCount(0);

  await row(page, 'Leg curl').click();
  await pick(page, 'Weight in kg', '30');
  await expect(row(page, 'Leg curl').locator('.nums')).toHaveText('30 × 12 × 1');
  await actionButton(page).click();
  await expect(otherButton(page)).toHaveText('Done'); // the last one of the plan
  await otherButton(page).click();
  await expect(sheet(page)).not.toHaveClass(/is-open/);
  expect((await saved(page)).lines.filter((line) => line.type === 'plan')).toEqual([]);
});

test('a day from a plan: another machine instead of the one that is planned', RULES, async ({ page }) => {
  await startDate(page, 'Leg day');
  await expect(page.locator('#timerBtn')).toBeHidden(); // nothing done yet: no rest
  await pick(page, 'Machine', 'Hack squat');
  await expect(actionButton(page)).toHaveText('Log set 1');
  await actionButton(page).click();
  await expect(page.locator('#timerBtn')).toBeVisible();
  expect(await lastDay(page)).toEqual(['Hack squat', 'Leg curl']);
  await expect(numbers(row(page, 'Hack squat'))).toHaveText('20 × 12 × 1'); // never done before
});

test('the pencil lines that were never done go when the next day starts', RULES, async ({ page }) => {
  await startDate(page, 'Leg day');
  await actionButton(page).click(); // only Leg press
  await page.keyboard.press('Escape');
  await startDate(page);
  await expect(page.locator('#lines .row--plan')).toHaveCount(0);
  expect((await saved(page)).lines.filter((line) => line.type === 'plan')).toEqual([]);
  await expect(page.locator('#lines .row--machine').last()).toContainText('Leg press');
});

test('another plan name on the wheel changes the pencil lines; No plan takes them away', async ({ page }) => {
  await page.getByRole('button', { name: 'Start a new date' }).click();
  await expect(actionButton(page)).toHaveText('Log');
  await pick(page, 'Plan', 'Leg day');
  await expect(actionButton(page)).toHaveText('Start Leg day');
  await expect(page.locator('#rowDate')).toHaveText(/23\/11\s*ma\s*\(Leg day\)/);
  await expect(page.locator('#rowPlan .row-content')).toHaveText(['Leg press', 'Leg curl']);
  await pick(page, 'Plan', 'No plan');
  await expect(page.locator('#rowPlan .row-content')).toHaveCount(0);
  await expect(page.locator('#rowDate')).toHaveText(/23\/11\s*ma$/);
  await actionButton(page).click();
  await expect(page.locator('#rowPlan')).toBeEmpty();
  expect(await lastDay(page)).toEqual([]);
  await expect(sheet(page)).not.toHaveClass(/is-open/); // no plan, so no first machine to go on with
});

test('a day that has begun keeps the name of its plan, also when that plan is renamed or removed', RULES, async ({ page }) => {
  await startDate(page, 'Leg day');
  await page.keyboard.press('Escape');
  await openMachines(page);
  await page.locator('#planList .row').focus();
  await page.keyboard.press('Delete');
  await expect(page.locator('#planList .row')).toHaveCount(0);
  await backTo(page, 'notebook');
  await expect(page.locator('#lines .row--date').last()).toContainText('(Leg day)');
  expect(await lastDay(page)).toEqual(['Leg press', 'Leg curl']);
  await row(page, 'Leg press').click(); // and can still be logged
  await actionButton(page).click();
  await expect(otherButton(page)).toHaveText('Next: Leg curl');
});
