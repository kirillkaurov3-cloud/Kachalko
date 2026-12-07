import {cleanFood, NUTRIENTS, sumNutrition} from './logs.js?v=release3';
import {cleanName} from './program.js?v=release3';
import {validId} from './workout.js?v=release3';

export function recipeNutrition(recipe) {
  const totals = sumNutrition(recipe.ingredients);
  const density = Object.fromEntries(NUTRIENTS.map(({key}) => [key, totals[key] * 100 / recipe.yieldGrams]));
  return {totals, density};
}

export function cleanRecipe(value) {
  const name = cleanName(value?.name);
  if (!name || !validId(value.id) || !Number.isFinite(value.yieldGrams) || value.yieldGrams < 0.01 || value.yieldGrams > 100000 ||
      !Array.isArray(value.ingredients) || !value.ingredients.length || value.ingredients.length > 50) return null;
  const ingredients = value.ingredients.map(cleanFood);
  if (!ingredients.every(Boolean)) return null;
  const recipe = {id: value.id, name, yieldGrams: value.yieldGrams, ingredients};
  const {density} = recipeNutrition(recipe);
  return NUTRIENTS.every(({key, max}) => density[key] <= max) ? recipe : null;
}

export function recipePortion(recipe, grams, meal, id) {
  if (!recipe || grams > recipe.yieldGrams) return null;
  const {density} = recipeNutrition(recipe);
  return cleanFood({id, name: recipe.name, grams, ...density, meal});
}
