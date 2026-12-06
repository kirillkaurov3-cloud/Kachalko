import {
  addDays, clampDate, EMPTY_DAY, FIRST_DAY, FOOD, foodCounts, LAST_DAY,
  localDate, monthStart, schedule, shiftMonth, SLEEP_GOAL, validDay, WEIGH_IN_DAY, weekStart,
} from './calendar.js';
import { drawWeight } from './chart.js';
import { applyProduct, fillLift, foodFromForm, liftFromForm, nutritionPage, productCards, progressPage, refreshPortion } from './diary.js?v=20261207';
import { icon } from './icons.js';
import { statistics } from './statistics.js';
import { lastLift, quickProducts } from './quick.js';
import { exportDiary, importDiary, readDays, saveDay, STORAGE_KEY } from './storage.js?v=20261207';

const app = document.querySelector('#app');
const notice = document.querySelector('#notice');
const weekdays = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];
const today = localDate();
const initialDate = clampDate(today);
const sections = {
  calendar: {label: 'Календарь', title: 'Календарь', description: 'Тренировки, питание, сон и вес', icon: 'calendar'},
  nutrition: {label: 'Питание', title: 'Дневник питания', description: 'Взвесь порцию и запиши её в граммах', icon: 'food'},
  progress: {label: 'Прогресс', title: 'Прогресс тренировок', description: 'Рабочие веса и повторения по упражнениям', icon: 'train'},
  stats: {label: 'Статистика', title: 'Моя статистика', description: 'Вес, питание и сон по твоим отметкам', icon: 'chart'},
};
const state = {
  today, view: 'week', anchor: initialDate, selected: initialDate, days: initialDays(), mealsBefore: null, editing: null, liftPeriod: 'week', liftChoice: null,
};

function initialDays() {
  try { return readDays(localStorage); } catch { return {}; }
}

const getDay = (date) => state.days[date] ?? EMPTY_DAY;
const todayLabel = () => state.today < FIRST_DAY ? 'К началу' : state.today > LAST_DAY ? 'К концу' : 'Сегодня';

const format = (date, options) => new Intl.DateTimeFormat('ru-RU', {timeZone: 'UTC', ...options})
  .format(new Date(date + 'T12:00:00Z'));
const longDate = (date) => format(date, {day: 'numeric', month: 'long'});
const compactDate = (date) => format(date, {day: 'numeric', month: 'short'}).replace('.', '');
const displayMonth = (date) => format(date, {month: 'long', year: 'numeric'}).replace(/ г\.$/, '');
const capitalize = (value) => value[0].toLocaleUpperCase('ru') + value.slice(1);

function headingForWeek(date) {
  const end = addDays(date, 6);
  if (date.slice(0, 7) === end.slice(0, 7)) return date.slice(8).replace(/^0/, '') + '–' + longDate(end);
  return compactDate(date) + ' — ' + compactDate(end);
}

const legend = () => `<div class="legend" aria-label="Обозначения">
  <span class="tone-train"><i></i>Тренировка</span>
  <span class="tone-rest"><i></i>Отдых</span>
  <span class="tone-weight"><i></i>Взвешивание</span>
</div>`;

function dayCell(date, week, activeMonth) {
  const plan = schedule(date);
  const number = Number(date.slice(-2));
  if (!plan) return `<div class="day-cell unavailable"><span>${number}</span></div>`;
  const selected = date === state.selected;
  const isToday = date === state.today;
  const isOutside = activeMonth && !date.startsWith(activeMonth);
  const label = plan.training ? 'Тренировка' : 'Отдых';
  return `<button class="day-cell ${selected ? 'selected' : ''} ${isToday ? 'today' : ''} ${isOutside ? 'other-month' : ''} ${plan.training ? 'training-cell' : ''}"
      data-action="day" data-value="${date}" data-focus="day-${date}" aria-pressed="${selected}" ${isToday ? 'aria-current="date"' : ''}
      aria-label="${longDate(date)}, ${label}${plan.weighIn ? ', взвешивание' : ''}">
    <span class="day-number">${number}</span>
    <span class="day-tags">
      <span class="day-tag tone-${plan.training ? 'train' : 'rest'}">${icon(plan.training ? 'train' : 'rest')}${week ? `<span>${plan.training ? 'Зал' : 'Отдых'}</span>` : ''}</span>
      ${plan.weighIn ? `<span class="day-tag tone-weight" title="Взвешивание">${icon('scale')}</span>` : ''}
    </span>
  </button>`;
}

function periodLimits() {
  const normalize = state.view === 'week' ? weekStart : monthStart;
  return {first: normalize(FIRST_DAY), last: normalize(LAST_DAY), current: normalize(state.anchor)};
}

function calendarGrid() {
  const {first, last, current} = periodLimits();
  const week = state.view === 'week';
  const start = weekStart(current);
  const size = week ? 7 : (Date.parse(weekStart(addDays(shiftMonth(current, 1), -1))) - Date.parse(start)) / 86_400_000 + 7;
  const title = week ? headingForWeek(start) : capitalize(displayMonth(current));
  return `<section class="panel calendar-panel" aria-label="Календарь">
    <div class="calendar-toolbar">
      <div class="segmented" aria-label="Вид календаря">
        <button data-action="view" data-value="week" data-focus="view-week" aria-pressed="${week}">Неделя</button>
        <button data-action="view" data-value="month" data-focus="view-month" aria-pressed="${!week}">Месяц</button>
      </div>
      <button class="soft-button" data-action="today" data-focus="today">${todayLabel()}</button>
    </div>
    <div class="period-toolbar">
      <h2>${title}</h2>
      <div class="step-controls">
        <button class="icon-button" data-action="step" data-value="-1" data-focus="step-prev" aria-label="Предыдущий период" ${current <= first ? 'disabled' : ''}>${icon('prev')}</button>
        <button class="icon-button" data-action="step" data-value="1" data-focus="step-next" aria-label="Следующий период" ${current >= last ? 'disabled' : ''}>${icon('next')}</button>
      </div>
    </div>
    <div class="weekdays">${weekdays.map((day) => `<span>${day}</span>`).join('')}</div>
    <div class="calendar-grid ${week ? 'week-grid' : 'month-grid'}">${Array.from({length: size}, (_, index) =>
      dayCell(addDays(start, index), week, week ? null : current.slice(0, 7))).join('')}</div>
    ${legend()}
  </section>`;
}

function weekPlan() {
  const start = weekStart(state.selected ?? state.anchor);
  const items = Array.from({length: 7}, (_, index) => addDays(start, index)).filter(validDay);
  if (!items.length) return '';
  return `<section class="panel agenda-panel">
    <div class="panel-title"><span class="section-icon tone-train">${icon('train')}</span><div><h2>План недели</h2><p>${headingForWeek(start)}</p></div></div>
    <div class="agenda-list">${items.map((date) => {
      const {training, weighIn} = schedule(date);
      const isSelected = state.selected === date;
      const title = training ? training.main : 'Отдых';
      return `<button class="agenda-row ${isSelected ? 'active' : ''}" data-action="day" data-value="${date}" data-jump="true" data-focus="agenda-${date}" aria-pressed="${isSelected}">
        <span class="agenda-date"><strong>${Number(date.slice(-2))}</strong><span>${weekdays[(Date.parse(date) - Date.parse(start)) / 86_400_000]}</span></span>
        <span class="agenda-copy"><strong>${title}</strong>${training?.extra ? `<span>+ ${training.extra.toLocaleLowerCase('ru')}</span>` : ''}</span>
        <span class="agenda-symbols">
          ${weighIn ? `<span class="section-icon tone-weight" title="Взвешивание">${icon('scale')}</span>` : ''}
          <span class="section-icon tone-${training ? 'train' : 'rest'}" title="${training ? 'Тренировка' : 'Отдых'}">${icon(training ? 'train' : 'rest')}</span>
        </span>
      </button>`;
    }).join('')}</div>
  </section>`;
}

function mealChecklist(day) {
  const count = foodCounts(day);
  return `<section class="day-section">
    <div class="section-heading"><span class="section-icon tone-food">${icon('food')}</span><h3>Питание</h3><span class="pill" aria-label="Отмечено ${count.total} из 6">${count.total} / 6</span></div>
    <div class="progress-track" aria-hidden="true"><div class="progress-fill progress-${count.total}"></div></div>
    <div class="meal-grid">${FOOD.map(({key, name, optional}) => `<label class="inline-check ${day[key] ? 'is-checked' : ''}">
      <input type="checkbox" data-field="${key}" data-focus="field-${key}" ${day[key] ? 'checked' : ''}>
      <span>${name}${optional ? ' <small>необязательно</small>' : ''}</span>
    </label>`).join('')}</div>
    <a class="soft-button diary-shortcut" href="#nutrition">Посчитать КБЖУ</a>
  </section>`;
}

function trainingDetails(plan) {
  return `<section class="day-section">
    <div class="section-heading"><span class="section-icon tone-${plan.training ? 'train' : 'rest'}">${icon(plan.training ? 'train' : 'rest')}</span><h3>${plan.training ? 'Тренировка' : 'День отдыха'}</h3></div>
    ${plan.training ? `<div class="training-details"><strong>${plan.training.main}</strong>${plan.training.extra ? `<span>+ ${plan.training.extra.toLocaleLowerCase('ru')}</span>` : ''}</div>
    <a class="soft-button diary-shortcut" href="#progress">Записать рабочий вес</a>` : ''}
  </section>`;
}

function sleepDetails(day) {
  const saved = Number.isInteger(day.sleep);
  const reached = saved && day.sleep >= SLEEP_GOAL;
  return `<section class="day-section">
    <div class="section-heading"><span class="section-icon tone-rest">${icon('rest')}</span><h3>Сон</h3><span class="pill ${reached ? 'tone-train' : ''}">${reached ? 'Цель достигнута' : saved ? 'Меньше 8 ч' : 'Цель · 8 ч'}</span></div>
    <div class="sleep-quick" aria-label="Быстрая запись сна">
      ${[7, 8, 9].map((hours) => `<button type="button" class="soft-button" data-action="quick-sleep" data-value="${hours * 60}" data-focus="sleep-${hours}" aria-pressed="${day.sleep === hours * 60}">${hours} ч</button>`).join('')}
    </div>
    <form class="detail-form" data-form="sleep">
      <label><span>Часы</span><input name="hours" data-focus="hours" type="number" inputmode="numeric" min="0" max="24" placeholder="—" value="${saved ? Math.floor(day.sleep / 60) : ''}"></label>
      <label><span>Минуты</span><input name="minutes" data-focus="minutes" type="number" inputmode="numeric" min="0" max="59" placeholder="—" value="${saved ? day.sleep % 60 : ''}"></label>
      <button class="soft-button" data-focus="sleep-save" type="submit">Сохранить</button>
    </form>
  </section>`;
}

function weightDetails(day) {
  return `<section class="day-section">
    <div class="section-heading"><span class="section-icon tone-weight">${icon('scale')}</span><h3>Взвешивание</h3></div>
    <form class="detail-form" data-form="weight">
      <label><span>Вес, кг</span><input name="weight" data-focus="weight" type="text" inputmode="decimal" maxlength="7" placeholder="—" value="${day.weight === undefined ? '' : String(day.weight).replace('.', ',')}"></label>
      <button class="soft-button" data-focus="weight-save" type="submit">Сохранить</button>
    </form>
  </section>`;
}

function dayDetails() {
  const date = state.selected;
  const plan = schedule(date);
  const day = getDay(date);
  return `<section id="day-details" class="panel day-panel" aria-label="Подробности дня">
    <div class="day-heading">
      <p>${capitalize(format(date, {weekday: 'long'}))}${date === state.today ? ' · сегодня' : ''}</p>
      <h2 tabindex="-1">${longDate(date)}</h2>
      ${plan.weighIn ? `<span class="pill tone-weight">${icon('scale')} Контрольный замер</span>` : ''}
    </div>
    ${trainingDetails(plan)}
    ${mealChecklist(day)}
    ${sleepDetails(day)}
    ${plan.weighIn ? weightDetails(day) : ''}
  </section>`;
}

function calendarPage() {
  return `<div class="dashboard"><div class="calendar-column">${calendarGrid()}${weekPlan()}</div>${dayDetails()}</div>`;
}

function metric(title, value, iconName, tone, note = '') {
  return `<article class="panel metric"><span class="section-icon tone-${tone}">${icon(iconName)}</span>
    <h2>${title}</h2><strong>${value}</strong>${note ? `<p>${note}</p>` : ''}</article>`;
}

function weightChart(weights) {
  const last = weights.at(-1);
  return `<section class="panel stats-panel">
    <div class="panel-title"><span class="section-icon tone-weight">${icon('scale')}</span><div><h2>Вес</h2><p>Контрольный замер ${WEIGH_IN_DAY}-го числа каждого месяца</p></div></div>
    ${last ? `<div class="weight-summary"><strong>${last.value.toLocaleString('ru-RU')} <small>кг</small></strong><span>${longDate(last.date)} · последний замер</span></div>
      <canvas id="weight-chart" aria-hidden="true"></canvas>
      <ul class="weight-values" aria-label="Контрольные замеры">${weights.map(({date, value}) =>
        `<li><span>${compactDate(date)}</span><strong>${value.toLocaleString('ru-RU')} кг</strong></li>`).join('')}</ul>`
      : '<p class="empty-note">График появится после первого замера.</p>'}
  </section>`;
}

function foodChart(result) {
  const {meals, fullMeals} = result;
  const end = state.mealsBefore === null ? meals.length : Math.min(state.mealsBefore, meals.length);
  const start = Math.max(0, end - 7);
  const rows = meals.slice(start, end);
  const percent = meals.length ? Math.round(fullMeals / meals.length * 100) : null;
  return `<section class="panel stats-panel">
    <div class="panel-title"><span class="section-icon tone-food">${icon('food')}</span><div><h2>Питание</h2><p>Основные приёмы и перекусы по дням</p></div></div>
    ${percent === null ? '' : `<div class="weight-summary"><strong>${percent}%</strong><span>${fullMeals} из ${meals.length} дней с четырьмя основными приёмами</span></div>`}
    ${rows.length ? `<div class="meals-chart-toolbar"><strong>${compactDate(rows[0].date)} — ${compactDate(rows.at(-1).date)}</strong>
      <div class="step-controls"><button class="icon-button" data-action="meal-step" data-value="${start}" data-focus="meals-prev" aria-label="Более ранние дни" ${!start ? 'disabled' : ''}>${icon('prev')}</button>
        <button class="icon-button" data-action="meal-step" data-value="${end + 7}" data-focus="meals-next" aria-label="Более поздние дни" ${end === meals.length ? 'disabled' : ''}>${icon('next')}</button></div></div>
      <div class="legend"><span class="tone-train"><i></i>Основные</span><span class="tone-weight"><i></i>Перекусы</span></div>
      <div class="meal-bars">${rows.map(({date, main, snacks}) => `<div class="meal-bar-row">
        <span>${compactDate(date)}</span><div class="meal-bar" aria-hidden="true"><i class="main-bar points-${main}"></i><i class="snack-bar points-${snacks}"></i></div>
        <span aria-label="Основных ${main}, перекусов ${snacks}">${main} + ${snacks}</span>
      </div>`).join('')}</div>` : '<p class="empty-note">Здесь появятся отметки о питании по дням.</p>'}
  </section>`;
}

function statsPage(result) {
  const sleep = result.averageSleep === null ? '—' : Math.floor(result.averageSleep / 60) + ' ч ' + result.averageSleep % 60 + ' мин';
  return `<div class="metrics">
    ${metric('Сон в среднем', sleep, 'rest', 'rest', 'По сохранённым записям')}
    ${metric('Дней со сном от 8 ч', result.enoughSleep, 'rest', 'train', 'Дней с указанным сном — ' + result.sleepCount)}
  </div><div class="stats-grid">${weightChart(result.weights)}${foodChart(result)}</div>`;
}

let chartObserver;
function render() {
  chartObserver?.disconnect();
  const requested = location.hash.slice(1);
  const page = Object.hasOwn(sections, requested) ? requested : 'calendar';
  const section = sections[page];
  const result = page === 'stats' ? statistics(state.days, localDate()) : null;
  let content;
  switch (page) {
    case 'nutrition':
      content = nutritionPage(state.days, state.selected, state.editing?.id);
      break;
    case 'progress':
      content = progressPage(state.days, state.selected, state.editing?.id, state.liftPeriod, compactDate,
        state.liftChoice?.date === state.selected ? state.liftChoice.name : null);
      break;
    case 'stats':
      content = statsPage(result);
      break;
    default:
      content = calendarPage();
  }
  const focused = document.activeElement?.dataset.focus;
  app.innerHTML = `<header class="topbar"><div class="shell topbar-inner">
    <div class="brand"><span class="brand-mark">${icon('calendar')}</span><span>Режим <strong>до ОГЭ</strong></span></div>
    <a class="soft-button widget-link" href="./widget/">Виджет iPhone</a>
  </div></header>
  <main class="shell main-shell">
    <section class="page-heading">
      <div>
        <h1>${section.title}</h1>
        <p>${section.description}</p>
      </div>
      <div class="period">${icon('calendar')}<span>${compactDate(FIRST_DAY)} ${FIRST_DAY.slice(0, 4)} — ${compactDate(LAST_DAY)} ${LAST_DAY.slice(0, 4)}</span></div>
    </section>
    <nav class="section-tabs" aria-label="Разделы календаря">
      ${Object.entries(sections).map(([id, {label, icon: symbol}]) =>
        `<a href="#${id}" data-focus="${id}-tab" ${page === id ? 'aria-current="page"' : ''}>${icon(symbol)} ${label}</a>`).join('')}
    </nav>
    ${content}
    <details class="backup-tools">
      <summary>Резервная копия</summary>
      <p class="diary-note">Скачай записи для переноса. При импорте файл дополняет записи в этом браузере.</p>
      <div class="entry-actions">
        <button type="button" class="soft-button" data-action="export-diary">Скачать записи</button>
        <label class="soft-button import-button">Импортировать файл<input type="file" data-import-diary accept=".json,application/json"></label>
      </div>
    </details>
  </main>`;
  if (focused) app.querySelector('[data-focus="' + CSS.escape(focused) + '"]')?.focus({preventScroll: true});

  const foodForm = app.querySelector('form[data-form="food"]');
  if (foodForm) refreshPortion(foodForm);

  const canvas = app.querySelector('#weight-chart');
  if (canvas) {
    const draw = () => drawWeight(canvas, result.weights, compactDate);
    chartObserver = new ResizeObserver(draw);
    chartObserver.observe(canvas);
    draw();
  }
}

let noticeTimeout;
function notify(message, error = false) {
  clearTimeout(noticeTimeout);
  notice.textContent = message;
  notice.classList.toggle('error', error);
  notice.classList.add('visible');
  noticeTimeout = setTimeout(() => notice.classList.remove('visible'), error ? 6500 : 2400);
}

function shiftPeriod(offset) {
  const {first, last, current} = periodLimits();
  const next = state.view === 'week' ? addDays(current, offset * 7) : shiftMonth(current, offset);
  state.anchor = next < first ? first : next > last ? last : next;
  state.selected = clampDate(state.anchor);
}

function selectDate(date, jump) {
  state.selected = date;
  state.anchor = date;
  render();
  if (jump || matchMedia('(max-width: 860px)').matches) {
    document.querySelector('#day-details h2')?.focus({preventScroll: true});
    document.querySelector('#day-details')?.scrollIntoView({block: 'start'});
  }
}

function updateDay(patch, message) {
  try {
    state.days = saveDay(localStorage, state.selected, patch);
  } catch {
    notify('Не удалось сохранить запись. Проверь настройки хранилища браузера.', true);
    return false;
  }
  render();
  if (message) notify(message);
  return true;
}

function recordEntry(field, entry, editing = null) {
  state.editing = null;
  if (field === 'lifts') state.liftChoice = {date: state.selected, name: entry.name};
  const saved = updateDay((day) => {
    const entries = day[field] ?? [];
    return {[field]: editing ? entries.map((item) => item.id === entry.id ? entry : item) : [...entries, entry]};
  }, field === 'foods' ? 'Порция записана.' : 'Подход записан.');
  if (!saved) state.editing = editing;
}

function downloadDiary() {
  try {
    const url = URL.createObjectURL(new Blob([exportDiary(localStorage)], {type: 'application/json'}));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'kachalko-' + localDate() + '.json';
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  } catch {
    notify('Не удалось скачать записи.', true);
  }
}

async function restoreDiary(file) {
  if (!file) return;
  if (file.size > 4_000_000) {
    notify('Файл резервной копии слишком большой.', true);
    return;
  }
  try {
    state.days = importDiary(localStorage, await file.text());
    render();
    notify('Записи из файла добавлены.');
  } catch {
    notify('Не удалось импортировать файл. Выбери резервную копию календаря.', true);
  }
}

app.addEventListener('click', (event) => {
  const button = event.target.closest('button[data-action]');
  if (!button) return;
  const {action, value, jump} = button.dataset;
  if (action === 'export-diary') return downloadDiary();
  if (action === 'quick-sleep') return updateDay({sleep: Number(value)}, 'Сон записан.');
  if (action === 'pick-food' || action === 'repeat-food') {
    const form = button.form;
    const product = quickProducts(state.days, form.querySelector('[data-food-query]').value)[Number(value)];
    if (!product) return;
    if (action === 'repeat-food' && product.grams) {
      return recordEntry('foods', {...product, id: crypto.randomUUID()});
    }
    applyProduct(form, product);
    refreshPortion(form);
    form.elements.grams.focus();
    form.elements.grams.select();
    return;
  }
  if (action === 'pick-lift') {
    state.liftChoice = {date: state.selected, name: value};
    fillLift(button.form, value, lastLift(state.days, state.selected, value), compactDate);
    button.form.elements.kg.focus();
    button.form.elements.kg.select();
    return;
  }
  if (action === 'repeat-lift') {
    const entry = getDay(state.selected).lifts?.find(({id}) => id === value);
    if (entry) recordEntry('lifts', {...entry, id: crypto.randomUUID()});
    return;
  }
  if (action === 'day' && validDay(value)) {
    selectDate(value, jump === 'true');
    return;
  }
  if (action === 'today') {
    state.today = localDate();
    state.anchor = clampDate(state.today);
    state.selected = state.anchor;
  }
  if (action === 'view' && value !== state.view) {
    state.anchor = state.selected;
    state.view = value;
  }
  if (action === 'step') shiftPeriod(Number(value));
  if (action === 'meal-step') state.mealsBefore = Number(value);
  if (action === 'lift-period') state.liftPeriod = value;
  if (action === 'cancel-log') state.editing = null;
  if (action === 'edit-log') {
    state.editing = {field: button.dataset.log, id: value};
    render();
    app.querySelector('[data-focus="' + (state.editing.field === 'foods' ? 'food-grams' : 'lift-kg') + '"]')?.focus();
    return;
  }
  if (action === 'delete-log') {
    const field = button.dataset.log;
    const editing = state.editing;
    if (editing?.id === value) state.editing = null;
    if (!updateDay((day) => ({[field]: day[field]?.filter(({id}) => id !== value)}), 'Запись удалена.')) {
      state.editing = editing;
    }
    return;
  }
  render();
});

app.addEventListener('input', ({target}) => {
  if (target.hasAttribute('data-food-query')) {
    target.form.querySelector('[data-product-results]').innerHTML = productCards(state.days, target.value);
  } else if (target.form?.dataset.form === 'food') refreshPortion(target.form);
});

app.addEventListener('change', ({target}) => {
  if (target.hasAttribute('data-import-diary')) {
    void restoreDiary(target.files?.[0]);
    target.value = '';
    return;
  }
  if (target.hasAttribute('data-diary-date')) {
    if (validDay(target.value)) {
      state.editing = null;
      state.selected = target.value;
      state.anchor = target.value;
    }
    render();
    return;
  }
  if (target.name === 'name' && target.form?.dataset.form === 'lift' && !state.editing) {
    const previous = lastLift(state.days, state.selected, target.value);
    if (previous && !target.form.elements.kg.value) fillLift(target.form, target.value, previous, compactDate);
    return;
  }
  const field = target.dataset.field;
  if (!field) return;
  if (!updateDay({[field]: target.checked})) target.checked = getDay(state.selected)[field] === true;
});

app.addEventListener('submit', (event) => {
  const form = event.target;
  const type = form.dataset.form;
  if (!type) return;
  event.preventDefault();
  const values = new FormData(form);
  if (type === 'food' || type === 'lift') {
    const food = type === 'food';
    const field = food ? 'foods' : 'lifts';
    const editing = state.editing?.field === field ? state.editing : null;
    const id = editing?.id ?? crypto.randomUUID();
    const entry = food ? foodFromForm(values, id) : liftFromForm(values, id);
    if (!entry) {
      if (food && values.get('name')?.trim() && !values.get('grams')?.trim()) {
        notify('Укажи вес порции в граммах.', true);
        form.elements.grams.focus();
        return;
      }
      if (food) form.querySelector('[data-food-label]').open = true;
      notify(food ? 'Выбери продукт или укажи КБЖУ с этикетки и вес порции.' : 'Проверь упражнение, вес и повторения.', true);
      return;
    }
    recordEntry(field, entry, editing);
    return;
  }
  if (type === 'sleep') {
    const hours = values.get('hours');
    const minutes = values.get('minutes');
    const total = hours === '' && minutes === '' ? null : Number(hours) * 60 + Number(minutes);
    if (total > 1440) return notify('Продолжительность сна не может быть больше 24 часов.', true);
    updateDay({sleep: total}, total === null ? 'Запись о сне удалена.' : 'Сон сохранён.');
  }
  if (type === 'weight') {
    const weight = values.get('weight').trim();
    if (weight && !/^\d{1,4}([.,]\d{1,2})?$/.test(weight)) return notify('Укажи вес в килограммах.', true);
    const value = weight === '' ? null : Number(weight.replace(',', '.'));
    if (value !== null && (value <= 0 || value > 1000)) return notify('Укажи вес больше 0 и не более 1000 кг.', true);
    updateDay({weight: value}, value === null ? 'Запись о весе удалена.' : 'Вес сохранён.');
  }
});

window.addEventListener('hashchange', () => {
  state.editing = null;
  render();
  window.scrollTo(0, 0);
});

window.addEventListener('storage', (event) => {
  if (event.key === STORAGE_KEY || event.key === null) {
    state.days = initialDays();
    if (state.editing) {
      const {field, id} = state.editing;
      if (!getDay(state.selected)[field]?.some((entry) => entry.id === id)) state.editing = null;
    }
    render();
  }
});

render();
