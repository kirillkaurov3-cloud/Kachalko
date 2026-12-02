import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';
import test from 'node:test';
import { dispatchReminders, sendPush } from '../src/push.js';
import { localDatabase } from '../scripts/local-db.mjs';

async function pushKeys() {
  const {publicKey, privateKey} = await crypto.subtle.generateKey(
    {name: 'ECDSA', namedCurve: 'P-256'}, true, ['sign', 'verify']
  );
  return {
    publicKey: Buffer.from(await crypto.subtle.exportKey('raw', publicKey)).toString('base64url'),
    privateKey: (await crypto.subtle.exportKey('jwk', privateKey)).d,
  };
}

test('reminders encrypt a push request and deduplicate sends in the same slot', async (t) => {
  const credentials = await pushKeys();
  const client = await pushKeys();
  const env = {
    DB: localDatabase(),
    VAPID_SUBJECT: 'https://calendar.test',
    VAPID_PUBLIC_KEY: credentials.publicKey,
    VAPID_PRIVATE_KEY: credentials.privateKey,
  };
  t.after(() => env.DB.close());
  const endpoint = 'https://fcm.googleapis.com/fcm/send/testing';
  const subscription = {
    endpoint,
    expirationTime: null,
    keys: {p256dh: client.publicKey, auth: Buffer.from(crypto.getRandomValues(new Uint8Array(16))).toString('base64url')},
  };
  await env.DB.prepare("INSERT INTO profiles (id, slot, name, reminders) VALUES ('a', 1, 'A', 1)").run();
  await env.DB.prepare("INSERT INTO push_subscriptions VALUES (?, 'a', ?)")
    .bind(endpoint, JSON.stringify(subscription)).run();
  const sends = [];
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    sends.push({url, options});
    return new Response(null, {status: 201});
  });
  const result = await dispatchReminders(env, new Date('2026-12-04T04:03:00Z'));
  assert.equal(result.sent, 1);
  assert.equal(sends[0].url, endpoint);
  const headers = new Headers(sends[0].options.headers);
  assert.equal(headers.get('content-encoding'), 'aes128gcm');
  assert.match(headers.get('authorization'), /^vapid /);
  assert.equal((await dispatchReminders(env, new Date('2026-12-04T04:46:00Z'))).alreadyProcessed, 1);
  assert.equal((await dispatchReminders(env, new Date('2026-12-04T05:00:00Z'))).due, 0);
  assert.equal(sends.length, 1);
  assert.equal(await sendPush(env, subscription, true), 201);
  assert.equal(sends.length, 2);
});

test('the service worker displays a push notification without a page', async () => {
  const listeners = {};
  let notification;
  const self = {
    addEventListener: (name, handler) => { listeners[name] = handler; },
    registration: {
      showNotification: async (title, options) => { notification = {title, ...options}; },
    },
  };
  runInNewContext(await readFile(new URL('../public/sw.js', import.meta.url), 'utf8'), {self});
  let presentation;
  listeners.push({
    data: {json: () => ({title: 'Пора поесть', body: 'Отметь приём пищи.'})},
    waitUntil: (promise) => { presentation = promise; },
  });
  await presentation;
  assert.equal(notification.title, 'Пора поесть');
  assert.equal(notification.body, 'Отметь приём пищи.');
});
