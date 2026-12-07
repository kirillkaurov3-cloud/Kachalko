import {periods, weeklyReview} from './insights.js?v=release3';
import {exerciseIdentity} from './workout.js?v=release3';
import {escape, decimalText, duration, number, setLabel, shortDate} from './view.js?v=release3';

export function changeLabel(change) {
  if (!change) return '';
  if (change.delta == null) return 'Для сравнения нужен одинаковый вес или одинаковое число повторов';
  if (!change.delta) return 'Сопоставимый результат без изменений';
  const unit = change.metric === 'kg' ? 'кг' : 'повт.';
  return (change.delta > 0 ? '+' : '−') + number(Math.abs(change.delta)) + ' ' + unit +
    (change.metric === 'kg' ? ' при ' + change.current.reps + ' повт.' : ' на ' + number(change.current.kg) + ' кг');
}

export function trainingAction(point) {
  return point.sessionId ? `data-action="show-session" data-value="${point.sessionId}"` :
    `data-action="show-legacy-training" data-value="${point.date}"`;
}

export function sourceButtons(change) {
  return `<div class="entry-actions compare-source">
    ${[change.previous, change.current].map((set) => `<button type="button" class="soft-button" ${trainingAction(set)}>
      ${shortDate(set.date)} · ${setLabel(set)} <span aria-hidden="true">↗</span></button>`).join('')}
  </div>`;
}

export function todayInsight(journal, date) {
  const {focus, improvement} = weeklyReview(journal, date);
  if (focus?.dismissed || (!focus?.text && !improvement)) return '';
  return `<section class="today-insight">
    <div><small>${focus?.text ? 'Фокус недели' : 'Что изменилось'}</small>
      <p>${focus?.text ? escape(focus.text) : escape(improvement.label) + ' · ' + changeLabel(improvement)}</p></div>
    <a class="quiet-link" href="#progress/review">К разбору</a>
  </section>`;
}

const range = (dates) => dates.length ? shortDate(dates[0]) + ' – ' + shortDate(dates.at(-1)) : '—';

export function reviewPanel(journal, date) {
  const {window, current, previous, improvement, observation, sleepDelta, weightDelta, focus, action} = weeklyReview(journal, date);
  return `<section class="panel stage-panel week-review" id="week-review">
    <div class="stage-section-head"><h2>Разбор недели</h2><p class="muted">${range(window.current)}</p></div>
    <div class="review-columns">
      <div><h3>Что улучшилось</h3>${improvement ? `<p><strong>${escape(improvement.label)}</strong> · ${changeLabel(improvement)}</p>` :
        `<p class="muted">${observation ? 'За неделю улучшений в сопоставимых подходах пока нет.' : 'Мало сопоставимых записей для вывода.'}</p>`}
        ${sleepDelta != null ? `<p>Средний сон · ${sleepDelta === 0 ? 'без изменений' : (sleepDelta > 0 ? '+' : '−') + duration(Math.abs(sleepDelta))}</p>` : ''}
      </div>
      <div><h3>Что я записал</h3><p>Тренировки · <strong>${current.workouts}</strong><br>
        Сон · <strong>${current.sleepCount} из ${window.current.length} ночей</strong>${current.sleepCount ? ' · ' + duration(Math.round(current.sleepAverage)) : ''}<br>
        Питание · <strong>${current.foodCount} из ${window.current.length} дней</strong></p></div>
    </div>
    <details class="entry-details"><summary>Даты, данные и правила</summary>
      <p>Текущий период · ${range(window.current)}. Предыдущий · ${range(window.previous)}.</p>
      ${observation ? `<p>Сравниваем два последних занятия для одного варианта упражнения по одинаковому весу или числу повторов. Учитываем завершённые рабочие подходы.</p>${sourceButtons(observation)}` : ''}
      <p>Для сравнения сна нужно по 3 записи. Найдено ${current.sleepCount} и ${previous.sleepCount}.</p>
      ${sleepDelta != null ? `<p>${duration(Math.round(previous.sleepAverage))} → ${duration(Math.round(current.sleepAverage))}</p>` : ''}
      <p>Вес сравнивается по средним последних семи дней каждого периода, от 3 замеров. Найдено ${current.weightCount} и ${previous.weightCount}.</p>
      ${weightDelta != null ? `<p>${number(previous.weightAverage)} кг → ${number(current.weightAverage)} кг</p>` : ''}
    </details>
    <div class="review-next"><h3>Действие на неделю</h3>
      ${focus?.text ? `<p>${escape(focus.text)}</p>` : ''}
      ${!focus?.dismissed ? `<button type="button" class="soft-button" data-action="focus-route" data-value="${action.page}">${escape(action.text)}</button>` : ''}
      <details class="entry-details"><summary>${focus?.text ? 'Изменить личный фокус' : 'Задать личный фокус'}</summary>
        <form class="inline-editor" data-form="weekly-focus"><label>Фокус недели<input name="focus" maxlength="120" value="${escape(focus?.text)}" placeholder="Например, записать три тренировки"></label>
          <button type="submit" class="soft-button">Сохранить фокус</button></form>
      </details>
      <button type="button" class="quiet-link text-button" data-action="toggle-insight">${focus?.dismissed ? 'Вернуть подсказку' : 'Убрать подсказку'}</button>
    </div>
  </section>`;
}

export function goalsPanel(journal, today, options) {
  const goals = journal.personalGoals;
  const {current} = periods(today, 'week', today);
  const stats = weeklyReview(journal, today).current;
  const exerciseGoal = goals.exercise;
  const found = exerciseGoal && Object.values(journal.sessions).filter(({date, finishedAt}) =>
    finishedAt !== null && current.includes(date)).some(({exercises}) => exercises.some((exercise) => {
      const match = options.get(exerciseGoal.id);
      if (!match || exerciseIdentity(exercise.name, exercise.variant) !== exerciseGoal.id) return false;
      return exercise.sets.some((set) => set.done && !set.warmup && set.kg >= exerciseGoal.kg && set.reps >= exerciseGoal.reps);
    }));
  const sleepGoal = goals.sleep && stats.rows.filter(({sleep}) => sleep >= goals.sleep).length;
  return `<details class="panel stage-panel entry-details personal-goals"><summary>Личные цели</summary>
    ${goals.training ? `<p>Тренировки · ${stats.workouts} из ${goals.training} на этой неделе${stats.workouts ? '' : ' · мало записей'}</p>` : ''}
    ${goals.sleep ? `<p>Цель сна · ${duration(goals.sleep)}. ${stats.sleepCount >= 3 ?
      'Достигнута в ' + sleepGoal + ' из ' + stats.sleepCount + ' записанных ночей' : 'Мало записей. Запиши длительность сна.'}</p>` : ''}
    ${exerciseGoal ? `<p>Цель по упражнению · ${escape(options.get(exerciseGoal.id)?.label ?? 'Выбранное упражнение')} ·
      ${number(exerciseGoal.kg)} кг × ${exerciseGoal.reps}. ${found ? 'Достигнута на этой неделе' : 'Добавь сопоставимый рабочий подход'}</p>` : ''}
    <form class="diary-form" data-form="personal-goals">
      <div class="entry-fields"><label>Тренировок в неделю<input type="number" name="training" inputmode="numeric" min="1" max="14" value="${goals.training ?? ''}"></label>
      <label>Цель сна, часов<input name="sleep" inputmode="decimal" value="${goals.sleep ? decimalText(Math.round(goals.sleep / 60 * 100) / 100) : ''}"></label></div>
      ${options.size ? `<label>Упражнение<select name="exercise"><option value="">Без цели</option>${[...options].map(([key, {label}]) =>
        `<option value="${escape(key)}" ${key === exerciseGoal?.id ? 'selected' : ''}>${escape(label)}</option>`).join('')}</select></label>
        <div class="entry-fields"><label>Цель, кг<input name="kg" inputmode="decimal" value="${exerciseGoal?.kg ?? ''}"></label>
        <label>Цель, повторы<input name="reps" inputmode="numeric" type="number" min="1" max="1000" value="${exerciseGoal?.reps ?? ''}"></label></div>` : ''}
      <button type="submit" class="soft-button">Сохранить личные цели</button>
    </form>
  </details>`;
}
