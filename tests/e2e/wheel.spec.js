/** The picker wheels: besides the arrow keys, tap an item, or drag the wheel with the mouse or a finger. */
import { test, expect, RULES } from './fixtures.js';
import { finger, openApp, pick, sheet, stillness } from './app.js';

const reps = (page) => page.getByRole('spinbutton', { name: 'Reps', exact: true });
const item = (page, text) => reps(page).locator('.wheel-item').filter({ hasText: new RegExp(`^${text}$`) });

test.beforeEach(async ({ page }) => {
  await openApp(page);
  await page.getByRole('button', { name: 'tap to add a line' }).click();
  await expect(sheet(page)).toHaveClass(/is-open/);
  await expect(reps(page)).toHaveAttribute('aria-valuetext', '12');
  await stillness(page); // the panel has slid up: the wheels are where they stay
});

test('tap an item on a wheel to pick it; the line in pencil goes along', async ({ page }) => {
  await item(page, '13').click();
  await expect(reps(page)).toHaveAttribute('aria-valuetext', '13');
  await expect(page.locator('#rowNext .nums')).toHaveText('20 × 13 × 1');
  await item(page, '11').click();
  await expect(reps(page)).toHaveAttribute('aria-valuetext', '11');
  await expect(page.locator('#rowNext .nums')).toHaveText('20 × 11 × 1');
});

test('a wheel that turns says every number it passes', async ({ page }) => {
  await reps(page).evaluate((el) => {
    const passed = /** @type {any} */ (window).passed = [];
    new MutationObserver(() => passed.push(el.getAttribute('aria-valuetext'))).observe(el, { attributeFilter: ['aria-valuetext'] });
  });
  await item(page, '14').click(); // it glides there, past 13
  await expect(reps(page)).toHaveAttribute('aria-valuetext', '14');
  expect(await page.evaluate(() => /** @type {any} */ (window).passed)).toEqual(['13', '14']);
});

test('a tap on the empty part of a wheel, before its first or after its last, does nothing', async ({ page }) => {
  await reps(page).focus();
  for (const [key, last, dy] of /** @type {const} */ ([['Home', '1', -60], ['End', '50', 60]])) {
    await page.keyboard.press(key);
    await expect(reps(page)).toHaveAttribute('aria-valuetext', last);
    const { x, y, width, height } = await reps(page).boundingBox();
    await page.mouse.click(x + width / 2, y + height / 2 + dy);
    await page.waitForTimeout(300);
    await expect(reps(page)).toHaveAttribute('aria-valuetext', last);
  }
});

test('a phone that bounces at the ends of a wheel stays on the first or the last item', RULES, async ({ page }) => {
  /** Says that the wheel stands past its end for a moment, as an iPhone does. */
  const bounce = (top) => reps(page).evaluate((el, value) => {
    Object.defineProperty(el, 'scrollTop', { configurable: true, get: () => value, set: () => {} });
    el.dispatchEvent(new Event('scroll'));
  }, top);
  await bounce(49 * 36 + 60); // 50 reps, and almost two items on
  await expect(reps(page)).toHaveAttribute('aria-valuetext', '50');
  await expect(page.locator('#rowNext .nums')).toHaveText('20 × 50 × 1');
  await bounce(-60);
  await expect(reps(page)).toHaveAttribute('aria-valuetext', '1');
  await expect(page.locator('#rowNext .nums')).toHaveText('20 × 1 × 1');
});

test('names stand on the left of their wheel, under each other; numbers in the middle', async ({ page }) => {
  /** Where the words of the items around the picked one start, and where their middle is, from the left of the wheel. */
  const places = (name) => page.getByRole('spinbutton', { name, exact: true }).evaluate((el) => {
    const left = el.getBoundingClientRect().left;
    const around = [...el.querySelectorAll('.wheel-item')].filter((node) => /** @type {HTMLElement} */ (node).style.transform);
    return around.map((node) => {
      const words = document.createRange();
      words.selectNodeContents(node);
      const box = words.getBoundingClientRect();
      return { start: Math.round(box.left - left), middle: Math.round(box.left + box.width / 2 - left), wheel: Math.round(el.clientWidth / 2) };
    });
  });
  const names = await places('Machine');
  expect(new Set(names.map(({ middle }) => middle)).size).toBeGreaterThan(1); // some names are longer than others…
  expect(Math.max(...names.map(({ start }) => start))).toBeLessThan(24); // …and all start on the left
  for (const { middle, wheel } of await places('Reps')) expect(Math.abs(middle - wheel)).toBeLessThanOrEqual(1);
});

test.describe('with a mouse', () => {
  test.skip(({ isMobile }) => isMobile, 'a finger scrolls the wheel itself');

  test('drag a wheel up to turn it; letting go on an item does not also tap it', async ({ page }) => {
    const box = await reps(page).boundingBox();
    const x = box.x + box.width / 2;
    const y = box.y + box.height / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x, y - 72, { steps: 6 }); // two items of 36 px
    await expect(reps(page)).toHaveClass(/is-dragging/);
    await page.mouse.up();
    await expect(reps(page)).not.toHaveClass(/is-dragging/);
    await expect(reps(page)).toHaveAttribute('aria-valuetext', '14');
    await page.waitForTimeout(300); // a tap on the item under the mouse would have turned it on
    await expect(reps(page)).toHaveAttribute('aria-valuetext', '14');
  });

  test('a hand that trembles 3 px still taps; from 4 px on it drags', async ({ page }) => {
    const press = async (text, dy) => {
      const { x, y, width, height } = await item(page, text).boundingBox();
      await page.mouse.move(x + width / 2, y + height / 2);
      await page.mouse.down();
      await page.mouse.move(x + width / 2, y + height / 2 + dy);
      await page.mouse.up();
      await page.waitForTimeout(400);
    };
    await press('14', 3);
    await expect(reps(page)).toHaveAttribute('aria-valuetext', '14');
    await press('16', 4); // too short a drag to turn it, and no tap
    await expect(reps(page)).toHaveAttribute('aria-valuetext', '14');
    await item(page, '15').click(); // the next tap is a tap again
    await expect(reps(page)).toHaveAttribute('aria-valuetext', '15');
  });

  test('the machine wheel turned a little and let go snaps back: the kg you picked stays', async ({ page }) => {
    await pick(page, 'Weight in kg', '27.5');
    const machine = await page.getByRole('spinbutton', { name: 'Machine', exact: true }).boundingBox();
    const [x, y] = [machine.x + machine.width / 2, machine.y + machine.height / 2];
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x, y - 12, { steps: 3 });
    await page.mouse.up();
    await page.waitForTimeout(500);
    await expect(page.getByRole('spinbutton', { name: 'Weight in kg', exact: true })).toHaveAttribute('aria-valuetext', '27.5');
  });

  test('a press on the edge of a wheel that lets go on the one next to it is for neither', async ({ page }) => {
    const { x, y, height } = await reps(page).boundingBox();
    await page.mouse.move(x - 1, y + height / 2 + 36); // the last pixel of the kg wheel, on the item under the picked one
    await page.mouse.down();
    await page.mouse.move(x + 1, y + height / 2 + 36);
    await page.mouse.up();
    await page.waitForTimeout(300);
    await expect(page.locator('#rowNext .nums')).toHaveText('20 × 12 × 1');
  });

  test('a press without a drag changes nothing', async ({ page }) => {
    const box = await reps(page).boundingBox();
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2); // the middle item: the picked one
    await expect(reps(page)).toHaveAttribute('aria-valuetext', '12');
  });
});

test.describe('with a finger', () => {
  test.skip(({ isMobile, browserName }) => !isMobile || browserName !== 'chromium', 'only Chromium gets real touch events, which scroll the wheel');

  test('drag a wheel up to turn it; the line in pencil follows', async ({ page }) => {
    const box = await reps(page).boundingBox();
    const x = box.x + box.width / 2;
    const y = box.y + box.height / 2;
    const touch = await finger(page);
    await touch.down(x, y);
    await expect(reps(page)).not.toHaveClass(/is-dragging/); // the phone turns the wheel, not the app
    for (let i = 1; i <= 12; i++) {
      await touch.move(x, y - i * 6); // 72 px: two items of 36 px
      await page.waitForTimeout(16);
    }
    await page.waitForTimeout(200); // hold still before letting go, so the wheel does not fly on
    await touch.up();
    await expect(reps(page)).toHaveAttribute('aria-valuetext', '14');
    await expect(page.locator('#rowNext .nums')).toHaveText('20 × 14 × 1');
  });

  test('tap an item to pick it', async ({ page }) => {
    const box = await item(page, '13').boundingBox();
    const touch = await finger(page);
    await touch.down(box.x + box.width / 2, box.y + box.height / 2);
    await touch.up();
    await expect(reps(page)).toHaveAttribute('aria-valuetext', '13');
  });
});
