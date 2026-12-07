import {WEIGH_IN_DAY} from '../src/calendar.js?v=release3';
import {icon} from '../src/icons.js?v=release3';
import {DEFAULT_PROGRAM, nextWorkout, plannedWorkout} from '../src/program.js?v=release3';
import {readJournal} from '../src/storage.js?v=release3';

let program;
try { program = readJournal(localStorage).program; }
catch { program = DEFAULT_PROGRAM; }
const makeDate = (date) => new Date(date + 'T12:00:00Z');
const start = makeDate(program.startDate);
const next = nextWorkout(program.startDate, program);
const dateFormat = new Intl.DateTimeFormat('ru', {day: 'numeric', month: 'short', timeZone: 'UTC'});
const dayFormat = new Intl.DateTimeFormat('ru', {weekday: 'short', timeZone: 'UTC'});

document.querySelector('#preview-date').textContent = dayFormat.format(start) + ', ' + dateFormat.format(start);
document.querySelector('#preview-icon').innerHTML = icon('train');
document.querySelector('#preview-training').textContent = plannedWorkout(program.startDate, program).name;
document.querySelector('#preview-extra').hidden = true;
document.querySelector('#preview-next-date').textContent = 'Следующая · ' + dateFormat.format(makeDate(next.date));
document.querySelector('#preview-next-training').textContent = next.template.name;
document.querySelector('#preview-next-extra').hidden = true;
document.querySelector('.widget-preview-note').textContent = start.getUTCDate() === WEIGH_IN_DAY ? 'Контроль веса' : 'Открыть календарь';

const copy = document.querySelector('#copy-code');
const status = document.querySelector('#copy-status');
const manual = document.querySelector('#script-code');
const download = document.querySelector('#download-script');

try {
  const response = await fetch(new URL('./scriptable.txt', import.meta.url));
  if (!response.ok) throw new Error('Script unavailable');
  const template = await response.text();
  const marker = '/* calendar data */ null';
  if (!template.includes(marker)) throw new Error('Script configuration missing');
  const script = template.replace(marker, () => JSON.stringify({
    site: new URL('../', import.meta.url).href,
    firstDay: program.startDate,
    ongoing: true,
    interval: program.interval,
    openingTraining: program.opening ? {main: program.opening.name, extra: ''} : null,
    trainings: program.workouts.map(({name}) => ({main: name, extra: ''})),
    weighInDay: WEIGH_IN_DAY,
  }));
  download.href = URL.createObjectURL(new Blob([script], {type: 'text/javascript;charset=utf-8'}));
  download.hidden = false;
  copy.disabled = false;
  copy.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(script);
      status.textContent = 'Код скопирован. Вставь его в Scriptable.';
    } catch {
      manual.value = script;
      manual.hidden = false;
      manual.focus();
      manual.select();
      status.textContent = 'Скопируй выделенный код и вставь его в Scriptable.';
    }
  });
} catch {
  status.textContent = 'Не удалось загрузить код. Обнови страницу.';
}
