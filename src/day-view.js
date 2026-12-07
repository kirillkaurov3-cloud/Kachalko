import {addDays, FOOD, localDate, monthStart, shiftMonth, WEIGH_IN_DAY, weekStart} from './calendar.js?v=release3';
import {sumNutrition} from './logs.js?v=release3';
import {appointmentFor, eventTime, nextPlanned, sessionsOnPlan} from './appointments.js?v=release3';
import {appointmentPanel} from './plan-view.js?v=release3';
import {todayInsight} from './review-view.js?v=release3';
import {startCard} from './training-view.js?v=release3';
import {dateActions, dayLabel, decimalText, duration, escape, longDate, monthLabel, number, portionsLabel, setLabel, shortDate} from './view.js?v=release3';

export function daySessions(journal, date) {
  return Object.values(journal.sessions).filter((session) => session.date === date)
    .sort((a, b) => b.startedAt - a.startedAt);
}

export function dayTraining(journal, date, carryDraft = false, options = null) {
  const local = daySessions(journal, date);
  const overallDraft = carryDraft && Object.values(journal.sessions).filter(({finishedAt}) => finishedAt === null)
    .sort((a, b) => b.startedAt - a.startedAt)[0];
  const slots = sessionsOnPlan(journal, date);
  const attached = new Set(slots.map(({source}) => source));
  const detached = local.filter((session) => !attached.has(session.planDate));
  const renderSession = (session) => startCard({
    draft: session.finishedAt === null ? session : null, finished: session.finishedAt !== null ? session : null,
  });
  const planned = slots.map((slot) => {
    const session = local.find((entry) => entry.planDate === slot.source);
    return `<div class="day-plan-slot">${session ? renderSession(session) :
      startCard({date: slot.source, planned: slot.template, meeting: options ? null : slot.meeting})}
      ${options ? appointmentPanel(slot, options, Boolean(session)) :
        `<button class="quiet-link text-button" type="button" data-action="plan-day" data-value="${date}">Открыть план занятия</button>`}</div>`;
  });
  if (overallDraft && overallDraft.date !== date) planned.unshift(renderSession(overallDraft));
  const content = [...planned, ...detached.map(renderSession)];
  return content.length ? `<div class="day-plans">${content.join('')}</div>` : startCard({next: nextPlanned(journal, date)});
}

function shortcut(route, label, value, date) {
  return `<button class="day-shortcut" type="button" data-action="open-day-page" data-page="${route}" data-value="${date}">
    <strong>${label}</strong><small>${value}</small></button>`;
}

function shortcuts(journal, date) {
  const day = journal.days[date] ?? {};
  const foods = day.foods ?? [];
  const legacy = FOOD.filter(({key}) => day[key]).length;
  return `<div class="day-shortcuts" aria-label="Быстрые записи">
    ${shortcut('nutrition', 'Добавить еду', foods.length ? number(sumNutrition(foods).kcal) + ' ккал · ' + portionsLabel(foods.length) : legacy ? legacy + ' старых отметок · КБЖУ неизвестны' : 'Пока нет записей', date)}
    ${shortcut('sleep', 'Записать сон', day.sleep == null ? 'Пока нет записей' : duration(day.sleep) + (journal.personalGoals?.sleep && day.sleep >= journal.personalGoals.sleep ? ' · цель выполнена' : ''), date)}
    ${shortcut('weight', 'Записать вес тела', day.weight == null ? 'Пока нет замера' : number(day.weight) + ' кг', date)}
  </div>`;
}

function nextMeeting(journal) {
  return Object.values(journal.appointments).map(({source, date, time, zone}) => ({
    event: appointmentFor(journal, source), start: eventTime(date, time, zone),
  })).filter(({event, start}) => event && start != null && start >= Date.now()).sort((a, b) => a.start - b.start)[0]?.event;
}

function dailyEntries(journal, date) {
  const {foods = [], sleep, sleepInfo, weight} = journal.days[date] ?? {};
  const totals = sumNutrition(foods);
  return `<section class="panel stage-panel today-entries">
    <h2>Записи дня</h2>
    <div class="today-row"><div><strong>Питание</strong><small>${foods.length ? number(totals.kcal) + ' ккал · ' + portionsLabel(foods.length) : 'Пока нет порций'}</small></div>
      <button class="soft-button" type="button" data-action="open-day-page" data-page="nutrition" data-value="${date}">Дневник</button></div>
    <details class="today-quick"><summary><span><strong>Прошлая ночь</strong><small>${sleep == null ? 'Пока нет записи' : duration(sleep)}
      ${sleepInfo?.bed && sleepInfo?.wake ? ' · ' + sleepInfo.bed + '–' + sleepInfo.wake : ''}</small></span><span>${sleep == null ? 'Записать' : 'Изменить'}</span></summary>
      <form class="inline-editor" data-form="sleep" data-date="${date}">
        <label>Часы<input name="hours" type="number" inputmode="numeric" min="0" max="24" value="${sleep == null ? '' : Math.floor(sleep / 60)}"></label>
        <label>Минуты<input name="minutes" type="number" inputmode="numeric" min="0" max="59" value="${sleep == null ? '' : sleep % 60}"></label>
        <button class="soft-button diary-submit" type="submit">Сохранить сон</button>
      </form>
      <button class="quiet-link text-button" type="button" data-action="open-day-page" data-page="sleep" data-value="${date}">Отбой, подъём и комментарий</button>
      <button class="quiet-link text-button" type="button" data-action="open-progress-sleep">Неделя сна</button>
    </details>
    <details class="today-quick"><summary><span><strong>Вес тела</strong><small>${weight == null ? 'Пока нет замера' : number(weight) + ' кг'}</small></span><span>${weight == null ? 'Записать' : 'Изменить'}</span></summary>
      <form class="inline-editor" data-form="weight" data-date="${date}">
        <label>Вес тела, кг<input name="weight" inputmode="decimal" maxlength="12" value="${decimalText(weight)}" required></label>
        <button type="submit" class="soft-button diary-submit">Сохранить вес тела</button>
      </form>
      <button class="quiet-link text-button" type="button" data-action="open-day-page" data-page="weight" data-value="${date}">Изменить дату</button>
    </details>
  </section>`;
}

export function todayPage(journal, date) {
  const next = nextMeeting(journal);
  return `<div class="today-spread"><section class="panel stage-panel today-training" aria-label="Тренировка дня">
    ${dayTraining(journal, date, true)}</section>
    ${dailyEntries(journal, date)}</div>
    ${next ? `<section class="today-insight"><div><small>Следующая встреча</small><p>${escape(next.template.name)} ·
      ${longDate(next.date)} в ${escape(next.meeting.time)}${next.meeting.place ? ' · ' + escape(next.meeting.place) : ''}</p></div>
      <button class="soft-button" type="button" data-action="plan-day" data-value="${next.date}">План</button></section>` : ''}
    ${todayInsight(journal, date)}`;
}

const weekdays = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];

export function calendarPage(journal, date, mode, options = {}) {
  const today = localDate();
  const start = mode === 'month' ? weekStart(monthStart(date)) : weekStart(date);
  const next = shiftMonth(date, 1);
  const count = mode === 'week' ? 7 : Math.ceil((Date.parse(next) - Date.parse(start)) / 604_800_000) * 7;
  const cells = Array.from({length: count}, (_, index) => {
    const day = addDays(start, index);
    const training = sessionsOnPlan(journal, day).length;
    const entries = journal.days[day] ?? {};
    const session = daySessions(journal, day)[0];
    const kind = session ? (session.finishedAt !== null ? 'Выполнена' : 'Черновик') : training ? 'Тренировка' : 'Отдых';
    const control = day >= journal.program.startDate && Number(day.slice(-2)) === WEIGH_IN_DAY;
    return `<button type="button" class="calendar-date ${day === date ? 'is-selected' : ''} ${day.slice(0, 7) === date.slice(0, 7) || mode === 'week' ? '' : 'outside-month'}"
      data-action="choose-date" data-value="${day}" aria-pressed="${day === date}"
      aria-label="${longDate(day)} · ${kind}${control ? ' · контроль веса' : ''}${entries.weight != null ? ' · есть замер' : ''}"${day === today ? ' aria-current="date"' : ''}>
      <strong>${Number(day.slice(-2))}</strong><span class="calendar-mark ${training || session ? 'training-mark' : ''}"></span>
      ${entries.weight != null ? '<span class="calendar-mark weight-mark"></span>' : control ? '<span class="calendar-mark control-mark"></span>' : ''}<small>${kind}</small></button>`;
  }).join('');
  return `<section class="panel stage-panel">
    <div class="stage-section-head"><h2>${mode === 'month' ? monthLabel(date) : shortDate(start) + ' – ' + shortDate(addDays(start, 6))}</h2>
      <div class="entry-actions"><button type="button" class="soft-button" data-action="calendar-view" data-value="week" aria-pressed="${mode === 'week'}">Неделя</button>
      <button type="button" class="soft-button" data-action="calendar-view" data-value="month" aria-pressed="${mode === 'month'}">Месяц</button></div></div>
    <div class="calendar-controls entry-actions">
      <button class="soft-button" type="button" aria-label="Предыдущий период" data-action="calendar-step" data-value="-1">←</button>
      <button class="soft-button" type="button" data-action="choose-date" data-value="${today}">Сегодня</button>
      <button class="soft-button" type="button" aria-label="Следующий период" data-action="calendar-step" data-value="1">→</button>
    </div>
    <div class="stage-calendar">${weekdays.map((day) => `<span class="weekday-label">${day}</span>`).join('')}${cells}</div>
    <p class="calendar-legend"><span><i class="calendar-mark training-mark"></i> Тренировка</span><span><i class="calendar-mark"></i> Отдых</span><span><i class="calendar-mark weight-mark"></i> Есть замер</span><span><i class="calendar-mark control-mark"></i> Контроль веса</span></p>
  </section>
  <section class="panel stage-panel"><p class="eyebrow">${dayLabel(date)}</p>${dayTraining(journal, date, false, options)}</section>
  ${legacyTraining(journal.days[date]?.lifts)}
  ${shortcuts(journal, date)}`;
}

function legacyTraining(lifts) {
  return lifts?.length ? `<section class="panel stage-panel" id="legacy-training"><h2>Подходы из старого журнала</h2>
    <ul class="plain-list">${lifts.map((set) => `<li><strong>${escape(set.name)}</strong><span>${setLabel(set)}</span></li>`).join('')}</ul></section>` : '';
}

export function sleepPage(journal, date) {
  const entry = journal.days[date] ?? {};
  const info = entry.sleepInfo ?? {};
  const goal = journal.personalGoals?.sleep;
  return `<section class="panel stage-panel record-panel">
    ${dateActions(date, 'Дата пробуждения')}
    <p class="record-summary">${entry.sleep == null ? 'Пока нет записей' : duration(entry.sleep) + (goal ? (entry.sleep >= goal ? ' · цель выполнена' : ' · цель ' + duration(goal)) : '')}</p>
    <div class="entry-actions quick-sleep" aria-label="Быстрая запись сна">
      ${[6, 7, 8, 9].map((hours) => `<button class="soft-button" type="button" data-action="quick-sleep" data-value="${hours * 60}">${hours} ч</button>`).join('')}
    </div>
    <form class="diary-form" data-form="sleep">
      <div class="entry-fields sleep-times">
        <label>Часы<input name="hours" type="number" inputmode="numeric" min="0" max="24" placeholder="0" value="${entry.sleep == null ? '' : Math.floor(entry.sleep / 60)}"></label>
        <label>Минуты<input name="minutes" type="number" inputmode="numeric" min="0" max="59" placeholder="0" value="${entry.sleep == null ? '' : entry.sleep % 60}"></label>
      </div>
      <details class="entry-details" ${Object.keys(info).length ? 'open' : ''}><summary>Время и самочувствие</summary>
        <p class="muted">Оставь часы и минуты пустыми, чтобы посчитать длительность по времени.</p>
        <div class="entry-fields"><label>Отбой<input type="time" name="bed" value="${info.bed ?? ''}"></label>
        <label>Подъём<input type="time" name="wake" value="${info.wake ?? ''}"></label></div>
        <label>Самочувствие или комментарий<input name="feeling" maxlength="160" placeholder="Например, выспался" value="${escape(info.feeling)}"></label>
      </details>
      <div class="entry-actions"><button class="soft-button diary-submit" type="submit">Сохранить сон</button>
        ${entry.sleep != null ? '<button class="soft-button" type="button" data-action="clear-sleep">Удалить запись сна</button>' : ''}</div>
    </form>
  </section>`;
}

export function weightPage(journal, date) {
  const weight = journal.days[date]?.weight;
  return `<section class="panel stage-panel record-panel">
    ${dateActions(date, 'Дата взвешивания')}
    <p class="record-summary">${weight == null ? 'Пока нет замера' : number(weight) + ' кг'}</p>
    <form class="diary-form" data-form="weight">
      <label>Вес тела, кг<input name="weight" inputmode="decimal" maxlength="12" value="${decimalText(weight)}" placeholder="Например, 65,4" required></label>
      <div class="entry-actions"><button class="soft-button diary-submit" type="submit">Сохранить вес тела</button>
        ${weight != null ? '<button type="button" class="soft-button" data-action="clear-weight">Удалить замер</button>' : ''}</div>
    </form>
    <a class="quiet-link" href="#progress">Динамика веса тела</a>
  </section>`;
}
