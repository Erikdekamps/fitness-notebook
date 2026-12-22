/**
 * How every main screen looks, on an iPhone in Safari: one screenshot each, compared with main.
 * The test's name is the screenshot's name. See playwright.config.js here, and run.js for how to run it.
 *
 * Add a screen here when the app gets a new one: it then shows up in the pull request comment.
 */
import { mkdirSync } from 'node:fs';
import { test, expect, TODAY } from '../e2e/fixtures.js';
import { actionButton, bringBack, expectWheel, openApp, openMachines, openSettings, openTab, sheet, startDate, stillness } from '../e2e/app.js';
import { SCREENS_DIR } from './playwright.config.js';

const SIDE = process.env.SCREENS_SIDE || 'head';
const TIMER_KEY = 'fitness-notebook.timer.v1';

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
