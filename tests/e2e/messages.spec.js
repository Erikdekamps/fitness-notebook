/** The small message at the bottom: what it says, how long it stays, and that its Undo takes back the right thing. */
import { test, expect, RULES } from './fixtures.js';
import { actionButton, backTo, lastDay, openApp, openMachines, openSettings, openTab, row, startWith } from './app.js';

const message = (page) => page.locator('#toast');
const undo = (page) => page.getByRole('button', { name: 'Undo' });

/** Removes a line with the keyboard and waits until it is gone. */
async function remove(page, text) {
  await row(page, text).focus();
  await page.keyboard.press('Delete');
  await expect.poll(() => lastDay(page)).not.toContain(text);
}

test('it says what went: a line, a date, or a whole day from a plan', async ({ page }) => {
  await startWith(page, {
    machines: [{ id: 'm', name: 'Leg press' }],
    lines: [
      { id: 'd1', type: 'date', date: '2026-11-18' },
      { id: 'a', type: 'text', text: 'Bike' },
      { id: 'd2', type: 'date', date: '2026-11-20', plan: 'Leg day' },
      { id: 'b', type: 'machine', machineId: 'm', name: 'Leg press', weight: 80, sets: 3, reps: 12 },
      { id: 'c', type: 'text', text: 'Stretch' },
    ],
  });
  await openApp(page);
  await remove(page, 'Stretch');
  await expect(message(page)).toHaveText(/^\s*Line removed\s*Undo\s*$/);
  await page.locator('#lines .row--date').last().focus();
  await page.keyboard.press('Delete');
  await expect(message(page)).toHaveText(/Day removed/);
  await expect(page.locator('#lines .row')).toHaveCount(2);
  await page.locator('#lines .row--date').last().focus();
  await page.keyboard.press('Delete');
  await expect(message(page)).toHaveText(/Date removed/);
  await expect(page.locator('#lines .row')).toHaveText(/Bike/); // the line of that date stays
  await undo(page).click();
  await expect(page.locator('#lines .row')).toHaveCount(2);
});

test('Undo takes back the last thing only, once, and the message goes', async ({ page }) => {
  await openApp(page);
  await remove(page, 'Leg press');
  await remove(page, 'Seated row');
  await undo(page).click();
  expect(await lastDay(page)).toEqual(['Biking Basics New Zealand #15', 'Shoulder press', 'Seated row']);
  await expect(message(page)).toBeHidden();
  expect(await lastDay(page)).not.toContain('Leg press');
});

test('a double tap on Undo takes back one thing, once', async ({ page }) => {
  await openApp(page);
  await remove(page, 'Leg press');
  await remove(page, 'Seated row');
  await undo(page).dblclick(); // the message is still sliding away at the second tap
  expect(await lastDay(page)).toEqual(['Biking Basics New Zealand #15', 'Shoulder press', 'Seated row']);
  await expect(message(page)).toBeHidden();
});

test('a second message gets its own 5 seconds', RULES, async ({ page }) => {
  await openApp(page);
  await remove(page, 'Leg press');
  await page.clock.fastForward(4000);
  await remove(page, 'Seated row');
  await page.clock.fastForward(3000); // 7 seconds after the first, 3 after the second
  await expect(message(page)).toHaveClass(/is-visible/); // a message that goes can still be seen for a moment
  await page.clock.fastForward(2500);
  await expect(undo(page)).toBeHidden();
});

test('a message without Undo is only a message', async ({ page }) => {
  await openApp(page);
  await openSettings(page);
  await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'save a copy' }).click()]);
  await expect(message(page)).toBeVisible();
  await expect(message(page)).toHaveText(/^\s*Saved fitness-notebook-2026-11-23\.json\s*(Undo)?\s*$/);
  await expect(undo(page)).toBeHidden();
  await expect(message(page)).toHaveClass(/is-plain/);
  // One with Undo after it has the button again.
  await page.getByRole('button', { name: 'remove the example lines' }).click();
  await expect(message(page)).toHaveText(/Example lines removed/);
  await expect(undo(page)).toBeVisible();
  await expect(message(page)).not.toHaveClass(/is-plain/);
});

test('Undo works from another screen too, and shows it there', async ({ page }) => {
  await openApp(page);
  await openMachines(page);
  await page.getByRole('button', { name: 'tap here to add a plan' }).click();
  await page.getByRole('textbox', { name: 'Name of the plan' }).fill('Push');
  await actionButton(page).click();
  await backTo(page, 'machines');
  await page.locator('#planList .row').focus();
  await page.keyboard.press('Delete');
  await expect(message(page)).toHaveText(/Plan removed/);
  await openTab(page, 'stats');
  await undo(page).click();
  await expect(page.locator('#stats')).toBeVisible();
  await openMachines(page);
  await expect(page.locator('#planList .name')).toHaveText(['Push']);

  await openTab(page, 'notebook');
  await remove(page, 'Leg press');
  await openTab(page, 'settings');
  await undo(page).click();
  await openTab(page, 'notebook');
  expect(await lastDay(page)).toContain('Leg press');
});

test('each thing you can remove says so, and comes back with Undo in its own place', async ({ page }) => {
  await startWith(page, {
    machines: [{ id: 'x', name: 'Aap' }, { id: 'y', name: 'Noot' }, { id: 'z', name: 'Mies' }],
    plans: [{ id: 'p', name: 'Alles', machineIds: ['x', 'y', 'z'] }, { id: 'q', name: 'Niets', machineIds: [] }],
    lines: [{ id: 'd', type: 'date', date: '2026-11-20' }],
  });
  await openApp(page);
  await openMachines(page);
  const own = page.locator('#ownList .name');
  await page.locator('#ownList .row').filter({ hasText: 'Mies' }).focus();
  await page.keyboard.press('Delete');
  await expect(message(page)).toHaveText(/Machine removed/);
  await expect(own).toHaveText(['Aap', 'Noot']);
  await expect(page.locator('#planList .row').first()).toContainText('3 machines'); // the plan still says so until it is drawn again
  await undo(page).click();
  await expect(own).toHaveText(['Aap', 'Mies', 'Noot']);

  await page.locator('#planList .row').first().click();
  const inPlan = page.locator('#planMachines .name');
  await page.locator('#planMachines .row').filter({ hasText: 'Noot' }).focus();
  await page.keyboard.press('Delete');
  await expect(message(page)).toHaveText(/Taken out of the plan/);
  await expect(inPlan).toHaveText(['Aap', 'Mies']);
  await undo(page).click();
  await expect(inPlan).toHaveText(['Aap', 'Noot', 'Mies']);
});
