import {FOOD, schedule} from './calendar.js';
import {cleanFood, cleanLift} from './logs.js';

export const STORAGE_KEY = 'kachalko:calendar:v1';

function cleanDay(value, weighIn) {
  const day = {};
  if (!value || typeof value !== 'object') return day;
  for (const {key} of FOOD) {
    if (value[key] === true) day[key] = true;
  }
  if (Number.isInteger(value.sleep) && value.sleep >= 0 && value.sleep <= 1440) day.sleep = value.sleep;
  if (weighIn && Number.isFinite(value.weight) && value.weight > 0 && value.weight <= 1000) day.weight = value.weight;
  const foods = Array.isArray(value.foods) ? value.foods.map(cleanFood).filter(Boolean) : [];
  const lifts = Array.isArray(value.lifts) ? value.lifts.map(cleanLift).filter(Boolean) : [];
  if (foods.length) day.foods = foods;
  if (lifts.length) day.lifts = lifts;
  return day;
}

function cleanDays(value) {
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

export function readDays(storage) {
  const encoded = storage.getItem(STORAGE_KEY);
  if (!encoded) return {};
  try { return cleanDays(JSON.parse(encoded)); } catch { return {}; }
}

export function exportDiary(storage) {
  return JSON.stringify({format: 'kachalko-diary', version: 1, days: readDays(storage)}, null, 2);
}

export function importDiary(storage, source) {
  const backup = JSON.parse(source);
  if (backup?.format !== 'kachalko-diary' || backup.version !== 1 ||
      !backup.days || typeof backup.days !== 'object' || Array.isArray(backup.days)) {
    throw new TypeError('Неверный формат резервной копии.');
  }
  const imported = cleanDays(backup.days);
  if (Object.keys(backup.days).length && !Object.keys(imported).length) {
    throw new TypeError('В файле нет подходящих записей.');
  }
  const days = readDays(storage);
  for (const [date, incoming] of Object.entries(imported)) {
    const current = days[date] ?? {};
    const merged = {...incoming, ...current};
    for (const field of ['foods', 'lifts']) {
      const byId = new Map((current[field] ?? []).map((entry) => [entry.id, entry]));
      for (const entry of incoming[field] ?? []) if (!byId.has(entry.id)) byId.set(entry.id, entry);
      if (byId.size) merged[field] = [...byId.values()];
    }
    days[date] = merged;
  }
  storage.setItem(STORAGE_KEY, JSON.stringify(days));
  return days;
}

export function saveDay(storage, date, patch) {
  const plan = schedule(date);
  if (!plan) throw new RangeError('Дата вне календаря.');
  const days = readDays(storage);
  const current = days[date] ?? {};
  const changes = typeof patch === 'function' ? patch(current) : patch;
  const updated = cleanDay({...current, ...changes}, plan.weighIn);
  if (Object.keys(updated).length) days[date] = updated;
  else delete days[date];
  storage.setItem(STORAGE_KEY, JSON.stringify(days));
  return days;
}
