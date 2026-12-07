import {addDays, FOOD, isDate, localDate, shiftMonth, weekStart} from './calendar.js?v=release3';
import {appointmentFor, calendarEvent, cleanAppointment, localZone, shareText} from './appointments.js?v=release3';
import {drawWeight} from './chart.js?v=release3';
import {calendarPage, daySessions, dayTraining, sleepPage, todayPage, weightPage} from './day-view.js?v=release3';
import {applyProduct, foodFromForm, mealPortions, nutritionPage, productCards, refreshCopiedMeal, refreshPortion} from './diary.js?v=release3';
import {breakfastChoices, cleanPersonalGoals, exerciseOptions, undoFoodBatch} from './insights.js?v=release3';
import {cleanFood, NUTRIENTS} from './logs.js?v=release3';
import {cleanName, cleanProgram, exportProgram, importProgram} from './program.js?v=release3';
import {foodKey, quickProducts} from './quick.js?v=release3';
import {ingredientProducts, previewRecipe, previewRecipePortion, recipePanel} from './recipe-view.js?v=release3';
import {cleanRecipe, recipePortion} from './recipes.js?v=release3';
import {progressPage} from './reports.js?v=release3';
import {sleepMinutes} from './sleep.js?v=release3';
import {exportDiary, importJournal, JOURNAL_KEY, migrateJournal, readJournal, replaceDay, STORAGE_KEY, writeJournal} from './storage.js?v=release3';
import {clockLabel, programPage, readProgramForm, recordText, workoutPage} from './training-view.js?v=release3';
import {dayLabel, decimal, decimalText, shortDate} from './view.js?v=release3';
import {
  cleanNote, cleanProgression, comparableSet, completeSet, exerciseKey, makeId, newExercise,
  newSet, previousExercise, progressionAdvice, remainingSeconds, sessionSummary, startSession, undoCompletion, validId,
} from './workout.js?v=release3';

const root = document.querySelector('#app');
const notice = document.querySelector('#notice');
let installPrompt;
window.addEventListener('beforeinstallprompt', (event) => {
  event.preventDefault();
  installPrompt = event;
  const button = root.querySelector('[data-action="install-app"]');
  if (button) button.hidden = false;
});
const tabs = [
  ['today', 'Сегодня', '<circle cx="12" cy="12" r="8"/><path d="M12 8v4l3 2"/>'],
  ['workout', 'Тренировка', '<path d="M3 10v4m3-7v10m12-10v10m3-7v4M6 12h12"/>'],
  ['nutrition', 'Питание', '<path d="M5 3v6a3 3 0 0 0 6 0V3M8 3v18M17 3v8h3m0-8v18"/>'],
  ['progress', 'Прогресс', '<path d="M4 20V4m0 16h16M8 15l4-4 3 2 5-6"/>'],
];
const labels = Object.fromEntries([...tabs.map(([key, label]) => [key, label]), ['calendar', 'Календарь'],
  ['sleep', 'Сон'], ['weight', 'Вес тела'], ['program', 'Программа']]);
const route = () => {
  const [page] = location.hash.slice(1).split('/');
  if (page === 'stats') return 'progress';
  if (page === 'food') return 'nutrition';
  return Object.hasOwn(labels, page) ? page : 'today';
};
const routeValue = () => location.hash.slice(1).split('/')[1];
const datedPages = new Set(['calendar', 'nutrition', 'sleep', 'weight', 'progress']);
const routeDate = () => datedPages.has(route()) && isDate(routeValue()) ? routeValue() : localDate();
const routeSession = () => route() === 'workout' && validId(routeValue()) ? routeValue() : null;
const state = {
  page: route(), date: routeDate(), calendar: 'week', period: 'week', exercise: '', session: routeSession(),
  foodEdit: null, draftMeal: null, meal: 'breakfast', programDraft: null,
  recipeDraft: null, recipe: null, appointment: {edit: null, share: null},
  metric: 'exercise', filters: {}, editingSet: null, sharingSet: null,
  foodAdd: false, foodCopy: null, foodUndo: null,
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

const workoutField = '.exercise-panel :is(input:not([type=checkbox]), textarea)';
let typingTimeout;
function showWorkoutTyping(active) {
  document.body.classList.toggle('workout-typing', active);
}

root.addEventListener('focusin', ({target}) => {
  if (!target.matches(workoutField)) return;
  clearTimeout(typingTimeout);
  showWorkoutTyping(true);
  requestAnimationFrame(keepFocusedSetInSight);
});
root.addEventListener('focusout', ({target}) => {
  if (!target.matches(workoutField)) return;
  clearTimeout(typingTimeout);
  typingTimeout = setTimeout(() => showWorkoutTyping(document.activeElement.matches(workoutField)), 200);
});

let observer;
let renderedDay;
function render(focus = null) {
  observer?.disconnect();
  let charts;
  let dates;
  let trend;
  let html;
  const {page, date} = state;
  if (page === 'today') { renderedDay = localDate(); html = todayPage(journal, renderedDay); }
  if (page === 'calendar') html = calendarPage(journal, date, state.calendar, state.appointment);
  if (page === 'workout') {
    const session = visibleSession();
    html = session ? workoutPage(journal, session, state) :
      `<section class="panel stage-panel">${dayTraining(journal, date)}</section>`;
    html += '<div class="page-utilities"><a class="quiet-link" href="#program">Настроить программу</a><a class="quiet-link" href="#calendar">Открыть календарь</a></div>';
  }
  if (page === 'nutrition') html = nutritionPage(journal.days, date, state.foodEdit, {
    ...journal, draftMeal: state.draftMeal, defaultMeal: state.meal,
    recipesHtml: recipePanel(journal, state.recipeDraft, state.recipe, state.meal),
    foodAdd: state.foodAdd, foodCopy: state.foodCopy, foodUndo: state.foodUndo,
  });
  if (page === 'sleep') html = sleepPage(journal, date);
  if (page === 'weight') html = weightPage(journal, date);
  if (page === 'program') html = programPage(state.programDraft ?? journal.program);
  if (page === 'progress') ({html, charts, dates, trend} = progressPage(journal, date, state.period, state.exercise, localDate(), state));
  root.innerHTML = `<div class="shell stage-shell">
    <header class="stage-header">
      <a class="brand-link" href="#today" aria-label="Kachalko, Сегодня"><span class="brand-symbol">K</span><strong>Kachalko</strong></a>
      <a class="header-calendar" href="#calendar"${page === 'calendar' ? ' aria-current="page"' : ''}>Календарь</a>
    </header>
    <nav class="stage-nav" aria-label="Основное меню">${tabs.map(([id, label, icon]) =>
      `<a href="#${id}"${page === id ? ' aria-current="page"' : ''}><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${icon}</svg><span>${label}</span></a>`).join('')}</nav>
    <main class="stage-main" id="main">
      <div class="page-heading-line"><h1 class="page-title">${labels[page]}</h1>
        ${page === 'today' ? `<p class="page-date">${dayLabel(renderedDay)}</p>` : ''}</div>
      <p class="storage-alert" id="storage-alert" role="alert" hidden>Есть несохранённое изменение. Проверь доступ к хранилищу браузера.</p>
      ${html}
    </main>
    <footer class="stage-footer">
      <a class="quiet-link" href="./widget/">Виджет iPhone</a>
      <a class="quiet-link" href="#program">Программа</a>
      <details class="entry-details"><summary>Установить</summary>
        <button class="soft-button" type="button" data-action="install-app" ${installPrompt ? '' : 'hidden'}>Установить Kachalko</button>
        <p>На iPhone в Safari выбери «Поделиться» → «На экран Домой». На Android открой меню браузера и выбери установку приложения.</p>
      </details>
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
        const positions = drawWeight(target, charts[name], shortDate, {dates, trend: name === 'weight' ? trend : [], connected: name === 'exercise', whole: name === 'exercise' || name === 'nutrition'});
        if (name === 'exercise' && positions) {
          target.parentElement.querySelectorAll('[data-chart-point]').forEach((point, index) => {
            const [x, y] = positions[index];
            point.style.left = x + 'px';
            point.style.top = y + 'px';
            point.dataset.positioned = '';
          });
        }
      }
    });
    root.querySelectorAll('[data-chart]').forEach((canvas) => observer.observe(canvas));
  }
  const food = root.querySelector('[data-form="food"]');
  if (food) refreshPortion(food);
  const copy = root.querySelector('[data-form="copy-yesterday"]');
  if (copy && state.foodCopy) refreshCopiedMeal(copy, state.foodCopy.foods, journal.days[date]?.foods ?? []);
  const recipe = root.querySelector('[data-form="recipe"]');
  if (recipe) previewRecipe(recipe, state.recipeDraft.ingredients);
  if (focus) root.querySelector(`[data-focus="${CSS.escape(focus)}"]`)?.focus({preventScroll: true});
  showSaveState();
  showWorkoutTyping(document.activeElement.matches(workoutField));
  updateTimer();
}

function resetFood() {
  state.foodEdit = null;
  state.draftMeal = null;
  state.foodAdd = false;
  state.foodCopy = null;
}

function selectDate(date) {
  if (!isDate(date)) return;
  state.date = date;
  if (state.page === 'workout') state.session = null;
  if (state.page === 'calendar') state.appointment = {edit: null, share: null};
  if (datedPages.has(state.page)) history.replaceState(null, '', '#' + state.page + '/' + date);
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
  state.appointment = {edit: null, share: null};
  state.editingSet = null;
  state.sharingSet = null;
  const hash = '#' + page + (datedPages.has(page) ? '/' + date : page === 'workout' && session ? '/' + session : '');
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
  state.date = routeDate();
  state.session = routeSession();
  state.appointment = {edit: null, share: null};
  state.editingSet = null;
  state.sharingSet = null;
  state.programDraft = null;
  resetFood();
  window.scrollTo(0, 0);
  render();
  if (page === 'progress' && routeValue() === 'review') root.querySelector('#week-review')?.scrollIntoView();
});

function changeSession(id, edit) {
  return commit((next) => {
    const session = next.sessions[id];
    if (!session || session.finishedAt !== null) throw new RangeError('Тренировка уже завершена. Открой её итог.');
    edit(session);
  });
}

function progressionFor(value, name) {
  return value.progressions.find((rule) => exerciseKey(rule.name) === exerciseKey(name));
}

function updateWorkout(action, control) {
  const session = visibleSession();
  if (!session || session.finishedAt !== null) return;
  const exerciseId = control.closest('[data-exercise]')?.dataset.exercise;
  const setId = control.closest('[data-set]')?.dataset.set;
  const success = changeSession(session.id, (current) => {
    const exercise = current.exercises.find(({id}) => id === exerciseId);
    const set = exercise?.sets.find(({id}) => id === setId);
    const now = Date.now();
    if (action === 'start-rest' || action === 'stop-rest') {
      current.restUntil = action === 'start-rest' ? now + current.restSeconds * 1000 : null;
      current.restSetId = null;
    }
    if (action === 'extend-rest') current.restUntil = Math.max(now, current.restUntil ?? 0) + 30000;
    if (action === 'add-set' && exercise) exercise.sets.push(newSet());
    if (action === 'add-warmup' && exercise) {
      const firstWork = exercise.sets.findIndex((entry) => !entry.warmup);
      exercise.sets.splice(firstWork < 0 ? exercise.sets.length : firstWork, 0, newSet(true));
    }
    if (action === 'copy-set' && set && !set.done) {
      const prior = previousExercise(journal, current, exercise.name, exercise.variant);
      const comparable = comparableSet(prior?.sets ?? [], exercise, set);
      if (comparable) Object.assign(set, {kg: comparable.kg, reps: comparable.reps});
    }
    if (action === 'apply-progression' && exercise) {
      const prior = previousExercise(journal, current, exercise.name, exercise.variant);
      const advice = progressionAdvice(progressionFor(journal, exercise.name), prior);
      if (advice?.increase) exercise.sets.filter((entry) => !entry.warmup).forEach((entry, index) => {
        if (!entry.done) entry.kg = advice.targets[index] ?? advice.targets.at(-1);
      });
    }
    if (action === 'toggle-set' && set) {
      if (set.done) undoCompletion(current, set);
      else {
        if (!completeSet(set)) throw new RangeError('Укажи вес и число повторов. Для упражнения с собственным весом введи 0 кг.');
        set.done = true;
        current.restUntil = now + current.restSeconds * 1000;
        current.restSetId = set.id;
      }
    }
    if (action === 'finish-session') {
      if (!current.exercises.some(({sets}) => sets.some(({done}) => done))) throw new RangeError('Отметь хотя бы один выполненный подход.');
      current.finishedAt = now;
      current.restUntil = null;
      current.restSetId = null;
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

function download(source, filename, type = 'application/json') {
  const url = URL.createObjectURL(new Blob([source], {type}));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

function addFood(foods, editId = null, to = state.date) {
  const from = state.date;
  return commit((next) => {
    if (editId && !next.days[from]?.foods?.some(({id}) => id === editId)) throw new RangeError('Порция уже изменена.');
    if (editId && from !== to) replaceDay(next, from, (day) => ({foods: day.foods.filter(({id}) => id !== editId)}));
    replaceDay(next, to, (day) => {
      const byId = new Map((day.foods ?? []).map((food) => [food.id, food]));
      for (const food of foods) byId.set(food.id, food);
      return {foods: [...byId.values()]};
    });
  });
}

function copyYesterday(key) {
  const prior = addDays(state.date, -1);
  const choices = breakfastChoices(journal.days[prior]);
  const selected = choices.has(key) ? key : choices.has('breakfast') ? 'breakfast' : choices.keys().next().value;
  if (selected === undefined) return;
  state.foodCopy = {key: selected, foods: choices.get(selected).map((food) => ({...food, id: makeId()}))};
  render();
  root.querySelector('.copy-meal-panel')?.scrollIntoView({block: 'nearest'});
}

function finishRepeat(foods, meal) {
  if (!foods.length || !foods.every(Boolean)) { tell('Проверь граммовку каждой порции.', true); return; }
  if (addFood(foods)) {
    state.foodUndo = {date: state.date, ids: foods.map(({id}) => id)};
    state.foodCopy = null;
    state.draftMeal = null;
    state.foodAdd = false;
    state.meal = meal || state.meal;
    render();
    tell('Приём пищи записан');
  }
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

function editRecipeDraft(form = root.querySelector('[data-form="recipe"]')) {
  const data = new FormData(form);
  return {...state.recipeDraft, name: data.get('recipe-name'), yieldGrams: decimal(data.get('yield')),
    ingredients: state.recipeDraft.ingredients.map((food, index) => ({...food, grams: decimal(data.get('ingredient-' + index))}))};
}

function populateIngredient(form, food) {
  form.elements.name.value = food.name;
  for (const {key} of NUTRIENTS) form.elements[key].value = decimalText(food[key]);
  form.querySelector('[data-selected-ingredient]').textContent = food.name;
  form.querySelector('[data-ingredient-label]').open = false;
  form.elements.grams.focus();
  form.elements.grams.select();
}

function lockedPlan(value, source) {
  return Object.values(value.sessions).some((session) => session.planDate === source);
}

root.addEventListener('click', async (event) => {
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
  if (control instanceof HTMLAnchorElement) event.preventDefault();
  if (action === 'open-day-page') navigate(page, value);
  if (action === 'open-progress-sleep') { state.metric = 'sleep'; state.period = 'week'; navigate('progress'); }
  if (action === 'toggle-add-food') {
    state.foodAdd = !(state.foodAdd || state.foodEdit);
    state.foodEdit = null;
    render(state.foodAdd ? 'food-query' : null);
    if (state.foodAdd) root.querySelector('#food-picker')?.scrollIntoView({block: 'start'});
  }
  if (action === 'jump-to-recipes') root.querySelector('.recipe-panel')?.scrollIntoView({block: 'start'});
  if (action === 'repeat-yesterday' || action === 'choose-yesterday') copyYesterday(value);
  if (action === 'cancel-copy-food') { state.foodCopy = null; render(); }
  if (action === 'undo-food' && state.foodUndo && commit((next) => undoFoodBatch(next, state.foodUndo, replaceDay))) {
    state.foodUndo = null;
    render();
    tell('Добавление отменено');
  }
  if (action === 'plan-day') navigate('calendar', value);
  if (action === 'show-legacy-training') {
    navigate('calendar', value);
    root.querySelector('#legacy-training')?.scrollIntoView({block: 'center'});
  }
  if (action === 'edit-appointment' || action === 'share-plan' || action === 'close-appointment') {
    state.appointment = {edit: action === 'edit-appointment' ? value : null, share: action === 'share-plan' ? value : null};
    render();
  }
  if (action === 'copy-plan' || action === 'download-plan') {
    const slot = appointmentFor(journal, value);
    if (!slot?.meeting) return;
    if (action === 'download-plan') download(calendarEvent(slot), 'kachalko-' + slot.date + '.ics', 'text/calendar;charset=utf-8');
    else {
      try { await navigator.clipboard.writeText(shareText(slot)); tell('План скопирован'); }
      catch {
        const card = control.closest('.plan-preview').querySelector('[data-share-text]');
        card.focus();
        card.select();
        tell('Текст выделен. Используй «Копировать» в меню устройства.');
      }
    }
  }
  if (action === 'reset-appointment' && commit((next) => {
    if (lockedPlan(next, value)) throw new RangeError('Занятие уже началось.');
    delete next.appointments[value];
  })) {
    selectDate(value);
    tell('Занятие возвращено в цикл');
  }
  if (action === 'choose-date') selectDate(value);
  if (action === 'date-relative') selectDate(addDays(localDate(), Number(value)));
  if (action === 'calendar-view') { state.calendar = value; render(); }
  if (action === 'calendar-step') selectDate(state.calendar === 'week' ? addDays(state.date, Number(value) * 7) : shiftMonth(state.date, Number(value)));
  if (action === 'progress-period') { state.period = value; render(); }
  if (action === 'progress-metric') { state.metric = value; render(); }
  if (action === 'select-pinned') { state.exercise = value; state.filters = {}; render(); }
  if (action === 'pin-exercise' && commit((next) => {
    if (next.pins.includes(value)) next.pins = next.pins.filter((item) => item !== value);
    else if (next.pins.length >= 3) throw new RangeError('Можно закрепить три упражнения. Сначала открепи одно.');
    else if (exerciseOptions(next).has(value)) next.pins.push(value);
  })) render();
  if (action === 'focus-route') {
    if (value === 'progress' && state.page === 'progress') root.querySelector('.metric-panel')?.scrollIntoView();
    else navigate(value);
  }
  if (action === 'toggle-insight' && commit((next) => {
    const week = weekStart(localDate());
    const previous = next.weekFocus[week];
    next.weekFocus[week] = {...previous, dismissed: !previous?.dismissed};
  })) render();
  if (action === 'edit-history-set') { state.editingSet = value ?? null; render(); }
  if (action === 'share-record' || action === 'close-record') {
    state.sharingSet = action === 'share-record' ? value : null;
    render();
  }
  if (action === 'copy-record' || action === 'send-record') {
    const selected = visibleSession();
    const record = selected && sessionSummary(journal, selected).records.find(({id}) => id === value);
    if (!record) return;
    const text = recordText(record, selected.date);
    try {
      if (action === 'send-record' && navigator.share) await navigator.share({text});
      else { await navigator.clipboard.writeText(text); tell('Рекорд скопирован'); }
    } catch (error) {
      if (error.name === 'AbortError') return;
      const card = root.querySelector('[data-record-text]');
      card?.focus();
      card?.select();
      tell('Текст выделен. Используй «Копировать» в меню устройства.');
    }
  }
  if (action === 'show-session') {
    const session = journal.sessions[value];
    if (session) navigate('workout', session.date, session.id);
  }
  if (action === 'start-session') {
    let id;
    if (commit((next) => {
      const draft = activeSession(next);
      if (draft) { id = draft.id; return; }
      const slot = appointmentFor(next, value);
      if (!slot) throw new RangeError('На этот день нет запланированной тренировки.');
      const existing = Object.values(next.sessions).find((entry) => entry.planDate === value);
      if (existing) { id = existing.id; return; }
      const session = startSession(slot.date, slot.template, next.program.restSeconds, Date.now(), slot.source);
      id = session.id;
      next.sessions[id] = session;
    })) navigate('workout', journal.sessions[id].date, id);
  }
  if (['start-rest', 'stop-rest', 'extend-rest', 'add-set', 'add-warmup', 'copy-set', 'toggle-set',
    'apply-progression', 'finish-session'].includes(action)) updateWorkout(action, control);
  if (action === 'clear-progression') {
    const session = visibleSession();
    const exercise = session?.exercises.find(({id}) => id === control.closest('[data-exercise]').dataset.exercise);
    if (exercise && commit((next) => {
      next.progressions = next.progressions.filter(({name}) => exerciseKey(name) !== exerciseKey(exercise.name));
    })) render();
  }
  if (action === 'new-recipe' || action === 'edit-recipe') {
    const item = journal.recipes.find(({id}) => id === value);
    state.recipeDraft = item ? structuredClone(item) : {id: makeId(), name: '', yieldGrams: null, ingredients: []};
    render();
  }
  if (action === 'choose-recipe' || action === 'cancel-recipe-edit') {
    if (action === 'choose-recipe') state.recipe = value;
    state.recipeDraft = null;
    render();
  }
  if (action === 'remove-ingredient' && state.recipeDraft) {
    state.recipeDraft = editRecipeDraft();
    state.recipeDraft.ingredients.splice(Number(value), 1);
    render();
  }
  if (action === 'pick-ingredient') {
    const form = control.closest('form');
    const product = quickProducts(journal.days, form.querySelector('[data-ingredient-query]').value, journal.favorites)[Number(value)];
    if (product) populateIngredient(form, product);
  }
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
  if (action === 'install-app' && installPrompt) {
    const prompt = installPrompt;
    installPrompt = undefined;
    control.hidden = true;
    await prompt.prompt();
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
  if (target.form?.dataset.form === 'copy-yesterday' && state.foodCopy) {
    refreshCopiedMeal(target.form, state.foodCopy.foods, journal.days[state.date]?.foods ?? []);
  }
  if (target.matches('[data-ingredient-query]')) {
    target.form.querySelector('[data-ingredient-results]').innerHTML = ingredientProducts(journal, target.value);
  }
  if (target.form?.dataset.form === 'recipe' && state.recipeDraft) {
    state.recipeDraft = editRecipeDraft(target.form);
    previewRecipe(target.form, state.recipeDraft.ingredients);
  }
  if (target.form?.dataset.form === 'recipe-portion') {
    previewRecipePortion(target.form, journal.recipes.find(({id}) => id === target.form.dataset.value));
  }
  if (target.matches('[data-workout-note]')) {
    const session = visibleSession();
    const exerciseId = target.closest('[data-exercise]').dataset.exercise;
    if (session) changeSession(session.id, (current) => {
      const exercise = current.exercises.find(({id}) => id === exerciseId);
      if (exercise) exercise.note = cleanNote(target.value);
    });
  }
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
    if (set.done && !completeSet(set)) undoCompletion(current, set);
  })) {
    const set = journal.sessions[session.id].exercises.find(({id}) => id === exerciseId).sets.find(({id}) => id === row.dataset.set);
    const button = row.querySelector('[data-action="toggle-set"]');
    row.classList.toggle('set-done', set.done);
    button.setAttribute('aria-pressed', String(set.done));
    button.textContent = set.done ? 'Отменить' : 'Выполнить';
    const current = journal.sessions[session.id];
    const next = current.exercises.flatMap(({sets}) => sets).find((item) => !item.done);
    root.querySelectorAll('[data-set]').forEach((element) => element.classList.toggle('next-set', element.dataset.set === next?.id));
    updateTimer();
  } else {
    const set = session.exercises.find(({id}) => id === exerciseId)?.sets.find(({id}) => id === row.dataset.set);
    target.value = decimalText(set?.[field]);
  }
});

root.addEventListener('change', async ({target}) => {
  if (target.matches('[data-diary-date]')) selectDate(target.value);
  if (target.matches('[data-food-complete]')) {
    if (commit((next) => replaceDay(next, state.date, {foodComplete: target.checked}))) { render(); tell('Статус дня сохранён'); }
    else target.checked = !target.checked;
  }
  if (target.matches('[data-exercise-choice]')) { state.exercise = target.value; state.filters = {}; render(); }
  if (target.matches('[data-form="food"] [name="meal"]')) state.meal = target.value;
  if (target.matches('[data-set-warmup]')) {
    const session = visibleSession();
    const exerciseId = target.closest('[data-exercise]').dataset.exercise;
    const setId = target.closest('[data-set]').dataset.set;
    if (session && changeSession(session.id, (current) => {
      const set = current.exercises.find(({id}) => id === exerciseId)?.sets.find(({id}) => id === setId);
      if (set) set.warmup = target.checked;
    })) render(target.dataset.focus);
    else target.checked = !target.checked;
  }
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

function saveSleep(data, date) {
  const values = Object.fromEntries(data);
  const zone = journal.days[date]?.sleepInfo?.zone ?? localZone();
  const sleep = sleepMinutes(values, date, zone);
  if (sleep === null || sleep > 1440) {
    tell('Укажи длительность сна или время отбоя и подъёма.', true);
    return false;
  }
  return commit((next) => replaceDay(next, date, (day) => ({
    sleep,
    sleepInfo: data.has('bed') ? {bed: values.bed, wake: values.wake, feeling: values.feeling, zone} : day.sleepInfo,
  })));
}

root.addEventListener('submit', (event) => {
  const form = event.target;
  const mode = form.dataset.form;
  if (!mode) return;
  event.preventDefault();
  const data = new FormData(form);
  if (mode === 'exercise-filters') {
    const kg = decimal(data.get('kg'));
    const reps = Number(data.get('reps'));
    if (!completeSet({kg, reps})) { tell('Проверь вес и число повторов.', true); return; }
    state.filters = {kg, reps};
    render();
  }
  if (mode === 'weekly-focus' && commit((next) => {
    const week = weekStart(localDate());
    next.weekFocus[week] = {text: data.get('focus'), dismissed: false};
  })) { render(); tell('Фокус сохранён'); }
  if (mode === 'personal-goals') {
    const id = data.get('exercise');
    const training = Number(data.get('training'));
    const rawSleep = data.get('sleep').trim();
    const sleep = rawSleep ? Math.round(decimal(rawSleep) * 60) : undefined;
    const goal = cleanPersonalGoals({training, sleep,
      exercise: id && exerciseOptions(journal).has(id) ? {id, kg: decimal(data.get('kg')), reps: Number(data.get('reps'))} : null});
    if (rawSleep && !goal.sleep || id && !goal.exercise || training && !goal.training) {
      tell('Проверь значения выбранных целей.', true);
      return;
    }
    if (commit((next) => { next.personalGoals = goal; })) { render(); tell('Личные цели сохранены'); }
  }
  if (mode === 'exercise-variant') {
    const session = visibleSession();
    const exerciseId = form.closest('[data-exercise]').dataset.exercise;
    if (session && changeSession(session.id, (current) => {
      const exercise = current.exercises.find(({id}) => id === exerciseId);
      if (exercise) exercise.variant = cleanName(data.get('variant'));
    })) { render(); tell('Вариант сохранён'); }
  }
  if (mode === 'history-set') {
    const session = visibleSession();
    const remove = event.submitter?.value === 'remove';
    const values = {kg: decimal(data.get('kg')), reps: Number(data.get('reps')), warmup: data.has('warmup')};
    if (!remove && !completeSet(values)) { tell('Проверь вес и число повторов.', true); return; }
    if (session && commit((next) => {
      const exercise = next.sessions[session.id]?.exercises.find(({id}) => id === form.dataset.exerciseId);
      const set = exercise?.sets.find(({id}) => id === form.dataset.value);
      if (!set) throw new RangeError('Подход уже изменён. Открой тренировку заново.');
      if (remove) exercise.sets = exercise.sets.filter(({id}) => id !== set.id);
      else Object.assign(set, values);
    })) { state.editingSet = null; state.sharingSet = null; render(); tell(remove ? 'Подход удалён' : 'Подход сохранён'); }
  }
  if (mode === 'appointment') {
    const source = form.dataset.value;
    const prior = journal.appointments[source];
    const appointment = cleanAppointment({id: prior?.id ?? makeId(), source, date: data.get('date'),
      time: data.get('time'), place: data.get('place'), zone: prior?.zone ?? localZone(), reminder: Number(data.get('reminder'))});
    if (!appointment) { tell('Проверь дату и время занятия в указанном часовом поясе.', true); return; }
    if (commit((next) => {
      if (!appointmentFor(next, source) || lockedPlan(next, source)) throw new RangeError('Это занятие уже началось или исчезло из плана.');
      next.appointments[source] = appointment;
    })) { selectDate(appointment.date); tell('Занятие сохранено'); }
  }
  if (mode === 'progression') {
    const session = visibleSession();
    const exercise = session?.exercises.find(({id}) => id === form.closest('[data-exercise]').dataset.exercise);
    const rule = cleanProgression({name: exercise?.name, min: Number(data.get('min')),
      max: Number(data.get('max')), step: decimal(data.get('step'))});
    if (!rule) { tell('Проверь диапазон повторений и положительный шаг веса.', true); return; }
    if (commit((next) => {
      next.progressions = [...next.progressions.filter(({name}) => exerciseKey(name) !== exerciseKey(rule.name)), rule];
    })) { render(); tell('Подсказка прогрессии сохранена'); }
  }
  if (mode === 'ingredient' && state.recipeDraft) {
    const ingredient = foodFromForm(data, makeId());
    if (!ingredient) { tell('Укажи вес ингредиента и значения КБЖУ на 100 г.', true); return; }
    const draft = editRecipeDraft();
    if (draft.ingredients.length >= 50) { tell('В рецепте уже 50 ингредиентов.', true); return; }
    draft.ingredients.push(ingredient);
    state.recipeDraft = draft;
    render();
    tell('Ингредиент добавлен');
  }
  if (mode === 'recipe' && state.recipeDraft) {
    const draft = editRecipeDraft(form);
    const recipe = cleanRecipe(draft);
    if (!recipe) { tell('Проверь название, вес готового блюда и граммовки ингредиентов.', true); return; }
    if (commit((next) => {
      next.recipes = [...next.recipes.filter(({id}) => id !== recipe.id), recipe];
    })) {
      state.recipeDraft = null;
      state.recipe = recipe.id;
      render();
      tell('Рецепт сохранён');
    }
  }
  if (mode === 'recipe-portion') {
    const recipe = journal.recipes.find(({id}) => id === form.dataset.value);
    const meal = data.get('meal');
    const portion = recipePortion(recipe, decimal(data.get('grams')), meal, makeId());
    if (!portion) { tell('Введи вес порции в пределах веса готового блюда.', true); return; }
    if (addFood([portion])) { state.meal = meal; render(); tell('Порция блюда записана'); }
  }
  if (mode === 'sleep' && saveSleep(data, form.dataset.date ?? state.date)) { render(); tell('Сон сохранён'); }
  if (mode === 'weight') {
    const weight = decimal(data.get('weight'));
    if (!(weight > 0 && weight <= 1000)) { tell('Введи вес тела в килограммах.', true); return; }
    if (commit((next) => replaceDay(next, form.dataset.date ?? state.date, {weight}))) { render(); tell('Вес тела сохранён'); }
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
      const remaining = exercise.sets.filter((set) => !set.done && !set.warmup);
      const replacement = newExercise({name, sets: Math.max(1, remaining.length)});
      if (done.length) {
        exercise.sets = done;
        current.exercises.splice(index + 1, 0, replacement);
      } else current.exercises[index] = replacement;
    })) render();
  }
  if (mode === 'food') {
    const item = foodFromForm(data, state.foodEdit ?? makeId());
    if (!item) { tell('Выбери продукт, укажи граммовку и проверь КБЖУ на 100 г.', true); return; }
    const date = data.get('entry-date') ?? state.date;
    if (!isDate(date)) { tell('Укажи дату порции.', true); return; }
    if (addFood([item], state.foodEdit, date)) {
      state.meal = item.meal ?? state.meal;
      state.foodEdit = null;
      state.date = date;
      history.replaceState(null, '', '#nutrition/' + date);
      render('food-query');
      tell('Порция записана');
    }
  }
  if (mode === 'copy-yesterday' && state.foodCopy) {
    finishRepeat(mealPortions(data, state.foodCopy.foods), data.get('meal'));
  }
  if (mode === 'repeat-meal' && state.draftMeal === form.dataset.value) {
    const template = journal.meals.find(({id}) => id === form.dataset.value);
    if (!template) return;
    finishRepeat(mealPortions(data, template.foods.map((food) => ({...food, id: makeId()}))), data.get('meal'));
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
function keepFocusedSetInSight() {
  const field = document.activeElement;
  const viewport = window.visualViewport;
  if (!field?.matches('[data-field-set]') || !viewport || window.innerWidth > 700) return;
  const {offsetTop, height} = viewport;
  const rect = field.getBoundingClientRect();
  const timer = root.querySelector('.rest-timer')?.getBoundingClientRect();
  const visibleTop = Math.max(offsetTop, timer?.bottom ?? offsetTop);
  if (rect.top < visibleTop + 6 || rect.bottom > offsetTop + height - 12) field.scrollIntoView({block: 'center'});
}
window.visualViewport?.addEventListener('resize', keepFocusedSetInSight);
document.addEventListener('visibilitychange', () => {
  updateTimer();
  if (!document.hidden && state.page === 'today' && renderedDay !== localDate()) render();
});
window.addEventListener('pageshow', updateTimer);
setInterval(updateTimer, 500);
render();
