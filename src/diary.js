import {FIRST_DAY, LAST_DAY} from './calendar.js';
import {cleanFood, cleanLift, liftProgress, NUTRIENTS, recentEntries, sumNutrition} from './logs.js';
import {PRODUCTS} from './products.js';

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

function productOptions(days) {
  const recent = recentEntries(days, 'foods', 8);
  const recentNames = new Set(recent.map(({name}) => name));
  const options = (items) => items.map((item) => `<option value="${escape(item.name)}"
    ${NUTRIENTS.map(({key}) => `data-${key}="${item[key]}"`).join(' ')}>${escape(item.name)}</option>`).join('');
  return `<option value="">Свой продукт по этикетке</option>
    ${recent.length ? `<optgroup label="Недавние">${options(recent)}</optgroup>` : ''}
    <optgroup label="Справочник">${options(PRODUCTS.filter(({name}) => !recentNames.has(name)))}</optgroup>`;
}

export function applyProduct(form, option) {
  if (!option.value) return;
  form.elements.name.value = option.value;
  for (const {key} of NUTRIENTS) form.elements[key].value = option.dataset[key].replace('.', ',');
}

export function refreshPortion(form) {
  const values = new FormData(form);
  if (!values.get('name')?.trim()) values.set('name', 'Продукт');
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
  return `<div class="diary-toolbar">${dateControl(date)}</div>
  <div class="diary-grid">
    <section class="panel diary-panel">
      <h2>${item.id ? 'Изменить продукт' : 'Добавить продукт'}</h2>
      <form class="diary-form" data-form="food">
        <label><span>Быстрый выбор</span><select data-product-preset>${productOptions(days)}</select></label>
        <div class="fields-name">
          <label><span>Продукт</span><input name="name" data-focus="food-name" required maxlength="80"
            placeholder="Например, йогурт" value="${escape(item.name)}"></label>
          ${decimalInput('grams', item.grams, 'Порция, г', 'food-grams')}
        </div>
        <fieldset><legend>КБЖУ на 100 г</legend><div class="nutrient-inputs">
          ${NUTRIENTS.map(({key,label,unit}) => decimalInput(key, item[key], `${label}, ${unit}`, `food-${key}`)).join('')}
        </div></fieldset>
        <output aria-label="КБЖУ порции"></output>
        <div class="entry-actions">
          <button class="soft-button diary-submit" type="submit">${item.id ? 'Сохранить продукт' : 'Добавить порцию'}</button>
          ${item.id ? '<button class="soft-button" type="button" data-action="cancel-log">Отмена</button>' : ''}
        </div>
      </form>
      <p class="diary-note">Для своего продукта возьми КБЖУ с упаковки. В справочнике указаны средние значения. <a href="https://fdc.nal.usda.gov/" rel="noopener" target="_blank">USDA</a></p>
    </section>
    <section class="panel diary-panel">
      <h2>КБЖУ за день</h2>
      ${fuelValues(sumNutrition(foods))}
      ${foods.length ? `<ul class="entry-list" aria-label="Порции за день">${foods.map((entry) => `<li>
        <div><strong>${escape(entry.name)}</strong><small>${number(entry.grams)} г · ${number(sumNutrition([entry]).kcal)} ккал</small></div>
        ${entryActions('foods', entry.id)}
      </li>`).join('')}</ul>` : '<p class="empty-note">Добавь первую порцию, чтобы посчитать КБЖУ за день.</p>'}
    </section>
  </div>`;
}

export function progressPage(days, date, editing, period, dateLabel) {
  const lifts = days[date]?.lifts ?? [];
  const item = lifts.find(({id}) => id === editing) ?? {};
  const history = liftProgress(days, date, period);
  const recent = recentEntries(days, 'lifts', 12);
  return `<div class="diary-toolbar">${dateControl(date)}</div>
  <div class="diary-grid">
    <section class="panel diary-panel">
      <h2>${item.id ? 'Изменить подход' : 'Рабочие веса'}</h2>
      <form class="diary-form" data-form="lift">
        <label><span>Упражнение</span><input name="name" list="recent-lifts" data-focus="lift-name" required maxlength="80"
          placeholder="Например, жим гантелей" value="${escape(item.name)}"></label>
        <datalist id="recent-lifts">${recent.map(({name}) => `<option value="${escape(name)}"></option>`).join('')}</datalist>
        <div class="nutrient-inputs lift-inputs">
          ${decimalInput('kg', item.kg, 'Рабочий вес, кг', 'lift-kg')}
          <label><span>Повторения</span><input name="reps" data-focus="lift-reps" type="number" inputmode="numeric"
            min="1" max="1000" placeholder="По желанию" value="${escape(item.reps)}"></label>
        </div>
        <div class="entry-actions">
          <button class="soft-button diary-submit" type="submit">${item.id ? 'Сохранить подход' : 'Записать подход'}</button>
          ${item.id ? '<button class="soft-button" type="button" data-action="cancel-log">Отмена</button>' : ''}
        </div>
      </form>
      ${lifts.length ? `<ul class="entry-list" aria-label="Подходы за день">${lifts.map((entry) => `<li>
        <div><strong>${escape(entry.name)}</strong><small>${number(entry.kg)} кг${entry.reps === null ? '' : ` × ${entry.reps}`}</small></div>
        ${entryActions('lifts', entry.id)}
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
