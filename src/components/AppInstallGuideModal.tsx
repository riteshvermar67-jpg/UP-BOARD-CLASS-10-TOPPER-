import { CheckCircle2, Copy, Download, ExternalLink, MoreVertical, Share2, X } from 'lucide-react';
import type { Language } from '../types.ts';
import { t } from '../lib/api.ts';
import { usePWAInstall } from '../hooks/usePWAInstall.ts';

const INSTALL_GUIDE_CLOSED_KEY = 'installGuideClosed';

export function isInstallGuideClosed(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(INSTALL_GUIDE_CLOSED_KEY) === 'true';
  } catch {
    return false;
  }
}

export function markInstallGuideClosed(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(INSTALL_GUIDE_CLOSED_KEY, 'true');
  } catch {
    // ignore storage errors
  }
}

export function AppInstallGuideModal({ lang = 'hi' }: { lang?: Language }) {
  const {
    isGuideOpen,
    closeGuide,
    isInAppBrowser,
    inAppName,
    isIOS,
    openInChrome,
    copyLink,
  } = usePWAInstall();

  if (!isGuideOpen) return null;

  const browserLabel = inAppName || 'In-App Browser';

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center bg-black/75 p-4"
      role="dialog"
      aria-modal="true"
      aria-label={t(lang, 'App Install Karo', 'Install App')}
      onClick={closeGuide}
    >
      <div
        className="w-full max-w-sm space-y-4 rounded-2xl border-2 border-emerald-500/60 bg-[#0B1830] p-5 text-[#F4F1E8] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-600/20 text-emerald-400">
              {isInAppBrowser ? (
                <ExternalLink className="h-5 w-5" />
              ) : (
                <Download className="h-5 w-5" />
              )}
            </div>
            <h3 className="text-base font-extrabold text-[#F6DC8C]">
              {isInAppBrowser ? 'Chrome Me Kholo' : 'App Install Karo'}
            </h3>
          </div>
          <button
            type="button"
            onClick={closeGuide}
            aria-label={t(lang, 'बंद करें', 'Close')}
            className="inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-[#1E3766] bg-[#071124] text-[#C7C4B8] hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {isInAppBrowser ? (
          <div className="space-y-3 text-sm text-[#E5E2D6]">
            <p>
              Abhi app <span className="font-bold text-[#FFB380]">{browserLabel}</span> ke andar
              khula hai. Yahan se home screen par app install nahi hota.
            </p>
            <p className="text-xs text-[#C7C4B8]">
              Neeche <span className="font-bold text-white">Chrome Me Kholo</span> dabao. Chrome me
              khulne ke baad <span className="font-bold text-emerald-300">App Install Karo</span>{' '}
              dabane se asli icon ban jayega.
            </p>
            <div className="flex flex-col gap-2 pt-1">
              <button
                type="button"
                onClick={openInChrome}
                className="flex min-h-[48px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-3 text-sm font-extrabold text-white shadow-lg transition-colors hover:bg-emerald-500"
              >
                <ExternalLink className="h-4 w-4 shrink-0" />
                <span>Chrome Me Kholo</span>
              </button>
              <button
                type="button"
                onClick={() => void copyLink()}
                className="flex min-h-[42px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-[#2C4E8A] bg-[#0D1E3E] px-4 py-2 text-xs font-bold text-[#F6DC8C] hover:bg-[#132952]"
              >
                <Copy className="h-4 w-4 shrink-0" />
                <span>Link Copy Karo</span>
              </button>
            </div>
          </div>
        ) : isIOS ? (
          <div className="space-y-3 text-sm text-[#E5E2D6]">
            <p className="flex items-start gap-2">
              <Share2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
              <span>
                1. Safari me neeche <span className="font-bold text-white">Share</span> button dabao.
              </span>
            </p>
            <p className="flex items-start gap-2">
              <Download className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
              <span>
                2. <span className="font-bold text-white">Add to Home Screen</span> chuno — asli app
                ka icon home screen par aa jayega.
              </span>
            </p>
          </div>
        ) : (
          <div className="space-y-3 text-sm text-[#E5E2D6]">
            <p className="flex items-start gap-2">
              <MoreVertical className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
              <span>
                1. Chrome me upar right side <span className="font-bold text-white">⋮ (3 dots)</span>{' '}
                menu dabao.
              </span>
            </p>
            <p className="flex items-start gap-2">
              <Download className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
              <span>
                2. <span className="font-bold text-white">Install app</span> ya{' '}
                <span className="font-bold text-white">Add to Home screen</span> dabao — home screen
                par asli icon ban jayega.
              </span>
            </p>
            <p className="text-xs text-[#C7C4B8]">
              Tip: Agar Chrome se bahar ho to link ko Chrome browser me kholo.
            </p>
          </div>
        )}

        <button
          type="button"
          onClick={closeGuide}
          className="w-full cursor-pointer rounded-xl border border-[#1E3766] bg-[#071124] py-2.5 text-sm font-bold text-[#C7C4B8] hover:text-white"
        >
          {t(lang, 'Theek Hai', 'Close')}
        </button>
      </div>
    </div>
  );
}

export function PWAInstallToast({ lang = 'hi' }: { lang?: Language }) {
  const { toastMessage, dismissToast } = usePWAInstall();

  return (
    <>
      <AppInstallGuideModal lang={lang} />
      {toastMessage && (
        <div
          className="fixed bottom-5 left-1/2 z-[85] flex w-[calc(100%-2rem)] max-w-sm -translate-x-1/2 items-center justify-between gap-3 rounded-2xl border-2 border-emerald-400/70 bg-[#0B1830] px-4 py-3 text-sm font-extrabold text-emerald-200 shadow-2xl"
          role="status"
          aria-live="polite"
        >
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-400" />
            <span>
              {lang === 'en' && /App Install Ho Gaya/i.test(toastMessage)
                ? 'App installed! Open it from your Home Screen.'
                : toastMessage}
            </span>
          </div>
          <button
            type="button"
            onClick={dismissToast}
            aria-label="Close"
            className="inline-flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-lg text-[#C7C4B8] hover:bg-[#14284C] hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}
    </>
  );
}
