import {FOOD, isDate} from './calendar.js?v=release3';
import {cleanFood, cleanLift, NUTRIENTS} from './logs.js?v=release3';
import {cleanName, cleanProgram, DEFAULT_PROGRAM} from './program.js?v=release3';
import {cleanProgression, cleanSession, exerciseKey, validId} from './workout.js?v=release3';
import {cleanAppointment} from './appointments.js?v=release3';
import {cleanFocus, cleanPersonalGoals} from './insights.js?v=release3';
import {cleanRecipe} from './recipes.js?v=release3';

export const STORAGE_KEY = 'kachalko:calendar:v1';
export const JOURNAL_KEY = 'kachalko:calendar:v2';
const isObject = (value) => value && typeof value === 'object' && !Array.isArray(value);
const byId = (entries) => [...new Map(entries.map((entry) => [entry.id, entry])).values()];
const cleanList = (values, clean) => Array.isArray(values) ? byId(values.map(clean).filter(Boolean)) : [];
const time = (value) => typeof value === 'string' && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value) ? value : null;

function cleanDay(value) {
  const day = {};
  if (!isObject(value)) return day;
  for (const {key} of FOOD) if (value[key] === true) day[key] = true;
  if (Number.isInteger(value.sleep) && value.sleep >= 0 && value.sleep <= 1440) day.sleep = value.sleep;
  if (day.sleep !== undefined && isObject(value.sleepInfo)) {
    const {bed, wake, feeling, zone} = value.sleepInfo;
    const info = {};
    if (time(bed)) info.bed = bed;
    if (time(wake)) info.wake = wake;
    if ((info.bed || info.wake) && typeof zone === 'string' && /^[A-Za-z0-9_+/-]{1,60}$/.test(zone)) info.zone = zone;
    if (typeof feeling === 'string' && feeling.trim()) info.feeling = feeling.trim().slice(0, 160);
    else if (Number.isInteger(feeling) && feeling >= 1 && feeling <= 5) info.feeling = String(feeling);
    if (Object.keys(info).length) day.sleepInfo = info;
  }
  if (Number.isFinite(value.weight) && value.weight > 0 && value.weight <= 1000) day.weight = value.weight;
  const foods = cleanList(value.foods, cleanFood);
  const lifts = cleanList(value.lifts, cleanLift);
  if (foods.length) day.foods = foods;
  if (value.foodComplete === true) day.foodComplete = true;
  if (lifts.length) day.lifts = lifts;
  return day;
}

function cleanDays(value) {
  if (!isObject(value)) return {};
  return Object.fromEntries(Object.entries(value).flatMap(([date, input]) => {
    if (!isDate(date)) return [];
    const day = cleanDay(input);
    return Object.keys(day).length ? [[date, day]] : [];
  }));
}

function cleanMeal(value) {
  const name = cleanName(value?.name);
  const foods = cleanList(value?.foods, cleanFood);
  const meal = FOOD.find(({key}) => key === value?.meal)?.key;
  return name && validId(value.id) && meal && foods.length ? {id: value.id, name, meal, foods} : null;
}

function cleanGoals(value) {
  return Object.fromEntries(NUTRIENTS.flatMap(({key}) => {
    const target = value?.[key];
    return Number.isFinite(target) && target > 0 && target <= 50000 ? [[key, target]] : [];
  }));
}

function cleanJournal(value) {
  const sessions = cleanList(Object.values(isObject(value?.sessions) ? value.sessions : {}), cleanSession);
  const progression = Array.isArray(value?.progressions) ? value.progressions.map(cleanProgression).filter(Boolean) : [];
  const appointments = cleanList(Object.values(isObject(value?.appointments) ? value.appointments : {}), cleanAppointment);
  return {
    days: cleanDays(value?.days),
    program: cleanProgram(value?.program) ?? structuredClone(DEFAULT_PROGRAM),
    sessions: Object.fromEntries(sessions.map((session) => [session.id, session])),
    favorites: cleanList(value?.favorites, cleanFood),
    meals: cleanList(value?.meals, cleanMeal),
    goals: cleanGoals(value?.goals),
    progressions: [...new Map(progression.map((rule) => [exerciseKey(rule.name), rule])).values()],
    recipes: cleanList(value?.recipes, cleanRecipe),
    appointments: Object.fromEntries(appointments.map((entry) => [entry.source, entry])),
    pins: Array.isArray(value?.pins) ? [...new Set(value.pins.filter((id) => typeof id === 'string' && id.length <= 375))].slice(0, 3) : [],
    weekFocus: isObject(value?.weekFocus) ? cleanFocus(value.weekFocus) : {},
    personalGoals: cleanPersonalGoals(value?.personalGoals),
  };
}

function parse(raw) { try { return JSON.parse(raw); } catch { return null; } }

export function readJournal(storage) {
  const current = parse(storage.getItem(JOURNAL_KEY));
  return cleanJournal(isObject(current) ? current : {days: parse(storage.getItem(STORAGE_KEY))});
}

export function writeJournal(storage, value) {
  const journal = cleanJournal(value);
  storage.setItem(JOURNAL_KEY, JSON.stringify(journal));
  return journal;
}

export function migrateJournal(storage) {
  const value = readJournal(storage);
  if (!storage.getItem(JOURNAL_KEY) && storage.getItem(STORAGE_KEY)) writeJournal(storage, value);
  return value;
}

export const readDays = (storage) => readJournal(storage).days;

export function replaceDay(journal, date, patch) {
  if (!isDate(date)) throw new RangeError('Некорректная дата.');
  const current = journal.days[date] ?? {};
  const next = cleanDay({...current, ...(typeof patch === 'function' ? patch(current) : patch)});
  if (Object.keys(next).length) journal.days[date] = next;
  else delete journal.days[date];
}

export function saveDay(storage, date, patch) {
  const journal = readJournal(storage);
  replaceDay(journal, date, patch);
  return writeJournal(storage, journal).days;
}

export function exportDiary(storage) {
  return JSON.stringify({format: 'kachalko-diary', version: 2, ...readJournal(storage)}, null, 2);
}

export function importJournal(storage, source) {
  const value = JSON.parse(source);
  if (value?.format !== 'kachalko-diary' || ![1, 2].includes(value.version) || !isObject(value.days)) {
    throw new TypeError('Неверный формат резервной копии.');
  }
  const incoming = cleanJournal(value.version === 1 ? {days: value.days} : value);
  if (Object.keys(value.days).length && !Object.keys(incoming.days).length) throw new TypeError('В файле нет подходящих записей.');
  const current = readJournal(storage);
  for (const [date, day] of Object.entries(incoming.days)) {
    const existing = current.days[date] ?? {};
    const merged = {...day, ...existing};
    for (const field of ['foods', 'lifts']) {
      const entries = byId([...(day[field] ?? []), ...(existing[field] ?? [])]);
      if (entries.length) merged[field] = entries;
    }
    current.days[date] = merged;
  }
  if (value.version === 2) {
    const hasLocalSettings = Boolean(storage.getItem(JOURNAL_KEY));
    if (!hasLocalSettings || JSON.stringify(current.program) === JSON.stringify(DEFAULT_PROGRAM)) current.program = incoming.program;
    current.sessions = {...incoming.sessions, ...current.sessions};
    current.favorites = byId([...incoming.favorites, ...current.favorites]);
    current.meals = byId([...incoming.meals, ...current.meals]);
    current.goals = {...incoming.goals, ...current.goals};
    current.progressions = [...incoming.progressions, ...current.progressions];
    current.recipes = byId([...incoming.recipes, ...current.recipes]);
    current.appointments = {...incoming.appointments, ...current.appointments};
    current.pins = [...new Set([...current.pins, ...incoming.pins])].slice(0, 3);
    current.weekFocus = {...incoming.weekFocus, ...current.weekFocus};
    current.personalGoals = {...incoming.personalGoals, ...current.personalGoals};
  }
  return writeJournal(storage, current);
}

export const importDiary = (storage, source) => importJournal(storage, source).days;
