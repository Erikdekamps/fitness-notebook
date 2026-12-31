/**
 * A monkey: taps, types, swipes and drags at random, and goes back and forth, in ways no other test thinks of.
 * After every step the app must still be whole: no error, one screen, and saved is what you see.
 * It is not really random: the same seed does the same things, so a failure can be done again.
 *
 *   MONKEY_SEEDS=1,2,3 MONKEY_STEPS=300 npx playwright test monkey     # other monkeys, or longer ones
 */
import { test, expect } from './fixtures.js';
import { HOLD_MS, openApp, rows, startWith } from './app.js';

const SEEDS = (process.env.MONKEY_SEEDS || '1,2').split(',').map(Number);
const STEPS = Number(process.env.MONKEY_STEPS) || 70;

const NOTEBOOK = {
  machines: [{ id: 'm-leg-press', name: 'Leg press' }, { id: 'm-leg-curl', name: 'Leg curl' }, { id: 'm-sled', name: 'Sled push' }],
  plans: [{ id: 'p', name: 'Leg day', machineIds: ['m-leg-press', 'm-leg-curl', 'm-sled'] }, { id: 'q', name: 'Arms', machineIds: [] }],
  lines: [
    { id: 'd1', type: 'date', date: '2026-11-18' },
    { id: 'a', type: 'machine', machineId: 'm-leg-press', name: 'Leg press', weight: 77.5, sets: 3, reps: 12 },
    { id: 'b', type: 'text', text: 'Bike 15 min' },
    { id: 'd2', type: 'date', date: '2026-11-20', plan: 'Leg day' },
    { id: 'c', type: 'machine', machineId: 'm-leg-press', name: 'Leg press', weight: 80, sets: 3, reps: 12 },
    { id: 'd', type: 'plan', machineId: 'm-leg-curl', name: 'Leg curl' },
    { id: 'e', type: 'plan', machineId: 'm-sled', name: 'Sled push' },
  ],
};
const TEXTS = ['Bike 20 min', 'French Polynesia #4', '  ', 'x', 'Leg press', '<b>&amp;"\'', '走る 🏃', 'a very long line that goes on and on until it is on the next ruled line, or the one after it'];
const KEYS = ['ArrowDown', 'ArrowUp', 'PageDown', 'PageUp', 'Home', 'End', 'Enter', ' ', 'Delete', 'Escape', 'Alt+ArrowUp', 'Alt+ArrowDown', 'Tab'];

/** The same numbers between 0 and 1 each time, for the same seed (mulberry32). */
function randomFrom(seed) {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Everything that can be touched now, with its place on the screen: [{ what, field, row, x, y, width }]. */
const touchable = (page) => page.evaluate(() =>
  [...document.querySelectorAll('button:not([disabled]), .row, input[type="text"], textarea, .wheel, #backdrop, #notebookFiller')]
    .map((el) => ({ el, box: el.getBoundingClientRect() }))
    .filter(({ el, box }) => {
      const x = box.left + box.width / 2;
      const y = box.top + box.height / 2;
      const top = x > 0 && x < window.innerWidth && y > 0 && y < window.innerHeight ? document.elementFromPoint(x, y) : null;
      return top && (el === top || el.contains(top));
    })
    .map(({ el, box }) => ({
      what: `${el.id || el.className || el.tagName} "${(el.getAttribute('aria-label') || el.textContent).trim().slice(0, 25)}"`,
      field: el.matches('input, textarea'),
      row: el.matches('.row'),
      x: box.left + box.width / 2,
      y: box.top + box.height / 2,
      width: box.width,
    })));

/** What is wrong with the app right now: nothing, when all is well. */
const wrong = (page) => page.evaluate(() => {
  const { FN } = /** @type {any} */ (window);
  const { data } = FN.app.app.notebook;
  const problems = [];
  const must = (ok, problem) => { if (!ok) problems.push(problem); };
  must(localStorage.getItem('fitness-notebook.v1') === JSON.stringify(data), 'what is saved is not what the app has');
  const screens = ['notebook', 'settings', 'plan', 'machines', 'group', 'stats', 'machineStats'].filter((id) => !document.getElementById(id).hidden);
  must(screens.length === 1, `screens that show: ${screens.join(', ') || 'none'}`);
  const open = document.getElementById('sheet').classList.contains('is-open');
  must(document.getElementById('backdrop').hidden === !open, 'the dark area and the panel do not go together');
  must(screens.every((id) => document.getElementById(id).inert === open), 'the screen behind the panel can be reached, or cannot after it');
  must(document.documentElement.scrollWidth <= window.innerWidth, `the page is ${document.documentElement.scrollWidth} px wide`);
  for (const list of ['lines', 'machines', 'plans']) must(new Set(data[list].map((x) => x.id)).size === data[list].length, `two ${list} with the same id`);
  must(data.lines.every((l) => FN.backup.Backup.cleanLine(l)), 'a line that a backup would refuse');
  must(!FN.machineList.MachineList.missing(data.machines).length, 'machines of the list are gone'); // your own may go
  const shown = document.querySelectorAll('#lines .row:not([data-preview])').length;
  must(screens[0] !== 'notebook' || document.querySelector('.is-removing') || shown === data.lines.length, `${shown} lines on the paper, ${data.lines.length} in the notebook`);
  return problems;
});

for (const seed of SEEDS) {
  test(`monkey ${seed}: ${STEPS} random things, and the app is still whole`, async ({ page }) => {
    test.slow();
    const random = randomFrom(seed);
    const oneOf = (list) => list[Math.floor(random() * list.length)];
    const done = [];

    const steps = {
      async tap() {
        const target = oneOf(await touchable(page));
        done.push(`tap ${target.what}`);
        await page.mouse.click(target.x, target.y);
      },
      async key() {
        const key = oneOf(KEYS);
        const focusable = page.locator('.row:visible, .wheel:visible');
        const count = await focusable.count();
        const on = count ? Math.floor(random() * count) : -1;
        done.push(`press ${key} on ${on === -1 ? 'the page' : `row or wheel ${on}`}`);
        if (on !== -1) await focusable.nth(on).focus({ timeout: 1000 }).catch(() => {}); // it may just be sliding away
        await page.keyboard.press(key);
      },
      async type() {
        const field = oneOf((await touchable(page)).filter((target) => target.field));
        if (!field) return steps.tap();
        const text = oneOf(TEXTS);
        done.push(`type "${text}" in ${field.what}`);
        await page.mouse.click(field.x, field.y);
        await page.keyboard.insertText(text);
        if (random() < 0.6) await page.keyboard.press('Enter');
      },
      async swipe() {
        const row = oneOf((await touchable(page)).filter((target) => target.row));
        if (!row) return steps.tap();
        const dx = -Math.round(random() * row.width * 0.9);
        done.push(`swipe ${row.what} by ${dx}`);
        await page.mouse.move(row.x, row.y);
        await page.mouse.down();
        await page.mouse.move(row.x + dx, row.y, { steps: 4 });
        await page.mouse.up();
      },
      async drag() {
        const row = oneOf((await touchable(page)).filter((target) => target.row));
        if (!row) return steps.tap();
        const dy = Math.round((random() - 0.5) * 300);
        done.push(`hold and drag ${row.what} by ${dy}`);
        await page.mouse.move(row.x, row.y);
        await page.mouse.down();
        await page.waitForTimeout(HOLD_MS);
        await page.mouse.move(row.x, row.y + dy, { steps: 4 });
        await page.mouse.up();
      },
      async back() {
        done.push('back');
        await page.evaluate(() => { if (history.state && history.state.view !== 'notebook') history.back(); });
      },
      async wait() {
        done.push('wait half a minute');
        await page.clock.fastForward(30_000);
      },
      async reload() {
        done.push('close the panel, and reload');
        await page.keyboard.press('Escape'); // what is still in pencil is not saved
        await page.waitForTimeout(400); // what slides away is gone
        const before = await rows(page).locator('.row-content').allTextContents();
        await page.reload();
        await expect(page.locator('#notebook')).toBeVisible();
        if (before.length) expect(await rows(page).locator('.row-content').allTextContents()).toEqual(before);
      },
    };
    const CHANCES = /** @type {[keyof typeof steps, number][]} */ ([['tap', 0.5], ['key', 0.2], ['type', 0.1], ['swipe', 0.07], ['drag', 0.04], ['back', 0.05], ['wait', 0.02], ['reload', 0.02]]);
    const next = () => {
      let at = random();
      return CHANCES.find(([, chance]) => (at -= chance) < 0)?.[0] ?? 'tap';
    };

    await startWith(page, NOTEBOOK);
    await openApp(page);
    // A copy that is saved, or a file that is asked for, is fine; nothing comes of it.
    page.on('filechooser', () => {});
    for (let i = 0; i < STEPS; i++) {
      await steps[next()]();
      expect(await wrong(page), `after:\n  ${done.slice(-12).join('\n  ')}\n`).toEqual([]);
    }
    await steps.reload();
    expect(await wrong(page), 'after a reload').toEqual([]);
  });
}
