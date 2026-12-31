/**
 * Stands in for Playwright's `test` while the page mutation test runs (see run.js): the spec files in tests/e2e/ then
 * put their tests in a list, instead of handing them to Playwright. So one test can run again and again,
 * each time on a page with another bug in it, without starting a new browser.
 *
 * It knows the parts of `test` that the spec files use: test, test.describe, test.beforeEach, test.skip and test.use.
 */

/** Thrown when a test skips itself. */
export class Skipped extends Error {}

/** @typedef {{ titles: string[], hooks: Function[], skips: Function[], use: object }} Scope */
/** @type {{ id: string, tag: string, scope: Scope, body: Function }[]} */
export const collected = [];

/** @type {Scope} */
let scope = { titles: [], hooks: [], skips: [], use: {} };

/** Runs `load`, which imports one spec file: its tests go by the name of the file. */
export async function collectFile(file, load) {
  scope = { titles: [file], hooks: [], skips: [], use: {} };
  await load();
}

export function test(title, ...rest) {
  const body = rest.pop();
  const { tag = '' } = rest.pop() || {};
  collected.push({ id: [...scope.titles, title].join(' › '), tag, scope, body });
}

test.beforeEach = (hook) => scope.hooks.push(hook);

/** Options for the browser context of the tests in this block, such as another time zone. */
test.use = (options) => Object.assign(scope.use, options);

test.describe = (title, define) => {
  const outer = scope;
  scope = { titles: [...outer.titles, title], hooks: [...outer.hooks], skips: [...outer.skips], use: { ...outer.use } };
  define();
  scope = outer;
};

/** In a describe block: a function that says when to skip. In a test: whether to skip now. */
test.skip = (when, reason) => {
  if (typeof when === 'function') scope.skips.push(when);
  else if (when) throw new Skipped(reason);
};

/** Slow tests get no extra time here: a page with a bug in it that is that slow counts as noticed. */
test.slow = () => {};
