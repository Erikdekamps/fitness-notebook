/**
 * The bugs round: one Playwright test for each planted bug. It runs the browser tests that touch the code of the bug,
 * the ones closest to it first, until one fails: that one noticed the bug. A bug no test notices is written down;
 * run.js says what to do with it.
 */
import { test, expect } from '@playwright/test';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { TESTS } from './load-tests.js';
import { DIR } from './paths.js';
import { runTest } from './run-test.js';

const plan = JSON.parse(readFileSync(`${DIR}plan.json`, 'utf8'));
mkdirSync(`${DIR}bugs`, { recursive: true });

for (const { id: bug, block, line, limit, tests } of plan) {
  test(`${block}, line ${line}: mutant ${bug}`, async ({ browser, baseURL }, testInfo) => {
    let noticed = null;
    for (const [id, project] of tests) {
      const result = await runTest(TESTS.get(id), project, { browser, baseURL, testInfo, bug, limit });
      if (result.skipped || result.ok) continue;
      noticed = { by: id, project, error: result.error };
      break;
    }
    writeFileSync(`${DIR}bugs/${bug}.json`, JSON.stringify({ id: bug, noticed }));
    expect(tests.length).toBeGreaterThan(0);
  });
}
