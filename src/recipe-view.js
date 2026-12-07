import {FOOD} from './calendar.js?v=release3';
import {fuelValues} from './diary.js?v=release3';
import {NUTRIENTS, sumNutrition} from './logs.js?v=release3';
import {quickProducts} from './quick.js?v=release3';
import {recipeNutrition, recipePortion} from './recipes.js?v=release3';
import {decimal, decimalText, escape, number} from './view.js?v=release3';

export function ingredientProducts(journal, query) {
  return quickProducts(journal.days, query, journal.favorites).map((food, index) =>
    `<button class="soft-button" type="button" data-action="pick-ingredient" data-value="${index}">${escape(food.name)}</button>`).join('')
    || '<p class="empty-note">Совпадений нет. Можно взять значения с этикетки.</p>';
}

const gramField = (name, value, label) =>
  `<label>${escape(label)}<input name="${name}" inputmode="decimal" maxlength="12" value="${decimalText(Number.isFinite(value) ? value : null)}"></label>`;

function recipeEditor(journal, recipe) {
  return `<div class="recipe-editor">
    <form class="diary-form" data-form="recipe">
      <div class="entry-fields"><label>Название блюда<input name="recipe-name" maxlength="80" required value="${escape(recipe.name)}"></label>
      ${gramField('yield', recipe.yieldGrams, 'Вес готового блюда, г')}</div>
      <h3>Ингредиенты</h3>
      ${recipe.ingredients.length ? `<div class="recipe-ingredients">${recipe.ingredients.map((item, index) =>
        `<div class="entry-fields">${gramField('ingredient-' + index, item.grams, item.name + ', г')}
          <button type="button" class="soft-button" data-action="remove-ingredient" data-value="${index}" aria-label="Убрать ${escape(item.name)}">Убрать</button></div>`).join('')}</div>` :
        '<p class="muted">Добавь продукты и их вес до приготовления.</p>'}
      <output data-recipe-total aria-label="КБЖУ всего блюда"></output>
      <div class="entry-actions"><button type="submit" class="soft-button diary-submit">Сохранить рецепт</button>
      <button type="button" class="soft-button" data-action="cancel-recipe-edit">Отмена</button></div>
    </form>
    <form class="diary-form ingredient-editor" data-form="ingredient" novalidate>
      <label>Найти ингредиент<input type="search" data-ingredient-query placeholder="Поиск по продуктам" autocomplete="off"></label>
      <div class="entry-actions ingredient-results" data-ingredient-results>${ingredientProducts(journal, '')}</div>
      <p class="selected-ingredient muted" data-selected-ingredient>Выбери продукт или введи его с этикетки</p>
      <details class="entry-details" data-ingredient-label><summary>Свой ингредиент по этикетке</summary>
        <label>Название продукта<input name="name" maxlength="80"></label>
        <fieldset><legend>КБЖУ на 100 г</legend><div class="nutrient-inputs">${NUTRIENTS.map(({key, label, unit}) =>
          gramField(key, null, label + ', ' + unit)).join('')}</div></fieldset></details>
      <div class="entry-fields">${gramField('grams', null, 'Вес ингредиента, г')}
        <button type="submit" class="soft-button">Добавить ингредиент</button></div>
    </form>
  </div>`;
}

export function previewRecipe(form, baseIngredients) {
  const values = new FormData(form);
  const ingredients = baseIngredients.map((food, index) => ({...food, grams: decimal(values.get('ingredient-' + index))}));
  const output = form.querySelector('[data-recipe-total]');
  output.innerHTML = ingredients.length && ingredients.every(({grams}) => grams > 0 && grams <= 100000)
    ? '<p class="muted">КБЖУ всего блюда</p>' + fuelValues(sumNutrition(ingredients)) : '';
}

export function previewRecipePortion(form, recipe) {
  const portion = recipePortion(recipe, decimal(form.elements.grams.value), form.elements.meal.value, 'preview');
  form.querySelector('output').innerHTML = portion
    ? fuelValues(sumNutrition([portion])) : '';
}

export function recipePanel(journal, draft, selected, meal) {
  const active = journal.recipes.find(({id}) => id === selected);
  const list = journal.recipes.map((recipe) => `<button class="soft-button" type="button" data-action="choose-recipe"
    data-value="${recipe.id}" aria-pressed="${recipe.id === selected}">${escape(recipe.name)}</button>`).join('');
  return `<section class="panel stage-panel recipe-panel"><div class="stage-section-head"><h2>Домашние блюда</h2>
      <button type="button" class="soft-button" data-action="new-recipe">Новый рецепт</button></div>
    ${list ? `<div class="entry-actions">${list}</div>` : ''}
    ${active && !draft ? `<div class="recipe-portion">
      <h3>${escape(active.name)}</h3>
      <details class="entry-details"><summary>КБЖУ всего блюда · ${number(active.yieldGrams)} г</summary>
        ${fuelValues(recipeNutrition(active).totals)}</details>
      <form class="diary-form" data-form="recipe-portion" data-value="${active.id}">
        <div class="entry-fields">${gramField('grams', null, 'Порция, г')}
          <label>Приём пищи<select name="meal">${FOOD.map(({key, name}) => `<option value="${key}" ${key === meal ? 'selected' : ''}>${name}</option>`).join('')}</select></label></div>
        <output aria-label="КБЖУ порции"></output>
        <div class="entry-actions"><button class="soft-button diary-submit" type="submit">Записать порцию блюда</button>
          <button class="soft-button" type="button" data-action="edit-recipe" data-value="${active.id}">Изменить рецепт</button></div>
      </form></div>` : ''}
    ${draft ? recipeEditor(journal, draft) : ''}
  </section>`;
}
