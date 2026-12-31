/** Statistics: the month as a calendar, how often you trained, and the chart of a machine. */
import { test, expect, RULES } from './fixtures.js';
import { openApp, openMachineById, openSettings, openTab, startWith } from './app.js';

const LEG_PRESS = { id: 'm-leg-press', name: 'Leg press' };

/** A notebook with a set of leg press on each of these days: { '2026-11-02': 80 } is 80 kg on 2 November. */
const withDays = (days) => ({
  machines: [LEG_PRESS],
  lines: Object.entries(days).flatMap(([date, weight]) => [
    { id: `d${date}`, type: 'date', date },
    { id: `l${date}`, type: 'machine', machineId: LEG_PRESS.id, name: LEG_PRESS.name, weight, sets: 3, reps: 12 },
  ]),
});

/** The calendar as you see it, a week on each line: '.' a day, 'x' a day you trained, ' ' no day of this month (yet). */
const calendar = (page) =>
  page.locator('#statsBody .week:not([aria-hidden])').evaluateAll((weeks) =>
    weeks.map((week) => [...week.children].map((cell) => ({ '×': 'x', '·': '.', '': ' ' })[cell.textContent]).join('')),
  );
const stat = (page, name) => page.locator('#statsBody .stat-line').filter({ hasText: name });

/** How many tally marks are drawn: every "M" in the path is a stroke, and each fifth is the slash through four. */
const strokes = (line) => line.locator('svg path').getAttribute('d').then((d) => d.match(/M/g).length);

test.describe('the month', () => {
  test('a calendar from Monday to Sunday, up to today, with a cross on the days you trained', async ({ page }) => {
    await startWith(page, withDays({ '2026-10-30': 75, '2026-11-01': 75, '2026-11-02': 80, '2026-11-22': 80, '2026-11-23': 80 }));
    await openApp(page);
    await openTab(page, 'stats');
    await expect(page.locator('.month-name')).toHaveText('november');
    await expect(page.locator('#statsBody .week').first()).toHaveText(/ma\s*di\s*wo\s*do\s*vr\s*za\s*zo/);
    // 1 November 2026 is a Sunday; today is Monday 23.
    expect(await calendar(page)).toEqual(['      x', 'x......', '.......', '......x', 'x']);
    await expect(page.getByRole('img', { name: /trained$/ })).toHaveCount(4);
    await expect(page.getByRole('img', { name: '22: trained' })).toBeVisible();

    await page.getByRole('button', { name: 'Month before' }).click();
    await expect(page.locator('.month-name')).toHaveText('oktober');
    expect(await calendar(page)).toEqual(['   ....', '.......', '.......', '.......', '....x.']); // all of October
  });

  test('how many times you trained, as tally marks and as a number', async ({ page }) => {
    const days = {};
    for (let day = 2; day <= 13; day++) days[`2026-11-${String(day).padStart(2, '0')}`] = 80;
    await startWith(page, withDays(days));
    await openApp(page);
    await openTab(page, 'stats');
    await expect(stat(page, 'sessions')).toHaveText(/sessions\s*12/);
    expect(await strokes(stat(page, 'sessions'))).toBe(12); // two fives (four strokes and a slash) and two
    await expect(stat(page, 'weeks in a row')).toHaveText(/weeks in a row\s*0/); // not this week, not last week
    await expect(stat(page, 'weeks in a row').locator('svg')).toHaveCount(0); // nothing to tally
  });

  test('weeks in a row: only on this month, and counted on over New Year', RULES, async ({ page }) => {
    const days = {};
    for (let week = 0; week < 34; week++) days[new Date(Date.UTC(2026, 10, 18) - week * 7 * 864e5).toISOString().slice(0, 10)] = 80;
    await startWith(page, withDays(Object.fromEntries(Object.entries(days).reverse())));
    await openApp(page);
    await openTab(page, 'stats');
    await expect(stat(page, 'weeks in a row')).toHaveText(/34/);
    await expect(stat(page, 'weeks in a row').locator('svg')).toHaveCount(0); // over 30: only the number
    await page.getByRole('button', { name: 'Month before' }).click();
    await expect(stat(page, 'weeks in a row')).toHaveCount(0);
    await expect(stat(page, 'sessions')).toHaveText(/4/);
  });

  test('back through last year: the year is written with the month, and the arrow stops at the first day', async ({ page }) => {
    await startWith(page, withDays({ '2025-12-31': 60, '2026-01-01': 62.5 }));
    await openApp(page);
    await openTab(page, 'stats');
    for (let i = 0; i < 10; i++) await page.getByRole('button', { name: 'Month before' }).click();
    await expect(page.locator('.month-name')).toHaveText('januari');
    expect((await calendar(page))[0]).toBe('   x...');
    await page.getByRole('button', { name: 'Month before' }).click();
    await expect(page.locator('.month-name')).toHaveText('december 2025');
    expect((await calendar(page)).at(-1)).toBe('..x');
    await expect(page.getByRole('button', { name: 'Month before' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Month after' })).toBeVisible();
  });

  test('leave the tab and come back: this month again; back from a machine: the month you were on', async ({ page }) => {
    await startWith(page, withDays({ '2026-10-05': 80 }));
    await openApp(page);
    await openTab(page, 'stats');
    await page.getByRole('button', { name: 'Month before' }).click();
    await page.getByRole('button', { name: 'Leg press' }).click();
    await expect(page.locator('#machineStatsTitle')).toHaveText('Leg press');
    await page.locator('#machineStats .back-btn').click();
    await expect(page.locator('.month-name')).toHaveText('oktober');
    await openTab(page, 'notebook');
    await openTab(page, 'stats');
    await expect(page.locator('.month-name')).toHaveText('november');
  });

  test('nothing logged yet: it says so, and there is no other month to go to', async ({ page }) => {
    await startWith(page, { machines: [LEG_PRESS], lines: [] });
    await page.goto('/index.html');
    await openTab(page, 'stats');
    await expect(page.locator('#statsBody')).toContainText('no machine logged yet');
    await expect(stat(page, 'sessions')).toHaveText(/sessions\s*0/);
    await expect(stat(page, 'sessions').locator('svg')).toHaveCount(0);
    await expect(page.getByRole('button', { name: /^Month/ })).toHaveCount(0);
  });

  test('the name of the month stays in the middle, with an arrow on one side or on both', async ({ page }) => {
    await startWith(page, withDays({ '2026-09-07': 80 }));
    await openApp(page);
    await openTab(page, 'stats');
    const middle = async () => {
      const [name, row] = await Promise.all([page.locator('.month-name').boundingBox(), page.locator('.month-nav').boundingBox()]);
      return Math.abs(name.x + name.width / 2 - (row.x + row.width / 2));
    };
    expect(await middle()).toBeLessThan(1);
    await page.getByRole('button', { name: 'Month before' }).click();
    await expect(page.getByRole('button', { name: /^Month/ })).toHaveCount(2);
    expect(await middle()).toBeLessThan(1);
  });
});

test.describe('the chart of a machine', () => {
  /** The middle of every dot, and of the kg on the left, on the screen. */
  const drawn = (page) => page.evaluate(() => {
    const chart = document.querySelector('#machineStatsBody .chart');
    const { top, left, width } = chart.getBoundingClientRect();
    const px = (value) => Math.round(value * 10) / 10;
    return {
      width: px(width),
      dots: [...chart.querySelectorAll('circle')].map((dot) => { const box = dot.getBoundingClientRect(); return { x: px(box.left + box.width / 2 - left), y: px(box.top + box.height / 2 - top) }; }),
      axis: [...chart.querySelectorAll('.axis')].map((label) => ({ text: label.textContent, top: px(label.getBoundingClientRect().top - top) })),
      points: chart.querySelector('path').getAttribute('d').split('L').length,
    };
  });

  test('each time is a dot on its kg: on the ruled lines, from left to right', async ({ page }) => {
    await startWith(page, withDays({ '2026-11-02': 75, '2026-11-04': 80, '2026-11-06': 77.5, '2026-11-09': 80 }));
    await openApp(page);
    await openTab(page, 'stats');
    await page.getByRole('button', { name: 'Leg press' }).click();
    const { width, dots, axis, points } = await drawn(page);
    expect(axis).toEqual([{ text: '80 kg', top: 0 }, { text: '77.5', top: 44 }, { text: '75', top: 88 }]);
    expect(points).toBe(4);
    // A ruled line is 7.5 px above the bottom of its row of 44 px.
    expect(dots.map((dot) => dot.y)).toEqual([124.5, 36.5, 80.5, 36.5]);
    expect(dots[0].x).toBeCloseTo(66, 0); // right of the kg
    expect(dots[3].x).toBeCloseTo(width - 28, 0);
    expect(dots[1].x - dots[0].x).toBeCloseTo(dots[2].x - dots[1].x, 0); // evenly spread
    await expect(page.getByRole('img', { name: 'Leg press: 4 times, from 75 kg on 02/11 to 80 kg on 09/11' })).toBeVisible();
    await expect(page.locator('#machineStatsBody .x-labels span')).toHaveText(['02/11', '04/11', '06/11', '09/11']);
  });

  test('under it, when the weight changed, the last change first', async ({ page }) => {
    await startWith(page, withDays({ '2026-11-02': 75, '2026-11-04': 75, '2026-11-06': 77.5, '2026-11-09': 77.5, '2026-11-11': 80 }));
    await openApp(page);
    await openTab(page, 'stats');
    await page.getByRole('button', { name: 'Leg press' }).click();
    const lines = page.locator('#machineStatsBody .stat-line');
    await expect(lines).toHaveText(['when the weight changed', /11\/11\s*wo\s*80 kg/, /06\/11\s*vr\s*77\.5 kg/, /02\/11\s*ma\s*75 kg/]);
    await expect(page.locator('#machineStatsBody .chart circle')).toHaveCount(5); // the chart has every time
  });

  test('one time only: one dot, at the right', RULES, async ({ page }) => {
    await startWith(page, withDays({ '2026-11-02': 75 }));
    await openApp(page);
    await openTab(page, 'stats');
    await page.getByRole('button', { name: 'Leg press' }).click();
    const { width, dots } = await drawn(page);
    expect(dots).toHaveLength(1);
    expect(dots[0].x).toBeCloseTo(width - 28, 0);
  });

  test('a year of the same steps: a dot only where the weight changed, and at most five ruled lines', RULES, async ({ page }) => {
    const days = {};
    for (let week = 0; week < 50; week++) days[new Date(Date.UTC(2025, 11, 1 + week * 7)).toISOString().slice(0, 10)] = 60 + Math.floor(week / 5) * 10;
    await startWith(page, withDays(days));
    await openApp(page);
    await openTab(page, 'stats');
    await page.getByRole('button', { name: 'Leg press' }).click();
    const { dots, axis, points } = await drawn(page);
    expect(points).toBe(50);
    expect(dots).toHaveLength(10);
    expect(axis.map((label) => label.text)).toEqual(['150 kg', '125', '100', '75', '50']);
  });

  test('turn the phone and the chart is as wide as the page again', async ({ page }) => {
    await startWith(page, withDays({ '2026-11-02': 75, '2026-11-04': 80 }));
    await page.setViewportSize({ width: 390, height: 664 });
    await openApp(page);
    await openMachineById(page, LEG_PRESS.id);
    const right = async () => { const { width, dots } = await drawn(page); return width - dots.at(-1).x; };
    expect(await right()).toBeCloseTo(28, 0);
    await page.setViewportSize({ width: 600, height: 390 });
    await expect.poll(right).toBeCloseTo(28, 0);
    expect((await drawn(page)).width).toBe(536); // the page without its margins
  });

  test('large text: the dots are still on the ruled lines, which are further apart', RULES, async ({ page }) => {
    await startWith(page, withDays({ '2026-11-02': 75, '2026-11-04': 80 }));
    await openApp(page);
    await openSettings(page);
    await page.getByRole('radio', { name: 'Large' }).click();
    await openTab(page, 'stats');
    await page.getByRole('button', { name: 'Leg press' }).click();
    const { dots, axis } = await drawn(page);
    expect(axis.map((label) => label.top)).toEqual([0, 52, 104]);
    expect(dots.map((dot) => dot.y)).toEqual([148.5, 44.5]);
  });

  test('a machine that is not there (any more) has a page without a name, not an error', RULES, async ({ page }) => {
    await openApp(page);
    await openMachineById(page, 'm-gone');
    await expect(page.locator('#machineStatsTitle')).toHaveText('Machine');
    await expect(page.locator('#machineStatsBody')).toHaveText(/your weights\s*nothing logged yet/);
    await expect(page.locator('#machineStatsBody h2')).toHaveCount(1);
  });
});

test.describe('what is written under the chart', () => {
  /** A day on which the weight changed, `every` days apart, up to 9 November 2026: a little heavier each time. */
  const changes = (count, every) => Object.fromEntries(Array.from({ length: count }, (_, i) =>
    [new Date(Date.UTC(2026, 10, 9) - (count - 1 - i) * every * 864e5).toISOString().slice(0, 10), 50 + i * 2.5]));
  const under = (page) => page.locator('#machineStatsBody .x-labels span').allTextContents();

  async function openChart(page, days, width) {
    await page.setViewportSize({ width, height: 800 });
    await startWith(page, withDays(days));
    await openApp(page);
    await openMachineById(page, LEG_PRESS.id);
  }

  test('up to five changes: their dates; from the sixth on: the months', RULES, async ({ page }) => {
    await openChart(page, changes(5, 30), 700);
    expect(await under(page)).toEqual(['12/07', '11/08', '10/09', '10/10', '09/11']);
  });

  test('six changes with room enough: still the months, without the year when it is this one', RULES, async ({ page }) => {
    await openChart(page, changes(6, 30), 700);
    expect(await under(page)).toEqual(['jun', 'jul', 'aug', 'sep', 'okt', 'nov']);
  });

  test('dates that would be written over each other: the months instead', RULES, async ({ page }) => {
    // Two changes right after each other, at the end of a long time at the same weight.
    const days = { ...Object.fromEntries(Object.keys(changes(30, 7)).map((day) => [day, 50])), '2026-11-10': 52.5, '2026-11-11': 55 };
    await openChart(page, days, 390);
    const labels = await under(page);
    expect(labels.length).toBeGreaterThan(2);
    for (const label of labels) expect(label).toMatch(/^[a-z]{3}$/);
  });

  test('two years: the year stands only with the first month', RULES, async ({ page }) => {
    await openChart(page, changes(24, 30), 700);
    const labels = await under(page);
    expect(labels[0]).toBe("dec '24");
    expect(labels.length).toBeGreaterThan(6);
    for (const label of labels.slice(1)) expect(label).toMatch(/^[a-z]{3}$/);
  });
});

test('thirty is still tallied, one more is only a number', RULES, async ({ page }) => {
  const weeks = (count) => Object.fromEntries(Array.from({ length: count }, (_, i) => [new Date(Date.UTC(2026, 10, 18) - (count - 1 - i) * 7 * 864e5).toISOString().slice(0, 10), 80]));
  await startWith(page, withDays(weeks(30)));
  await openApp(page);
  await openTab(page, 'stats');
  expect(await strokes(stat(page, 'weeks in a row'))).toBe(30);
});

test('the arrows to another month point where they go', RULES, async ({ page }) => {
  await startWith(page, withDays({ '2026-09-14': 80 }));
  await openApp(page);
  await openTab(page, 'stats');
  await page.getByRole('button', { name: 'Month before' }).click();
  /** How far to the right the point of an arrow is, of 24 px. The head comes last, as a line from one end over the point to the other. */
  const point = (name) => page.getByRole('button', { name }).locator('path').evaluate((path) => {
    const [startX, , toPointX] = path.getAttribute('d').split('M').at(-1).match(/-?\d+/g).map(Number);
    return startX + toPointX;
  });
  expect(await point('Month before')).toBeLessThan(8);
  expect(await point('Month after')).toBeGreaterThan(16);
});

test('the line of the chart goes through every dot, and the dates stand under it', async ({ page }) => {
  await startWith(page, withDays({ '2026-11-02': 75, '2026-11-09': 80, '2026-11-16': 77.5 }));
  await openApp(page);
  await openMachineById(page, LEG_PRESS.id);
  const chart = page.locator('#machineStatsBody .chart');
  const dots = await chart.locator('circle').evaluateAll((all) => all.map((dot) => `${dot.getAttribute('cx')} ${dot.getAttribute('cy')}`));
  expect(dots).toHaveLength(3);
  await expect(chart.locator('svg > path')).toHaveAttribute('d', `M${dots.join('L')}`);
  const [box, dates] = await Promise.all([chart.boundingBox(), page.locator('#machineStatsBody .x-labels').boundingBox()]);
  expect(Math.abs(dates.y - box.y - box.height)).toBeLessThanOrEqual(1);
});

test('once is one stroke', RULES, async ({ page }) => {
  await startWith(page, withDays({ '2026-11-18': 80 }));
  await openApp(page);
  await openTab(page, 'stats');
  await expect(stat(page, 'sessions')).toHaveText(/sessions\s*1$/);
  expect(await strokes(stat(page, 'sessions'))).toBe(1);
});

for (const [times, dots, what] of /** @type {const} */ ([[24, 24, 'every time is a dot'], [25, 2, 'only the changes are']])) {
  test(`the chart of ${times} times on a machine: ${what}`, RULES, async ({ page }) => {
    const days = Array.from({ length: times }, (_, i) => new Date(Date.UTC(2026, 10, 18) - (times - 1 - i) * 3 * 864e5).toISOString().slice(0, 10));
    await startWith(page, withDays(Object.fromEntries(days.map((day, i) => [day, i < 10 ? 80 : 82.5]))));
    await openApp(page);
    await openMachineById(page, LEG_PRESS.id);
    await expect(page.locator('#machineStatsBody .chart circle')).toHaveCount(dots);
  });
}
