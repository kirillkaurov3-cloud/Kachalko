import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import worker from '../dist/server/index.js';
import { localDatabase } from '../scripts/local-db.mjs';

const origin = 'https://calendar.test';
const AUTH = {
  AUTH_SECRET: 'test-secret-for-password-hashing',
  AUTH_OWNER_CODE: 'test-owner-first-activation',
  AUTH_FRIEND_CODE: 'test-friend-first-activation',
};
const owner = {email: 'First@calendar.test', password: 'owner-private-test-password'};
const friend = {email: 'friend@calendar.test', password: 'friend-private-test-password'};

test('email accounts preserve existing records, isolate both profiles and persist across sessions', async (t) => {
  const directory = await mkdtemp(join(tmpdir(), 'rezhim-test-'));
  const path = join(directory, 'profiles.sqlite');
  let db = localDatabase(path);
  t.after(async () => { db.close(); await rm(directory, {recursive: true, force: true}); });
  const call = async (path, method = 'GET', body, session, differentHeaders = {}) => {
    const headers = {origin, ...differentHeaders};
    if (session) headers.cookie = session;
    if (body) headers['Content-Type'] = 'application/json';
    const response = await worker.fetch(new Request(origin + '/api' + path, {
      method, headers, body: body && JSON.stringify(body),
    }), { DB: db, ...AUTH });
    const setCookie = response.headers.get('Set-Cookie');
    return { status: response.status, data: await response.json(), cookie: setCookie?.split(';')[0], setCookie };
  };

  await db.prepare("INSERT INTO profiles (id, slot, name) VALUES ('old-owner', 1, 'Существующий профиль')").run();
  await db.prepare("INSERT INTO days VALUES ('old-owner', '2026-12-05', ?)").bind('{"meal4":true}').run();
  assert.equal((await call('/state', 'GET', undefined, undefined, {'oai-authenticated-user-id': 'old-owner'})).status, 401);
  assert.equal((await call('/auth/activate', 'POST', {...owner, code: 'invalid'})).status, 400);

  const first = await call('/auth/activate', 'POST', {...owner, code: AUTH.AUTH_OWNER_CODE});
  assert.equal(first.status, 200);
  assert.match(first.setCookie, /^__Host-rezhim_session=.+; Path=\/; Max-Age=\d+; HttpOnly; Secure; SameSite=Lax$/);
  assert.equal((await call('/auth/activate', 'POST', {email: 'third@calendar.test', password: owner.password, code: AUTH.AUTH_OWNER_CODE})).status, 409);
  assert.equal((await call('/auth/activate', 'POST', {...owner, code: AUTH.AUTH_FRIEND_CODE})).status, 409);
  const second = await call('/auth/activate', 'POST', {...friend, code: AUTH.AUTH_FRIEND_CODE});
  assert.equal(second.status, 200);
  assert.equal((await call('/state', 'GET', undefined, first.cookie)).data.days['2026-12-05'].meal4, true);

  const a = {
    breakfast: true, lunch: true, dinner: true, meal4: true, snack1: true, snack2: true,
    sleep: 485, completed: true, fatigue: 4, weight: 61.2,
  };
  assert.deepEqual((await call('/days/2026-12-04', 'PATCH', a, first.cookie)).data.day, a);
  const b = {sleep: 420, weight: 69.5, lunch: true};
  assert.deepEqual((await call('/days/2026-12-04', 'PATCH', b, second.cookie)).data.day, b);
  assert.equal((await call('/days/2026-12-05', 'PATCH', {completed: true}, first.cookie)).status, 400);
  assert.equal((await call('/days/2026-12-05', 'PATCH', {weight: 62}, first.cookie)).status, 400);
  assert.equal((await call('/days/2027-07-01', 'PATCH', {breakfast: true}, first.cookie)).status, 400);
  assert.equal((await call('/days/2026-12-04', 'PATCH', {snack2: false}, first.cookie)).data.day.snack2, false);
  assert.equal((await call('/days/2026-12-04', 'PATCH', {fatigue: null}, first.cookie)).data.day.fatigue, undefined);
  assert.equal((await call('/days/2026-12-04', 'PATCH', {breakfast: false}, first.cookie, {origin: 'https://other.test'})).status, 403);

  const preferences = {start: 6, end: 18, timezone: 'Europe/Moscow', enabled: true};
  assert.equal((await call('/reminders', 'PUT', preferences, first.cookie)).status, 200);
  const logout = await call('/auth/logout', 'POST', undefined, first.cookie);
  assert.equal(logout.status, 200);
  assert.match(logout.setCookie, /Max-Age=0/);
  assert.equal((await call('/state', 'GET', undefined, first.cookie)).status, 401);
  assert.equal((await call('/auth/login', 'POST', {...owner, password: 'incorrect-test-password'})).status, 401);
  db.close();
  db = localDatabase(path);

  const reconnected = await call('/auth/login', 'POST', {...owner, email: owner.email.toLowerCase()});
  assert.equal(reconnected.status, 200);
  assert.notEqual(reconnected.cookie, first.cookie);
  const ownerData = (await call('/state', 'GET', undefined, reconnected.cookie)).data;
  const friendData = (await call('/state', 'GET', undefined, second.cookie)).data;
  assert.equal(ownerData.name, 'Существующий профиль');
  assert.equal(ownerData.days['2026-12-04'].weight, 61.2);
  assert.equal(ownerData.days['2026-12-04'].snack2, false);
  assert.deepEqual(ownerData.reminders, preferences);
  assert.deepEqual(friendData.days['2026-12-04'], b);
  assert.equal(friendData.reminders.start, 9);
  assert.equal(friendData.reminders.enabled, false);
  assert.equal((await call('/push/dispatch', 'POST')).status, 403);
});
