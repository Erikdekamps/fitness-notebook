/** The rest timer: it starts after each set, counts down and goes away at 0:00. Time is fast-forwarded. */
import { test, expect, RULES } from './fixtures.js';
import { actionButton, addLine, backTo, openApp, openSettings, openTab, row, startDate } from './app.js';

const timer = (page) => page.locator('#timerBtn');

test.beforeEach(async ({ page }) => {
  await openApp(page);
  await startDate(page);
});

test('after a set the timer counts down from 1:30 and goes away at 0:00', RULES, async ({ page }) => {
  await expect(timer(page)).toBeHidden();
  await addLine(page, { machine: 'Fly', kg: '20', reps: '10' });
  await expect(timer(page)).toBeVisible();
  await expect(timer(page)).toContainText(/1:(30|29)/);

  await page.clock.fastForward('00:30');
  await expect(timer(page)).toContainText(/1:00|0:59/);
  await page.clock.fastForward('01:01');
  await expect(timer(page)).toBeHidden();
});

test('a line of your own starts no timer', RULES, async ({ page }) => {
  await addLine(page, { text: 'Bike 15 min' });
  await expect(timer(page)).toBeHidden();
});

test('tap the timer to stop it', async ({ page }) => {
  await addLine(page, { machine: 'Fly', kg: '20', reps: '10' });
  await timer(page).click();
  await expect(timer(page)).toBeHidden();
});

test('the timer keeps going after a reload', async ({ page }) => {
  await addLine(page, { machine: 'Fly', kg: '20', reps: '10' });
  await page.clock.fastForward('00:20');
  await page.reload();
  await expect(timer(page)).toContainText(/1:(10|09)/);
});

test('settings: another rest time, or no timer at all', async ({ page }) => {
  await openSettings(page);
  const more = page.getByRole('button', { name: '15 seconds more' });
  await more.click();
  await more.click();
  await expect(page.locator('#restTimeValue')).toHaveText('2:00');
  await backTo(page, 'notebook');
  await addLine(page, { machine: 'Fly', kg: '20', reps: '10' });
  await expect(timer(page)).toContainText(/2:00|1:59/);
  await timer(page).click();

  await openSettings(page);
  await page.getByRole('switch', { name: 'after each set' }).click();
  await expect(page.getByRole('switch', { name: 'after each set' })).toHaveAttribute('aria-checked', 'false');
  await expect(more).toBeHidden(); // no rest time to set while the timer is off
  await backTo(page, 'notebook');
  await addLine(page, { machine: 'Fly', kg: '20', reps: '10' });
  await expect(timer(page)).toBeHidden();
});

test('a timer started in one tab shows in another tab, and stops there too', async ({ page, newTab }) => {
  const other = await newTab();
  await other.goto('/index.html');
  await expect(timer(other)).toBeHidden();
  await addLine(page, { machine: 'Fly', kg: '20', reps: '10' });
  await expect(timer(other)).toBeVisible();
  await timer(page).click();
  await expect(timer(other)).toBeHidden();
});

test('a screen reader hears how long is left, and what a tap does', RULES, async ({ page }) => {
  await addLine(page, { machine: 'Fly', kg: '20', reps: '10' });
  await page.clock.fastForward('00:30');
  await expect(timer(page)).toHaveAttribute('aria-label', /^Rest timer: (1:00|0:59) left\. Tap to stop\.$/);
});

test('the next set starts the rest over; a changed line or a line of your own does not touch it', RULES, async ({ page }) => {
  await addLine(page, { machine: 'Fly', kg: '20', reps: '10' });
  await page.clock.fastForward('01:00');
  await expect(timer(page)).toContainText(/0:(30|29)/);
  await addLine(page, { text: 'Bike 15 min' });
  await expect(timer(page)).toContainText(/0:(30|29|28)/);
  await row(page, 'Fly').click(); // one more set on it
  await actionButton(page).click();
  await expect(timer(page)).toContainText(/1:(30|29)/);
});

test('the timer is on the notebook only, and runs on while you look at something else', async ({ page }) => {
  await addLine(page, { machine: 'Fly', kg: '20', reps: '10' });
  await openTab(page, 'stats');
  await expect(timer(page)).toBeHidden();
  await page.clock.fastForward('00:30');
  await expect(timer(page)).toBeHidden(); // it does not come back by itself on another screen
  await openTab(page, 'notebook');
  await expect(timer(page)).toBeVisible();
  await expect(timer(page)).toContainText(/1:00|0:5\d/);
  await openTab(page, 'settings');
  await page.clock.fastForward('02:00'); // it ends while you are away
  await openTab(page, 'notebook');
  await expect(timer(page)).toBeHidden();
  expect(await page.evaluate(() => localStorage.getItem('fitness-notebook.timer.v1'))).toBeNull(); // forgotten, not kept for later
});

test('a rest that ended while the app was closed is not there when it opens', RULES, async ({ page }) => {
  await addLine(page, { machine: 'Fly', kg: '20', reps: '10' });
  await page.clock.fastForward('10:00');
  await page.reload();
  await expect(page.locator('#lines .row').first()).toBeVisible();
  await expect(timer(page)).toBeHidden();
});

test('the timer goes the moment you tap it or leave the notebook, and is back the moment you return', RULES, async ({ page }) => {
  await addLine(page, { machine: 'Fly', kg: '20', reps: '10' });
  /** Taps something, and says whether the timer is away right after it, not only a moment later. */
  const awayAfter = (selector) => page.evaluate((what) => {
    /** @type {HTMLElement} */ (document.querySelector(what)).click();
    return /** @type {HTMLElement} */ (document.querySelector('#timerBtn')).hidden;
  }, selector);
  expect(await awayAfter('[data-tab="stats"]')).toBe(true);
  expect(await awayAfter('[data-tab="notebook"]')).toBe(false);
  expect(await awayAfter('#timerBtn')).toBe(true);
});

test('without a rest to show nothing runs: that would only cost battery', RULES, async ({ page }) => {
  await page.evaluate(() => {
    const seen = /** @type {any} */ (window).seen = { changes: 0 };
    new MutationObserver((list) => { seen.changes += list.length; })
      .observe(document.getElementById('timerBtn'), { attributes: true, childList: true, characterData: true, subtree: true });
  });
  /** How often the app touches the timer in three seconds. */
  const changes = async () => {
    const count = () => page.evaluate(() => /** @type {any} */ (window).seen.changes);
    const before = await count();
    await page.clock.runFor(3000);
    return (await count()) - before;
  };
  expect(await changes()).toBe(0);
  await addLine(page, { machine: 'Fly', kg: '20', reps: '10' });
  expect(await changes()).toBeGreaterThan(3);
  await timer(page).click();
  expect(await changes()).toBe(0);
  await addLine(page, { machine: 'Fly', kg: '20', reps: '10' });
  await page.clock.runFor(95_000); // over
  expect(await changes()).toBe(0);
});

test('switching the timer off stops the one that runs; another setting does not', RULES, async ({ page }) => {
  await addLine(page, { machine: 'Fly', kg: '20', reps: '10' });
  await openSettings(page);
  await page.getByRole('radio', { name: 'Large' }).click();
  await page.getByRole('radio', { name: '0.5 kg' }).click();
  await openTab(page, 'notebook');
  await expect(timer(page)).toBeVisible();
  await openSettings(page);
  await page.getByRole('switch', { name: 'after each set' }).click();
  await page.getByRole('switch', { name: 'after each set' }).click(); // and on again
  await backTo(page, 'notebook');
  await expect(timer(page)).toBeHidden();
});

test('a phone that was asleep shows the right time as soon as you look at it', RULES, async ({ page }) => {
  await addLine(page, { machine: 'Fly', kg: '20', reps: '10' });
  /** Turns the screen off or on: the app hears of it the way a browser says so. */
  const look = (hidden) => page.evaluate((h) => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => h });
    document.dispatchEvent(new Event('visibilitychange'));
  }, hidden);
  await look(true);
  const asleep = await timer(page).textContent();
  await page.clock.fastForward('00:40');
  expect(await timer(page).textContent()).toBe(asleep); // nobody is looking: it does not tick
  await look(false);
  await expect(timer(page)).toContainText(/0:(50|49|48)/);
  await page.clock.fastForward('00:10');
  await expect(timer(page)).toContainText(/0:(40|39|38)/); // and it ticks again
});
