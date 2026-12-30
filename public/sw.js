// UP Board Class 10 Topper — Standalone PWA Service Worker (Network-First Freshness)
const CACHE_NAME = 'topper-pwa-v11';
const FONT_CACHE_NAME = 'topper-fonts-v1';

const PRECACHE_URLS = [
  '/',
  '/offline.html',
  '/manifest.json',
  '/manifest.webmanifest',
  '/icons/favicon-32x32.png',
  '/icons/icon-192x192.png',
  '/icons/icon-512x512.png',
  '/icons/icon-maskable-192x192.png',
  '/icons/icon-maskable-512x512.png',
  '/icons/apple-touch-icon.png',
];

const NETWORK_ONLY_PATHS = /^\/(?:api|payment|subscription|checkout|auth|admin|assets\/quick-uploads|assets\/app-control)(?:\/|$)/;
const FIREBASE_HOSTS = /^(?:identitytoolkit|securetoken|firestore|fcm|firebaseinstallations)\.googleapis\.com$/i;
const SUPABASE_HOST_RE = /\.supabase\.(?:co|in)$/i;

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(async (cache) => {
      await Promise.all(
        PRECACHE_URLS.map(async (url) => {
          try {
            const response = await fetch(url, { cache: 'reload' });
            if (response && response.ok) {
              await cache.put(url, response);
            }
          } catch {
            // Skip any individual asset that temporarily fails so SW still installs cleanly
          }
        })
      );
    })
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== CACHE_NAME && key !== FONT_CACHE_NAME)
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', (event) => {
  const type = event?.data?.type;
  if (type === 'SKIP_WAITING') {
    self.skipWaiting();
  } else if (type === 'CLEAR_CACHES') {
    event.waitUntil(
      caches
        .keys()
        .then((keys) => Promise.all(keys.map((key) => caches.delete(key))))
    );
  }
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (!req || req.method !== 'GET') return;

  let url;
  try {
    url = new URL(req.url);
  } catch {
    return;
  }

  // Never cache Firebase Auth / Firestore / FCM or Supabase DB / Storage traffic
  if (FIREBASE_HOSTS.test(url.hostname) || SUPABASE_HOST_RE.test(url.hostname)) {
    return;
  }

  // Cache-first for Google Fonts
  if (
    url.hostname === 'fonts.googleapis.com' ||
    url.hostname === 'fonts.gstatic.com'
  ) {
    event.respondWith(
      caches.open(FONT_CACHE_NAME).then(async (cache) => {
        const cached = await cache.match(req);
        if (cached) return cached;
        const fresh = await fetch(req);
        if (fresh && (fresh.ok || fresh.type === 'opaque')) {
          cache.put(req, fresh.clone());
        }
        return fresh;
      })
    );
    return;
  }

  // Ignore other cross-origin requests
  if (url.origin !== self.location.origin) {
    return;
  }

  // Always network-only for API, auth, payment, admin, quick uploads, and service workers
  if (
    NETWORK_ONLY_PATHS.test(url.pathname) ||
    url.pathname === '/sw.js' ||
    url.pathname === '/firebase-messaging-sw.js'
  ) {
    if (req.mode === 'navigate') {
      event.respondWith(
        fetch(req, { cache: 'no-store' }).catch(async () => {
          const offline = await caches.match('/offline.html', { ignoreSearch: true });
          return (
            offline ||
            new Response('Offline — please check your internet connection.', {
              status: 503,
              headers: { 'Content-Type': 'text/plain; charset=utf-8' },
            })
          );
        })
      );
    }
    return;
  }

  // App navigation requests: network-first (no-store), cache every visited page so it reopens offline
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req, { cache: 'no-store' })
        .then((response) => {
          if (response && response.ok) {
            const pageCopy = response.clone();
            const rootCopy = response.clone();
            caches.open(CACHE_NAME).then((cache) => {
              cache.put(req, pageCopy).catch(() => {});
              cache.put('/', rootCopy).catch(() => {});
            });
          }
          return response;
        })
        .catch(async () => {
          const cachedExact = await caches.match(req);
          if (cachedExact) return cachedExact;
          const cachedPath = await caches.match(url.pathname, { ignoreSearch: true });
          if (cachedPath) return cachedPath;
          const cachedHome = await caches.match('/', { ignoreSearch: true });
          if (cachedHome) return cachedHome;
          const offline = await caches.match('/offline.html', { ignoreSearch: true });
          return (
            offline ||
            new Response('Offline — please check your internet connection.', {
              status: 503,
              headers: { 'Content-Type': 'text/plain; charset=utf-8' },
            })
          );
        })
    );
    return;
  }

  // Dynamic app assets (JS, CSS, HTML, JSON, manifest): network-first so installed PWAs never stay stale
  const isCodeOrData =
    /\.(?:js|mjs|css|html|json|webmanifest)$/i.test(url.pathname) ||
    req.destination === 'script' ||
    req.destination === 'style' ||
    req.destination === 'document';

  if (isCodeOrData) {
    event.respondWith(
      caches.open(CACHE_NAME).then(async (cache) => {
        try {
          const fresh = await fetch(req, { cache: 'no-store' });
          if (fresh && fresh.ok) {
            cache.put(req, fresh.clone()).catch(() => {});
          }
          return fresh;
        } catch {
          const cached = (await cache.match(req)) || (await cache.match(req, { ignoreSearch: true }));
          return cached || Response.error();
        }
      })
    );
    return;
  }

  // Static images/icons: network-first with cache fallback so updated icons/images show up too
  event.respondWith(
    caches.open(CACHE_NAME).then(async (cache) => {
      try {
        const fresh = await fetch(req);
        if (fresh && fresh.ok) {
          cache.put(req, fresh.clone()).catch(() => {});
        }
        return fresh;
      } catch {
        const cached = (await cache.match(req)) || (await cache.match(req, { ignoreSearch: true }));
        return cached || Response.error();
      }
    })
  );
});

