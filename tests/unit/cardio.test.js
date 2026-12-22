import { test } from 'node:test';
import assert from 'node:assert/strict';
import { load } from './load.js';

const { Cardio } = load('cardio');

const date = (id, iso) => ({ id, type: 'date', date: iso });
const text = (id, words) => ({ id, type: 'text', text: words });
const lift = (id, machineId) => ({ id, type: 'machine', machineId, name: machineId, weight: 80, sets: 3, reps: 12 });
const planned = (id, machineId) => ({ id, type: 'plan', machineId, name: machineId });

const read = (words) => {
  const found = Cardio.read(words);
  return found && [found.name, found.unit, found.value];
};
const onWheel = (lines, name) => Cardio.choices(lines).filter((c) => c.name === name).map((c) => [c.unit, c.value]);
const ALWAYS = ['Bike', 'Cross trainer', 'Rowing machine', 'Stair climber', 'Treadmill'];

test('read: a name with minutes', () => {
  assert.deepEqual(read('Treadmill 15 min'), ['Treadmill', 'min', 15]);
  assert.deepEqual(read('Ireland coast to coast 18 mins'), ['Ireland coast to coast', 'min', 18]);
  assert.deepEqual(read('Bike  120minutes'), ['Bike', 'min', 120]);
  assert.deepEqual(read('Bike 9 MIN'), ['Bike', 'min', 9]);
});

test('read: a class with its number; what comes after it is left out', () => {
  assert.deepEqual(read('French Polynesia #2'), ['French Polynesia', '#', 2]);
  assert.deepEqual(read('Biking basics: Australia #10 Seven mile beach pt1'), ['Biking basics: Australia', '#', 10]);
  assert.deepEqual(read('Spinning  #123'), ['Spinning', '#', 123]);
  assert.deepEqual(read('X#4'), ['X', '#', 4]);
});

test('read: a note is no cardio', () => {
  for (const words of ['Knee hurts', '12 days of training', '15 min', '#3', 'Bike 15 minus', 'Bike 15 min easy', 'Ride #1234', 'Bike 1234 min', '']) {
    assert.equal(Cardio.read(words), null, words);
  }
});

test('read: capitals make no other cardio, minutes and classes are apart', () => {
  assert.equal(Cardio.read('treadmill 5 min').id, Cardio.read('Treadmill 15 min').id);
  assert.notEqual(Cardio.read('Bike 5 min').id, Cardio.read('Bike #5').id);
});

test('write: the way it is read', () => {
  assert.equal(Cardio.write(Cardio.read('Treadmill 15 min'), 20), 'Treadmill 20 min');
  assert.equal(Cardio.write(Cardio.read('French Polynesia #2 Bora Bora'), 3), 'French Polynesia #3');
});

test('choices: a new notebook has five, on 15 minutes', () => {
  assert.deepEqual(Cardio.choices([]).map((c) => c.name), ALWAYS);
  for (const { unit, value } of Cardio.choices([])) assert.deepEqual([unit, value], ['min', 15]);
});

test('choices: your own are between them, A to Z; minutes as last time, a class on the next number', () => {
  const lines = [
    date('d2', '2026-12-02'), text('a', 'Treadmill 19 min'), text('b', 'French Polynesia #2'), text('n', 'Knee hurts'), lift('l', 'leg'),
    date('d1', '2026-12-01'), text('c', 'Treadmill 10 min'), text('d', 'French Polynesia #1'),
  ];
  assert.deepEqual(Cardio.choices(lines).map((c) => c.name), ['Bike', 'Cross trainer', 'French Polynesia', 'Rowing machine', 'Stair climber', 'Treadmill']);
  assert.deepEqual(onWheel(lines, 'Treadmill'), [['min', 19]]);
  assert.deepEqual(onWheel(lines, 'French Polynesia'), [['#', 3]]);
});

test('choices: a class leaves the wheel after 30 other times', () => {
  const others = (count) => Array.from({ length: count }, (_, i) => text(`o${i}`, 'Bike 20 min'));
  assert.deepEqual(onWheel([text('a', 'Old #1'), ...others(29)], 'Old'), [['#', 2]]);
  assert.deepEqual(onWheel([text('a', 'Old #1'), ...others(30)], 'Old'), []);
});

test('values: from 1 to 120 minutes or class 99, and further when you wrote more', () => {
  const ends = (unit, value) => { const all = Cardio.values({ unit, value }); return [all[0], all.at(-1)]; };
  assert.deepEqual(ends('min', 15), [1, 120]);
  assert.deepEqual(ends('#', 3), [1, 99]);
  assert.deepEqual(ends('min', 150), [1, 150]);
});

test('startIndex: the cardio you did last, while nothing is done yet today', () => {
  const before = [date('d1', '2026-12-01'), text('a', 'French Polynesia #2'), lift('l', 'leg')];
  const start = (lines) => { const all = Cardio.choices(lines); const at = Cardio.startIndex(all, lines); return at === -1 ? null : all[at].name; };
  assert.equal(start([...before, date('d2', '2026-12-02')]), 'French Polynesia');
  assert.equal(start([...before, date('d2', '2026-12-02'), planned('p', 'leg')]), 'French Polynesia');
  assert.equal(start([...before, date('d2', '2026-12-02'), text('b', 'Knee hurts')]), null);
  assert.equal(start([...before, date('d2', '2026-12-02'), lift('m', 'leg')]), null);
  assert.equal(start([date('d1', '2026-12-01')]), null);
  assert.equal(start([]), null);
});
