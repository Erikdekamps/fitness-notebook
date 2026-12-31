/** The notebook is kept in the browser, and moves between browsers as a backup: a file, or pasted text. */
import { readFileSync } from 'node:fs';
import { test, expect, RULES } from './fixtures.js';
import { EXAMPLE_LAST_DAY, actionButton, addLine, backTo, bringBack, lastDay, openApp, openSettings, otherButton, sheet, showKeyboard, startDate } from './app.js';

const MY_DAY = ['Bike 15 min', 'Fly'];

/** Writes a day of its own, so a notebook can be told apart from the example one. */
async function writeMyDay(page) {
  await startDate(page);
  await addLine(page, { text: 'Bike 15 min' });
  await addLine(page, { machine: 'Fly', kg: '20', reps: '10' });
  expect(await lastDay(page)).toEqual(MY_DAY);
}

/** Exports from settings and returns the saved file's path. */
async function exportBackup(page, testInfo) {
  await openSettings(page);
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'save a copy' }).click()]);
  expect(download.suggestedFilename()).toBe('fitness-notebook-2026-11-23.json');
  const path = testInfo.outputPath(download.suggestedFilename());
  await download.saveAs(path);
  return path;
}

test('the notebook is still there after a reload', async ({ page }) => {
  await openApp(page);
  await writeMyDay(page);
  await page.reload();
  await expect.poll(() => lastDay(page)).toEqual(MY_DAY);
});

test('save a copy to a file, bring it back in another browser: the same notebook', async ({ page, browser, watched }, testInfo) => {
  await openApp(page);
  await writeMyDay(page);
  const file = await exportBackup(page, testInfo);
  const backup = JSON.parse(readFileSync(file, 'utf8'));
  expect(backup.version).toBe(1);
  expect(backup.lines.slice(-2).map((l) => l.text || l.name)).toEqual(MY_DAY);

  const other = await watched(await browser.newPage()); // a browser of its own: its own storage
  await other.goto('/index.html');
  expect(await lastDay(other)).toEqual(EXAMPLE_LAST_DAY);
  await openSettings(other);
  await other.locator('#importFile').setInputFiles(file);
  await expect(other.locator('#sheetInfo')).toContainText('fitness-notebook-2026-11-23.json');
  await expect(actionButton(other)).toHaveText('Replace my notebook');
  await actionButton(other).click();
  await backTo(other, 'notebook');
  await expect.poll(() => lastDay(other)).toEqual(MY_DAY);
});

test('bring a copy back from a file: the file picker opens; a file that is not a backup is refused', async ({ page }) => {
  await openApp(page);
  await openSettings(page);
  const chooser = await bringBack(page, 'file');
  await chooser.setFiles({ name: 'notes.json', mimeType: 'application/json', buffer: Buffer.from('{ "notes": ["leg day"] }') });
  await expect(page.getByText('That is not a Fitness Notebook backup')).toBeVisible();
  await expect(sheet(page)).not.toHaveClass(/is-open/);
  await backTo(page, 'notebook');
  expect(await lastDay(page)).toEqual(EXAMPLE_LAST_DAY);
});

test('Cancel on the import panels changes nothing', async ({ page }, testInfo) => {
  await openApp(page);
  await writeMyDay(page);
  const file = await exportBackup(page, testInfo);
  await page.evaluate(() => localStorage.clear());
  await openApp(page); // the example notebook again
  await openSettings(page);

  // The question after a file: Cancel.
  await page.locator('#importFile').setInputFiles(file);
  await expect(actionButton(page)).toHaveText('Replace my notebook');
  await expect(otherButton(page)).toHaveText('Cancel');
  await otherButton(page).click();
  await expect(sheet(page)).not.toHaveClass(/is-open/);

  // The panel to paste a backup in: Cancel, with a backup in it.
  await bringBack(page, 'text');
  await page.getByRole('textbox', { name: 'Text of a backup' }).fill(readFileSync(file, 'utf8'));
  await expect(otherButton(page)).toHaveText('Cancel');
  await otherButton(page).click();
  await expect(sheet(page)).not.toHaveClass(/is-open/);

  await backTo(page, 'notebook');
  expect(await lastDay(page)).toEqual(EXAMPLE_LAST_DAY);
});

test('Undo after an import brings the old notebook back', async ({ page }, testInfo) => {
  await openApp(page);
  await writeMyDay(page);
  const file = await exportBackup(page, testInfo);
  await page.evaluate(() => localStorage.clear());
  await openApp(page);

  await openSettings(page);
  await page.locator('#importFile').setInputFiles(file);
  await actionButton(page).click();
  await page.getByRole('button', { name: 'Undo' }).click();
  await backTo(page, 'notebook');
  await expect.poll(() => lastDay(page)).toEqual(EXAMPLE_LAST_DAY);
});

test('bring a copy back from pasted text', RULES, async ({ page }, testInfo) => {
  await openApp(page);
  await writeMyDay(page);
  const text = readFileSync(await exportBackup(page, testInfo), 'utf8');
  await page.evaluate(() => localStorage.clear());
  await openApp(page);

  await bringBack(page, 'text');
  await page.getByRole('textbox', { name: 'Text of a backup' }).fill(text);
  await actionButton(page).click(); // Check the text
  await expect(actionButton(page)).toHaveText('Replace my notebook');
  await actionButton(page).click();
  await backTo(page, 'notebook');
  await expect.poll(() => lastDay(page)).toEqual(MY_DAY);
});

test('text that is not a backup: the panel says so, keeps the text and changes nothing', RULES, async ({ page }) => {
  await openApp(page);
  await bringBack(page, 'text');
  const area = page.getByRole('textbox', { name: 'Text of a backup' });
  await area.fill('my shopping list');
  await actionButton(page).click();
  await expect(page.locator('#sheetError')).toBeVisible();
  await expect(area).toHaveValue('my shopping list');
  await expect(sheet(page)).toHaveClass(/is-open/);

  await page.keyboard.press('Escape');
  await backTo(page, 'notebook');
  expect(await lastDay(page)).toEqual(EXAMPLE_LAST_DAY);
});

test('two tabs: a change in one shows up in the other', async ({ page, newTab }) => {
  await openApp(page);
  const other = await newTab();
  await other.goto('/index.html');
  await writeMyDay(page);
  await expect.poll(() => lastDay(other)).toEqual(MY_DAY);

  // Settings too: the timer turned off in one tab is off in the other.
  await openSettings(other);
  await openSettings(page);
  await page.getByRole('switch', { name: 'after each set' }).click();
  await expect(other.getByRole('switch', { name: 'after each set' })).toHaveAttribute('aria-checked', 'false');
});

/* ---- What is asked, and what can go wrong ---- */

/** A small backup: two days, a plan and two machines. */
const SMALL = {
  app: 'fitness-notebook',
  version: 1,
  machines: [{ id: 'm-leg-press', name: 'Leg press' }, { id: 'm-sled', name: 'Sled push' }],
  plans: [{ id: 'p', name: 'Leg day', machineIds: ['m-leg-press'] }],
  lines: [
    { id: 'd1', type: 'date', date: '2025-03-02' },
    { id: 'a', type: 'machine', machineId: 'm-leg-press', name: 'Leg press', weight: 60, sets: 3, reps: 12 },
    { id: 'd2', type: 'date', date: '2026-11-20', plan: 'Leg day' },
  ],
};
const fileOf = (backup, name = 'my copy.json') => ({ name, mimeType: 'application/json', buffer: Buffer.from(typeof backup === 'string' ? backup : JSON.stringify(backup)) });

test('before it replaces anything it says what is in the copy', async ({ page }) => {
  await openApp(page);
  await openSettings(page);
  await page.locator('#importFile').setInputFiles(fileOf(SMALL));
  await expect(page.getByRole('dialog', { name: 'Import a notebook' })).toBeVisible();
  await expect(page.locator('#sheetInfo h3')).toHaveText('my copy.json');
  await expect(page.locator('#sheetInfo p')).toHaveText([
    '3 lines, from 02/03/25 to 20/11',
    '2 machines',
    '1 plan',
    'This replaces the notebook and the machines on this phone.',
  ]);
  await expect(actionButton(page)).toBeFocused();
  await actionButton(page).click();
  await expect(page.getByText('Notebook replaced')).toBeVisible();
  await expect(page.getByRole('button', { name: 'remove the example lines' })).toBeHidden(); // settings are drawn again: no examples any more
});

test('Undo after an import shows the old notebook at once, on the screen you are on', RULES, async ({ page }) => {
  await openApp(page);
  await openSettings(page);
  await page.locator('#importFile').setInputFiles(fileOf(SMALL));
  await actionButton(page).click();
  const examples = page.getByRole('button', { name: 'remove the example lines' });
  await expect(examples).toBeHidden();
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(examples).toBeVisible();
});

test('the file picker closed without a file: nothing happens', RULES, async ({ page }) => {
  await openApp(page);
  await openSettings(page);
  await page.locator('#importFile').setInputFiles([]);
  await page.locator('#importFile').evaluate((input) => input.dispatchEvent(new Event('change')));
  await expect(sheet(page)).not.toHaveClass(/is-open/);
  await expect(page.locator('#toast')).toBeHidden();
});

test('the same file can be picked twice in a row', async ({ page }) => {
  await openApp(page);
  await openSettings(page);
  for (let time = 1; time <= 2; time++) {
    await page.locator('#importFile').setInputFiles(fileOf(SMALL));
    await expect(sheet(page), `time ${time}`).toHaveClass(/is-open/); // its button still says the same from last time
    await expect(actionButton(page)).toHaveText('Replace my notebook');
    await page.keyboard.press('Escape');
    await expect(sheet(page)).not.toHaveClass(/is-open/);
  }
  expect(await page.locator('#importFile').evaluate((input) => /** @type {HTMLInputElement} */ (input).value)).toBe('');
});

test('pasted text goes by the name "Pasted text"', RULES, async ({ page }) => {
  await openApp(page);
  await bringBack(page, 'text');
  await page.getByRole('textbox', { name: 'Text of a backup' }).fill(JSON.stringify(SMALL));
  await actionButton(page).click();
  await expect(page.locator('#sheetInfo h3')).toHaveText('Pasted text');
});

for (const [what, backup, message] of /** @type {[string, any, string][]} */ ([
  ['is empty', '', 'There is nothing to import'],
  ['is no JSON', 'leg press 80 kg', 'That is not a backup'],
  ['is from another app', { ...SMALL, app: 'other' }, 'That is not a Fitness Notebook backup'],
  ['is from a newer version of the app', { ...SMALL, version: 2 }, 'That backup is from a newer version of the app'],
])) {
  test(`a file that ${what}: it says so and changes nothing`, RULES, async ({ page }) => {
    await openApp(page);
    await openSettings(page);
    await page.locator('#importFile').setInputFiles(fileOf(backup));
    await expect(page.getByText(message, { exact: true })).toBeVisible();
    await expect(sheet(page)).not.toHaveClass(/is-open/);
    await backTo(page, 'notebook');
    expect(await lastDay(page)).toEqual(EXAMPLE_LAST_DAY);
  });
}

test('a file that cannot be read: it says so', RULES, async ({ page }) => {
  await openApp(page);
  await openSettings(page);
  await page.evaluate(() => {
    // What a phone does when the file is in the cloud and there is no reception.
    FileReader.prototype.readAsText = function () { setTimeout(() => this.onerror?.(/** @type {any} */ (new ProgressEvent('error')))); };
  });
  await page.locator('#importFile').setInputFiles(fileOf(SMALL));
  await expect(page.getByText('That file could not be read')).toBeVisible();
});

test('saving a copy leaves nothing behind on the page, and can be done again', RULES, async ({ page }) => {
  await page.addInitScript(() => {
    const files = /** @type {any} */ (window).files = { made: [], dropped: 0 };
    const { createObjectURL, revokeObjectURL } = URL;
    URL.createObjectURL = (blob) => { files.made.push(/** @type {Blob} */ (blob).type); return createObjectURL.call(URL, blob); };
    URL.revokeObjectURL = (url) => { files.dropped++; revokeObjectURL.call(URL, url); };
  });
  await openApp(page);
  await openSettings(page);
  const elements = () => page.evaluate(() => document.body.children.length);
  const before = await elements();
  for (let time = 1; time <= 2; time++) {
    const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'save a copy' }).click()]);
    expect(await download.failure()).toBeNull();
    const text = readFileSync(await download.path(), 'utf8');
    expect(text).toContain('\n  "app": "fitness-notebook"'); // written out, so a person can read it too
    expect(new Date(JSON.parse(text).exportedAt).toISOString().slice(0, 10)).toBe('2026-11-23');
  }
  expect(await elements()).toBe(before);
  await page.clock.fastForward(1500);
  expect(await page.evaluate(() => /** @type {any} */ (window).files)).toEqual({ made: ['application/json', 'application/json'], dropped: 2 }); // a phone knows what kind of file it is
});

/* ---- Pasting without the keyboard ---- */

/** Opens the panel to paste the text of a backup in. */
async function openImportText(page) {
  await openApp(page);
  await bringBack(page, 'text');
}

test('the panel to paste a copy in has a Paste from clipboard button, so no keyboard is needed', async ({ page }) => {
  await openImportText(page);
  await expect(sheet(page).getByRole('textbox')).toHaveAttribute('aria-label', 'Text of a backup');
  await expect(page.getByRole('button', { name: 'Paste from clipboard' })).toBeVisible();
});

for (const [what, without] of Object.entries({
  'no clipboard at all': () => Object.defineProperty(navigator, 'clipboard', { configurable: true, value: undefined }),
  'a clipboard a page cannot read': () => Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText() {} } }),
})) {
  test(`a browser with ${what}: no button that could not work`, RULES, async ({ page }) => {
    await page.addInitScript(without);
    await openImportText(page);
    await expect(page.getByRole('textbox', { name: 'Text of a backup' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Paste from clipboard' })).toBeHidden();
  });
}

test('with the keyboard up, the field to paste in stays on the screen, above the keyboard', async ({ page }) => {
  await openImportText(page);
  const field = page.getByRole('textbox', { name: 'Text of a backup' });
  await field.focus();
  const room = 300; // a small phone with the keyboard up
  await showKeyboard(page, room);
  await expect.poll(async () => {
    const box = await field.boundingBox();
    return box.y >= 0 && box.y + box.height <= room;
  }).toBe(true);
  // The buttons can be scrolled to, inside the panel.
  await actionButton(page).scrollIntoViewIfNeeded();
  const button = await actionButton(page).boundingBox();
  expect(button.y + button.height).toBeLessThanOrEqual(room);
});

test.describe('the clipboard', () => {
  test.skip(({ browserName }) => browserName !== 'chromium', 'only Chromium lets a test give clipboard permission');

  test('Paste from clipboard fills the field; the backup then imports', async ({ page, browser, watched }, testInfo) => {
    await openApp(page);
    await writeMyDay(page);
    const text = readFileSync(await exportBackup(page, testInfo), 'utf8');

    const fresh = await browser.newContext({ ...testInfo.project.use, permissions: ['clipboard-read', 'clipboard-write'] });
    const other = await watched(await fresh.newPage());
    await openImportText(other);
    await other.evaluate((t) => navigator.clipboard.writeText(t), text);
    await actionButton(other).click(); // nothing in it yet: the panel says so
    await expect(other.locator('#sheetError')).toBeVisible();
    await other.getByRole('button', { name: 'Paste from clipboard' }).click();
    await expect(other.getByRole('textbox', { name: 'Text of a backup' })).toHaveValue(text);
    await expect(other.locator('#sheetError')).toBeHidden();

    await actionButton(other).click(); // Check the text
    await actionButton(other).click(); // Replace my notebook
    await backTo(other, 'notebook');
    await expect.poll(() => lastDay(other)).toEqual(MY_DAY);
  });

  test('a clipboard the browser will not read: the panel says what to do instead', async ({ page }) => {
    await openImportText(page); // no permission given
    await page.getByRole('button', { name: 'Paste from clipboard' }).click();
    await expect(page.locator('#sheetError')).toHaveText('The clipboard could not be read. Hold the field and choose Paste.');
    await expect(sheet(page)).toHaveClass(/is-open/);
  });
});
