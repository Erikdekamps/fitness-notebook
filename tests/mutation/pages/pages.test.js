/** Tests for the page mutation test itself: how it collects the browser tests, and how it knows a bug. */
import { test as check } from 'node:test';
import assert from 'node:assert/strict';
import { collected, collectFile, Skipped, test } from './collector.js';
import { blocksByLine, codeAt } from './instrument.js';
import { planFor, shard, tour } from './plan.js';

check('collector: every test by its file, describe blocks and title, with the hooks and skips that count for it', async () => {
  const [first, second, onPhone] = [() => {}, () => {}, () => true];
  await collectFile('a.spec.js', () => {
    test.beforeEach(first);
    test('plain', () => 1);
    test('a rule', { tag: '@rules' }, () => 2);
    test.describe('phone', () => {
      test.use({ timezoneId: 'UTC' });
      test.skip(onPhone, 'touch');
      test.beforeEach(second);
      test('inside', () => 3);
    });
    test('after', () => 4);
  });
  await collectFile('b.spec.js', () => { test('other file', () => 5); });
  assert.deepEqual(collected.map((entry) => entry.id), ['a.spec.js › plain', 'a.spec.js › a rule', 'a.spec.js › phone › inside', 'a.spec.js › after', 'b.spec.js › other file']);
  assert.deepEqual(collected.map((entry) => entry.tag), ['', '@rules', '', '', '']);
  assert.deepEqual(collected.map((entry) => entry.scope.hooks), [[first], [first], [first, second], [first], []]);
  assert.deepEqual(collected.map((entry) => entry.scope.skips.length), [0, 0, 1, 0, 0]);
  assert.deepEqual(collected.map((entry) => entry.scope.use), [{}, {}, { timezoneId: 'UTC' }, {}, {}]);
  assert.deepEqual(collected.map((entry) => entry.body()), [1, 2, 3, 4, 5]);
});

check('collector: test.skip in a test stops it, when it should', () => {
  assert.throws(() => test.skip(true, 'not here'), Skipped);
  assert.doesNotThrow(() => test.skip(false, 'not here'));
});

const PAGE = ['<p>', '<script data-module="a" data-testable>', 'one', '</script>', '<script data-module="b">', 'let x = 1;', '  y();', '</script>', ''];

check('blocksByLine: the block each line is in, or none', () => {
  assert.deepEqual(blocksByLine(PAGE), [null, 'a', 'a', 'a', 'b', 'b', 'b', 'b', null]);
});

check('codeAt: the code of a bug on one line, however many it takes', () => {
  assert.equal(codeAt(PAGE, { start: { line: 5, column: 4 }, end: { line: 5, column: 9 } }), 'x = 1');
  assert.equal(codeAt(PAGE, { start: { line: 5, column: 0 }, end: { line: 6, column: 5 } }), 'let x = 1; y()');
});

/** What a test ran in the dry round. */
const run = (id, project, ...bugs) => ({ id, project, seen: Object.fromEntries(bugs.map((bug) => [bug, 2])) });

check('tour: as few tests as run everything, the one that adds the most first', () => {
  const runs = [run('one', 'desktop', '1'), run('most', 'desktop', '1', '2', '3'), run('two', 'desktop', '2', '3'), run('other', 'desktop', '3', '4')];
  assert.deepEqual(tour(runs).map((r) => r.id), ['most', 'other']);
  assert.deepEqual(tour([]), []);
});

check('planFor: the closest tests, then a tour of the app, then the rest; the desktop before the phone', () => {
  const near = ['a', 'b', 'c', 'd', 'e', 'f'].map((id) => run(id, 'desktop', '1'));
  const dry = [run('phone', 'iphone-chrome', '1'), run('wide', 'desktop', '1', '2', '3'), ...near, run('else', 'desktop', '2')];
  const [one, two, nobody] = planFor([{ id: '1' }, { id: '2' }, { id: '9' }], dry);
  assert.deepEqual(one.tests.map(([id]) => id), ['a', 'b', 'c', 'd', 'e', 'wide', 'phone', 'f']);
  assert.deepEqual(two.tests, [['else', 'desktop'], ['wide', 'desktop']]);
  assert.equal(one.limit, 1200);
  assert.deepEqual(nobody.tests, []);
});

check('shard: every bug in exactly one part', () => {
  const all = Array.from({ length: 23 }, (_, i) => i);
  const parts = Array.from({ length: 8 }, (_, i) => shard(all, `${i + 1}/8`));
  assert.deepEqual(parts.flat().sort((a, b) => a - b), all);
  assert.ok(parts.every((part) => part.length === 2 || part.length === 3));
  assert.deepEqual(shard(all, ''), all);
});
