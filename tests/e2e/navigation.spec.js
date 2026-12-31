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

test('a tap on the tab of the notebook, when you are on it, leaves it where it is', async ({ page }) => {
  await startWith(page, LONG_NOTEBOOK);
  await openApp(page);
  const bottom = await scrollY(page);
  expect(bottom).toBeGreaterThan(700);
  await openTab(page, 'notebook');
  await page.waitForTimeout(200);
  expect(await scrollY(page)).toBe(bottom); // it does not jump to your first day
  await page.evaluate(() => window.scrollTo(0, 300));
  await openTab(page, 'notebook');
  await page.waitForTimeout(200);
  expect(await scrollY(page)).toBe(300);
});

test('after a line at the bottom the notebook is at the bottom, whatever you were reading', async ({ page }) => {
  await startWith(page, LONG_NOTEBOOK);
  await openApp(page);
  await startDate(page);
  await expect(page.getByRole('button', { name: 'tap to add a line' })).toBeInViewport();
  await addLine(page, { text: 'Bike' });
  await expect(page.getByRole('button', { name: 'tap to add a line' })).toBeInViewport();
  const toBottom = () => page.evaluate(() => Math.round(document.documentElement.scrollHeight - window.innerHeight - window.scrollY));
  await expect.poll(toBottom).toBe(0);
  await addLine(page, { machine: 'Leg press', kg: '80' });
  await expect.poll(toBottom).toBe(0); // the very bottom
  // Also when the page moved while the panel was open. A phone does that to make room for its keyboard.
  for (const text of ['Tired', '']) {
    await page.getByRole('button', { name: 'tap to add a line' }).click();
    await expect(sheet(page)).toHaveClass(/is-open/);
    if (text) await page.getByRole('textbox', { name: 'Write your own line' }).fill(text);
    await page.evaluate(() => window.scrollBy(0, -200));
    await actionButton(page).click();
    await expect(sheet(page)).not.toHaveClass(/is-open/);
    await expect.poll(toBottom).toBe(0);
  }
  // A line changed further up stays under your eyes.
  await page.evaluate(() => window.scrollTo(0, 0));
  await row(page, 'line 2').first().click();
  await page.getByRole('textbox', { name: 'Write your own line' }).fill('changed');
  await actionButton(page).click();
  await expect(sheet(page)).not.toHaveClass(/is-open/);
  await page.waitForTimeout(400); // a scroll would have started by now
  await expect(row(page, 'changed')).toBeInViewport();
});

test('one more set on a line far up stays under your eyes', RULES, async ({ page }) => {
  const set = { id: 'a', type: 'machine', machineId: 'm', name: 'Leg press', weight: 80, sets: 3, reps: 12 };
  await startWith(page, { ...LONG_NOTEBOOK, lines: [LONG_NOTEBOOK.lines[0], set, ...LONG_NOTEBOOK.lines.slice(1)] });
  await openApp(page);
  await page.evaluate(() => window.scrollTo(0, 0));
  await row(page, 'Leg press').click();
  await expect(actionButton(page)).toHaveText('Log set 4');
  await actionButton(page).click();
  await expect(sheet(page)).not.toHaveClass(/is-open/);
  await page.waitForTimeout(400);
  expect(await scrollY(page)).toBe(0);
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
  await row(page, 'line 0').first().click();
  await expect(sheet(page)).toHaveClass(/is-open/);
  await page.evaluate(() => window.scrollBy(0, 30));
  await expect(arrow).toBeHidden();
  await page.keyboard.press('Escape');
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

test('after a reload it opens on the notebook, and back works as before', async ({ page }) => {
  await startWith(page, LONG_NOTEBOOK);
  await openApp(page);
  await openMachines(page);
  await page.reload();
  await expect(page.locator('#notebook')).toBeVisible();
  await openTab(page, 'stats');
  await page.goBack();
  await expect(page.locator('#notebook')).toBeVisible();
  expect(await showing(page)).toEqual(['notebook']);
  expect(await page.evaluate(() => history.scrollRestoration)).toBe('manual'); // the app decides where a screen is, not the browser
});

test('the notebook opens at the bottom at once; the arrow back to today glides there', async ({ page }) => {
  await page.addInitScript(() => {
    const places = /** @type {any} */ (window).places = new Set();
    window.addEventListener('scroll', () => places.add(Math.round(window.scrollY)));
  });
  const places = () => page.evaluate(() => /** @type {any} */ (window).places.size);
  await startWith(page, LONG_NOTEBOOK);
  await openApp(page);
  await page.waitForTimeout(500);
  expect(await places()).toBeLessThanOrEqual(2); // the bottom, and once more when the handwriting is there
  await page.evaluate(() => window.scrollTo(0, 0));
  const arrow = page.getByRole('button', { name: 'Back to today' });
  await expect(arrow).toBeVisible();
  const before = await places();
  await arrow.click();
  await expect(arrow).toBeHidden();
  expect(await places()).toBeGreaterThan(before + 2);
});

test('press one thing and let go on the next: neither opens', RULES, async ({ page }) => {
  await startWith(page, { ...LONG_NOTEBOOK, lines: [...LONG_NOTEBOOK.lines, { id: 'a', type: 'machine', machineId: 'm', name: 'Leg press', weight: 80, sets: 3, reps: 12 }, { id: 'b', type: 'machine', machineId: 'x', name: 'Own', weight: 80, sets: 3, reps: 12 }], machines: [...LONG_NOTEBOOK.machines, { id: 'x', name: 'Own' }] });
  await openApp(page);
  const middle = async (what) => { const { x, y, width, height } = await page.locator(what).first().boundingBox(); return /** @type {[number, number]} */ ([x + width / 2, y + height / 2]); };
  const pressThenLetGoOn = async (from, to) => {
    const before = await showing(page);
    await page.mouse.move(...(await middle(from)));
    await page.mouse.down();
    await page.mouse.move(...(await middle(to)));
    await page.mouse.up();
    expect(await showing(page)).toEqual(before);
    await expect(sheet(page)).not.toHaveClass(/is-open/);
  };
  await pressThenLetGoOn('#rowNext button', '#rowDate button');
  await pressThenLetGoOn('[data-tab="machines"]', '[data-tab="stats"]');
  await openTab(page, 'stats');
  await pressThenLetGoOn('#statsBody [data-machine="m"]', '#statsBody [data-machine="x"]');
  await openTab(page, 'settings');
  await pressThenLetGoOn('[data-text-size="small"]', '[data-text-size="large"]');
  await expect(page.locator('[data-text-size="normal"]')).toHaveAttribute('aria-checked', 'true');
  await openMachines(page);
  await pressThenLetGoOn('[data-group="chest"]', '[data-group="back"]');
  await page.locator('#groupList [data-group="quads"]').click();
  await pressThenLetGoOn('#groupBody [data-machine] >> nth=0', '#groupBody [data-machine] >> nth=1');
  await page.locator('#groupBody [data-machine="m"]').click();
  await pressThenLetGoOn('#machineStatsBody [data-group="quads"]', '#machineStatsBody [data-group="glutes"]');
});

test('turn the phone: the arrow back to today comes when today is out of sight now, though nothing scrolled', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 900 });
  await startWith(page, LONG_NOTEBOOK);
  await openApp(page);
  const arrow = page.getByRole('button', { name: 'Back to today' });
  await page.locator('#addArea').evaluate((el) => window.scrollBy(0, el.getBoundingClientRect().top - 800)); // today stands near the end of the screen
  await expect.poll(() => page.locator('#addArea').evaluate((el) => Math.round(el.getBoundingClientRect().top))).toBe(800);
  await expect(arrow).toBeHidden();
  const before = await scrollY(page);
  await page.setViewportSize({ width: 390, height: 600 });
  await expect(arrow).toBeVisible();
  expect(await scrollY(page)).toBe(before);
  await page.setViewportSize({ width: 390, height: 900 });
  await expect(arrow).toBeHidden();
});

test('turn the phone while you type a name: the field and what you typed stay', RULES, async ({ page }) => {
  await startWith(page, LONG_NOTEBOOK);
  await openApp(page);
  await openMachines(page);
  await page.locator('#planList .row').click();
  await page.getByRole('button', { name: 'Leg day: tap to change the name' }).click();
  const field = page.locator('#planTitle').getByRole('textbox');
  await field.fill('Leg day and');
  await page.setViewportSize({ width: 800, height: 390 });
  await page.waitForTimeout(200);
  await expect(field).toHaveValue('Leg day and');
  await expect(field).toBeFocused();
});

test('a tap on a heading, or beside a button, does nothing', RULES, async ({ page }) => {
  await startWith(page, LONG_NOTEBOOK);
  await openApp(page);
  /** Taps the right end of an element, where there is nothing. */
  const tapBeside = async (selector) => {
    await page.locator(selector).scrollIntoViewIfNeeded();
    const { x, y, width, height } = await page.locator(selector).boundingBox();
    await page.mouse.click(x + width - 30, y + height / 2);
    await expect(sheet(page)).not.toHaveClass(/is-open/);
  };
  await openMachines(page);
  await tapBeside('#addPlanRow');
  await tapBeside('#addMachineRow');
  await page.locator('#planList .row').click();
  await tapBeside('#planAddRow');
  await page.getByRole('heading', { name: 'machines, in order' }).click();
  expect(await showing(page)).toEqual(['plan']);
  await page.locator('#planMachines .row').click();
  await page.getByRole('heading', { name: 'your weights' }).click();
  expect(await showing(page)).toEqual(['machineStats']);
  await page.locator('#machineStatsBody [data-group="quads"]').click();
  await page.locator('#groupBody h2').first().click();
  expect(await showing(page)).toEqual(['group']);
  for (let i = 0; i < 3; i++) await page.goBack();
  await openTab(page, 'stats');
  await page.locator('.month-name').click();
  expect(await showing(page)).toEqual(['stats']);
});

test.describe('the handwriting comes in late, as it does on a slow phone', () => {
  /**
   * Holds the font back until the test lets it go. Its letters are 2.5 times as wide here: with it every line needs two
   * ruled lines, so the page gets twice as high the moment it is there.
   */
  async function holdFont(page) {
    let letGo;
    const wait = new Promise((resolve) => { letGo = resolve; });
    await page.route('**/*.woff2*', async (route) => { await wait; await route.continue(); });
    await page.route('**/index.html', async (route) => {
      const response = await route.fetch();
      await route.fulfill({ response, body: (await response.text()).replace('format("woff2");', 'format("woff2"); size-adjust: 250%;') });
    });
    return letGo;
  }
  const SHORT = { lines: [{ id: 'd', type: 'date', date: '2026-11-20' }, ...Array.from({ length: 60 }, (_, i) => ({ id: `t${i}`, type: 'text', text: `line ${i} is short` }))] };
  const height = (page) => page.evaluate(() => document.documentElement.scrollHeight);
  const atBottom = (page) => page.evaluate(() => Math.abs(document.documentElement.scrollHeight - window.innerHeight - window.scrollY) <= 1);
  test.beforeEach(({ page }) => page.setViewportSize({ width: 390, height: 664 }));

  test('the notebook is at the bottom at once, and again when it is there', async ({ page }) => {
    await page.addInitScript(() => {
      const places = /** @type {any} */ (window).places = new Set();
      window.addEventListener('scroll', () => places.add(Math.round(window.scrollY)));
    });
    const letGo = await holdFont(page);
    await startWith(page, SHORT);
    await page.goto('/index.html', { waitUntil: 'domcontentloaded' });
    await expect.poll(() => atBottom(page)).toBe(true);
    await page.waitForTimeout(200);
    expect(await page.evaluate(() => /** @type {any} */ (window).places.size)).toBe(1); // it jumped there, it did not roll
    const before = await height(page);
    letGo();
    await expect.poll(() => height(page)).toBeGreaterThan(before * 1.5);
    await expect.poll(() => atBottom(page)).toBe(true);
  });

  test('when you are on another screen by then, that one stays at its top', RULES, async ({ page }) => {
    const letGo = await holdFont(page);
    await startWith(page, { lines: [{ id: 'd', type: 'date', date: '2026-11-20' }] }); // it fits the screen: both screens start at 0
    await page.goto('/index.html', { waitUntil: 'domcontentloaded' });
    await openMachines(page);
    letGo();
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(300);
    expect(await scrollY(page)).toBe(0);
  });

  test('when you are reading something else by then, the page does not jump', async ({ page }) => {
    const letGo = await holdFont(page);
    await startWith(page, SHORT);
    await page.goto('/index.html', { waitUntil: 'domcontentloaded' });
    await expect.poll(() => atBottom(page)).toBe(true);
    await page.evaluate(() => window.scrollTo(0, 100));
    const before = await height(page);
    letGo();
    await expect.poll(() => height(page)).toBeGreaterThan(before * 1.5);
    await page.waitForTimeout(200);
    expect(await scrollY(page)).toBeLessThan(400); // about where it was: the two lines above it need more room now
  });
});
