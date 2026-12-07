const CACHE = 'kachalko-stage1-v1';
const base = new URL('./', self.location);
const assets = [
  './', './public/styles.css?v=stage1', './public/icon-192.png', './src/app.js?v=stage1',
  './src/calendar.js?v=stage1', './src/chart.js?v=stage1', './src/day-view.js', './src/diary.js?v=stage1', './src/icons.js',
  './src/logs.js?v=stage1', './src/products.js', './src/program.js', './src/quick.js?v=stage1', './src/reports.js',
  './src/storage.js?v=stage1', './src/training-view.js', './src/view.js', './src/workout.js',
  './widget/', './widget/setup.js?v=stage1', './widget/style.css', './widget/scriptable.txt',
].map((path) => new URL(path, base).href);
const assetPaths = new Set(assets.map((url) => new URL(url).pathname));

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await cache.addAll(assets.map((url) => new Request(url, {cache: 'reload'})));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((key) => key.startsWith('kachalko-stage1-') && key !== CACHE).map((key) => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (url.origin !== base.origin || !(assetPaths.has(url.pathname) || url.pathname === base.pathname + 'index.html')) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const fallback = () => cache.match(url.pathname.endsWith('/index.html') ? base.href : event.request, {ignoreSearch: true});
    if (event.request.mode === 'navigate') {
      try { return await fetch(event.request); }
      catch { return (await fallback()) ?? Response.error(); }
    }
    return (await fallback()) ?? fetch(event.request);
  })());
});
