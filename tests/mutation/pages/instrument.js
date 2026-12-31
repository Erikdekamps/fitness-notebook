/**
 * Makes a copy of the app with every possible bug in it, each one switched off.
 *
 * Stryker's own instrumenter plants the bugs ("mutants"): small changes such as `<` into `<=`, a line taken out,
 * or a text left empty. A page switches one on with `window.__stryker__ = { activeMutant: '17' }` before it loads.
 * Only the blocks that draw the page get them; the logic blocks (data-testable) have their own mutation test.
 *
 * Writes reports/mutation-pages/app/ (the copy) and reports/mutation-pages/mutants.json (what each bug is).
 */
import { cpSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { Instrumenter } from '@stryker-mutator/instrumenter';
import { isLogic } from '../ignore-page-blocks.js';
import { DIR, ROOT } from './paths.js';

const quiet = () => {};
const logger = { debug: quiet, trace: quiet, info: quiet, warn: quiet, error: console.error, fatal: console.error, isDebugEnabled: () => false, isTraceEnabled: () => false };

/** The name of the <script data-module> block each line of index.html is in, by line number (the first line is 0). */
export function blocksByLine(lines) {
  let block = null;
  return lines.map((line) => {
    const open = line.match(/^<script data-module="([^"]+)"/);
    if (open) block = open[1];
    const here = block;
    if (line.startsWith('</script>')) block = null;
    return here;
  });
}

const flat = (text) => text.replace(/\s+/g, ' ').trim();

/** The code between two places in index.html, on one line. */
export function codeAt(lines, { start, end }) {
  if (start.line === end.line) return flat(lines[start.line].slice(start.column, end.column));
  return flat([lines[start.line].slice(start.column), ...lines.slice(start.line + 1, end.line), lines[end.line].slice(0, end.column)].join('\n'));
}

export async function instrument() {
  const html = readFileSync(`${ROOT}index.html`, 'utf8');
  const logicBlocks = { shouldIgnore: (path) => (path.isProgram() && isLogic(path) ? 'logic: has its own mutation test' : undefined) };
  const options = /** @type {any} */ ({ plugins: null, excludedMutations: [], ignorers: [logicBlocks] });
  const { files, mutants } = await new Instrumenter(/** @type {any} */ (logger)).instrument([{ name: 'index.html', content: html, mutate: true }], options);

  mkdirSync(`${DIR}app`, { recursive: true });
  writeFileSync(`${DIR}app/index.html`, files[0].content);
  cpSync(`${ROOT}fonts`, `${DIR}app/fonts`, { recursive: true });

  const lines = html.split('\n');
  const blockAt = blocksByLine(lines);
  const list = mutants
    .filter((m) => m.status !== 'Ignored')
    .map((m) => ({
      id: m.id,
      block: blockAt[m.location.start.line],
      line: m.location.start.line + 1,
      mutator: m.mutatorName,
      original: codeAt(lines, m.location),
      replacement: flat(m.replacement),
    }));
  writeFileSync(`${DIR}mutants.json`, JSON.stringify(list, null, 1));
  return list;
}
