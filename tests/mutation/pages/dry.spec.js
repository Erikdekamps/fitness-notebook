/** The dry round: every browser test on a page without a bug, to learn which test runs which code, and how long it takes. */
import { test, expect } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { TESTS } from './load-tests.js';
import { DIR } from './paths.js';
import { DEVICES, runTest } from './run-test.js';

let number = 0;
for (const project of Object.keys(DEVICES)) {
  for (const [id, entry] of TESTS) {
    const file = `${DIR}dry/${number++}.json`;
    test(`${project} › ${id}`, async ({ browser, baseURL }, testInfo) => {
      const result = await runTest(entry, project, { browser, baseURL, testInfo });
      if (result.skipped) return;
      expect(result.error ?? '', 'a test that fails without any bug').toBe('');
      mkdirSync(`${DIR}dry`, { recursive: true });
      writeFileSync(file, JSON.stringify({ id, project, ms: result.ms, seen: result.seen }));
    });
  }
}
