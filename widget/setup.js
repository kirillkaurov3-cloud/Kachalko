import {addDays, FIRST_DAY, LAST_DAY, schedule, TRAININGS, WEIGH_IN_DAY} from '../src/calendar.js';
import {icon} from '../src/icons.js';

const first = new Date(FIRST_DAY + 'T12:00:00Z');
const next = new Date(addDays(FIRST_DAY, 2) + 'T12:00:00Z');
const dateFormat = new Intl.DateTimeFormat('ru', {day: 'numeric', month: 'short', timeZone: 'UTC'});
const dayFormat = new Intl.DateTimeFormat('ru', {weekday: 'short', timeZone: 'UTC'});
const firstTraining = schedule(FIRST_DAY).training;
const nextTraining = schedule(addDays(FIRST_DAY, 2)).training;

document.querySelector('#preview-date').textContent = dayFormat.format(first) + ', ' + dateFormat.format(first);
document.querySelector('#preview-icon').innerHTML = icon('train');
document.querySelector('#preview-training').textContent = firstTraining.main;
const firstExtra = document.querySelector('#preview-extra');
if (firstTraining.extra) firstExtra.textContent = '+ ' + firstTraining.extra.toLocaleLowerCase('ru');
else firstExtra.hidden = true;
document.querySelector('#preview-next-date').textContent = 'Следующая · ' + dateFormat.format(next);
document.querySelector('#preview-next-training').textContent = nextTraining.main;
document.querySelector('#preview-next-extra').textContent = '+ ' + nextTraining.extra.toLocaleLowerCase('ru');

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
  const script = template.replace(marker, JSON.stringify({
    site: new URL('../', import.meta.url).href,
    firstDay: FIRST_DAY,
    lastDay: LAST_DAY,
    openingTraining: firstTraining,
    trainings: TRAININGS,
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
