import {FOOD} from './calendar.js?v=stage1';
import {cleanFood, cleanLift, NUTRIENTS, sumNutrition} from './logs.js?v=stage1';
import {foodKey, quickProducts} from './quick.js?v=stage1';
import {dateActions, decimal, escape, number} from './view.js';

export function foodFromForm(values, id) {
  return cleanFood({
    id, name: values.get('name'), grams: decimal(values.get('grams')), meal: values.get('meal'),
    ...Object.fromEntries(NUTRIENTS.map(({key}) => [key, decimal(values.get(key))])),
  });
}

export function liftFromForm(values, id) {
  return cleanLift({
    id, name: values.get('name'), kg: decimal(values.get('kg')),
    reps: values.get('reps')?.trim() ? decimal(values.get('reps')) : null,
  });
}

export function fuelValues(values, goals = {}) {
  return `<dl class="fuel-grid">${NUTRIENTS.map(({key,label,unit}) =>
    `<div class="fuel-${key}"><dt>${label}</dt><dd>${number(values[key])} <small>${unit}</small></dd>${goals[key] ? `<small class="goal-value">Цель · ${number(goals[key])} ${unit}</small>` : ''}</div>`).join('')}</dl>`;
}

export function productCards(days, query = '', favorites = []) {
  const choices = quickProducts(days, query, favorites);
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
  `<label><span>${escape(label)}</span><input name="${name}" data-focus="${focus}" type="text" inputmode="decimal"
    required maxlength="12" value="${escape(String(value ?? '').replace('.', ','))}"></label>`;

function entryActions(field, id, favorite) {
  return `<div class="entry-actions">
    <button class="soft-button" type="button" data-action="favorite-food" data-value="${id}" aria-pressed="${favorite}">${favorite ? '★ В избранном' : '☆ В избранное'}</button>
    <button class="soft-button" type="button" data-action="edit-log" data-log="${field}" data-value="${id}" data-focus="edit-${id}">Изменить</button>
    <button class="soft-button remove-entry" type="button" data-action="delete-log" data-log="${field}" data-value="${id}">Удалить</button>
  </div>`;
}

const meals = new Map(FOOD.map(({key,name}) => [key,name]));
const mealChoices = (active) => FOOD.map(({key, name}) => `<option value="${key}" ${key === active ? 'selected' : ''}>${name}</option>`).join('');

function savedMeals(templates, selected) {
  const template = templates.find(({id}) => id === selected);
  return `<section class="panel stage-panel saved-meals">
    <h2>Сохранённые приёмы пищи</h2>
    ${templates.length ? `<div class="entry-actions">
      ${templates.map((item) => `<button class="soft-button" type="button" data-action="choose-meal" data-value="${item.id}" aria-pressed="${item.id === selected}">${escape(item.name)}</button>`).join('')}
    </div>` : '<p class="muted">Сохрани приём пищи из дневника, чтобы повторять его.</p>'}
    ${template ? `<form class="diary-form" data-form="repeat-meal" data-value="${template.id}">
      <label>Приём пищи<select name="meal">${mealChoices(template.meal)}</select></label>
      <div class="meal-portions">${template.foods.map(({name, grams}, index) =>
        decimalInput('portion-' + index, grams, name + ', г', 'portion-' + index)).join('')}</div>
      <div class="entry-actions"><button class="soft-button diary-submit" type="submit">Записать этот приём</button>
        <button class="soft-button" type="button" data-action="cancel-meal">Отмена</button></div>
    </form>` : ''}
  </section>`;
}

function foodGroups(day, favorites) {
  const foods = day.foods ?? [];
  const favoriteKeys = new Set(favorites.map(foodKey));
  const groups = [...meals, ['', 'Без категории']];
  return groups.map(([key, name]) => {
    const rows = foods.filter((food) => (food.meal ?? '') === key);
    const legacy = key && day[key] === true;
    if (!rows.length && !legacy) return '';
    return `<section class="meal-group">
      <h3>${name}</h3>
      ${legacy ? '<p class="muted">Старая отметка · КБЖУ неизвестны</p>' : ''}
      ${rows.length ? `<ul class="entry-list" aria-label="${name}">${rows.map((entry) => `<li>
        <div><strong>${escape(entry.name)}</strong><small>${number(entry.grams)} г · ${number(sumNutrition([entry]).kcal)} ккал</small></div>
        ${entryActions('foods', entry.id, favoriteKeys.has(foodKey(entry)))}
      </li>`).join('')}</ul>` : ''}
      ${rows.length && key ? `<details class="entry-details"><summary>Сохранить ${name.toLowerCase()}</summary>
        <form class="inline-editor" data-form="save-meal" data-value="${key}">
          <label>Название шаблона<input name="name" value="${name}" required maxlength="80"></label>
          <button type="submit" class="soft-button">Сохранить приём</button>
        </form></details>` : ''}
    </section>`;
  }).join('') || '<p class="empty-note">Пока нет записей</p>';
}

export function nutritionPage(days, date, editing, options = {}) {
  const {favorites = [], meals: templates = [], goals = {}, draftMeal = null, defaultMeal = 'breakfast'} = options;
  const day = days[date] ?? {};
  const foods = day.foods ?? [];
  const legacy = FOOD.some(({key}) => day[key]);
  const item = foods.find(({id}) => id === editing) ?? {};
  return `<section class="panel nutrition-overview">
    <div><h2>КБЖУ за день</h2>${dateActions(date)}</div>
    ${foods.length ? fuelValues(sumNutrition(foods), goals) : `<p class="empty-note">${legacy ? 'Есть старые отметки без КБЖУ' : 'Пока нет записей'}</p>`}
  </section>
  ${templates.length ? savedMeals(templates, draftMeal) : ''}
  <div class="diary-grid fast-diary">
    <section class="panel diary-panel">
      <h2>${item.id ? 'Изменить порцию' : 'Записать продукт'}</h2>
      <form class="diary-form" data-form="food" novalidate>
        ${item.id ? '' : `<label class="food-search"><span>Найти продукт</span>
          <input type="search" data-food-query data-focus="food-query" placeholder="Например, рис или йогурт" autocomplete="off"></label>
          <div class="quick-products" data-product-results>${productCards(days, '', favorites)}</div>`}
        <label><span>Приём пищи</span><select name="meal" data-focus="food-meal">${item.id && !item.meal ? '<option value="" selected>Без категории</option>' : ''}${mealChoices(item.id ? item.meal : defaultMeal)}</select></label>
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
      ${foodGroups(days[date] ?? {}, favorites)}
    </section>
  </div>
  <details class="panel stage-panel entry-details nutrition-goals"><summary>Дневные цели КБЖУ</summary>
    <form class="diary-form" data-form="goals">
      <div class="nutrient-inputs">${NUTRIENTS.map(({key,label,unit}) =>
        `<label><span>${label}, ${unit}</span><input name="${key}" inputmode="decimal" value="${escape(goals[key])}"></label>`).join('')}</div>
      <p class="muted">Заполняй только те цели, которые хочешь отслеживать.</p>
      <button class="soft-button" type="submit">Сохранить цели</button>
    </form>
  </details>`;
}
