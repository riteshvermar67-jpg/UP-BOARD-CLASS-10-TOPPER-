import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { initStoredTheme } from './lib/theme.ts';
import './index.css';

initStoredTheme();

const APP_VERSION_STORAGE_KEY = 'topper_app_version_seen';
const VERSION_RELOAD_GUARD_KEY = 'topper_app_version_reloaded_for';

async function clearBrowserAppCaches() {
  try {
    if ('caches' in window) {
      const keys = await window.caches.keys();
      await Promise.all(keys.map((k) => window.caches.delete(k)));
    }
  } catch {
    // ignore cache clear failures
  }
}

async function checkLatestAppVersion(swReg?: ServiceWorkerRegistration | null) {
  try {
    const resp = await fetch(`/api/app-version?t=${Date.now()}`, {
      cache: 'no-store',
      credentials: 'same-origin',
    });
    if (!resp.ok) return;
    const data = (await resp.json()) as { version?: string };
    const latestVersion = String(data?.version || '').trim();
    if (!latestVersion) return;

    const seenVersion = window.localStorage.getItem(APP_VERSION_STORAGE_KEY) || '';
    if (!seenVersion) {
      window.localStorage.setItem(APP_VERSION_STORAGE_KEY, latestVersion);
      return;
    }

    if (seenVersion !== latestVersion) {
      window.localStorage.setItem(APP_VERSION_STORAGE_KEY, latestVersion);
      await clearBrowserAppCaches();
      await swReg?.update().catch(() => {});
      const alreadyReloadedFor = window.sessionStorage.getItem(VERSION_RELOAD_GUARD_KEY);
      if (alreadyReloadedFor !== latestVersion) {
        window.sessionStorage.setItem(VERSION_RELOAD_GUARD_KEY, latestVersion);
        window.location.reload();
      }
    }
  } catch {
    // ignore offline/transient version check failure
  }
}

if (typeof window !== 'undefined') {
  // Always remove legacy localStorage quick-items cache so students never see stale local cards
  try {
    window.localStorage.removeItem('topper_quick_items_backup_v1');
  } catch {
    // ignore storage errors
  }

  let activeSwReg: ServiceWorkerRegistration | null = null;
  let hadController = false;
  let reloadingForSw = false;

  if ('serviceWorker' in navigator) {
    hadController = Boolean(navigator.serviceWorker.controller);

    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!hadController || reloadingForSw) {
        hadController = true;
        return;
      }
      reloadingForSw = true;
      window.location.reload();
    });

    window.addEventListener('load', () => {
      navigator.serviceWorker
        .register('/sw.js', { scope: '/', updateViaCache: 'none' })
        .then((reg) => {
          activeSwReg = reg;
          void reg.update().catch(() => {});
          reg.addEventListener('updatefound', () => {
            const installing = reg.installing;
            if (!installing) return;
            installing.addEventListener('statechange', () => {
              if (installing.state === 'installed' && navigator.serviceWorker.controller) {
                installing.postMessage({ type: 'SKIP_WAITING' });
              }
            });
          });
          void checkLatestAppVersion(reg);
        })
        .catch(() => {
          // Browser or embedded preview frame may block Service Worker registration
          void checkLatestAppVersion(null);
        });
    });
  } else {
    window.addEventListener('load', () => {
      void checkLatestAppVersion(null);
    });
  }

  const refreshOnResume = () => {
    if (document.visibilityState === 'visible') {
      void activeSwReg?.update().catch(() => {});
      void checkLatestAppVersion(activeSwReg);
    }
  };
  document.addEventListener('visibilitychange', refreshOnResume);
  window.addEventListener('online', () => {
    void activeSwReg?.update().catch(() => {});
    void checkLatestAppVersion(activeSwReg);
  });
}

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    <App />
  </ErrorBoundary>
);
