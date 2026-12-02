import {addDays, EMPTY_DAY, FIRST_DAY, foodCounts, LAST_DAY, SLEEP_GOAL} from './calendar.js';

export function statistics(days, today) {
  const meals = [];
  const weights = [];
  let fullMeals = 0;
  let sleepCount = 0;
  let enoughSleep = 0;
  let sleepMinutes = 0;

  for (let date = FIRST_DAY; date <= LAST_DAY; date = addDays(date, 1)) {
    const day = days[date] ?? EMPTY_DAY;
    const {main, snacks, total} = foodCounts(day);
    if (date <= today || total > 0) {
      meals.push({date, main, snacks});
      if (main === 4) fullMeals++;
    }
    if (Number.isInteger(day.sleep)) {
      sleepCount++;
      sleepMinutes += day.sleep;
      if (day.sleep >= SLEEP_GOAL) enoughSleep++;
    }
    if (typeof day.weight === 'number') weights.push({date, value: day.weight});
  }

  return {
    meals, weights, fullMeals, sleepCount, enoughSleep,
    averageSleep: sleepCount ? Math.round(sleepMinutes / sleepCount) : null,
  };
}
