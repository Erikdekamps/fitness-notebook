/** Which bugs this machine tries, and with which browser tests. */

/**
 * The bugs to try, each with the tests that touch its code: { id, block, line, limit, tests: [[test id, project]] }.
 * First the desktop, and there the test that touches the least other code: it is most likely the one about this code.
 * `dry`: what each test ran in the dry round, { id, project, seen: { bug id: times } }. `limit`: how often the code of
 * the bug may run before it counts as a loop that never ends.
 */
export function planFor(bugs, dry) {
  const size = new Map(dry.map((run) => [run, Object.keys(run.seen).length]));
  const order = (a, b) => Number(a.project !== 'desktop') - Number(b.project !== 'desktop') || size.get(a) - size.get(b);
  return bugs.map(({ id, block, line }) => {
    const touching = dry.filter((run) => run.seen[id]).sort(order);
    const most = Math.max(0, ...touching.map((run) => run.seen[id]));
    return { id, block, line, limit: most * 100 + 1000, tests: touching.map((run) => [run.id, run.project]) };
  });
}

/** One machine's part of a list: "2/8" is the second of eight. Every eighth, so each part is about as much work. */
export function shard(list, which) {
  const [part, of] = (which || '1/1').split('/').map(Number);
  return list.filter((_, i) => i % of === part - 1);
}
