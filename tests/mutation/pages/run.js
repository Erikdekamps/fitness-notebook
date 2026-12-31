/**
 * Mutation test of the code that draws the page: would a browser test notice a bug in it?
 *
 *   npm run test:mutation:pages                  # every bug that can be planted: slow, GitHub splits it over machines
 *   npm run test:mutation:pages -- sheet wheel   # only the bugs in these <script data-module> blocks
 *   SHARD=2/8 npm run test:mutation:pages        # the second of eight equal parts
 *   TRIES=20 npm run test:mutation:pages         # give up on a bug after the 20 tests closest to it: quicker, a bit too strict
 *
 * 1. instrument.js plants every bug in a copy of the app, each one switched off.
 * 2. The dry round runs every browser test (Chrome, desktop and phone) once, to learn which test runs which code.
 * 3. The bugs round switches on one bug at a time and runs the tests that touch it, until one fails.
 * 4. A bug that no test noticed fails the check, unless it is in known-survivors.json: the ones that make no
 *    difference anyone could see, each with the reason. A bug is known by its block, its kind, and the code
 *    before and after, never by its line, so the list survives edits elsewhere in index.html.
 *
 * The bugs that were not noticed are written to reports/mutation-pages/survivors.json.
 */
import { spawnSync } from 'node:child_process';
import { readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { instrument } from './instrument.js';
import { DIR, ROOT } from './paths.js';
import { planFor, shard } from './plan.js';

const known = JSON.parse(readFileSync(new URL('./known-survivors.json', import.meta.url), 'utf8'));
const readAll = (folder) => readdirSync(`${DIR}${folder}`).map((file) => JSON.parse(readFileSync(`${DIR}${folder}/${file}`, 'utf8')));

function playwright(round, extraEnv = {}) {
  const args = ['playwright', 'test', '-c', 'tests/mutation/pages/playwright.config.js'];
  return spawnSync('npx', args, { cwd: ROOT, env: { ...process.env, COLLECT_TESTS: '1', ROUND: round, ...extraEnv }, stdio: 'inherit' }).status;
}

const isKnown = (bug) =>
  known.some((k) => k.block === bug.block && k.mutator === bug.mutator && k.original === bug.original && k.replacement === bug.replacement);

async function main() {
  rmSync(DIR, { recursive: true, force: true });
  const blocks = process.argv.slice(2);
  const all = (await instrument()).filter((bug) => !blocks.length || blocks.includes(bug.block));
  const bugs = shard(all.filter((bug) => !isKnown(bug)), process.env.SHARD);
  console.log(`${all.length} bugs can be planted in the page code; ${bugs.length} to try here (${all.filter(isKnown).length} known ones make no difference).`);

  console.log('\nDry round, no bugs yet:');
  if (playwright('dry') !== 0) {
    console.log('\nFAIL: a browser test fails without any bug planted. Fix that first (npm run test:e2e).');
    return 1;
  }
  const plan = planFor(bugs, readAll('dry'));
  const tries = Number(process.env.TRIES) || Infinity;
  writeFileSync(`${DIR}plan.json`, JSON.stringify(plan.filter((bug) => bug.tests.length).map((bug) => ({ ...bug, tests: bug.tests.slice(0, tries) }))));

  console.log('\nOne bug at a time:');
  if (playwright('bugs') !== 0) {
    console.log('\nFAIL: the round with the bugs broke down; see above.');
    return 1;
  }

  const noticed = new Set(readAll('bugs').filter((bug) => bug.noticed).map((bug) => bug.id));
  const tests = new Map(plan.map((bug) => [bug.id, bug.tests.length]));
  const survivors = bugs.filter((bug) => !noticed.has(bug.id)).map((bug) => ({ ...bug, tests: tests.get(bug.id) }));
  writeFileSync(`${DIR}survivors.json`, JSON.stringify(survivors, null, 1));

  for (const bug of survivors) {
    console.log(`NOT NOTICED  ${bug.block}, line ${bug.line} (${bug.tests ? `${bug.tests} tests run it` : 'no test runs it'})  ${bug.mutator}: ${bug.original.slice(0, 90)}  →  ${bug.replacement.slice(0, 60) || '(nothing)'}`);
  }
  if (survivors.length) {
    console.log(`\nFAIL: no browser test noticed ${survivors.length} of ${bugs.length} planted bugs. Add a test that does (tests/e2e/),`);
    console.log('or, when nobody could ever see the difference, add the bug to tests/mutation/pages/known-survivors.json with the reason.');
    return 1;
  }
  console.log(`\nOK: a browser test noticed every one of the ${bugs.length} planted bugs.`);
  return 0;
}

process.exitCode = await main();
