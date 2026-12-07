import {addDays, FOOD, localDate, monthStart, shiftMonth, SLEEP_GOAL, WEIGH_IN_DAY, weekStart} from './calendar.js?v=stage1';
import {sumNutrition} from './logs.js?v=stage1';
import {nextWorkout, plannedWorkout} from './program.js';
import {startCard} from './training-view.js';
import {dateActions, dayLabel, decimalText, duration, escape, longDate, monthLabel, number, shortDate} from './view.js';

export function daySessions(journal, date) {
  return Object.values(journal.sessions).filter((session) => session.date === date)
    .sort((a, b) => b.startedAt - a.startedAt);
}

export function dayTraining(journal, date, carryDraft = false) {
  const sessions = carryDraft ? Object.values(journal.sessions).sort((a, b) => b.startedAt - a.startedAt) : daySessions(journal, date);
  return startCard({
    date, draft: sessions.find((session) => session.finishedAt === null),
    finished: sessions.find((session) => session.date === date && session.finishedAt !== null),
    planned: plannedWorkout(date, journal.program), next: nextWorkout(date, journal.program),
  });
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
    ${shortcut('nutrition', 'Добавить еду', foods.length ? number(sumNutrition(foods).kcal) + ' ккал · ' + foods.length + ' порций' : legacy ? legacy + ' старых отметок · КБЖУ неизвестны' : 'Пока нет записей', date)}
    ${shortcut('sleep', 'Записать сон', day.sleep == null ? 'Пока нет записей' : duration(day.sleep) + (day.sleep >= SLEEP_GOAL ? ' · цель выполнена' : ''), date)}
    ${shortcut('weight', 'Записать вес тела', day.weight == null ? 'Пока нет замера' : number(day.weight) + ' кг', date)}
  </div>`;
}

export function todayPage(journal, date) {
  return `<section class="panel stage-panel today-training"><p class="eyebrow">${dayLabel(date)}</p>
    ${dayTraining(journal, date, true)}</section>
    ${shortcuts(journal, date)}`;
}

const weekdays = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];

export function calendarPage(journal, date, mode) {
  const today = localDate();
  const start = mode === 'month' ? weekStart(monthStart(date)) : weekStart(date);
  const next = shiftMonth(date, 1);
  const count = mode === 'week' ? 7 : Math.ceil((Date.parse(next) - Date.parse(start)) / 604_800_000) * 7;
  const cells = Array.from({length: count}, (_, index) => {
    const day = addDays(start, index);
    const training = plannedWorkout(day, journal.program);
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
  <section class="panel stage-panel"><p class="eyebrow">${dayLabel(date)}</p>${dayTraining(journal, date)}</section>
  ${shortcuts(journal, date)}`;
}

export function sleepPage(journal, date) {
  const entry = journal.days[date] ?? {};
  const info = entry.sleepInfo ?? {};
  return `<section class="panel stage-panel record-panel">
    ${dateActions(date, 'Дата пробуждения')}
    <p class="record-summary">${entry.sleep == null ? 'Пока нет записей' : duration(entry.sleep) + (entry.sleep >= SLEEP_GOAL ? ' · цель выполнена' : ' · цель 8 ч')}</p>
    <div class="entry-actions quick-sleep" aria-label="Быстрая запись сна">
      ${[6, 7, 8, 9].map((hours) => `<button class="soft-button" type="button" data-action="quick-sleep" data-value="${hours * 60}">${hours} ч</button>`).join('')}
    </div>
    <form class="diary-form" data-form="sleep">
      <div class="entry-fields sleep-times">
        <label>Часы<input name="hours" type="number" inputmode="numeric" min="0" max="24" placeholder="0" value="${entry.sleep == null ? '' : Math.floor(entry.sleep / 60)}"></label>
        <label>Минуты<input name="minutes" type="number" inputmode="numeric" min="0" max="59" placeholder="0" value="${entry.sleep == null ? '' : entry.sleep % 60}"></label>
      </div>
      <details class="entry-details" ${Object.keys(info).length ? 'open' : ''}><summary>Время и самочувствие</summary>
        <div class="entry-fields"><label>Отбой<input type="time" name="bed" value="${info.bed ?? ''}"></label>
        <label>Подъём<input type="time" name="wake" value="${info.wake ?? ''}"></label></div>
        <label>Самочувствие<input name="feeling" maxlength="160" placeholder="Например, выспался" value="${escape(info.feeling)}"></label>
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
