import {DEFAULT_PROGRAM, plannedWorkout} from './program.js?v=release3';
import {recentEntries} from './logs.js?v=release3';
import {PRODUCTS} from './products.js?v=release3';

const key = (name) => name.trim().replace(/\s+/g, ' ').toLocaleLowerCase('ru').replaceAll('ё', 'е');

export const foodKey = (item) => [key(item.name), item.kcal, item.protein, item.fat, item.carbs].join('|');

export function quickProducts(days, query = '', favorites = []) {
  const recent = recentEntries(days, 'foods', Infinity);
  const known = new Set();
  const words = key(query).split(' ').filter(Boolean);
  return [...favorites, ...recent, ...PRODUCTS]
    .filter((item) => {
      const match = words.every((word) => key(item.name).includes(word));
      const id = foodKey(item);
      if (!match || known.has(id)) return false;
      known.add(id);
      return true;
    })
    .slice(0, words.length ? 14 : 6);
}

export function exerciseChoices(days, date) {
  const planned = plannedWorkout(date, DEFAULT_PROGRAM)?.exercises.map(({name}) => name) ?? [];
  const past = Object.fromEntries(Object.entries(days).filter(([day]) => day <= date));
  const recent = recentEntries(past, 'lifts', 6).map(({name}) => name);
  const names = new Map([...planned, ...recent].map((name) => [key(name), name]));
  return names.size ? [...names.values()] : ['Жим лёжа', 'Тяга верхнего блока', 'Приседания'];
}

export function lastLift(days, date, name) {
  const wanted = key(name);
  for (const day of Object.keys(days).filter((day) => day <= date).sort().reverse()) {
    const lift = (days[day].lifts ?? []).findLast((entry) => key(entry.name) === wanted);
    if (lift) return {...lift, date: day};
  }
  return null;
}
