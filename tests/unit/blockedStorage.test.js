/** With cookies off, a browser throws when a page only looks at localStorage. The app then starts, and keeps nothing. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { load } from './load.js';

const { browserStorage } = load('util');
const { Store } = load('store');
const { Prefs } = load('prefs');
const { RestTimer } = load('restTimer');
const { DEFAULT_PREFS, STORAGE_KEY } = load('config');

/** Runs `use` with another localStorage: `get` is what looking at it does. */
function withLocalStorage(get, use) {
  const own = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, get });
  try {
    return use();
  } finally {
    if (own) Object.defineProperty(globalThis, 'localStorage', own);
    else delete globalThis.localStorage;
  }
}
const blocked = () => { throw new Error('Access is denied for this document.'); };

test('browserStorage: the storage of the browser, or null when it is blocked', () => {
  const storage = {};
  assert.equal(withLocalStorage(() => storage, browserStorage), storage);
  assert.equal(withLocalStorage(blocked, browserStorage), null);
});

test('storage blocked: nothing saved, the usual settings, no timer, and nothing throws', () => {
  withLocalStorage(blocked, () => {
    assert.equal(Store.load(), null);
    assert.equal(Store.save({ machines: [], lines: [] }), false);
    assert.deepEqual(Prefs.load(), DEFAULT_PREFS);
    assert.equal(Prefs.save(DEFAULT_PREFS), false);
    assert.equal(RestTimer.load(), null);
    assert.equal(RestTimer.save(1), false);
    assert.equal(RestTimer.save(null), false);
  });
});

test('without another storage the browser\'s own is used', () => {
  const items = {};
  const storage = { getItem: (key) => items[key] ?? null, setItem: (key, value) => { items[key] = value; }, removeItem: (key) => { delete items[key]; } };
  withLocalStorage(() => storage, () => {
    assert.equal(Store.save({ machines: [], lines: [] }), true);
    assert.deepEqual(Store.load(), { machines: [], lines: [] });
    assert.ok(items[STORAGE_KEY]);
    assert.equal(Prefs.save({ ...DEFAULT_PREFS, timerOn: false }), true);
    assert.equal(Prefs.load().timerOn, false);
    assert.equal(RestTimer.save(12345), true);
    assert.equal(RestTimer.load(), 12345);
    assert.equal(RestTimer.save(null), true);
    assert.equal(RestTimer.load(), null);
  });
});
