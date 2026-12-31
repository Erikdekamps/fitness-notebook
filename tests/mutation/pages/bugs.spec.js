/**
 * The bugs round: one Playwright test for each planted bug. It runs the browser tests that touch the code of the bug
 * until one fails: that one noticed the bug. A bug no test notices is written down; run.js says what to do with it.
 */
import { test, expect } from '@playwright/test';
import { mkdirSync, readdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { TESTS } from './load-tests.js';
import { DIR } from './paths.js';
import { likeliestFirst } from './plan.js';
import { runTest } from './run-test.js';

/**
 * A browser test can fail by chance, once in a thousand times or so. Over all the tests that would hide many a bug that
 * nobody notices. So a test only counts as noticing it when it fails twice; the first few go without, that is quicker.
 */
const SURE = 5;

const plan = JSON.parse(readFileSync(`${DIR}plan.json`, 'utf8'));
const DONE = `${DIR}bugs/`;
mkdirSync(DONE, { recursive: true });

/** What came out for the bugs tried so far, also by the other workers: file name → { id, block, noticed }. And the last time. */
const results = new Map(JSON.parse(readFileSync(`${DIR}last-time.json`, 'utf8')).map((result, i) => [i, result]));
function resultsSoFar() {
  for (const file of readdirSync(DONE)) {
    if (file.endsWith('.json') && !results.has(file)) results.set(file, JSON.parse(readFileSync(DONE + file, 'utf8')));
  }
  return [...results.values()];
}

for (const { id: bug, block, line, limit, tests } of plan) {
  test(`${block}, line ${line}: mutant ${bug}`, async ({ browser, baseURL }, testInfo) => {
    let noticed = null;
    let tried = 0;
    for (const [id, project] of likeliestFirst(tests, block, resultsSoFar())) {
      const run = () => runTest(TESTS.get(id), project, { browser, baseURL, testInfo, bug, limit });
      let result = await run();
      if (++tried > SURE && !result.ok && !result.skipped) result = await run();
      if (result.skipped || result.ok) continue;
      noticed = { by: id, project, error: result.error };
      break;
    }
    writeFileSync(`${DONE}${bug}.part`, JSON.stringify({ id: bug, block, noticed }));
    renameSync(`${DONE}${bug}.part`, `${DONE}${bug}.json`); // whole at once, for the other workers read it
    expect(tests.length).toBeGreaterThan(0);
  });
}
