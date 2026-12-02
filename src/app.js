import {
  addDays, dateParts, DEFAULT_REMINDERS, EMPTY_DAY, FIRST_DAY, FOOD, foodCounts, LAST_DAY,
  monthStart, reminderHours, schedule, shiftMonth, SLEEP_GOAL, statistics, validDay, weekStart,
} from './calendar.js';
import { icon } from './icons.js';
import { drawWeight } from './chart.js';

const app = document.querySelector('#app');
const notice = document.querySelector('#notice');
const weekdays = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];
const pageTitles = {
  calendar: ['Календарь', 'Тренировки, питание, сон и контрольные взвешивания'],
  stats: ['Моя статистика', 'Твои результаты с начала календаря'],
  settings: ['Напоминания', 'Настрой время приёмов пищи и подключи своё устройство'],
};
const pages = [
  ['calendar', 'Календарь', 'calendar'],
  ['stats', 'Статистика', 'chart'],
  ['settings', 'Напоминания', 'bell'],
];
const timezone = () => Intl.DateTimeFormat().resolvedOptions().timeZone || DEFAULT_REMINDERS.timezone;
const currentDay = () => dateParts(new Date(), timezone()).date;
const state = {
  page: pages.find(([id]) => '#' + id === location.hash)?.[0] ?? 'calendar',
  view: 'week', anchor: currentDay(), today: currentDay(), selected: null,
  mealsBefore: null, profile: null, days: {}, reminders: DEFAULT_REMINDERS,
  publicKey: null, subscribed: false, pending: new Map(), changes: 0,
};
state.selected = initialSelection(state.anchor);

const format = (date, options) => new Intl.DateTimeFormat('ru-RU', {timeZone: 'UTC', ...options})
  .format(new Date(date + 'T12:00:00Z'));
const longDate = (date) => format(date, {day: 'numeric', month: 'long'});
const compactDate = (date) => format(date, {day: 'numeric', month: 'short'}).replace('.', '');
const displayMonth = (date) => format(date, {month: 'long', year: 'numeric'}).replace(/ г\.$/, '');
const capitalize = (value) => value[0].toLocaleUpperCase('ru') + value.slice(1);
const time = (hour) => String(hour).padStart(2, '0') + ':00';
const escape = (value) => String(value).replace(/[&<>"']/g, (char) =>
  ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[char]));
const getDay = (date) => state.days[date] ?? EMPTY_DAY;

function initialSelection(anchor) {
  if (validDay(anchor)) return anchor;
  if (weekStart(anchor) === weekStart(FIRST_DAY)) return FIRST_DAY;
  if (weekStart(anchor) === weekStart(LAST_DAY)) return LAST_DAY;
  return null;
}

function headingForWeek(date) {
  const end = addDays(date, 6);
  if (date.slice(0, 7) === end.slice(0, 7)) return date.slice(8).replace(/^0/, '') + '–' + longDate(end);
  return compactDate(date) + ' — ' + compactDate(end);
}

const nav = (small = false) => `<nav class="${small ? 'mobile-nav' : 'desktop-nav'}" aria-label="Разделы календаря">${pages
  .map(([id, label, symbol]) => `<button data-action="page" data-value="${id}" data-focus="page-${small}-${id}" ${state.page === id ? 'aria-current="page"' : ''}>
    ${icon(symbol)}<span>${label}</span></button>`).join('')}</nav>`;

function topBar() {
  const initial = Array.from(state.profile.trim())[0]?.toLocaleUpperCase('ru') ?? 'Р';
  return `<header class="topbar"><div class="shell topbar-inner">
    <button class="brand" data-action="page" data-value="calendar" aria-label="Режим до ОГЭ, календарь">
      <span class="brand-mark">${icon('calendar')}</span><span>Режим <strong>до ОГЭ</strong></span>
    </button>
    ${nav()}
    <div class="identity"><span class="avatar" aria-hidden="true">${escape(initial)}</span><span class="identity-name">${escape(state.profile)}</span>
      <button class="icon-button signout" data-action="logout" title="Выйти" aria-label="Выйти">${icon('exit')}</button>
    </div>
  </div></header>`;
}

function pageHeading() {
  const [title, subtitle] = pageTitles[state.page];
  return `<section class="page-heading">
    <div><h1>${title}</h1><p>${subtitle}</p></div>
    <div class="period">${icon('calendar')}<span>4 дек 2026 — 30 июн 2027</span></div>
  </section>`;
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
  const complete = plan.training && getDay(date).completed;
  const isOutside = activeMonth && !date.startsWith(activeMonth);
  const label = plan.training ? 'Тренировка' : 'Отдых';
  return `<button class="day-cell ${selected ? 'selected' : ''} ${isToday ? 'today' : ''} ${isOutside ? 'other-month' : ''} ${plan.training ? 'training-cell' : ''}"
      data-action="day" data-value="${date}" data-focus="day-${date}" aria-pressed="${selected}" ${isToday ? 'aria-current="date"' : ''}
      aria-label="${longDate(date)}, ${label}${plan.weighIn ? ', взвешивание' : ''}${complete ? ', выполнена' : ''}">
    <span class="day-top"><span class="day-number">${number}</span>${complete ? icon('check', 'complete-mark') : ''}</span>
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
      <button class="soft-button" data-action="today" data-focus="today">Сегодня</button>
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
        <span class="agenda-copy"><strong>${title}</strong>${training ? `<span>+ ${training.extra.toLocaleLowerCase('ru')}</span>` : ''}</span>
        <span class="agenda-symbols">
          ${weighIn ? `<span class="section-icon tone-weight" title="Взвешивание">${icon('scale')}</span>` : ''}
          <span class="section-icon tone-${training ? 'train' : 'rest'}" title="${training ? 'Тренировка' : 'Отдых'}">${icon(training ? (getDay(date).completed ? 'check' : 'train') : 'rest')}</span>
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
  </section>`;
}

function trainingDetails(plan, day) {
  return `<section class="day-section">
    <div class="section-heading"><span class="section-icon tone-${plan.training ? 'train' : 'rest'}">${icon(plan.training ? 'train' : 'rest')}</span><h3>${plan.training ? 'Тренировка' : 'День отдыха'}</h3></div>
    ${plan.training ? `<div class="training-details"><strong>${plan.training.main}</strong><span>+ ${plan.training.extra.toLocaleLowerCase('ru')}</span></div>
      <label class="inline-check completion ${day.completed ? 'is-checked' : ''}">
        <input type="checkbox" data-field="completed" data-focus="field-completed" ${day.completed ? 'checked' : ''}><span>Тренировка выполнена</span>
      </label>
      <div class="fatigue">
        <p>Усталость после тренировки</p>
        <div class="rating" role="group" aria-label="Усталость от 1 до 5">${[1, 2, 3, 4, 5].map((level) =>
          `<button data-action="fatigue" data-value="${level}" data-focus="fatigue-${level}" aria-label="Усталость ${level} из 5" aria-pressed="${day.fatigue === level}">${level}</button>`).join('')}</div>
      </div>` : ''}
  </section>`;
}

function sleepDetails(day) {
  const saved = Number.isInteger(day.sleep);
  const reached = saved && day.sleep >= SLEEP_GOAL;
  return `<section class="day-section">
    <div class="section-heading"><span class="section-icon tone-rest">${icon('rest')}</span><h3>Сон</h3><span class="pill ${reached ? 'tone-train' : ''}">${reached ? 'Цель достигнута' : saved ? 'Меньше 8 ч' : 'Цель · 8 ч'}</span></div>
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
  if (!date) return `<section id="day-details" class="panel day-panel empty-day">
    <span class="section-icon tone-rest">${icon('calendar')}</span><h2>Выбери дату</h2>
    <p>${state.today < FIRST_DAY ? 'Календарь начинается 4 декабря.' : state.today > LAST_DAY ? 'Последний день календаря — 30 июня.' : 'Нажми на день в календаре.'}</p>
    <button class="soft-button" data-action="boundary" data-value="${state.today > LAST_DAY ? LAST_DAY : FIRST_DAY}">${state.today > LAST_DAY ? 'К последнему дню' : 'К первому дню'}</button>
  </section>`;
  const plan = schedule(date);
  const day = getDay(date);
  return `<section id="day-details" class="panel day-panel" aria-label="Подробности дня">
    <div class="day-heading">
      <p>${capitalize(format(date, {weekday: 'long'}))}${date === state.today ? ' · сегодня' : ''}</p>
      <h2 tabindex="-1">${longDate(date)}</h2>
      ${plan.weighIn ? `<span class="pill tone-weight">${icon('scale')} Контрольный замер</span>` : ''}
    </div>
    ${trainingDetails(plan, day)}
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
    <div class="panel-title"><span class="section-icon tone-weight">${icon('scale')}</span><div><h2>Вес</h2><p>Контрольный замер 4-го числа каждого месяца</p></div></div>
    ${last ? `<div class="weight-summary"><strong>${weights.at(-1).value.toLocaleString('ru-RU')} <small>кг</small></strong><span>${longDate(last.date)} · последний замер</span></div>
      <canvas id="weight-chart" aria-hidden="true"></canvas>
      <ul class="weight-values" aria-label="Контрольные замеры">${weights.map(({date, value}) =>
        `<li><span>${compactDate(date)}</span><strong>${value.toLocaleString('ru-RU')} кг</strong></li>`).join('')}</ul>`
      : '<p class="empty-note">График появится после первого сохранённого замера.</p>'}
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
    <div class="weight-summary"><strong>${percent === null ? '—' : percent + '%'}</strong><span>${fullMeals} из ${meals.length} дней с четырьмя основными приёмами</span></div>
    ${rows.length ? `<div class="meals-chart-toolbar"><strong>${compactDate(rows[0].date)} — ${compactDate(rows.at(-1).date)}</strong>
      <div class="step-controls"><button class="icon-button" data-action="meal-step" data-value="${start}" data-focus="meals-prev" aria-label="Более ранние дни" ${!start ? 'disabled' : ''}>${icon('prev')}</button>
        <button class="icon-button" data-action="meal-step" data-value="${end + 7}" data-focus="meals-next" aria-label="Более поздние дни" ${end === meals.length ? 'disabled' : ''}>${icon('next')}</button></div></div>
      <div class="legend"><span class="tone-train"><i></i>Основные</span><span class="tone-weight"><i></i>Перекусы</span></div>
      <div class="meal-bars">${rows.map(({date, main, snacks}) => `<div class="meal-bar-row">
        <span>${compactDate(date)}</span><div class="meal-bar" aria-hidden="true"><i class="main-bar points-${main}"></i><i class="snack-bar points-${snacks}"></i></div>
        <span aria-label="Основных ${main}, перекусов ${snacks}">${main} + ${snacks}</span>
      </div>`).join('')}</div>` : '<p class="empty-note">Данные появятся с первого дня календаря.</p>'}
  </section>`;
}

function statsPage() {
  const result = statistics(state.days, state.today);
  const sleep = result.averageSleep === null ? '—' : Math.floor(result.averageSleep / 60) + ' ч ' + result.averageSleep % 60 + ' мин';
  return `<div class="metrics">
    ${metric('Тренировок выполнено', result.completed, 'check', 'train')}
    ${metric('Тренировок пропущено', result.missed, 'train', 'food', 'Только прошедшие дни')}
    ${metric('Сон в среднем', sleep, 'rest', 'rest', 'По сохранённым записям')}
    ${metric('Дней со сном от 8 ч', result.enoughSleep, 'rest', 'train', 'Из ' + result.sleepCount + ' с указанным сном')}
  </div><div class="stats-grid">${weightChart(result.weights)}${foodChart(result)}</div>`;
}

const isIOS = () => /iPhone|iPad|iPod/.test(navigator.userAgent) ||
  (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const installed = () => window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const supportsPush = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

function settingsPage() {
  const reminder = state.reminders;
  const hours = reminderHours(reminder);
  const times = Array.from({length: 24}, (_, hour) => hour);
  const select = (name, value) => `<select name="${name}" data-focus="setting-${name}">${times.map((hour) =>
    `<option value="${hour}" ${hour === value ? 'selected' : ''}>${time(hour)}</option>`).join('')}</select>`;
  const deviceZone = timezone();
  return `<div class="stats-grid settings-grid">
    <section class="panel stats-panel">
      <div class="panel-title"><span class="section-icon tone-train">${icon('bell')}</span><div><h2>Расписание</h2><p>Каждые три часа в выбранном интервале</p></div></div>
      <form class="reminder-form" data-form="reminders">
        <label class="inline-check"><input type="checkbox" name="enabled" data-focus="settings-enabled" ${reminder.enabled ? 'checked' : ''}><span>Присылать напоминания</span></label>
        <div class="reminder-fields"><label><span>С</span>${select('start', reminder.start)}</label><label><span>По</span>${select('end', reminder.end)}</label></div>
        <div class="time-chips" aria-label="Часы напоминаний">${hours.map((hour) => `<span>${time(hour)}</span>`).join('')}</div>
        <label><span>Часовой пояс</span><select name="timezone" data-focus="setting-timezone">${[...new Set([reminder.timezone, deviceZone, 'Asia/Yekaterinburg', 'Europe/Moscow'])].map((zone) =>
          `<option value="${escape(zone)}" ${zone === reminder.timezone ? 'selected' : ''}>${escape(zone)}</option>`).join('')}</select></label>
        <button class="primary-button" type="submit" data-focus="reminders-save">Сохранить расписание</button>
      </form>
    </section>
    <section class="panel stats-panel">
      <div class="panel-title"><span class="section-icon tone-rest">${icon('phone')}</span><div><h2>Это устройство</h2>
        <p>${state.subscribed ? 'Уведомления подключены' : 'Уведомления не подключены'}</p></div></div>
      ${state.subscribed
        ? `<div class="device-actions"><button class="primary-button" data-action="push-test" data-focus="push-test">Проверить уведомление</button>
          <button class="soft-button" data-action="push-off" data-focus="push-off">Отключить на устройстве</button></div>
          <p class="helper">Проверка отправит уведомление через несколько секунд. После запуска можно закрыть сайт.</p>`
        : `<div class="device-actions"><button class="primary-button" data-action="push-on" data-focus="push-on" ${!supportsPush() || (isIOS() && !installed()) || !state.publicKey ? 'disabled' : ''}>Подключить уведомления</button></div>`}
      <div class="install-note">${icon('info')}<div><strong>На iPhone</strong><p>Открой сайт в Safari. Нажми «Поделиться» → «На экран Домой». Открой календарь с главного экрана и подключи уведомления. Нужна iOS 16.4 или новее.</p></div></div>
      ${!supportsPush() && !isIOS() ? '<p class="helper">Этот браузер не поддерживает веб-уведомления.</p>' : ''}
      ${!state.publicKey ? '<p class="helper">Служба отправки ещё не настроена.</p>' : ''}
    </section>
  </div>`;
}

let chartObserver;
function render() {
  if (!state.profile) return;
  const focused = document.activeElement?.dataset.focus;
  chartObserver?.disconnect();
  const pages = {calendar: calendarPage, stats: statsPage, settings: settingsPage};
  app.innerHTML = `${topBar()}<main class="shell main-shell">${pageHeading()}${pages[state.page]()}</main>${nav(true)}`;
  if (focused) app.querySelector('[data-focus="' + CSS.escape(focused) + '"]')?.focus({preventScroll: true});
  const canvas = app.querySelector('#weight-chart');
  if (canvas) {
    const draw = () => drawWeight(canvas, statistics(state.days, state.today).weights, compactDate);
    chartObserver = new ResizeObserver(draw);
    chartObserver.observe(canvas);
    draw();
  }
}

function showGate(message) {
  app.innerHTML = `<main class="shell loading">
    <div class="gate-card panel"><div class="brand-mark">${icon('calendar')}</div><h1>Режим до ОГЭ</h1>
    <p>${escape(message)}</p>
    <button class="soft-button" data-action="reload">Попробовать ещё раз</button></div>
  </main>`;
}

function showLogin(activating = false) {
  app.innerHTML = `<main class="shell loading">
    <div class="gate-card panel auth-card">
      <div class="brand-mark">${icon('calendar')}</div>
      <h1>Режим до ОГЭ</h1>
      <p>${activating ? 'Введи код и придумай пароль от 12 символов.' : 'Войди, чтобы открыть свой календарь.'}</p>
      <form class="auth-form" data-form="${activating ? 'activate' : 'login'}">
        <label><span>Почта</span><input name="email" type="email" autocomplete="username" maxlength="254" required></label>
        <label><span>Пароль</span><input name="password" type="password" autocomplete="${activating ? 'new-password' : 'current-password'}" minlength="12" maxlength="64" required></label>
        ${activating ? '<label><span>Код активации</span><input name="code" type="text" autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="80" required></label>' : ''}
        <p data-auth-error class="auth-error" role="alert" hidden></p>
        <button class="primary-button" type="submit">${icon('lock')} ${activating ? 'Активировать профиль' : 'Войти'}</button>
      </form>
      <button class="auth-toggle" type="button" data-action="${activating ? 'login' : 'activate'}">${activating ? 'У меня уже есть профиль' : 'Первый вход'}</button>
    </div>
  </main>`;
}

let noticeTimeout;
function notify(message, error = false) {
  clearTimeout(noticeTimeout);
  notice.textContent = message;
  notice.classList.toggle('error', error);
  notice.classList.add('visible');
  noticeTimeout = setTimeout(() => notice.classList.remove('visible'), error ? 6500 : 2400);
}

async function api(path, method = 'GET', body) {
  const response = await fetch('/api' + path, {
    method,
    headers: body === undefined ? {} : {'Content-Type': 'application/json'},
    body: body === undefined ? undefined : JSON.stringify(body),
    cache: 'no-store',
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(result.error ?? 'Не удалось сохранить данные. Проверь подключение.');
    error.status = response.status;
    throw error;
  }
  return result;
}

function shiftPeriod(offset) {
  const {first, last, current} = periodLimits();
  let next = state.view === 'week' ? addDays(current, offset * 7) : shiftMonth(current, offset);
  next = next < first ? first : next > last ? last : next;
  state.anchor = next;
  state.selected = next < FIRST_DAY ? FIRST_DAY : next;
}

function changePage(page) {
  if (!pageTitles[page]) return;
  state.page = page;
  history.replaceState(null, '', page === 'calendar' ? '/' : '#' + page);
  render();
  window.scrollTo({top: 0, behavior: 'instant'});
  if (page === 'settings') checkSubscription();
}

function selectDate(date, jump) {
  state.selected = date;
  if (state.view === 'week' || state.view === 'month' && monthStart(date) !== monthStart(state.anchor)) state.anchor = date;
  render();
  if (jump || matchMedia('(max-width: 860px)').matches) {
    const heading = document.querySelector('#day-details h2');
    heading?.focus({preventScroll: true});
    document.querySelector('#day-details')?.scrollIntoView({block: 'start', behavior: 'instant'});
  }
}

function queuePatch(date, patch, message) {
  state.changes++;
  let queue = state.pending.get(date);
  if (!queue) {
    queue = {saved: getDay(date), items: [], running: false};
    state.pending.set(date, queue);
  }
  queue.items.push({patch, message});
  publishPending(date, queue);
  if (!queue.running) queue.done = flushPatches(date, queue);
}

function publishPending(date, queue) {
  const previous = getDay(date);
  const updated = Object.assign({}, queue.saved, ...queue.items.map(({patch}) => patch));
  for (const [key, value] of Object.entries(updated)) {
    if (value === null) delete updated[key];
  }
  state.days[date] = updated;
  if (Object.keys(previous).length !== Object.keys(updated).length ||
      Object.entries(updated).some(([key, value]) => previous[key] !== value)) render();
}

async function flushPatches(date, queue) {
  queue.running = true;
  while (queue.items.length) {
    const {patch, message} = queue.items[0];
    try {
      const {day} = await api('/days/' + date, 'PATCH', patch);
      queue.saved = day;
      if (message) notify(message);
    } catch (error) {
      notify(error.message, true);
    }
    queue.items.shift();
    publishPending(date, queue);
  }
  state.pending.delete(date);
}

let regPromise;
function registration() {
  if (!supportsPush()) return Promise.reject(new Error('Уведомления в этом браузере недоступны.'));
  regPromise ??= navigator.serviceWorker.register('/sw.js')
    .then(() => navigator.serviceWorker.getRegistration('/'))
    .catch((error) => { regPromise = null; throw error; });
  return regPromise;
}

async function checkSubscription() {
  if (!supportsPush() || (isIOS() && !installed())) return;
  try {
    const reg = await registration();
    const subscription = await reg?.pushManager.getSubscription();
    const enabled = subscription && Notification.permission === 'granted'
      && (await api('/push/subscription/status', 'POST', {endpoint: subscription.endpoint})).subscribed;
    if (state.subscribed !== Boolean(enabled)) {
      state.subscribed = Boolean(enabled);
      if (state.page === 'settings') render();
    }
  } catch {
    // The explicit connection action surfaces errors to the user.
  }
}

function publicKeyBytes(key) {
  return Uint8Array.from(atob(key.replace(/-/g, '+').replace(/_/g, '/')), (char) => char.charCodeAt(0));
}

async function connectPush() {
  if (await Notification.requestPermission() !== 'granted') {
    throw new Error('Разреши уведомления для сайта в настройках браузера.');
  }
  await registration();
  const reg = await navigator.serviceWorker.ready;
  let subscription = await reg.pushManager.getSubscription();
  if (!subscription) {
    subscription = await reg.pushManager.subscribe({userVisibleOnly: true, applicationServerKey: publicKeyBytes(state.publicKey)});
  }
  await api('/push/subscription', 'PUT', subscription.toJSON());
  state.subscribed = true;
  render();
  notify('Уведомления подключены на этом устройстве.');
}

async function deviceAction(action) {
  const reg = await registration();
  const subscription = await reg.pushManager.getSubscription();
  if (!subscription) throw new Error('Сначала подключи уведомления.');
  const {endpoint} = subscription;
  if (action === 'push-off') {
    await api('/push/subscription', 'DELETE', {endpoint});
    await subscription.unsubscribe();
    state.subscribed = false;
    render();
    notify('Уведомления отключены на этом устройстве.');
  } else {
    await api('/push/test', 'POST', {endpoint, delayed: true});
    notify('Проверка запущена. Можно закрыть сайт.');
  }
}

app.addEventListener('click', async (event) => {
  const button = event.target.closest('button[data-action]');
  if (!button) return;
  const {action, value, jump} = button.dataset;
  if (action === 'reload') return location.reload();
  if (action === 'activate' || action === 'login') return showLogin(action === 'activate');
  if (action === 'logout') {
    button.disabled = true;
    try {
      await Promise.all([...state.pending.values()].map(({done}) => done));
      await api('/auth/logout', 'POST');
      location.assign('/');
    } catch (error) {
      notify(error.message, true);
      button.disabled = false;
    }
    return;
  }
  if (action === 'page') return changePage(value);
  if (action === 'day' || action === 'boundary') return selectDate(value, jump === 'true');
  if (action === 'fatigue') {
    queuePatch(state.selected, {fatigue: getDay(state.selected).fatigue === +value ? null : +value});
    return;
  }
  if (action.startsWith('push-')) {
    button.disabled = true;
    try {
      if (action === 'push-on') await connectPush();
      else await deviceAction(action);
    } catch (error) {
      notify(error.message, true);
    } finally {
      button.disabled = false;
    }
    return;
  }
  if (action === 'today') {
    state.today = currentDay();
    state.anchor = state.today;
    state.selected = initialSelection(state.anchor);
  }
  if (action === 'view' && value !== state.view) {
    state.anchor = state.selected ?? state.anchor;
    state.view = value;
  }
  if (action === 'step') shiftPeriod(Number(value));
  if (action === 'meal-step') state.mealsBefore = Number(value);
  render();
});

app.addEventListener('change', (event) => {
  const {target} = event;
  if (target.dataset.field) queuePatch(state.selected, {[target.dataset.field]: target.checked});
  if (target.name === 'start' || target.name === 'end') {
    const form = target.form;
    const start = Number(form.elements.start.value);
    const end = Number(form.elements.end.value);
    form.querySelector('.time-chips').innerHTML = reminderHours({start, end})
      .map((hour) => `<span>${time(hour)}</span>`).join('');
  }
});

app.addEventListener('submit', async (event) => {
  const form = event.target;
  const type = form.dataset.form;
  if (!type) return;
  event.preventDefault();
  const values = new FormData(form);
  if (type === 'login' || type === 'activate') {
    const button = form.querySelector('button[type="submit"]');
    const errorMessage = form.querySelector('[data-auth-error]');
    button.disabled = true;
    errorMessage.hidden = true;
    try {
      await api('/auth/' + type, 'POST', Object.fromEntries(values));
      form.reset();
      await loadProfile();
    } catch (error) {
      errorMessage.textContent = error.message;
      errorMessage.hidden = false;
    } finally {
      button.disabled = false;
    }
    return;
  }
  if (type === 'sleep') {
    const hours = values.get('hours');
    const minutes = values.get('minutes');
    const total = hours === '' && minutes === '' ? null : Number(hours) * 60 + Number(minutes);
    if (total > 1440) return notify('Продолжительность сна не может быть больше 24 часов.', true);
    return queuePatch(state.selected, {sleep: total}, 'Сон сохранён.');
  }
  if (type === 'weight') {
    const weight = values.get('weight').trim();
    if (weight && !/^\d{1,4}([.,]\d)?$/.test(weight)) return notify('Укажи вес с точностью до 0,1 кг.', true);
    return queuePatch(state.selected, {weight: weight === '' ? null : Number(weight.replace(',', '.'))}, 'Вес сохранён.');
  }
  const enabled = values.has('enabled');
  const start = Number(values.get('start'));
  const end = Number(values.get('end'));
  const zone = values.get('timezone');
  if (start > end) return notify('Конец интервала должен быть после начала.', true);
  const button = form.querySelector('button[type="submit"]');
  button.disabled = true;
  try {
    const result = await api('/reminders', 'PUT', {enabled, start, end, timezone: zone});
    state.reminders = result.reminders;
    render();
    notify('Расписание сохранено.');
  } catch (error) {
    notify(error.message, true);
  } finally {
    button.disabled = false;
  }
});

let requestVersion = 0;
async function loadProfile(refresh = false) {
  const version = ++requestVersion;
  const changes = state.changes;
  try {
    const data = await api('/state');
    if (version !== requestVersion) return;
    if (refresh && (state.pending.size || changes !== state.changes)) return;
    state.profile = data.name;
    state.days = data.days;
    state.reminders = data.reminders;
    state.publicKey = data.publicKey;
    state.today = currentDay();
    render();
    if (state.page === 'settings') await checkSubscription();
  } catch (error) {
    if (version !== requestVersion) return;
    if (error.status === 401) {
      state.profile = null;
      state.days = {};
      showLogin();
    } else if (!refresh) {
      showGate(error.message);
    }
  }
}

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && state.profile) void loadProfile(true);
});
window.addEventListener('pageshow', (event) => { if (event.persisted) void loadProfile(true); });
void loadProfile();
