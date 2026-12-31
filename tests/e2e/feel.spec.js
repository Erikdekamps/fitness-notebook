/**
 * How it feels: what the styles do under a real finger on a real phone, and while something moves. No picture shows that
 * (tests/screens/), and no browser in a test has a real finger. So these tests look at the styles themselves.
 */
import { test, expect, RULES } from './fixtures.js';
import { actionButton, openApp, openMachines, sheet } from './app.js';

/** The styles of the first `selector`: as it is, with a class on it for a moment, or of what the CSS draws before or after it. */
const styles = (page, selector, names, { state = '', pseudo = '' } = {}) =>
  page.locator(selector).first().evaluate((el, [names, state, pseudo]) => {
    if (state) el.classList.add(state);
    const all = getComputedStyle(el, pseudo || null);
    const found = Object.fromEntries(names.map((name) => [name, all.getPropertyValue(name)]));
    if (state) el.classList.remove(state);
    return found;
  }, /** @type {[string[], string, string]} */ ([names, state, pseudo]));

async function expectStyles(page, what, selector, wanted, options) {
  expect(await styles(page, selector, Object.keys(wanted), options), what).toEqual(wanted);
}

test.beforeEach(async ({ page }) => {
  await openApp(page);
});

test('a finger: what it does on a line, a button and a wheel, and never does to the page behind a panel', RULES, async ({ page }) => {
  await page.getByRole('button', { name: 'tap to add a line' }).click();
  await expect(sheet(page)).toHaveClass(/is-open/);
  await expectStyles(page, 'two quick taps do not zoom in', 'button', { 'touch-action': 'manipulation' });
  await expectStyles(page, 'a tap leaves no grey flash', 'body', { '-webkit-tap-highlight-color': 'rgba(0, 0, 0, 0)' });
  await expectStyles(page, 'a line goes sideways with the finger, the page goes up and down, and holding a line selects no words', '#lines .row', { 'touch-action': 'pan-y', 'user-select': 'none' });
  await expectStyles(page, 'a wheel turns up and down, and takes nothing else along', '.wheel', { 'touch-action': 'pan-y', 'overscroll-behavior-y': 'contain' });
  await expectStyles(page, 'it always stops on an item', '.wheel', { 'scroll-snap-type': 'y mandatory' });
  await expectStyles(page, 'and that item is in the middle', '.wheel-item', { 'scroll-snap-align': 'center' });
  await expectStyles(page, 'the paper behind the panel stays where it is', '#backdrop', { 'touch-action': 'none', position: 'fixed', top: '0px', left: '0px' });
  await expectStyles(page, 'also when you scroll in the panel', '#sheet', { 'overscroll-behavior-y': 'contain' });
});

test('a tap goes through what is only drawn: the ruled lines, a soft edge, the band over the wheels', RULES, async ({ page }) => {
  await page.getByRole('button', { name: 'tap to add a line' }).click();
  await expect(sheet(page)).toHaveClass(/is-open/);
  const through = { 'pointer-events': 'none' };
  await expectStyles(page, 'the band over the wheels', '.wheels-band', through);
  await expectStyles(page, 'the ruled lines', '#notebook .page', through, { pseudo: '::before' });
  await expectStyles(page, 'the edge under the tabs', '.topbar', through, { pseudo: '::after' });
  await expectStyles(page, 'the edge under a title', '.title-row', through, { pseudo: '::after' });
});

test('a mouse: a hand where it can drag, and a wheel follows it without stopping on every item', RULES, async ({ page }) => {
  await page.getByRole('button', { name: 'tap to add a line' }).click();
  await expect(sheet(page)).toHaveClass(/is-open/);
  await expectStyles(page, 'on a wheel', '.wheel', { cursor: 'grab', 'scrollbar-width': 'none' });
  await expectStyles(page, 'while it drags the wheel', '.wheel', { cursor: 'grabbing', 'scroll-snap-type': 'none' }, { state: 'is-dragging' });
  await expectStyles(page, 'while it drags a line', 'body', { cursor: 'grabbing' }, { state: 'is-dragging' });
  // The big button shows that it is pressed.
  expect((await styles(page, '#sheetAction', ['opacity'])).opacity).toBe('1');
  await actionButton(page).hover();
  await page.mouse.down();
  expect(Number((await styles(page, '#sheetAction', ['opacity'])).opacity)).toBeLessThan(1);
  await page.mouse.move(5, 5);
  await page.mouse.up();
});

/** How long each style of an element takes to change, and what it waits for first, in seconds: { transform: [0.3, 0] }. */
async function changes(page, selector, state) {
  const found = await styles(page, selector, ['transition-property', 'transition-duration', 'transition-delay'], { state });
  const [names, times, waits] = Object.values(found).map((value) => value.split(', '));
  return Object.fromEntries(names.map((name, i) => [name, [parseFloat(times[i]), parseFloat(waits[i])]]));
}

test('what comes, goes or moves glides: a moment, not a jump and not a wait', RULES, async ({ page }) => {
  await openMachines(page); // plans and machines, for a name that shakes
  for (const [what, selector, state, style] of [
    ['a line you let go of', '#lines .row-content', 'is-animating', 'transform'],
    ['its Delete button', '#lines .row-delete', 'is-animating', 'width'],
    ['the room a deleted line leaves', '#lines .row', 'is-collapsing', 'height'],
    ['a line that steps aside', '#lines .row', 'is-shifting', 'transform'],
    ['a panel that opens', '#sheet', 'is-open', 'transform'],
    ['a panel that closes', '#sheet', '', 'transform'],
    ['a message that comes', '#toast', 'is-visible', 'transform'],
    ['a message that goes', '#toast', '', 'transform'],
    ['the arrow to today that comes', '#todayBtn', 'is-visible', 'opacity'],
    ['the arrow to today that goes', '#todayBtn', '', 'opacity'],
  ]) {
    const { [style]: [time, wait] = [0, 0], visibility } = await changes(page, selector, state);
    expect(time, `${what}: it takes a moment`).toBeGreaterThanOrEqual(0.1);
    expect(time, `${what}: but not long`).toBeLessThanOrEqual(0.4);
    expect(wait, `${what}: it starts at once`).toBe(0);
    // What goes away can be seen until it is gone.
    if (visibility) expect(visibility, `${what}: seen all the way`).toEqual([0, time]);
    else expect(state, `${what}: it needs a class, or a moment to stay in sight`).not.toBe('');
  }
  await expectStyles(page, 'a line that folds shut is cut off, not in the way', '#lines .row', { overflow: 'hidden' }, { state: 'is-collapsing' });
  const shake = await styles(page, '#planList', ['animation-name', 'animation-duration'], { state: 'is-shaking' });
  expect(shake['animation-name'], 'a name that is refused shakes').toBe('shake');
  expect(parseFloat(shake['animation-duration'])).toBeLessThanOrEqual(0.5);
});
