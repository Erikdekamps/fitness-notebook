/**
 * A browser that is a few years old: what it does not have yet may be missed, but everything still works.
 * The tests run in new browsers, so what is new is taken away before the page loads.
 */
import { test, expect, RULES } from './fixtures.js';
import { actionButton, addLine, expectWheel, lastDay, mouseHoldAndDrag, openApp, openMachines, pick, row, sheet, startWith } from './app.js';

const wheel = (page, name) => page.getByRole('spinbutton', { name, exact: true });

const NOTEBOOK = {
  machines: [{ id: 'm-leg-press', name: 'Leg press' }, { id: 'm-leg-curl', name: 'Leg curl' }],
  plans: [{ id: 'p', name: 'Push', machineIds: ['m-leg-press', 'm-leg-curl'] }, { id: 'q', name: 'Pull', machineIds: ['m-leg-curl'] }],
  lines: [
    { id: 'd', type: 'date', date: '2026-11-20' },
    { id: 'a', type: 'machine', machineId: 'm-leg-curl', name: 'Leg curl', weight: 35, sets: 3, reps: 9 },
    { id: 'b', type: 'machine', machineId: 'm-leg-press', name: 'Leg press', weight: 80, sets: 3, reps: 12 },
    { id: 'c', type: 'text', text: 'Bike' },
  ],
};

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    delete (/** @type {any} */ (HTMLElement.prototype)).inert; // what is behind a panel can still get the focus
    Object.defineProperty(window, 'visualViewport', { configurable: true, value: undefined });
    Object.defineProperty(document, 'fonts', { configurable: true, value: undefined });
    Object.defineProperty(navigator, 'vibrate', { configurable: true, value: undefined });
    window.addEventListener('scrollend', (e) => e.stopImmediatePropagation(), true); // nobody hears that a wheel stopped
  });
  await startWith(page, NOTEBOOK);
  await openApp(page);
});

test('write lines, move one, remove one', RULES, async ({ page }) => {
  await addLine(page, { machine: 'Leg press', kg: '82.5' });
  await addLine(page, { text: 'done' });
  expect(await lastDay(page)).toEqual(['Leg curl', 'Leg press', 'Bike', 'Leg press', 'done']);
  await mouseHoldAndDrag(page, row(page, 'done'), row(page, 'Leg curl'));
  await expect.poll(() => lastDay(page)).toEqual(['done', 'Leg curl', 'Leg press', 'Bike', 'Leg press']);
  await row(page, 'Bike').focus();
  await page.keyboard.press('Delete');
  await expect.poll(() => lastDay(page)).toEqual(['done', 'Leg curl', 'Leg press', 'Leg press']);
});

test('a wheel that stops fills in the kg and reps of its machine, also when the browser does not say that it stopped', RULES, async ({ page }) => {
  await page.getByRole('button', { name: 'tap to add a line' }).click();
  await wheel(page, 'Machine').evaluate((el) => { el.scrollTop = [...el.querySelectorAll('.wheel-item')].findIndex((item) => item.textContent === 'Leg curl') * 36; }); // as a finger does
  await expectWheel(page, 'Machine', 'Leg curl');
  await expectWheel(page, 'Weight in kg', '35');
  await expectWheel(page, 'Reps', '9');

  // Safari may say late that a key scrolled the wheel, or not at all.
  await page.evaluate(() => document.querySelector('#sheetWheels .wheel').addEventListener('scroll', (e) => e.stopImmediatePropagation(), true));
  await wheel(page, 'Machine').evaluate((el) => { // by hand, for pick() would wait for the wheel
    const names = [...el.querySelectorAll('.wheel-item')].map((item) => item.textContent);
    for (let i = names.indexOf('Leg curl'); i < names.indexOf('Leg press'); i++) el.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true }));
  });
  await expectWheel(page, 'Machine', 'Leg press');
  await expectWheel(page, 'Weight in kg', '80');
  await expectWheel(page, 'Reps', '12');
});

test('a wheel says every number it passes, while it turns', RULES, async ({ page }) => {
  await page.getByRole('button', { name: 'tap to add a line' }).click();
  await expectWheel(page, 'Reps', '12');
  const passed = await wheel(page, 'Reps').evaluate(async (el) => {
    const numbers = [];
    const nextFrame = () => new Promise((resolve) => { requestAnimationFrame(resolve); });
    for (let i = 0; i < 4; i++) {
      const scrolled = new Promise((resolve) => { el.addEventListener('scroll', resolve, { once: true }); });
      el.scrollTop += 36;
      await scrolled;
      await nextFrame();
      numbers.push(el.getAttribute('aria-valuetext'), document.querySelector('#rowNext .nums').textContent);
    }
    return numbers;
  });
  expect(passed).toEqual(['13', '20 × 13 × 1', '14', '20 × 14 × 1', '15', '20 × 15 × 1', '16', '20 × 16 × 1']); // the line in pencil too
});

for (const [how, says] of /** @type {const} */ ([['a finger', true], ['the keys, and the browser does not say that it scrolls', false]])) {
  test(`a wheel turned by ${how}: the kg and reps come when it stops, not while it turns`, RULES, async ({ page }) => {
    await page.getByRole('button', { name: 'tap to add a line' }).click();
    await pick(page, 'Machine', 'Leg press');
    await expectWheel(page, 'Weight in kg', '80');
    if (!says) await page.evaluate(() => document.querySelector('#sheetWheels .wheel').addEventListener('scroll', (e) => e.stopImmediatePropagation(), true));
    await page.clock.pauseAt(new Date('2026-11-23T10:05:00')); // from here on the time of the app goes on when we say so
    for (let i = 0; i < 4; i++) {
      await wheel(page, 'Machine').evaluate(async (el, scrolls) => {
        const scrolled = new Promise((resolve) => { el.addEventListener('scroll', resolve, { once: true }); });
        if (!scrolls) { el.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true, cancelable: true })); return; }
        el.scrollTop -= 36;
        await scrolled;
      }, says);
      await page.clock.runFor(100); // the next item within 160 ms: it is still turning
      await expectWheel(page, 'Weight in kg', '80');
    }
    await page.clock.runFor(200);
    await expectWheel(page, 'Weight in kg', '20'); // a machine you never did
  });
}

test('what is behind a panel does nothing, also when it gets the focus or a tap', RULES, async ({ page }) => {
  await page.getByRole('button', { name: 'tap to add a line' }).click();
  await expect(sheet(page)).toHaveClass(/is-open/);
  const nothingHappened = async () => {
    await expect(page.locator('#sheetTitle')).toHaveText('Add a line'); // still the same panel
    expect(await lastDay(page)).toEqual(['Leg curl', 'Leg press', 'Bike']);
  };
  await row(page, 'Bike').focus();
  await page.keyboard.press('Alt+ArrowUp');
  await nothingHappened();
  await page.keyboard.press('Enter');
  await nothingHappened();
  await page.locator('#lines .row--date').focus();
  await page.keyboard.press('Enter');
  await nothingHappened();
  for (const part of ['#rowDate button', '#rowNext button', '#notebookFiller']) {
    await page.evaluate((what) => /** @type {HTMLElement | null} */ (document.querySelector(what))?.click(), part);
    await nothingHappened();
  }
  await page.keyboard.press('Escape');

  await page.locator('#lines .row--date').click(); // the same with a panel for a date
  await expect(page.locator('#sheetTitle')).toHaveText('Change the date');
  await row(page, 'Bike').focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('#sheetTitle')).toHaveText('Change the date');
  await page.keyboard.press('Escape');

  await openMachines(page);
  await page.getByRole('button', { name: 'tap here to add a plan' }).click();
  await page.locator('#planList .row').first().focus();
  await page.keyboard.press('Alt+ArrowDown');
  await expect(page.locator('#planList .name')).toHaveText(['Push', 'Pull']);
  await expect(actionButton(page)).toHaveText('Add plan');
  await page.keyboard.press('Escape');

  await page.locator('#planList .row').first().click();
  await page.getByRole('button', { name: 'tap here to add a machine' }).click();
  await page.locator('#planMachines .row').first().focus();
  await page.keyboard.press('Alt+ArrowDown');
  await expect(page.locator('#planMachines .name')).toHaveText(['Leg press', 'Leg curl']);
  await expect(actionButton(page)).toHaveText('Add to Push');
});
