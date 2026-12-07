import {addDays, monthStart, shiftMonth, weekStart} from './calendar.js?v=stage1';
import {fuelValues} from './diary.js?v=stage1';
import {NUTRIENTS, sumNutrition} from './logs.js?v=stage1';
import {plannedWorkout} from './program.js';
import {compareSets, exerciseKey, workoutRecords} from './workout.js';
import {dateControl, duration, escape, number, setLabel, shortDate} from './view.js';

export function reportDays(date, period) {
  const first = period === 'month' ? monthStart(date) : weekStart(date);
  const end = period === 'month' ? shiftMonth(first, 1) : addDays(first, 7);
  const dates = [];
  for (let day = first; day < end; day = addDays(day, 1)) dates.push(day);
  return dates;
}

export function report(journal, dates, today) {
  const included = new Set(dates);
  const sessions = Object.values(journal.sessions).filter(({date}) => included.has(date));
  const finished = sessions.filter(({finishedAt}) => finishedAt !== null);
  const legacy = dates.filter((date) => journal.days[date]?.lifts?.length);
  const trained = new Set([...finished.map(({date}) => date), ...legacy]);
  const missed = dates.filter((date) => date < today && !trained.has(date) &&
    !sessions.some((session) => session.date === date) && plannedWorkout(date, journal.program)).length;
  const rows = dates.map((date) => {
    const day = journal.days[date] ?? {};
    return {date, sleep: day.sleep, weight: day.weight, nutrition: day.foods?.length ? sumNutrition(day.foods) : null,
      workouts: finished.filter((session) => session.date === date).length, hasLegacy: Boolean(day.lifts?.length),
      hasDraft: sessions.some((session) => session.date === date && session.finishedAt === null)};
  });
  const sleepDays = rows.filter(({sleep}) => sleep != null);
  const foodDays = rows.filter(({nutrition}) => nutrition);
  const nutrients = Object.fromEntries(NUTRIENTS.map(({key}) =>
    [key, foodDays.length ? foodDays.reduce((sum, {nutrition}) => sum + nutrition[key], 0) / foodDays.length : null]));
  return {
    rows, completed: finished.length, drafts: sessions.length - finished.length, legacy: legacy.length, missed,
    sleepCount: sleepDays.length, sleepAverage: sleepDays.length ? Math.round(sleepDays.reduce((sum, {sleep}) => sum + sleep, 0) / sleepDays.length) : null,
    foodCount: foodDays.length, nutrients, finished,
  };
}

export function weightSeries(journal, dates) {
  const included = new Set(dates);
  const measurements = Object.entries(journal.days).filter(([, day]) => day.weight != null).sort(([a], [b]) => a.localeCompare(b))
    .map(([date, day]) => ({date, value: day.weight}));
  const trend = measurements.slice(2).map((point, index) => ({
    date: point.date, value: measurements.slice(index, index + 3).reduce((sum, entry) => sum + entry.value, 0) / 3,
  }));
  return {weight: measurements.filter(({date}) => included.has(date)), trend: trend.filter(({date}) => included.has(date))};
}

function chart(name, points, caption) {
  if (!points.length) return '';
  return `<canvas class="stage-chart" data-chart="${name}" role="img" aria-label="${caption}"></canvas>`;
}

export function progressPage(journal, date, period, selection, today) {
  const dates = reportDays(date, period);
  const range = shortDate(dates[0]) + ' – ' + shortDate(dates.at(-1));
  const current = report(journal, dates, today);
  const week = report(journal, reportDays(today, 'week'), today);
  const sets = workoutRecords(journal);
  const choices = new Map(sets.map((set) => [exerciseKey(set.name), set.name]));
  const chosen = choices.has(selection) ? selection : choices.keys().next().value;
  const best = new Map();
  const datesInPeriod = new Set(dates);
  for (const set of sets) {
    if (!datesInPeriod.has(set.date) || exerciseKey(set.name) !== chosen) continue;
    if (!best.has(set.date) || compareSets(set, best.get(set.date)) > 0) best.set(set.date, set);
  }
  const exercise = [...best.values()].sort((a, b) => a.date.localeCompare(b.date))
    .map((set) => ({...set, value: set.kg}));
  const {weight, trend} = weightSeries(journal, dates);
  return {
    charts: {exercise, weight, trend}, dates,
    html: `<section class="panel stage-panel">
      <div class="stage-section-head"><h2>${range}</h2><div class="entry-actions">
        <button class="soft-button" type="button" data-action="progress-period" data-value="week" aria-pressed="${period === 'week'}">Неделя</button>
        <button class="soft-button" type="button" data-action="progress-period" data-value="month" aria-pressed="${period === 'month'}">Месяц</button></div></div>
      ${dateControl(date, 'Дата внутри периода')}
    </section>
    <section class="panel stage-panel"><h2>Итог текущей недели</h2>
      <p>Завершено тренировок · <strong>${week.completed}</strong>. Дней с рассчитанными КБЖУ · <strong>${week.foodCount}</strong>.
      ${week.sleepCount ? `Средний сон · <strong>${duration(week.sleepAverage)}</strong>. Дней с записью сна · <strong>${week.sleepCount}</strong>.` : 'Записей сна пока нет.'}</p>
    </section>
    <div class="report-grid">
      <section class="panel stage-panel"><h2>Тренировки</h2>
        <dl class="report-facts"><div><dt>Завершено</dt><dd>${current.completed}</dd></div><div><dt>Черновики</dt><dd>${current.drafts}</dd></div>
          <div><dt>Пропущено по текущему плану</dt><dd>${current.missed}</dd></div>
          ${current.legacy ? `<div><dt>Дни со старыми подходами</dt><dd>${current.legacy}</dd></div>` : ''}</dl>
        ${current.finished.length ? `<details class="entry-details"><summary>Завершённые тренировки</summary>
          <ul class="plain-list">${current.finished.slice().sort((a, b) => b.date.localeCompare(a.date)).map((session) =>
          `<li><button class="soft-button" type="button" data-action="show-session" data-value="${session.id}">${shortDate(session.date)} · ${escape(session.name)}</button></li>`).join('')}</ul></details>` : ''}
        ${choices.size ? `<label class="exercise-picker">Упражнение<select data-exercise-choice>
          ${[...choices].map(([key, name]) => `<option value="${escape(key)}" ${key === chosen ? 'selected' : ''}>${escape(name)}</option>`).join('')}</select></label>` : ''}
        ${exercise.length ? `<h3>Лучший подход за день</h3>${chart('exercise', exercise, 'Динамика рабочего веса в килограммах')}
          <ul class="plain-list">${exercise.map((set) => `<li><span>${shortDate(set.date)}</span><strong>${setLabel(set)}</strong></li>`).join('')}</ul>` :
          '<p class="empty-note">Пока нет записей упражнения за период</p>'}
      </section>
      <section class="panel stage-panel"><h2>Вес тела</h2>
        ${weight.length ? `<h3>Фактические замеры · ${weight.length}</h3>${chart('weight', weight, 'Фактические замеры веса тела в килограммах')}
          <ul class="plain-list">${weight.map((point) => `<li><span>${shortDate(point.date)}</span><strong>${number(point.value)} кг</strong></li>`).join('')}</ul>` :
          '<p class="empty-note">Пока нет замеров за период</p>'}
        ${trend.length ? `<h3>Тренд · среднее трёх последних замеров</h3>${chart('trend', trend, 'Скользящее среднее веса тела в килограммах')}
          <p>На ${shortDate(trend.at(-1).date)} · <strong>${number(trend.at(-1).value)} кг</strong></p>` : ''}
      </section>
      <section class="panel stage-panel"><h2>Средний сон</h2>
        <p class="report-metric">${duration(current.sleepAverage)}</p><p class="muted">Дней с записью · ${current.sleepCount} из ${dates.length}</p>
        <p>Сон от 8 ч · ${current.rows.filter(({sleep}) => sleep >= 480).length} ${current.sleepCount ? 'из ' + current.sleepCount + ' с записью' : ''}</p>
      </section>
      <section class="panel stage-panel"><h2>Средние КБЖУ</h2>
        ${current.foodCount ? fuelValues(current.nutrients) : '<p class="empty-note">Пока нет записей</p>'}
        <p class="muted">Дней с рассчитанными КБЖУ · ${current.foodCount} из ${dates.length}</p>
      </section>
    </div>
    <details class="panel stage-panel entry-details"><summary>Данные по дням</summary>
      <table class="report-table"><thead><tr><th>Дата</th><th>Трен.</th><th>Ккал</th><th>Сон</th><th>Вес, кг</th></tr></thead>
      <tbody>${current.rows.map(({date, workouts, hasDraft, hasLegacy, nutrition, sleep, weight}) =>
        `<tr><th scope="row">${shortDate(date)}</th><td>${workouts || (hasDraft ? 'Черн.' : hasLegacy ? 'Старая' : '—')}</td>
          <td>${nutrition ? number(nutrition.kcal) : '—'}</td><td>${duration(sleep)}</td><td>${weight == null ? '—' : number(weight)}</td></tr>`).join('')}</tbody></table>
      <p class="muted">Прочерк обозначает день без записи по показателю.</p>
    </details>`,
  };
}
