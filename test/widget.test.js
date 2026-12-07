import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import {runInNewContext} from 'node:vm';
import {DEFAULT_PROGRAM, plannedWorkout} from '../src/program.js';
import {addDays, FIRST_DAY, LAST_DAY, schedule, TRAININGS, WEIGH_IN_DAY} from '../src/calendar.js';

const site = 'https://calendar.test/Kachalko/';
const template = await readFile(new URL('../widget/scriptable.txt', import.meta.url), 'utf8');
const source = template.replace('/* calendar data */ null', JSON.stringify({
  site, firstDay: FIRST_DAY, lastDay: LAST_DAY, openingTraining: schedule(FIRST_DAY).training, trainings: TRAININGS, weighInDay: WEIGH_IN_DAY,
}));

async function preview(date, widgetFamily, script = source) {
  const values = [];
  let widget;
  class Stack {
    addStack() { return new Stack(); }
    addText(value) { values.push(value); return {}; }
    addImage() { return {}; }
    addSpacer() {}
    setPadding() {}
    layoutVertically() {}
    topAlignContent() {}
    centerAlignContent() {}
  }
  class LocalDate extends Date {
    constructor(...args) { super(...(args.length ? args : [date + 'T12:00:00'])); }
  }
  const Style = class {};
  const font = () => ({});
  await runInNewContext('(async () => { ' + script + '\n})()', {
    Date: LocalDate,
    ListWidget: Stack,
    LinearGradient: Style,
    Color: Style,
    Point: Style,
    Size: Style,
    Font: {boldSystemFont: font, semiboldSystemFont: font, mediumSystemFont: font},
    SFSymbol: {named: () => ({image: {}})},
    Script: {setWidget: (value) => { widget = value; }, complete() {}},
    config: {runsInWidget: true, widgetFamily},
  });
  assert.equal(widget.url, site);
  assert.equal(widget.refreshAfterDate.getHours(), 0);
  assert.equal(widget.refreshAfterDate.getMinutes(), 1);
  return values;
}

test('small and medium widgets use the same workout and weighing dates as the calendar', async () => {
  for (const date of ['2026-12-04', '2026-12-05', '2026-12-06', '2026-12-08', '2026-12-12', '2027-01-04', '2027-03-08', LAST_DAY]) {
    const plan = schedule(date);
    const small = await preview(date, 'small');
    assert.equal(small.includes(plan.training ? 'Зал' : 'Отдых'), true);
    assert.equal(small.includes('Контроль веса'), plan.weighIn);
    if (plan.training) assert.equal(small.includes(plan.training.main), true);
    assert.deepEqual(small.filter((line) => line.startsWith('+ ')),
      plan.training?.extra ? ['+ ' + plan.training.extra.toLowerCase()] : []);
    const next = schedule(addDays(date, plan.training ? 2 : 1))?.training;
    const medium = await preview(date, 'medium');
    assert.equal(medium.some(line => line.startsWith('Следующая · ')), Boolean(next));
    if (next) assert.equal(medium.includes(next.main), true);
  }
  assert.equal((await preview(addDays(FIRST_DAY, -1), 'small')).includes('Скоро старт'), true);
  assert.equal((await preview(addDays(LAST_DAY, 1), 'small')).includes('Финиш'), true);
});

test('updated widgets follow the editable continuing plan after June 2027', async () => {
  const program = {...DEFAULT_PROGRAM, interval: 3, opening: null};
  const script = template.replace('/* calendar data */ null', JSON.stringify({
    site, firstDay: program.startDate, ongoing: true, interval: program.interval,
    trainings: program.workouts.map(({name}) => ({main: name, extra: ''})), weighInDay: WEIGH_IN_DAY,
  }));
  for (const date of ['2026-12-04', '2027-07-04', '2027-07-05', '2027-07-06']) {
    const view = await preview(date, 'medium', script);
    const plan = plannedWorkout(date, program);
    assert.ok(view.includes(plan?.name ?? 'Отдых'));
    assert.ok(view.some((line) => line.startsWith('Следующая · ')));
    assert.equal(view.includes('Контроль веса'), date.endsWith('-04'));
  }
});
