import {FOOD, schedule} from './calendar.js';

export const STORAGE_KEY = 'kachalko:calendar:v1';

function cleanDay(value, weighIn) {
  const day = {};
  if (!value || typeof value !== 'object') return day;
  for (const {key} of FOOD) {
    if (value[key] === true) day[key] = true;
  }
  if (Number.isInteger(value.sleep) && value.sleep >= 0 && value.sleep <= 1440) day.sleep = value.sleep;
  if (weighIn && Number.isFinite(value.weight) && value.weight > 0 && value.weight <= 1000) day.weight = value.weight;
  return day;
}

export function readDays(storage) {
  const encoded = storage.getItem(STORAGE_KEY);
  if (!encoded) return {};
  let value;
  try { value = JSON.parse(encoded); } catch { return {}; }
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  const days = {};
  for (const [date, input] of Object.entries(value)) {
    const plan = schedule(date);
    if (!plan) continue;
    const day = cleanDay(input, plan.weighIn);
    if (Object.keys(day).length) days[date] = day;
  }
  return days;
}

export function saveDay(storage, date, patch) {
  const plan = schedule(date);
  if (!plan) throw new RangeError('Дата вне календаря.');
  const days = readDays(storage);
  const updated = cleanDay({...days[date], ...patch}, plan.weighIn);
  if (Object.keys(updated).length) days[date] = updated;
  else delete days[date];
  storage.setItem(STORAGE_KEY, JSON.stringify(days));
  return days;
}
