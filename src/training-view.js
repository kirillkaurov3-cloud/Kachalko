import {comparableSet, exerciseKey, previousExercise, progressionAdvice, remainingSeconds, sessionSummary} from './workout.js?v=release3';
import {escape, decimalText, longDate, number, setLabel} from './view.js?v=release3';

export function clockLabel(seconds) {
  return String(Math.floor(seconds / 60)).padStart(2, '0') + ':' + String(seconds % 60).padStart(2, '0');
}

export function startCard({date, draft, finished, planned, next, meeting}) {
  if (draft) return `<div class="training-callout"><p>Тренировка от ${longDate(draft.date)}</p><h2>${escape(draft.name)}</h2>
    <a class="soft-button diary-submit primary-action" href="#workout" data-action="show-session" data-value="${draft.id}">Продолжить</a></div>`;
  if (finished) return `<div class="training-callout"><p>Тренировка завершена</p><h2>${escape(finished.name)}</h2>
    <button class="soft-button diary-submit primary-action" type="button" data-action="show-session" data-value="${finished.id}">Посмотреть итог</button></div>`;
  if (planned) return `<div class="training-callout"><h2>${escape(planned.name)}</h2>
    ${meeting ? `<p class="appointment-time">${escape(meeting.time)} · ${escape(meeting.zone)}${meeting.place ? ' · ' + escape(meeting.place) : ''}</p>` : ''}
    <button class="soft-button diary-submit primary-action" type="button" data-action="start-session" data-value="${date}">Начать тренировку</button></div>`;
  return `<div class="training-callout rest-callout"><h2>День отдыха</h2>
    ${next ? `<p>Ближайшая · ${longDate(next.date)}${next.meeting ? ' в ' + escape(next.meeting.time) : ''}</p>
      <strong>${escape(next.template.name)}</strong>
      <button class="quiet-link text-button" type="button" data-action="plan-day" data-value="${next.date}">Открыть план занятия</button>` : ''}</div>`;
}

function setRow(set, ordinal, former, isNext) {
  const label = (set.warmup ? 'Разминка ' : 'Подход ') + ordinal;
  return `<div class="set-row ${set.done ? 'set-done' : ''} ${isNext ? 'next-set' : ''}" data-set="${set.id}">
    <div class="set-caption"><strong>${label}</strong>
      <small><span class="set-next-label">Далее</span><span class="set-done-label">Выполнен ✓</span>
      <span class="set-previous-label">${former ? `Прошлый · ${setLabel(former)}` : ''}</span></small></div>
    <label><span>Вес, кг</span><input aria-label="${label}, вес" data-field-set="kg" data-focus="${set.id}-kg" inputmode="decimal"
      value="${decimalText(set.kg)}" placeholder="—"></label>
    <label><span>Повторы</span><input aria-label="${label}, повторы" data-field-set="reps" data-focus="${set.id}-reps" inputmode="numeric"
      value="${set.reps ?? ''}" placeholder="—"></label>
    <button class="soft-button set-toggle" type="button" data-action="toggle-set" data-focus="${set.id}-done" aria-pressed="${set.done}">${set.done ? 'Отменить' : 'Выполнить'}</button>
    <div class="set-options"><label class="warmup-check"><input type="checkbox" data-set-warmup data-focus="${set.id}-warmup" ${set.warmup ? 'checked' : ''}><span>Разминка</span></label>
    ${!set.done && former ? '<button class="soft-button copy-set" type="button" data-action="copy-set">Скопировать прошлый</button>' : ''}</div>
  </div>`;
}

function progressionPanel(rule, exercise, prior, controls = false) {
  const advice = progressionAdvice(rule, prior);
  const target = advice && (new Set(advice.targets).size === 1 ? number(advice.targets[0]) : advice.targets.map(number).join(' / '));
  if (!controls) return advice ? `<div class="progression-hint">
    <strong>${advice.increase ? 'Попробовать ' + target + ' кг' : 'Оставить ' + target + ' кг'}</strong>
    <p>${advice.increase
      ? 'Каждый запланированный рабочий подход достиг ' + rule.max + ' повторений. Следующий шаг · +' + number(rule.step) + ' кг.'
      : 'Прошлые повторы · ' + advice.reps.join(' / ') + '. Прибавка после ' + rule.max + ' повторений в каждом запланированном подходе.'}</p>
    ${advice.increase && exercise.sets.some((set) => !set.done && !set.warmup)
      ? '<button class="soft-button" type="button" data-action="apply-progression">Подставить ' + target + ' кг</button>' : ''}</div>` : '';
  return `<details class="entry-details"><summary>Подсказка прогрессии${rule ? ' · ' + rule.min + '–' + rule.max : ''}</summary>
      <form class="inline-editor" data-form="progression">
        <label>От повторов<input name="min" type="number" inputmode="numeric" min="1" max="1000" required value="${rule?.min ?? ''}"></label>
        <label>До повторов<input name="max" type="number" inputmode="numeric" min="1" max="1000" required value="${rule?.max ?? ''}"></label>
        <label>Шаг, кг<input name="step" inputmode="decimal" maxlength="12" required value="${decimalText(rule?.step)}"></label>
        <div class="entry-actions"><button type="submit" class="soft-button">Сохранить подсказку</button>
          ${rule ? '<button type="button" class="soft-button" data-action="clear-progression">Отключить</button>' : ''}</div>
      </form>
    </details>`;
}

export function workoutPage(journal, session, {editingSet, sharingSet} = {}) {
  if (session.finishedAt !== null) {
    const {count, warmups, volume, records} = sessionSummary(journal, session);
    return `<section class="panel stage-panel workout-result">
      <p class="muted">${longDate(session.date)} · тренировка завершена</p><h2>${escape(session.name)}</h2>
      <div class="stage-facts"><span><strong>${count}</strong> рабочих</span><span><strong>${warmups}</strong> разминочных</span><span><strong>${number(volume)} кг</strong> рабочий объём</span></div>
      <h3>Личные рекорды</h3>
      ${records.length ? `<ul class="plain-list record-rows">${records.map((set) => `<li><div><strong>${escape(set.name)}${set.variant ? ' · ' + escape(set.variant) : ''}</strong>
        <span>${setLabel(set)}</span></div>
        <button class="soft-button" type="button" data-action="share-record" data-value="${set.id}">Поделиться рекордом</button></li>`).join('')}</ul>` :
        '<p class="empty-note">Пока нет улучшений по сопоставимым подходам.</p>'}
      ${sharingSet && records.some(({id}) => id === sharingSet) ? recordCard(records.find(({id}) => id === sharingSet), session.date) : ''}
      <h3>Подходы</h3>
      ${session.exercises.map(({name, note, variant, sets, id}) => {
        const done = sets.filter((set) => set.done);
        if (!done.length && !note) return '';
        return `<section class="exercise-result"><h4>${escape(name)}${variant ? ' · ' + escape(variant) : ''}</h4>${note ? `<p class="muted">${escape(note)}</p>` : ''}
          <ul class="plain-list">${done.map((set) => `<li class="history-set">
            <div><span>${set.warmup ? 'Разминка' : 'Рабочий подход'}</span><strong>${setLabel(set)}</strong></div>
            <button type="button" class="soft-button" data-action="edit-history-set" data-value="${set.id}">Изменить подход</button>
            ${editingSet === set.id ? historyForm(set, id) : ''}
          </li>`).join('')}</ul></section>`;
      }).join('')}
      <a class="soft-button diary-submit" href="#progress">Открыть прогресс</a>
    </section>`;
  }
  const next = session.exercises.flatMap(({sets}) => sets).find((set) => !set.done);
  return `<section class="panel stage-panel workout-head">
    <p class="muted">${longDate(session.date)} · тренировка</p><h2>${escape(session.name)}</h2>
  </section>
  <div class="panel rest-timer" aria-label="Таймер отдыха">
    <div><small>Отдых</small><strong id="rest-clock">${session.restUntil === null ? '—' : clockLabel(remainingSeconds(session.restUntil))}</strong></div>
    <div class="entry-actions"><button class="soft-button" type="button" data-action="start-rest" aria-label="Запустить таймер на ${session.restSeconds} секунд">Старт</button>
    <button class="soft-button" type="button" data-action="extend-rest" aria-label="Добавить 30 секунд">+30 с</button>
    <button class="soft-button" type="button" data-action="stop-rest">Сбросить</button></div>
    <p id="draft-status" class="draft-status" role="status">Черновик сохранён на устройстве</p>
  </div>
  <div class="workout-exercises">${session.exercises.map((exercise) => {
    const prior = previousExercise(journal, session, exercise.name, exercise.variant);
    const rule = journal.progressions.find(({name}) => exerciseKey(name) === exerciseKey(exercise.name));
    let workIndex = 0;
    let warmupIndex = 0;
    return `<section class="panel stage-panel exercise-panel" data-exercise="${exercise.id}">
      <h3>${escape(exercise.name)}</h3>
      <div class="prior-sets"><small>Прошлые рабочие${prior ? ' · ' + longDate(prior.date) + (prior.sessionId ? '' : ' · тип неизвестен') : ''}</small>
        ${prior ? `<ul aria-label="Прошлые рабочие подходы">${prior.sets.map((set) => `<li>${setLabel(set)}</li>`).join('')}</ul>` :
          '<p class="muted">Пока нет записей</p>'}
        ${prior?.exercise?.note ? `<p class="muted">Прошлая заметка · ${escape(prior.exercise.note)}</p>` : ''}</div>
      ${progressionPanel(rule, exercise, prior)}
      ${exercise.sets.map((set) => setRow(set, set.warmup ? ++warmupIndex : ++workIndex,
        comparableSet(prior?.sets ?? [], exercise, set), set.id === next?.id)).join('')}
      <div class="entry-actions"><button class="soft-button" type="button" data-action="add-set" data-focus="add-${exercise.id}">Добавить подход</button>
        <button class="soft-button" type="button" data-action="add-warmup" data-focus="warmup-${exercise.id}">Добавить разминку</button></div>
      <label class="workout-note">Заметка<input type="text" data-workout-note maxlength="180" placeholder="Например, скамья на 30°" value="${escape(exercise.note)}"></label>
      <details class="entry-details" ${exercise.variant ? 'open' : ''}><summary>Вариант упражнения${exercise.variant ? ' · ' + escape(exercise.variant) : ''}</summary>
        <form class="inline-editor" data-form="exercise-variant">
          <label>Вариант<input name="variant" maxlength="80" placeholder="Например, наклонная скамья" value="${escape(exercise.variant)}"></label>
          <button type="submit" class="soft-button">Сохранить вариант</button>
        </form></details>
      ${progressionPanel(rule, exercise, prior, true)}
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

export function recordText(set, date) {
  return [set.name + (set.variant ? ' · ' + set.variant : ''), setLabel(set), date.split('-').reverse().join('.')].join('\n');
}

function recordCard(set, date) {
  return `<section class="plan-preview" aria-label="Карточка рекорда"><h3>Карточка рекорда</h3>
    <textarea data-record-text rows="3" aria-label="Текст карточки рекорда" readonly>${escape(recordText(set, date))}</textarea>
    <div class="entry-actions"><button type="button" class="soft-button diary-submit" data-action="copy-record" data-value="${set.id}">Скопировать рекорд</button>
      ${typeof navigator.share === 'function' ? `<button type="button" class="soft-button" data-action="send-record" data-value="${set.id}">Поделиться…</button>` : ''}
      <button type="button" class="soft-button" data-action="close-record">Закрыть</button></div></section>`;
}

function historyForm(set, exercise) {
  return `<form class="inline-editor" data-form="history-set" data-value="${set.id}" data-exercise-id="${exercise}">
    <label>Вес, кг<input name="kg" inputmode="decimal" value="${decimalText(set.kg)}" required></label>
    <label>Повторы<input name="reps" type="number" inputmode="numeric" min="1" max="1000" value="${set.reps}" required></label>
    <label class="warmup-check"><input type="checkbox" name="warmup" ${set.warmup ? 'checked' : ''}>Разминка</label>
    <div class="entry-actions"><button type="submit" class="soft-button diary-submit">Сохранить подход</button>
      <button class="soft-button" type="submit" name="intent" value="remove" formnovalidate>Удалить подход</button>
      <button type="button" class="soft-button" data-action="edit-history-set">Отмена</button></div>
  </form>`;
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
