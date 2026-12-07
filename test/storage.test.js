import assert from 'node:assert/strict';
import test from 'node:test';
import {readDays, saveDay, STORAGE_KEY} from '../src/storage.js';

function localStorageMock() {
  const values = new Map();
  return {getItem: (key) => values.get(key) ?? null, setItem: (key, value) => values.set(key, value)};
}

test('dates keep separate local records and changes merge with previously saved values', () => {
  const browser = localStorageMock();
  const friend = localStorageMock();
  const firstDay = '2026-12-04';
  const restDay = '2026-12-05';

  saveDay(browser, firstDay, {breakfast: true, snack2: true, weight: 67.25});
  saveDay(browser, firstDay, {sleep: 490});
  saveDay(browser, restDay, {dinner: true, weight: 70});
  assert.deepEqual(readDays(browser), {
    [firstDay]: {breakfast: true, snack2: true, sleep: 490, weight: 67.25},
    [restDay]: {dinner: true, weight: 70},
  });
  assert.deepEqual(readDays(friend), {});

  saveDay(browser, firstDay, {breakfast: false, snack2: false, sleep: null, weight: null});
  assert.deepEqual(readDays(browser), {[restDay]: {dinner: true, weight: 70}});
  assert.throws(() => saveDay(browser, '2026-02-30', {breakfast: true}), RangeError);
});

test('invalid saved fields do not enter the diary', () => {
  const browser = localStorageMock();
  browser.setItem(STORAGE_KEY, '{"2026-12-04":{"weight":"bad","sleep":-15,"breakfast":true,"other":true},"x":{"sleep":480}}');
  assert.deepEqual(readDays(browser), {'2026-12-04': {breakfast: true}});
});
