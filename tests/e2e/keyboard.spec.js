/** Everything without a finger or a mouse: every row, every wheel, every panel. */
import { test, expect, RULES } from './fixtures.js';
import { actionButton, expectWheel, lastDay, openApp, openMachines, pick, row, rows, sheet, startWith } from './app.js';

const LEG_DAY = {
  machines: [{ id: 'm-leg-press', name: 'Leg press' }, { id: 'm-leg-curl', name: 'Leg curl' }, { id: 'm-sled', name: 'Sled push' }],
  plans: [{ id: 'p', name: 'Leg day', machineIds: ['m-leg-press', 'm-leg-curl'] }, { id: 'q', name: 'Arms', machineIds: [] }],
  lines: [
    { id: 'd1', type: 'date', date: '2026-11-20' },
    { id: 'a', type: 'machine', machineId: 'm-leg-press', name: 'Leg press', weight: 80, sets: 3, reps: 12 },
    { id: 'b', type: 'text', text: 'Bike 15 min' },
    { id: 'c', type: 'machine', machineId: 'm-leg-curl', name: 'Leg curl', weight: 30, sets: 3, reps: 12 },
  ],
};

test('Enter or the space bar on a line opens it, as a tap does', async ({ page }) => {
  await openApp(page);
  for (const key of ['Enter', ' ']) {
    await row(page, 'Leg press').focus();
    await page.keyboard.press(key);
    await expect(sheet(page)).toHaveClass(/is-open/);
    await expectWheel(page, 'Machine', 'Leg press');
    await page.keyboard.press('Escape');
    await expect(sheet(page)).not.toHaveClass(/is-open/);
  }
  await page.locator('#lines .row--date').last().focus();
  await page.keyboard.press('Enter');
  await expectWheel(page, 'Day', '16');
});

test('the space bar on a plan opens it at its top', RULES, async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 300 }); // a screen the page of a plan does not fit on
  await startWith(page, LEG_DAY);
  await openApp(page);
  await openMachines(page);
  await page.locator('#planList .row').first().focus();
  await page.keyboard.press(' ');
  await expect(page.locator('#plan')).toBeVisible();
  await page.waitForTimeout(400); // the rest of the key would scroll it by now
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
});

test('Backspace on a line removes it, as Delete does; other keys do nothing', async ({ page }) => {
  await openApp(page);
  const before = await rows(page).count();
  await row(page, 'Leg press').focus();
  for (const key of ['a', 'ArrowDown', 'Escape', 'Shift']) await page.keyboard.press(key);
  await expect(sheet(page)).not.toHaveClass(/is-open/);
  await expect(rows(page)).toHaveCount(before);
  await page.keyboard.press('Backspace');
  await expect(rows(page)).toHaveCount(before - 1);
  expect(await lastDay(page)).not.toContain('Leg press');
});

test('Enter opens a plan, a machine in it, and a machine of your own', async ({ page }) => {
  await startWith(page, LEG_DAY);
  await openApp(page);
  await openMachines(page);
  await page.locator('#planList .row').first().focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('#planTitle')).toHaveText('Leg day');
  await page.locator('#planMachines .row').last().focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('#machineStatsTitle')).toHaveText('Leg curl');
  await page.goBack();
  await page.goBack();
  await page.locator('#ownList .row').filter({ hasText: 'Sled push' }).focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('#machineStatsTitle')).toHaveText('Sled push');
});

test('a wheel: arrows one, page keys five, Home and End to the ends, and never past them', async ({ page }) => {
  await openApp(page);
  await page.getByRole('button', { name: 'tap to add a line' }).click();
  const reps = page.getByRole('spinbutton', { name: 'Reps', exact: true });
  await expect(reps).toHaveAttribute('aria-valuemin', '0');
  await expect(reps).toHaveAttribute('aria-valuemax', '49');
  await expect(reps).toHaveAttribute('aria-valuenow', '11'); // the twelfth
  for (const [key, value] of [['ArrowDown', '13'], ['ArrowUp', '12'], ['PageDown', '17'], ['PageUp', '12'], ['Home', '1'], ['ArrowUp', '1'], ['PageUp', '1'], ['End', '50'], ['ArrowDown', '50'], ['PageUp', '45']]) {
    await reps.press(key);
    await expect(reps, key).toHaveAttribute('aria-valuetext', value);
  }
  await expect(page.locator('#rowNext .nums')).toHaveText('20 × 45 × 1'); // the line in pencil went along
  await reps.press('x'); // no key of a wheel
  await expect(reps).toHaveAttribute('aria-valuetext', '45');
});

test('Enter on a wheel logs the line; Enter while a character is being put together does not', RULES, async ({ page }) => {
  await startWith(page, LEG_DAY);
  await openApp(page);
  await page.getByRole('button', { name: 'tap to add a line' }).click();
  const field = page.getByRole('textbox', { name: 'Write your own line' });
  await field.fill('走る');
  // What a Japanese keyboard sends when Enter only confirms the character.
  await field.evaluate((el) => el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', isComposing: true, bubbles: true, cancelable: true })));
  await expect(sheet(page)).toHaveClass(/is-open/);
  await field.press('Enter');
  await expect(sheet(page)).not.toHaveClass(/is-open/);
  expect((await lastDay(page)).at(-1)).toBe('走る');
});

test('the name of a plan: the cursor starts after it, Escape keeps the old one', async ({ page }) => {
  await startWith(page, LEG_DAY);
  await openApp(page);
  await openMachines(page);
  await page.locator('#planList .row').first().click();
  const name = page.getByRole('button', { name: 'Leg day: tap to change the name' });
  const field = page.locator('#planTitle').getByRole('textbox', { name: 'Name of the plan' });
  await name.click();
  await expect(field).toBeFocused();
  await expect(field).toHaveAttribute('enterkeyhint', 'done');
  await expect(field).toHaveAttribute('autocapitalize', 'sentences');
  await expect(field).toHaveAttribute('autocomplete', 'off');
  expect(await field.evaluate((el) => { const { selectionStart, selectionEnd } = /** @type {HTMLInputElement} */ (el); return [selectionStart, selectionEnd]; })).toEqual([7, 7]);
  await page.keyboard.type(' 2');
  await page.keyboard.press('Escape');
  await expect(field).toHaveCount(0);
  await expect(name).toBeVisible();
  await name.click();
  await page.keyboard.type(' 2');
  await page.keyboard.press('Enter');
  await expect(page.locator('#planTitle')).toHaveText('Leg day 2');
});

test('a touch beside the field keeps the new name, also on a phone that leaves the cursor in it', async ({ page }) => {
  await startWith(page, LEG_DAY);
  await openApp(page);
  await openMachines(page);
  await page.locator('#planList .row').first().click();
  await page.getByRole('button', { name: 'Leg day: tap to change the name' }).click();
  const field = page.locator('#planTitle').getByRole('textbox');
  await field.fill(' Leg day 3 ');
  await field.dispatchEvent('pointerdown'); // in the field: you go on writing
  await expect(field).toBeFocused();
  await page.locator('#planMachines').dispatchEvent('pointerdown'); // only the touch: on an iPhone plain paper takes no focus
  await expect(field).toHaveCount(0);
  expect(await page.locator('#planTitle').innerText()).toBe('Leg day 3');
});

test('a name that is taken: the field shakes and stays, each time', RULES, async ({ page }) => {
  await startWith(page, LEG_DAY);
  await openApp(page);
  await openMachines(page);
  await page.locator('#planList .row').first().click();
  await page.getByRole('button', { name: 'Leg day: tap to change the name' }).click();
  const field = page.locator('#planTitle').getByRole('textbox', { name: 'Name of the plan' });
  await field.fill('arms');
  await field.evaluate((el) => {
    el.dataset.shakes = '0';
    el.addEventListener('animationstart', (/** @type {AnimationEvent} */ e) => { if (e.animationName === 'shake') el.dataset.shakes = String(Number(el.dataset.shakes) + 1); });
  });
  for (const times of ['1', '2']) {
    await field.press('Enter');
    await expect(field).toHaveAttribute('data-shakes', times);
    await expect(field).toHaveValue('arms');
  }
});

test.describe('desktop', () => {
  test.skip(({ isMobile }) => isMobile, 'Alt and the arrows are on a real keyboard');

  test('Alt with an arrow stops at the ends of the day, and the focus stays on the line', async ({ page }) => {
    await startWith(page, LEG_DAY);
    await openApp(page);
    await row(page, 'Leg curl').focus();
    for (let i = 0; i < 4; i++) await page.keyboard.press('Alt+ArrowUp');
    expect(await lastDay(page)).toEqual(['Leg curl', 'Leg press', 'Bike 15 min']);
    await expect(row(page, 'Leg curl')).toBeFocused();
    for (let i = 0; i < 4; i++) await page.keyboard.press('Alt+ArrowDown');
    expect(await lastDay(page)).toEqual(['Leg press', 'Bike 15 min', 'Leg curl']);
    await expect(row(page, 'Leg curl')).toBeFocused();
  });

  test('Alt with an arrow does not move a date, nor the browser to another page', async ({ page }) => {
    await openApp(page);
    const before = await rows(page).allTextContents();
    await page.locator('#lines .row--date').last().focus();
    await page.keyboard.press('Alt+ArrowUp');
    expect(await rows(page).allTextContents()).toEqual(before);
  });
});

test('pick a date with the keys alone, and log it with Enter', async ({ page }) => {
  await openApp(page);
  await page.getByRole('button', { name: 'Start a new date' }).focus();
  await page.keyboard.press('Enter');
  await pick(page, 'Day', '21');
  await page.getByRole('spinbutton', { name: 'Day', exact: true }).press('Enter');
  await expect(sheet(page)).not.toHaveClass(/is-open/);
  await expect(page.locator('#lines .row--date').last()).toHaveText(/21\/11/);
  await expect(actionButton(page)).toBeHidden();
});

test('the Tab key goes from line to line; the letters do nothing', RULES, async ({ page }) => {
  await openApp(page);
  await row(page, 'Leg press').focus();
  for (const key of ['a', '1', 'F2']) await page.keyboard.press(key);
  await expect(row(page, 'Leg press')).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(row(page, 'Shoulder press')).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(row(page, 'Leg press')).toBeFocused();
});
