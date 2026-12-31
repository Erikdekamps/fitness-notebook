/** Days that are easy to get wrong: New Year, 29 February, the night the clock changes, midnight with the app open, another time zone. */
import { test, expect, RULES } from './fixtures.js';
import { actionButton, addLine, expectWheel, lastDay, openApp, openTab, pick, row, startDate, startWith } from './app.js';

/** Opens the app as if it is this moment, with its time zone (+01:00 is the winter in Amsterdam). Call it instead of openApp. */
async function openAt(page, moment) {
  await page.clock.setSystemTime(new Date(moment));
  await openApp(page);
}
const lastDate = (page) => page.locator('#lines .row--date').last().locator('.row-content');
const LEG_PRESS = { id: 'm-leg-press', name: 'Leg press' };
const set = (id, weight) => ({ id, type: 'machine', machineId: LEG_PRESS.id, name: LEG_PRESS.name, weight, sets: 3, reps: 12 });

test('New Year\'s Day: the new date has no year, the days of last year now do', RULES, async ({ page }) => {
  await startWith(page, { machines: [LEG_PRESS], lines: [{ id: 'd1', type: 'date', date: '2026-12-30' }, set('a', 80)] });
  await openAt(page, '2027-01-01T00:05:00+01:00');
  await expect(page.locator('#lines .row--date')).toHaveText(/30\/12\/26\s*wo/);
  await startDate(page);
  await expect(lastDate(page)).toHaveText(/^01\/01\s*vr$/);
  await addLine(page, { machine: 'Leg press' });
  await expect(row(page, 'Leg press').locator('.nums')).toHaveText('80 × 12 × 1'); // still last time's numbers

  await openTab(page, 'stats');
  await expect(page.locator('.month-name')).toHaveText('januari');
  await expect(page.locator('#statsBody .stat-line').filter({ hasText: 'weeks in a row' })).toHaveText(/1/); // both days are in one week
  await page.getByRole('button', { name: 'Month before' }).click();
  await expect(page.locator('.month-name')).toHaveText('december 2026');
});

test('29 February: there in a leap year, and 28 February in the next', RULES, async ({ page }) => {
  await openAt(page, '2028-02-29T12:00:00+01:00');
  await startDate(page);
  await expect(lastDate(page)).toHaveText(/^29\/02\s*di$/);
  await lastDate(page).click();
  await pick(page, 'Year', '2027');
  await expectWheel(page, 'Day', '28');
  await actionButton(page).click();
  await expect(lastDate(page)).toHaveText(/^28\/02\/27\s*zo$/);
});

test('midnight with the app open: a new date is the new day', async ({ page }) => {
  await openAt(page, '2026-11-23T23:58:00+01:00');
  await page.getByRole('button', { name: 'Start a new date' }).click();
  await expectWheel(page, 'Day', '23');
  await page.keyboard.press('Escape');
  await page.clock.setSystemTime(new Date('2026-11-24T00:01:00+01:00'));
  await page.getByRole('button', { name: 'Start a new date' }).click();
  await expectWheel(page, 'Day', '24');
  await actionButton(page).click();
  await expect(lastDate(page)).toHaveText(/^24\/11\s*di$/);
  await openTab(page, 'stats');
  await expect(page.getByRole('img', { name: '24: trained' })).toBeVisible();
});

for (const [clocks, date, late] of [['forward', '2026-03-29', '23:30:00+02:00'], ['back', '2026-10-25', '23:30:00+01:00']]) {
  test(`the day the clocks go ${clocks}: its own date, in its own week`, RULES, async ({ page }) => {
    const [, month, number] = date.split('-');
    await startWith(page, { machines: [LEG_PRESS], lines: [{ id: 'd1', type: 'date', date }, set('a', 80)] });
    await openAt(page, `${date}T${late}`);
    await expect(page.locator('#lines .row--date')).toHaveText(new RegExp(`${number}/${month}\\s*zo`));
    await openTab(page, 'stats');
    await expect(page.getByRole('img', { name: `${number}: trained` })).toBeVisible();
    await expect(page.locator('#statsBody .week').last().locator('> *')).toHaveText(['·', '·', '·', '·', '·', '·', '×']); // a Sunday ends its week
    await expect(page.locator('#statsBody .stat-line').filter({ hasText: 'weeks in a row' })).toHaveText(/1/);
  });
}

test.describe('a phone far from home', () => {
  for (const timezoneId of ['Pacific/Kiritimati', 'America/Los_Angeles']) {
    test.describe(timezoneId, () => {
      test.use({ timezoneId });
      test('today is the day on the phone, not the day in London', RULES, async ({ page }) => {
        // Half past eleven at night in Los Angeles, or half past midnight on Kiritimati: in London it is another day.
        await openAt(page, timezoneId.startsWith('America') ? '2026-11-24T07:30:00Z' : '2026-11-22T10:30:00Z');
        await startDate(page);
        await expect(lastDate(page)).toHaveText(/^23\/11\s*ma$/);
        await addLine(page, { text: 'Bike' });
        expect(await lastDay(page)).toEqual(['Bike']);
      });
    });
  }
});

test('dates that are not in order: a machine still follows the time before by date', RULES, async ({ page }) => {
  await startWith(page, {
    machines: [LEG_PRESS],
    lines: [{ id: 'd2', type: 'date', date: '2026-11-20' }, set('b', 85), { id: 'd1', type: 'date', date: '2026-11-18' }, set('a', 80)],
  });
  await openApp(page);
  await expect(page.locator('#lines .row--machine').first().getByRole('img')).toHaveAttribute('aria-label', 'heavier than last time');
  await expect(page.locator('#lines .row--machine').last().getByRole('img')).toHaveCount(0); // the first time, by date
  await startDate(page);
  await addLine(page, { machine: 'Leg press', expectButton: 'Log set 1' });
  await expect(row(page, 'Leg press').locator('.nums')).toHaveText('85 × 12 × 1'); // the last time by date, not the bottom one
});

test('the years to pick from: five back, and further when an older day is written', RULES, async ({ page }) => {
  await startWith(page, { lines: [{ id: 'd1', type: 'date', date: '2018-06-01' }] });
  await openApp(page);
  await page.getByRole('button', { name: 'Start a new date' }).click();
  const years = await page.getByRole('spinbutton', { name: 'Year', exact: true }).locator('.wheel-item').allTextContents();
  expect(years).toEqual(['2018', '2019', '2020', '2021', '2022', '2023', '2024', '2025', '2026']);
});
