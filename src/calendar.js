export const FIRST_DAY = '2026-12-04';
export const LAST_DAY = '2027-06-30';
export const SLEEP_GOAL = 480;
export const DEFAULT_REMINDERS = { enabled: false, start: 9, end: 21, timezone: 'Asia/Yekaterinburg' };
export const TRAININGS = [
  { main: 'Трицепс и спина', extra: 'Пресс' },
  { main: 'Грудь и бицепс', extra: 'Плечи' },
  { main: 'Ноги', extra: 'Трапеция' },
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

export function validDay(date) {
  return typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date) &&
    date >= FIRST_DAY && date <= LAST_DAY && Number.isFinite(dayMs(date)) &&
    addDays(date, 0) === date;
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
  return {
    training: offset % 2 === 0 ? TRAININGS[(offset / 2) % TRAININGS.length] : null,
    weighIn: date.endsWith('-04'),
  };
}

export function dateParts(instant, timezone) {
  const parts = new Intl.DateTimeFormat('sv-SE', {
    timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(instant);
  const fields = Object.fromEntries(parts.map(({type, value}) => [type, value]));
  return { date: [fields.year, fields.month, fields.day].join('-'), hour: Number(fields.hour), minute: Number(fields.minute) };
}

export function reminderHours({start, end}) {
  const hours = [];
  for (let hour = start; hour <= end; hour += 3) hours.push(hour);
  return hours;
}

export function foodCounts(day) {
  const counted = FOOD.map(({key}) => Number(day[key] === true));
  const main = counted.slice(0, 4).reduce((total, count) => total + count, 0);
  const snacks = counted[4] + counted[5];
  return { main, snacks, total: main + snacks };
}

export function statistics(days, today) {
  let completed = 0;
  let missed = 0;
  let fullMeals = 0;
  let sleepCount = 0;
  let enoughSleep = 0;
  let sleepMinutes = 0;
  const meals = [];
  const weights = [];
  for (let date = FIRST_DAY; date <= LAST_DAY && date <= today; date = addDays(date, 1)) {
    const day = days[date] ?? EMPTY_DAY;
    const { training, weighIn } = schedule(date);
    if (training && day.completed) completed++;
    if (training && !day.completed && date < today) missed++;
    const {main, snacks} = foodCounts(day);
    meals.push({date, main, snacks});
    if (main === 4) fullMeals++;
    if (Number.isInteger(day.sleep)) {
      sleepCount++;
      sleepMinutes += day.sleep;
      if (day.sleep >= SLEEP_GOAL) enoughSleep++;
    }
    if (weighIn && typeof day.weight === 'number') weights.push({date, value: day.weight});
  }
  return {
    completed, missed, fullMeals, meals, weights, enoughSleep, sleepCount,
    averageSleep: sleepCount ? Math.round(sleepMinutes / sleepCount) : null,
  };
}
