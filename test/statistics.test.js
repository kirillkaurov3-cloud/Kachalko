import assert from 'node:assert/strict';
import test from 'node:test';
import {statistics} from '../src/statistics.js';

test('analytics read saved days in order and count meals and snacks separately', () => {
  const result = statistics({
    '2027-01-04': {weight: 68, snack1: true},
    '2026-12-05': {sleep: 455},
    '2026-12-04': {weight: 67.25, sleep: 490, breakfast: true, lunch: true, dinner: true, meal4: true, snack2: true},
  }, '2026-12-05');
  assert.deepEqual(result.meals, [
    {date: '2026-12-04', main: 4, snacks: 1},
    {date: '2026-12-05', main: 0, snacks: 0},
    {date: '2027-01-04', main: 0, snacks: 1},
  ]);
  assert.equal(result.fullMeals, 1);
  assert.deepEqual(result.weights, [
    {date: '2026-12-04', value: 67.25},
    {date: '2027-01-04', value: 68},
  ]);
  assert.equal(result.averageSleep, 473);
  assert.equal(result.enoughSleep, 1);
  assert.equal(result.sleepCount, 2);
});

test('empty analytics and entries before the first calendar day', () => {
  assert.deepEqual(statistics({}, '2026-12-02'), {
    meals: [], weights: [], fullMeals: 0, sleepCount: 0, enoughSleep: 0, averageSleep: null,
  });
  const result = statistics({'2026-12-04': {weight: 65, sleep: 480}}, '2026-12-02');
  assert.deepEqual(result.weights, [{date: '2026-12-04', value: 65}]);
  assert.equal(result.averageSleep, 480);
  assert.equal(result.enoughSleep, 1);
});
