/** The panel at the bottom: what it is called, what has the focus, what folds away, and that you can always see the line you are on. */
import { test, expect, RULES } from './fixtures.js';
import { actionButton, addLine, bringBack, expectWheel, finger, lastDay, openApp, openMachines, openSettings, openTab, otherButton, pick, row, sheet, showKeyboard, startDate, startWith, stillness } from './app.js';

const wheel = (page, name) => page.getByRole('spinbutton', { name, exact: true });
const labels = (page) => page.locator('#sheetLabels span').allTextContents();
const panel = (page, name) => page.getByRole('dialog', { name, exact: true });
const ownLine = (page) => page.getByRole('textbox', { name: 'Write your own line' });
const addButton = (page) => page.getByRole('button', { name: 'tap to add a line' });

const LEG_DAY = {
  machines: [{ id: 'm-leg-press', name: 'Leg press' }, { id: 'm-leg-curl', name: 'Leg curl' }, { id: 'm-abdominal', name: 'Abdominal' }],
  plans: [{ id: 'p', name: 'Leg day', machineIds: ['m-leg-press', 'm-leg-curl', 'm-abdominal'] }],
  lines: [
    { id: 'd1', type: 'date', date: '2026-11-20' },
    { id: 'a', type: 'machine', machineId: 'm-leg-press', name: 'Leg press', weight: 80, sets: 3, reps: 12 },
    { id: 'b', type: 'text', text: 'Bike 15 min' },
  ],
};

/* ---- What each panel is ---- */

test('every panel says what it is for, to a screen reader too, and starts on the thing you do first', async ({ page }) => {
  await startWith(page, LEG_DAY);
  await openApp(page);

  await addButton(page).click();
  await expect(panel(page, 'Add a line')).toBeVisible();
  expect(await labels(page)).toEqual(['Machine', 'kg', 'reps']);
  await expect(wheel(page, 'Machine')).toBeFocused();
  await expect(ownLine(page)).toHaveAttribute('placeholder', 'or write your own line');
  await expect(otherButton(page)).toBeHidden();
  await page.keyboard.press('Escape');

  await row(page, 'Leg press').click();
  await expect(panel(page, 'Change this line')).toBeVisible();
  await expect(wheel(page, 'Machine')).toBeFocused();
  await page.keyboard.press('Escape');

  await row(page, 'Bike 15 min').click(); // a line of your own: straight to its text, the wheels are folded away
  await expect(panel(page, 'Change this line')).toBeVisible();
  await expect(ownLine(page)).toBeFocused();
  await expect(wheel(page, 'Machine')).toBeHidden();
  await page.keyboard.press('Escape');

  await page.getByRole('button', { name: 'Start a new date' }).click();
  await expect(panel(page, 'Start a new date')).toBeVisible();
  expect(await labels(page)).toEqual(['day', 'month', 'year', 'plan']);
  await expect(wheel(page, 'Day')).toBeFocused();
  await expect(ownLine(page)).toBeHidden();
  await expect(actionButton(page)).toHaveText('Log');
  await page.keyboard.press('Escape');

  await page.locator('#lines .row--date').click();
  await expect(panel(page, 'Change the date')).toBeVisible();
  expect(await labels(page)).toEqual(['day', 'month', 'year']); // only a new date starts from a plan
  await expectWheel(page, 'Day', '20');
  await expectWheel(page, 'Month', '11');
  await expectWheel(page, 'Year', '2026');
  await page.keyboard.press('Escape');

  await openMachines(page);
  await page.getByRole('button', { name: 'tap here to add a plan' }).click();
  await expect(panel(page, 'New plan')).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Name of the plan' })).toBeFocused();
  await expect(page.getByRole('textbox')).toHaveAttribute('aria-label', 'Name of the plan');
  await expect(page.getByRole('textbox', { name: 'Name of the plan' })).toHaveAttribute('placeholder', 'name of the plan');
  await expect(actionButton(page)).toHaveText('Add plan');
  await page.keyboard.press('Escape');

  await page.getByRole('button', { name: 'tap here to add a machine' }).click();
  await expect(panel(page, 'New machine')).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Name of the machine' })).toBeFocused();
  await expect(page.getByRole('textbox')).toHaveAttribute('aria-label', 'Name of the machine');
  await expect(page.getByRole('textbox', { name: 'Name of the machine' })).toHaveAttribute('placeholder', 'name of the machine');
  await expect(actionButton(page)).toHaveText('Add machine');
  await page.keyboard.press('Escape');

  await page.locator('#planList .row').click();
  await page.getByRole('button', { name: 'tap here to add a machine' }).click();
  await expect(panel(page, 'Add a machine to Leg day')).toBeVisible();
  expect(await labels(page)).toEqual(['Machine']);
  await expect(wheel(page, 'Machine')).toBeFocused();
  await page.keyboard.press('Escape');
});

test('the panels for a copy: a question starts on its big button, the one to paste in on its field', async ({ page, browserName }) => {
  await openApp(page);
  await openSettings(page);
  await page.getByRole('button', { name: 'bring a copy back' }).click();
  await expect(panel(page, 'Bring a copy back')).toBeVisible();
  await expect(actionButton(page)).toBeFocused();
  await expect(actionButton(page)).toHaveText('From a file');
  await expect(otherButton(page)).toHaveText('From text');
  await expect(page.locator('#sheetInfo')).toHaveText(/Bring a copy back.*A copy you saved: the file, or its text\..*You see what is in it before it replaces anything\./);
  await page.keyboard.press('Escape');

  await bringBack(page, 'text');
  await expect(panel(page, 'Import from text')).toBeVisible();
  const area = page.getByRole('textbox', { name: 'Text of a backup' });
  // Safari gives no focus to a panel without wheels that follows right on another one. On an iPhone that is just as
  // well: the keyboard stays down, and the button to paste needs none.
  if (browserName === 'chromium') await expect(area).toBeFocused();
  await expect(area).toHaveAttribute('placeholder', 'paste the text of a backup here');
  await expect(actionButton(page)).toHaveText('Check the text');
  await expect(otherButton(page)).toHaveText('Cancel');
  await expect(page.locator('#sheetInfo')).toBeHidden(); // the question of the panel before is gone
});

test('opened again, the panel has nothing left of the time before', async ({ page }) => {
  await openApp(page);
  await bringBack(page, 'text');
  const area = page.getByRole('textbox', { name: 'Text of a backup' });
  await area.fill('my shopping list');
  await actionButton(page).click();
  await expect(page.getByRole('alert')).toHaveText('That is not a backup');
  await area.fill('my shopping list!'); // typing on: the message goes
  await expect(page.locator('#sheetError')).toBeHidden();
  await actionButton(page).click();
  await expect(page.locator('#sheetError')).toBeVisible();
  await page.keyboard.press('Escape');

  await bringBack(page, 'text');
  await expect(area).toHaveValue('');
  await expect(page.locator('#sheetError')).toBeHidden();
  await actionButton(page).click();
  await expect(page.locator('#sheetError')).toHaveText('There is nothing to import');
  await page.keyboard.press('Escape');

  await openTab(page, 'notebook');
  await addButton(page).click();
  await expect(area).toBeHidden();
  await expect(page.getByRole('button', { name: 'Paste from clipboard' })).toBeHidden();
  await expect(page.locator('#sheetError')).toBeHidden();
  await expect(otherButton(page)).toBeHidden();
  await ownLine(page).fill('half a li');
  await page.keyboard.press('Escape');
  await addButton(page).click();
  await expect(ownLine(page)).toHaveValue('');
});

/* ---- While it is open ---- */

test('while a panel is open nothing behind it can be reached; after it, everything can', async ({ page }) => {
  await openApp(page);
  const behind = ['#notebook', '#settings', '#plan', '#machines', '#group', '#stats', '#machineStats', '#tabs', '#timerBtn', '#todayBtn'];
  const inert = () => page.evaluate((all) => all.filter((id) => /** @type {HTMLElement} */ (document.querySelector(id)).inert), behind);
  expect(await inert()).toEqual([]);
  await expect(page.locator('#backdrop')).toBeHidden();
  await addButton(page).click();
  expect(await inert()).toEqual(behind);
  await expect(page.locator('#backdrop')).toBeVisible();
  await page.keyboard.press('Escape');
  expect(await inert()).toEqual([]);
  await expect(page.locator('#backdrop')).toBeHidden();
  await expect(sheet(page)).toBeHidden();
  expect(await page.evaluate(() => document.activeElement === document.body)).toBe(true); // no focus left on a panel that is gone
});

test('the Tab key goes round inside the panel', RULES, async ({ page }) => {
  await openApp(page);
  await addButton(page).click();
  const seen = new Set();
  for (let i = 0; i < 8; i++) {
    await page.keyboard.press('Tab');
    await page.waitForTimeout(300); // after the text field the wheels unfold again
    seen.add(await page.evaluate(() => {
      const el = /** @type {HTMLElement} */ (document.activeElement);
      return el === document.body ? 'page' : el.closest('#sheet') ? el.getAttribute('aria-label') || el.textContent : `behind: ${el.outerHTML.slice(0, 60)}`;
    }));
  }
  seen.delete('page'); // the browser's own buttons come in between
  expect([...seen].sort()).toEqual(['Log set 1', 'Machine', 'Reps', 'Weight in kg', 'Write your own line']);
});

test('while the machine wheel turns, the line in pencil has the numbers of that machine already', RULES, async ({ page }) => {
  await startWith(page, { ...LEG_DAY, lines: [
    { id: 'd', type: 'date', date: '2026-11-20' },
    { id: 'a', type: 'machine', machineId: 'm-leg-extension', name: 'Leg extension', weight: 55, sets: 1, reps: 8 },
    { id: 'b', type: 'machine', machineId: 'm-leg-curl', name: 'Leg curl', weight: 40, sets: 1, reps: 10 },
  ] });
  await openApp(page);
  await addButton(page).click();
  await expectWheel(page, 'Machine', 'Leg curl');
  /** Presses the arrow down on the machine wheel, and says what stands in pencil right then: before the wheel has settled. */
  const pencil = await wheel(page, 'Machine').evaluate((el) => {
    el.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true }));
    return [...document.querySelectorAll('#rowNext .row-content > *')].map((part) => part.textContent);
  });
  expect(pencil.slice(0, 2)).toEqual(['Leg extension', '55 × 8 × 1']);
  await expect(page.locator('#rowNext .row-content')).toHaveClass('row-content is-pencil');
});

test('a wheel that still turns when the panel closes writes nothing any more', RULES, async ({ page }) => {
  await startWith(page, LEG_DAY);
  await openApp(page);
  await addButton(page).click();
  await wheel(page, 'Machine').evaluate((el) => { // both at once: no wheel has settled in between
    el.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true }));
    el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
  });
  await expect(sheet(page)).not.toHaveClass(/is-open/);
  await page.waitForTimeout(400);
  await expect(page.locator('#rowNext')).toHaveText('tap to add a line');
});

test('a double tap on Log writes one line', async ({ page }) => {
  await startWith(page, LEG_DAY);
  await openApp(page);
  await addButton(page).click();
  await ownLine(page).fill('done');
  await actionButton(page).dblclick(); // the panel is still sliding away at the second tap
  await expect(sheet(page)).not.toHaveClass(/is-open/);
  expect(await lastDay(page)).toEqual(['Leg press', 'Bike 15 min', 'done']);
});

test('back to the numbers a line had: it stands there in pen again, as it was', async ({ page }) => {
  await startWith(page, LEG_DAY);
  await openApp(page);
  const line = row(page, 'Leg press');
  const before = await line.innerText();
  await line.click();
  await pick(page, 'Reps', '10');
  await expect(line.locator('.nums')).toHaveText('80 × 10 × 3');
  await expect(line.locator('.row-content')).toHaveClass(/is-pencil/);
  await pick(page, 'Reps', '12');
  await expect(line.locator('.row-content')).not.toHaveClass(/is-pencil/);
  expect(await line.innerText()).toBe(before);
  await expect(actionButton(page)).toHaveText('Log set 4');
});

test('change an older line: the wheels have its own numbers, not those of the last time', RULES, async ({ page }) => {
  await startWith(page, { ...LEG_DAY, lines: [
    { id: 'd', type: 'date', date: '2026-11-13' },
    { id: 'a', type: 'machine', machineId: 'm-leg-press', name: 'Leg press', weight: 70, sets: 2, reps: 9 },
    { id: 'e', type: 'date', date: '2026-11-20' },
    { id: 'b', type: 'machine', machineId: 'm-leg-press', name: 'Leg press', weight: 80, sets: 3, reps: 12 },
  ] });
  await openApp(page);
  await page.locator('#lines .row--machine').first().click();
  await expectWheel(page, 'Weight in kg', '70');
  await expectWheel(page, 'Reps', '9');
  await page.keyboard.press('Escape');

  // The mark of the line while you change it: compared with the time before, not with itself.
  const last = page.locator('#lines .row--machine').last();
  await expect(last.getByRole('img')).toHaveAttribute('aria-label', 'heavier than last time');
  await last.click();
  await pick(page, 'Weight in kg', '85');
  await expect(last.getByRole('img')).toHaveAttribute('aria-label', 'heavier than last time');
  await pick(page, 'Weight in kg', '70');
  await expect(last.getByRole('img')).toHaveAttribute('aria-label', 'same weight, 1 time in a row');
  await pick(page, 'Weight in kg', '65');
  await expect(last.getByRole('img')).toHaveAttribute('aria-label', 'lighter than last time');
});

test('while you type the wheels fold away; clear the field and they come back as they were', async ({ page }) => {
  await openApp(page);
  await startDate(page);
  await addButton(page).click();
  await pick(page, 'Machine', 'Fly');
  await pick(page, 'Weight in kg', '25');
  await ownLine(page).click();
  await expect(wheel(page, 'Machine')).toBeHidden(); // room for the keyboard
  await ownLine(page).fill('Stretch');
  await expect(page.locator('#rowNext')).toHaveText('Stretch');
  await expect(page.locator('#rowNext .row-content')).toHaveClass(/is-pencil/);
  await expect(actionButton(page)).toHaveText('Log');
  await ownLine(page).fill('');
  await expect(actionButton(page)).toHaveText('Log set 1'); // back to the machine on the wheel
  await expect(page.locator('#rowNext')).toHaveText(/Fly/);
  await ownLine(page).blur();
  await expect(wheel(page, 'Machine')).toBeVisible();
  await expectWheel(page, 'Machine', 'Fly');
  await expectWheel(page, 'Weight in kg', '25');
  await actionButton(page).click();
  expect(await lastDay(page)).toEqual(['Fly']);
});

test('text that is typed stays typed when the field loses the focus: the wheels stay folded', RULES, async ({ page }) => {
  await openApp(page);
  await addButton(page).click();
  await ownLine(page).fill('Stretch');
  await ownLine(page).blur();
  await page.waitForTimeout(400); // longer than the panel waits before it unfolds
  await expect(wheel(page, 'Machine')).toBeHidden();
  await actionButton(page).click();
  expect((await lastDay(page)).at(-1)).toBe('Stretch');
});

test('only spaces is nothing typed: the machine on the wheel is logged', RULES, async ({ page }) => {
  await openApp(page);
  await startDate(page);
  await addButton(page).click();
  await pick(page, 'Machine', 'Fly');
  await ownLine(page).fill('   ');
  await actionButton(page).click();
  expect(await lastDay(page)).toEqual(['Fly']);
});

test('a panel that opens takes the message with Undo away: it would cover the buttons', async ({ page }) => {
  await openApp(page);
  await row(page, 'Leg press').focus();
  await page.keyboard.press('Delete');
  await expect(page.getByRole('button', { name: 'Undo' })).toBeVisible();
  await addButton(page).click();
  await expect(page.getByRole('button', { name: 'Undo' })).toBeHidden();
});

test('going back while a panel is open closes the panel', async ({ page }) => {
  await openApp(page);
  await openMachines(page);
  await page.getByRole('button', { name: 'tap here to add a plan' }).click();
  await expect(sheet(page)).toHaveClass(/is-open/);
  await page.goBack();
  await expect(sheet(page)).not.toHaveClass(/is-open/);
  await expect(page.locator('#notebook')).toBeVisible();
  await addButton(page).click(); // and the notebook works as usual
  await expect(panel(page, 'Add a line')).toBeVisible();
});

/* ---- Room: you always see what you are doing ---- */

/** How far the bottom of a line is above the top of the panel, in px. */
async function roomAbovePanel(page, line) {
  await stillness(page);
  const [a, b] = await Promise.all([line.boundingBox(), sheet(page).boundingBox()]);
  return { above: b.y - (a.y + a.height), top: a.y };
}

/** The line is in sight: above the panel, and under the row with the tabs. It may take a moment to scroll there. */
const expectInSight = (page, line) => expect(async () => {
  const { above, top } = await roomAbovePanel(page, line);
  expect(above).toBeGreaterThanOrEqual(0);
  expect(top).toBeGreaterThanOrEqual(44);
}).toPass({ timeout: 4000 });

test('the line you change, add or start is always in sight above the panel', async ({ page }) => {
  await startWith(page, { ...LEG_DAY, lines: [...LEG_DAY.lines, ...Array.from({ length: 30 }, (_, i) => ({ id: `t${i}`, type: 'text', text: `line ${i}` }))] });
  await openApp(page);
  await addButton(page).click();
  await expectInSight(page, page.locator('#rowNext'));
  await page.keyboard.press('Escape');

  await row(page, 'line 29').click();
  await expectInSight(page, row(page, 'line 29'));
  await page.keyboard.press('Escape');

  await page.getByRole('button', { name: 'Start a new date' }).click();
  await expectInSight(page, page.locator('#rowDate'));
  await pick(page, 'Plan', 'Leg day'); // three machines come under the date
  await expect(page.locator('#rowPlan .row-content')).toHaveText(['Leg press', 'Leg curl', 'Abdominal']);
  await expectInSight(page, page.locator('#rowPlan .row-content').last());
  await actionButton(page).click();

  // The day has started: the panel is on its first machine, and later on the last one.
  await expect(actionButton(page)).toHaveText('Log set 1');
  await expectInSight(page, row(page, 'Leg press'));
  await actionButton(page).click();
  await expectInSight(page, row(page, 'Leg press'));
  await pick(page, 'Reps', '10'); // other reps: a line of its own, under it
  await expectInSight(page, page.locator('#lines [data-preview]'));
  await pick(page, 'Reps', '12');
  await otherButton(page).click();
  await expectInSight(page, row(page, 'Leg curl'));
  await expect(otherButton(page)).toBeHidden(); // nothing logged on it yet: no button to the next machine
  await actionButton(page).click();
  await otherButton(page).click();
  await expectInSight(page, row(page, 'Abdominal'));
});

test('a line that is in sight already does not move when its panel opens', async ({ page }) => {
  await openApp(page);
  await page.evaluate(() => window.scrollTo(0, 0));
  const first = page.locator('#lines .row--machine').first();
  const before = await first.boundingBox();
  await first.click();
  await stillness(page);
  await page.waitForTimeout(300); // a scroll would have started by now
  expect((await first.boundingBox()).y).toBe(before.y);
});

test('the space bar on a line opens its panel, and does nothing more: the page and the wheels stay', RULES, async ({ page }) => {
  await openApp(page);
  await page.evaluate(() => window.scrollTo(0, 0));
  const first = page.locator('#lines .row--machine').first();
  const before = await first.boundingBox();
  const name = await first.locator('.name').innerText();
  await first.focus();
  await page.keyboard.press(' ');
  await expect(sheet(page)).toHaveClass(/is-open/);
  await page.waitForTimeout(500);
  expect((await first.boundingBox()).y).toBe(before.y);
  await expectWheel(page, 'Machine', name); // the wheel has the focus by now: the rest of the key could turn it
});

test('in the day of a plan the page stays still from set to set, and to the next machine', async ({ page }) => {
  await startWith(page, { ...LEG_DAY, lines: [...LEG_DAY.lines, ...Array.from({ length: 30 }, (_, i) => ({ id: `t${i}`, type: 'text', text: `line ${i}` }))] });
  await openApp(page);
  await page.getByRole('button', { name: 'Start a new date' }).click();
  await pick(page, 'Plan', 'Leg day');
  await stillness(page);
  await page.waitForTimeout(500); // the page has scrolled to where it stays
  await page.evaluate(() => {
    const places = /** @type {any} */ (window).places = new Set([Math.round(window.scrollY)]);
    window.addEventListener('scroll', () => places.add(Math.round(window.scrollY)));
  });
  await actionButton(page).click(); // the day starts: its lines come where they stood in pencil
  await expect(actionButton(page)).toHaveText('Log set 1');
  await page.waitForTimeout(500);
  expect(await page.evaluate(() => /** @type {any} */ (window).places.size)).toBe(1);

  await actionButton(page).click(); // the first set: the panel gets a second button, and is higher from now on
  await expect(otherButton(page)).toBeVisible();
  await stillness(page);
  await page.waitForTimeout(500);
  await page.evaluate(() => {
    const { places } = /** @type {any} */ (window);
    places.clear();
    places.add(Math.round(window.scrollY));
  });
  await actionButton(page).click();
  await expect(actionButton(page)).toHaveText('Log set 3');
  await page.waitForTimeout(500);
  const places = () => page.evaluate(() => [.../** @type {any} */ (window).places]);
  const [start, ...others] = await places();
  expect(others).toEqual([]); // it never moved, not even back and forth
  await otherButton(page).click(); // the next machine is one line down: it may go there, but not up first
  await expect(page.locator('#sheetTitle')).toHaveText('Log a set');
  await expect(otherButton(page)).toBeHidden();
  await page.waitForTimeout(500);
  expect(Math.min(...(await places()))).toBe(start);
});

test('the line you pick stands right above the panel, when the page had to move for it', async ({ page }) => {
  await startWith(page, { ...LEG_DAY, lines: [...LEG_DAY.lines, ...Array.from({ length: 30 }, (_, i) => ({ id: `t${i}`, type: 'text', text: `line ${i}` }))] });
  await openApp(page);
  const above = async (line) => Math.round((await roomAbovePanel(page, line)).above);
  await addButton(page).click();
  await expect.poll(() => above(page.locator('#rowNext'))).toBe(16);
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Start a new date' }).click();
  await expect.poll(() => above(page.locator('#rowDate'))).toBe(16);
  await pick(page, 'Plan', 'Leg day');
  await expect.poll(() => above(page.locator('#rowPlan .row-content').last())).toBe(16);
  await actionButton(page).click();
  await actionButton(page).click(); // the first set: from now on there is room for one more line, for a set with other reps
  await expect(actionButton(page)).toHaveText('Log set 2');
  await expect.poll(() => above(row(page, 'Leg press'))).toBeGreaterThanOrEqual(16 + 44);
});

test('when the panel closes, the room it needed is given back', async ({ page }) => {
  await openApp(page);
  const height = () => page.evaluate(() => document.documentElement.scrollHeight);
  const before = await height();
  await addButton(page).click();
  expect(await height()).toBeGreaterThan(before);
  await page.keyboard.press('Escape');
  expect(await height()).toBe(before);
  await page.getByRole('button', { name: 'Start a new date' }).click();
  await actionButton(page).click(); // a date, and nothing after it
  await expect(sheet(page)).not.toHaveClass(/is-open/);
  await expect.poll(() => page.locator('#notebookFiller').evaluate((el) => el.style.height)).toBe('');
  await addLine(page, { text: 'done' });
  await expect(sheet(page)).not.toHaveClass(/is-open/);
  expect(await page.locator('#notebookFiller').evaluate((el) => el.style.height)).toBe('');
});

test('after Done on the last machine of a plan the room is given back too', RULES, async ({ page }) => {
  await startWith(page, { ...LEG_DAY, plans: [{ id: 'p', name: 'Leg day', machineIds: ['m-leg-press'] }] });
  await openApp(page);
  await startDate(page, 'Leg day');
  await actionButton(page).click();
  await expect(otherButton(page)).toHaveText('Done');
  await otherButton(page).click();
  await expect(sheet(page)).not.toHaveClass(/is-open/);
  expect(await page.locator('#notebookFiller').evaluate((el) => el.style.height)).toBe('');
});

for (const [what, size] of Object.entries({ 'a phone held sideways': { width: 750, height: 342 }, 'a very small phone': { width: 320, height: 480 } })) {
  test(`on ${what} every panel fits: its top is on the screen, and its buttons can be reached`, async ({ page }) => {
    await page.setViewportSize(size);
    await startWith(page, LEG_DAY);
    await openApp(page);
    const expectFits = async () => {
      await stillness(page);
      const box = await sheet(page).boundingBox();
      expect(box.y).toBeGreaterThanOrEqual(0);
      expect(box.y + box.height).toBeLessThanOrEqual(size.height + 1);
      for (const button of [actionButton(page), otherButton(page)]) {
        if (await button.isHidden()) continue;
        await button.scrollIntoViewIfNeeded();
        await expect(button).toBeInViewport({ ratio: 0.99 });
      }
    };
    await addButton(page).click();
    await expectFits();
    await page.keyboard.press('Escape');
    await startDate(page, 'Leg day');
    await actionButton(page).click(); // with a second button, to the next machine
    await expect(otherButton(page)).toHaveText('Next: Leg curl');
    await expectFits();
    await page.keyboard.press('Escape');
    await bringBack(page, 'text');
    await expectFits();
  });
}

test('with the keyboard up the panel stands on it, also when the browser pushed the page up', RULES, async ({ page }) => {
  await openApp(page);
  await openMachines(page);
  await page.getByRole('button', { name: 'tap here to add a plan' }).click();
  await stillness(page);
  const bottom = async () => { const { y, height } = await sheet(page).boundingBox(); return Math.round(y + height); };
  const screen = await page.evaluate(() => window.innerHeight);
  expect(await bottom()).toBe(screen);
  await showKeyboard(page, 300);
  expect(await bottom()).toBe(300);
  await showKeyboard(page, 300, { offsetTop: 60, event: 'scroll' }); // the room that is left starts 60 px lower
  expect(await bottom()).toBe(360);
  await showKeyboard(page, screen); // and down again
  expect(await bottom()).toBe(screen);
});

test('with hardly any room the field you type in is the part that shows', RULES, async ({ page }) => {
  await openApp(page);
  await openMachines(page);
  await page.getByRole('button', { name: 'tap here to add a plan' }).click();
  await stillness(page);
  await sheet(page).evaluate((el) => { el.style.maxHeight = '70px'; el.scrollTop = 1000; }); // scrolled down to the button
  await showKeyboard(page, 70);
  const field = await page.getByRole('textbox', { name: 'Name of the plan' }).boundingBox();
  expect(field.y).toBeGreaterThanOrEqual(0);
  expect(field.y + field.height).toBeLessThanOrEqual(70);
  await page.keyboard.press('Escape');
  await sheet(page).evaluate((el) => { el.style.maxHeight = ''; });

  await bringBack(page, 'text'); // and the big one to paste in
  await stillness(page);
  await sheet(page).evaluate((el) => { el.style.maxHeight = '200px'; el.scrollTop = 1000; });
  await showKeyboard(page, 200);
  const area = await page.getByRole('textbox', { name: 'Text of a backup' }).boundingBox();
  expect(Math.max(0, Math.min(200, area.y + area.height) - Math.max(0, area.y))).toBeGreaterThan(Math.min(area.height, 200) - 25);
});

test('the wheels stand next to each other, each under its own label', async ({ page }) => {
  await startWith(page, LEG_DAY);
  await openApp(page);
  /** Each wheel with the label above it: where both are, and where the words of the label stand. */
  const columns = () => page.evaluate(() => {
    const box = (el) => { const { left, right, top } = el.getBoundingClientRect(); return { left, right, top }; };
    const words = (el) => { const range = document.createRange(); range.selectNodeContents(el); return box(range); };
    const above = [...document.querySelectorAll('#sheetLabels span')];
    return [...document.querySelectorAll('#sheetWheels .wheel')].map((el, i) => ({ text: above[i].textContent, wheel: box(el), label: box(above[i]), words: words(above[i]) }));
  });
  /** `names`: the labels of the wheels with names on them. Those start on the left, like the names; the others stand in the middle. */
  const expectLinedUp = async (names) => {
    await stillness(page);
    const all = await columns();
    all.forEach(({ text, wheel: under, label, words }, i) => {
      expect(Math.abs(under.left - label.left) + Math.abs(under.right - label.right), text).toBeLessThan(1);
      expect(under.top, text).toBe(all[0].wheel.top);
      if (i) expect(under.left, text).toBeGreaterThanOrEqual(all[i - 1].wheel.right);
      if (names.includes(text)) expect(words.left - under.left, text).toBeLessThan(24);
      else if (text) expect(Math.abs(words.left + words.right - under.left - under.right), text).toBeLessThan(4);
    });
    return all;
  };

  await addButton(page).click();
  await expectLinedUp(['Machine']);
  await pick(page, 'Machine', 'Treadmill');
  await expectLinedUp(['Cardio']);
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Start a new date' }).click();
  await expectLinedUp(['plan']);
  await page.keyboard.press('Escape');
  await page.locator('#lines .row--date').click(); // three small wheels: in the middle of the panel
  const all = await expectLinedUp([]);
  const { x, width } = await sheet(page).boundingBox();
  expect(Math.abs(all[0].wheel.left - x - (x + width - all.at(-1).wheel.right))).toBeLessThan(2);
  await page.keyboard.press('Escape');
  await openMachines(page);
  await page.locator('#planList .row').click();
  await page.getByRole('button', { name: 'tap here to add a machine' }).click();
  const [only] = await expectLinedUp(['Machine']);
  expect(only.wheel.right - only.wheel.left).toBeGreaterThan(300); // all the room there is
  const starts = await wheel(page, 'Machine').evaluate((el) => {
    const around = [...el.querySelectorAll('.wheel-item')].filter((item) => /** @type {HTMLElement} */ (item).style.transform);
    return around.map((item) => { const range = document.createRange(); range.selectNodeContents(item); return range.getBoundingClientRect().left - el.getBoundingClientRect().left; });
  });
  expect(Math.max(...starts)).toBeLessThan(24); // the names too
});

test('when a panel closes nothing in it keeps the focus: the keyboard of the phone goes down', async ({ page }) => {
  await openApp(page);
  await openMachines(page);
  for (const close of ['Escape', 'Enter']) {
    await page.getByRole('button', { name: 'tap here to add a plan' }).click();
    const field = page.getByRole('textbox', { name: 'Name of the plan' });
    await expect(field).toBeFocused();
    await field.fill('Push');
    await page.keyboard.press(close);
    await expect(sheet(page)).not.toHaveClass(/is-open/);
    expect(await page.evaluate(() => document.activeElement === document.body)).toBe(true);
  }
});

test.describe('a finger on an open panel', () => {
  test.skip(({ isMobile, browserName }) => !isMobile || browserName !== 'chromium', 'only Chromium gets real touch events, which scroll the page');

  /** Drags a finger `dy` px over the middle of an element, or `from` px under its top. */
  async function drag(page, locator, dy, from) {
    const { x, y, width, height } = await locator.boundingBox();
    const start = y + (from ?? height / 2);
    const touch = await finger(page);
    await touch.down(x + width / 2, start);
    for (let i = 1; i <= 8; i++) await touch.move(x + width / 2, start + (dy * i) / 8);
    await touch.up();
    await page.waitForTimeout(200);
  }

  test('the paper behind it stays where it is, on the panel and beside it', async ({ page }) => {
    await openApp(page);
    await addButton(page).click();
    await stillness(page);
    await page.waitForTimeout(400); // the page has made room for the panel
    const before = await page.evaluate(() => window.scrollY);
    expect(before).toBeGreaterThan(200);
    await drag(page, page.locator('#sheetLabels'), 120);
    await drag(page, page.locator('#backdrop'), 120, 60);
    await drag(page, ownLine(page), 120);
    expect(await page.evaluate(() => window.scrollY)).toBe(before);
    await expect(sheet(page)).toHaveClass(/is-open/); // a drag is no tap
  });

  test('a panel that is higher than the room it has scrolls, to reach its buttons', async ({ page }) => {
    await page.setViewportSize({ width: 640, height: 230 });
    await openApp(page);
    await addButton(page).click();
    await stillness(page);
    const scrolled = () => sheet(page).evaluate((el) => el.scrollTop);
    expect(await scrolled()).toBe(0);
    await drag(page, page.locator('#sheetLabels'), -80);
    expect(await scrolled()).toBeGreaterThan(20);
  });
});

/* ---- Lines with something special ---- */

test('a wheel can start on any number: the first, the second, the last', RULES, async ({ page }) => {
  await startWith(page, { ...LEG_DAY, lines: [1, 2, 50].map((reps, i) => ({ id: `r${reps}`, type: 'machine', machineId: LEG_DAY.machines[i].id, name: LEG_DAY.machines[i].name, weight: i * 2.5, sets: 1, reps })) });
  await openApp(page);
  for (const [i, [name, kg, reps]] of [['Leg press', '0', '1'], ['Leg curl', '2.5', '2'], ['Abdominal', '5', '50']].entries()) {
    await page.locator('#lines .row').nth(i).click();
    await expectWheel(page, 'Machine', name);
    await expectWheel(page, 'Weight in kg', kg);
    await expectWheel(page, 'Reps', reps);
    await expect(wheel(page, 'Reps').locator('.is-current')).toHaveText(reps);
    await page.keyboard.press('Escape');
  }
});

test('from a very heavy machine to minutes, or a class: that wheel has far fewer numbers', RULES, async ({ page }) => {
  await startWith(page, { ...LEG_DAY, lines: [
    { id: 'd', type: 'date', date: '2026-11-20' },
    { id: 'c', type: 'text', text: 'French Polynesia #3' },
    { id: 'a', type: 'machine', machineId: 'm-abdominal', name: 'Abdominal', weight: 300, sets: 1, reps: 5 },
  ] });
  await page.addInitScript(() => localStorage.setItem('fitness-notebook.prefs.v1', JSON.stringify({ kgStep: 0.5 }))); // 601 numbers on the kg wheel
  await openApp(page);
  await addButton(page).click();
  await expectWheel(page, 'Weight in kg', '300');
  await pick(page, 'Machine', 'Treadmill'); // right above it, so in one go
  expect(await labels(page)).toEqual(['Cardio', 'min', '']);
  await pick(page, 'Machine', 'French Polynesia');
  await expectWheel(page, 'Class number', '4');
  expect(await labels(page)).toEqual(['Cardio', 'class #', '']);
  await pick(page, 'Class number', '6');
  await expect(page.locator('#rowNext')).toHaveText('French Polynesia #6');
  await pick(page, 'Machine', 'Abdominal');
  expect(await labels(page)).toEqual(['Machine', 'kg', 'reps']);
  await expectWheel(page, 'Weight in kg', '300');
});

test('a line of your own in the day of a plan: in pencil under the set you just did, and then in pen', async ({ page }) => {
  await startWith(page, LEG_DAY);
  await openApp(page);
  await startDate(page, 'Leg day');
  await actionButton(page).click();
  await expect(actionButton(page)).toHaveText('Log set 2');
  await ownLine(page).fill('knee hurts a bit');
  const preview = page.locator('#lines [data-preview]');
  await expect(preview).toHaveText('knee hurts a bit');
  await expect(preview.locator('.row-content')).toHaveClass('row-content is-pencil is-text');
  await expect(actionButton(page)).toHaveText('Log');
  await actionButton(page).click();
  await expect(sheet(page)).not.toHaveClass(/is-open/); // not a set: no next one
  expect(await lastDay(page)).toEqual(['Leg press', 'knee hurts a bit', 'Leg curl', 'Abdominal']);
});

test('a machine that is gone can still be picked for its own old line, and keeps its name', async ({ page }) => {
  await startWith(page, { ...LEG_DAY, lines: [...LEG_DAY.lines, { id: 'c', type: 'machine', machineId: 'm-gone', name: 'Old rowing thing', weight: 31.25, sets: 2, reps: 9 }] });
  await openApp(page);
  await row(page, 'Old rowing thing').click();
  await expectWheel(page, 'Machine', 'Old rowing thing');
  await expectWheel(page, 'Weight in kg', '31.25'); // between two steps of the wheel, but there
  await expectWheel(page, 'Reps', '9');
  await expect(actionButton(page)).toHaveText('Log set 3');
  await pick(page, 'Reps', '10');
  await actionButton(page).click();
  await expect(row(page, 'Old rowing thing').locator('.nums')).toHaveText('31.25 × 10 × 2');
  await addButton(page).click();
  const items = await wheel(page, 'Machine').locator('.wheel-item').allTextContents();
  expect(items).not.toContain('Old rowing thing'); // not for a new line
});

test('turn a line of your own into a machine, and a machine into a line of your own', RULES, async ({ page }) => {
  await startWith(page, LEG_DAY);
  await openApp(page);
  await row(page, 'Bike 15 min').click();
  await ownLine(page).fill('');
  await ownLine(page).blur();
  await expect(wheel(page, 'Machine')).toBeVisible();
  await pick(page, 'Machine', 'Leg curl');
  await expect(actionButton(page)).toHaveText('Save');
  await actionButton(page).click();
  expect(await lastDay(page)).toEqual(['Leg press', 'Leg curl']);
  await row(page, 'Leg curl').click();
  await ownLine(page).fill('Walk');
  await expect(actionButton(page)).toHaveText('Save');
  await actionButton(page).click();
  expect(await lastDay(page)).toEqual(['Leg press', 'Walk']);
});

test('while you pick, the line shows the mark it will get', RULES, async ({ page }) => {
  await startWith(page, LEG_DAY);
  await openApp(page);
  await startDate(page);
  await addButton(page).click();
  await pick(page, 'Machine', 'Leg press');
  const mark = page.locator('#rowNext').getByRole('img');
  await expect(mark).toHaveAttribute('aria-label', 'same weight, 1 time in a row');
  await pick(page, 'Weight in kg', '85');
  await expect(mark).toHaveAttribute('aria-label', 'heavier than last time');
  await pick(page, 'Weight in kg', '75');
  await expect(mark).toHaveAttribute('aria-label', 'lighter than last time');
  await pick(page, 'Machine', 'Leg curl'); // the first time
  await expect(mark).toHaveCount(0);
  await page.keyboard.press('Escape');

  await startDate(page, 'Leg day'); // in the day of a plan, for a line right under the one you just did
  await actionButton(page).click();
  await expect(actionButton(page)).toHaveText('Log set 2');
  await expect(row(page, 'Leg press').getByRole('img')).toHaveAttribute('aria-label', 'same weight, 1 time in a row');
  await pick(page, 'Reps', '10');
  const under = page.locator('#lines [data-preview]');
  await expect(under.locator('.row-content')).toHaveClass('row-content is-pencil');
  await expect(under.getByRole('img')).toHaveAttribute('aria-label', 'same weight, 2 times in a row');
  await pick(page, 'Weight in kg', '85');
  await expect(under.getByRole('img')).toHaveAttribute('aria-label', 'heavier than last time');
  await page.keyboard.press('Escape');
  await page.locator('#lines .row--date').last().focus();
  await page.keyboard.press('Delete');
  await expect(page.locator('#lines .row--date')).toHaveCount(2);

  await row(page, 'Leg press').click(); // the same when a line is changed
  await pick(page, 'Reps', '10');
  await expect(row(page, 'Leg press').locator('.row-content')).toHaveClass(/is-pencil/);
  await page.keyboard.press('Escape');
  await expect(row(page, 'Leg press').locator('.row-content')).not.toHaveClass(/is-pencil/); // back in pen
});

test('in the day of a plan that is not the last day, the mark looks at the day itself', RULES, async ({ page }) => {
  await startWith(page, { ...LEG_DAY, lines: [
    { id: 'd', type: 'date', date: '2026-11-18', plan: 'Leg day' },
    { id: 'p', type: 'plan', machineId: 'm-leg-press', name: 'Leg press' },
    { id: 'e', type: 'date', date: '2026-11-20' },
    { id: 'b', type: 'machine', machineId: 'm-leg-press', name: 'Leg press', weight: 70, sets: 3, reps: 12 },
  ] });
  await openApp(page);
  await page.locator('#lines .row--plan').click();
  await pick(page, 'Weight in kg', '80');
  await actionButton(page).click();
  await expect(actionButton(page)).toHaveText('Log set 2');
  await pick(page, 'Weight in kg', '75'); // lighter than the 80 above it, though heavier than the 70 of two days later
  await expect(page.locator('#lines [data-preview]').getByRole('img')).toHaveAttribute('aria-label', 'lighter than last time');
});

test('add a set to an older line: the pencil on the new line goes, the button says which set', RULES, async ({ page }) => {
  await startWith(page, LEG_DAY);
  await openApp(page);
  await startDate(page);
  await addLine(page, { machine: 'Leg press', kg: '80', reps: '12' });
  await addButton(page).click();
  await expect(actionButton(page)).toHaveText('Log set 2');
  await expect(page.locator('#rowNext')).toHaveText(''); // the set goes on the line above
  await pick(page, 'Reps', '10');
  await expect(page.locator('#rowNext')).toHaveText(/Leg press80 × 10 × 1/);
  await pick(page, 'Reps', '12');
  await expect(page.locator('#rowNext')).toHaveText('');
  await actionButton(page).click();
  await expect(row(page, 'Leg press').locator('.nums')).toHaveText('80 × 12 × 2');
});
