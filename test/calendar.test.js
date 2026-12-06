import assert from 'node:assert/strict';
import test from 'node:test';
import { addDays, clampDate, FIRST_DAY, foodCounts, LAST_DAY, localDate, schedule, validDay } from '../src/calendar.js';

test('calendar covers the agreed dates and alternates without resets', () => {
  assert.equal(FIRST_DAY, '2026-12-04');
  assert.equal(LAST_DAY, '2027-06-30');
  assert.equal(new Date(FIRST_DAY).getUTCDay(), 5);
  assert.deepEqual([4, 6, 8, 10, 12, 14].map((day) => schedule('2026-12-' + String(day).padStart(2, '0')).training), [
    {main: 'Ноги', extra: ''},
    {main: 'Трицепс и спина', extra: 'Пресс'},
    {main: 'Грудь и бицепс', extra: 'Плечи'},
    {main: 'Ноги', extra: 'Трапеция'},
    {main: 'Пресс, плечи и трапеция', extra: ''},
    {main: 'Трицепс и спина', extra: 'Пресс'},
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

test('calendar positioning and meal counts follow the local diary', () => {
  assert.equal(clampDate('2026-12-02'), FIRST_DAY);
  assert.equal(clampDate('2027-07-01'), LAST_DAY);
  assert.equal(localDate(new Date(2027, 0, 9, 23, 45)), '2027-01-09');
  assert.deepEqual(foodCounts({breakfast: true, lunch: true, snack2: true, meal4: false}), {main: 2, snacks: 1, total: 3});
});
