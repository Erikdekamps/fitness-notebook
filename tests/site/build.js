/**
 * Puts together what goes live, in _site/: the app, its font and the design screens.
 *
 *   npm run site
 *
 * The deploy (.github/workflows/pages.yml) publishes this folder. On GitHub the browser tests run on it too
 * (APP_ROOT=_site), so what is tested is what goes live, not almost the same.
 *
 * GitHub Pages lets browsers keep a file for 10 minutes, and a browser may keep the font longer.
 * Its address gets ?v= and a hash of its content, so a browser fetches it again only when it changed.
 * index.html itself has no address to change: it can stay old up to those 10 minutes.
 */
import { createHash } from 'node:crypto';
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const SITE = `${ROOT}_site/`;
const FONT = 'fonts/caveat-latin.woff2';

rmSync(SITE, { recursive: true, force: true });
mkdirSync(SITE);
for (const folder of ['fonts', 'design']) cpSync(`${ROOT}${folder}`, `${SITE}${folder}`, { recursive: true });

const html = readFileSync(`${ROOT}index.html`, 'utf8');
const plain = `url("${FONT}")`;
// Stop when the line moved or was written another way, instead of publishing without it.
if (html.split(plain).length !== 2) throw new Error(`index.html should have ${plain} in it exactly once`);
const version = createHash('sha256').update(readFileSync(`${ROOT}${FONT}`)).digest('hex').slice(0, 12);
writeFileSync(`${SITE}index.html`, html.replace(plain, `url("${FONT}?v=${version}")`));
console.log(`_site/ is ready: index.html, ${FONT}?v=${version}, design/`);
