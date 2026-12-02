import { createServer } from 'node:http';
import { mkdir } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import { localDatabase } from './local-db.mjs';

const {values} = parseArgs({options: {
  host: {type: 'string', default: '127.0.0.1'},
  port: {type: 'string', default: '4173'},
  strictPort: {type: 'boolean', default: false},
}});
await import('./build.mjs');
const {default: worker} = await import('../dist/server/index.js');
await mkdir('.local', {recursive: true});
const DB = localDatabase('.local/dev.sqlite');
const env = {
  DB,
  AUTH_SECRET: 'demo-password-key-for-local-development',
  AUTH_OWNER_CODE: 'local-owner-first-login',
  AUTH_FRIEND_CODE: 'local-friend-first-login',
};
if (process.env.VAPID_PUBLIC_KEY) {
  env.VAPID_PUBLIC_KEY = process.env.VAPID_PUBLIC_KEY;
  env.VAPID_PRIVATE_KEY = process.env.VAPID_PRIVATE_KEY;
  env.VAPID_SUBJECT = process.env.VAPID_SUBJECT;
}

const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://' + req.headers.host);
    const headers = new Headers(req.headers);
    const hasBody = req.method !== 'GET' && req.method !== 'HEAD';
    const response = await worker.fetch(new Request(url, {
      method: req.method, headers, body: hasBody ? req : undefined, duplex: hasBody ? 'half' : undefined,
    }), env, {waitUntil: (promise) => promise.catch(console.error)});
    res.writeHead(response.status, Object.fromEntries(response.headers));
    res.end(Buffer.from(await response.arrayBuffer()));
  } catch (error) {
    console.error(error);
    res.writeHead(500).end('Ошибка локального сервера.');
  }
});
server.listen(Number(values.port), values.host, () => {
  console.log('Календарь запущен на http://' + values.host + ':' + values.port);
});
