/** Names people really type, and names that could break a page: code, quotes, emoji, very long ones, none at all. */
import { test, expect, RULES } from './fixtures.js';
import { actionButton, addLine, openApp, openMachines, openTab, pick, row, sheet, startDate, startWith } from './app.js';

/** A name that is code, with every character that means something in HTML, in a selector or in JSON. */
const CODE = `<img src=x onerror="window.hacked=1"><b>x</b> & "it's" \\ ]`;
const ID = `a"b'c<i>\\d ]e`; // an id from a backup can hold anything too

const CODE_NOTEBOOK = {
  machines: [{ id: ID, name: CODE }],
  plans: [{ id: `p${ID}`, name: CODE, machineIds: [ID] }],
  lines: [
    { id: `d${ID}`, type: 'date', date: '2026-11-20', plan: CODE },
    { id: `m${ID}`, type: 'machine', machineId: ID, name: CODE, weight: 40, sets: 3, reps: 10 },
    { id: `t${ID}`, type: 'text', text: CODE },
    { id: `q${ID}`, type: 'plan', machineId: ID, name: CODE },
  ],
};

test('a name that is code is only a name, on every screen and panel', async ({ page }) => {
  /** The name is there as text, and nothing in it became a part of the page. */
  const expectOnlyText = async (locator) => {
    await expect(locator).toContainText(CODE);
    await expect(page.locator('img, b, i')).toHaveCount(0);
  };
  await startWith(page, CODE_NOTEBOOK);
  await openApp(page);
  const lines = page.locator('#lines .row');
  await expect(lines).toHaveCount(4);
  for (const i of [0, 1, 2, 3]) await expectOnlyText(lines.nth(i));

  // The panel on each line, and what it shows in pencil.
  await lines.nth(1).click();
  await expect(page.getByRole('spinbutton', { name: 'Machine', exact: true })).toHaveAttribute('aria-valuetext', CODE);
  await expectOnlyText(page.locator('#sheetWheels'));
  await pick(page, 'Reps', '12');
  await expectOnlyText(lines.nth(1));
  await actionButton(page).click();
  await expectOnlyText(lines.nth(1));
  await lines.nth(2).click();
  await expect(page.getByRole('textbox', { name: 'Write your own line' })).toHaveValue(CODE);
  await page.keyboard.press('Escape');

  // A new day from the plan: its name and its machines in pencil.
  await page.getByRole('button', { name: 'Start a new date' }).click();
  await pick(page, 'Plan', CODE);
  await expectOnlyText(page.locator('#rowDate'));
  await expectOnlyText(page.locator('#rowPlan'));
  await expect(actionButton(page)).toHaveText(`Start ${CODE}`);
  await page.keyboard.press('Escape');

  await openMachines(page);
  await expectOnlyText(page.locator('#planList .row'));
  await expectOnlyText(page.locator('#ownList .row').filter({ hasText: 'img' }));
  await page.locator('#planList .row').click();
  await expectOnlyText(page.locator('#planTitle'));
  await expectOnlyText(page.locator('#planMachines .row'));
  await page.locator('#planMachines .row').click();
  await expect(page.locator('#machineStatsTitle')).toHaveText(CODE);
  await expect(page.getByRole('img', { name: `${CODE}: ` })).toBeVisible(); // the chart, for a screen reader
  await expect(page.locator('img, b, i')).toHaveCount(0);

  await page.goBack(); // the plan
  await page.goBack(); // plans and machines
  await openTab(page, 'stats');
  await expectOnlyText(page.locator('#statsBody [data-machine]'));
  expect(await page.evaluate(() => /** @type {any} */ (window).hacked)).toBeUndefined();
});

test('lines with such an id can still be changed, moved and removed', async ({ page, isMobile }) => {
  test.skip(isMobile, 'with the keyboard');
  await startWith(page, CODE_NOTEBOOK);
  await openApp(page);
  const names = page.locator('#lines .row');
  await names.nth(2).focus();
  await page.keyboard.press('Alt+ArrowUp'); // the text line goes above the machine
  await expect(names.nth(1)).toHaveClass(/row--text/);
  await expect(names.nth(1)).toBeFocused();
  await page.keyboard.press('Delete');
  await expect(names).toHaveCount(3);
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(names).toHaveCount(4);
});

/* ---- Long names ---- */

const LONG = 'Horizontale beenpers met kabel, links en rechts apart, stoel op stand vier';
const ONE_WORD = 'Beenpersbankdrukschouderpersbuikspiertrainer';
const LONG_NOTEBOOK = {
  machines: [{ id: 'long', name: LONG }, { id: 'word', name: ONE_WORD }],
  plans: [{ id: 'p', name: LONG, machineIds: ['long', 'word'] }, { id: 'q', name: ONE_WORD, machineIds: [] }],
  lines: [
    { id: 'd', type: 'date', date: '2026-11-20', plan: ONE_WORD },
    { id: '1', type: 'machine', machineId: 'long', name: LONG, weight: 142.5, sets: 10, reps: 12 },
    { id: '2', type: 'machine', machineId: 'word', name: ONE_WORD, weight: 142.5, sets: 10, reps: 50 },
    { id: '3', type: 'text', text: `${ONE_WORD} ${LONG}` },
  ],
};

/** The page cannot be pushed sideways, and no two of `texts` are written over each other. */
async function expectFits(page, texts) {
  const { sideways, boxes } = await page.evaluate((selector) => ({
    sideways: document.documentElement.scrollWidth - window.innerWidth,
    boxes: [...document.querySelectorAll(selector)].filter((el) => el.getClientRects().length).map((el) => {
      const range = document.createRange(); // around the words themselves, also where they stick out of their box
      range.selectNodeContents(el);
      const { top, bottom, left, right } = range.getBoundingClientRect();
      return { text: el.textContent.trim().slice(0, 30), top, bottom, left, right };
    }),
  }), texts);
  expect(sideways, 'px that the page is too wide').toBeLessThanOrEqual(0);
  expect(boxes.length).toBeGreaterThan(1);
  const overlapping = boxes.flatMap((a, i) => boxes.slice(i + 1).filter((b) =>
    Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 4 && Math.min(a.right, b.right) - Math.max(a.left, b.left) > 4).map((b) => `${a.text} / ${b.text}`));
  expect(overlapping, 'written over each other').toEqual([]);
}

for (const size of ['small', 'normal', 'large']) {
  test(`long names fit on every screen of the smallest phone, with ${size} text`, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    await page.addInitScript((textSize) => localStorage.setItem('fitness-notebook.prefs.v1', JSON.stringify({ textSize })), size);
    await startWith(page, LONG_NOTEBOOK);
    await openApp(page);
    await page.evaluate(() => document.fonts.ready);
    await expectFits(page, '#lines .row-content');
    await openMachines(page);
    await expectFits(page, '#machines .row .name, #machines .row .mark, #groupList span:first-child');
    await page.locator('#planList .row').first().click();
    await expect(page.locator('#plan')).toBeVisible();
    await expectFits(page, '#planMachines .name');
    await page.locator('#planMachines .row').last().click();
    await expect(page.locator('#machineStats')).toBeVisible();
    await expectFits(page, '#machineStatsBody h2, #machineStatsBody .stat-line');
    await page.goBack();
    await page.goBack();
    await openTab(page, 'stats');
    await expectFits(page, '#statsBody [data-machine] span');
  });
}

test('a very long word that you are still typing runs on to the next line too', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await openApp(page);
  await page.getByRole('button', { name: 'tap to add a line' }).click();
  await page.getByRole('textbox', { name: 'Write your own line' }).fill(ONE_WORD + ONE_WORD);
  await expect(page.locator('#rowNext')).toHaveText(ONE_WORD + ONE_WORD);
  const { inside, lines } = await page.locator('#rowNext .row-content').evaluate((el) => {
    const range = document.createRange();
    range.selectNodeContents(el);
    return { inside: range.getBoundingClientRect().right <= window.innerWidth - 20, lines: Math.round(el.getBoundingClientRect().height / 44) };
  });
  expect(inside).toBe(true);
  expect(lines).toBeGreaterThan(1);
});

test('a name that is too long for the wheel gets smaller letters there; the others keep their size', async ({ page }) => {
  const BIT_LONG = 'Seated leg press machine left';
  const HUGE = `${ONE_WORD} ${ONE_WORD}`;
  await page.setViewportSize({ width: 390, height: 664 });
  await startWith(page, {
    machines: [{ id: 's', name: 'Slee' }, { id: 'b', name: BIT_LONG }, { id: 'h', name: HUGE }],
    lines: [{ id: 'd', type: 'date', date: '2026-11-20' }, { id: '1', type: 'machine', machineId: 'b', name: BIT_LONG, weight: 80, sets: 3, reps: 12 }],
  });
  await openApp(page);
  await row(page, BIT_LONG).click();
  await expect(sheet(page)).toHaveClass(/is-open/);
  const item = (name) => page.locator('#sheetWheels .wheel').first().locator('.wheel-item').filter({ hasText: new RegExp(`^${name}$`) });
  const size = (name) => item(name).evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
  expect(await size('Slee')).toBe(19);
  expect(await size(HUGE)).toBe(12); // not smaller: still readable, and cut off
  const smaller = await size(BIT_LONG);
  expect(smaller).toBeLessThan(19);
  expect(smaller).toBeGreaterThan(12);

  // Just small enough: one size up it would not fit. It is the picked one, so it stands there in its widest letters.
  const isCutOff = (px) => item(BIT_LONG).evaluate((el, fontSize) => {
    /** @type {HTMLElement} */ (el).style.fontSize = `${fontSize}px`;
    return el.scrollWidth > el.clientWidth;
  }, px);
  expect(await isCutOff(smaller)).toBe(false);
  expect(await isCutOff(smaller + 1)).toBe(true);
});

/* ---- No name, and names with spaces ---- */

test('no name, or only spaces: no plan and no machine is made', async ({ page }) => {
  await openApp(page);
  await openMachines(page);
  for (const [button, field] of [['tap here to add a plan', 'Name of the plan'], ['tap here to add a machine', 'Name of the machine']]) {
    for (const name of ['', '   ']) {
      await page.getByRole('button', { name: button }).click();
      await page.getByRole('textbox', { name: field }).fill(name);
      await actionButton(page).click();
      await expect(sheet(page)).not.toHaveClass(/is-open/);
    }
  }
  await expect(page.locator('#machines')).toBeVisible();
  await expect(page.locator('#planList .row')).toHaveCount(0);
  await expect(page.locator('#ownList .name')).toHaveText(['Dumbbells']);
});

test('spaces around and inside a name are tidied up', RULES, async ({ page }) => {
  await openApp(page);
  await openMachines(page);
  await page.getByRole('button', { name: 'tap here to add a plan' }).click();
  await page.getByRole('textbox', { name: 'Name of the plan' }).fill('  Leg   day ');
  await actionButton(page).click();
  expect(await page.locator('#planTitle').innerText()).toBe('Leg day');
  await page.getByRole('button', { name: 'Leg day: tap to change the name' }).click();
  const field = page.locator('#planTitle').getByRole('textbox');
  await field.fill('   '); // nothing: the old name stays
  await field.press('Enter');
  await expect(field).toHaveCount(0);
  await expect(page.locator('#planTitle')).toHaveText('Leg day');
  await page.getByRole('button', { name: 'Leg day: tap to change the name' }).click();
  await field.fill('   '); // the same with a tap beside it
  await page.getByRole('heading', { name: 'machines, in order' }).click();
  await expect(field).toHaveCount(0);
  await expect(page.locator('#planTitle')).toHaveText('Leg day');
  expect(await page.locator('#planTitle').innerText()).toBe('Leg day');
});

test('emoji and other scripts are written as they are', async ({ page }) => {
  const text = 'Hardlopen 🏃‍♀️ 5 km · Бег · 走る · جري';
  await openApp(page);
  await startDate(page);
  await addLine(page, { text });
  await expect(row(page, 'Hardlopen')).toContainText(text);
  await page.reload();
  await expect(row(page, 'Hardlopen')).toContainText(text);
});
