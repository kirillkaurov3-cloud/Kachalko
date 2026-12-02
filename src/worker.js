import { assets } from 'virtual:assets';
import { handleAuth, sameOrigin, sessionProfile } from './auth.js';
import { FOOD, schedule, validDay } from './calendar.js';
import { dispatchReminders, normalizeSubscription, sendPush } from './push.js';

const json = (body, status = 200) => Response.json(body, {
  status, headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' },
});
const problem = (message, status = 400) => json({error: message}, status);
function validPatch(input, plan) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return false;
  const entries = Object.entries(input);
  return entries.length > 0 && entries.every(([key, value]) => {
    if (FOOD.some((meal) => meal.key === key)) return typeof value === 'boolean';
    if (key === 'sleep') return value === null || (Number.isInteger(value) && value >= 0 && value <= 1440);
    if (key === 'completed') return Boolean(plan.training) && typeof value === 'boolean';
    if (key === 'fatigue') return Boolean(plan.training) &&
      (value === null || (Number.isInteger(value) && value >= 1 && value <= 5));
    if (key === 'weight') return plan.weighIn &&
      (value === null || (typeof value === 'number' && value > 0 && value <= 1000 && Math.round(value * 10) / 10 === value));
    return false;
  });
}

function validReminders({enabled, start, end, timezone}) {
  if (typeof enabled !== 'boolean' || !Number.isInteger(start) || !Number.isInteger(end) ||
      start < 0 || end > 23 || start > end || typeof timezone !== 'string' || timezone.length > 64) return false;
  try {
    new Intl.DateTimeFormat('ru', {timeZone: timezone}).format();
    return true;
  } catch {
    return false;
  }
}

async function parseBody(request) {
  if (request.headers.get('sec-fetch-site') === 'cross-site' ||
      !request.headers.get('content-type')?.toLowerCase().startsWith('application/json')) return undefined;
  try {
    const body = await request.text();
    if (body.length > 8000) return undefined;
    const value = JSON.parse(body);
    return value && typeof value === 'object' && !Array.isArray(value) ? value : undefined;
  } catch {
    return undefined;
  }
}

async function api(request, env, ctx, path) {
  const method = request.method;
  if (path.startsWith('/api/auth/')) return handleAuth(request, env, path.slice('/api/auth/'.length), parseBody);
  if (path === '/api/push/dispatch' && method === 'POST') {
    // The scheduler authenticates independently of browser sessions.
    if (!env.DISPATCH_KEY || request.headers.get('authorization') !== 'Bearer ' + env.DISPATCH_KEY) {
      return problem('Доступ закрыт.', 403);
    }
    if (!env.VAPID_PUBLIC_KEY) return problem('Отправка ещё не настроена.', 503);
    return json(await dispatchReminders(env));
  }
  const id = await sessionProfile(request, env.DB);
  if (!id) return problem('Войди, чтобы открыть календарь.', 401);
  if (method !== 'GET' && !sameOrigin(request, env)) return problem('Запрос отклонён.', 403);

  if (path === '/api/state' && method === 'GET') {
    const [profile, dayRows] = await env.DB.batch([
      env.DB.prepare('SELECT name, reminders AS enabled, reminder_start AS start, reminder_end AS end, timezone FROM profiles WHERE id = ?').bind(id),
      env.DB.prepare('SELECT date, data FROM days WHERE profile_id = ? ORDER BY date').bind(id),
    ]);
    const {name, ...reminders} = profile.results[0];
    return json({
      name, reminders: {...reminders, enabled: Boolean(reminders.enabled)},
      days: Object.fromEntries(dayRows.results.map(({date, data}) => [date, JSON.parse(data)])),
      publicKey: env.VAPID_PUBLIC_KEY || null,
    });
  }

  if (method === 'GET') return problem('Страница не найдена.', 404);
  const input = await parseBody(request);
  if (!input) return problem('Некорректный запрос.');

  if (path.startsWith('/api/days/') && method === 'PATCH') {
    const date = path.slice('/api/days/'.length);
    if (!validDay(date) || !validPatch(input, schedule(date))) return problem('Проверь данные для этой даты.');
    const {data} = await env.DB.prepare(
      "INSERT INTO days (profile_id, date, data) VALUES (?, ?, json_patch('{}', ?)) " +
      'ON CONFLICT(profile_id, date) DO UPDATE SET data = json_patch(days.data, ?) RETURNING data'
    ).bind(id, date, JSON.stringify(input), JSON.stringify(input)).first();
    return json({day: JSON.parse(data)});
  }

  if (path === '/api/reminders' && method === 'PUT') {
    if (!validReminders(input)) return problem('Проверь часы и часовой пояс.');
    const {enabled, start, end, timezone} = input;
    await env.DB.prepare(
      'UPDATE profiles SET reminders = ?, reminder_start = ?, reminder_end = ?, timezone = ? WHERE id = ?'
    ).bind(Number(enabled), start, end, timezone, id).run();
    return json({reminders: {enabled, start, end, timezone}});
  }

  if (path === '/api/push/subscription' && method === 'PUT') {
    const subscription = normalizeSubscription(input);
    if (!subscription) return problem('Это устройство не выдало подходящую подписку.');
    await env.DB.prepare(
      'INSERT INTO push_subscriptions (endpoint, profile_id, subscription) VALUES (?, ?, ?) ' +
      'ON CONFLICT(endpoint) DO UPDATE SET profile_id = excluded.profile_id, subscription = excluded.subscription'
    ).bind(subscription.endpoint, id, JSON.stringify(subscription)).run();
    return json({subscribed: true});
  }

  if (path === '/api/push/subscription' && method === 'DELETE') {
    if (typeof input.endpoint !== 'string') return problem('Не удалось определить устройство.');
    await env.DB.prepare('DELETE FROM push_subscriptions WHERE endpoint = ? AND profile_id = ?')
      .bind(input.endpoint, id).run();
    return json({subscribed: false});
  }

  if (path === '/api/push/subscription/status' && method === 'POST') {
    if (typeof input.endpoint !== 'string') return problem('Не удалось определить устройство.');
    const found = await env.DB.prepare('SELECT endpoint FROM push_subscriptions WHERE endpoint = ? AND profile_id = ?')
      .bind(input.endpoint, id).first();
    return json({subscribed: Boolean(found)});
  }

  if (path === '/api/push/test' && method === 'POST') {
    if (typeof input.endpoint !== 'string') return problem('Не удалось определить устройство.');
    const row = await env.DB.prepare('SELECT subscription FROM push_subscriptions WHERE endpoint = ? AND profile_id = ?')
      .bind(input.endpoint, id).first();
    if (!row) return problem('Подключи это устройство в настройках.');
    const subscription = JSON.parse(row.subscription);
    if (input.delayed === true && ctx) {
      ctx.waitUntil((async () => {
        await new Promise((resolve) => setTimeout(resolve, 8000));
        const status = await sendPush(env, subscription, true);
        if (status === 404 || status === 410) {
          await env.DB.prepare('DELETE FROM push_subscriptions WHERE endpoint = ? AND profile_id = ?')
            .bind(input.endpoint, id).run();
        } else if (status < 200 || status >= 300) {
          console.error('Test push rejected', status);
        }
      })().catch((error) => console.error('Test push failed', error.name)));
      return json({queued: true}, 202);
    }
    const status = await sendPush(env, subscription, true);
    if (status === 404 || status === 410) {
      await env.DB.prepare('DELETE FROM push_subscriptions WHERE endpoint = ? AND profile_id = ?')
        .bind(input.endpoint, id).run();
      return problem('Подписка истекла. Подключи устройство снова.', 410);
    }
    if (status < 200 || status >= 300) return problem('Служба уведомлений не приняла запрос.', 502);
    return json({accepted: true});
  }
  return problem('Страница не найдена.', 404);
}

export default {
  async fetch(request, env, ctx) {
    const {pathname} = new URL(request.url);
    try {
      if (pathname.startsWith('/api/')) return await api(request, env, ctx, pathname);
      const asset = assets[pathname];
      if (!asset || !['GET', 'HEAD'].includes(request.method)) return problem('Страница не найдена.', 404);
      const [type, body] = asset;
      const decoded = typeof body === 'string' ? body : Uint8Array.from(atob(body.base64), (char) => char.charCodeAt(0));
      return new Response(request.method === 'HEAD' ? null : decoded, {
        headers: {
          'Content-Type': type,
          'Cache-Control': /[.]png$|[.]woff2$/.test(pathname) ? 'public, max-age=86400' : 'no-cache',
          'Content-Security-Policy': "default-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'self'; base-uri 'none'; form-action 'self'",
          'Referrer-Policy': 'same-origin',
          'X-Content-Type-Options': 'nosniff',
        },
      });
    } catch (error) {
      console.error(pathname, error);
      return problem('Не удалось выполнить запрос. Попробуй ещё раз.', 500);
    }
  },
  scheduled(controller, env, ctx) {
    ctx.waitUntil(dispatchReminders(env, new Date(controller.scheduledTime)));
  },
};
