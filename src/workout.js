import {isDate} from './calendar.js?v=release3';
import {cleanName} from './program.js?v=release3';

export const exerciseKey = (name) => cleanName(name).toLocaleLowerCase('ru').replaceAll('ё', 'е');
export const exerciseIdentity = (name, variant = '') => JSON.stringify([exerciseKey(name), exerciseKey(variant)]);
export const makeId = () => crypto.randomUUID();
export const validId = (id) => typeof id === 'string' && /^[\w-]{1,60}$/.test(id);

const kgValid = (value) => Number.isFinite(value) && value >= 0 && value <= 1000;
const repsValid = (value) => Number.isInteger(value) && value >= 1 && value <= 1000;
export const completeSet = (set) => kgValid(set.kg) && repsValid(set.reps);
const timestamp = (value) => Number.isFinite(value) && value >= 0 ? value : null;
export const cleanNote = (note) => typeof note === 'string' ? note.trim().slice(0, 180) : '';

function cleanSet(value) {
  if (!validId(value?.id)) return null;
  const set = {id: value.id, kg: kgValid(value.kg) ? value.kg : null, reps: repsValid(value.reps) ? value.reps : null,
    warmup: value.warmup === true};
  return {...set, done: value.done === true && completeSet(set)};
}

export function cleanSession(value) {
  const name = cleanName(value?.name);
  if (!validId(value?.id) || !isDate(value.date) || !name || !Array.isArray(value.exercises) || timestamp(value.startedAt) === null) return null;
  const exercises = value.exercises.flatMap((item) => {
    const name = cleanName(item?.name);
    if (!name || !validId(item.id) || !Array.isArray(item.sets)) return [];
    const sets = item.sets.map(cleanSet).filter(Boolean);
    const planned = Number.isInteger(item.planned) && item.planned >= 1 && item.planned <= 1000 ? item.planned :
      Math.max(1, sets.filter((set) => !set.warmup).length);
    return [{id: item.id, name, sets, planned, note: cleanNote(item.note), variant: cleanName(item.variant)}];
  });
  return {
    id: value.id, date: value.date, planDate: isDate(value.planDate) ? value.planDate : value.date, name, exercises,
    startedAt: value.startedAt, finishedAt: timestamp(value.finishedAt),
    restUntil: timestamp(value.restUntil), restSetId: validId(value.restSetId) ? value.restSetId : null,
    restSeconds: Number.isInteger(value.restSeconds) && value.restSeconds >= 15 && value.restSeconds <= 900 ? value.restSeconds : 90,
  };
}

export const newSet = (warmup = false) => ({id: makeId(), kg: null, reps: null, done: false, warmup});
export const newExercise = ({name, sets}) => ({
  id: makeId(), name, sets: Array.from({length: sets}, () => newSet()), planned: sets, note: '', variant: '',
});

export function startSession(date, template, restSeconds, now = Date.now(), planDate = date) {
  return {
    id: makeId(), date, planDate, name: template.name,
    exercises: template.exercises.map(newExercise),
    startedAt: now, finishedAt: null, restUntil: null, restSetId: null, restSeconds,
  };
}

export function remainingSeconds(until, now = Date.now()) {
  return until === null ? 0 : Math.max(0, Math.ceil((until - now) / 1000));
}

export function undoCompletion(session, set) {
  set.done = false;
  if (session.restSetId === set.id) {
    session.restUntil = null;
    session.restSetId = null;
  }
}

export function workoutRecords(journal, excludedId) {
  const legacy = Object.entries(journal.days).flatMap(([date, day]) =>
    (day.lifts ?? []).map((set) => ({...set, date, sessionId: null})));
  const sessions = Object.values(journal.sessions).filter((value) => value.finishedAt !== null && value.id !== excludedId);
  const sets = sessions.sort((a, b) => a.finishedAt - b.finishedAt).flatMap((session) =>
    session.exercises.flatMap(({name, variant, sets}) => sets.filter((set) => set.done && !set.warmup)
      .map((set) => ({...set, name, variant, date: session.date, sessionId: session.id}))));
  return [...legacy, ...sets].sort((a, b) => a.date.localeCompare(b.date));
}

export function previousExercise(journal, session, name, variant = '') {
  const key = exerciseIdentity(name, variant);
  const previous = Object.values(journal.sessions)
    .filter((entry) => entry.id !== session.id && entry.finishedAt !== null && entry.date <= session.date &&
      entry.finishedAt <= session.startedAt)
    .sort((a, b) => b.date.localeCompare(a.date) || b.finishedAt - a.finishedAt);
  let latest;
  for (const entry of previous) {
    const exercise = entry.exercises.find((item) => exerciseIdentity(item.name, item.variant) === key && item.sets.some((set) => set.done && !set.warmup));
    if (exercise) {
      latest = {exercise, date: entry.date, sessionId: entry.id, sets: exercise.sets.filter((set) => set.done && !set.warmup)};
      break;
    }
  }
  const legacy = Object.keys(journal.days).filter((date) => date <= session.date && (!latest || date > latest.date)).sort().reverse();
  for (const date of legacy) {
    const sets = (journal.days[date].lifts ?? []).filter((entry) => exerciseIdentity(entry.name) === key);
    if (sets.length) return {date, sessionId: null, sets};
  }
  return latest ?? null;
}

export const comparableSets = (journal, session, name) => previousExercise(journal, session, name)?.sets ?? [];

export function comparableSet(prior, exercise, set) {
  if (set.warmup) return null;
  const index = exercise.sets.filter((item) => !item.warmup).indexOf(set);
  return prior[index] ?? prior.at(-1) ?? null;
}

export function cleanProgression(value) {
  const name = cleanName(value?.name);
  const {min, max, step} = value ?? {};
  return name && repsValid(min) && repsValid(max) && min <= max && kgValid(step) && step > 0
    ? {name, min, max, step} : null;
}

export function progressionAdvice(rule, prior) {
  if (!rule || !prior?.exercise) return null;
  const {planned, sets} = prior.exercise;
  const working = sets.filter((set) => !set.warmup).slice(0, planned);
  if (!working.length || working.length !== planned || !working.every((set) => set.done)) return null;
  const increase = working.every((set) => set.reps >= rule.max);
  const weights = working.map((set) => set.kg);
  const targets = increase ? weights.map((kg) => Math.round((kg + rule.step) * 1e6) / 1e6) : weights;
  if (!targets.every(kgValid)) return null;
  return {targets, increase, reps: working.map((set) => set.reps)};
}

export function compareSets(a, b) {
  return a.kg - b.kg || (a.reps ?? 0) - (b.reps ?? 0);
}

export function sessionSummary(journal, session) {
  const earlier = workoutRecords(journal, session.id).filter((set) => set.sessionId && set.date <= session.date &&
    journal.sessions[set.sessionId]?.finishedAt <= session.finishedAt);
  const previous = new Map();
  for (const set of earlier) {
    const key = exerciseIdentity(set.name, set.variant);
    const group = previous.get(key) ?? [];
    group.push(set);
    previous.set(key, group);
  }
  const improvements = new Map();
  let count = 0;
  let warmups = 0;
  let volume = 0;
  for (const exercise of session.exercises) {
    const key = exerciseIdentity(exercise.name, exercise.variant);
    const group = previous.get(key) ?? [];
    for (const set of exercise.sets.filter((item) => item.done)) {
      if (set.warmup) { warmups++; continue; }
      count++;
      volume += set.kg * set.reps;
      const weightMatches = group.filter((entry) => entry.kg === set.kg);
      const repMatches = group.filter((entry) => entry.reps === set.reps);
      const better = weightMatches.length && weightMatches.every((entry) => entry.reps < set.reps) ||
        repMatches.length && repMatches.every((entry) => entry.kg < set.kg);
      if (better && (!improvements.has(key) || compareSets(set, improvements.get(key)) > 0)) {
        improvements.set(key, {...set, name: exercise.name, variant: exercise.variant, exerciseId: exercise.id});
      }
    }
  }
  const records = [...improvements.values()];
  return {count, warmups, volume, records};
}
