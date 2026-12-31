/**
 * What every screen and panel says, word for word, for one small notebook: nothing missing, nothing double, nothing that
 * should not be there. The words of one part have their own tests; this one sees the whole page.
 */
import { test, expect, RULES } from './fixtures.js';
import { actionButton, bringBack, openApp, openMachine, openMachineById, openMachines, openSettings, openTab, otherButton, pick, row, sheet, startWith } from './app.js';

const NOTEBOOK = {
  machines: [{ id: 'm-leg-press', name: 'Leg press' }, { id: 'm-leg-curl', name: 'Leg curl' }, { id: 'own', name: 'Slee op kunstgras' }, { id: 'own-2', name: 'Touwklimmen' }],
  plans: [{ id: 'p', name: 'Leg day', machineIds: ['m-leg-press', 'm-leg-curl'] }, { id: 'q', name: 'Rust', machineIds: [] }],
  lines: [
    { id: 'd1', type: 'date', date: '2025-11-10' },
    { id: 'a1', type: 'machine', machineId: 'm-leg-press', name: 'Leg press', weight: 75, sets: 3, reps: 12 },
    { id: 'd2', type: 'date', date: '2026-11-09', plan: 'Leg day' },
    { id: 'a2', type: 'machine', machineId: 'm-leg-press', name: 'Leg press', weight: 80, sets: 3, reps: 12 },
    { id: 'p2', type: 'plan', machineId: 'm-leg-curl', name: 'Leg curl' },
    { id: 'd3', type: 'date', date: '2026-11-16' },
    { id: 't3', type: 'text', text: 'Bike 15 min' },
    { id: 'a3', type: 'machine', machineId: 'm-leg-press', name: 'Leg press', weight: 82.5, sets: 2, reps: 10 },
    { id: 'b3', type: 'machine', machineId: 'own', name: 'Slee op kunstgras', weight: 40, sets: 1, reps: 8 },
  ],
};

/** Every word on the screen in a part of the page, in order: [each on its own]. Delete behind a line is left out. */
const words = (page, part) => page.locator(part).evaluate((el) => el.innerText.split('\n').map((text) => text.trim()).filter((text) => text && text !== 'Delete'));
/** Expects a part of the page to say `text`, written with a " | " between things that stand apart. No text: nothing at all. */
const expectWords = async (page, part, ...text) => expect(await words(page, part)).toEqual(text.length ? text.join(' | ').split(' | ') : []);

test.beforeEach(async ({ page }) => {
  await startWith(page, NOTEBOOK);
  await openApp(page);
});

test('the notebook', RULES, async ({ page }) => {
  await expectWords(page, '#notebook',
    '10/11/25 | ma', 'Leg press | 75 × 12 × 3',
    '09/11 | ma | (Leg day)', 'Leg press | 80 × 12 × 3', 'Leg curl',
    '16/11 | ma', 'Bike 15 min', 'Leg press | 82.5 × 10 × 2', 'Slee op kunstgras | 40 × 8 × 1',
    'tap to add a line');
});

test('the empty lines under it: a hint, and in pencil what you are picking', RULES, async ({ page }) => {
  await expectWords(page, '#addArea', 'tap to add a line');
  await page.getByRole('button', { name: 'tap to add a line' }).click();
  await expectWords(page, '#addArea'); // one more set of the line above it: there is no new line
  await pick(page, 'Reps', '9');
  await expectWords(page, '#addArea', 'Slee op kunstgras | 40 × 9 × 1 | –1'); // –1: the same weight, one time in a row
  await page.getByRole('textbox', { name: 'Write your own line' }).fill('done');
  await expectWords(page, '#addArea', 'done');
  await page.keyboard.press('Escape');
  await expectWords(page, '#addArea', 'tap to add a line');

  await page.getByRole('button', { name: 'Start a new date' }).click();
  await expectWords(page, '#addArea', '23/11 | ma');
  await pick(page, 'Plan', 'Leg day');
  await expectWords(page, '#addArea', '23/11 | ma | (Leg day)', 'Leg press', 'Leg curl');
  await pick(page, 'Plan', 'No plan');
  await expectWords(page, '#addArea', '23/11 | ma');
  await page.keyboard.press('Escape');

  await row(page, 'Bike 15 min').click(); // a line that is changed is in its own place
  await expectWords(page, '#addArea', 'tap to add a line');
  await page.keyboard.press('Escape');
  await row(page, '82.5').click();
  await expectWords(page, '#addArea', 'tap to add a line');
});

test('plans and machines, a plan, an empty plan', RULES, async ({ page }) => {
  await openMachines(page);
  await expectWords(page, '#machines',
    'Plans & machines',
    'plans', 'Leg day | 2 machines', 'Rust | 0 machines', 'tap here to add a plan',
    'muscle groups', 'chest | 14 machines', 'back | 26 machines', 'shoulders | 18 machines', 'biceps | 12 machines', 'triceps | 12 machines', 'forearms | 3 machines',
    'abs | 11 machines', 'glutes | 15 machines', 'quads | 20 machines', 'hamstrings | 11 machines', 'inner thighs | 2 machines', 'calves | 4 machines',
    'your own machines', 'Slee op kunstgras', 'Touwklimmen', 'tap here to add a machine');
  await page.locator('#planList .row').first().click();
  await expectWords(page, '#plan', 'Leg day', 'machines, in order', 'Leg press', 'Leg curl', 'tap here to add a machine');
  await page.goBack();
  await page.locator('#planList .row').last().click();
  await expectWords(page, '#plan', 'Rust', 'machines, in order', 'tap here to add a machine');
});

test('a muscle group: with one muscle, and with more', RULES, async ({ page }) => {
  await openMachines(page);
  await page.locator('#groupList [data-group="inner thighs"]').click();
  await expectWords(page, '#group', 'Inner thighs',
    'main group | 2 machines', 'Cable hip adduction', 'Hip adduction',
    'second group | 3 machines', 'DB sumo deadlift | back', 'Lateral lunge | quads', 'Sumo squat | glutes');
  await page.goBack();
  await page.locator('#groupList [data-group="shoulders"]').click();
  const all = await words(page, '#group');
  expect(all.slice(0, all.indexOf('second group')).join(' | ')).toBe([
    'Shoulders | main group | 18 machines',
    'shoulders', 'Arnold press', 'Cable front raise', 'Cable lateral raise', 'Front raise', 'Landmine press', 'Lateral raise', 'Machine lateral raise', 'Overhead press',
    'Plate front raise', 'Push press', 'Seated dumbbell press', 'Shoulder press', 'Standing DB press', 'Upright row',
    'back of the shoulders', 'Cable rear delt fly', 'Rear delt fly', 'Rear delt raise', 'Row rear deltoid',
  ].join(' | '));
});

test('a machine: of the list, of your own, and one never done', RULES, async ({ page }) => {
  await openMachine(page, 'quads', 'Leg press');
  await expectWords(page, '#machineStats', 'Leg press',
    'muscle groups', 'main | quads', 'second | glutes', 'hamstrings',
    'what it works', 'mostly | quads', 'also | glutes, hamstrings', 'with | a machine',
    'your weights', '82.5 kg | 80 | 77.5 | 75', '10/11/25 | 09/11 | 16/11',
    'when the weight changed', '16/11 | ma | 82.5 kg', '09/11 | ma | 80 kg', '10/11/25 | ma | 75 kg');
  await expect(page.locator('#machineStatsBody svg[role="img"]')).toHaveAttribute('aria-label', 'Leg press: 3 times, from 75 kg on 10/11/25 to 82.5 kg on 16/11');
  await openMachineById(page, 'own');
  await expectWords(page, '#machineStats', 'Slee op kunstgras', 'your weights', '40 kg | 37.5', '16/11', 'when the weight changed', '16/11 | ma | 40 kg');
  await openMachineById(page, 'm-leg-curl');
  await expectWords(page, '#machineStats', 'Leg curl',
    'muscle groups', 'main | hamstrings', 'second | calves', 'what it works', 'mostly | hamstrings', 'also | calves', 'with | a machine',
    'your weights', 'nothing logged yet');
  await openMachineById(page, 'm-abdominal'); // it works one thing
  await expectWords(page, '#machineStats', 'Abdominal', 'muscle groups', 'main | abs', 'what it works', 'mostly | core', 'with | a machine', 'your weights', 'nothing logged yet');
});

test('a machine that is gone: its page still has your weights', RULES, async ({ page }) => {
  await openMachines(page);
  await page.locator('#ownList .row').first().click();
  await expect(page.locator('#machineStatsTitle')).toHaveText('Slee op kunstgras');
  await page.goBack();
  await page.locator('#ownList .row').first().focus();
  await page.keyboard.press('Delete');
  await expect(page.locator('#ownList .row')).toHaveCount(1);
  await page.goForward();
  await expectWords(page, '#machineStats', 'Machine', 'your weights', '40 kg | 37.5', '16/11', 'when the weight changed', '16/11 | ma | 40 kg');
});

test('statistics: this month, and one before', RULES, async ({ page }) => {
  await openTab(page, 'stats');
  const days = (count, ...trained) => Array.from({ length: count }, (_, i) => (trained.includes(i + 1) ? '×' : '·'));
  await expectWords(page, '#stats', 'Statistics', 'november', 'ma | di | wo | do | vr | za | zo',
    ...days(23, 9, 16), 'sessions | 2', 'weeks in a row | 2', 'Leg press', 'Slee op kunstgras');
  await page.getByRole('button', { name: 'Month before' }).click();
  await expectWords(page, '#stats', 'Statistics', 'oktober', 'ma | di | wo | do | vr | za | zo',
    ...days(31), 'sessions | 0', 'Leg press', 'Slee op kunstgras');
});

test('the panels that ask for a name', RULES, async ({ page }) => {
  await openMachines(page);
  for (const [button, ...says] of [['tap here to add a plan', 'New plan', 'Add plan'], ['tap here to add a machine', 'New machine', 'Add machine']]) {
    await page.getByRole('button', { name: button }).click();
    await expectWords(page, '#sheet', ...says);
    await expect(sheet(page).getByRole('textbox')).toHaveValue(''); // and an empty field
    await page.keyboard.press('Escape');
  }
});

test('settings, and the panels for a copy', RULES, async ({ page }) => {
  await openSettings(page);
  await expectWords(page, '#settings', 'Settings', 'text', 'size | Aa | Aa | Aa', 'kg wheel', 'steps of | 0.5 | 2.5 | kg',
    'rest timer', 'after each set', 'rest time | 1:30', 'backup', 'save a copy', 'bring a copy back');
  await page.getByRole('button', { name: 'bring a copy back' }).click();
  await expectWords(page, '#sheet', 'Bring a copy back', 'Bring a copy back', 'A copy you saved: the file, or its text.', 'You see what is in it before it replaces anything.', 'From a file', 'From text');
  await page.keyboard.press('Escape');
  await bringBack(page, 'text');
  await page.getByRole('textbox', { name: 'Text of a backup' }).fill(JSON.stringify({ app: 'fitness-notebook', version: 1, exportedAt: '2026-11-20T10:00:00.000Z', unit: 'kg', ...NOTEBOOK }));
  await actionButton(page).click();
  await expectWords(page, '#sheet', 'Import a notebook', 'Pasted text', '9 lines, from 10/11/25 to 16/11', '4 machines', '2 plans',
    'This replaces the notebook and the machines on this phone.', 'Replace my notebook', 'Cancel');
  await otherButton(page).click();
  await expect(sheet(page)).not.toHaveClass(/is-open/);
});
