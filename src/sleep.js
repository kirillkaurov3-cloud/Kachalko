import {addDays, isDate} from './calendar.js?v=release3';
import {eventTime} from './appointments.js?v=release3';

const clockTime = /^(?:[01]\d|2[0-3]):[0-5]\d$/;

export function sleepMinutes({hours, minutes, bed, wake}, date, zone) {
  if (hours === '' && minutes === '') {
    if (!clockTime.test(bed ?? '') || !clockTime.test(wake ?? '')) return null;
    if (isDate(date) && zone) {
      const wakeAt = eventTime(date, wake, zone);
      const bedAt = eventTime(bed > wake ? addDays(date, -1) : date, bed, zone);
      return wakeAt === null || bedAt === null ? null : (wakeAt - bedAt) / 60000;
    }
    const time = (value) => Number(value.slice(0, 2)) * 60 + Number(value.slice(3));
    return (time(wake) - time(bed) + 1440) % 1440;
  }
  const h = Number(hours);
  const m = Number(minutes);
  const total = h * 60 + m;
  return Number.isInteger(h) && Number.isInteger(m) && h >= 0 && m >= 0 && m < 60 && total <= 1440 ? total : null;
}
