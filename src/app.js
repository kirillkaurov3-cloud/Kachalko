import {addDays, FOOD, isDate, localDate, shiftMonth} from './calendar.js?v=stage1';
import {drawWeight} from './chart.js?v=stage1';
import {calendarPage, daySessions, dayTraining, sleepPage, todayPage, weightPage} from './day-view.js';
import {applyProduct, foodFromForm, nutritionPage, productCards, refreshPortion} from './diary.js?v=stage1';
import {cleanFood, NUTRIENTS} from './logs.js?v=stage1';
import {cleanName, cleanProgram, exportProgram, importProgram, plannedWorkout} from './program.js';
import {foodKey, quickProducts} from './quick.js?v=stage1';
import {progressPage} from './reports.js';
import {exportDiary, importJournal, JOURNAL_KEY, migrateJournal, readJournal, replaceDay, STORAGE_KEY, writeJournal} from './storage.js?v=stage1';
import {clockLabel, programPage, readProgramForm, workoutPage} from './training-view.js';
import {decimal, decimalText, shortDate} from './view.js';
import {comparableSets, completeSet, makeId, newExercise, newSet, remainingSeconds, startSession} from './workout.js';

const root = document.querySelector('#app');
const notice = document.querySelector('#notice');
const tabs = [
  ['today', 'Сегодня', '<circle cx="12" cy="12" r="8"/><path d="M12 8v4l3 2"/>'],
  ['workout', 'Тренировка', '<path d="M3 10v4m3-7v10m12-10v10m3-7v4M6 12h12"/>'],
  ['nutrition', 'Питание', '<path d="M5 3v6a3 3 0 0 0 6 0V3M8 3v18M17 3v8h3m0-8v18"/>'],
  ['progress', 'Прогресс', '<path d="M4 20V4m0 16h16M8 15l4-4 3 2 5-6"/>'],
];
const labels = Object.fromEntries([...tabs.map(([key, label]) => [key, label]), ['calendar', 'Календарь'],
  ['sleep', 'Сон'], ['weight', 'Вес тела'], ['program', 'Программа']]);
const route = () => {
  const page = location.hash.slice(1);
  if (page === 'stats') return 'progress';
  if (page === 'food') return 'nutrition';
  return Object.hasOwn(labels, page) ? page : 'today';
};
const state = {
  page: route(), date: localDate(), calendar: 'week', period: 'week', exercise: '', session: null,
  foodEdit: null, draftMeal: null, meal: 'breakfast', programDraft: null,
};
let journal;
let storageError = false;
try {
  journal = migrateJournal(localStorage);
} catch {
  storageError = true;
  try { journal = readJournal(localStorage); }
  catch { journal = readJournal({getItem: () => null}); }
}

let notification;
function tell(message, error = false) {
  clearTimeout(notification);
  notice.textContent = message;
  notice.dataset.error = String(error);
  if (!error) notification = setTimeout(() => { notice.textContent = ''; }, 2500);
}

function showSaveState() {
  const badge = document.querySelector('#draft-status');
  if (badge) {
    badge.textContent = storageError ? 'Последнее изменение не сохранено' : 'Черновик сохранён на устройстве';
    badge.classList.toggle('save-error', storageError);
  }
  const alert = document.querySelector('#storage-alert');
  if (alert) alert.hidden = !storageError;
}

function saved() {
  storageError = false;
  if (notice.dataset.error === 'true') notice.textContent = '';
  showSaveState();
}

function failed() {
  storageError = true;
  showSaveState();
  tell('Не удалось сохранить данные на устройстве. Проверь доступное место и повтори ввод.', true);
}

function commit(update) {
  try {
    const next = readJournal(localStorage);
    update(next);
    journal = writeJournal(localStorage, next);
  } catch (error) {
    if (error instanceof RangeError) tell(error.message, true);
    else failed();
    return false;
  }
  saved();
  return true;
}

function activeSession(value = journal) {
  return Object.values(value.sessions).filter(({finishedAt}) => finishedAt === null)
    .sort((a, b) => b.startedAt - a.startedAt)[0];
}

function visibleSession() {
  return (state.session && journal.sessions[state.session]) || activeSession() || daySessions(journal, state.date)[0];
}

function updateTimer() {
  const el = document.querySelector('#rest-clock');
  if (!el) return;
  const until = visibleSession()?.restUntil ?? null;
  const remaining = remainingSeconds(until);
  el.textContent = until === null ? '—' : remaining ? clockLabel(remaining) : 'Готово';
}

let observer;
function render(focus = null) {
  observer?.disconnect();
  let charts;
  let dates;
  let html;
  const {page, date} = state;
  if (page === 'today') html = todayPage(journal, localDate());
  if (page === 'calendar') html = calendarPage(journal, date, state.calendar);
  if (page === 'workout') {
    const session = visibleSession();
    html = session ? workoutPage(journal, session) :
      `<section class="panel stage-panel">${dayTraining(journal, date)}</section>`;
    html += '<div class="page-utilities"><a class="quiet-link" href="#program">Настроить программу</a><a class="quiet-link" href="#calendar">Открыть календарь</a></div>';
  }
  if (page === 'nutrition') html = nutritionPage(journal.days, date, state.foodEdit, {...journal, draftMeal: state.draftMeal, defaultMeal: state.meal});
  if (page === 'sleep') html = sleepPage(journal, date);
  if (page === 'weight') html = weightPage(journal, date);
  if (page === 'program') html = programPage(state.programDraft ?? journal.program);
  if (page === 'progress') ({html, charts, dates} = progressPage(journal, date, state.period, state.exercise, localDate()));
  root.innerHTML = `<div class="shell stage-shell">
    <header class="stage-header">
      <a class="brand-link" href="#today" aria-label="Kachalko, Сегодня"><span class="brand-symbol">K</span><strong>Kachalko</strong></a>
      <a class="header-calendar" href="#calendar"${page === 'calendar' ? ' aria-current="page"' : ''}>Календарь</a>
    </header>
    <nav class="stage-nav" aria-label="Основное меню">${tabs.map(([id, label, icon]) =>
      `<a href="#${id}"${page === id ? ' aria-current="page"' : ''}><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${icon}</svg><span>${label}</span></a>`).join('')}</nav>
    <main class="stage-main" id="main">
      <h1 class="page-title">${labels[page]}</h1>
      <p class="storage-alert" id="storage-alert" role="alert" hidden>Есть несохранённое изменение. Проверь доступ к хранилищу браузера.</p>
      ${html}
    </main>
    <footer class="stage-footer">
      <a class="quiet-link" href="./widget/">Виджет iPhone</a>
      <a class="quiet-link" href="#program">Программа</a>
      <details class="entry-details"><summary>Резервная копия дневника</summary>
        <div class="entry-actions"><button class="soft-button" type="button" data-action="export-diary">Скачать дневник</button>
        <label class="soft-button import-button">Импортировать дневник<input type="file" data-import="diary" accept=".json,application/json"></label></div>
        <p>Журнал хранится в этом браузере. В копию входят личные записи.</p>
      </details>
    </footer>
  </div>`;
  if (charts) {
    observer = new ResizeObserver((entries) => {
      for (const {target} of entries) {
        const name = target.dataset.chart;
        drawWeight(target, charts[name], shortDate, {dates, color: name === 'trend' ? '#a9bfdf' : undefined});
      }
    });
    root.querySelectorAll('[data-chart]').forEach((canvas) => observer.observe(canvas));
  }
  const food = root.querySelector('[data-form="food"]');
  if (food) refreshPortion(food);
  if (focus) root.querySelector(`[data-focus="${CSS.escape(focus)}"]`)?.focus({preventScroll: true});
  showSaveState();
  updateTimer();
}

function resetFood() {
  state.foodEdit = null;
  state.draftMeal = null;
}

function selectDate(date) {
  if (!isDate(date)) return;
  state.date = date;
  if (state.page === 'workout') state.session = null;
  resetFood();
  render('diary-date');
}

let routedHash;
function navigate(page, date = localDate(), session = null) {
  state.page = page;
  state.date = date;
  state.session = session;
  state.programDraft = null;
  resetFood();
  const hash = '#' + page;
  if (location.hash !== hash) {
    routedHash = hash;
    location.hash = hash;
  }
  window.scrollTo(0, 0);
  render();
}

window.addEventListener('hashchange', () => {
  if (routedHash === location.hash) {
    routedHash = undefined;
    return;
  }
  routedHash = undefined;
  const page = route();
  state.page = page;
  state.date = localDate();
  state.session = null;
  state.programDraft = null;
  resetFood();
  window.scrollTo(0, 0);
  render();
});

function changeSession(id, edit) {
  return commit((next) => {
    const session = next.sessions[id];
    if (!session || session.finishedAt !== null) throw new RangeError('Тренировка уже завершена. Открой её итог.');
    edit(session);
  });
}

function updateWorkout(action, control) {
  const session = visibleSession();
  if (!session || session.finishedAt !== null) return;
  const exerciseId = control.closest('[data-exercise]')?.dataset.exercise;
  const setId = control.closest('[data-set]')?.dataset.set;
  const success = changeSession(session.id, (current) => {
    const exercise = current.exercises.find(({id}) => id === exerciseId);
    const set = exercise?.sets.find(({id}) => id === setId);
    if (action === 'start-rest') current.restUntil = Date.now() + current.restSeconds * 1000;
    if (action === 'stop-rest') current.restUntil = null;
    if (action === 'add-set' && exercise) exercise.sets.push(newSet());
    if (action === 'copy-set' && set) {
      const prior = comparableSets(journal, current, exercise.name);
      const comparable = prior[exercise.sets.indexOf(set)] ?? prior.at(-1);
      if (comparable) Object.assign(set, {kg: comparable.kg, reps: comparable.reps, done: false});
    }
    if (action === 'toggle-set' && set) {
      if (!set.done && !completeSet(set)) throw new RangeError('Укажи рабочий вес и число повторов. Для упражнения с собственным весом введи 0 кг.');
      set.done = !set.done;
      if (set.done) current.restUntil = Date.now() + current.restSeconds * 1000;
    }
    if (action === 'finish-session') {
      if (!current.exercises.some(({sets}) => sets.some(({done}) => done))) throw new RangeError('Отметь хотя бы один выполненный подход.');
      current.finishedAt = Date.now();
      current.restUntil = null;
    }
  });
  if (success) {
    if (action === 'finish-session') {
      state.session = session.id;
      window.scrollTo(0, 0);
    }
    render(control.dataset.focus);
    if (action === 'finish-session') tell('Тренировка сохранена');
  }
}

function download(source, filename) {
  const url = URL.createObjectURL(new Blob([source], {type: 'application/json'}));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

function addFood(foods, editId = null) {
  return commit((next) => replaceDay(next, state.date, (day) => ({
    foods: [...(day.foods ?? []).filter(({id}) => id !== editId), ...foods],
  })));
}

function updateProgramDraft(action, control) {
  const form = root.querySelector('[data-form="program"]');
  const program = readProgramForm(form, state.programDraft ?? journal.program);
  const index = Number(control.dataset.value);
  const template = () => ({name: 'Новая тренировка', exercises: [{name: 'Новое упражнение', sets: 2}]});
  if (action === 'add-opening') program.opening = template();
  if (action === 'remove-opening') program.opening = null;
  if (action === 'add-template' && program.workouts.length < 14) program.workouts.push(template());
  if (action === 'remove-template' && program.workouts.length > 1) program.workouts.splice(index, 1);
  if (action === 'move-template') {
    const next = index + Number(control.dataset.direction);
    if (next >= 0 && next < program.workouts.length) [program.workouts[index], program.workouts[next]] = [program.workouts[next], program.workouts[index]];
  }
  state.programDraft = program;
  render();
}

root.addEventListener('click', (event) => {
  const control = event.target.closest('[data-action]');
  if (!control) {
    const link = event.target.closest('a[href="#workout"]');
    if (link && (state.page === 'calendar' || state.page === 'today') && link.classList.contains('primary-action')) {
      event.preventDefault();
      const session = state.page === 'calendar' ? daySessions(journal, state.date).find(({finishedAt}) => finishedAt === null) : activeSession();
      if (session) navigate('workout', session.date, session.id);
    }
    return;
  }
  const {action, value, page} = control.dataset;
  if (action === 'open-day-page') navigate(page, value);
  if (action === 'choose-date') selectDate(value);
  if (action === 'date-relative') selectDate(addDays(localDate(), Number(value)));
  if (action === 'calendar-view') { state.calendar = value; render(); }
  if (action === 'calendar-step') selectDate(state.calendar === 'week' ? addDays(state.date, Number(value) * 7) : shiftMonth(state.date, Number(value)));
  if (action === 'progress-period') { state.period = value; render(); }
  if (action === 'show-session') {
    const session = journal.sessions[value];
    if (session) navigate('workout', session.date, session.id);
  }
  if (action === 'start-session') {
    let id;
    if (commit((next) => {
      const draft = activeSession(next);
      if (draft) { id = draft.id; return; }
      const template = plannedWorkout(value, next.program);
      if (!template) throw new RangeError('На этот день нет запланированной тренировки.');
      const session = startSession(value, template, next.program.restSeconds);
      id = session.id;
      next.sessions[id] = session;
    })) navigate('workout', journal.sessions[id].date, id);
  }
  if (['start-rest', 'stop-rest', 'add-set', 'copy-set', 'toggle-set', 'finish-session'].includes(action)) updateWorkout(action, control);
  if (['add-opening', 'remove-opening', 'add-template', 'remove-template', 'move-template'].includes(action)) updateProgramDraft(action, control);
  if (action === 'quick-sleep' && commit((next) => replaceDay(next, state.date, {sleep: Number(value)}))) {
    render(); tell('Сон сохранён');
  }
  if (action === 'clear-sleep' && commit((next) => replaceDay(next, state.date, {sleep: undefined, sleepInfo: undefined}))) render();
  if (action === 'clear-weight' && commit((next) => replaceDay(next, state.date, {weight: undefined}))) render();
  if (action === 'choose-meal' || action === 'cancel-meal') {
    state.draftMeal = action === 'choose-meal' ? value : null;
    render(action === 'choose-meal' ? 'portion-0' : null);
  }
  if (action === 'edit-log' || action === 'cancel-log') {
    state.foodEdit = action === 'edit-log' ? value : null;
    render(state.foodEdit ? 'food-grams' : 'food-query');
    if (state.foodEdit) root.querySelector('[data-form="food"]').scrollIntoView({block: 'center'});
  }
  if (action === 'delete-log') {
    if (commit((next) => replaceDay(next, state.date, (day) => ({foods: (day.foods ?? []).filter(({id}) => id !== value)})))) {
      if (state.foodEdit === value) state.foodEdit = null;
      render();
    }
  }
  if (action === 'favorite-food' && commit((next) => {
    const food = next.days[state.date]?.foods?.find(({id}) => id === value);
    if (!food) return;
    const key = foodKey(food);
    next.favorites = next.favorites.some((item) => foodKey(item) === key)
      ? next.favorites.filter((item) => foodKey(item) !== key)
      : [...next.favorites, {...food, id: makeId()}];
  })) render();
  if (action === 'pick-food' || action === 'repeat-food') {
    const form = control.closest('form');
    const query = form.querySelector('[data-food-query]').value;
    const selected = quickProducts(journal.days, query, journal.favorites)[Number(value)];
    if (!selected) return;
    state.meal = form.elements.meal.value;
    if (action === 'repeat-food') {
      const entry = cleanFood({...selected, id: makeId(), meal: state.meal});
      if (entry && addFood([entry])) { render('food-query'); tell('Порция записана'); }
    } else {
      applyProduct(form, selected);
      refreshPortion(form);
      form.elements.grams.focus();
      form.elements.grams.select();
    }
  }
  if (action === 'export-diary') {
    try { download(exportDiary(localStorage), 'kachalko-diary.json'); }
    catch { tell('Не удалось прочитать дневник для экспорта.', true); }
  }
  if (action === 'export-program') download(exportProgram(journal.program), 'kachalko-program.json');
});

root.addEventListener('input', ({target}) => {
  if (target.matches('[data-food-query]')) {
    target.form.querySelector('[data-product-results]').innerHTML = productCards(journal.days, target.value, journal.favorites);
  }
  if (target.form?.dataset.form === 'food') refreshPortion(target.form);
  if (!target.matches('[data-field-set]')) return;
  const session = visibleSession();
  if (!session) return;
  const {fieldSet: field} = target.dataset;
  const exerciseId = target.closest('[data-exercise]').dataset.exercise;
  const row = target.closest('[data-set]');
  const numeric = decimal(target.value);
  const valid = field === 'kg' ? numeric >= 0 && numeric <= 1000 : Number.isInteger(numeric) && numeric >= 1 && numeric <= 1000;
  target.setAttribute('aria-invalid', String(Boolean(target.value.trim()) && !valid));
  if (changeSession(session.id, (current) => {
    const set = current.exercises.find(({id}) => id === exerciseId)?.sets.find(({id}) => id === row.dataset.set);
    if (!set) throw new RangeError('Открой тренировку заново, чтобы увидеть актуальные подходы.');
    set[field] = valid ? numeric : null;
    if (!completeSet(set)) set.done = false;
  })) {
    const set = journal.sessions[session.id].exercises.find(({id}) => id === exerciseId).sets.find(({id}) => id === row.dataset.set);
    const button = row.querySelector('[data-action="toggle-set"]');
    row.classList.toggle('set-done', set.done);
    button.setAttribute('aria-pressed', String(set.done));
    button.textContent = set.done ? 'Готово ✓' : 'Выполнить';
  } else {
    const set = session.exercises.find(({id}) => id === exerciseId)?.sets.find(({id}) => id === row.dataset.set);
    target.value = decimalText(set?.[field]);
  }
});

root.addEventListener('change', async ({target}) => {
  if (target.matches('[data-diary-date]')) selectDate(target.value);
  if (target.matches('[data-exercise-choice]')) { state.exercise = target.value; render(); }
  if (target.matches('[data-form="food"] [name="meal"]')) state.meal = target.value;
  if (!target.dataset.import || !target.files[0]) return;
  try {
    const source = await target.files[0].text();
    if (target.dataset.import === 'diary') {
      journal = importJournal(localStorage, source);
      saved();
      render();
      tell('Дневник импортирован');
    } else {
      const program = importProgram(source);
      if (commit((next) => { next.program = program; })) {
        state.programDraft = null;
        render();
        tell('Шаблон программы импортирован');
      }
    }
  } catch (error) {
    if (error instanceof SyntaxError || error instanceof TypeError) tell('Проверь формат выбранного файла.', true);
    else failed();
  } finally { target.value = ''; }
});

function saveSleep(data) {
  const {hours, minutes, bed, wake, feeling} = Object.fromEntries(data);
  const toMinutes = (time) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3));
  const automatic = !hours && !minutes && bed && wake;
  const sleep = automatic ? (toMinutes(wake) - toMinutes(bed) + 1440) % 1440 : Number(hours) * 60 + Number(minutes);
  if (!automatic && !hours && !minutes || !Number.isInteger(sleep) || sleep < 0 || sleep > 1440) {
    tell('Укажи длительность сна или время отбоя и подъёма.', true);
    return false;
  }
  return commit((next) => replaceDay(next, state.date, {sleep, sleepInfo: {bed, wake, feeling}}));
}

root.addEventListener('submit', (event) => {
  const form = event.target;
  const mode = form.dataset.form;
  if (!mode) return;
  event.preventDefault();
  const data = new FormData(form);
  if (mode === 'sleep' && saveSleep(data)) { render(); tell('Сон сохранён'); }
  if (mode === 'weight') {
    const weight = decimal(data.get('weight'));
    if (!(weight > 0 && weight <= 1000)) { tell('Введи вес тела в килограммах.', true); return; }
    if (commit((next) => replaceDay(next, state.date, {weight}))) { render(); tell('Вес тела сохранён'); }
  }
  if (mode === 'program') {
    const program = cleanProgram(readProgramForm(form, state.programDraft ?? journal.program));
    if (!program) { tell('Проверь названия и число подходов. Для каждого упражнения допустимо от 1 до 15 подходов.', true); return; }
    if (commit((next) => { next.program = program; })) {
      state.programDraft = null; render(); tell('Программа сохранена');
    }
  }
  if (mode === 'replace-exercise') {
    const name = cleanName(data.get('name'));
    const session = visibleSession();
    const id = form.closest('[data-exercise]').dataset.exercise;
    if (!name || !session) return;
    if (changeSession(session.id, (current) => {
      const index = current.exercises.findIndex((item) => item.id === id);
      if (index < 0) return;
      const exercise = current.exercises[index];
      const done = exercise.sets.filter((set) => set.done);
      const replacement = newExercise({name, sets: Math.max(1, exercise.sets.length - done.length)});
      if (done.length) {
        exercise.sets = done;
        current.exercises.splice(index + 1, 0, replacement);
      } else current.exercises[index] = replacement;
    })) render();
  }
  if (mode === 'food') {
    const item = foodFromForm(data, state.foodEdit ?? makeId());
    if (!item) { tell('Выбери продукт, укажи граммовку и проверь КБЖУ на 100 г.', true); return; }
    if (addFood([item], state.foodEdit)) {
      state.meal = item.meal ?? state.meal; state.foodEdit = null; render('food-query'); tell('Порция записана');
    }
  }
  if (mode === 'repeat-meal') {
    const template = journal.meals.find(({id}) => id === form.dataset.value);
    if (!template) return;
    const meal = data.get('meal');
    const foods = template.foods.map((food, index) => cleanFood({...food, id: makeId(), grams: decimal(data.get('portion-' + index)), meal}));
    if (!foods.every(Boolean)) { tell('Проверь граммовку каждой порции.', true); return; }
    if (addFood(foods)) { state.draftMeal = null; state.meal = meal; render(); tell('Приём пищи записан'); }
  }
  if (mode === 'save-meal') {
    const name = cleanName(data.get('name'));
    const meal = form.dataset.value;
    if (!name || !FOOD.some(({key}) => key === meal)) return;
    if (commit((next) => {
      const foods = (next.days[state.date]?.foods ?? []).filter((item) => item.meal === meal);
      if (!foods.length) throw new RangeError('Добавь продукт в этот приём пищи.');
      const existing = next.meals.find((item) => item.meal === meal && item.name === name);
      next.meals = [...next.meals.filter((item) => item !== existing), {id: existing?.id ?? makeId(), name, meal, foods}];
    })) { render(); tell('Шаблон приёма пищи сохранён'); }
  }
  if (mode === 'goals') {
    const entries = NUTRIENTS.filter(({key}) => data.get(key).trim()).map(({key}) => [key, decimal(data.get(key))]);
    if (entries.some(([, value]) => !(value > 0 && value <= 50000))) { tell('Введи положительные значения для целей.', true); return; }
    if (commit((next) => { next.goals = Object.fromEntries(entries); })) { render(); tell('Цели сохранены'); }
  }
});

window.addEventListener('storage', ({key}) => {
  if (key !== JOURNAL_KEY && key !== STORAGE_KEY && key !== null) return;
  try { journal = readJournal(localStorage); render(); }
  catch { failed(); }
});
document.addEventListener('visibilitychange', updateTimer);
window.addEventListener('pageshow', updateTimer);
setInterval(updateTimer, 500);
render();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => {});
