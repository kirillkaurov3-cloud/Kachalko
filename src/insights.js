import {addDays, monthStart, shiftMonth, weekStart, isDate} from './calendar.js?v=release3';
import {NUTRIENTS, sumNutrition} from './logs.js?v=release3';
import {exerciseIdentity, workoutRecords} from './workout.js?v=release3';

const dayMs = 86400000;
export const average = (values) => values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null;
const minDate = (a, b) => a < b ? a : b;

function dateRange(first, end) {
  const count = (Date.parse(end) - Date.parse(first)) / dayMs + 1;
  return Array.from({length: Math.max(0, count)}, (_, index) => addDays(first, index));
}

export function periods(date, mode, today) {
  const month = mode === 'month';
  const span = mode === 'quarter' ? 84 : 7;
  const anchor = month ? monthStart(date) : weekStart(date);
  const first = mode === 'quarter' ? addDays(anchor, -77) : anchor;
  const end = month ? addDays(shiftMonth(first, 1), -1) : addDays(first, span - 1);
  const last = minDate(end, today);
  const current = dateRange(first, last);
  const before = month ? shiftMonth(first, -1) : addDays(first, -span);
  const previous = current.length ? dateRange(before, minDate(addDays(first, -1), addDays(before, current.length - 1))) : [];
  return {current, previous, first, last: current.at(-1), end};
}

function dailyRows(journal, dates) {
  const finished = Object.values(journal.sessions).filter(({finishedAt}) => finishedAt !== null);
  const counts = new Map();
  for (const {date} of finished) counts.set(date, (counts.get(date) ?? 0) + 1);
  return dates.map((date) => {
    const day = journal.days[date] ?? {};
    return {date, ...day, training: counts.get(date) ?? 0, macros: day.foods?.length ? sumNutrition(day.foods) : null};
  });
}

export function periodStats(journal, dates) {
  const rows = dailyRows(journal, dates);
  const sleep = rows.filter(({sleep}) => sleep != null);
  const foods = rows.filter(({macros}) => macros);
  const complete = foods.filter(({foodComplete}) => foodComplete);
  const recentWeights = rows.slice(-7).filter(({weight}) => weight != null);
  return {rows, workouts: rows.reduce((count, row) => count + row.training, 0),
    sleepCount: sleep.length, sleepAverage: average(sleep.map((row) => row.sleep)),
    foodCount: foods.length, completeCount: complete.length,
    macros: Object.fromEntries(NUTRIENTS.map(({key}) => [key, average(complete.map((row) => row.macros[key]))])),
    weightCount: recentWeights.length, weightAverage: recentWeights.length >= 3 ? average(recentWeights.map(({weight}) => weight)) : null};
}

export function bodyWeightPoints(journal, dates) {
  const points = [];
  const trend = [];
  for (const date of dates) {
    const actual = journal.days[date]?.weight;
    if (actual == null) continue;
    points.push({date, value: actual});
    const last = dateRange(addDays(date, -6), date).map((day) => journal.days[day]?.weight).filter((value) => value != null);
    if (last.length >= 3) trend.push({date, value: average(last), count: last.length});
  }
  return {points, trend};
}

export const workingRecords = (journal) => workoutRecords(journal).filter((set) => set.sessionId);
export function exerciseOptions(journal) {
  return new Map(workoutRecords(journal).map((set) => [exerciseIdentity(set.name, set.variant),
    {name: set.name, variant: set.variant || '', label: set.name + (set.variant ? ' · ' + set.variant : '')}]));
}

export function exerciseHistory(journal, selection) {
  const records = workoutRecords(journal).filter((set) => exerciseIdentity(set.name, set.variant) === selection);
  return {work: records.filter((set) => set.sessionId), legacy: records.filter((set) => !set.sessionId)};
}

function best(sets, key) {
  return sets.reduce((result, set) => !result || set[key] >= result[key] ? set : result, null);
}

export const recordsFor = (sets, reps, kg) => ({
  weight: best(sets.filter((set) => set.reps === reps), 'kg'),
  reps: best(sets.filter((set) => set.kg === kg), 'reps'),
});

export function compareExerciseSets(before, after) {
  if (!before?.length || !after?.length) return null;
  const comparisons = [];
  for (const set of after) {
    const sameWeight = best(before.filter(({kg}) => kg === set.kg), 'reps');
    const sameReps = best(before.filter(({reps}) => reps === set.reps), 'kg');
    if (sameWeight) comparisons.push({previous: sameWeight, current: set, delta: set.reps - sameWeight.reps, metric: 'reps'});
    if (sameReps) comparisons.push({previous: sameReps, current: set, delta: set.kg - sameReps.kg, metric: 'kg'});
  }
  return comparisons.find(({delta}) => delta > 0) ?? comparisons.find(({delta}) => delta === 0)
    ?? comparisons[0] ?? {previous: before.at(-1), current: after.at(-1), delta: null};
}

function sessionsFor(records) {
  const sessions = new Map();
  for (const entry of records) {
    const sets = sessions.get(entry.sessionId) ?? [];
    sets.push(entry);
    sessions.set(entry.sessionId, sets);
  }
  return [...sessions.values()];
}

export function compareRecent(records) {
  const entries = sessionsFor(records);
  return compareExerciseSets(entries.at(-2), entries.at(-1));
}

export function cleanPersonalGoals(value) {
  const result = {};
  if (Number.isInteger(value?.training) && value.training >= 1 && value.training <= 14) result.training = value.training;
  if (Number.isInteger(value?.sleep) && value.sleep >= 60 && value.sleep <= 1440) result.sleep = value.sleep;
  const exercise = value?.exercise;
  if (typeof exercise?.id === 'string' && exercise.id.length <= 375 &&
      Number.isFinite(exercise.kg) && exercise.kg >= 0 && exercise.kg <= 1000 &&
      Number.isInteger(exercise.reps) && exercise.reps >= 1 && exercise.reps <= 1000) result.exercise = {id: exercise.id, kg: exercise.kg, reps: exercise.reps};
  return result;
}

export function cleanFocus(value) {
  return Object.fromEntries(Object.entries(value ?? {}).flatMap(([date, entry]) => {
    if (!isDate(date)) return [];
    const text = typeof entry?.text === 'string' ? entry.text.trim().slice(0, 120) : '';
    return text || entry?.dismissed === true ? [[date, {text, dismissed: entry?.dismissed === true}]] : [];
  }));
}

export function weeklyReview(journal, today) {
  const window = periods(today, 'week', today);
  const current = periodStats(journal, window.current);
  const previous = periodStats(journal, window.previous);
  const focus = journal.weekFocus?.[window.first];
  const options = exerciseOptions(journal);
  const preferred = [...new Set([...(journal.pins ?? []), ...options.keys()])];
  const changes = preferred.map((id) => {
    const {work} = exerciseHistory(journal, id);
    const change = compareRecent(work.filter((set) => set.date <= today));
    return change?.current.date >= window.first ? {...change, label: options.get(id)?.label} : null;
  });
  const improvement = changes.find((change) => change?.delta > 0);
  const observation = improvement ?? changes.find((change) => change && change.delta != null);
  const sleepDelta = current.sleepCount >= 3 && previous.sleepCount >= 3 ? Math.round(current.sleepAverage - previous.sleepAverage) : null;
  const weightDelta = current.weightAverage != null && previous.weightAverage != null ? current.weightAverage - previous.weightAverage : null;
  const weeklyGoal = journal.personalGoals?.training;
  const action = current.sleepCount < Math.min(window.current.length, 3) ? {text: 'Записать сон', page: 'sleep'}
    : improvement ? {text: 'Продолжить отслеживать ' + improvement.current.name, page: 'progress'}
    : weeklyGoal && current.workouts < weeklyGoal ? {text: 'Свериться с целью по тренировкам', page: 'progress'}
    : current.weightCount < Math.min(window.current.length, 3) ? {text: 'Записать вес тела', page: 'weight'}
    : !current.foodCount ? {text: 'Записать привычный приём пищи', page: 'nutrition'}
    : {text: 'Посмотреть записи недели', page: 'progress'};
  return {window, current, previous, improvement, observation, sleepDelta, weightDelta, focus, action};
}

export function breakfastChoices(day) {
  const map = new Map();
  for (const food of day?.foods ?? []) {
    const key = food.meal ?? '';
    map.set(key, [...(map.get(key) ?? []), food]);
  }
  return map;
}

export function undoFoodBatch(journal, {date, ids}, updateDay) {
  const keys = new Set(ids);
  updateDay(journal, date, (day) => ({foods: (day.foods ?? []).filter(({id}) => !keys.has(id))}));
}
