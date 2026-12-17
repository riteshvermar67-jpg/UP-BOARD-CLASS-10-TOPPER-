import { useState } from 'react';
import { Download, Share, Smartphone, X } from 'lucide-react';
import type { Language } from '../types.ts';
import { t } from '../lib/api.ts';
import { usePWAInstall } from '../hooks/usePWAInstall.ts';

interface PWAInstallButtonProps {
  lang: Language;
}

export function PWAInstallButton({ lang }: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, promptInstall } = usePWAInstall();
  const [showGuideModal, setShowGuideModal] = useState(false);

  if (isInstalled) return null;

  const handleClick = () => {
    if (isInstallable) {
      void promptInstall();
      return;
    }
    setShowGuideModal(true);
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className="inline-flex min-h-[38px] items-center gap-1 rounded-xl border border-[#D9A93E]/60 bg-[#0D1E3E] px-2 sm:px-3 py-1.5 text-[11px] sm:text-xs font-semibold text-[#F6DC8C] transition-colors hover:border-[#E8BE59] hover:bg-[#132952] whitespace-nowrap shrink-0"
        title={t(lang, 'मोबाइल ऐप इंस्टॉल करें', 'Install mobile app')}
      >
        <Download className="h-3.5 w-3.5 shrink-0" />
        <span className="sm:hidden">{t(lang, 'इंस्टॉल', 'Install')}</span>
        <span className="hidden sm:inline">{t(lang, 'ऐप इंस्टॉल', 'Install App')}</span>
      </button>

      {showGuideModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label={t(lang, 'PWA ऐप इंस्टॉल गाइड', 'PWA App Install Guide')}
        >
          <div className="w-full max-w-sm rounded-2xl border border-[#1E3766] bg-[#0B1730] p-5 text-[#F4F1E8] shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2">
                <Smartphone className="h-4 w-4 text-[#E8BE59]" />
                <h3 className="text-base font-bold text-[#F6DC8C]">
                  {isIOS
                    ? t(lang, 'iPhone / iPad पर इंस्टॉल करें', 'Install on Home Screen')
                    : t(lang, 'Android Chrome ऐप इंस्टॉल गाइड', 'Android Chrome Install Guide')}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowGuideModal(false)}
                className="rounded-lg p-1 text-[#959BB0] hover:bg-[#15284D] hover:text-white"
                aria-label={t(lang, 'बंद करें', 'Close')}
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {isIOS ? (
              <ol className="mt-3 space-y-2 text-sm text-[#C7C4B8]">
                <li className="flex items-center gap-2">
                  <span>1.</span>
                  <span>{t(lang, 'Safari के नीचे Share बटन दबाएँ', 'Tap the Share button in Safari')}</span>
                  <Share className="h-4 w-4 shrink-0 text-[#E8BE59]" />
                </li>
                <li>
                  2. {t(lang, '"Add to Home Screen" चुनें और Add दबाएँ।', 'Select "Add to Home Screen" and tap Add.')}
                </li>
              </ol>
            ) : (
              <div className="mt-3 space-y-2.5 text-sm text-[#C7C4B8]">
                <p>
                  {t(
                    lang,
                    'यह ऐप Android Chrome PWA मानकों के लिए तैयार है। इंस्टॉल करने के लिए:',
                    'This app is configured for Android Chrome PWA installation:'
                  )}
                </p>
                <ol className="space-y-1.5 text-xs sm:text-sm">
                  <li>
                    1. {t(lang, 'ऐप को सीधे HTTPS लिंक पर Chrome में खोलें (इफ़्रेम प्रीव्यू के बाहर)।', 'Open the direct HTTPS URL in Android Chrome (outside embedded preview frames).')}
                  </li>
                  <li>
                    2. {t(lang, 'ऊपर-दाएँ ⋮ मेन्यू दबाएँ और "Install app" या "Add to Home screen" चुनें।', 'Tap the top-right ⋮ menu and select "Install app" or "Add to Home screen".')}
                  </li>
                </ol>
              </div>
            )}

            <button
              type="button"
              onClick={() => setShowGuideModal(false)}
              className="mt-5 w-full rounded-xl bg-[#D9A93E] py-2.5 text-xs font-bold text-[#071124] hover:bg-[#E8BE59]"
            >
              {t(lang, 'समझ गया', 'Got it')}
            </button>
          </div>
        </div>
      )}
    </>
  );
}
