// Offline navigation fallback handler for non-cached/sensitive routes (e.g. payment, subscription, auth).
// Never caches private student records, auth tokens, or payment checkout responses.
self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (!req || req.method !== 'GET' || req.mode !== 'navigate') {
    return;
  }

  let url;
  try {
    url = new URL(req.url);
  } catch {
    return;
  }

  if (url.origin !== self.location.origin || url.pathname.startsWith('/api/')) {
    return;
  }

  const isUncachedRoute =
    url.pathname === '/offline.html' ||
    /^\/(?:payment|subscription|checkout|auth|admin)(?:\/|$)/.test(url.pathname);

  if (!isUncachedRoute) {
    return;
  }

  event.respondWith(
    fetch(req).catch(async () => {
      const cachedOffline = await caches.match('/offline.html', { ignoreSearch: true });
      if (cachedOffline) {
        return cachedOffline;
      }
      return new Response(
        '<!doctype html><html lang="hi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Offline</title></head><body style="background:#071124;color:#f4f1e8;font-family:sans-serif;text-align:center;padding:40px"><h1>You are offline</h1><p>Please check your internet connection and retry.</p></body></html>',
        { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } }
      );
    })
  );
});
