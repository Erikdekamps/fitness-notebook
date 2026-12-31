/**
 * Which browser test noticed each planted bug the last time: noticed-by.json. The next time that test goes first, and the
 * check takes ten minutes instead of an hour.
 *
 * It is a hint, no more. When that test does not notice the bug any more, all the others get their turn, as always.
 * So an old file, or none, makes the check slow, never wrong. run.js keeps it up to date with every bug it tries.
 *
 * In the file: project → test → the keys of the bugs it noticed. A bug has a key made of its block, its code and what that
 * becomes, not of its line: so it stays the same when the code around it moves.
 */
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';

const FILE = new URL('./noticed-by.json', import.meta.url);

/** @typedef {{ by: string, project: string }} Noticed  the id of a test, and the device it ran on */

/** The key of a bug: eight letters and digits. Two bugs with the same one would only share a hint. */
export const keyOf = ({ block, code, becomes }) => createHash('sha256').update(JSON.stringify([block, code, becomes])).digest('hex').slice(0, 8);

/** What is in the file, as a map: key of the bug → the test that noticed it. */
export function fromFile(content) {
  /** @type {Map<string, Noticed>} */
  const hints = new Map();
  for (const [project, tests] of Object.entries(content)) {
    for (const [by, keys] of Object.entries(tests)) {
      for (const key of keys.split(' ')) hints.set(key, { by, project });
    }
  }
  return hints;
}

/** The other way around, everything in order of the alphabet: the same hints always make the same file. */
export function toFile(hints) {
  const content = {};
  for (const [key, { by, project }] of [...hints].sort(([a], [b]) => (a < b ? -1 : 1))) {
    content[project] ??= {};
    content[project][by] = content[project][by] ? `${content[project][by]} ${key}` : key;
  }
  const sorted = (object) => Object.fromEntries(Object.entries(object).sort(([a], [b]) => (a < b ? -1 : 1)));
  return sorted(Object.fromEntries(Object.entries(content).map(([project, tests]) => [project, sorted(tests)])));
}

/**
 * The hints after a round. `planted`: every bug there is in the app now, so what is not in it any more goes;
 * `noticed`: what this round found, id of the bug → the test. A bug that had no turn keeps the hint it had.
 */
export function update(hints, planted, noticed) {
  const next = new Map();
  for (const bug of planted) {
    const key = keyOf(bug);
    const found = noticed.get(bug.id) || hints.get(key);
    if (found) next.set(key, { by: found.by, project: found.project });
  }
  return next;
}

export const readHints = () => fromFile(existsSync(FILE) ? JSON.parse(readFileSync(FILE, 'utf8')) : {});
export const writeHints = (hints) => writeFileSync(FILE, `${JSON.stringify(toFile(hints), null, 1)}\n`);
