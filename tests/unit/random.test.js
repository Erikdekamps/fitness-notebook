/**
 * Rules that must hold whatever you do, checked on thousands of random notebooks and changes instead of on a few
 * thought-up ones. Not really random: every seed does the same each time, so a failure can be done again.
 * Kept small, because these run in every unit test run: raise SEEDS and MANY to look further.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { load } from './load.js';

const { Notebook } = load('notebook');
const { Backup } = load('backup');
const { Progress } = load('progress');
const { LineMarkup } = load('lineMarkup');
const { Cardio } = load('cardio');
const { Prefs } = load('prefs');
const { MachineList } = load('machineList');

/** The same numbers between 0 and 1 each time, for the same seed (mulberry32). */
function randomFrom(seed) {
  let state = seed;
  const random = () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const upTo = (n) => Math.floor(random() * n); // 0 to n - 1
  return { random, upTo, oneOf: (list) => list[upTo(list.length)], chance: (share) => random() < share };
}

const copy = (value) => JSON.parse(JSON.stringify(value));
const pad = (n) => String(n).padStart(2, '0');
const aDate = ({ upTo }) => `${2024 + upTo(3)}-${pad(1 + upTo(12))}-${pad(1 + upTo(28))}`;
const TEXTS = ['Bike 15 min', 'French Polynesia #3', 'x', '<b>', 'Fietsen & "lopen"', '走る'];
const aSet = (notebook, { oneOf, upTo }) => {
  const machine = oneOf(notebook.machines) || { id: 'm-none', name: 'None' };
  return { type: 'machine', machineId: machine.id, name: machine.name, weight: upTo(8) * 2.5, reps: 8 + upTo(3) };
};
const anId = (list, { oneOf, chance }) => (list.length && chance(0.95) ? oneOf(list).id : 'not there');

/** Every way to change a notebook. One that can be undone returns its undo. */
const CHANGES = {
  addLine: (n, r) => { n.addLine({ type: 'text', text: r.oneOf(TEXTS) }); },
  logSet: (n, r) => { n.logSet(aSet(n, r)); },
  addSet: (n, r) => { n.addSet(anId(n.lines, r)); },
  addLineAfter: (n, r) => { n.addLineAfter(anId(n.lines, r), { ...aSet(n, r), sets: 1 }); },
  moveLine: (n, r) => { n.moveLine(anId(n.lines, r), r.upTo(12) - 2); },
  startDay: (n, r) => { n.startDay(aDate(r), r.chance(0.5) ? anId(n.plans, r) : null); },
  replaceLine: (n, r) => { const line = n.line(anId(n.lines, r)); if (line && line.type !== 'date') n.replaceLine(line.id, { type: 'text', text: r.oneOf(TEXTS) }); },
  removeLine: (n, r) => n.removeLine(anId(n.lines, r)),
  removeDay: (n, r) => n.removeDay(anId(n.lines.filter((l) => l.type === 'date'), r)),
  addMachine: (n, r) => { n.addMachine(`My machine ${r.upTo(1000)}`); },
  removeMachine: (n, r) => n.removeMachine(anId(n.machines, r)),
  addPlan: (n, r) => { n.addPlan(`Plan ${r.upTo(1000)}`); },
  renamePlan: (n, r) => { n.renamePlan(anId(n.plans, r), `Plan ${r.upTo(1000)}`); },
  movePlan: (n, r) => { n.movePlan(anId(n.plans, r), r.upTo(6) - 1); },
  removePlan: (n, r) => n.removePlan(anId(n.plans, r)),
  addPlanMachine: (n, r) => { n.addPlanMachine(anId(n.plans, r), anId(n.machines, r)); },
  removePlanMachine: (n, r) => { const plan = n.plan(anId(n.plans, r)); return plan ? n.removePlanMachine(plan.id, r.oneOf(plan.machineIds) || 'none') : null; },
  movePlanMachine: (n, r) => { const plan = n.plan(anId(n.plans, r)); if (plan) n.movePlanMachine(plan.id, r.oneOf(plan.machineIds) || 'none', r.upTo(6) - 1); },
  removeExamples: (n) => n.removeExamples(),
};

/** A notebook with `count` random changes done to it. `after(notebook, name, before, saves, undo)` runs after each. */
function use(seed, count, after = (..._) => {}) {
  const r = randomFrom(seed);
  let saves = 0;
  let saved = '';
  const start = Notebook.exampleData();
  if (seed % 5) start.machines = start.machines.slice(0, 6); // mostly a few machines, so the same one comes back often
  const notebook = new Notebook(start, { onSave: (data) => { saves++; saved = JSON.stringify(data); } });
  notebook.save();
  for (let i = 0; i < count; i++) {
    const name = r.oneOf(Object.keys(CHANGES));
    const before = copy(notebook.data);
    saves = 0;
    const undo = CHANGES[name](notebook, r) || null;
    after(notebook, name, before, { saves, saved }, undo);
    if (undo && r.chance(0.3)) undo();
  }
  return notebook;
}

const SEEDS = Array.from({ length: 15 }, (_, i) => i + 1);
const MANY = 80; // changes for each seed

test('whatever you change, it is saved: once, and as it is', () => {
  for (const seed of SEEDS) {
    use(seed, MANY, ({ data }, name, before, { saves, saved }) => {
      const now = JSON.stringify(data);
      if (now !== JSON.stringify(before)) assert.equal(saves, 1, `${name} (seed ${seed}) changed something and saved ${saves} times`);
      assert.equal(saved, now, `${name} (seed ${seed}): what is saved is not what there is`);
    });
  }
});

test('Undo right after a change brings everything back, and saves it', () => {
  let undone = 0;
  for (const seed of SEEDS) {
    use(seed, MANY, (notebook, name, before, _, undo) => {
      if (!undo) return;
      const after = copy(notebook.data);
      undo();
      undone++;
      const sorted = (data) => ({ ...copy(data), machines: Notebook.sortMachines(copy(data.machines)) }); // a machine comes back at the end: every list is A to Z
      assert.deepEqual(sorted(notebook.data), sorted(before), `${name} (seed ${seed})`);
      notebook.data = after; // go on as if it was not undone
    });
  }
  assert.ok(undone > 100);
});

test('no two lines, plans or machines ever share an id, and every line is one a backup takes', () => {
  for (const seed of SEEDS) {
    use(seed, MANY, ({ data }, name) => {
      for (const list of ['lines', 'plans', 'machines']) assert.equal(new Set(data[list].map((x) => x.id)).size, data[list].length, `${name} (seed ${seed}): ${list}`);
      assert.ok(data.lines.every((line) => Backup.cleanLine(line)), `${name} (seed ${seed})`);
      for (const plan of data.plans) assert.equal(new Set(plan.machineIds).size, plan.machineIds.length, `${name} (seed ${seed}): a machine twice in a plan`);
    });
  }
});

test('moving a line loses none and changes none, and no line ends up in another day', () => {
  /** The day each line is in: the id of its date line. */
  const days = (lines) => {
    let day = 'before any date';
    return new Map(lines.map((line) => { if (line.type === 'date') day = line.id; return [line.id, day]; }));
  };
  const byId = (a, b) => (a.id < b.id ? -1 : 1);
  for (const seed of SEEDS) {
    use(seed, MANY, ({ data }, name, before) => {
      if (name !== 'moveLine') return;
      assert.deepEqual(copy(data.lines).sort(byId), copy(before.lines).sort(byId));
      assert.deepEqual([...days(data.lines)].sort(), [...days(before.lines)].sort());
    });
  }
});

test('a copy that is saved and brought back is the same notebook', () => {
  for (const seed of SEEDS) {
    const { data } = use(seed, MANY);
    const { data: back, error } = Backup.parse(Backup.toJson(data, new Date()));
    assert.equal(error, undefined);
    const mine = ({ example: _, ...line }) => line; // an example line comes back as your own
    assert.deepEqual(back.lines, copy(data.lines).map(mine));
    assert.deepEqual(back.plans, data.plans);
    assert.deepEqual(back.machines, data.machines);
  }
});

test('every notebook can be drawn: a row for each line, and a mark only on a machine line', () => {
  for (const seed of SEEDS) {
    const { lines } = use(seed, MANY);
    const { marks, latest } = Progress.analyzeLines(lines);
    const html = LineMarkup.page(lines, marks);
    assert.equal((html.match(/class="row row--/g) || []).length, lines.length);
    assert.doesNotMatch(html, /undefined|NaN|null|\[object/);
    assert.equal(marks.size, lines.filter((line) => line.type === 'machine').length);
    for (const [, last] of latest) assert.ok(last.repeats >= 0 && Number.isFinite(last.weight));
    assert.ok(Cardio.choices(lines).every((choice) => choice.name && Cardio.values(choice).includes(choice.value)));
  }
});

test('the app starts on every notebook it ever saved: all lines there, every machine of the list there once', () => {
  for (const seed of SEEDS) {
    const { data } = use(seed, MANY);
    const started = Notebook.start(copy(data));
    assert.equal(started.lines.length, data.lines.length);
    if (data.machines.length) assert.deepEqual(MachineList.missing(started.machines), []);
    assert.deepEqual(copy(Notebook.start(copy(started))), copy(started), 'starting once more changes nothing');
  }
});

/** A value like the ones that end up in a file that went wrong. */
const junk = (r) => r.oneOf([null, undefined, 0, -1, 1e21, NaN, '', ' ', 'x', '2026-13-45', true, [], {}, [null], { id: 1 }, '__proto__', 'constructor', 'toString']);

/** Breaks a few places in a value: something else instead, taken out, or put in twice. */
function damage(value, r) {
  const places = [];
  const walk = (at) => { for (const key of Object.keys(at)) { places.push([at, key]); if (at[key] && typeof at[key] === 'object') walk(at[key]); } };
  walk(value);
  for (let i = 0; i < 1 + r.upTo(6); i++) {
    const [at, key] = r.oneOf(places);
    const how = r.upTo(3);
    if (how === 0) at[key] = junk(r);
    else if (how === 1) delete at[key];
    else if (Array.isArray(at)) at.push(copy(at[key] ?? null));
  }
  return value;
}

test('a damaged backup is refused, or read as far as it goes; it never breaks the app', () => {
  let read = 0;
  let refused = 0;
  const files = [1, 2, 3, 4].map((seed) => Backup.toObject(use(seed, 15).data, new Date()));
  for (let seed = 1; seed <= 600; seed++) {
    const r = randomFrom(seed);
    const file = damage(copy(r.oneOf(files)), r);
    const { data, error } = Backup.parse(JSON.stringify(file));
    if (error) {
      refused++;
      assert.equal(typeof error, 'string');
      continue;
    }
    read++;
    const notebook = new Notebook(Notebook.withList(data));
    const html = LineMarkup.page(notebook.lines, Progress.analyzeLines(notebook.lines).marks);
    assert.equal((html.match(/class="row row--/g) || []).length, data.lines.length, `seed ${seed}`);
    assert.doesNotMatch(html, /undefined|\[object/, `seed ${seed}`);
    assert.ok(Backup.describe(notebook.data).every((part) => /^\d+ (line|machine|plan)s?/.test(part)), `seed ${seed}`);
    for (const plan of notebook.plans) assert.ok(Array.isArray(notebook.planMachines(plan.id)));
  }
  assert.ok(read > 300 && refused > 15, `${read} read, ${refused} refused`);
});

test('text that is no backup at all is refused with a reason, whatever it is', () => {
  for (const text of ['', '   ', '{', '[]', '{}', 'null', '0', '"x"', '\u0000', '{"app":"fitness-notebook"}', '{"app":"other","version":1,"machines":[],"lines":[]}', '{"app":"fitness-notebook","version":2,"machines":[],"lines":[]}', '<html></html>']) {
    const { data, error } = Backup.parse(text);
    assert.equal(data, undefined, text);
    assert.ok(error.length > 10, text);
  }
});

test('settings that make no sense become the usual ones; good ones stay', () => {
  const usual = Prefs.clean(null);
  for (let seed = 1; seed <= 500; seed++) {
    const r = randomFrom(seed);
    const settings = Prefs.clean({ timerOn: junk(r), restSeconds: junk(r), kgStep: junk(r), textSize: junk(r), extra: junk(r) });
    assert.deepEqual({ ...settings, timerOn: true }, usual);
    assert.equal(typeof settings.timerOn, 'boolean');
  }
  const mine = { timerOn: false, restSeconds: 45, kgStep: 0.5, textSize: 'small' };
  assert.deepEqual(Prefs.clean(mine), mine);
});
