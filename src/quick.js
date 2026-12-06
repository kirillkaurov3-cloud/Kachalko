import {schedule} from './calendar.js';
import {recentEntries} from './logs.js';
import {PRODUCTS} from './products.js';

const key = (name) => name.trim().replace(/\s+/g, ' ').toLocaleLowerCase('ru').replaceAll('ё', 'е');

export function quickProducts(days, query = '') {
  const recent = recentEntries(days, 'foods', Infinity);
  const known = new Set(recent.map(({name}) => key(name)));
  const words = key(query).split(' ').filter(Boolean);
  return [...recent, ...PRODUCTS.filter(({name}) => !known.has(key(name)))]
    .filter(({name}) => words.every((word) => key(name).includes(word)))
    .slice(0, words.length ? 14 : 6);
}

const PLAN_EXERCISES = {
  'Трицепс и спина': ['Тяга верхнего блока', 'Тяга горизонтального блока', 'Разгибание рук на блоке', 'Скручивания'],
  'Грудь и бицепс': ['Жим лёжа', 'Жим гантелей', 'Подъём гантелей на бицепс', 'Махи гантелями в стороны'],
  'Ноги': ['Приседания', 'Жим ногами', 'Сгибание ног'],
  'Пресс, плечи и трапеция': ['Скручивания', 'Жим гантелей сидя', 'Махи гантелями в стороны', 'Шраги'],
};

export function exerciseChoices(days, date) {
  const training = schedule(date)?.training;
  const planned = [...(PLAN_EXERCISES[training?.main] ?? [])];
  if (training?.extra === 'Трапеция') planned.push('Шраги');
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
