import assert from 'node:assert/strict';
import test from 'node:test';
import {exerciseChoices, lastLift, quickProducts} from '../src/quick.js';
import {exportDiary, importDiary, readDays, saveDay} from '../src/storage.js';

function localStorageMock() {
  const values = new Map();
  return {getItem: (key) => values.get(key) ?? null, setItem: (key, value) => values.set(key, value)};
}

test('product search handles word order, accents and recently used portions', () => {
  const food = {id: 'p', name: 'Рис белый, варёный', grams: 150, kcal: 130, protein: 2.69, fat: 0.28, carbs: 28.17};
  const days = {'2026-12-06': {foods: [food]}};
  assert.deepEqual(quickProducts(days, 'вареный рис'), [food]);
  assert.deepEqual(quickProducts(days)[0], food);
  assert.ok(quickProducts({}, 'сухие хлопья').some(({name}) => name === 'Овсяные хлопья, сухие'));
});

test('exercise choices follow the day and results come from the last recorded set', () => {
  const old = {id:'a', name:'Жим лёжа', kg:40, reps:8};
  const later = {id:'b', name:'Жим лёжа', kg:42.5, reps:7};
  const days = {'2026-12-08': {lifts:[old]}, '2026-12-18': {lifts:[later]}};
  assert.equal(exerciseChoices(days, '2026-12-08')[0], 'Жим лёжа');
  assert.ok(exerciseChoices(days, '2026-12-12').includes('Шраги'));
  assert.deepEqual(lastLift(days, '2026-12-10', 'жим лежа'), {...old,date:'2026-12-08'});
  assert.equal(lastLift(days, '2026-12-06', 'жим лежа'), null);
});

test('backup import merges records and repeated imports do not create duplicates', () => {
  const original = localStorageMock();
  const destination = localStorageMock();
  const lift = {id:'a',name:'Жим',kg:40,reps:8};
  saveDay(original, '2026-12-04', {sleep:480, weight:65, lifts:[lift]});
  saveDay(destination, '2026-12-04', {sleep:500, lunch:true});
  const file = exportDiary(original);
  importDiary(destination, file);
  importDiary(destination, file);
  assert.deepEqual(readDays(destination), {'2026-12-04': {sleep:500, weight:65, lunch:true, lifts:[lift]}});
  assert.throws(() => importDiary(destination, '{}'), TypeError);
  assert.equal(readDays(destination)['2026-12-04'].sleep, 500);
});
