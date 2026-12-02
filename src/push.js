import { buildPushPayload } from '@block65/webcrypto-web-push';
import { dateParts, reminderHours, validDay } from './calendar.js';

const pushHosts = [
  'fcm.googleapis.com', 'updates.push.services.mozilla.com',
  'push.services.mozilla.com', 'web.push.apple.com', 'notify.windows.com',
  'push.microsoft.com',
];

export function normalizeSubscription(input) {
  try {
    if (typeof input.endpoint !== 'string' || input.endpoint.length > 2048) return null;
    const url = new URL(input.endpoint);
    if (url.protocol !== 'https:' || url.username || url.password || url.port || url.hash) return null;
    if (!pushHosts.some((host) => url.hostname === host || url.hostname.endsWith('.' + host))) return null;
    const { p256dh, auth } = input.keys;
    if (typeof p256dh !== 'string' || !/^[\w-]{87}$/.test(p256dh)) return null;
    if (typeof auth !== 'string' || !/^[\w-]{22}$/.test(auth)) return null;
    return { endpoint: url.href, expirationTime: null, keys: { p256dh, auth } };
  } catch {
    return null;
  }
}

export function dueSlot(profile, now) {
  const local = dateParts(now, profile.timezone);
  if (!validDay(local.date) || !reminderHours(profile).includes(local.hour)) return null;
  return local.date + 'T' + String(local.hour).padStart(2, '0') + ':00';
}

export async function sendPush(env, subscription, test = false) {
  const message = {
    title: test ? 'Проверка уведомлений' : 'Пора поесть',
    body: test ? 'Напоминания на этом устройстве работают.' : 'Отметь приём пищи в своём календаре.',
    tag: test ? 'meal-test' : 'meal-reminder',
  };
  const payload = await buildPushPayload({
    data: JSON.stringify(message),
    options: { ttl: test ? 300 : 1800, urgency: 'normal' },
  }, subscription, {
    publicKey: env.VAPID_PUBLIC_KEY,
    privateKey: env.VAPID_PRIVATE_KEY,
    subject: env.VAPID_SUBJECT,
  });
  const result = await fetch(subscription.endpoint, {
    ...payload, redirect: 'error', signal: AbortSignal.timeout(8000),
  });
  await result.body?.cancel();
  return result.status;
}

async function deliver(env, row, slot, timestamp) {
  const { endpoint } = row;
  const claim = await env.DB.prepare(
    "INSERT INTO push_deliveries VALUES (?, ?, 'sending', ?) " +
    "ON CONFLICT(endpoint, slot) DO UPDATE SET state = 'sending', updated_at = excluded.updated_at " +
    "WHERE push_deliveries.state = 'failed' OR (push_deliveries.state = 'sending' AND push_deliveries.updated_at < ?)"
  ).bind(endpoint, slot, timestamp, timestamp - 120_000).run();
  if (!claim.meta.changes) return 'alreadyProcessed';

  let status = 0;
  try {
    status = await sendPush(env, JSON.parse(row.subscription));
  } catch (error) {
    console.error('Push request failed', error.name);
  }
  if (status === 404 || status === 410) {
    await env.DB.prepare('DELETE FROM push_subscriptions WHERE endpoint = ? AND profile_id = ?')
      .bind(endpoint, row.profile_id).run();
    return 'expired';
  }
  const state = status >= 200 && status < 300 ? 'sent' : 'failed';
  await env.DB.prepare('UPDATE push_deliveries SET state = ? WHERE endpoint = ? AND slot = ? AND updated_at = ?')
    .bind(state, endpoint, slot, timestamp).run();
  return state;
}

export async function dispatchReminders(env, now = new Date()) {
  const counts = { due: 0, sent: 0, failed: 0, expired: 0, alreadyProcessed: 0 };
  const { results } = await env.DB.prepare(
    'SELECT s.*, p.reminder_start AS start, p.reminder_end AS end, p.timezone ' +
    'FROM push_subscriptions s JOIN profiles p ON p.id = s.profile_id WHERE p.reminders = 1'
  ).all();
  const due = results.flatMap((row) => {
    const slot = dueSlot(row, now);
    return slot ? [{ row, slot }] : [];
  });
  counts.due = due.length;
  for (let offset = 0; offset < due.length; offset += 10) {
    const delivered = await Promise.all(due.slice(offset, offset + 10)
      .map(({row, slot}) => deliver(env, row, slot, now.getTime())));
    for (const result of delivered) counts[result]++;
  }
  await env.DB.prepare('DELETE FROM push_deliveries WHERE updated_at < ?')
    .bind(now.getTime() - 7 * 86_400_000).run();
  return counts;
}
