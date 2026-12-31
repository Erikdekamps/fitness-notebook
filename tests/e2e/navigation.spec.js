/** Going from screen to screen: back always goes where you came from, and the notebook is where you left it. */
import { test, expect, RULES } from './fixtures.js';
import { actionButton, addLine, openApp, openMachines, openTab, row, sheet, startDate, startWith, tab } from './app.js';

const SCREENS = ['notebook', 'settings', 'plan', 'machines', 'group', 'stats', 'machineStats'];
/** The screens that show: always exactly one. */
const showing = (page) => page.evaluate((all) => all.filter((id) => !(/** @type {HTMLElement} */ (document.getElementById(id))).hidden), SCREENS);
const scrollY = (page) => page.evaluate(() => Math.round(window.scrollY));

const LONG_NOTEBOOK = {
  machines: [{ id: 'm', name: 'Leg press' }],
  plans: [{ id: 'p', name: 'Leg day', machineIds: ['m'] }],
  lines: [{ id: 'd', type: 'date', date: '2026-11-20' }, ...Array.from({ length: 60 }, (_, i) => ({ id: `t${i}`, type: 'text', text: `line ${i}` }))],
};

test('one screen at a time, and back through all of them in turn', async ({ page }) => {
  await startWith(page, LONG_NOTEBOOK);
  await openApp(page);
  expect(await showing(page)).toEqual(['notebook']);
  const steps = /** @type {[string, () => Promise<void>][]} */ ([
    ['machines', () => openMachines(page)],
    ['plan', () => page.locator('#planList .row').click()],
    ['machineStats', () => page.locator('#planMachines .row').click()],
    ['group', () => page.locator('#machineStatsBody [data-group="quads"]').click()],
    ['machineStats', () => page.locator('#groupBody [data-machine]').first().click()],
  ]);
  for (const [screen, step] of steps) {
    await step();
    await expect(page.locator(`#${screen}`)).toBeVisible();
    expect(await showing(page)).toEqual([screen]);
  }
  for (const [screen] of steps.slice(0, -1).reverse()) {
    await page.locator('section:not([hidden]) .back-btn').click();
    await expect(page.locator(`#${screen}`)).toBeVisible();
    expect(await showing(page)).toEqual([screen]);
  }
  await page.goBack();
  await expect(page.locator('#notebook')).toBeVisible();
  await page.goForward();
  await expect(page.locator('#machines')).toBeVisible();
});

test('the notebook is where you left it; every other screen starts at its top', async ({ page }) => {
  await startWith(page, LONG_NOTEBOOK);
  await openApp(page);
  await page.evaluate(() => window.scrollTo(0, 700));
  await expect.poll(() => scrollY(page)).toBe(700);
  await openMachines(page);
  expect(await scrollY(page)).toBe(0);
  await page.evaluate(() => window.scrollTo(0, 300));
  await openTab(page, 'stats');
  expect(await scrollY(page)).toBe(0);
  await openTab(page, 'notebook');
  expect(await scrollY(page)).toBe(700);
});

test('after a line at the bottom the notebook is at the bottom, whatever you were reading', async ({ page }) => {
  await startWith(page, LONG_NOTEBOOK);
  await openApp(page);
  await startDate(page);
  await expect(page.getByRole('button', { name: 'tap to add a line' })).toBeInViewport();
  await addLine(page, { text: 'Bike' });
  await expect(page.getByRole('button', { name: 'tap to add a line' })).toBeInViewport();
  // A line changed further up stays under your eyes.
  await page.evaluate(() => window.scrollTo(0, 0));
  await row(page, 'line 2').first().click();
  await page.getByRole('textbox', { name: 'Write your own line' }).fill('changed');
  await actionButton(page).click();
  await expect(sheet(page)).not.toHaveClass(/is-open/);
  await page.waitForTimeout(400); // a scroll would have started by now
  await expect(row(page, 'changed')).toBeInViewport();
});

test('the arrow back to today is there only when today is out of sight, and never over a panel', async ({ page }) => {
  await startWith(page, LONG_NOTEBOOK);
  await openApp(page);
  const arrow = page.getByRole('button', { name: 'Back to today' });
  await page.evaluate(() => window.scrollTo(0, 0));
  await expect(arrow).toBeVisible();
  await openTab(page, 'settings');
  await expect(arrow).toBeHidden();
  await openTab(page, 'notebook');
  await expect(arrow).toBeVisible();
});

test('a panel that is gone from the notebook: tap a tab twice, and nothing is stacked up', RULES, async ({ page }) => {
  await openApp(page);
  await tab(page, 'stats').click();
  await expect(page.locator('#stats')).toBeVisible();
  await tab(page, 'notebook').click();
  await expect(page.locator('#notebook')).toBeVisible();
  await page.goBack();
  await expect(page.locator('#stats')).toBeVisible();
  await page.goBack();
  await expect(page.locator('#notebook')).toBeVisible();
});

test('where a browser gives a page no history, the arrows and tabs still work', async ({ page }) => {
  await page.addInitScript(() => {
    const no = () => { throw new DOMException('The operation is insecure.', 'SecurityError'); };
    history.pushState = no;
    history.replaceState = no;
  });
  await startWith(page, LONG_NOTEBOOK);
  await openApp(page);
  await openMachines(page);
  await page.locator('#planList .row').click();
  await expect(page.locator('#plan')).toBeVisible();
  await page.locator('#plan .back-btn').click();
  await expect(page.locator('#machines')).toBeVisible();
  await page.locator('#groupList [data-group="quads"]').click();
  await page.locator('#groupBody [data-machine]').first().click();
  await page.locator('#machineStats .back-btn').click();
  await expect(page.locator('#stats')).toBeVisible(); // where that arrow points when nothing is remembered
  await openTab(page, 'notebook');
  await expect(page.locator('#notebook')).toBeVisible();
});

test('a plan that was removed: going back to it shows plans and machines', RULES, async ({ page }) => {
  await startWith(page, LONG_NOTEBOOK);
  await openApp(page);
  await openMachines(page);
  await page.locator('#planList .row').click();
  await expect(page.locator('#plan')).toBeVisible();
  await page.locator('#plan .back-btn').click();
  await expect(page.locator('#machines')).toBeVisible();
  await page.locator('#planList .row').focus();
  await page.keyboard.press('Delete');
  await expect(page.locator('#planList .row')).toHaveCount(0);
  await page.goForward(); // to the page of the plan that is gone
  await expect(page.locator('#machines')).toBeVisible();
  expect(await showing(page)).toEqual(['machines']);
});
