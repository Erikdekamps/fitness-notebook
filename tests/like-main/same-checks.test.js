/** Tests for the guard on the checks: what it lets through, nobody looks at. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { changedChecks, comment, LABEL, MARKER } from './same-checks.js';

const file = (filename, patch, more = {}) => ({ filename, patch, status: 'modified', additions: 1, deletions: 1, ...more });
const names = (...files) => changedChecks(files).map((f) => f.filename);

test('the app, its tests, its texts and pictures may change', () => {
  assert.deepEqual(names(
    file('index.html', '-a\n+b'), file('README.md', '-a\n+b'), file('AGENTS.md', '-a\n+b'), file('design/01.png'),
    file('tests/unit/notebook.test.js', '-a\n+b'), file('tests/e2e/plans.spec.js', '-a\n+b'), file('tests/e2e/app.js', '-a\n+b'),
    file('tests/e2e/old-notebooks/2027-01-01.json', '+{}', { status: 'added' }),
    file('tests/screens/screens.spec.js', '-a\n+b'), file('tests/screens/README.md', '-a\n+b'),
    file('tests/mutation/pages/noticed-by.json', '-a\n+b'), // only which test goes first
    file('package-lock.json', '-a\n+b'),
  ), []);
});

test('what decides what passes may not: the workflows, the limits, the lists of bugs that may live', () => {
  const guarded = [
    '.github/workflows/test.yml', '.github/actions/on-purpose/action.yml', '.github/comment.sh', 'playwright.config.js', 'stryker.config.mjs', 'eslint.config.js',
    'jsconfig.json', 'package.json', 'tests/crap/crap.js', 'tests/mutation/known-survivors.json', 'tests/mutation/pages/known-survivors.json',
    'tests/like-main/run.js', 'tests/like-main/same-checks.js', 'tests/screens/run.js', 'tests/clocks/run.js', 'tests/e2e/fixtures.js',
  ];
  assert.deepEqual(names(...guarded.map((name) => file(name, '-a\n+b'))), guarded);
});

test('a new version of a tool or an action may', () => {
  assert.deepEqual(names(
    file('package.json', '@@ -34,3 +34,3 @@\n     "@eslint/js": "10.0.1",\n-    "@playwright/test": "1.66.0",\n+    "@playwright/test": "1.67.0",\n-    "typescript": "7.0.2"\n+    "typescript": "7.0.3"'),
    file('.github/workflows/test.yml', '@@ -1 +1 @@\n-        uses: actions/checkout@v7\n+        uses: actions/checkout@v8\n-      - uses: actions/setup-node@v7.1\n+      - uses: actions/setup-node@v8'),
  ), []);
});

test('but not with something else next to it', () => {
  assert.deepEqual(names(file('package.json', '-    "eslint": "10.17.0",\n+    "eslint": "10.18.0",\n-    "lint": "eslint .",\n+    "lint": "true",')), ['package.json']);
  assert.deepEqual(names(file('package.json', '+    "left-pad": "github:someone/left-pad",')), ['package.json']);
  assert.deepEqual(names(file('.github/workflows/test.yml', '-        uses: actions/checkout@v7\n+        uses: actions/checkout@v8\n+        continue-on-error: true')), ['.github/workflows/test.yml']);
});

test('a check that is taken away, moved, new, or changed too much to show counts too', () => {
  assert.deepEqual(names(file('tests/crap/crap.js', '-a', { status: 'removed' })), ['tests/crap/crap.js']);
  assert.deepEqual(names(file('old/crap.js', undefined, { status: 'renamed', previous_filename: 'tests/crap/crap.js' })), ['old/crap.js']);
  assert.deepEqual(names(file('.github/workflows/extra.yml', '+      - uses: actions/checkout@v7', { status: 'added' })), ['.github/workflows/extra.yml']);
  assert.deepEqual(names(file('tests/mutation/pages/known-survivors.json')), ['tests/mutation/pages/known-survivors.json']);
});

test('comment: which checks, and what to do about it', () => {
  assert.match(comment([], false), /The checks are the same as on main/);
  const changed = [file('tests/crap/crap.js', '-a\n+b', { additions: 3, deletions: 2 })];
  assert.ok(comment(changed, false).startsWith(MARKER));
  assert.match(comment(changed, false), /- `tests\/crap\/crap\.js` \(3 lines in, 2 out\)/);
  assert.ok(comment(changed, false).includes(`add the label **${LABEL}**`));
  assert.match(comment(changed, true), /the check passes/);
});
