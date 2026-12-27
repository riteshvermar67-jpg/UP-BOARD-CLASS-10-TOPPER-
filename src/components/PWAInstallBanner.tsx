import { useState } from 'react';
import { Copy, Download, ExternalLink, Smartphone, X } from 'lucide-react';
import type { Language } from '../types.ts';
import { t } from '../lib/api.ts';
import { usePWAInstall } from '../hooks/usePWAInstall.ts';

const BANNER_DISMISSED_KEY = 'topper_pwa_banner_dismissed_session';

interface PWAInstallBannerProps {
  lang: Language;
}

export function PWAInstallBanner({ lang }: PWAInstallBannerProps) {
  const {
    isInstalled,
    isInstallable,
    isInAppBrowser,
    inAppName,
    promptInstall,
    openInChrome,
    copyLink,
  } = usePWAInstall();
  const [dismissed, setDismissed] = useState<boolean>(() => {
    try {
      return window.sessionStorage.getItem(BANNER_DISMISSED_KEY) === '1';
    } catch {
      return false;
    }
  });

  // Never show install banner if the browser truly confirmed the app is installed outside in-app browsers
  if (isInstalled && !isInAppBrowser) return null;

  // When opened inside Instagram / Facebook / WhatsApp, ALWAYS show the prominent "Chrome Me Kholo" banner
  if (isInAppBrowser) {
    const label = inAppName || 'App Browser';
    return (
      <div
        role="region"
        aria-label="Chrome Me Kholo"
        className="mx-auto mt-3 w-full max-w-7xl px-4 sm:px-6"
      >
        <div className="flex flex-col gap-3 rounded-2xl border-2 border-[#FF6B00] bg-gradient-to-r from-[#24130A] via-[#0F203F] to-[#24130A] p-4 shadow-xl">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#FF6B00]/60 bg-[#FF6B00]/20 text-[#FFB380]">
              <ExternalLink className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-extrabold text-[#F6DC8C] sm:text-base">
                {label} me App Install nahi hota — Chrome Me Kholo
              </p>
              <p className="mt-0.5 text-xs text-[#E5E2D6]">
                Neeche button dabao, Chrome me khulne ke baad &quot;App Install Karo&quot; se home
                screen par asli icon ban jayega.
              </p>
            </div>
          </div>

          <div className="flex flex-col gap-2 sm:flex-row">
            <button
              type="button"
              onClick={openInChrome}
              className="flex min-h-[48px] flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#FF6B00] px-5 py-3 text-base font-extrabold text-white shadow-lg transition-colors hover:bg-[#ff7f24] active:scale-[0.99]"
            >
              <ExternalLink className="h-5 w-5 shrink-0" />
              <span>Chrome Me Kholo</span>
            </button>
            <button
              type="button"
              onClick={() => void copyLink()}
              className="flex min-h-[44px] cursor-pointer items-center justify-center gap-2 rounded-xl border border-[#2C4E8A] bg-[#0D1E3E] px-4 py-2 text-xs font-bold text-[#F6DC8C] hover:bg-[#132952]"
            >
              <Copy className="h-4 w-4 shrink-0" />
              <span>Link Copy Karo</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Outside in-app browsers, show the dismissible top banner when native prompt is ready
  if (!isInstallable || dismissed) return null;

  const handleDismiss = () => {
    setDismissed(true);
    try {
      window.sessionStorage.setItem(BANNER_DISMISSED_KEY, '1');
    } catch {
      // ignore storage errors
    }
  };

  const handleInstallClick = async () => {
    await promptInstall();
  };

  return (
    <div
      role="region"
      aria-label={t(lang, 'ऐप इंस्टॉल करें', 'Install App')}
      className="mx-auto mt-3 w-full max-w-7xl px-4 sm:px-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#FF6B00]/55 bg-gradient-to-r from-[#1A1328] via-[#0F203F] to-[#1A1328] px-4 py-3 shadow-lg">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#FF6B00]/60 bg-[#FF6B00]/15 text-[#FFB380]">
            <Smartphone className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <p className="truncate text-xs font-extrabold text-[#F6DC8C] sm:text-sm">
              {t(
                lang,
                'MR, RITESH BABU KA TOPPER BATCH इंस्टॉल करें',
                'Install MR, RITESH BABU KA TOPPER BATCH'
              )}
            </p>
            <p className="text-[11px] text-[#C7C4B8]">
              {t(
                lang,
                'मोबाइल Home Screen पर तेज़ और पूरा ऐप अनुभव',
                'Fast, full-screen app experience on your Home Screen'
              )}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={() => void handleInstallClick()}
            className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-xl bg-[#FF6B00] px-4 py-2 text-xs font-extrabold text-white transition-colors hover:bg-[#ff7f24]"
          >
            <Download className="h-4 w-4 shrink-0" />
            <span>App Install Karo</span>
          </button>
          <button
            type="button"
            onClick={handleDismiss}
            aria-label={t(lang, 'बंद करें', 'Dismiss')}
            className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl border border-[#1E3766] bg-[#071124] text-[#C7C4B8] hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
