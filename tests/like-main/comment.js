/**
 * Writes the pull request comment of the check "like main", from reports/like-main/summary.json.
 *
 *   node tests/like-main/comment.js [approved]  > comment.md
 *
 * `approved` says the label "works differently on purpose" is on the pull request.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { problemsIn } from './run.js';

export const MARKER = '<!-- like-main-check -->';
export const LABEL = 'works differently on purpose';
const SUMMARY = fileURLToPath(new URL('../../reports/like-main/summary.json', import.meta.url));

/** Text from a test, safe in Markdown: a title may hold a star or a tag. */
const plain = (text) => text.replace(/[\\`*_<>[\]|#@]/g, (c) => `\\${c}`);

/** The comment, in Markdown. */
export function comment(summary, approved) {
  const lines = [MARKER, '## How it works', ''];
  if (!problemsIn(summary).length) {
    lines.push(`**Everything works as on main.** All ${summary.ran} of main's own tests pass on this version, and a notebook goes over to it and back whole.`);
    return lines.join('\n') + '\n';
  }
  if (summary.different.length) {
    lines.push('**This works on main, and works differently here:**', '', ...summary.different.map(({ title }) => `- ${plain(title)}`), '');
  }
  if (summary.handOver.length) {
    lines.push('**Saved notebooks are at risk.** This goes wrong between main and this version:', '', ...summary.handOver.map(({ title }) => `- ${plain(title)}`), '');
  }
  for (const kind of ['browser', 'unit']) {
    if (summary.tests.here[kind] < summary.tests.main[kind]) lines.push(`There are fewer ${kind} tests: ${summary.tests.here[kind]}, and ${summary.tests.main[kind]} on main.`, '');
  }
  lines.push(approved
    ? `The label **${LABEL}** is on: the check passes.`
    : `The check fails until this is on purpose. If every line above is what you want, add the label **${LABEL}**.`);
  return lines.join('\n') + '\n';
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  process.stdout.write(comment(JSON.parse(readFileSync(SUMMARY, 'utf8')), process.argv[2] === 'approved'));
}
