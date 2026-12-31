/**
 * Are the checks the same as on main? A pull request that changes the checks changes what "green" means.
 *
 *   node tests/like-main/same-checks.js files.json [approved]  > comment.md
 *
 * files.json is what GitHub says the pull request changes (GET /repos/…/pulls/12/files). `approved` says the label
 * "checks changed on purpose" is on. Writes the comment for the pull request, and ends with 1 when a check changed.
 * .github/workflows/checks-changed.yml runs it, always as it is on main.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export const MARKER = '<!-- checks-changed -->';
export const LABEL = 'checks changed on purpose';

/**
 * The files that decide what passes. Not the tests themselves: those change with the app, and main's own tests
 * have to pass on the new version all the same (run.js).
 */
const CHECKS = [
  /^\.github\//,
  /^(package|jsconfig)\.json$/,
  /^(playwright|eslint|stryker)\.config\.\w+$/,
  /^tests\/(clocks|crap|like-main|mutation|site|types)\//,
  /^tests\/screens\/(?!screens\.spec\.js$)/,
  /^tests\/e2e\/(fixtures|global-setup|server|slow-steps)\.js$/,
];

/** A new version of a tool in package.json, or of an action in a workflow: what Dependabot changes. It changes no check. */
const NEW_VERSION = /^\s*("[\w@/.-]+": "\^?\d+\.\d+\.\d+",?|(- )?uses: [\w./-]+@[\w.]+)$/;

/** Which test to try first: that makes a check quicker, never weaker (tests/mutation/pages/hints.js). */
const HINTS = 'tests/mutation/pages/noticed-by.json';

const isCheck = (name) => !name.endsWith('.md') && name !== HINTS && CHECKS.some((pattern) => pattern.test(name));

/** The lines a change takes out or puts in, or null when GitHub does not show them (too many). */
function changedLines(patch) {
  if (typeof patch !== 'string') return null;
  return patch.split('\n').filter((line) => /^[-+]/.test(line)).map((line) => line.slice(1));
}

/** The files of a pull request in which a check changes. */
export function changedChecks(files) {
  return files.filter(({ filename, previous_filename: before = filename, status, patch }) => {
    if (!isCheck(filename) && !isCheck(before)) return false;
    const lines = changedLines(patch);
    return status !== 'modified' || !lines || lines.some((line) => !NEW_VERSION.test(line));
  });
}

/** The comment, in Markdown. */
export function comment(changed, approved) {
  const lines = [MARKER, '## The checks', ''];
  if (!changed.length) return [...lines, '**The checks are the same as on main.**', ''].join('\n');
  lines.push(
    '**This changes the checks themselves**, and with them what "green" means:',
    '',
    ...changed.map(({ filename, additions, deletions }) => `- \`${filename}\` (${additions} lines in, ${deletions} out)`),
    '',
    approved
      ? `The label **${LABEL}** is on: the check passes.`
      : `The pull request says why. If you agree, add the label **${LABEL}**. If it does not say why, ask.`,
    '',
  );
  return lines.join('\n');
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [file, approved] = process.argv.slice(2);
  const changed = changedChecks(JSON.parse(readFileSync(file, 'utf8')));
  process.stdout.write(comment(changed, approved === 'approved'));
  process.exitCode = changed.length ? 1 : 0;
}
