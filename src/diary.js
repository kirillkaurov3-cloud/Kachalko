import {FIRST_DAY, LAST_DAY} from './calendar.js';
import {cleanFood, cleanLift, liftProgress, NUTRIENTS, sumNutrition} from './logs.js';
import {exerciseChoices, lastLift, quickProducts} from './quick.js';

const numberFormat = new Intl.NumberFormat('ru-RU', {maximumFractionDigits: 2});
const number = (value) => numberFormat.format(value);
const characters = {'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'};
const escape = (value) => String(value ?? '').replace(/[&<>"']/g, (char) => characters[char]);

function decimal(value) {
  const cleaned = value?.trim() ?? '';
  return /^\d+(?:[.,]\d+)?$/.test(cleaned) ? Number(cleaned.replace(',', '.')) : NaN;
}

export function foodFromForm(values, id) {
  return cleanFood({
    id, name: values.get('name'), grams: decimal(values.get('grams')),
    ...Object.fromEntries(NUTRIENTS.map(({key}) => [key, decimal(values.get(key))])),
  });
}

export function liftFromForm(values, id) {
  return cleanLift({
    id, name: values.get('name'), kg: decimal(values.get('kg')),
    reps: values.get('reps')?.trim() ? decimal(values.get('reps')) : null,
  });
}

function dateControl(date) {
  return `<label class="diary-date"><span>Дата записи</span>
    <input type="date" data-diary-date data-focus="diary-date" min="${FIRST_DAY}" max="${LAST_DAY}" value="${date}">
  </label>`;
}

function fuelValues(values) {
  return `<dl class="fuel-grid">${NUTRIENTS.map(({key,label,unit}) =>
    `<div class="fuel-${key}"><dt>${label}</dt><dd>${number(values[key])} <small>${unit}</small></dd></div>`).join('')}</dl>`;
}

export function productCards(days, query = '') {
  const choices = quickProducts(days, query);
  return choices.length ? choices.map((item, index) => `<div class="product-choice">
    <button class="pick-product" type="button" data-action="pick-food" data-value="${index}">
      <strong>${escape(item.name)}</strong><small>${number(item.kcal)} ккал / 100 г</small>
    </button>
    ${item.grams ? `<button class="repeat-product" type="button" data-action="repeat-food" data-value="${index}"
      aria-label="Повторить ${escape(item.name)}, ${number(item.grams)} г">Повторить · ${number(item.grams)} г</button>` : ''}
  </div>`).join('') : '<p class="empty-note">В справочнике нет совпадений. Можно добавить продукт с этикетки.</p>';
}

function selectedFood(name) {
  return name ? `<span>Выбран продукт</span><strong>${escape(name)}</strong>` : '<span>Выбери продукт или добавь свой с этикетки</span>';
}

export function applyProduct(form, product) {
  form.elements.name.value = product.name;
  form.elements.grams.value = product.grams ?? '';
  for (const {key} of NUTRIENTS) form.elements[key].value = String(product[key]).replace('.', ',');
  form.querySelector('[data-food-selected]').innerHTML = selectedFood(product.name);
  form.querySelector('[data-food-label]').open = false;
}

export function fillLift(form, name, previous, dateLabel) {
  form.elements.name.value = name;
  form.elements.kg.value = String(previous?.kg ?? '').replace('.', ',');
  form.elements.reps.value = previous?.reps ?? '';
  form.querySelector('[data-lift-last]').textContent = previous
    ? `Последний подход · ${dateLabel(previous.date)} · ${number(previous.kg)} кг${previous.reps === null ? '' : ` × ${previous.reps}`}`
    : '';
  for (const button of form.querySelectorAll('[data-action="pick-lift"]')) {
    button.setAttribute('aria-pressed', String(button.dataset.value === name));
  }
}

export function refreshPortion(form) {
  const values = new FormData(form);
  const name = values.get('name')?.trim();
  form.querySelector('[data-food-selected]').innerHTML = selectedFood(name);
  if (!name) values.set('name', 'Продукт');
  const food = foodFromForm(values, 'preview');
  const output = form.querySelector('output');
  if (!food) {
    output.textContent = '';
    return;
  }
  const totals = sumNutrition([food]);
  output.innerHTML = fuelValues(totals);
}

const decimalInput = (name, value, label, focus) =>
  `<label><span>${label}</span><input name="${name}" data-focus="${focus}" type="text" inputmode="decimal"
    required maxlength="12" value="${escape(String(value ?? '').replace('.', ','))}"></label>`;

function entryActions(field, id) {
  return `<div class="entry-actions">
    <button class="soft-button" type="button" data-action="edit-log" data-log="${field}" data-value="${id}" data-focus="edit-${id}">Изменить</button>
    <button class="soft-button remove-entry" type="button" data-action="delete-log" data-log="${field}" data-value="${id}">Удалить</button>
  </div>`;
}

export function nutritionPage(days, date, editing) {
  const foods = days[date]?.foods ?? [];
  const item = foods.find(({id}) => id === editing) ?? {};
  return `<section class="panel nutrition-overview">
    <div><h2>КБЖУ за день</h2>${dateControl(date)}</div>
    ${fuelValues(sumNutrition(foods))}
  </section>
  <div class="diary-grid fast-diary">
    <section class="panel diary-panel">
      <h2>${item.id ? 'Изменить порцию' : 'Записать продукт'}</h2>
      <form class="diary-form" data-form="food" novalidate>
        ${item.id ? '' : `<label class="food-search"><span>Найти продукт</span>
          <input type="search" data-food-query data-focus="food-query" placeholder="Например, рис или йогурт" autocomplete="off"></label>
          <div class="quick-products" data-product-results>${productCards(days)}</div>`}
        <details class="entry-details" data-food-label>
          <summary>${item.id ? 'Название и КБЖУ на 100 г' : 'Свой продукт по этикетке'}</summary>
          <label><span>Название продукта</span><input name="name" data-focus="food-name" maxlength="80"
            placeholder="Например, йогурт" value="${escape(item.name)}"></label>
          <fieldset><legend>КБЖУ на 100 г</legend><div class="nutrient-inputs">
            ${NUTRIENTS.map(({key,label,unit}) => decimalInput(key, item[key], `${label}, ${unit}`, `food-${key}`)).join('')}
          </div></fieldset>
        </details>
        <div class="result-entry">
          <div class="selected-food" data-food-selected>${selectedFood(item.name)}</div>
          <div class="portion-controls">
            ${decimalInput('grams', item.grams, 'Порция, г', 'food-grams')}
            <button class="soft-button diary-submit" type="submit">${item.id ? 'Сохранить' : 'Записать порцию'}</button>
          </div>
          <output aria-label="КБЖУ порции"></output>
        </div>
        ${item.id ? '<div><button class="soft-button" type="button" data-action="cancel-log">Отмена</button></div>' : ''}
      </form>
      <p class="diary-note">Выбирай продукт в том виде, в котором его взвесил. <a href="https://fdc.nal.usda.gov/" rel="noopener" target="_blank">Справочник USDA</a></p>
    </section>
    <section class="panel diary-panel">
      <h2>Порции за день</h2>
      ${foods.length ? `<ul class="entry-list" aria-label="Порции за день">${foods.map((entry) => `<li>
        <div><strong>${escape(entry.name)}</strong><small>${number(entry.grams)} г · ${number(sumNutrition([entry]).kcal)} ккал</small></div>
        ${entryActions('foods', entry.id)}
      </li>`).join('')}</ul>` : '<p class="empty-note">Добавь первую порцию, чтобы посчитать КБЖУ за день.</p>'}
    </section>
  </div>`;
}

export function progressPage(days, date, editing, period, dateLabel, selectedExercise) {
  const lifts = days[date]?.lifts ?? [];
  const item = lifts.find(({id}) => id === editing) ?? {};
  const history = liftProgress(days, date, period);
  const choices = exerciseChoices(days, date);
  const active = item.name ?? selectedExercise ?? choices[0];
  const previous = lastLift(days, date, active);
  const values = item.id ? item : previous ?? {};
  return `<div class="diary-toolbar">${dateControl(date)}</div>
  <div class="diary-grid">
    <section class="panel diary-panel">
      <h2>${item.id ? 'Изменить подход' : 'Рабочие веса'}</h2>
      <form class="diary-form" data-form="lift">
        ${item.id ? '' : `<div class="exercise-choices" aria-label="Упражнения">
          ${choices.map((name) => `<button class="soft-button" type="button" data-action="pick-lift" data-value="${escape(name)}" aria-pressed="${name === active}">${escape(name)}</button>`).join('')}
        </div>`}
        <div class="result-entry">
          <label><span>Упражнение</span><input name="name" data-focus="lift-name" required maxlength="80"
            placeholder="Название упражнения" value="${escape(active)}"></label>
          <p class="last-lift" data-lift-last>${previous ? `Последний подход · ${dateLabel(previous.date)} · ${number(previous.kg)} кг${previous.reps === null ? '' : ` × ${previous.reps}`}` : ''}</p>
          <div class="nutrient-inputs lift-inputs">
            ${decimalInput('kg', values.kg, 'Рабочий вес, кг', 'lift-kg')}
            <label><span>Повторения</span><input name="reps" data-focus="lift-reps" type="number" inputmode="numeric"
              min="1" max="1000" placeholder="По желанию" value="${escape(values.reps)}"></label>
          </div>
        </div>
        <div class="entry-actions">
          <button class="soft-button diary-submit" type="submit">${item.id ? 'Сохранить подход' : 'Записать подход'}</button>
          ${item.id ? '<button class="soft-button" type="button" data-action="cancel-log">Отмена</button>' : ''}
        </div>
      </form>
      ${lifts.length ? `<ul class="entry-list" aria-label="Подходы за день">${lifts.map((entry) => `<li>
        <div><strong>${escape(entry.name)}</strong><small>${number(entry.kg)} кг${entry.reps === null ? '' : ` × ${entry.reps}`}</small></div>
        <div class="entry-actions">
          <button class="soft-button" type="button" data-action="repeat-lift" data-value="${entry.id}">Повторить</button>
          ${entryActions('lifts', entry.id)}
        </div>
      </li>`).join('')}</ul>` : ''}
    </section>
    <section class="panel diary-panel">
      <div class="progress-toolbar"><h2>Динамика</h2>
        <div class="segmented" aria-label="Период прогресса">
          <button type="button" data-action="lift-period" data-value="week" data-focus="lift-week" aria-pressed="${period === 'week'}">Неделя</button>
          <button type="button" data-action="lift-period" data-value="month" data-focus="lift-month" aria-pressed="${period === 'month'}">Месяц</button>
        </div>
      </div>
      <p class="diary-note">${dateLabel(history.start)} — ${dateLabel(history.end)}</p>
      ${history.exercises.length ? `<div class="lift-history">${history.exercises.map(({name, best, change, history}) => `<details class="lift-result">
        <summary><span>${escape(name)}<small>Лучший вес · ${number(best)} кг</small></span>
          ${change === null ? '' : `<span class="lift-change">${change > 0 ? '+' : ''}${number(change)} кг</span>`}</summary>
        <ul>${history.map((entry) => `<li>${dateLabel(entry.date)} · ${number(entry.kg)} кг${entry.reps === null ? '' : ` × ${entry.reps}`}</li>`).join('')}</ul>
      </details>`).join('')}</div>
      <p class="diary-note">Разница показана относительно лучшего веса за предыдущий такой же период.</p>`
      : '<p class="empty-note">За этот период подходов пока нет.</p>'}
    </section>
  </div>`;
}
