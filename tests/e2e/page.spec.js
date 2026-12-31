/** The page itself: what a phone needs to know about it, its handwriting font, and that it needs nothing from anywhere else. */
import { test, expect, RULES } from './fixtures.js';
import { actionButton, addLine, backTo, lastDay, openApp, openMachines, openSettings, openTab, startDate } from './app.js';

test('a phone shows it as an app: its name, its colours, the whole screen, no zooming in', async ({ page }) => {
  await openApp(page);
  await expect(page).toHaveTitle('Fitness Notebook');
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  const meta = (name) => page.locator(`meta[name="${name}"]`);
  await expect(meta('viewport')).toHaveAttribute('content', 'width=device-width, initial-scale=1, viewport-fit=cover');
  await expect(meta('theme-color')).toHaveAttribute('content', '#e8d3bc'); // the paper
  await expect(meta('color-scheme')).toHaveAttribute('content', 'light');
  await expect(meta('format-detection')).toHaveAttribute('content', /telephone=no, date=no/); // "80 × 12 × 3" is no phone number
  await expect(meta('apple-mobile-web-app-capable')).toHaveAttribute('content', 'yes');
  await expect(meta('mobile-web-app-capable')).toHaveAttribute('content', 'yes');
  await expect(meta('apple-mobile-web-app-title')).toHaveAttribute('content', 'Notebook');
  await expect(meta('apple-mobile-web-app-status-bar-style')).toHaveAttribute('content', 'black-translucent');
});

test('the icon is a picture a browser can draw', async ({ page }) => {
  await openApp(page);
  const width = await page.evaluate(async () => {
    const icon = new Image();
    icon.src = /** @type {HTMLLinkElement} */ (document.querySelector('link[rel="icon"]')).href;
    await icon.decode();
    return icon.naturalWidth;
  });
  expect(width).toBeGreaterThan(0);
});

test('the handwriting is Caveat, from its own file, in every weight the app uses', async ({ page }) => {
  await openApp(page);
  await page.evaluate(() => document.fonts.ready);
  const loaded = await page.evaluate(() => [...document.fonts].map((font) => `${font.family.replace(/"/g, '')} ${font.status}`));
  expect(loaded).toEqual(['Caveat loaded']);
  // Really drawn with it: the same words are not as wide in the font the page would fall back to.
  const [own, fallback] = await page.evaluate(() => {
    const width = (family) => {
      const span = Object.assign(document.createElement('span'), { textContent: 'Shoulder press 20 × 10 × 3' });
      span.style.cssText = `position:absolute;white-space:nowrap;font:500 27px ${family}`;
      document.body.append(span);
      const { width: px } = span.getBoundingClientRect();
      span.remove();
      return px;
    };
    return [width(getComputedStyle(document.body).fontFamily), width('cursive')];
  });
  expect(Math.abs(own - fallback)).toBeGreaterThan(5);
});

/** Goes past every screen and panel, writes a line, and comes back to the notebook. */
async function tour(page) {
  await startDate(page);
  await addLine(page, { machine: 'Fly', kg: '20', reps: '10' });
  await openMachines(page);
  await page.locator('#groupList [data-group="chest"]').click();
  await page.locator('#groupBody [data-machine]').first().click();
  await expect(page.locator('#machineStatsBody')).toContainText('what it works');
  await page.goBack();
  await backTo(page, 'machines');
  await openTab(page, 'stats');
  await openSettings(page);
  await page.getByRole('button', { name: 'bring a copy back' }).click();
  await expect(actionButton(page)).toHaveText('From a file');
  await page.keyboard.press('Escape');
  await openTab(page, 'notebook');
  expect(await lastDay(page)).toEqual(['Fly']);
}

test('it asks for its own page and its font, and for nothing else, whatever you do', async ({ page }) => {
  const asked = [];
  page.on('request', (request) => { if (!/^(blob|data):/.test(request.url())) asked.push(new URL(request.url())); });
  await openApp(page);
  const here = new URL(page.url()).origin;
  await tour(page);
  expect([...new Set(asked.map((url) => url.origin))]).toEqual([here]);
  expect([...new Set(asked.map((url) => url.pathname))].sort()).toEqual(['/fonts/caveat-latin.woff2', '/index.html']);
});

test('once it is open it needs no network: the gym may have no reception', async ({ page, context }) => {
  await openApp(page);
  await page.evaluate(() => document.fonts.ready);
  await context.setOffline(true);
  await tour(page);
});

test('no links, frames or forms, and no code from another file or made out of text', RULES, async ({ page }) => {
  await openApp(page);
  await expect(page.locator('a[href], iframe, form')).toHaveCount(0);
  const html = await page.evaluate(() => fetch('/index.html').then((r) => r.text()));
  expect(html).not.toMatch(/<script[^>]+src=/); // one file, no code from elsewhere
  expect(html).not.toMatch(/\b(eval|new Function|document\.write)\(/);
});
