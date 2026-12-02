import assert from 'node:assert/strict';
import test from 'node:test';
import { addDays, FIRST_DAY, LAST_DAY, reminderHours, schedule, statistics, validDay } from '../src/calendar.js';
import { dueSlot } from '../src/push.js';

test('calendar covers the agreed dates and alternates without resets', () => {
  assert.equal(FIRST_DAY, '2026-12-04');
  assert.equal(LAST_DAY, '2027-06-30');
  assert.equal(new Date(FIRST_DAY).getUTCDay(), 5);
  assert.deepEqual([4, 6, 8, 10, 12].map((day) => schedule('2026-12-' + String(day).padStart(2, '0')).training), [
    {main: 'Трицепс и спина', extra: 'Пресс'},
    {main: 'Грудь и бицепс', extra: 'Плечи'},
    {main: 'Ноги', extra: 'Трапеция'},
    {main: 'Трицепс и спина', extra: 'Пресс'},
    {main: 'Грудь и бицепс', extra: 'Плечи'},
  ]);
  let dayCount = 0;
  let trainingCount = 0;
  const weighIns = [];
  for (let date = FIRST_DAY; date <= LAST_DAY; date = addDays(date, 1)) {
    const plan = schedule(date);
    assert.equal(Boolean(plan.training), dayCount % 2 === 0);
    if (plan.training) trainingCount++;
    if (plan.weighIn) weighIns.push(date);
    dayCount++;
  }
  assert.equal(dayCount, 209);
  assert.equal(trainingCount, 105);
  assert.deepEqual(weighIns, ['2026-12-04', '2027-01-04', '2027-02-04', '2027-03-04', '2027-04-04', '2027-05-04', '2027-06-04']);
  assert.equal(validDay('2027-02-29'), false);
  assert.equal(schedule('2026-12-03'), null);
  assert.equal(schedule('2027-07-01'), null);
});

test('statistics count elapsed misses and separate meals and snacks', () => {
  const days = {
    '2026-12-04': {completed: true, breakfast: true, lunch: true, dinner: true, meal4: true, snack2: true, sleep: 481, weight: 67.5},
    '2026-12-05': {sleep: 390, snack1: true},
  };
  const output = statistics(days, '2026-12-08');
  assert.equal(output.completed, 1);
  assert.equal(output.missed, 1);
  assert.equal(output.fullMeals, 1);
  assert.equal(output.meals.length, 5);
  assert.deepEqual(output.meals[0], {date: '2026-12-04', main: 4, snacks: 1});
  assert.deepEqual(output.weights, [{date: '2026-12-04', value: 67.5}]);
  assert.equal(output.averageSleep, 436);
  assert.equal(output.enoughSleep, 1);
  assert.equal(output.sleepCount, 2);
});

test('default reminder times and local time windows', () => {
  const profile = {start: 9, end: 21, timezone: 'Asia/Yekaterinburg'};
  assert.deepEqual(reminderHours(profile), [9, 12, 15, 18, 21]);
  assert.equal(dueSlot(profile, new Date('2026-12-04T04:00:00Z')), '2026-12-04T09:00');
  assert.equal(dueSlot(profile, new Date('2026-12-04T16:30:00Z')), '2026-12-04T21:00');
  assert.equal(dueSlot(profile, new Date('2026-12-04T17:00:00Z')), null);
  assert.equal(dueSlot(profile, new Date('2027-07-01T04:00:00Z')), null);
});
