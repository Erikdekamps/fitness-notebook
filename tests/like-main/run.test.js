/** Tests for the check "like main" itself: if it misses a failure, the check means nothing. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { comment, LABEL, MARKER } from './comment.js';
import { failuresOf, problemsIn, testsIn } from './run.js';

const run = (projectName, status) => ({ projectName, status });
const REPORT = {
  suites: [{
    title: 'plans.spec.js',
    specs: [
      { title: 'drag a machine', file: 'plans.spec.js', tests: [run('desktop', 'unexpected'), run('iphone-chrome', 'unexpected')] },
      { title: 'a tap opens it', file: 'plans.spec.js', tests: [run('desktop', 'expected'), run('iphone-chrome', 'flaky')] },
    ],
    suites: [{ title: 'phone', specs: [{ title: 'a swipe', file: 'plans.spec.js', tests: [run('desktop', 'skipped'), run('iphone-chrome', 'unexpected')] }] }],
  }],
};
const FINE = { ran: 270, different: [], handOver: [], tests: { main: { browser: 281, unit: 276 }, here: { browser: 300, unit: 276 } } };

test('testsIn: every test that ran, on each device, also inside a describe block', () => {
  assert.deepEqual(testsIn(REPORT).map(({ title, device, failed }) => [title, device, failed]), [
    ['drag a machine', 'desktop', true],
    ['drag a machine', 'iphone-chrome', true],
    ['a tap opens it', 'desktop', false],
    ['a tap opens it', 'iphone-chrome', false], // it passed on its second try
    ['phone: a swipe', 'iphone-chrome', true],
  ]);
});

test('failuresOf: each test once, with the devices it failed on', () => {
  assert.deepEqual(failuresOf(testsIn(REPORT)), [
    { title: 'drag a machine', file: 'plans.spec.js', devices: ['desktop', 'iphone-chrome'] },
    { title: 'phone: a swipe', file: 'plans.spec.js', devices: ['iphone-chrome'] },
  ]);
});

test('problemsIn: nothing when all is as on main, or better', () => {
  assert.deepEqual(problemsIn(FINE), []);
});

test('problemsIn: what works differently, what goes wrong with a notebook, and tests that are gone', () => {
  const problems = problemsIn({
    ...FINE,
    different: [{ title: 'drag a machine' }],
    handOver: [{ title: 'an update keeps everything' }],
    tests: { main: { browser: 281, unit: 276 }, here: { browser: 280, unit: 275 } },
  });
  assert.deepEqual(problems, [
    'works differently: drag a machine',
    'saved notebooks: an update keeps everything',
    'there are fewer browser tests: 280, and 281 on main',
    'there are fewer unit tests: 275, and 276 on main',
  ]);
});

test('comment: short when all is well; else every difference, and what to do about it', () => {
  assert.match(comment(FINE, false), /Everything works as on main/);
  assert.ok(comment(FINE, false).startsWith(MARKER));
  const text = comment({ ...FINE, different: [{ title: 'a <b>star</b> * and @someone' }] }, false);
  assert.ok(text.startsWith(MARKER));
  assert.ok(text.includes('- a \\<b\\>star\\</b\\> \\* and \\@someone')); // no tag, no list, nobody called
  assert.ok(text.includes(`add the label **${LABEL}**`));
  assert.ok(comment({ ...FINE, different: [{ title: 'x' }] }, true).includes('the check passes'));
});
