/** How index.html is put together: the rules its comments promise, and that the tests and tools count on. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { load } from './load.js';

const html = readFileSync(new URL('../../index.html', import.meta.url), 'utf8');
const config = load('config');
/** Every script block: { name, logic, code }. */
const BLOCKS = [...html.matchAll(/<script data-module="([^"]+)"( data-testable)?>\n([\s\S]*?)\n<\/script>/g)].map(([, name, logic, code]) => ({ name, logic: !!logic, code }));
/** Code without its comments, so words in them do not count. */
const bare = (code) => code.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/.*$/gm, '$1');

test('all code is in named blocks in the page itself: none from another file, none made out of text', () => {
  assert.equal((html.match(/<script/g) || []).length, BLOCKS.length);
  assert.equal(new Set(BLOCKS.map((block) => block.name)).size, BLOCKS.length);
  for (const { name, code } of BLOCKS) {
    assert.doesNotMatch(bare(code), /\b(eval|document\.write|new Function|import)\s*\(/, name);
    assert.doesNotMatch(bare(code), /\bset(Timeout|Interval)\(\s*['"`]/, name);
  }
});

test('nothing comes from another site: no address but the one that says what an svg is', () => {
  assert.deepEqual([...new Set(html.match(/https?:\/\/[^\s'"`)]+/g))], ['http://www.w3.org/2000/svg']);
  assert.deepEqual(html.match(/url\((?!"data:)[^)]+\)/g), ['url("fonts/caveat-latin.woff2")']); // the one file besides the page
});

test('every block adds one thing to FN, by its own name', () => {
  for (const { name, code } of BLOCKS) {
    assert.deepEqual([...bare(code).matchAll(/^ {2}FN\.(\w+) = /gm)].map((m) => m[1]), [name], name);
    assert.match(code, /^\(function \(FN\) \{\n {2}'use strict';$/m, name);
  }
});

test('a block only takes from the blocks above it', () => {
  const above = new Set();
  for (const { name, code } of BLOCKS) {
    for (const [, used] of bare(code).matchAll(/= FN\.(\w+);/g)) assert.ok(above.has(used), `${name} takes ${used}, which comes later`);
    above.add(name);
  }
});

test('a logic block never touches the page: then it could not be tested here', () => {
  const logic = BLOCKS.filter((block) => block.logic);
  assert.ok(logic.length > 10);
  for (const { name, code } of logic) assert.doesNotMatch(bare(code), /\b(document|window|navigator|location|requestAnimationFrame|addEventListener)\b|\bhistory\./, name);
});

test('sizes that are in the CSS and in the code are the same in both', () => {
  const token = (name) => Number(html.match(new RegExp(`\\n {2}--${name}: (\\d+)px;`))[1]);
  assert.equal(token('wheel-item'), config.WHEEL_ITEM_PX);
  assert.equal(token('rule-inset'), config.RULE_INSET_PX);
});

test('every element the code looks up by its id is on the page, once', () => {
  const ids = [...html.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]);
  assert.equal(new Set(ids).size, ids.length);
  const wanted = BLOCKS.flatMap(({ code }) => [...bare(code).matchAll(/byId\('([^']+)'\)/g)].map((m) => m[1]));
  assert.ok(wanted.length > 30);
  assert.deepEqual(wanted.filter((id) => !ids.includes(id)), []);
  const labelled = [...html.matchAll(/ aria-labelledby="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(labelled.filter((id) => !ids.includes(id)), []);
});

test('for browsers that differ, both ways of saying it are there', () => {
  // No browser in the tests is that old, or has the bars of a real iPhone: without these lines all the other tests stay green.
  for (const [what, css] of /** @type {[string, RegExp][]} */ ([
    ['a panel is no higher than the room between the bars of a phone', /max-height: 100vh; max-height: 100dvh;/],
    ['holding a line selects no words and opens no menu, in Safari too', /-webkit-user-select: none;\s+user-select: none;\s+-webkit-touch-callout: none;/],
    ['a wheel has no scroll bar, in an older Safari too', /\.wheel::-webkit-scrollbar \{ display: none; \}/],
    ['the icon of a line you drag, in an older Safari or Chrome too', /-webkit-mask: var\(--drag-icon\)[^;]+;\s+mask: var\(--drag-icon\)/],
    ['an iPhone held sideways makes no words bigger', /-webkit-text-size-adjust: 100%;/],
    ['nothing is under the notch, or under the bar at the bottom, of an iPhone', /--safe-top: env\(safe-area-inset-top, 0px\);\s+--safe-bottom: env\(safe-area-inset-bottom, 0px\);/],
  ])) {
    assert.match(html, css, what);
  }
});
