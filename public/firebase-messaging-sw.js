// Firebase Cloud Messaging & Standard Web Push Service Worker for UP BOARD CLASS 10 TOPPER
// Receives push payloads without embedding any secret credentials in static assets.

self.addEventListener('push', (event) => {
  if (!event.data) return;

  let payload = {};
  try {
    payload = event.data.json();
  } catch {
    payload = { notification: { title: 'UP BOARD CLASS 10 TOPPER', body: event.data.text() } };
  }

  const notif = payload.notification || {};
  const data = payload.data || {};
  const title = notif.title || data.title || 'UP BOARD CLASS 10 TOPPER';
  const body = notif.body || data.body || 'नई सूचना उपलब्ध है। डैशबोर्ड खोलें।';
  const targetUrl = (data && data.url) || '/';

  const options = {
    body,
    icon: notif.icon || '/icons/icon-192x192.png',
    badge: '/icons/icon-192x192.png',
    tag: data.tag || 'upboard-topper-alert',
    renotify: true,
    data: {
      url: targetUrl,
      notifKey: data.notifKey || '',
    },
  };

  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = (event.notification.data && event.notification.data.url) || '/';

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if ('focus' in client) {
          return client.focus();
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
      return undefined;
    })
  );
});
