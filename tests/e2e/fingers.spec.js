/** What a finger or a mouse does besides a tap: the moments in the middle of a swipe or a drag, and the ones that are neither. */
import { test, expect, RULES } from './fixtures.js';
import { EXAMPLE_LAST_DAY, HOLD_MS, finger, lastDay, openApp, openMachines, pick, row, sheet, startWith, stillness, swipe } from './app.js';

const THREE = {
  machines: [{ id: 'a', name: 'Aap' }, { id: 'b', name: 'Noot' }, { id: 'c', name: 'Mies' }],
  plans: [{ id: 'p', name: 'Plan', machineIds: ['a', 'b', 'c'] }, { id: 'one', name: 'Een', machineIds: ['a'] }],
  lines: [{ id: 'd', type: 'date', date: '2026-11-20' }, { id: '1', type: 'text', text: 'one' }, { id: '2', type: 'text', text: 'two' }, { id: '3', type: 'text', text: 'three' }],
};

const box = (locator) => locator.boundingBox();
const shift = (locator) => locator.evaluate((el) => new DOMMatrix(getComputedStyle(el).transform).m42);
const slid = (page, text) => row(page, text).locator('.row-content').evaluate((el) => new DOMMatrix(getComputedStyle(el).transform).m41);

/** Whether a line slides to where it is, instead of being there at once. */
const glides = (page, text) => row(page, text).locator('.row-content').evaluate((el) => el.classList.contains('is-animating'));

/** Presses the mouse on a row, in its middle. Returns that place. */
async function press(page, target, options) {
  const { x, y, width, height } = await box(target);
  const place = { x: x + width / 2, y: y + height / 2 };
  await page.mouse.move(place.x, place.y);
  await page.mouse.down(options);
  return place;
}

/* ---- Swiping a line ---- */

test('a line follows the finger; past 55% it is armed, back before it is not, and lets go of nothing', async ({ page }) => {
  await page.setViewportSize({ width: 480, height: 700 }); // 55% of it is 264 px
  await openApp(page);
  const line = row(page, 'Leg press');
  const { x, y } = await press(page, line);
  await page.mouse.move(x - 7, y);
  expect(await slid(page, 'Leg press')).toBe(0); // nobody holds quite still
  await page.mouse.move(x - 40, y);
  expect(await slid(page, 'Leg press')).toBe(-40);
  expect(await glides(page, 'Leg press')).toBe(false); // it is where the finger is, not on its way there
  await page.mouse.move(x - 264, y);
  await expect(line).not.toHaveClass(/is-armed/);
  await page.mouse.move(x - 265, y);
  await expect(line).toHaveClass(/is-armed/); // let go now, and it is gone
  await page.mouse.move(x - 20, y, { steps: 4 });
  await expect(line).not.toHaveClass(/is-armed/);
  await page.mouse.move(x + 60, y, { steps: 4 });
  expect(await slid(page, 'Leg press')).toBe(0); // a line never goes to the right
  await page.mouse.up();
  expect(await glides(page, 'Leg press')).toBe(true); // let go: it glides back
  await stillness(page);
  expect(await lastDay(page)).toEqual(EXAMPLE_LAST_DAY);
  await expect(sheet(page)).not.toHaveClass(/is-open/); // nor was it a tap
});

test('a swipe goes on when the finger leaves the line', async ({ page }) => {
  await openApp(page);
  const { x, y } = await press(page, row(page, 'Leg press'));
  await page.mouse.move(x - 30, y, { steps: 3 });
  await page.mouse.move(x - 120, y - 90, { steps: 5 }); // over another line by now
  expect(await slid(page, 'Leg press')).toBe(-120);
  await page.mouse.up();
  expect(await glides(page, 'Leg press')).toBe(true);
  await stillness(page);
  expect(await slid(page, 'Leg press')).toBe(-116); // open on Delete
  expect((await box(row(page, 'Leg press').locator('.row-delete'))).width).toBe(96); // the whole button, up to where the ruled lines end
});

test('an open line goes on from where it is when you drag it again; let go near its place and it closes', async ({ page, isMobile }) => {
  await openApp(page);
  await swipe(page, row(page, 'Leg press'), -110, { touch: isMobile });
  await expect.poll(() => slid(page, 'Leg press')).toBe(-116);
  await stillness(page);
  const { x, y, height } = await box(row(page, 'Leg press'));
  await page.mouse.move(x + 60, y + height / 2);
  await page.mouse.down();
  await page.mouse.move(x + 40, y + height / 2);
  expect(await slid(page, 'Leg press')).toBe(-136);
  await page.mouse.move(x + 150, y + height / 2);
  expect(await slid(page, 'Leg press')).toBe(-26);
  await page.mouse.up();
  await expect.poll(() => slid(page, 'Leg press')).toBe(0);
  await row(page, 'Seated row').click(); // nothing is open any more, so this is a tap like any other
  await expect(sheet(page)).toHaveClass(/is-open/);
});

test('Delete is a button: a press on it slides nothing and picks nothing up', async ({ page, isMobile }) => {
  await openApp(page);
  const line = row(page, 'Leg press');
  await swipe(page, line, -110, { touch: isMobile });
  await expect.poll(() => slid(page, 'Leg press')).toBe(-116);
  await stillness(page);
  const { x, y } = await press(page, line.locator('.row-delete'));
  await page.waitForTimeout(HOLD_MS);
  await expect(line).not.toHaveClass(/is-moving/);
  await page.mouse.move(x - 30, y);
  expect(await slid(page, 'Leg press')).toBe(-116);
  await page.mouse.up();
  await expect.poll(() => lastDay(page)).not.toContain('Leg press'); // and it does its job
});

test('a press on the empty line between two days is for no line', RULES, async ({ page }) => {
  await openApp(page);
  const { x, y } = await press(page, page.locator('#lines .blank').last());
  await page.waitForTimeout(HOLD_MS);
  await page.mouse.move(x - 60, y);
  await page.mouse.up();
  await expect(page.locator('#lines .is-moving, #lines .is-armed')).toHaveCount(0);
  await expect(sheet(page)).not.toHaveClass(/is-open/);
});

test('tap a line that is open: it only closes', async ({ page, isMobile }) => {
  await openApp(page);
  await swipe(page, row(page, 'Leg press'), -110, { touch: isMobile });
  await expect.poll(() => slid(page, 'Leg press')).toBe(-116);
  const { x, y, height } = await box(row(page, 'Leg press'));
  await page.mouse.click(x + 60, y + height / 2);
  expect(await glides(page, 'Leg press')).toBe(true);
  await expect.poll(() => slid(page, 'Leg press')).toBe(0);
  await expect(sheet(page)).not.toHaveClass(/is-open/);
  await row(page, 'Leg press').click(); // closed: now a tap opens it
  await expect(sheet(page)).toHaveClass(/is-open/);
});

test('a phone that takes the finger away in the middle of a swipe or a drag: everything goes back', async ({ page }) => {
  await openApp(page);
  /** What a browser sends when it needs the finger for something else, such as a call that comes in. */
  const cancel = (line) => line.evaluate((el) => el.dispatchEvent(new PointerEvent('pointercancel', { bubbles: true, pointerId: 1, pointerType: 'mouse' })));
  const line = row(page, 'Leg press');
  const { x, y } = await press(page, line);
  await page.mouse.move(x - 200, y, { steps: 5 });
  await cancel(line);
  expect(await glides(page, 'Leg press')).toBe(true);
  await expect.poll(() => slid(page, 'Leg press')).toBe(0);
  await page.mouse.up();
  await expect(sheet(page)).not.toHaveClass(/is-open/);

  await press(page, line);
  await expect(line).toHaveClass(/is-moving/);
  await page.mouse.move(x, y + 60, { steps: 5 });
  await cancel(line);
  await expect(page.locator('#lines .row.is-moving')).toHaveCount(0);
  await page.mouse.up();
  await page.keyboard.press('Escape'); // in case letting go counted as a tap
  expect(await lastDay(page)).toEqual(EXAMPLE_LAST_DAY);
});

test('while a line slides away it cannot be tapped or removed again', async ({ page }) => {
  await openApp(page);
  const removed = page.locator('#lines .row.is-removing');
  await row(page, 'Leg press').focus();
  await page.keyboard.press('Delete');
  await page.keyboard.press('Delete');
  await removed.click({ force: true, timeout: 150 }).catch(() => {}); // it may be gone already
  await expect.poll(() => lastDay(page)).toEqual(EXAMPLE_LAST_DAY.filter((name) => name !== 'Leg press'));
  await expect(sheet(page)).not.toHaveClass(/is-open/);
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect.poll(() => lastDay(page)).toEqual(EXAMPLE_LAST_DAY); // there once, not twice
});

test('a removed line slides off to the left, still red, and then the lines close up', RULES, async ({ page }) => {
  await openApp(page);
  const line = row(page, 'Leg press');
  const { width, height } = await box(line);
  await line.evaluate((el) => {
    const heights = /** @type {any} */ (window).heights = [];
    new MutationObserver((list) => heights.push(...list.map((change) => change.oldValue))).observe(el, { attributeFilter: ['style'], attributeOldValue: true });
  });
  await page.clock.pauseAt(new Date('2026-11-23T10:05:00')); // from here on the time of the app goes on when we say so
  const { x, y } = await press(page, line);
  await page.mouse.move(x - width * 0.45, y);
  await page.mouse.up();
  const look = () => line.evaluate((el) => ({ armed: el.classList.contains('is-armed'), left: /** @type {HTMLElement} */ (el.querySelector('.row-content')).style.transform, height: el.style.height }));
  expect(await look()).toEqual({ armed: false, left: 'translateX(-116px)', height: '' }); // not far enough: only open

  await line.focus();
  await page.keyboard.press('Delete');
  expect(await look()).toEqual({ armed: false, left: `translateX(-${width}px)`, height: '' });
  expect(await glides(page, 'Leg press')).toBe(true);
  const place = await box(line);
  await page.mouse.move(place.x + 5, place.y + 20); // on the line itself, beside its Delete button
  await page.mouse.down();
  await page.mouse.move(place.x + 60, place.y + 20);
  await page.mouse.up();
  expect((await look()).left).toBe(`translateX(-${width}px)`); // it is on its way: no finger holds it back
  await page.clock.runFor(200);
  expect((await look()).height).toBe('0px');
  expect(await page.evaluate(() => /** @type {any} */ (window).heights)).toContain(`height: ${height}px;`); // it folds from its own height, so it does not jump
  expect(await lastDay(page)).toContain('Leg press');
  await page.clock.runFor(180);
  expect(await lastDay(page)).not.toContain('Leg press');
});

test('swiped far, a line goes at once, and stays red while it does', RULES, async ({ page }) => {
  await page.setViewportSize({ width: 480, height: 700 });
  await openApp(page);
  const line = row(page, 'Leg press');
  await page.clock.pauseAt(new Date('2026-11-23T10:05:00'));
  const { x, y, height } = await box(line);
  await page.mouse.move(x + 400, y + height / 2);
  await page.mouse.down();
  await page.mouse.move(x + 120, y + height / 2);
  await page.mouse.up();
  await expect(line).toHaveClass(/is-removing/);
  await expect(line).toHaveClass(/is-armed/);
  await page.clock.runFor(400);
  expect(await lastDay(page)).not.toContain('Leg press');
});

/* ---- Holding and dragging ---- */

test('while a line is dragged the others make room, and it stops at the ends of its day', async ({ page }) => {
  await startWith(page, THREE);
  await openApp(page);
  const [one, two, three] = ['one', 'two', 'three'].map((text) => row(page, text));
  const { x, y } = await press(page, three);
  await expect(three).toHaveClass(/is-moving/);
  await page.mouse.move(x, y - 50, { steps: 4 });
  expect(await shift(three)).toBe(-50);
  await expect.poll(() => shift(two)).toBe(44); // one line down
  expect(await shift(one)).toBe(0);
  await page.mouse.move(x, y - 400, { steps: 6 });
  expect(await shift(three)).toBe(-88); // the top of the day, not over the date
  await expect.poll(() => shift(one)).toBe(44);
  await page.mouse.move(x, y + 300, { steps: 6 });
  expect(await shift(three)).toBe(0); // it was the last line already
  await expect.poll(async () => [await shift(one), await shift(two)]).toEqual([0, 0]);
  await page.mouse.up();
  expect(await lastDay(page)).toEqual(['one', 'two', 'three']);
});

test('a line that is picked up only goes up and down, never sideways', async ({ page }) => {
  await startWith(page, THREE);
  await openApp(page);
  const { x, y } = await press(page, row(page, 'three'));
  await expect(row(page, 'three')).toHaveClass(/is-moving/);
  await page.mouse.move(x - 120, y - 30, { steps: 5 });
  expect(await slid(page, 'three')).toBe(0);
  expect(await shift(row(page, 'three'))).toBe(-30);
  await page.mouse.move(x - 120, y - 50);
  await page.mouse.up();
  await expect.poll(() => lastDay(page)).toEqual(['one', 'three', 'two']);
});

test('the other mouse buttons neither swipe, nor pick up, nor turn a wheel', async ({ page, isMobile }) => {
  test.skip(isMobile, 'a mouse');
  await openApp(page);
  const line = row(page, 'Leg press');
  for (const button of /** @type {('right' | 'middle')[]} */ (['right', 'middle'])) {
    const { x, y } = await press(page, line, { button });
    await page.mouse.move(x - 150, y, { steps: 4 });
    expect(await slid(page, 'Leg press')).toBe(0);
    await page.waitForTimeout(HOLD_MS);
    await expect(line).not.toHaveClass(/is-moving/);
    await page.mouse.up({ button });
  }
  expect(await lastDay(page)).toEqual(EXAMPLE_LAST_DAY);
  await page.getByRole('button', { name: 'tap to add a line' }).click();
  await stillness(page);
  const reps = page.getByRole('spinbutton', { name: 'Reps', exact: true });
  const { x, y } = await press(page, reps, { button: 'right' });
  await page.mouse.move(x, y - 72, { steps: 4 });
  await page.mouse.up({ button: 'right' });
  await expect(reps).toHaveAttribute('aria-valuetext', '12');
});

test('a hold that moves a little still picks the line up; one that moves more does not', async ({ page }) => {
  await startWith(page, THREE);
  await openApp(page);
  const line = row(page, 'two');
  const { x, y } = await press(page, line);
  await page.mouse.move(x, y + 8); // nobody holds quite still
  await expect(line).toHaveClass(/is-moving/);
  await page.mouse.up();
  await expect(line).not.toHaveClass(/is-moving/);
  await expect(sheet(page)).not.toHaveClass(/is-open/); // put down again is not a tap

  await press(page, line);
  await page.mouse.move(x, y + 20);
  await page.waitForTimeout(HOLD_MS);
  await expect(line).not.toHaveClass(/is-moving/);
  await page.mouse.up();
  await page.keyboard.press('Escape');
  expect(await lastDay(page)).toEqual(['one', 'two', 'three']);
});

test('a plan with one machine: nowhere to drag it to, so a long press picks nothing up', async ({ page }) => {
  await startWith(page, THREE);
  await openApp(page);
  await openMachines(page);
  await expect(page.locator('#planList .row')).toContainText(['3 machines', '1 machine']);
  await page.locator('#planList .row').last().click();
  const only = page.locator('#planMachines .row');
  await expect(only).toHaveCount(1);
  await press(page, only);
  await page.waitForTimeout(HOLD_MS);
  await expect(only).not.toHaveClass(/is-moving/);
  await page.mouse.up();
});

test('a finger straight up over a line scrolls; it is no swipe and no drag', async ({ page, isMobile, browserName }) => {
  test.skip(!isMobile || browserName !== 'chromium', 'only Chromium gets real touch events, which scroll the page');
  await openApp(page);
  const before = await page.evaluate(() => window.scrollY);
  const { x, y, width } = await box(row(page, 'Leg press'));
  const touch = await finger(page);
  await touch.down(x + width / 2, y + 10);
  for (let i = 1; i <= 8; i++) await touch.move(x + width / 2 - i, y + 10 + i * 15);
  expect(await slid(page, 'Leg press')).toBe(0);
  await touch.up();
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeLessThan(before);
  expect(await lastDay(page)).toEqual(EXAMPLE_LAST_DAY);
});

test.describe('two fingers at once', () => {
  test.skip(({ isMobile, browserName }) => !isMobile || browserName !== 'chromium', 'only Chromium gets real touch events');

  /** Two fingers: `send(type, ...fingers)`, a finger being [number, x, y]. With touchEnd: the fingers that go. */
  async function fingers(page) {
    await startWith(page, THREE);
    await openApp(page);
    const cdp = await page.context().newCDPSession(page);
    const middle = async (text) => { const { x, y, width, height } = await box(row(page, text)); return [x + width / 2, y + height / 2]; };
    return {
      send: (type, ...points) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points.map(([id, x, y]) => ({ id, x, y })) }),
      middle,
    };
  }

  test('only the finger that picked a line up moves it, and lets it go', async ({ page }) => {
    const { send, middle } = await fingers(page);
    const [x, low] = await middle('three');
    const [, top] = await middle('one');
    const line = row(page, 'three');
    await send('touchStart', [1, x, low]);
    await expect(line).toHaveClass(/is-moving/);

    await send('touchStart', [1, x, low], [2, x, top]);
    await page.waitForTimeout(HOLD_MS + 100);
    await expect(page.locator('#lines .row.is-moving')).toHaveCount(1); // the second finger picks up nothing
    await send('touchMove', [1, x, low], [2, x, top + 60]);
    expect(await shift(line)).toBe(0);
    await send('touchMove', [1, x, low - 50], [2, x, top + 60]);
    expect(await shift(line)).toBe(-50);
    await send('touchEnd', [2, x, top + 60]);
    await expect(line).toHaveClass(/is-moving/);
    await send('touchEnd', [1, x, low - 50]);
    await expect.poll(() => lastDay(page)).toEqual(['one', 'three', 'two']);
    await expect(sheet(page)).not.toHaveClass(/is-open/);
  });

  test('while one finger goes, the other still swipes its line', async ({ page }) => {
    const { send, middle } = await fingers(page);
    const [x, low] = await middle('three');
    const [, top] = await middle('one');
    await send('touchStart', [1, x, top]);
    await send('touchStart', [1, x, top], [2, x, low]);
    await send('touchMove', [1, x - 15, top], [2, x, low]);
    await page.waitForTimeout(100);
    expect([await slid(page, 'one'), await slid(page, 'three')]).toEqual([0, 0]); // the last finger down is the one that counts
    await send('touchEnd', [1, x - 15, top]);
    for (let i = 1; i <= 6; i++) await send('touchMove', [2, x - i * 15, low]);
    await expect.poll(() => slid(page, 'three')).toBe(-90);
    await send('touchEnd', [2, x - 90, low]);
    await expect.poll(() => slid(page, 'three')).toBe(-116);
  });

  test('while one finger trembles, or goes, the other still picks up its line', async ({ page }) => {
    const { send, middle } = await fingers(page);
    const [x, low] = await middle('three');
    const [, top] = await middle('one');
    const line = row(page, 'three');
    await send('touchStart', [1, x, top]);
    await send('touchStart', [1, x, top], [2, x, low]);
    await send('touchMove', [1, x, top + 1], [2, x, low]);
    await send('touchEnd', [1, x, top + 1]);
    await expect(line).toHaveClass(/is-moving/);
    await send('touchEnd', [2, x, low]);
    await expect(line).not.toHaveClass(/is-moving/);
  });
});

test('a tap is only a tap: the line is not picked up after the finger is gone', RULES, async ({ page }) => {
  await openApp(page);
  await row(page, 'Leg press').click();
  await page.keyboard.press('Escape');
  await page.waitForTimeout(HOLD_MS + 200);
  await expect(page.locator('.is-moving')).toHaveCount(0);
  await expect(page.locator('body')).not.toHaveClass(/is-dragging/);
});

test('a phone that can buzz does so when it picks a line up', RULES, async ({ page }) => {
  await page.addInitScript(() => {
    const buzzes = /** @type {any} */ (window).buzzes = [];
    navigator.vibrate = (ms) => { buzzes.push(ms); return true; };
  });
  await openApp(page);
  await press(page, row(page, 'Leg press'));
  await expect(row(page, 'Leg press')).toHaveClass(/is-moving/);
  await page.mouse.up();
  expect(await page.evaluate(() => /** @type {any} */ (window).buzzes)).toEqual([10]);
});

/* ---- Wheels ---- */

test('a mouse wheel or trackpad turns a wheel; it stops on a number, and the line in pencil follows', async ({ page, isMobile }) => {
  test.skip(isMobile, 'a phone has no mouse wheel');
  await openApp(page);
  await page.getByRole('button', { name: 'tap to add a line' }).click();
  await stillness(page);
  const reps = page.getByRole('spinbutton', { name: 'Reps', exact: true });
  const { x, y, width, height } = await box(reps);
  await page.mouse.move(x + width / 2, y + height / 2);
  await page.mouse.wheel(0, 110); // three numbers further, and a bit
  await expect(reps).toHaveAttribute('aria-valuetext', '15');
  await expect.poll(() => reps.evaluate((el) => el.scrollTop % 36)).toBe(0);
  await expect(page.locator('#rowNext .nums')).toHaveText('20 × 15 × 1');
});

test('drag a wheel past its end: it stays on the last number', async ({ page, isMobile }) => {
  test.skip(isMobile, 'a finger scrolls the wheel itself');
  await openApp(page);
  await page.getByRole('button', { name: 'tap to add a line' }).click();
  await stillness(page);
  await pick(page, 'Reps', '2');
  const reps = page.getByRole('spinbutton', { name: 'Reps', exact: true });
  const { x, y } = await press(page, reps);
  await page.mouse.move(x, y + 200, { steps: 8 });
  await page.mouse.up();
  await expect(reps).toHaveAttribute('aria-valuetext', '1');
  await expect(page.locator('#rowNext .nums')).toHaveText('20 × 1 × 1');
});

test('the picked number is the biggest and the clearest; further away they fade', RULES, async ({ page }) => {
  await openApp(page);
  await page.getByRole('button', { name: 'tap to add a line' }).click();
  const look = () => page.getByRole('spinbutton', { name: 'Reps', exact: true }).locator('.wheel-item').evaluateAll((items) =>
    items.map((el) => { const style = getComputedStyle(el); return { text: el.textContent, size: new DOMMatrix(style.transform).a, opacity: Number(style.opacity), current: el.matches('.is-current') }; }));
  const around = (all, middle) => all.filter(({ text }) => Math.abs(Number(text) - middle) <= 2).map(({ size, opacity }) => [Number(size.toFixed(2)), Number(opacity.toFixed(2))]);
  const faded = [[0.84, 0.52], [0.92, 0.76], [1, 1], [0.92, 0.76], [0.84, 0.52]];
  let all = await look();
  expect(around(all, 12)).toEqual(faded);
  expect(all.filter((item) => item.current).map((item) => item.text)).toEqual(['12']);
  await pick(page, 'Reps', '40'); // far away: the ones from before are as they were
  all = await look();
  expect(around(all, 40)).toEqual(faded);
  expect(all.filter((item) => item.current).map((item) => item.text)).toEqual(['40']);
  expect(all[11]).toEqual({ text: '12', size: 1, opacity: 1, current: false });
});
