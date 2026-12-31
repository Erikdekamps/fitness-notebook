/**
 * How every main screen looks, on an iPhone in Safari: one screenshot each, compared with main.
 * The test's name is the screenshot's name. See playwright.config.js here, and run.js for how to run it.
 *
 * Add a screen here when the app gets a new one: it then shows up in the pull request comment.
 */
import { mkdirSync } from 'node:fs';
import { test, expect, TODAY } from '../e2e/fixtures.js';
import { actionButton, bringBack, expectWheel, finger, HOLD_MS, lastDay, openApp, openMachineById, openMachines, openSettings, openTab, otherButton, pick, row, sheet, startDate, startWith, stillness, swipe } from '../e2e/app.js';
import { SCREENS_DIR } from './playwright.config.js';

const SIDE = process.env.SCREENS_SIDE || 'head';
const TIMER_KEY = 'fitness-notebook.timer.v1';
const PREFS_KEY = 'fitness-notebook.prefs.v1';

/** Takes the screenshot: kept for the comment (head), then compared with main's (base). */
async function looks(page, name) {
  await stillness(page);
  if (SIDE === 'head') {
    mkdirSync(`${SCREENS_DIR}head`, { recursive: true });
    await page.screenshot({ path: `${SCREENS_DIR}head/${name}.png`, animations: 'disabled', caret: 'hide' });
  }
  await expect(page).toHaveScreenshot(`${name}.png`);
}

/** Acts as if an on-screen keyboard is up and leaves `height` px: the app moves its panel above it. Grey is the keyboard. */
async function showKeyboard(page, height) {
  await page.evaluate((h) => {
    const viewport = /** @type {VisualViewport} */ (window.visualViewport);
    Object.defineProperty(viewport, 'height', { configurable: true, get: () => h });
    Object.defineProperty(viewport, 'offsetTop', { configurable: true, get: () => 0 });
    viewport.dispatchEvent(new Event('resize'));
    const keyboard = document.createElement('div');
    keyboard.textContent = 'keyboard (simulated)';
    keyboard.style.cssText = `position:fixed;inset:${h}px 0 0 0;z-index:99;display:grid;place-items:center;background:#d1d3d9;color:#555;font:600 18px sans-serif`;
    document.body.append(keyboard);
  }, height);
}

test('notebook', async ({ page }) => {
  await openApp(page);
  await looks(page, 'notebook');
});

test('add-a-line', async ({ page }) => {
  await openApp(page);
  await page.getByRole('button', { name: 'tap to add a line' }).click();
  await expect(sheet(page)).toHaveClass(/is-open/);
  await looks(page, 'add-a-line');
});

test('add-cardio', async ({ page }) => {
  await openApp(page);
  await startDate(page);
  await page.getByRole('button', { name: 'tap to add a line' }).click();
  await expectWheel(page, 'Class number', '16');
  await looks(page, 'add-cardio');
});

test('start-a-new-date', async ({ page }) => {
  await openApp(page);
  await page.getByRole('button', { name: 'Start a new date' }).click();
  await expect(sheet(page)).toHaveClass(/is-open/);
  await looks(page, 'start-a-new-date');
});

test('rest-timer', async ({ page }) => {
  // The timer shows 1:17 once the clock stands still a minute after "today".
  const now = TODAY.getTime() + 60_000;
  await page.addInitScript(({ key, endsAt }) => localStorage.setItem(key, JSON.stringify(endsAt)), { key: TIMER_KEY, endsAt: now + 77_000 });
  await openApp(page);
  // The app hides this button a frame after it scrolls down. A clock that stands still before that leaves it there.
  await expect(page.locator('#todayBtn')).not.toHaveClass(/is-visible/);
  await page.clock.pauseAt(now);
  await expect(page.locator('#timerTime')).toHaveText('1:17');
  await looks(page, 'rest-timer');
});

test('plans-and-machines', async ({ page }) => {
  await openApp(page);
  await openMachines(page);
  await looks(page, 'plans-and-machines');
});

test('own-machines', async ({ page }) => {
  await openApp(page);
  await openMachines(page);
  await page.getByRole('button', { name: 'tap here to add a machine' }).click();
  await page.getByRole('textbox', { name: 'Name of the machine' }).fill('Horizontal leg press');
  await actionButton(page).click();
  await expect(page.locator('#ownList .row')).toHaveCount(2);
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await looks(page, 'own-machines');
});

test('muscle-group', async ({ page }) => {
  await openApp(page);
  await openMachines(page);
  await page.locator('#groupList [data-group="biceps"]').click();
  await looks(page, 'muscle-group');
});

test('statistics', async ({ page }) => {
  await openApp(page);
  await openTab(page, 'stats');
  await looks(page, 'statistics');
});

test('machine-statistics', async ({ page }) => {
  await openApp(page);
  await openTab(page, 'stats');
  await page.locator('#statsBody [data-machine]').filter({ hasText: 'Leg press' }).click();
  await expect(page.locator('#machineStatsTitle')).toHaveText('Leg press');
  await looks(page, 'machine-statistics');
});

test('settings', async ({ page }) => {
  await openApp(page);
  await openSettings(page);
  await looks(page, 'settings');
});

test('paste-a-backup-with-keyboard', async ({ page }) => {
  await openApp(page);
  await bringBack(page, 'text');
  await page.getByRole('textbox', { name: 'Text of a backup' }).focus();
  await showKeyboard(page, 330); // a small phone with the keyboard up
  await looks(page, 'paste-a-backup-with-keyboard');
});

/* ---- What a tap or a finger does to a screen ---- */

/** Starts the app with these settings. Call it before openApp. */
const withSettings = (page, prefs) => page.addInitScript(({ key, value }) => localStorage.setItem(key, value), { key: PREFS_KEY, value: JSON.stringify(prefs) });

const LEG_PRESS = { id: 'm-leg-press', name: 'Leg press' };
const LEG_CURL = { id: 'm-leg-curl', name: 'Leg curl' };

/** Two plans, and a day from one of them that is half done. */
const PLANS = {
  machines: [LEG_PRESS, LEG_CURL, { id: 'm-hip-thrust', name: 'Hip thrust' }],
  plans: [{ id: 'p', name: 'Leg day', machineIds: ['m-leg-press', 'm-leg-curl', 'm-hip-thrust'] }, { id: 'q', name: 'Arms', machineIds: [] }],
  lines: [
    { id: 'd1', type: 'date', date: '2026-11-20' },
    { id: 'a', type: 'text', text: 'Bike 15 min' },
    { id: 'b', type: 'machine', machineId: 'm-leg-press', name: 'Leg press', weight: 80, sets: 3, reps: 12 },
    { id: 'd2', type: 'date', date: '2026-11-23', plan: 'Leg day' },
    { id: 'c', type: 'machine', machineId: 'm-leg-press', name: 'Leg press', weight: 82.5, sets: 3, reps: 12 },
    { id: 'e', type: 'plan', machineId: 'm-leg-curl', name: 'Leg curl' },
    { id: 'f', type: 'plan', machineId: 'm-hip-thrust', name: 'Hip thrust' },
  ],
};

/** A set of leg press every week for a year, a little heavier every month. */
const YEAR = {
  machines: [LEG_PRESS],
  lines: Array.from({ length: 52 }, (_, week) => [
    { id: `d${week}`, type: 'date', date: new Date(Date.UTC(2025, 10, 24 + week * 7)).toISOString().slice(0, 10) },
    { id: `l${week}`, type: 'machine', machineId: 'm-leg-press', name: 'Leg press', weight: 50 + Math.floor(week / 4) * 2.5, sets: 3, reps: 12 },
  ]).flat(),
};

test('older-days', async ({ page }) => {
  await openApp(page);
  await page.evaluate(() => window.scrollTo(0, 300));
  await expect(page.locator('#todayBtn')).toHaveClass(/is-visible/);
  await looks(page, 'older-days');
});

test('empty-notebook', async ({ page }) => {
  await startWith(page, { machines: [LEG_PRESS] });
  await page.goto('/index.html');
  await expect(page.getByRole('button', { name: 'Start a new date' })).toHaveText('tap to start with a date');
  await looks(page, 'empty-notebook');
});

test('change-a-line', async ({ page }) => {
  await openApp(page);
  await row(page, 'Seated row').click();
  await pick(page, 'Reps', '10');
  await expect(actionButton(page)).toHaveText('Save');
  await looks(page, 'change-a-line');
});

test('write-your-own-line', async ({ page }) => {
  await openApp(page);
  await page.getByRole('button', { name: 'tap to add a line' }).click();
  await page.getByRole('textbox', { name: 'Write your own line' }).fill('Bike 15 min, then a walk home');
  await looks(page, 'write-your-own-line');
});

test('delete-a-line', async ({ page }) => {
  await openApp(page);
  await swipe(page, row(page, 'Leg press'), -110, { touch: true });
  await expect.poll(() => row(page, 'Leg press').locator('.row-delete').evaluate((el) => el.getBoundingClientRect().width)).toBe(96);
  await looks(page, 'delete-a-line');
});

test('delete-a-line-far', async ({ page }) => {
  await openApp(page);
  const { x, y, width, height } = await row(page, 'Leg press').boundingBox();
  const f = await finger(page);
  await f.down(x + width - 10, y + height / 2);
  await f.move(x + width - 40, y + height / 2);
  await f.move(x + 60, y + height / 2); // so far that it goes when you let go
  await expect(row(page, 'Leg press')).toHaveClass(/is-armed/);
  await looks(page, 'delete-a-line-far');
});

test('move-a-line', async ({ page }) => {
  await openApp(page);
  const { x, y, width, height } = await row(page, 'Seated row').boundingBox();
  const f = await finger(page);
  await f.down(x + width / 2, y + height / 2);
  await page.waitForTimeout(HOLD_MS);
  await f.move(x + width / 2, y - 10);
  await f.move(x + width / 2, y - height); // one line up, and a bit: the others step aside
  await expect(row(page, 'Seated row')).toHaveClass(/is-moving/);
  await looks(page, 'move-a-line');
});

test('message-with-undo', async ({ page }) => {
  await openApp(page);
  await row(page, 'Leg press').focus();
  await page.keyboard.press('Delete');
  await expect.poll(() => lastDay(page)).not.toContain('Leg press');
  await looks(page, 'message-with-undo');
});

test('start-a-date-from-a-plan', async ({ page }) => {
  await startWith(page, PLANS);
  await openApp(page);
  await page.getByRole('button', { name: 'Start a new date' }).click();
  await pick(page, 'Plan', 'Leg day');
  await expect(actionButton(page)).toHaveText('Start Leg day');
  await looks(page, 'start-a-date-from-a-plan');
});

test('a-day-from-a-plan', async ({ page }) => {
  await withSettings(page, { timerOn: false });
  await startWith(page, PLANS);
  await openApp(page);
  await row(page, 'Leg curl').click();
  await actionButton(page).click();
  await expect(otherButton(page)).toHaveText('Next: Hip thrust');
  await pick(page, 'Reps', '10'); // other reps: a line of its own, in pencil under it
  await looks(page, 'a-day-from-a-plan');
});

test('plans', async ({ page }) => {
  await startWith(page, PLANS);
  await openApp(page);
  await openMachines(page);
  await looks(page, 'plans');
});

test('a-plan', async ({ page }) => {
  await startWith(page, PLANS);
  await openApp(page);
  await openMachines(page);
  await page.locator('#planList .row').first().click();
  await expect(page.locator('#planTitle')).toHaveText('Leg day');
  await looks(page, 'a-plan');
});

test('rename-a-plan', async ({ page }) => {
  await startWith(page, PLANS);
  await openApp(page);
  await openMachines(page);
  await page.locator('#planList .row').first().click();
  await page.locator('#planTitle').getByRole('button').click();
  await expect(page.getByRole('textbox', { name: 'Name of the plan' })).toBeFocused();
  await looks(page, 'rename-a-plan');
});

test('new-plan', async ({ page }) => {
  await openApp(page);
  await openMachines(page);
  await page.getByRole('button', { name: 'tap here to add a plan' }).click();
  await page.getByRole('textbox', { name: 'Name of the plan' }).fill('Leg day');
  await looks(page, 'new-plan');
});

test('muscle-group-second', async ({ page }) => {
  await openApp(page);
  await openMachines(page);
  await page.locator('#groupList [data-group="chest"]').click();
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await looks(page, 'muscle-group-second');
});

test('statistics-bottom', async ({ page }) => {
  await openApp(page);
  await openTab(page, 'stats');
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await looks(page, 'statistics-bottom');
});

test('statistics-older-month', async ({ page }) => {
  await startWith(page, YEAR);
  await openApp(page);
  await openTab(page, 'stats');
  await page.getByRole('button', { name: 'Month before' }).click();
  await expect(page.locator('.month-name')).toHaveText('oktober');
  await looks(page, 'statistics-older-month');
});

test('machine-statistics-year', async ({ page }) => {
  await startWith(page, YEAR);
  await openApp(page);
  await openMachineById(page, LEG_PRESS.id);
  await page.evaluate(() => window.scrollTo(0, 400));
  await looks(page, 'machine-statistics-year');
});

test('settings-timer-off', async ({ page }) => {
  await withSettings(page, { timerOn: false, kgStep: 0.5, textSize: 'small' });
  await openApp(page);
  await openSettings(page);
  await looks(page, 'settings-timer-off');
});

test('settings-bottom', async ({ page }) => {
  await withSettings(page, { restSeconds: 15 }); // the shortest: the button for less is off
  await openApp(page);
  await openSettings(page);
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await looks(page, 'settings-bottom');
});

test('bring-a-copy-back', async ({ page }) => {
  await openApp(page);
  await openSettings(page);
  await page.getByRole('button', { name: 'bring a copy back' }).click();
  await looks(page, 'bring-a-copy-back');
});

test('paste-a-backup-that-is-none', async ({ page }) => {
  await openApp(page);
  await bringBack(page, 'text');
  await page.getByRole('textbox', { name: 'Text of a backup' }).fill('my shopping list');
  await actionButton(page).click();
  await expect(page.locator('#sheetError')).toBeVisible();
  await looks(page, 'paste-a-backup-that-is-none');
});

test('replace-the-notebook', async ({ page }) => {
  await openApp(page);
  await bringBack(page, 'text');
  await page.getByRole('textbox', { name: 'Text of a backup' }).fill(JSON.stringify({ app: 'fitness-notebook', version: 1, ...PLANS }));
  await actionButton(page).click();
  await expect(actionButton(page)).toHaveText('Replace my notebook');
  await looks(page, 'replace-the-notebook');
});

/* ---- Other text sizes, and other screens than the iPhone's ---- */

for (const textSize of ['small', 'large']) {
  test(`notebook-text-${textSize}`, async ({ page }) => {
    await withSettings(page, { textSize });
    await startWith(page, PLANS);
    await openApp(page);
    await looks(page, `notebook-text-${textSize}`);
  });

  test(`statistics-text-${textSize}`, async ({ page }) => {
    await withSettings(page, { textSize });
    await openApp(page);
    await openTab(page, 'stats');
    await looks(page, `statistics-text-${textSize}`);
  });
}

for (const [name, size] of Object.entries({ 'small-phone': { width: 320, height: 568 }, sideways: { width: 844, height: 390 }, desktop: { width: 1280, height: 800 } })) {
  test(`${name}-notebook`, async ({ page }) => {
    await page.setViewportSize(size);
    await openApp(page);
    await looks(page, `${name}-notebook`);
  });

  test(`${name}-panel`, async ({ page }) => {
    await page.setViewportSize(size);
    await openApp(page);
    await page.getByRole('button', { name: 'tap to add a line' }).click();
    await expect(sheet(page)).toHaveClass(/is-open/);
    await looks(page, `${name}-panel`);
  });
}

test('desktop-line-with-the-keyboard', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await openApp(page);
  await row(page, 'Leg press').focus();
  expect(await row(page, 'Leg press').evaluate((el) => el.matches(':focus-visible'))).toBe(true);
  await looks(page, 'desktop-line-with-the-keyboard');
});
