/** Nothing you wrote gets lost: what is saved, and what the app does when saving is not possible or what was saved is broken. */
import { test, expect, RULES } from './fixtures.js';
import { actionButton, addLine, backTo, lastDay, openApp, openMachines, openSettings, openTab, pick, row, rows, saved, sheet, startDate, startWith } from './app.js';

const NOTEBOOK = 'fitness-notebook.v1';

/** Every line on the screen, as you read it. */
const written = (page) => rows(page).locator('.row-content').allInnerTexts();

test('after every change the saved notebook is the one on the screen', async ({ page }) => {
  /** What is saved, and what the app has in its memory: the same, after each step. */
  const expectSaved = async () => {
    const memory = await page.evaluate(() => JSON.parse(JSON.stringify(/** @type {any} */ (window).FN.app.app.notebook.data)));
    expect(await saved(page)).toEqual(memory);
  };
  await openApp(page);
  await expectSaved();
  await startDate(page);
  await expectSaved();
  await addLine(page, { machine: 'Fly', kg: '20', reps: '10' });
  await expectSaved();
  await row(page, 'Fly').click(); // one more set
  await actionButton(page).click();
  await expectSaved();
  await row(page, 'Fly').focus();
  await page.keyboard.press('Delete');
  await expect(page.getByRole('button', { name: 'Undo' })).toBeVisible();
  await expectSaved();
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(row(page, 'Fly')).toBeVisible();
  await expectSaved();
});

test('everything is as you left it after a reload: lines, plans in your order, your own machines, settings', async ({ page }) => {
  await openApp(page);
  await openMachines(page);
  for (const name of ['Push', 'Pull']) {
    await page.getByRole('button', { name: 'tap here to add a plan' }).click();
    await page.getByRole('textbox', { name: 'Name of the plan' }).fill(name);
    await actionButton(page).click();
    await backTo(page, 'machines');
  }
  await page.getByRole('button', { name: 'tap here to add a machine' }).click();
  await page.getByRole('textbox', { name: 'Name of the machine' }).fill('Aerobic step');
  await actionButton(page).click();
  await openSettings(page);
  await page.getByRole('radio', { name: 'Large' }).click();
  await page.getByRole('button', { name: '15 seconds more' }).click();
  await openTab(page, 'notebook');
  await startDate(page, 'Pull'); // a plan without machines: only the date
  await addLine(page, { machine: 'Aerobic step', kg: '25', reps: '15' });
  const lines = await written(page);

  await page.reload();
  expect(await written(page)).toEqual(lines);
  expect(await lastDay(page)).toEqual(['Aerobic step']);
  await openMachines(page);
  await expect(page.locator('#planList .name')).toHaveText(['Push', 'Pull']);
  await expect(page.locator('#ownList .name')).toHaveText(['Aerobic step', 'Dumbbells']);
  await openSettings(page);
  await expect(page.getByRole('radio', { name: 'Large' })).toHaveAttribute('aria-checked', 'true');
  await expect(page.locator('#restTimeValue')).toHaveText('1:45');
});

test('the example lines you removed stay away, also after a reload', RULES, async ({ page }) => {
  await openApp(page);
  await openSettings(page);
  await page.getByRole('button', { name: 'remove the example lines' }).click();
  await expect(page.getByRole('button', { name: 'remove the example lines' })).toBeHidden();
  await page.reload();
  await expect(page.getByRole('button', { name: 'Start a new date' })).toHaveText('tap to start with a date');
  await expect(rows(page)).toHaveCount(0);
  await openSettings(page);
  await expect(page.getByRole('button', { name: 'remove the example lines' })).toBeHidden();
});

/** Logs a set and changes a setting, to see that the app works whatever happens to the saving. */
async function useTheApp(page) {
  await startDate(page);
  await addLine(page, { machine: 'Fly', kg: '20', reps: '10' });
  expect(await lastDay(page)).toEqual(['Fly']);
  await expect(page.locator('#timerBtn')).toBeVisible();
  await openSettings(page);
  await page.getByRole('radio', { name: 'Large' }).click();
  await expect(page.getByRole('radio', { name: 'Large' })).toHaveAttribute('aria-checked', 'true');
  await openTab(page, 'notebook');
  expect(await lastDay(page)).toEqual(['Fly']);
}

test('storage blocked (cookies off): the app opens and works, it only keeps nothing', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('Access is denied for this document.', 'SecurityError'); } });
  });
  await openApp(page);
  await useTheApp(page);
});

test('storage full: the app keeps working, and what was saved before is still there', async ({ page }) => {
  await openApp(page);
  await startDate(page);
  await addLine(page, { text: 'before it was full' });
  const before = await saved(page);
  await page.evaluate(() => {
    Storage.prototype.setItem = () => { throw new DOMException('The quota has been exceeded.', 'QuotaExceededError'); };
  });
  await useTheApp(page);
  expect(await saved(page)).toEqual(before);
});

for (const [what, value] of [
  ['text that is no JSON', '{"version":1,"machines":[{"id":'],
  ['nothing', ''],
  ['null', 'null'],
  ['a list', '[1, 2]'],
  ['an object without lines', '{"version":1,"machines":[]}'],
]) {
  test(`a saved notebook that is ${what}: the app opens on the example notebook`, RULES, async ({ page }) => {
    await page.addInitScript(([key, text]) => {
      if (!sessionStorage.getItem('done')) localStorage.setItem(key, text);
      sessionStorage.setItem('done', '1');
    }, [NOTEBOOK, value]);
    await openApp(page);
    await expect(page.locator('#lines .row--date')).toHaveCount(5);
  });
}

test('saved settings and a timer that make no sense: the usual settings, and no timer', RULES, async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('fitness-notebook.prefs.v1', '{"timerOn":"yes","restSeconds":7,"kgStep":"2.5","textSize":"huge"}');
    localStorage.setItem('fitness-notebook.timer.v1', '"soon"');
  });
  await openApp(page);
  await expect(page.locator('#timerBtn')).toBeHidden();
  await openSettings(page);
  await expect(page.getByRole('radio', { name: 'Normal' })).toHaveAttribute('aria-checked', 'true');
  await expect(page.getByRole('radio', { name: '2.5 kg' })).toHaveAttribute('aria-checked', 'true');
  await expect(page.getByRole('switch', { name: 'after each set' })).toHaveAttribute('aria-checked', 'true');
  await expect(page.locator('#restTimeValue')).toHaveText('1:30');
});

/* ---- Two tabs ---- */

test('two tabs: a panel that is open stays open, with what you picked, when the other tab saves', async ({ page, newTab }) => {
  await openApp(page);
  const other = await newTab();
  await other.goto('/index.html');
  await other.getByRole('button', { name: 'tap to add a line' }).click();
  await pick(other, 'Machine', 'Fly');
  await startDate(page); // saves in the first tab
  await expect(page.locator('#lines .row--date')).toHaveCount(6);
  await expect(other.getByRole('spinbutton', { name: 'Machine', exact: true })).toHaveAttribute('aria-valuetext', 'Fly');
  await expect(other.locator('#lines .row--date')).toHaveCount(5); // not drawn again under the panel
});

test('two tabs: the name you are typing stays when the other tab saves', RULES, async ({ page, newTab }) => {
  await openApp(page);
  await openMachines(page);
  await page.getByRole('button', { name: 'tap here to add a plan' }).click();
  await page.getByRole('textbox', { name: 'Name of the plan' }).fill('Push');
  await actionButton(page).click();
  await page.getByRole('button', { name: 'Push: tap to change the name' }).click();
  const field = page.locator('#planTitle').getByRole('textbox');
  await field.fill('Push da');
  const other = await newTab();
  await other.goto('/index.html');
  await startDate(other);
  await page.waitForTimeout(200); // time enough to hear of it
  await expect(field).toHaveValue('Push da');
});

test('two tabs: another text size shows in both', RULES, async ({ page, newTab }) => {
  await openApp(page);
  const other = await newTab();
  await other.goto('/index.html');
  await openSettings(page);
  await page.getByRole('radio', { name: 'Large' }).click();
  await expect.poll(() => other.evaluate(() => getComputedStyle(document.body).fontSize)).toBe('32px');
});

test('two tabs: a plan that goes in the other one leaves a page without a name here, on which nothing can be done', RULES, async ({ page, newTab }) => {
  await startWith(page, { machines: [{ id: 'a', name: 'Aap' }], plans: [{ id: 'p', name: 'Push', machineIds: ['a'] }], lines: [{ id: 'd', type: 'date', date: '2026-11-20' }] });
  await openApp(page);
  await openMachines(page);
  await page.locator('#planList .row').click();
  await expect(page.locator('#planTitle')).toHaveText('Push');
  const other = await newTab();
  await other.goto('/index.html');
  await openMachines(other);
  await other.locator('#planList .row').focus();
  await other.keyboard.press('Delete');
  await expect(page.locator('#planTitle')).toHaveText('Plan');
  await expect(page.locator('#planMachines .row')).toHaveCount(0);
  await page.getByRole('button', { name: 'tap here to add a machine' }).click();
  await page.getByRole('button', { name: 'Plan: tap to change the name' }).click();
  await expect(sheet(page)).not.toHaveClass(/is-open/);
  await expect(page.locator('#planTitle').getByRole('textbox')).toHaveCount(0);
  await page.getByRole('button', { name: 'Back to plans and machines' }).click();
  await expect(page.locator('#planList .row')).toHaveCount(0);
});

test('two tabs: another setting in the other one leaves the name you are typing here alone', RULES, async ({ page, newTab }) => {
  await startWith(page, { machines: [{ id: 'a', name: 'Aap' }], plans: [{ id: 'p', name: 'Push', machineIds: ['a'] }], lines: [{ id: 'd', type: 'date', date: '2026-11-20' }] });
  await openApp(page);
  await openMachines(page);
  await page.locator('#planList .row').click();
  await page.getByRole('button', { name: 'Push: tap to change the name' }).click();
  const field = page.locator('#planTitle').getByRole('textbox');
  await field.fill('Push da');
  const other = await newTab();
  await other.goto('/index.html');
  await openSettings(other);
  await other.getByRole('radio', { name: 'Large' }).click();
  await expect.poll(() => page.evaluate(() => getComputedStyle(document.body).fontSize)).toBe('32px'); // it did hear of it
  await expect(field).toHaveValue('Push da');
});

/** Another tab saves the notebook without something, right now: what is removed there, and how the browser says so here. */
const removeElsewhere = (page, what) => page.evaluate(([key, part]) => {
  const data = JSON.parse(localStorage.getItem(key));
  if (part === 'a line') data.lines = data.lines.filter((line) => line.type !== 'text');
  else if (part === 'a plan') data.plans = [];
  else if (part === 'a machine of your own') data.machines = data.machines.filter((machine) => machine.name !== 'Aap');
  else data.plans[0].machineIds = [];
  localStorage.setItem(key, JSON.stringify(data));
  window.dispatchEvent(new StorageEvent('storage', { key }));
}, [NOTEBOOK, what]);

for (const [what, list, open] of /** @type {[string, string, (page: any) => Promise<void>][]} */ ([
  ['a line', '#lines .row--text', async () => {}],
  ['a plan', '#planList .row', openMachines],
  ['a machine of your own', '#ownList .row', openMachines],
  ['a machine in a plan', '#planMachines .row', async (page) => { await openMachines(page); await page.locator('#planList .row').click(); }],
])) {
  test(`two tabs: ${what} removed in both at the same time is gone once, without a message for nothing`, RULES, async ({ page }) => {
    await startWith(page, {
      machines: [{ id: 'a', name: 'Aap' }],
      plans: [{ id: 'p', name: 'Push', machineIds: ['a'] }],
      lines: [{ id: 'd', type: 'date', date: '2026-11-20' }, { id: 't', type: 'text', text: 'Bike' }],
    });
    await openApp(page);
    await open(page);
    await page.clock.pauseAt(new Date('2026-11-23T10:05:00'));
    await page.locator(list).focus();
    await page.keyboard.press('Delete'); // here it only starts to slide away…
    await expect(page.locator(list)).toHaveClass(/is-removing/);
    await removeElsewhere(page, what); // …when the other tab has done it already
    await expect(page.locator(list)).toHaveCount(0);
    await page.clock.runFor(1000);
    await expect(page.locator('#toast')).not.toHaveClass(/is-visible/);
    await expect(page.locator(list)).toHaveCount(0);
  });
}
