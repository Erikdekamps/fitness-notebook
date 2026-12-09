/**
 * The screenshot check: does any screen look different from main?
 *
 *   npm run test:screens                       # compare with origin/main
 *   BASE_REF=<commit> npm run test:screens     # compare with another commit (the workflow passes the PR's base)
 *
 * 1. Takes main out of git, into reports/screens/base-app/, and takes its screenshots (reports/screens/base/).
 * 2. Takes the screenshots of this copy (reports/screens/head/) and compares each with main's.
 * 3. Writes reports/screens/summary.json: per screen, "same", "changed", "new" (not in main) or "broken"
 *    (no screenshot: the test failed before it), and fails when any screen is not "same".
 *
 * Both sides run on this machine, one after the other, so there are no saved screenshots to keep up to date.
 * Where a screen changed, reports/screens/results/ has the diff (Playwright's -actual, -expected, -diff).
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const DIR = `${ROOT}reports/screens/`;
const BASE_REF = process.env.BASE_REF || 'origin/main';

/** Runs the screenshot tests against one side. Returns Playwright's exit code. */
function shoot(side, appRoot, extra = []) {
  const args = ['playwright', 'test', '-c', 'tests/screens/playwright.config.js', ...extra];
  const env = { ...process.env, SCREENS_SIDE: side, APP_ROOT: appRoot };
  return spawnSync('npx', args, { cwd: ROOT, env, stdio: 'inherit' }).status;
}

/** The screens, in order, with whether each passed: from Playwright's JSON report of one side. */
function screensIn(report) {
  const out = [];
  const walk = (suite) => {
    for (const spec of suite.specs || []) out.push({ name: spec.title, ok: spec.ok });
    for (const child of suite.suites || []) walk(child);
  };
  for (const suite of report.suites) walk(suite);
  return out;
}

/** What happened to one screen: same, changed, new or broken. */
export function verdict({ ok, hasBase, hasHead }) {
  if (!hasHead) return 'broken';
  if (!hasBase) return 'new';
  return ok ? 'same' : 'changed';
}

function main() {
  rmSync(DIR, { recursive: true, force: true });
  mkdirSync(`${DIR}base-app`, { recursive: true });
  const archive = execFileSync('git', ['archive', BASE_REF], { cwd: ROOT, maxBuffer: 1 << 28 });
  execFileSync('tar', ['-x', '-C', `${DIR}base-app`], { input: archive });

  console.log(`\nScreenshots of ${BASE_REF}:`);
  shoot('base', `${DIR}base-app`, ['--update-snapshots=all']); // a screen main does not have fails here: it is "new"
  console.log('\nScreenshots of this copy, compared:');
  shoot('head', ROOT);

  const report = JSON.parse(readFileSync(`${DIR}head.json`, 'utf8'));
  const screens = screensIn(report).map(({ name, ok }) => {
    const hasBase = existsSync(`${DIR}base/${name}.png`);
    const hasHead = existsSync(`${DIR}head/${name}.png`);
    return { name, result: verdict({ ok, hasBase, hasHead }) };
  });
  writeFileSync(`${DIR}summary.json`, JSON.stringify({ base: BASE_REF, screens }, null, 2) + '\n');

  console.log('\nScreens compared with main:');
  for (const s of screens) console.log(`  ${s.result.padEnd(8)} ${s.name}`);
  const different = screens.filter((s) => s.result !== 'same');
  if (different.length) {
    console.log(`\n${different.length} screen(s) look different from main. When that is on purpose, see tests/screens/README.md.`);
    process.exitCode = 1;
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
