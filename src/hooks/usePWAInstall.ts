import { useCallback, useEffect, useState } from 'react';

interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform?: string }>;
}

interface RelatedApp {
  id?: string;
  platform?: string;
  url?: string;
}

export type InstallPromptResult = 'accepted' | 'dismissed' | 'unavailable';
export type InAppBrowserName =
  | 'Instagram'
  | 'Facebook'
  | 'WhatsApp'
  | 'Telegram'
  | 'Snapchat'
  | 'WebView'
  | null;

interface PWAInstallState {
  isInstallable: boolean;
  /** True ONLY when the browser truly confirms the PWA is installed (standalone mode, appinstalled event, or strict getInstalledRelatedApps match) and NOT inside an in-app browser. */
  isInstalled: boolean;
  /** True when currently running inside the installed standalone app window (never true inside in-app browsers). */
  isStandalone: boolean;
  isIOS: boolean;
  isAndroid: boolean;
  isInAppBrowser: boolean;
  inAppName: InAppBrowserName;
  isGuideOpen: boolean;
  toastMessage: string | null;
}

let deferredPrompt: BeforeInstallPromptEvent | null = null;
let toastTimer: number | null = null;
let chromeFallbackTimer: number | null = null;
let listenersInitialized = false;
let sessionAppInstalled = false;
let relatedAppConfirmed = false;
let relatedAppCheckInFlight = false;

let sharedState: PWAInstallState = {
  isInstallable: false,
  isInstalled: false,
  isStandalone: false,
  isIOS: false,
  isAndroid: false,
  isInAppBrowser: false,
  inAppName: null,
  isGuideOpen: false,
  toastMessage: null,
};

const subscribers = new Set<(next: PWAInstallState) => void>();

function notifySubscribers() {
  for (const cb of subscribers) {
    cb(sharedState);
  }
}

export function detectInAppBrowserFromUA(ua: string): InAppBrowserName {
  const uaLower = (ua || '').toLowerCase();
  if (/instagram|ig_android|ig_ios|barcelona/.test(uaLower)) {
    return 'Instagram';
  }
  if (/whatsapp|\bw4b\b/.test(uaLower)) {
    return 'WhatsApp';
  }
  if (/fban|fbav|fb_iab|fb4a|fbios|fbsv|messenger/.test(uaLower)) {
    return 'Facebook';
  }
  if (/telegram/.test(uaLower)) {
    return 'Telegram';
  }
  if (/snapchat/.test(uaLower)) {
    return 'Snapchat';
  }
  // Generic Android / social WebView (e.g., "; wv)", WeChat, LINE, or Version/x.x Chrome/...)
  if (
    /;\s*wv\)|micromessenger|\bline\//.test(uaLower) ||
    (/android/.test(uaLower) && /version\/\d+\.\d+/.test(uaLower) && /chrome\//.test(uaLower))
  ) {
    return 'WebView';
  }
  return null;
}

export function computeInstallFlags(params: {
  isInAppBrowser: boolean;
  rawStandalone: boolean;
  sessionAppInstalled: boolean;
  relatedAppConfirmed: boolean;
  hasDeferredPrompt: boolean;
}): {
  isStandalone: boolean;
  isInstalled: boolean;
  isInstallable: boolean;
} {
  // Inside Instagram / Facebook / WhatsApp / WebView, NEVER report Installed or Standalone.
  if (params.isInAppBrowser) {
    return {
      isStandalone: false,
      isInstalled: false,
      isInstallable: false,
    };
  }

  // If the browser is currently offering beforeinstallprompt, it is definitively NOT installed.
  if (params.hasDeferredPrompt) {
    return {
      isStandalone: false,
      isInstalled: false,
      isInstallable: true,
    };
  }

  const isStandalone = Boolean(params.rawStandalone);
  const isInstalled = isStandalone || Boolean(params.sessionAppInstalled) || Boolean(params.relatedAppConfirmed);

  return {
    isStandalone,
    isInstalled,
    isInstallable: false,
  };
}

function detectEnvironment() {
  if (typeof window === 'undefined') {
    return {
      isIOS: false,
      isAndroid: false,
      isInAppBrowser: false,
      inAppName: null as InAppBrowserName,
    };
  }
  const ua = window.navigator.userAgent || '';
  const uaLower = ua.toLowerCase();
  const isIOS =
    /iphone|ipad|ipod/.test(uaLower) &&
    !(window as unknown as { MSStream?: unknown }).MSStream;
  const isAndroid = /android/.test(uaLower);
  const inAppName = detectInAppBrowserFromUA(ua);

  return {
    isIOS,
    isAndroid,
    isInAppBrowser: inAppName !== null,
    inAppName,
  };
}

function detectRawStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return (
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as Navigator & { standalone?: boolean }).standalone === true
    );
  } catch {
    return false;
  }
}

function isTopLevelWindow(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.self === window.top;
  } catch {
    return false;
  }
}

function detectStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  if (detectEnvironment().isInAppBrowser) return false;
  return detectRawStandalone();
}

function matchesThisWebApp(app: RelatedApp, origin: string): boolean {
  if (!app || !origin) return false;
  const platform = String(app.platform || '').toLowerCase();
  const url = String(app.url || '');
  const id = String(app.id || '');

  // Only accept an explicit webapp match belonging to this exact origin.
  if (platform && platform !== 'webapp') return false;

  const expectedPrefix = `${origin}/`;
  if (id === expectedPrefix || id === origin) return true;
  if (url.startsWith(expectedPrefix) && /manifest\.(json|webmanifest)(?:\?|$)/i.test(url)) {
    return true;
  }
  return false;
}

function syncInstalledFlags() {
  const env = detectEnvironment();
  const rawStandalone = detectRawStandalone();
  const flags = computeInstallFlags({
    isInAppBrowser: env.isInAppBrowser,
    rawStandalone,
    sessionAppInstalled: env.isInAppBrowser ? false : sessionAppInstalled,
    relatedAppConfirmed: env.isInAppBrowser ? false : relatedAppConfirmed,
    hasDeferredPrompt: Boolean(deferredPrompt),
  });

  sharedState = {
    ...sharedState,
    isIOS: env.isIOS,
    isAndroid: env.isAndroid,
    isInAppBrowser: env.isInAppBrowser,
    inAppName: env.inAppName,
    isStandalone: flags.isStandalone,
    isInstalled: flags.isInstalled,
    isInstallable: flags.isInstallable,
  };
}

function checkRelatedInstalledApps() {
  if (typeof window === 'undefined' || relatedAppCheckInFlight) return;

  const env = detectEnvironment();
  const standalone = detectRawStandalone();

  // Never trust or query related apps inside in-app browsers or embedded iframes.
  if (env.isInAppBrowser || standalone || !isTopLevelWindow()) {
    if (env.isInAppBrowser && relatedAppConfirmed) {
      relatedAppConfirmed = false;
      syncInstalledFlags();
      notifySubscribers();
    }
    return;
  }

  const navWithRelated = window.navigator as Navigator & {
    getInstalledRelatedApps?: () => Promise<RelatedApp[]>;
  };
  if (typeof navWithRelated.getInstalledRelatedApps !== 'function') return;

  const origin = window.location.origin;
  relatedAppCheckInFlight = true;
  void navWithRelated
    .getInstalledRelatedApps()
    .then((apps) => {
      const matched =
        !deferredPrompt &&
        Array.isArray(apps) &&
        apps.some((app) => matchesThisWebApp(app, origin));

      if (matched !== relatedAppConfirmed) {
        relatedAppConfirmed = matched;
        syncInstalledFlags();
        notifySubscribers();
      }
    })
    .catch(() => {
      // Ignore unsupported / blocked errors; never guess installed state.
    })
    .finally(() => {
      relatedAppCheckInFlight = false;
    });
}

function recheckInstallStatus() {
  const prev = sharedState;
  syncInstalledFlags();
  if (
    prev.isInstalled !== sharedState.isInstalled ||
    prev.isStandalone !== sharedState.isStandalone ||
    prev.isInstallable !== sharedState.isInstallable ||
    prev.isInAppBrowser !== sharedState.isInAppBrowser ||
    prev.inAppName !== sharedState.inAppName
  ) {
    notifySubscribers();
  }
  checkRelatedInstalledApps();
}

export function showPWAToast(message: string, durationMs = 4500) {
  if (typeof window === 'undefined') return;
  if (toastTimer !== null) {
    window.clearTimeout(toastTimer);
    toastTimer = null;
  }
  sharedState = {
    ...sharedState,
    toastMessage: message,
  };
  notifySubscribers();

  toastTimer = window.setTimeout(() => {
    sharedState = {
      ...sharedState,
      toastMessage: null,
    };
    toastTimer = null;
    notifySubscribers();
  }, durationMs);
}

export function dismissPWAToast() {
  if (toastTimer !== null) {
    window.clearTimeout(toastTimer);
    toastTimer = null;
  }
  if (sharedState.toastMessage !== null) {
    sharedState = {
      ...sharedState,
      toastMessage: null,
    };
    notifySubscribers();
  }
}

export function openInstallGuide() {
  if (!sharedState.isGuideOpen) {
    sharedState = { ...sharedState, isGuideOpen: true };
    notifySubscribers();
  }
}

export function closeInstallGuide() {
  if (sharedState.isGuideOpen) {
    sharedState = { ...sharedState, isGuideOpen: false };
    notifySubscribers();
  }
}

function clearChromeFallbackTimer() {
  if (chromeFallbackTimer !== null) {
    window.clearTimeout(chromeFallbackTimer);
    chromeFallbackTimer = null;
  }
}

export const CHROME_INTENT_URL =
  'intent://up-board-class-10-topper.ai.studio#Intent;scheme=https;package=com.android.chrome;end';

const CHROME_FALLBACK_TOAST = 'Upar 3 dots dabao > Open in Chrome chuno';

function copyLinkTextSyncOrAsync(link: string): Promise<boolean> {
  try {
    const input = document.createElement('textarea');
    input.value = link;
    input.setAttribute('readonly', '');
    input.style.position = 'fixed';
    input.style.opacity = '0';
    document.body.appendChild(input);
    input.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(input);
    if (ok) return Promise.resolve(true);
  } catch {
    // fallback to Clipboard API below
  }

  if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
    return navigator.clipboard
      .writeText(link)
      .then(() => true)
      .catch(() => false);
  }
  return Promise.resolve(false);
}

export function openInChrome() {
  if (typeof window === 'undefined') return;
  const currentHref = window.location.href;
  const env = detectEnvironment();

  clearChromeFallbackTimer();
  // Always close the popup immediately when "Chrome Me Kholo" is tapped
  closeInstallGuide();

  const triggerFallbackCopyAndToast = () => {
    void copyLinkTextSyncOrAsync(currentHref).finally(() => {
      showPWAToast(CHROME_FALLBACK_TOAST, 5500);
    });
  };

  try {
    if (env.isAndroid) {
      let leftApp = false;
      const onLeave = () => {
        if (document.visibilityState === 'hidden') {
          leftApp = true;
          clearChromeFallbackTimer();
          document.removeEventListener('visibilitychange', onLeave);
          window.removeEventListener('pagehide', onLeave);
        }
      };
      document.addEventListener('visibilitychange', onLeave);
      window.addEventListener('pagehide', onLeave);

      try {
        const anchor = document.createElement('a');
        anchor.href = CHROME_INTENT_URL;
        anchor.style.display = 'none';
        document.body.appendChild(anchor);
        anchor.click();
        document.body.removeChild(anchor);
      } catch {
        window.location.href = CHROME_INTENT_URL;
      }

      chromeFallbackTimer = window.setTimeout(() => {
        chromeFallbackTimer = null;
        document.removeEventListener('visibilitychange', onLeave);
        window.removeEventListener('pagehide', onLeave);
        if (!leftApp && document.visibilityState === 'visible') {
          triggerFallbackCopyAndToast();
        }
      }, 1100);
      return;
    }

    if (env.isIOS) {
      const parsed = new URL(currentHref);
      const scheme = parsed.protocol === 'http:' ? 'http' : 'https';
      const chromeScheme = scheme === 'https' ? 'googlechromes://' : 'googlechrome://';
      window.location.href = `${chromeScheme}${parsed.host}${parsed.pathname}${parsed.search}${parsed.hash}`;
      chromeFallbackTimer = window.setTimeout(() => {
        chromeFallbackTimer = null;
        if (document.visibilityState === 'visible') {
          triggerFallbackCopyAndToast();
        }
      }, 1000);
      return;
    }

    triggerFallbackCopyAndToast();
  } catch {
    triggerFallbackCopyAndToast();
  }
}

export async function copyCurrentAppLink(silent = false): Promise<boolean> {
  if (typeof window === 'undefined') return false;
  const link = window.location.href;
  const ok = await copyLinkTextSyncOrAsync(link);
  if (!silent) {
    if (ok) {
      showPWAToast('Link copy ho gaya! Ab Chrome me paste karke kholo');
    } else {
      showPWAToast(CHROME_FALLBACK_TOAST);
    }
  }
  return ok;
}

export function openInstalledApp() {
  if (typeof window === 'undefined') return;
  if (detectStandalone()) {
    window.scrollTo({ top: 0, behavior: 'smooth' });
    showPWAToast('App pehle se khula hua hai');
    return;
  }
  showPWAToast('Home Screen par "Topper Batch" icon se bhi app khol sakte ho', 4500);
  window.location.href = '/';
}

function initPWAInstallListeners() {
  if (listenersInitialized || typeof window === 'undefined') return;
  listenersInitialized = true;

  syncInstalledFlags();

  window.addEventListener('beforeinstallprompt', (e: Event) => {
    const env = detectEnvironment();
    if (env.isInAppBrowser) {
      // Never treat in-app browser WebView as natively installable
      return;
    }
    e.preventDefault();
    deferredPrompt = e as BeforeInstallPromptEvent;
    // The browser explicitly offered to install, so it is definitely NOT installed right now.
    relatedAppConfirmed = false;
    sessionAppInstalled = false;
    syncInstalledFlags();
    notifySubscribers();
  });

  window.addEventListener('appinstalled', () => {
    const env = detectEnvironment();
    if (env.isInAppBrowser) return;
    deferredPrompt = null;
    sessionAppInstalled = true;
    syncInstalledFlags();
    sharedState = { ...sharedState, isGuideOpen: false };
    notifySubscribers();
    showPWAToast('App Install Ho Gaya! Ab "App Kholo" dabao ya Home Screen dekho');
  });

  try {
    const mediaQuery = window.matchMedia('(display-mode: standalone)');
    const onDisplayModeChange = (event: MediaQueryListEvent) => {
      if (event.matches) {
        deferredPrompt = null;
      } else {
        sessionAppInstalled = false;
      }
      recheckInstallStatus();
    };
    if (typeof mediaQuery.addEventListener === 'function') {
      mediaQuery.addEventListener('change', onDisplayModeChange);
    }
  } catch {
    // ignore unsupported matchMedia
  }

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      clearChromeFallbackTimer();
    } else if (document.visibilityState === 'visible') {
      recheckInstallStatus();
    }
  });

  window.addEventListener('pagehide', () => {
    clearChromeFallbackTimer();
  });

  window.addEventListener('pageshow', () => {
    recheckInstallStatus();
  });

  window.addEventListener('focus', () => {
    recheckInstallStatus();
  });

  // Strict initial check — never guesses based on localStorage or missing beforeinstallprompt.
  checkRelatedInstalledApps();
}

// Capture beforeinstallprompt immediately before any React view mounts
if (typeof window !== 'undefined') {
  initPWAInstallListeners();
}

export function usePWAInstall() {
  const [state, setState] = useState<PWAInstallState>(() => {
    initPWAInstallListeners();
    return sharedState;
  });

  useEffect(() => {
    initPWAInstallListeners();
    subscribers.add(setState);
    recheckInstallStatus();
    setState(sharedState);
    return () => {
      subscribers.delete(setState);
    };
  }, []);

  const promptInstall = useCallback(async (): Promise<InstallPromptResult> => {
    const env = detectEnvironment();

    // Inside Instagram / Facebook / WhatsApp / WebView: ALWAYS guide to Chrome first.
    if (env.isInAppBrowser) {
      openInstallGuide();
      return 'unavailable';
    }

    if (detectStandalone()) {
      deferredPrompt = null;
      syncInstalledFlags();
      notifySubscribers();
      showPWAToast('App khula hua hai');
      return 'accepted';
    }

    if (!deferredPrompt) {
      // Never claim "App Pehle Se Install Hai" — guide the user to real Chrome install!
      openInstallGuide();
      return 'unavailable';
    }

    const promptEvent = deferredPrompt;
    deferredPrompt = null;
    syncInstalledFlags();
    notifySubscribers();

    try {
      await promptEvent.prompt();
      const { outcome } = await promptEvent.userChoice;
      if (outcome === 'accepted') {
        // Do NOT mark sessionAppInstalled = true here!
        // Only the genuine browser 'appinstalled' event confirms installation finished.
        showPWAToast('Install shuru ho gaya — poora hone par Home Screen par icon aa jayega', 4500);
        return 'accepted';
      }
      return 'dismissed';
    } catch {
      openInstallGuide();
      return 'unavailable';
    }
  }, []);

  return {
    isInstallable: state.isInstallable,
    isInstalled: state.isInstalled,
    isStandalone: state.isStandalone,
    isIOS: state.isIOS,
    isAndroid: state.isAndroid,
    isInAppBrowser: state.isInAppBrowser,
    inAppName: state.inAppName,
    isGuideOpen: state.isGuideOpen,
    toastMessage: state.toastMessage,
    promptInstall,
    openInChrome,
    copyLink: copyCurrentAppLink,
    openInstalledApp,
    openGuide: openInstallGuide,
    closeGuide: closeInstallGuide,
    showToast: showPWAToast,
    dismissToast: dismissPWAToast,
  };
}
