const CACHE = 'kachalko-app-v3';
const base = new URL('./', self.location);
const version = 'release3';
const modules = [
  'app.js', 'appointments.js', 'bootstrap.js', 'calendar.js', 'chart.js', 'day-view.js', 'diary.js', 'icons.js',
  'insights.js', 'logs.js', 'plan-view.js', 'products.js', 'program.js', 'quick.js', 'recipe-view.js', 'recipes.js',
  'reports.js', 'review-view.js', 'sleep.js', 'storage.js', 'training-view.js', 'view.js', 'workout.js',
];
const assets = [
  './', './manifest.webmanifest', './public/icon-192.png', './public/app-icon-192.png', './public/app-icon-512.png',
  './public/fonts/golos-cyrillic.woff2', './public/fonts/golos-latin.woff2',
  './public/styles.css?v=' + version, ...modules.map((file) => './src/' + file + '?v=' + version),
  './widget/', './widget/setup.js?v=' + version, './widget/style.css?v=' + version, './widget/scriptable.txt',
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
    await Promise.all(keys.filter((key) => (key.startsWith('kachalko-stage1-') || key.startsWith('kachalko-app-')) && key !== CACHE).map((key) => caches.delete(key)));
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
      try {
        const response = await fetch(event.request);
        return response.ok ? response : (await fallback()) ?? response;
      } catch { return (await fallback()) ?? Response.error(); }
    }
    return (await cache.match(event.request)) ?? fetch(event.request);
  })());
});
