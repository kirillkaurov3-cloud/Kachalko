const SESSION_DAYS = 30;
const SESSION_SECONDS = SESSION_DAYS * 86400;
const WINDOW_MINUTES = 10;
const COOKIE = '__Host-rezhim_session';
const encoder = new TextEncoder();
const encode = (buffer) => btoa(String.fromCharCode(...new Uint8Array(buffer)))
  .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const decode = (encoded) => Uint8Array.from(atob(encoded.replace(/-/g, '+').replace(/_/g, '/')), (char) => char.charCodeAt(0));
const random = (length) => crypto.getRandomValues(new Uint8Array(length));
const digest = async (value) => encode(await crypto.subtle.digest('SHA-256', encoder.encode(value)));

function equal(left, right) {
  if (typeof left !== 'string' || typeof right !== 'string' || left.length !== right.length) return false;
  let difference = 0;
  for (let index = 0; index < left.length; index++) difference |= left.charCodeAt(index) ^ right.charCodeAt(index);
  return difference === 0;
}

async function hashPassword(password, salt, secret) {
  const pepper = await crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const prepared = await crypto.subtle.sign('HMAC', pepper, encoder.encode(password));
  const key = await crypto.subtle.importKey('raw', prepared, 'PBKDF2', false, ['deriveBits']);
  const hash = await crypto.subtle.deriveBits({
    name: 'PBKDF2', salt, iterations: 100_000, hash: 'SHA-256',
  }, key, 256);
  return encode(hash);
}

function normalizedEmail(value) {
  if (typeof value !== 'string') return null;
  const email = value.trim().toLowerCase();
  return email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : null;
}

function validPassword(password) {
  return typeof password === 'string' && password.length >= 12 && password.length <= 64;
}

function cookieFrom(request) {
  for (const pair of (request.headers.get('Cookie') ?? '').split(';')) {
    const [name, token] = pair.trim().split('=');
    if (name === COOKIE && /^[A-Za-z0-9_-]{43}$/.test(token ?? '')) return token;
  }
  return null;
}

function cookie(value, age) {
  return `${COOKIE}=${value}; Path=/; Max-Age=${age}; HttpOnly; Secure; SameSite=Lax`;
}

export async function sessionProfile(request, db) {
  const token = cookieFrom(request);
  if (!token) return null;
  const row = await db.prepare('SELECT profile_id FROM sessions WHERE token_hash = ? AND expires_at > ?')
    .bind(await digest(token), Date.now()).first();
  return row?.profile_id ?? null;
}

async function newSession(db, id) {
  const token = encode(random(32));
  const tokenHash = await digest(token);
  const now = Date.now();
  await db.batch([
    db.prepare('DELETE FROM sessions WHERE expires_at <= ?').bind(now),
    db.prepare('INSERT INTO sessions VALUES (?, ?, ?)').bind(tokenHash, id, now + SESSION_SECONDS * 1000),
  ]);
  return cookie(token, SESSION_SECONDS);
}

async function withinAttemptLimit(request, env, email) {
  const ip = request.headers.get('CF-Connecting-IP') || '';
  const period = Math.floor(Date.now() / (WINDOW_MINUTES * 60_000));
  const increment = (key) => env.DB.prepare(
    'INSERT INTO auth_attempts VALUES (?, ?, 1) ON CONFLICT(key) DO UPDATE SET ' +
    'count = CASE WHEN auth_attempts.window = excluded.window THEN auth_attempts.count + 1 ELSE 1 END, window = excluded.window RETURNING count'
  ).bind(key, period);
  const overall = await increment('global').first();
  if (overall.count > 100) return false;

  const keys = [{key: 'email:' + await digest(env.AUTH_SECRET + ':email:' + email), max: 10}];
  if (ip) keys.push({key: 'ip:' + await digest(env.AUTH_SECRET + ':ip:' + ip), max: 25});
  const results = await env.DB.batch([
    ...keys.map(({key}) => increment(key)),
    env.DB.prepare('DELETE FROM auth_attempts WHERE window < ?').bind(period - 1),
  ]);
  return keys.every(({max}, index) => results[index].results[0].count <= max);
}

function reply(body, status = 200, sessionCookie) {
  const headers = {'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff'};
  if (sessionCookie) headers['Set-Cookie'] = sessionCookie;
  return Response.json(body, {status, headers});
}

async function activationSlot(invite, env) {
  if (typeof invite !== 'string' || invite.length > 80) return null;
  const provided = await digest(invite.trim());
  const owner = await digest(env.AUTH_OWNER_CODE);
  const friend = await digest(env.AUTH_FRIEND_CODE);
  if (equal(provided, owner)) return 1;
  if (equal(provided, friend)) return 2;
  return null;
}

async function activate(db, slot, email, password, secret) {
  const salt = random(16);
  const hash = await hashPassword(password, salt, secret);
  try {
    await db.batch([
      db.prepare('INSERT OR IGNORE INTO profiles (id, slot, name) VALUES (?, ?, ?)')
        .bind(crypto.randomUUID(), slot, email.split('@')[0].slice(0, 60)),
      db.prepare('INSERT INTO accounts (profile_id, email, salt, password_hash) SELECT id, ?, ?, ? FROM profiles WHERE slot = ?')
        .bind(email, encode(salt), hash, slot),
    ]);
  } catch (error) {
    if (/UNIQUE constraint failed/i.test(String(error))) return null;
    throw error;
  }
  return (await db.prepare('SELECT profile_id FROM accounts WHERE email = ?').bind(email).first()).profile_id;
}

export function sameOrigin(request, env) {
  const expected = new URL(env.AUTH_ORIGIN || request.url).origin;
  return request.headers.get('Origin') === expected && request.headers.get('Sec-Fetch-Site') !== 'cross-site';
}

export async function handleAuth(request, env, action, readBody) {
  if (request.method !== 'POST' || !sameOrigin(request, env)) return reply({error: 'Запрос отклонён.'}, 403);
  if (action === 'logout') {
    const token = cookieFrom(request);
    if (token) await env.DB.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(await digest(token)).run();
    return reply({ok: true}, 200, cookie('', 0));
  }
  if (action !== 'activate' && action !== 'login') return reply({error: 'Страница не найдена.'}, 404);
  if (!env.AUTH_SECRET || !env.AUTH_OWNER_CODE || !env.AUTH_FRIEND_CODE) {
    return reply({error: 'Вход ещё настраивается. Попробуй позже.'}, 503);
  }
  const input = await readBody(request);
  const email = normalizedEmail(input?.email);
  if (!email || !validPassword(input?.password)) {
    return reply({error: 'Укажи почту и пароль от 12 символов.'}, 400);
  }
  if (!await withinAttemptLimit(request, env, email)) {
    return reply({error: 'Слишком много попыток. Попробуй через 10 минут.'}, 429);
  }

  let profileId;
  if (action === 'activate') {
    const slot = await activationSlot(input.code, env);
    if (!slot) return reply({error: 'Проверь код активации.'}, 400);
    profileId = await activate(env.DB, slot, email, input.password, env.AUTH_SECRET);
    if (!profileId) return reply({error: 'Этот код или почта уже использованы. Попробуй войти.'}, 409);
  } else {
    const account = await env.DB.prepare('SELECT profile_id, salt, password_hash FROM accounts WHERE email = ?').bind(email).first();
    const hash = await hashPassword(input.password, account ? decode(account.salt) : new Uint8Array(16), env.AUTH_SECRET);
    if (!account || !equal(hash, account.password_hash)) return reply({error: 'Неверная почта или пароль.'}, 401);
    profileId = account.profile_id;
  }
  return reply({ok: true}, 200, await newSession(env.DB, profileId));
}
