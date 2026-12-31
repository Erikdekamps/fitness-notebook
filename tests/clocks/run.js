/**
 * Runs the unit tests as if it is another day, from now until 2036, and in other parts of the world.
 *
 *   npm run test:clocks
 *
 * A test (or the app) that leans on "this year" works until New Year, and then every pull request fails for something
 * it did not do. Here it fails right away, in the pull request that brings it in. The days are always the same ones,
 * whatever day it is now, so a pull request never fails here because of the date.
 */
import { spawn } from 'node:child_process';
import { availableParallelism } from 'node:os';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const SHIFT = new URL('./shift.js', import.meta.url).href;
const TESTS = 'tests/unit/!(random).test.js'; // the random ones do nothing with dates, and are slow
const pad = (n) => String(n).padStart(2, '0');

const DAYS = [
  ...[2027, 2028].flatMap((year) => Array.from({ length: 12 }, (_, month) => `${year}-${pad(month + 1)}-01T00:00:30`)), // the first of every month, just after midnight
  ...[2029, 2030, 2031, 2032, 2033, 2034, 2035, 2036].map((year) => `${year}-01-01T12:00:00`),
  '2026-12-31T23:59:58', // over New Year while the tests run
  '2028-02-29T12:00:00',
  '2027-03-28T01:59:58', // over the hour that is not there, when the clocks go forward
  '2027-10-31T02:30:00', // in the hour that is there twice
];
const HOME = 'Europe/Amsterdam';
const RUNS = [
  ...DAYS.map((day) => ({ day, zone: HOME })),
  ...['UTC', 'Pacific/Kiritimati', 'America/Los_Angeles', 'Asia/Kolkata'].map((zone) => ({ day: '2027-01-01T00:30:00', zone })),
];

/** Runs the unit tests on one day, in one time zone. Returns the names of the tests that failed, and how many ran. */
function runOn({ day, zone }) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, ['--import', SHIFT, '--test', '--test-reporter=tap', TESTS], {
      cwd: ROOT,
      env: { ...process.env, TZ: zone, PRETEND_NOW: day },
    });
    let out = '';
    child.stdout.on('data', (chunk) => { out += chunk; });
    child.on('close', (code) => {
      const failed = [...out.matchAll(/^\s*not ok \d+ - (.+)$/gm)].map((m) => m[1]);
      const ran = Number(out.match(/^# tests (\d+)/m)?.[1] ?? 0);
      resolve({ day, zone, ran, failed: code !== 0 && !failed.length ? ['the tests broke down'] : failed });
    });
  });
}

const waiting = [...RUNS];
const results = [];
await Promise.all(Array.from({ length: Math.max(2, availableParallelism()) }, async () => {
  while (waiting.length) results.push(await runOn(waiting.shift()));
}));

const bad = results.filter(({ failed, ran }) => failed.length || !ran);
for (const { day, zone, failed } of bad) console.log(`FAIL on ${day} in ${zone}:\n${(failed.length ? failed : ['no test ran']).map((name) => `  - ${name}`).join('\n')}`);
if (bad.length) {
  console.log(`\nFAIL: these tests pass today and break by themselves later. Work out dates from today, or give the test a day of its own.`);
  process.exitCode = 1;
} else {
  console.log(`OK: ${results[0].ran} unit tests pass on ${DAYS.length} other days until 2036, and in ${new Set(RUNS.map((r) => r.zone)).size} time zones.`);
}
