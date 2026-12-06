import assert from 'node:assert/strict';
import test from 'node:test';
import {foodFromForm, liftFromForm, nutritionPage} from '../src/diary.js';
import {liftProgress, recentEntries, sumNutrition} from '../src/logs.js';
import {PRODUCTS} from '../src/products.js';
import {readDays, saveDay, STORAGE_KEY} from '../src/storage.js';

test('nutrition calculates weighed portions and keeps per-100 g values', () => {
  const rice = PRODUCTS.find(({name}) => name === 'Рис белый, варёный');
  const grams = new URLSearchParams({name: rice.name, grams: '150,5', kcal: rice.kcal, protein: rice.protein, fat: rice.fat, carbs: rice.carbs});
  const entry = foodFromForm(grams, 'rice');
  assert.equal(entry.grams, 150.5);
  assert.equal(entry.kcal, 130);
  assert.ok(Math.abs(sumNutrition([entry]).kcal - 195.65) < 1e-10);
  assert.ok(sumNutrition([entry]).carbs > 42);
  grams.set('fat', '');
  assert.equal(foodFromForm(grams, 'rice'), null);
  assert.equal(liftFromForm(new URLSearchParams({name: 'Жим', kg: '22,5', reps: '8'}), 'press').kg, 22.5);
});

test('the diary preserves previous data and escapes product names', () => {
  const values = new Map([[STORAGE_KEY, '{"2026-12-04":{"sleep":480,"weight":64.8,"lunch":true}}']]);
  const storage = {getItem: (key) => values.get(key), setItem: (key, value) => values.set(key, value)};
  const food = {id: 'x', name: '<img src=x onerror=alert(1)>', grams: 120, kcal: 80, protein: 4, fat: 4, carbs: 7};
  saveDay(storage, '2026-12-04', (day) => ({foods: [...(day.foods ?? []), food]}));
  const result = readDays(storage);
  assert.equal(result['2026-12-04'].weight, 64.8);
  assert.equal(result['2026-12-04'].sleep, 480);
  assert.equal(result['2026-12-04'].lunch, true);
  assert.deepEqual(result['2026-12-04'].foods, [food]);
  assert.match(nutritionPage(result, '2026-12-04'), /&lt;img src=x/);
  assert.doesNotMatch(nutritionPage(result, '2026-12-04'), /<img src=x/);
});

test('working weights compare matching exercises between adjacent weeks and months', () => {
  const set = (id, name, kg) => ({id, name, kg, reps: 8});
  const days = {
    '2026-12-06': {lifts: [set('a', 'Жим', 40)]},
    '2026-12-08': {lifts: [set('b', 'жим', 45), set('c', 'Тяга', 55)]},
    '2026-12-09': {lifts: [set('d', 'Жим', 42.5)]},
    '2027-01-04': {lifts: [set('e', 'Жим', 47.5)]},
  };
  const week = liftProgress(days, '2026-12-09', 'week');
  assert.equal(week.start, '2026-12-07');
  assert.deepEqual(week.exercises.map(({name,best,change}) => ({name,best,change})), [
    {name: 'Жим', best: 45, change: 5}, {name: 'Тяга', best: 55, change: null},
  ]);
  assert.equal(liftProgress(days, '2027-01-04', 'month').exercises[0].change, 2.5);
  assert.deepEqual(recentEntries(days, 'lifts', 12).map(({name}) => name), ['Жим', 'Тяга']);
});
