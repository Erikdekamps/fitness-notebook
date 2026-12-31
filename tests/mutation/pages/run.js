/**
 * Mutation test of the code that draws the page: would a browser test notice a bug in it?
 *
 *   npm run test:mutation:pages                  # every bug that can be planted: slow, GitHub splits it over machines
 *   npm run test:mutation:pages -- sheet wheel   # only the bugs in these <script data-module> blocks
 *   npm run test:mutation:pages -- 3301 3405     # only the bugs on these lines of index.html
 *   SHARD=2/8 npm run test:mutation:pages        # the second of eight equal parts
 *
 * 1. instrument.js plants every bug in a copy of the app, each one switched off.
 * 2. The dry round runs every browser test (Chrome, desktop and phone) once, to learn which test runs which code.
 * 3. The bugs round switches on one bug at a time and runs the tests that touch it, until one fails: the likeliest first,
 *    and before all of them the one that noticed it the last time (hints.js).
 * 4. A bug that no test noticed fails the check, unless it is in known-survivors.json: the ones that make no
 *    difference anyone could see, each with the reason. A bug is known by its block, its line of code (and the one
 *    before it) with the changed part between « and », and what that becomes; never by the number of the line,
 *    so the list survives edits elsewhere in index.html. One that is not in the code any more has to go from the list.
 *
 * The bugs that were not noticed are written to reports/mutation-pages/survivors.json.
 */
import { spawnSync } from 'node:child_process';
import { readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { keyOf, readHints, update, writeHints } from './hints.js';
import { instrument } from './instrument.js';
import { DIR, ROOT } from './paths.js';
import { planFor, shard } from './plan.js';

const known = JSON.parse(readFileSync(new URL('./known-survivors.json', import.meta.url), 'utf8'));
const readAll = (folder) => readdirSync(`${DIR}${folder}`).filter((file) => file.endsWith('.json')).map((file) => JSON.parse(readFileSync(`${DIR}${folder}/${file}`, 'utf8')));

function playwright(round, extraEnv = {}) {
  const args = ['playwright', 'test', '-c', 'tests/mutation/pages/playwright.config.js'];
  return spawnSync('npx', args, { cwd: ROOT, env: { ...process.env, COLLECT_TESTS: '1', ROUND: round, ...extraEnv }, stdio: 'inherit' }).status;
}

const same = (a, b) => a.block === b.block && a.code === b.code && a.becomes === b.becomes;
const isKnown = (bug) => known.some((k) => same(k, bug));
/** A long line of code, cut down to the part around what changes. */
const short = (code) => code.replace(/^.{40,}(?=.{30}«)/, '…').replace(/«(.{80}).+»/, '«$1…»').replace(/(».{30}).+$/, '$1…');

async function main() {
  rmSync(DIR, { recursive: true, force: true });
  const only = process.argv.slice(2); // names of blocks, or numbers of lines
  const planted = await instrument();
  const gone = known.filter((k) => !planted.some((bug) => same(k, bug)));
  for (const k of gone) console.log(`NOT IN THE CODE ANY MORE, take it out of known-survivors.json:  ${k.block}  ${k.code}  →  ${k.becomes}`);
  if (gone.length) return 1;
  const all = planted.filter((bug) => !only.length || only.includes(bug.block) || only.includes(String(bug.line)));
  const bugs = shard(all.filter((bug) => !isKnown(bug)), process.env.SHARD);
  console.log(`${all.length} bugs can be planted in the page code; ${bugs.length} to try here (${all.filter(isKnown).length} known ones make no difference).`);

  console.log('\nDry round, no bugs yet:');
  if (playwright('dry') !== 0) {
    console.log('\nFAIL: a browser test fails without any bug planted. Fix that first (npm run test:e2e).');
    return 1;
  }
  const hints = readHints();
  const plan = planFor(bugs, readAll('dry'), hints);
  writeFileSync(`${DIR}plan.json`, JSON.stringify(plan.filter((bug) => bug.tests.length)));
  writeFileSync(`${DIR}last-time.json`, JSON.stringify(planted.map((bug) => ({ block: bug.block, noticed: hints.get(keyOf(bug)) }))));

  console.log('\nOne bug at a time:');
  if (playwright('bugs') !== 0) {
    console.log('\nFAIL: the round with the bugs broke down; see above.');
    return 1;
  }

  const noticed = new Map(readAll('bugs').filter((bug) => bug.noticed).map((bug) => [bug.id, bug.noticed]));
  writeHints(update(hints, planted, noticed));
  const tests = new Map(plan.map((bug) => [bug.id, bug.tests.length]));
  const survivors = bugs.filter((bug) => !noticed.has(bug.id)).map((bug) => ({ ...bug, tests: tests.get(bug.id) }));
  writeFileSync(`${DIR}survivors.json`, JSON.stringify(survivors, null, 1));

  for (const bug of survivors) {
    console.log(`NOT NOTICED  ${bug.block}, line ${bug.line} (${bug.tests ? `${bug.tests} tests run it` : 'no test runs it'})  ${short(bug.code)}  →  ${bug.becomes.slice(0, 60) || '(nothing)'}`);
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
