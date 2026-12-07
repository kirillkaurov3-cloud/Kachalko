import {isDate} from './calendar.js?v=stage1';
import {cleanName} from './program.js';

export const exerciseKey = (name) => cleanName(name).toLocaleLowerCase('ru').replaceAll('ё', 'е');
export const makeId = () => crypto.randomUUID();
export const validId = (id) => typeof id === 'string' && /^[\w-]{1,60}$/.test(id);

const kgValid = (value) => Number.isFinite(value) && value >= 0 && value <= 1000;
const repsValid = (value) => Number.isInteger(value) && value >= 1 && value <= 1000;
export const completeSet = (set) => kgValid(set.kg) && repsValid(set.reps);
const timestamp = (value) => Number.isFinite(value) && value >= 0 ? value : null;

function cleanSet(value) {
  if (!validId(value?.id)) return null;
  const set = {id: value.id, kg: kgValid(value.kg) ? value.kg : null, reps: repsValid(value.reps) ? value.reps : null};
  return {...set, done: value.done === true && completeSet(set)};
}

export function cleanSession(value) {
  const name = cleanName(value?.name);
  if (!validId(value?.id) || !isDate(value.date) || !name || !Array.isArray(value.exercises) || timestamp(value.startedAt) === null) return null;
  const exercises = value.exercises.flatMap((item) => {
    const name = cleanName(item?.name);
    if (!name || !validId(item.id) || !Array.isArray(item.sets)) return [];
    return [{id: item.id, name, sets: item.sets.map(cleanSet).filter(Boolean)}];
  });
  return {
    id: value.id, date: value.date, name, exercises,
    startedAt: value.startedAt, finishedAt: timestamp(value.finishedAt),
    restUntil: timestamp(value.restUntil),
    restSeconds: Number.isInteger(value.restSeconds) && value.restSeconds >= 15 && value.restSeconds <= 900 ? value.restSeconds : 90,
  };
}

export const newSet = () => ({id: makeId(), kg: null, reps: null, done: false});
export const newExercise = ({name, sets}) => ({id: makeId(), name, sets: Array.from({length: sets}, newSet)});

export function startSession(date, template, restSeconds, now = Date.now()) {
  return {
    id: makeId(), date, name: template.name,
    exercises: template.exercises.map(newExercise),
    startedAt: now, finishedAt: null, restUntil: null, restSeconds,
  };
}

export function remainingSeconds(until, now = Date.now()) {
  return until === null ? 0 : Math.max(0, Math.ceil((until - now) / 1000));
}

export function workoutRecords(journal, excludedId) {
  const legacy = Object.entries(journal.days).flatMap(([date, day]) =>
    (day.lifts ?? []).map((set) => ({...set, date, sessionId: null})));
  const sessions = Object.values(journal.sessions).filter((value) => value.finishedAt !== null && value.id !== excludedId);
  const sets = sessions.sort((a, b) => a.finishedAt - b.finishedAt).flatMap((session) =>
    session.exercises.flatMap(({name, sets}) => sets.filter((set) => set.done)
      .map((set) => ({...set, name, date: session.date, sessionId: session.id}))));
  return [...legacy, ...sets].sort((a, b) => a.date.localeCompare(b.date));
}

export function comparableSets(journal, session, name) {
  const matches = workoutRecords(journal, session.id)
    .filter((entry) => entry.date <= session.date && exerciseKey(entry.name) === exerciseKey(name));
  const last = matches.at(-1);
  if (!last) return [];
  return matches.filter((entry) => entry.sessionId === last.sessionId && entry.date === last.date);
}

export function compareSets(a, b) {
  return a.kg - b.kg || (a.reps ?? 0) - (b.reps ?? 0);
}

export function sessionSummary(journal, session) {
  const earlier = workoutRecords(journal, session.id).filter((set) => set.date <= session.date &&
    (set.sessionId === null || journal.sessions[set.sessionId]?.finishedAt <= session.finishedAt));
  const previous = new Map();
  const best = new Map();
  const update = (map, set) => {
    const key = exerciseKey(set.name);
    if (!map.has(key) || compareSets(set, map.get(key)) > 0) map.set(key, set);
  };
  for (const set of earlier) update(previous, set);
  let count = 0;
  let volume = 0;
  for (const exercise of session.exercises) {
    for (const set of exercise.sets.filter((set) => set.done)) {
      count++;
      volume += set.kg * set.reps;
      update(best, {...set, name: exercise.name});
    }
  }
  const records = [...best].filter(([key, set]) => !previous.has(key) || compareSets(set, previous.get(key)) > 0)
    .map(([, set]) => set);
  return {count, volume, records};
}
