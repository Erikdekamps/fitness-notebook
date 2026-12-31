/** Tests for the page mutation test itself: how it collects the browser tests, how it knows a bug, which test goes first. */
import { test as check } from 'node:test';
import assert from 'node:assert/strict';
import { collected, collectFile, Skipped, test } from './collector.js';
import { fromFile, keyOf, toFile, update } from './hints.js';
import { blocksByLine, codeAt } from './instrument.js';
import { likeliestFirst, planFor, shard, tour } from './plan.js';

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

check('codeAt: the line of a bug and the one before it, with the changed part marked, however many lines it takes', () => {
  const lines = ['  if (a &&', "      b === '') {", '    c();', '  }'];
  assert.equal(codeAt(lines, { start: { line: 1, column: 12 }, end: { line: 1, column: 14 } }), "if (a && b === «''») {");
  assert.equal(codeAt(lines, { start: { line: 0, column: 6 }, end: { line: 1, column: 14 } }), "if («a && b === ''») {");
  assert.equal(codeAt(lines, { start: { line: 1, column: 16 }, end: { line: 3, column: 3 } }), "if (a && b === '') «{ c(); }»");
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
  const [one, two, nobody] = planFor([{ id: '1' }, { id: '2' }, { id: '9' }], dry, new Map());
  assert.deepEqual(one.tests.map(([id]) => id), ['a', 'b', 'c', 'wide', 'phone', 'd', 'e', 'f']);
  assert.deepEqual(two.tests, [['else', 'desktop'], ['wide', 'desktop']]);
  assert.equal(one.limit, 1200);
  assert.deepEqual(nobody.tests, []);
});

/** A bug as instrument.js describes it. */
const bug = (id, code, block = 'sheet') => ({ id, block, line: Number(id) * 10, code, becomes: 'false' });

check('planFor: the test that noticed a bug the last time goes first, when it still runs that code', () => {
  const dry = ['a', 'b', 'c', 'd', 'e'].flatMap((id) => [run(id, 'desktop', '1', '2'), run(id, 'iphone-chrome', '1')]);
  const bugs = [bug('1', 'if («open»)'), bug('2', 'if («shut»)')];
  const phone = { by: 'e', project: 'iphone-chrome' };
  const [one, two] = planFor(bugs, dry, new Map(bugs.map((b) => [keyOf(b), phone])));
  assert.deepEqual(one.tests.slice(0, 3), [['e', 'iphone-chrome'], ['a', 'desktop'], ['b', 'desktop']]);
  assert.equal(one.tests.length, 10); // and all the others after it, each once
  assert.deepEqual(two.tests.map(([id]) => id), ['a', 'b', 'c', 'd', 'e']); // on the phone nothing runs it any more
});

check('keyOf: another bug has another key, the same one keeps its key when it moves to another line', () => {
  const [one, other] = [bug('1', 'if («open»)'), bug('1', 'if («shut»)')];
  assert.match(keyOf(one), /^[0-9a-f]{8}$/);
  const moved = { ...one, id: '7', line: 999 };
  assert.equal(keyOf(moved), keyOf(one));
  assert.equal(new Set([one, other, { ...one, block: 'wheel' }, { ...one, becomes: 'true' }].map(keyOf)).size, 4);
});

check('hints: what is in the file comes back out, always in the same order', () => {
  const content = { desktop: { 'a.spec.js › one': '11111111 22222222', 'b.spec.js › two': '00000000' }, 'iphone-chrome': { 'a.spec.js › one': '33333333' } };
  const hints = fromFile(content);
  assert.deepEqual(hints.get('22222222'), { by: 'a.spec.js › one', project: 'desktop' });
  assert.equal(hints.size, 4);
  assert.equal(JSON.stringify(toFile(new Map([...hints].reverse()))), JSON.stringify(content));
  assert.deepEqual(toFile(fromFile({})), {});
});

check('update: a bug that had its turn gets its new test, the others keep theirs, and what is not in the app any more goes', () => {
  const [tried, waiting, gone, nobody] = [bug('1', 'a'), bug('2', 'b'), bug('3', 'c'), bug('4', 'd')];
  const old = { by: 'old', project: 'desktop' };
  const hints = new Map([tried, waiting, gone].map((b) => [keyOf(b), old]));
  const next = update(hints, [tried, waiting, nobody], new Map([['1', { by: 'new', project: 'iphone-chrome', error: 'x' }]]));
  assert.deepEqual([...next], [[keyOf(tried), { by: 'new', project: 'iphone-chrome' }], [keyOf(waiting), old]]);
});

check('likeliestFirst: the first few, then the ones that noticed the most in this block', () => {
  const tests = ['a', 'b', 'c', 'd', 'e', 'f', 'g'].map((id) => [id, 'desktop']);
  const by = (id, block, project = 'desktop') => ({ block, noticed: id && { by: id, project } });
  const results = [by('f', 'sheet'), by('e', 'sheet'), by('f', 'sheet'), by('g', 'wheel'), by('g', 'wheel'), by('d', 'sheet', 'iphone-chrome'), by(null, 'sheet')];
  assert.deepEqual(likeliestFirst(tests, 'sheet', results).map(([id]) => id), ['a', 'b', 'c', 'f', 'e', 'd', 'g']);
  assert.deepEqual(likeliestFirst(tests, 'toast', results), tests);
});

check('shard: every bug in exactly one part', () => {
  const all = Array.from({ length: 23 }, (_, i) => i);
  const parts = Array.from({ length: 8 }, (_, i) => shard(all, `${i + 1}/8`));
  assert.deepEqual(parts.flat().sort((a, b) => a - b), all);
  assert.ok(parts.every((part) => part.length === 2 || part.length === 3));
  assert.deepEqual(shard(all, ''), all);
});
