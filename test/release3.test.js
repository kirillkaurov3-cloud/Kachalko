import assert from 'node:assert/strict';
import test from 'node:test';
import {bodyWeightPoints, compareExerciseSets, compareRecent, exerciseHistory, periodStats, periods, undoFoodBatch, weeklyReview} from '../src/insights.js';
import {sleepMinutes} from '../src/sleep.js';
import {importJournal, JOURNAL_KEY, readJournal, replaceDay, writeJournal} from '../src/storage.js';
import {exerciseIdentity, sessionSummary, startSession} from '../src/workout.js';

const storage = () => {
  const values = new Map();
  return {getItem: (key) => values.get(key) ?? null, setItem: (key, value) => values.set(key, value)};
};
const portion = (id, kcal = 100) => ({id, grams: 100, name:'Рис', kcal, protein: 3, fat: .3, carbs: 28, meal:'breakfast'});

test('sparse week compares matching elapsed days and nutrition averages use marked days with portions', () => {
  const times = periods('2026-12-16', 'week', '2026-12-16');
  assert.deepEqual(times.current, ['2026-12-14', '2026-12-15', '2026-12-16']);
  assert.deepEqual(times.previous, ['2026-12-07', '2026-12-08', '2026-12-09']);
  assert.equal(periods('2026-12-06', 'quarter', '2026-12-16').current.length, 84);
  const journal = readJournal(storage());
  journal.days = {
    '2026-12-14': {foods: [portion('a')], foodComplete: true, sleep: 470, weight: 67},
    '2026-12-15': {foods: [portion('b', 500)], sleep: 480, weight: 68},
    '2026-12-16': {foodComplete: true, sleep: 490, weight: 69},
    '2026-12-07': {sleep:440, weight: 66}, '2026-12-08': {sleep:460, weight: 67},
  };
  const status = periodStats(journal, times.current);
  assert.equal(status.foodCount, 2);
  assert.equal(status.completeCount, 1);
  assert.equal(status.macros.kcal, 100);
  assert.equal(status.weightAverage, 68);
  assert.equal(status.rows[2].macros, null);
  const review = weeklyReview(journal, '2026-12-16');
  assert.equal(review.sleepDelta, null);
  assert.equal(review.weightDelta, null);
  journal.days['2026-12-09'] = {sleep:450, weight:68};
  const comparable = weeklyReview(journal, '2026-12-16');
  assert.equal(comparable.sleepDelta, 30);
  assert.equal(comparable.weightDelta, 1);
  const series = bodyWeightPoints(journal, [...times.current, '2026-12-25']);
  assert.deepEqual(series.trend.at(-1), {date: '2026-12-16', value:68, count:3});
  assert.equal(series.points.some(({date}) => date === '2026-12-25'), false);
});

test('soreness, variants, warmups, legacy and incomplete sets cannot alter work comparisons', () => {
  const book = readJournal(storage());
  const template = {name:'Грудь', exercises:[{name:'Жим лёжа', sets:3}]};
  const first = startSession('2026-12-08', template, 90, 100);
  const current = startSession('2026-12-15', template, 90, 200);
  const other = startSession('2026-12-16', template, 90, 300);
  first.finishedAt = 120; current.finishedAt = 220; other.finishedAt = 320;
  first.exercises[0].note = 'Стресс';
  Object.assign(first.exercises[0].sets[0], {kg:60, reps:8, done:true});
  Object.assign(current.exercises[0].sets[0], {kg:60, reps:10, done:true});
  Object.assign(current.exercises[0].sets[1], {kg:72, reps:20, done:true, warmup:true});
  Object.assign(current.exercises[0].sets[2], {kg:60, reps:28, done:false});
  other.exercises[0].variant = 'Наклон';
  Object.assign(other.exercises[0].sets[0], {kg:60, reps:30, done:true});
  book.sessions = Object.fromEntries([first, current, other].map((session) => [session.id, session]));
  book.days['2026-12-07'] = {lifts:[{id:'legacy', name:'Жим лёжа', kg:60, reps:40}]};
  const get = () => exerciseHistory(book, exerciseIdentity('Жим лёжа'));
  assert.equal(get().work.length, 2);
  assert.equal(get().legacy.length, 1);
  assert.equal(compareRecent(get().work).delta, 2);
  assert.equal(sessionSummary(book, current).records[0].reps, 10);
  assert.equal(compareExerciseSets([{kg:60,reps:8}], [{kg:62.5,reps:5}]).delta, null);
  current.exercises[0].sets[0].reps = 7;
  assert.deepEqual(sessionSummary(book, current).records, []);
  assert.equal(compareRecent(get().work).delta, -1);
  current.exercises[0].sets.shift();
  assert.equal(compareRecent(get().work), null);
});

test('overnight duration, additive old backups, and batch undo preserve other entries', () => {
  assert.equal(sleepMinutes({hours:'', minutes:'', bed:'23:20', wake:'07:40'}), 500);
  assert.equal(sleepMinutes({hours:'', minutes:'', bed:'00:30', wake:'06:00'}), 330);
  assert.equal(sleepMinutes({hours:'', minutes:'', bed:'23:00', wake:'07:00'}, '2027-03-28', 'Europe/Berlin'), 420);
  assert.equal(sleepMinutes({hours:'24', minutes:'1'}), null);
  const browser = storage();
  const date = '2026-12-16';
  browser.setItem(JOURNAL_KEY, JSON.stringify({days:{[date]:{sleep:330, foods:[portion('kept')]}}}));
  const journal = readJournal(browser);
  journal.days[date].foodComplete = true;
  journal.days[date].foods.push(portion('undo'));
  journal.pins = [exerciseIdentity('Жим лёжа')];
  undoFoodBatch(journal, {date, ids:['undo']}, replaceDay);
  undoFoodBatch(journal, {date, ids:['undo']}, replaceDay);
  writeJournal(browser, journal);
  const old = JSON.stringify({format:'kachalko-diary', version:1, days:{[date]:{sleep:500, foods:[portion('kept')]}}});
  importJournal(browser, old);
  const next = importJournal(browser, old);
  assert.deepEqual(next.days[date], {sleep:330, foods:[portion('kept')], foodComplete:true});
  assert.deepEqual(next.pins, journal.pins);
});
