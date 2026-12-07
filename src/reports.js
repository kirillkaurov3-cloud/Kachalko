import {addDays, monthStart, shiftMonth, weekStart} from './calendar.js?v=release3';
import {fuelValues} from './diary.js?v=release3';
import {NUTRIENTS, sumNutrition} from './logs.js?v=release3';
import {sessionsOnPlan} from './appointments.js?v=release3';
import {bodyWeightPoints, compareExerciseSets, compareRecent, exerciseHistory, exerciseOptions, periodStats, periods, recordsFor} from './insights.js?v=release3';
import {changeLabel, goalsPanel, reviewPanel, sourceButtons, trainingAction} from './review-view.js?v=release3';
import {dateControl, decimalText, duration, escape, number, setLabel, shortDate} from './view.js?v=release3';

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
  const loggedSlots = new Set(sessions.map(({planDate, date}) => planDate ?? date));
  const missed = dates.filter((date) => date < today && !legacy.includes(date)).flatMap((date) => sessionsOnPlan(journal, date))
    .filter(({source}) => !loggedSlots.has(source)).length;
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

const metrics = {exercise: 'Упражнение', weight: 'Вес тела', sleep: 'Сон', nutrition: 'Питание'};

function chart(name, points, caption) {
  if (!points.length) return '';
  const canvas = `<canvas class="stage-chart" data-chart="${name}" role="img" aria-label="${caption}"></canvas>`;
  if (name !== 'exercise') return canvas;
  return `<div class="chart-wrap">${canvas}
    ${points.map((point, index) => `<button type="button" class="chart-point" data-chart-point="${index}" ${trainingAction(point)}
      aria-label="${shortDate(point.date)} · ${setLabel(point)} · Открыть тренировку"></button>`).join('')}
    </div>`;
}

const range = (dates) => dates.length ? shortDate(dates[0]) + ' – ' + shortDate(dates.at(-1)) : 'Нет прошедших дней';

function exerciseReport(journal, dates, earlier, selection, filters, options) {
  if (!options.size) return {points: [], html: '<p class="empty-note">Заверши первую тренировку с рабочими подходами.</p><a class="quiet-link" href="#workout">К тренировке</a>'};
  const id = options.has(selection) ? selection : journal.pins.find((pin) => options.has(pin)) ?? options.keys().next().value;
  const included = new Set(dates);
  const {work, legacy} = exerciseHistory(journal, id);
  const selected = work.filter(({date}) => included.has(date));
  const recent = work.filter(({date}) => date <= dates.at(-1)).slice(-8).reverse();
  const reps = filters.reps ?? recent[0]?.reps ?? 8;
  const kg = filters.kg ?? recent[0]?.kg ?? 60;
  const records = recordsFor(selected, reps, kg);
  const previous = work.filter(({date}) => earlier.includes(date));
  const baseline = recordsFor(previous, reps, kg);
  const changeByPeriod = compareExerciseSets(previous, selected);
  const change = compareRecent(work.filter(({date}) => date <= dates.at(-1)));
  const pointsByDate = new Map();
  for (const set of selected) {
    if (set.kg !== kg) continue;
    if (!pointsByDate.has(set.date) || set.reps >= pointsByDate.get(set.date).reps) {
      pointsByDate.set(set.date, {...set, value: set.reps});
    }
  }
  const points = [...pointsByDate.values()];
  const legacyRows = legacy.filter(({date}) => included.has(date));
  const pin = journal.pins.includes(id);
  const link = (set) => `<button type="button" class="soft-button workout-point-link" ${trainingAction(set)}><span>${shortDate(set.date)}</span>
    <strong>${setLabel(set)}</strong><span aria-hidden="true">↗</span></button>`;
  return {points, html: `
    <div class="entry-actions pinned-exercises">${journal.pins.filter((key) => options.has(key)).map((key) =>
      `<button type="button" class="soft-button" data-action="select-pinned" data-value="${escape(key)}" aria-pressed="${id === key}">${escape(options.get(key).label)}</button>`).join('')}</div>
    <div class="stage-section-head"><label class="exercise-picker">Упражнение<select data-exercise-choice>
      ${[...options].map(([key, {label}]) => `<option value="${escape(key)}" ${key === id ? 'selected' : ''}>${escape(label)}</option>`).join('')}</select></label>
      <button class="soft-button" type="button" data-action="pin-exercise" data-value="${escape(id)}" aria-pressed="${pin}">${pin ? 'Открепить' : 'Закрепить'}</button></div>
    <form class="inline-editor exercise-controls" data-form="exercise-filters">
      <label>Повторов для рекорда<input type="number" name="reps" min="1" max="1000" inputmode="numeric" value="${reps}" required></label>
      <label>Вес для графика, кг<input name="kg" inputmode="decimal" value="${decimalText(kg)}" required></label>
      <button class="soft-button" type="submit">Применить</button>
    </form>
    <div class="metric-layout"><div><h3>Повторы на ${number(kg)} кг</h3>
      ${chart('exercise', points, 'Лучшее число повторов за день при выбранном весе') || '<p class="empty-note">За период нет рабочих подходов с таким весом.</p>'}
      ${points.length ? `<details class="entry-details"><summary>Значения графика</summary><ul class="plain-list">${points.map((set) => `<li>${link(set)}</li>`).join('')}</ul></details>` : ''}</div>
      <div class="comparison-stack"><h3>Лучшее за период</h3>
        <p>Вес на ${reps} повт. · <strong>${records.weight ? number(records.weight.kg) + ' кг' : '—'}</strong></p>
        <p>Повторы на ${number(kg)} кг · <strong>${records.reps ? records.reps.reps : '—'}</strong></p>
        ${baseline.reps || baseline.weight ? `<p class="muted">Предыдущий период ·
          ${baseline.weight ? number(baseline.weight.kg) + ' кг на ' + reps + ' повт.' : '—'} /
          ${baseline.reps ? baseline.reps.reps + ' повт. на ' + number(kg) + ' кг' : '—'}</p>` : ''}
        ${changeByPeriod ? `<details class="entry-details"><summary>Сопоставление периодов</summary>
          <p>${changeLabel(changeByPeriod)}</p>${sourceButtons(changeByPeriod)}</details>` : ''}
        <h3>Последнее сравнение</h3>
        ${change ? `<p>${changeLabel(change)}</p>${sourceButtons(change)}` : recent.length ? '<p class="muted">Первый результат — исходная точка.</p>' : ''}
      </div></div>
    ${recent.length ? `<details class="entry-details"><summary>Последние рабочие подходы</summary><ul class="plain-list">${recent.map((set) => `<li>${link(set)}</li>`).join('')}</ul></details>` : ''}
    ${legacyRows.length ? `<details class="entry-details"><summary>Старые подходы · тип неизвестен</summary><ul class="plain-list">${legacyRows.map((set) => `<li>${link(set)}</li>`).join('')}</ul></details>` : ''}`};
}

function readings(rows, kind) {
  return `<details class="entry-details"><summary>${kind === 'sleep' ? 'Ночи и время сна' : 'Значения по дням'}</summary>
    <ul class="plain-list readings">${rows.map((entry) => {
      const {date, sleepInfo} = entry;
      const value = kind === 'sleep' ? (entry.sleep == null ? '—' : duration(entry.sleep))
        : kind === 'weight' ? (entry.weight == null ? '—' : number(entry.weight) + ' кг')
        : entry.macros ? number(entry.macros.kcal) + ' ккал · ' + (entry.foodComplete ? 'полный' : 'неполный') : '—';
      return `<li><div><span>${shortDate(date)}</span> <strong>${value}</strong>
        ${kind === 'sleep' && sleepInfo ? `<small>${[sleepInfo.bed, sleepInfo.wake].map((time) => time || '—').join(' → ')}
          ${sleepInfo.feeling ? ' · ' + escape(sleepInfo.feeling) : ''}</small>` : ''}</div>
        <button type="button" class="soft-button" data-action="open-day-page" data-page="${kind}" data-value="${date}">${value === '—' ? 'Записать' : 'Открыть'}</button></li>`;
    }).join('')}</ul></details>`;
}

export function progressPage(journal, date, mode, selection, today, {metric = 'exercise', filters = {}} = {}) {
  const window = periods(date, mode, today);
  const {current: dates, previous: earlier} = window;
  const current = periodStats(journal, dates);
  const previous = periodStats(journal, earlier);
  const options = exerciseOptions(journal);
  const sessions = report(journal, dates, today);
  const comparison = `<p class="muted">Для сравнения · ${range(earlier)}. Завершено тренировок · ${current.workouts} и ${previous.workouts}.</p>`;
  let points = [];
  let trend = [];
  let detail = '';
  if (metric === 'exercise') {
    ({points, html: detail} = exerciseReport(journal, dates, earlier, selection, filters, options));
  } else if (metric === 'weight') {
    ({points, trend} = bodyWeightPoints(journal, dates));
    detail = `<div class="metric-layout"><div>${chart('weight', points, 'Фактические замеры и скользящее среднее веса тела') ||
      '<p class="empty-note">Пока нет замеров за период.</p>'}
      <p class="chart-legend"><span>● Замеры</span><span class="trend-legend">━ Среднее за 7 дней</span></p></div>
      <div class="comparison-stack"><h3>Средний вес</h3>
        <p class="report-metric">${current.weightAverage == null ? 'Мало записей' : number(current.weightAverage) + ' кг'}</p>
        <p>За последние 7 дней периода · ${current.weightCount} замеров. Для среднего нужно 3.</p>
        ${current.weightAverage != null && previous.weightAverage != null ? `<p>Раньше · ${number(previous.weightAverage)} кг по ${previous.weightCount} замерам.</p>` :
          `<p class="muted">В предыдущем периоде · ${previous.weightCount} замеров.</p>`}
        <a class="quiet-link" href="#weight">Записать вес тела</a></div></div>${readings(current.rows, 'weight')}`;
  } else if (metric === 'sleep') {
    points = current.rows.filter(({sleep}) => sleep != null).map(({date, sleep}) => ({date, value: sleep / 60}));
    detail = `<div class="metric-layout"><div>${chart('sleep', points, 'Длительность сна в часах по датам пробуждения') ||
      '<p class="empty-note">Пока нет записей сна.</p>'}</div>
      <div class="comparison-stack"><h3>Средняя длительность</h3>
      <p class="report-metric">${current.sleepCount ? duration(Math.round(current.sleepAverage)) : '—'}</p>
      <p>Записаны ${current.sleepCount} из ${dates.length} ночей.</p>
      ${current.sleepCount >= 3 && previous.sleepCount >= 3 ? `<p>Раньше · ${duration(Math.round(previous.sleepAverage))} по ${previous.sleepCount} ночам.</p>` :
        `<p class="muted">Мало записей для сравнения. Нужно от 3 ночей в каждом периоде. В предыдущем · ${previous.sleepCount}.</p>`}
      <a class="quiet-link" href="#sleep">Записать сон</a></div></div>${readings(current.rows, 'sleep')}`;
  } else {
    points = current.rows.filter(({macros}) => macros).map(({date, macros}) => ({date, value: macros.kcal}));
    detail = `<div class="metric-layout"><div>${chart('nutrition', points, 'Записанные калории по дням') ||
      '<p class="empty-note">Пока нет порций за период.</p>'}</div><div class="comparison-stack"><h3>Средние КБЖУ по полным дням</h3>
      ${current.completeCount ? fuelValues(current.macros) : '<p class="muted">Мало данных по полным дням.</p>'}
      <p>Дней с любыми порциями · ${current.foodCount} из ${dates.length}. Полных · ${current.completeCount}.</p>
      ${previous.completeCount ? `<p>Раньше · ${number(previous.macros.kcal)} ккал в среднем по ${previous.completeCount} полным дням.</p>` :
        '<p class="muted">В предыдущем периоде нет полных дней с порциями.</p>'}
      <a class="quiet-link" href="#nutrition">Открыть дневник питания</a></div></div>${readings(current.rows, 'nutrition')}`;
  }
  return {charts: {[metric]: points}, trend, dates,
    html: `<section class="panel stage-panel progress-period">
      <div class="stage-section-head"><h2>${range(dates)}</h2>
      <div class="entry-actions">${[['week', 'Неделя'], ['month', 'Месяц'], ['quarter', '12 недель']].map(([key, label]) =>
        `<button class="soft-button" type="button" data-action="progress-period" data-value="${key}" aria-pressed="${mode === key}">${label}</button>`).join('')}</div></div>
      ${dateControl(date, 'Дата внутри периода')}
      ${comparison}
      ${dates.length ? `<details class="entry-details"><summary>Тренировки за период</summary>
        <p>Пропущено по текущему плану · ${sessions.missed}. Черновики · ${sessions.drafts}. Старые записи · ${sessions.legacy}.</p>
        <ul class="plain-list">${sessions.finished.map((session) => `<li><button class="soft-button" type="button" data-action="show-session" data-value="${session.id}">
          ${shortDate(session.date)} · ${escape(session.name)}</button></li>`).join('')}</ul></details>` : ''}
    </section>
    <section class="panel stage-panel metric-panel"><div class="entry-actions metric-tabs">${Object.entries(metrics).map(([key, label]) =>
      `<button class="soft-button" type="button" data-action="progress-metric" data-value="${key}" aria-pressed="${metric === key}">${label}</button>`).join('')}</div>
      ${detail}</section>
    ${reviewPanel(journal, today)}
    ${goalsPanel(journal, today, options)}`};
}
