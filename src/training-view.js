import {comparableSets, remainingSeconds, sessionSummary} from './workout.js';
import {escape, decimalText, longDate, number, setLabel} from './view.js';

export function clockLabel(seconds) {
  return String(Math.floor(seconds / 60)).padStart(2, '0') + ':' + String(seconds % 60).padStart(2, '0');
}

export function startCard({date, draft, finished, planned, next}) {
  if (draft) return `<div class="training-callout"><p>Тренировка от ${longDate(draft.date)}</p><h2>${escape(draft.name)}</h2>
    <a class="soft-button diary-submit primary-action" href="#workout">Продолжить</a></div>`;
  if (finished) return `<div class="training-callout"><p>Тренировка завершена</p><h2>${escape(finished.name)}</h2>
    <button class="soft-button diary-submit primary-action" type="button" data-action="show-session" data-value="${finished.id}">Посмотреть итог</button></div>`;
  if (planned) return `<div class="training-callout"><h2>${escape(planned.name)}</h2>
    <button class="soft-button diary-submit primary-action" type="button" data-action="start-session" data-value="${date}">Начать тренировку</button></div>`;
  return `<div class="training-callout rest-callout"><h2>День отдыха</h2>
    ${next ? `<p>Ближайшая · ${longDate(next.date)}</p><strong>${escape(next.template.name)}</strong>` : ''}</div>`;
}

function setRow(set, index, former) {
  const label = 'Подход ' + (index + 1);
  return `<div class="set-row ${set.done ? 'set-done' : ''}" data-set="${set.id}">
    <div class="set-caption"><strong>${label}</strong>
      <small>${former ? `Прошлый · ${setLabel(former)}` : 'Прошлый подход —'}</small></div>
    <label><span>Вес, кг</span><input aria-label="${label}, рабочий вес" data-field-set="kg" data-focus="${set.id}-kg" inputmode="decimal"
      value="${decimalText(set.kg)}" placeholder="—"></label>
    <label><span>Повторы</span><input aria-label="${label}, повторы" data-field-set="reps" data-focus="${set.id}-reps" inputmode="numeric"
      value="${set.reps ?? ''}" placeholder="—"></label>
    <button class="soft-button set-toggle" type="button" data-action="toggle-set" data-focus="${set.id}-done" aria-pressed="${set.done}">${set.done ? 'Готово ✓' : 'Выполнить'}</button>
    ${former ? '<button class="soft-button copy-set" type="button" data-action="copy-set">Скопировать прошлый</button>' : ''}
  </div>`;
}

export function workoutPage(journal, session) {
  if (session.finishedAt !== null) {
    const {count, volume, records} = sessionSummary(journal, session);
    return `<section class="panel stage-panel workout-result">
      <p class="muted">${longDate(session.date)} · тренировка завершена</p><h2>${escape(session.name)}</h2>
      <div class="stage-facts"><span><strong>${count}</strong> подходов</span><span><strong>${number(volume)} кг</strong> объём</span></div>
      <h3>Личные рекорды</h3>
      ${records.length ? `<ul class="plain-list">${records.map((set) => `<li><strong>${escape(set.name)}</strong><span>${setLabel(set)}</span></li>`).join('')}</ul>` :
        '<p class="empty-note">Новых рекордов за тренировку нет.</p>'}
      <h3>Подходы</h3>
      ${session.exercises.map(({name, sets}) => {
        const done = sets.filter((set) => set.done);
        return done.length ? `<p><strong>${escape(name)}</strong> · ${done.map(setLabel).join(', ')}</p>` : '';
      }).join('')}
      <a class="soft-button diary-submit" href="#progress">Открыть прогресс</a>
    </section>`;
  }
  return `<section class="panel stage-panel workout-head">
    <p class="muted">${longDate(session.date)} · тренировка</p><h2>${escape(session.name)}</h2>
  </section>
  <div class="panel rest-timer" aria-label="Таймер отдыха">
    <div><small>Отдых</small><strong id="rest-clock">${session.restUntil === null ? '—' : clockLabel(remainingSeconds(session.restUntil))}</strong></div>
    <div class="entry-actions"><button class="soft-button" type="button" data-action="start-rest">Запустить ${session.restSeconds} с</button>
    <button class="soft-button" type="button" data-action="stop-rest">Сбросить</button></div>
    <p id="draft-status" class="draft-status" role="status">Черновик сохранён на устройстве</p>
  </div>
  <div class="workout-exercises">${session.exercises.map((exercise) => {
    const prior = comparableSets(journal, session, exercise.name);
    return `<section class="panel stage-panel exercise-panel" data-exercise="${exercise.id}">
      <h3>${escape(exercise.name)}</h3>
      ${exercise.sets.map((set, index) => setRow(set, index, prior[index] ?? prior.at(-1))).join('')}
      <button class="soft-button" type="button" data-action="add-set" data-focus="add-${exercise.id}">Добавить подход</button>
      <details class="entry-details"><summary>Заменить упражнение</summary>
        <form class="inline-editor" data-form="replace-exercise"><label>Новое упражнение<input name="name" required maxlength="80"></label>
          <button type="submit" class="soft-button">Заменить</button></form>
      </details>
    </section>`;
  }).join('')}</div>
  <div class="workout-finish">
    <button type="button" class="soft-button diary-submit primary-action" data-action="finish-session">Завершить тренировку</button>
  </div>`;
}

function templateCard(template, index) {
  const suffix = String(index);
  const text = template.exercises.map(({name, sets}) => `${name} | ${sets}`).join('\n');
  return `<section class="panel stage-panel template-card">
    <h3>${index === 'opening' ? 'Первая тренировка' : 'Тренировка ' + (index + 1)}</h3>
    <label>Название<input name="title-${suffix}" value="${escape(template.name)}" required maxlength="80"></label>
    <label>Упражнения и подходы<textarea name="exercises-${suffix}" rows="5" required>${escape(text)}</textarea></label>
    ${index === 'opening'
      ? '<button class="soft-button" type="button" data-action="remove-opening">Убрать отдельную первую тренировку</button>'
      : `<div class="entry-actions"><button class="soft-button" type="button" data-action="move-template" data-value="${index}" data-direction="-1">Выше</button>
      <button class="soft-button" type="button" data-action="move-template" data-value="${index}" data-direction="1">Ниже</button>
      <button class="soft-button" type="button" data-action="remove-template" data-value="${index}">Убрать</button></div>`}
  </section>`;
}

export function programPage(program) {
  return `<section class="panel stage-panel">
    <h2>Обмен программой</h2><p class="muted">Файл программы содержит упражнения, порядок и настройки подходов.</p>
    <div class="entry-actions">
      <button type="button" class="soft-button" data-action="export-program">Скачать шаблон</button>
      <label class="soft-button import-button">Импортировать шаблон<input type="file" data-import="program" accept=".json,application/json"></label>
    </div>
  </section>
  <form class="program-form" data-form="program">
    <section class="panel stage-panel">
      <div class="entry-fields">
        <label>Начало цикла<input name="start" type="date" value="${program.startDate}" required></label>
        <label>Интервал, дней<input name="interval" type="number" min="1" max="14" value="${program.interval}" required></label>
        <label>Отдых, сек<input name="rest" type="number" min="15" max="900" value="${program.restSeconds}" required></label>
      </div>
      <p class="muted">Впиши каждое упражнение на новой строке. Число после вертикальной черты задаёт количество подходов.</p>
    </section>
    ${program.opening ? templateCard(program.opening, 'opening') : '<button type="button" class="soft-button" data-action="add-opening">Добавить отдельную первую тренировку</button>'}
    ${program.workouts.map(templateCard).join('')}
    <div class="entry-actions"><button class="soft-button" type="button" data-action="add-template">Добавить тренировку</button>
    <button class="soft-button diary-submit" type="submit">Сохранить программу</button></div>
  </form>`;
}

export function readProgramForm(form, current) {
  const data = new FormData(form);
  function card(index) {
    return {
      name: data.get('title-' + index),
      exercises: data.get('exercises-' + index).split('\n').filter((line) => line.trim()).map((line) => {
        const [name, raw] = line.split('|');
        return {name: name.trim(), sets: raw === undefined ? 2 : Number(raw.trim())};
      }),
    };
  }
  return {
    startDate: data.get('start'), interval: Number(data.get('interval')), restSeconds: Number(data.get('rest')),
    opening: current.opening ? card('opening') : null, workouts: current.workouts.map((_, index) => card(index)),
  };
}
