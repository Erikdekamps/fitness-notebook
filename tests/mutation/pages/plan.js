/** Which bugs this machine tries, and with which browser tests. */
import { keyOf } from './hints.js';

const CLOSEST = 3; // so many tests that are about the code itself come first

/** How many bugs' places a test ran: the fewer, the more it is about just that code. */
const reach = (run) => Object.keys(run.seen).length;

/**
 * Tests that together run everything all of them run, as few as possible: each next one is the one that adds the most
 * to those before it.
 */
export function tour(runs) {
  const left = new Set(runs.flatMap((run) => Object.keys(run.seen)));
  const waiting = new Set(runs);
  const picked = [];
  while (left.size) {
    let best = null;
    let most = 0;
    for (const run of waiting) {
      let adds = 0;
      for (const id in run.seen) if (left.has(id)) adds++;
      if (adds > most) [best, most] = [run, adds];
    }
    picked.push(best);
    waiting.delete(best);
    for (const id in best.seen) left.delete(id);
  }
  return picked;
}

/**
 * The bugs to try, each with the tests that touch its code: { id, block, line, limit, tests: [[test id, project]] }.
 * The tests are in the order that finds a bug soonest. First the one that noticed it the last time, and the few that are
 * closest to the code. Then a tour of the whole app: a button that does nothing any more is a bug in code that every test
 * runs, but only a test that uses the button notices. Then the rest. In each group the desktop comes first: it is quicker.
 *
 * `dry`: what each test ran in the dry round, { id, project, seen: { bug id: times } }. `hints`: see hints.js. `limit`: how
 * often the code of the bug may run before it counts as a loop that never ends.
 */
export function planFor(bugs, dry, hints) {
  const onPhone = (run) => Number(run.project !== 'desktop');
  const closest = [...dry].sort((a, b) => onPhone(a) - onPhone(b) || reach(a) - reach(b));
  const round = [...tour(dry.filter((run) => !onPhone(run))), ...tour(dry.filter(onPhone))];
  return bugs.map((bug) => {
    const { id, block, line } = bug;
    const touching = (runs) => runs.filter((run) => run.seen[id]);
    const near = touching(closest);
    const lastTime = hints.get(keyOf(bug));
    const hinted = near.filter((run) => lastTime && run.id === lastTime.by && run.project === lastTime.project);
    const order = new Set([...hinted, ...near.slice(0, CLOSEST), ...touching(round), ...near]);
    const most = Math.max(0, ...near.map((run) => run.seen[id]));
    return { id, block, line, limit: most * 100 + 1000, tests: [...order].map((run) => [run.id, run.project]) };
  });
}

/**
 * The tests for a bug: the first few of its plan, then the ones that noticed the most bugs in the same block, the last time
 * and so far. What a test looks at, it looks at for the next bug there too.
 *
 * `results`: { block, noticed: { by: test id, project } or null } for each bug tried.
 */
export function likeliestFirst(tests, block, results) {
  const noticed = new Map();
  for (const result of results) {
    if (result.block !== block || !result.noticed) continue;
    const key = `${result.noticed.project} ${result.noticed.by}`;
    noticed.set(key, (noticed.get(key) || 0) + 1);
  }
  const score = ([id, project]) => noticed.get(`${project} ${id}`) || 0;
  return [...tests.slice(0, CLOSEST), ...tests.slice(CLOSEST).sort((a, b) => score(b) - score(a))];
}

/** One machine's part of a list: "2/8" is the second of eight. Every eighth, so each part is about as much work. */
export function shard(list, which) {
  const [part, of] = (which || '1/1').split('/').map(Number);
  return list.filter((_, i) => i % of === part - 1);
}
