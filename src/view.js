import {localDate} from './calendar.js?v=release3';

const characters = {'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'};
export const escape = (value) => String(value ?? '').replace(/[&<>"']/g, (char) => characters[char]);
const fmt = new Intl.NumberFormat('ru-RU', {maximumFractionDigits: 2});
export const number = (value) => fmt.format(value);
const plurals = new Intl.PluralRules('ru');
export const portionsLabel = (count) => count + ' ' + ({one: 'порция', few: 'порции'}[plurals.select(count)] ?? 'порций');
export const decimalText = (value) => value == null ? '' : String(value).replace('.', ',');
export const decimal = (value) => {
  const cleaned = String(value ?? '').trim();
  return /^\d+(?:[.,]\d+)?$/.test(cleaned) ? Number(cleaned.replace(',', '.')) : NaN;
};

const dateFormat = (date, options) => new Intl.DateTimeFormat('ru-RU', {timeZone: 'UTC', ...options})
  .format(new Date(date + 'T12:00:00Z'));
export const shortDate = (date) => dateFormat(date, {day: 'numeric', month: 'short'}).replace('.', '');
export const longDate = (date) => dateFormat(date, {day: 'numeric', month: 'long'});
export const monthLabel = (date) => dateFormat(date, {month: 'long', year: 'numeric'}).replace(/ г\.$/, '');
export const dayLabel = (date) => dateFormat(date, {weekday: 'long', day: 'numeric', month: 'long'});
export const duration = (minutes) => minutes == null ? '—' : `${Math.floor(minutes / 60)} ч ${minutes % 60} мин`;
export const setLabel = (set) => `${number(set.kg)} кг${set.reps == null ? '' : ` × ${set.reps}`}`;
export const dateControl = (date, label = 'Дата записи') => `<label class="diary-date"><span>${label}</span>
  <input type="date" data-diary-date data-focus="diary-date" value="${date}">
</label>`;

export function dateActions(date, label) {
  return `<div class="date-actions">${dateControl(date, label)}
    <div class="entry-actions">
      <button class="soft-button" type="button" data-action="date-relative" data-value="-1">Вчера</button>
      <button class="soft-button" type="button" data-action="date-relative" data-value="0" aria-pressed="${date === localDate()}">Сегодня</button>
    </div>
  </div>`;
}
