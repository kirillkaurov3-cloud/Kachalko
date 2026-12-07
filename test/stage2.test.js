import assert from 'node:assert/strict';
import test from 'node:test';
import {appointmentFor, calendarEvent, cleanAppointment, eventTime, nextPlanned, sessionsOnPlan, shareText} from '../src/appointments.js';
import {sumNutrition} from '../src/logs.js';
import {DEFAULT_PROGRAM} from '../src/program.js';
import {cleanRecipe, recipeNutrition, recipePortion} from '../src/recipes.js';
import {exportDiary, importJournal, readJournal, writeJournal} from '../src/storage.js';
import {cleanProgression, newSet, previousExercise, progressionAdvice, sessionSummary, startSession, undoCompletion, workoutRecords} from '../src/workout.js';

const storage = () => {
  const values = new Map();
  return {getItem: (key) => values.get(key) ?? null, setItem: (key, value) => values.set(key, value)};
};

test('progression requires all planned work sets and excludes warmups and extra sets', () => {
  const template = {name: 'Жим', exercises: [{name: 'Жим лёжа', sets: 3}]};
  const prior = startSession('2026-12-08', template, 90, 1000);
  prior.finishedAt = 2000;
  const exercise = prior.exercises[0];
  Object.assign(exercise.sets[0], {kg: 50, reps: 12, done: true});
  Object.assign(exercise.sets[1], {kg: 50, reps: 12, done: true});
  Object.assign(exercise.sets[2], {kg: 50, reps: 12, done: true});
  exercise.sets.unshift({...newSet(true), kg: 55, reps: 3, done: true});
  exercise.sets.push({...newSet(), kg: 52.5, reps: 10, done: true});
  exercise.note = 'Скамья 30°';
  const session = startSession('2026-12-16', template, 90, 3000);
  const browser = storage();
  const diary = writeJournal(browser, {sessions: {[prior.id]: prior}});
  const find = () => previousExercise(diary, session, 'Жим лежа');
  const rule = cleanProgression({name: 'Жим лёжа', min: 8, max: 12, step: 2.5});
  assert.equal(find().exercise.note, 'Скамья 30°');
  assert.deepEqual(find().sets.map(({reps}) => reps), [12, 12, 12, 10]);
  assert.deepEqual(progressionAdvice(rule, find()), {increase: true, targets: [52.5, 52.5, 52.5], reps: [12, 12, 12]});
  find().exercise.sets[3].reps = 10;
  assert.deepEqual(progressionAdvice(rule, find()), {increase: false, targets: [50, 50, 50], reps: [12, 12, 10]});
  find().exercise.sets[3].done = false;
  assert.equal(progressionAdvice(rule, find()), null);
  const summary = sessionSummary(diary, diary.sessions[prior.id]);
  assert.equal(summary.warmups, 1);
  assert.equal(summary.count, 3);
  assert.deepEqual(summary.records, []);
  assert.equal(workoutRecords(diary).some(({kg}) => kg === 55), false);
  session.restSetId = session.exercises[0].sets[0].id;
  session.restUntil = 90000;
  undoCompletion(session, session.exercises[0].sets[0]);
  assert.equal(session.restUntil, null);
});

test('cooked yield determines portion macros, and a recipe edit does not affect logged portions', () => {
  const recipe = cleanRecipe({id: 'recipe-1', name: 'Домашнее блюдо', yieldGrams: 600, ingredients: [
    {id: 'a', name: 'Первый', grams: 300, kcal: 200, protein: 10, fat: 5, carbs: 20},
    {id: 'b', name: 'Второй', grams: 150, kcal: 200, protein: 5, fat: 2, carbs: 20},
  ]});
  assert.equal(recipeNutrition(recipe).totals.kcal, 900);
  const portion = recipePortion(recipe, 150, 'lunch', 'p1');
  assert.equal(sumNutrition([portion]).kcal, 225);
  assert.equal(recipePortion(recipe, 601, 'lunch', 'p2'), null);
  const browser = storage();
  writeJournal(browser, {recipes: [recipe], days: {'2026-12-07': {foods: [portion]}}});
  const diary = readJournal(browser);
  diary.recipes[0].yieldGrams = 750;
  writeJournal(browser, diary);
  const restored = importJournal(storage(), exportDiary(browser));
  assert.equal(sumNutrition(restored.days['2026-12-07'].foods).kcal, 225);
  assert.equal(sumNutrition([recipePortion(restored.recipes[0], 150, 'lunch', 'p2')]).kcal, 180);
});

test('moving an appointment changes just its date, exports the original time zone as UTC and excludes the diary', () => {
  const source = '2026-12-08';
  const moved = '2026-12-09';
  const appointment = cleanAppointment({id: 'plan1', source, date: moved, time: '18:30', zone: 'Asia/Yekaterinburg', place: 'Зал, 2; этаж'});
  const browser = storage();
  const journal = writeJournal(browser, {program: DEFAULT_PROGRAM, appointments: {[source]: appointment},
    days: {'2026-12-04': {weight: 65, sleep: 475}}});
  assert.deepEqual(sessionsOnPlan(journal, source), []);
  assert.equal(sessionsOnPlan(journal, moved)[0].template.name, 'Грудь и бицепс');
  assert.equal(sessionsOnPlan(journal, '2026-12-10')[0].template.name, 'Ноги');
  assert.equal(nextPlanned(journal, '2026-12-07').date, moved);
  const saved = readJournal(browser);
  const slot = appointmentFor(saved, source);
  assert.equal(shareText(slot), 'Грудь и бицепс\n09.12.2026 · 18:30 (Asia/Yekaterinburg)\nЗал, 2; этаж');
  const event = calendarEvent(slot, Date.UTC(2026, 11, 7));
  assert.match(event, /DTSTART:20261209T133000Z\r\n/);
  assert.ok(event.includes('LOCATION:Зал\\, 2\\; этаж'));
  assert.doesNotMatch(event, /weight|sleep|475|journal|exercise/);
  const reminder = {...slot, meeting: {...slot.meeting, reminder: 15}};
  assert.match(calendarEvent(reminder), /TRIGGER:-PT15M/);
  assert.equal(shareText(reminder), shareText(slot));
  assert.equal(eventTime('2027-03-28', '02:30', 'Europe/Berlin'), null);
  assert.equal(eventTime('2027-07-14', '09:00', 'Europe/Berlin'), Date.UTC(2027, 6, 14, 7));
  assert.equal(eventTime('2027-10-31', '02:30', 'Europe/Berlin'), Date.UTC(2027, 9, 31, 0, 30));
});
