/**
 * Does this version still do everything main does?
 *
 *   npm run test:like-main                       # compare with origin/main
 *   BASE_REF=<commit> npm run test:like-main     # compare with another commit (the workflow passes the PR's base)
 *
 * A pull request brings its own tests, so it could change a test along with what it breaks, or take it out.
 * This takes the tests from main, and lets them loose on the app of this version:
 *
 * 1. Main's browser tests (tests/e2e/ of main) in Chrome, desktop and phone. One that fails is something
 *    that worked on main and works differently here.
 * 2. The hand-over: a notebook written with main's version opens whole in this one, and the other way around,
 *    so an update never loses anything, nor does going back when an update was a mistake.
 * 3. There are not fewer tests than on main.
 *
 * Writes reports/like-main/summary.json, and fails when any of the three is not so. When that is on purpose, see README.md.
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const DIR = `${ROOT}reports/like-main/`;
const MAIN = `${DIR}main/`; // main as it is: its app and its tests
const MIX = `${DIR}main-tests-this-app/`; // main's tests with the app of this version
const BASE_REF = process.env.BASE_REF || 'origin/main';
const PLAYWRIGHT = `${ROOT}node_modules/@playwright/test/cli.js`; // the one of this version, for main's tests too

/** Runs Playwright in a folder. Returns the report, or null when it broke down before there was one. */
function playwright(cwd, name, args, env = {}) {
  const file = `${DIR}${name}.json`;
  rmSync(file, { force: true });
  spawnSync(process.execPath, [PLAYWRIGHT, 'test', '--reporter=dot,json', ...args], {
    cwd,
    env: { ...process.env, PLAYWRIGHT_JSON_OUTPUT_FILE: file, ...env },
    stdio: 'inherit',
  });
  try {
    return JSON.parse(readFileSync(file, 'utf8'));
  } catch {
    return null;
  }
}

/** Every test that ran in a Playwright report: { title, file, device, failed }. A test that passes on its second try did not fail. */
export function testsIn(report) {
  const found = [];
  const walk = (suite, titles) => {
    for (const spec of suite.specs || []) {
      for (const run of spec.tests.filter((t) => t.status !== 'skipped')) found.push({ title: [...titles, spec.title].join(': '), file: spec.file, device: run.projectName, failed: run.status === 'unexpected' });
    }
    for (const child of suite.suites || []) walk(child, [...titles, child.title]);
  };
  for (const suite of report.suites) walk(suite, []); // the outermost suites are the files
  return found;
}

/** What failed, once for each test, however many devices it failed on: [{ title, file, devices }]. */
export function failuresOf(tests) {
  const byTitle = new Map();
  for (const { title, file, device } of tests.filter((test) => test.failed)) {
    const key = `${file} ${title}`;
    if (!byTitle.has(key)) byTitle.set(key, { title, file, devices: [] });
    byTitle.get(key).devices.push(device);
  }
  return [...byTitle.values()];
}

/** How many tests a copy of the repo has: { browser, unit }. */
function countTests(root) {
  const list = spawnSync(process.execPath, [PLAYWRIGHT, 'test', '--list'], { cwd: root, encoding: 'utf8' }).stdout;
  const unit = spawnSync(process.execPath, ['--test', '--test-reporter=tap', 'tests/unit/*.test.js'], { cwd: root, encoding: 'utf8' }).stdout;
  return { browser: Number(list.match(/Total: (\d+) tests/)?.[1] ?? 0), unit: Number(unit.match(/^# tests (\d+)/m)?.[1] ?? 0) };
}

function main() {
  rmSync(DIR, { recursive: true, force: true });
  mkdirSync(MAIN, { recursive: true });
  execFileSync('tar', ['-x', '-C', MAIN], { input: execFileSync('git', ['archive', BASE_REF], { cwd: ROOT, maxBuffer: 1 << 28 }) });
  cpSync(MAIN, MIX, { recursive: true });
  cpSync(`${ROOT}index.html`, `${MIX}index.html`);
  rmSync(`${MIX}fonts`, { recursive: true, force: true });
  cpSync(`${ROOT}fonts`, `${MIX}fonts`, { recursive: true });

  console.log(`\nThe browser tests of ${BASE_REF}, on the app of this version:`);
  const old = playwright(MIX, 'main-tests', ['--project=desktop', '--project=iphone-chrome'], { E2E_PORT: '4203' });
  const tests = old ? testsIn(old) : [];

  console.log('\nThe hand-over of a notebook, from main to this version and back:');
  const over = playwright(ROOT, 'hand-over', ['-c', 'tests/like-main/playwright.config.js'], { MAIN_ROOT: MAIN });

  const summary = {
    base: BASE_REF,
    ran: tests.length,
    different: failuresOf(tests),
    handOver: over ? failuresOf(testsIn(over)) : [{ title: 'the hand-over broke down before it started', file: '', devices: [] }],
    tests: { main: countTests(MAIN), here: countTests(ROOT) },
  };
  if (!tests.length) summary.different.push({ title: "main's tests broke down before they started", file: '', devices: [] });
  writeFileSync(`${DIR}summary.json`, JSON.stringify(summary, null, 2) + '\n');

  const problems = problemsIn(summary);
  console.log(problems.length ? `\nNot like main:\n${problems.map((p) => `  - ${p}`).join('\n')}\n\nWhen that is on purpose, see tests/like-main/README.md.` : `\nOK: all ${tests.length} of main's tests pass here, and a notebook goes over and back whole.`);
  process.exitCode = problems.length ? 1 : 0;
}

/** Everything that is not as on main, a line each. */
export function problemsIn({ different, handOver, tests }) {
  const fewer = (kind) => (tests.here[kind] < tests.main[kind] ? [`there are fewer ${kind} tests: ${tests.here[kind]}, and ${tests.main[kind]} on main`] : []);
  return [
    ...different.map(({ title }) => `works differently: ${title}`),
    ...handOver.map(({ title }) => `saved notebooks: ${title}`),
    ...fewer('browser'),
    ...fewer('unit'),
  ];
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
