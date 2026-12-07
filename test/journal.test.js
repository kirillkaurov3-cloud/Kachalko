import assert from 'node:assert/strict';
import test from 'node:test';
import {DEFAULT_PROGRAM, exportProgram, importProgram, nextWorkout, plannedWorkout} from '../src/program.js';
import {report, reportDays, weightSeries} from '../src/reports.js';
import {exportDiary, importJournal, JOURNAL_KEY, migrateJournal, readJournal, STORAGE_KEY, writeJournal} from '../src/storage.js';
import {comparableSets, remainingSeconds, sessionSummary, startSession} from '../src/workout.js';

const storage = () => {
  const values = new Map();
  return {getItem: (key) => values.get(key) ?? null, setItem: (key, value) => values.set(key, value)};
};

test('starter preserves the opening legs session and continues through July', () => {
  const workout = (date) => plannedWorkout(date, DEFAULT_PROGRAM)?.name;
  assert.equal(workout('2026-12-04'), 'Ноги');
  assert.equal(workout('2026-12-06'), 'Трицепс и спина');
  assert.equal(workout('2026-12-07'), undefined);
  assert.equal(workout('2026-12-12'), 'Пресс, плечи и трапеция');
  const extra = plannedWorkout('2026-12-12', DEFAULT_PROGRAM).exercises.map(({name}) => name);
  assert.deepEqual(extra, ['Скручивания', 'Жим гантелей сидя', 'Махи гантелями в стороны', 'Шраги']);
  for (const date of ['2026-12-04', '2026-12-06', '2026-12-08', '2026-12-10']) {
    assert.ok(plannedWorkout(date, DEFAULT_PROGRAM).exercises.every(({name}) => !extra.includes(name)));
  }
  const next = nextWorkout('2027-06-30', DEFAULT_PROGRAM);
  assert.equal(next.date, '2027-07-02');
  assert.ok(workout(next.date));
  assert.equal(plannedWorkout('2026-12-04', {...DEFAULT_PROGRAM, opening: null}).name, workout('2026-12-06'));
});

test('legacy migration and repeat imports retain dates, unknown meals and original results', () => {
  const browser = storage();
  const day = '2026-12-04';
  const days = {[day]: {
    breakfast: true, sleep: 473, weight: 67.25,
    foods: [{id: 'p1', name: 'Овсянка', grams: 120, kcal: 100, protein: 4, fat: 1, carbs: 20}],
    lifts: [{id: 'l1', name: 'Приседания', kg: 55, reps: 8}],
  }};
  const raw = JSON.stringify(days);
  browser.setItem(STORAGE_KEY, raw);
  const old = JSON.stringify({format: 'kachalko-diary', version: 1, days});
  assert.deepEqual(migrateJournal(browser).days, days);
  assert.equal(browser.getItem(STORAGE_KEY), raw);
  assert.ok(browser.getItem(JOURNAL_KEY));
  assert.deepEqual(importJournal(browser, old).days, days);
  assert.deepEqual(importJournal(browser, old).days, days);
  const restored = storage();
  const backup = exportDiary(browser);
  importJournal(restored, backup);
  assert.deepEqual(importJournal(restored, backup).days, days);
});

test('exercise snapshots, records and rest deadline survive saving independently of the program', () => {
  const browser = storage();
  const journal = readJournal(browser);
  const day = '2026-12-04';
  journal.days[day] = {lifts: [{id: 'last', name: 'Приседания', kg: 55, reps: 8}]};
  const session = startSession('2026-12-06', journal.program.opening, 90, 1000);
  const first = session.exercises[0];
  Object.assign(first.sets[0], {kg: 55, reps: 9, done: true});
  Object.assign(first.sets[1], {kg: 50, reps: 8, done: true});
  session.restUntil = 91000;
  journal.sessions[session.id] = session;
  journal.program.opening.exercises[0].name = 'Другое упражнение';
  writeJournal(browser, journal);
  const restored = readJournal(browser);
  const stored = restored.sessions[session.id];
  assert.equal(stored.exercises[0].name, 'Приседания');
  assert.equal(comparableSets(restored, stored, 'приседания')[0].kg, 55);
  assert.equal(remainingSeconds(stored.restUntil, 12001), 79);
  assert.equal(remainingSeconds(stored.restUntil, 95000), 0);
  stored.finishedAt = 98000;
  const summary = sessionSummary(restored, stored);
  assert.equal(summary.count, 2);
  assert.equal(summary.volume, 895);
  assert.deepEqual(summary.records.map(({kg, reps}) => [kg, reps]), [[55, 9]]);
});

test('program exchange filters diary fields and report averages exclude days without data', () => {
  const journal = readJournal(storage());
  const file = JSON.parse(exportProgram({...journal.program, days: {'2026-12-05': {weight: 62}}, sessions: {}}));
  assert.deepEqual(Object.keys(file), ['format', 'version', 'program']);
  assert.deepEqual(importProgram(JSON.stringify(file)), journal.program);
  journal.days = {
    '2026-12-07': {sleep: 480, weight: 62},
    '2026-12-08': {breakfast: true, weight: 63},
    '2026-12-10': {sleep: 420, weight: 62.5, foods: [{grams: 100, kcal: 100, protein: 4, fat: 1, carbs: 20}]},
  };
  const dates = reportDays('2026-12-07', 'week');
  const period = report(journal, dates, '2026-12-11');
  assert.equal(period.foodCount, 1);
  assert.equal(period.nutrients.kcal, 100);
  assert.equal(period.sleepCount, 2);
  assert.equal(period.sleepAverage, 450);
  assert.equal(period.rows[1].nutrition, null);
  assert.deepEqual(weightSeries(journal, dates).trend, [{date: '2026-12-10', value: 62.5}]);
});
