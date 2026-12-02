self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

self.addEventListener('push', (event) => {
  let message = {};
  try { message = event.data?.json() ?? {}; } catch { /* use fallback text */ }
  event.waitUntil(self.registration.showNotification(message.title || 'Пора поесть', {
    body: message.body || 'Загляни в свой календарь.',
    icon: '/icon-192.png', badge: '/icon-192.png', tag: message.tag || 'meal-reminder',
  }));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({type: 'window', includeUncontrolled: true});
    if (windows.length) return windows[0].focus();
    return self.clients.openWindow('/');
  })());
});
