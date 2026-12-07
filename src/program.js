import {addDays, FIRST_DAY, isDate, TRAININGS} from './calendar.js?v=release3';

const exercises = [
  ['Тяга верхнего блока', 'Тяга горизонтального блока', 'Разгибание рук на блоке'],
  ['Жим лёжа', 'Жим гантелей', 'Подъём гантелей на бицепс'],
  ['Приседания', 'Жим ногами', 'Сгибание ног'],
  ['Скручивания', 'Жим гантелей сидя', 'Махи гантелями в стороны', 'Шраги'],
];

export const titleOf = ({main, extra}) => extra ? main + ' + ' + extra.toLowerCase() : main;
const template = (name, names) => ({name, exercises: names.map((name) => ({name, sets: 2}))});

export const DEFAULT_PROGRAM = {
  startDate: FIRST_DAY,
  interval: 2,
  restSeconds: 90,
  opening: template('Ноги', exercises[2]),
  workouts: TRAININGS.map((training, index) => template(titleOf(training), exercises[index])),
};

export const cleanName = (value) => typeof value === 'string' ? value.trim().replace(/\s+/g, ' ').slice(0, 80) : '';
const boundedInteger = (value, min, max) => Number.isInteger(value) && value >= min && value <= max;

function cleanTemplate(value) {
  const name = cleanName(value?.name);
  if (!name || !Array.isArray(value.exercises) || !value.exercises.length || value.exercises.length > 30) return null;
  const items = value.exercises.map((exercise) => {
    const name = cleanName(exercise?.name);
    return name && boundedInteger(exercise.sets, 1, 15) ? {name, sets: exercise.sets} : null;
  });
  return items.every(Boolean) ? {name, exercises: items} : null;
}

export function cleanProgram(value) {
  if (!isDate(value?.startDate) || !boundedInteger(value.interval, 1, 14) ||
      !boundedInteger(value.restSeconds, 15, 900) || !Array.isArray(value.workouts) ||
      !value.workouts.length || value.workouts.length > 14) return null;
  const workouts = value.workouts.map(cleanTemplate);
  const opening = value.opening == null ? null : cleanTemplate(value.opening);
  if (!workouts.every(Boolean) || value.opening != null && !opening) return null;
  return {startDate: value.startDate, interval: value.interval, restSeconds: value.restSeconds, opening, workouts};
}

export function plannedWorkout(date, program) {
  if (!isDate(date) || date < program.startDate) return null;
  const offset = (Date.parse(date) - Date.parse(program.startDate)) / 86_400_000;
  if (offset % program.interval !== 0) return null;
  const position = offset / program.interval;
  if (position === 0 && program.opening) return program.opening;
  return program.workouts[(position - Number(Boolean(program.opening))) % program.workouts.length];
}

export function nextWorkout(date, program) {
  if (date < program.startDate) return {date: program.startDate, template: plannedWorkout(program.startDate, program)};
  for (let offset = 1; offset <= program.interval; offset++) {
    const next = addDays(date, offset);
    const template = plannedWorkout(next, program);
    if (template) return {date: next, template};
  }
  return null;
}

export function exportProgram(program) {
  return JSON.stringify({format: 'kachalko-program', version: 1, program: cleanProgram(program)}, null, 2);
}

export function importProgram(source) {
  const file = JSON.parse(source);
  const program = file?.format === 'kachalko-program' && file.version === 1 && cleanProgram(file.program);
  if (!program) throw new TypeError('Неверный формат шаблона тренировки.');
  return program;
}
