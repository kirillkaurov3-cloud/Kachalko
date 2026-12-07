import {isDate} from './calendar.js?v=release3';
import {nextWorkout, plannedWorkout} from './program.js?v=release3';
import {validId} from './workout.js?v=release3';

const timePattern = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
export const localZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';

function zonedParts(stamp, formatter) {
  const values = Object.fromEntries(formatter.formatToParts(stamp).map(({type, value}) => [type, value]));
  return `${values.year.padStart(4, '0')}-${values.month}-${values.day}T${values.hour}:${values.minute}:${values.second}`;
}

export function eventTime(date, time, zone) {
  if (!isDate(date) || typeof time !== 'string' || !timePattern.test(time) || typeof zone !== 'string' || !zone) return null;
  try {
    const formatter = new Intl.DateTimeFormat('en-GB', {timeZone: zone, year: 'numeric', month: '2-digit',
      day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23'});
    const wall = date + 'T' + time + ':00';
    const pretendUTC = Date.parse(wall + 'Z');
    const offsets = [-36, 0, 36].map((hours) => {
      const probe = pretendUTC + hours * 3600000;
      return Date.parse(zonedParts(probe, formatter) + 'Z') - probe;
    });
    const dates = offsets.map((offset) => pretendUTC - offset).filter((stamp) => zonedParts(stamp, formatter) === wall);
    return dates.length ? Math.min(...dates) : null;
  } catch { return null; }
}

export function cleanAppointment(value) {
  if (!validId(value?.id) || !isDate(value.source) || eventTime(value.date, value.time, value.zone) === null) return null;
  const place = typeof value.place === 'string' ? value.place.trim().replace(/\s+/g, ' ').slice(0, 160) : '';
  const reminder = [5, 15, 30, 60].includes(value.reminder) ? {reminder: value.reminder} : {};
  return {id: value.id, source: value.source, date: value.date, time: value.time, place, zone: value.zone, ...reminder};
}

export function appointmentFor(journal, source) {
  const template = plannedWorkout(source, journal.program);
  if (!template) return null;
  const meeting = journal.appointments?.[source];
  return {source, template, date: meeting?.date ?? source, meeting};
}

export function sessionsOnPlan(journal, date) {
  const moved = [];
  for (const appointment of Object.values(journal.appointments ?? {})) {
    if (appointment.date === date && appointment.source !== date) {
      const slot = appointmentFor(journal, appointment.source);
      if (slot) moved.push(slot);
    }
  }
  const regular = appointmentFor(journal, date);
  if (regular?.date === date) moved.push(regular);
  return moved.sort((a, b) => (a.meeting?.time ?? '').localeCompare(b.meeting?.time ?? '') || a.source.localeCompare(b.source));
}

export function nextPlanned(journal, date) {
  let natural = nextWorkout(date, journal.program);
  while (natural && journal.appointments?.[natural.date]?.date && journal.appointments[natural.date].date !== natural.date) {
    natural = nextWorkout(natural.date, journal.program);
  }
  const next = Object.values(journal.appointments ?? {})
    .filter((appointment) => appointment.date > date)
    .map(({source}) => appointmentFor(journal, source)).filter(Boolean);
  if (natural && !journal.appointments?.[natural.date]) next.push(appointmentFor(journal, natural.date));
  return next.sort((a, b) => a.date.localeCompare(b.date) ||
    (a.meeting?.time ?? '').localeCompare(b.meeting?.time ?? ''))[0] ?? null;
}

export function shareText(slot) {
  const {date, time, place, zone} = slot.meeting;
  return [slot.template.name, `${date.split('-').reverse().join('.')} · ${time} (${zone})`, place].filter(Boolean).join('\n');
}

const icsText = (text) => text.replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/[,;]/g, '\\$&');
const icsStamp = (stamp) => new Date(stamp).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
const encoder = new TextEncoder();
function fold(line) {
  let result = '';
  let width = 0;
  for (const char of line) {
    const bytes = encoder.encode(char).length;
    if (width + bytes > 75) { result += '\r\n '; width = 1; }
    result += char;
    width += bytes;
  }
  return result;
}

export function calendarEvent(slot, now = Date.now()) {
  const {id, date, time, zone, place, reminder} = slot.meeting;
  const start = eventTime(date, time, zone);
  if (start === null) throw new RangeError('Это время недоступно в выбранном часовом поясе.');
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Kachalko//Training plan//RU',
    'BEGIN:VEVENT', 'UID:' + id + '@kachalko', 'DTSTAMP:' + icsStamp(now), 'DTSTART:' + icsStamp(start),
    'SUMMARY:' + icsText(slot.template.name), ...(place ? ['LOCATION:' + icsText(place)] : []),
    ...(reminder ? ['BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + icsText(slot.template.name),
      'TRIGGER:-PT' + reminder + 'M', 'END:VALARM'] : []),
    'END:VEVENT', 'END:VCALENDAR', ''].map(fold).join('\r\n');
}
