/**
 * Writes the pull request comment of the screenshot check, from reports/screens/summary.json.
 *
 *   node tests/screens/comment.js <url of the folder with base/ and head/> [approved]  > comment.md
 *
 * Screens that changed or are new get a picture: main on the left, this pull request on the right.
 * `approved` says the label "looks changed on purpose" is on the pull request.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export const MARKER = '<!-- screenshot-check -->';
export const LABEL = 'looks changed on purpose';
const SUMMARY = fileURLToPath(new URL('../../reports/screens/summary.json', import.meta.url));

const img = (src, alt) => `<img src="${src}" width="260" alt="${alt}">`;

/** The comment, in Markdown. */
export function comment({ screens }, url, approved) {
  const shown = screens.filter((s) => s.result !== 'same');
  const same = screens.filter((s) => s.result === 'same');
  const lines = [MARKER, '## How it looks', '', 'iPhone 13 screen, Safari (WebKit). Main on the left, this pull request on the right.', ''];
  if (!shown.length) {
    lines.push(`**No visible changes.** All ${screens.length} screens look the same as main.`);
  } else {
    lines.push('| Screen | Main | This pull request |', '|---|---|---|');
    for (const { name, result } of shown) {
      const before = result === 'new' ? '_not in main_' : img(`${url}/base/${name}.png`, `${name} on main`);
      const after = result === 'broken' ? '_no screenshot: the test failed before it_' : img(`${url}/head/${name}.png`, `${name} in this pull request`);
      lines.push(`| **${name}**<br>${result} | ${before} | ${after} |`);
    }
    lines.push('');
    if (same.length) lines.push(`Looks the same as main: ${same.map((s) => s.name).join(', ')}.`, '');
    lines.push(approved
      ? `The label **${LABEL}** is on: the check passes.`
      : `The check fails until this is on purpose. If it is, add the label **${LABEL}**.`);
  }
  return lines.join('\n') + '\n';
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [url, approved] = process.argv.slice(2);
  process.stdout.write(comment(JSON.parse(readFileSync(SUMMARY, 'utf8')), url, approved === 'approved'));
}
