export const FIRST_DAY = '2026-12-04';
export const LAST_DAY = '2027-06-30';
export const SLEEP_GOAL = 480;
export const WEIGH_IN_DAY = 4;
const OPENING_TRAINING = {main: 'Ноги', extra: ''};
export const TRAININGS = [
  { main: 'Трицепс и спина', extra: '' },
  { main: 'Грудь и бицепс', extra: '' },
  { main: 'Ноги', extra: '' },
  { main: 'Пресс, плечи и трапеция', extra: '' },
];
export const FOOD = [
  { key: 'breakfast', name: 'Завтрак' },
  { key: 'lunch', name: 'Обед' },
  { key: 'dinner', name: 'Ужин' },
  { key: 'meal4', name: 'Четвёртый приём' },
  { key: 'snack1', name: 'Перекус 1' },
  { key: 'snack2', name: 'Перекус 2', optional: true },
];
export const EMPTY_DAY = Object.freeze({});
const DAY = 86_400_000;
const dayMs = (date) => Date.parse(date + 'T00:00:00Z');
const isoDay = (date) => date.toISOString().slice(0, 10);

export function addDays(date, days) {
  return isoDay(new Date(dayMs(date) + days * DAY));
}

export function isDate(date) {
  return typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date) &&
    Number.isFinite(dayMs(date)) && addDays(date, 0) === date;
}

export function validDay(date) {
  return isDate(date) && date >= FIRST_DAY && date <= LAST_DAY;
}

export function weekStart(date) {
  const offset = (new Date(dayMs(date)).getUTCDay() + 6) % 7;
  return addDays(date, -offset);
}

export function monthStart(date) {
  return date.slice(0, 7) + '-01';
}

export function shiftMonth(date, offset) {
  const result = new Date(dayMs(monthStart(date)));
  result.setUTCMonth(result.getUTCMonth() + offset);
  return isoDay(result);
}

export function schedule(date) {
  if (!validDay(date)) return null;
  const offset = (dayMs(date) - dayMs(FIRST_DAY)) / DAY;
  let training = null;
  if (offset === 0) training = OPENING_TRAINING;
  else if (offset % 2 === 0) training = TRAININGS[(offset / 2 - 1) % TRAININGS.length];
  return {training, weighIn: Number(date.slice(-2)) === WEIGH_IN_DAY};
}

export function clampDate(date) {
  if (date < FIRST_DAY) return FIRST_DAY;
  if (date > LAST_DAY) return LAST_DAY;
  return date;
}

export function localDate(date = new Date()) {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

export function foodCounts(day) {
  const counted = FOOD.map(({key}) => Number(day[key] === true));
  const main = counted.slice(0, 4).reduce((total, count) => total + count, 0);
  const snacks = counted[4] + counted[5];
  return { main, snacks, total: main + snacks };
}
