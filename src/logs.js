import {addDays, FOOD, monthStart, shiftMonth, weekStart} from './calendar.js?v=release3';

export const NUTRIENTS = [
  {key: 'kcal', label: 'Калории', unit: 'ккал', max: 1000},
  {key: 'protein', label: 'Белки', unit: 'г', max: 100},
  {key: 'fat', label: 'Жиры', unit: 'г', max: 100},
  {key: 'carbs', label: 'Углеводы', unit: 'г', max: 100},
];

function identity(value) {
  const name = typeof value?.name === 'string' ? value.name.trim().replace(/\s+/g, ' ') : '';
  const id = typeof value?.id === 'string' ? value.id : '';
  return name && name.length <= 80 && /^[\w-]{1,60}$/.test(id) ? {name, id} : null;
}

function inRange(value, min, max) {
  return Number.isFinite(value) && value >= min && value <= max;
}

export function cleanFood(value) {
  const entry = identity(value);
  if (!entry || !inRange(value.grams, 0.01, 100000) ||
      !NUTRIENTS.every(({key, max}) => inRange(value[key], 0, max))) return null;
  const nutrients = Object.fromEntries(NUTRIENTS.map(({key}) => [key, value[key]]));
  const meal = FOOD.some(({key}) => key === value.meal) ? {meal: value.meal} : {};
  return {...entry, grams: value.grams, ...nutrients, ...meal};
}

export function cleanLift(value) {
  const entry = identity(value);
  if (!entry || !inRange(value.kg, 0, 1000)) return null;
  const reps = value.reps ?? null;
  if (reps !== null && (!Number.isInteger(reps) || !inRange(reps, 1, 1000))) return null;
  return {...entry, kg: value.kg, reps};
}

export function sumNutrition(foods) {
  const totals = {kcal: 0, protein: 0, fat: 0, carbs: 0};
  for (const food of foods) {
    for (const {key} of NUTRIENTS) totals[key] += food[key] * food.grams / 100;
  }
  return totals;
}

const nameKey = (name) => name.toLocaleLowerCase('ru');

export function recentEntries(days, field, limit) {
  const names = new Set();
  const recent = [];
  for (const date of Object.keys(days).sort().reverse()) {
    for (const entry of (days[date][field] ?? []).slice().reverse()) {
      const key = nameKey(entry.name);
      if (names.has(key)) continue;
      names.add(key);
      recent.push(entry);
      if (recent.length === limit) return recent;
    }
  }
  return recent;
}

export function liftProgress(days, date, period) {
  const weekly = period === 'week';
  const start = weekly ? weekStart(date) : monthStart(date);
  const previous = weekly ? addDays(start, -7) : shiftMonth(start, -1);
  const end = weekly ? addDays(start, 7) : shiftMonth(start, 1);
  const current = new Map();
  const previousBest = new Map();
  for (const date of Object.keys(days).sort()) {
    if (date < previous || date >= end) continue;
    for (const entry of days[date].lifts ?? []) {
      const key = nameKey(entry.name);
      if (date < start) {
        previousBest.set(key, Math.max(previousBest.get(key) ?? 0, entry.kg));
        continue;
      }
      const history = current.get(key) ?? [];
      history.push({...entry, date});
      current.set(key, history);
    }
  }
  const exercises = Array.from(current, ([key, history]) => {
    const best = Math.max(...history.map((entry) => entry.kg));
    return {
      name: history.at(-1).name,
      best,
      change: previousBest.has(key) ? best - previousBest.get(key) : null,
      history,
    };
  });
  return {start, end: addDays(end, -1), exercises};
}
