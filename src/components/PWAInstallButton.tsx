import { Download, ExternalLink } from 'lucide-react';
import type { Language } from '../types.ts';
import { t } from '../lib/api.ts';
import { usePWAInstall } from '../hooks/usePWAInstall.ts';

interface PWAInstallButtonProps {
  lang: Language;
}

export function PWAInstallButton({ lang }: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, isInAppBrowser, promptInstall, openInChrome } =
    usePWAInstall();

  // Only hide when the browser truly confirmed the app is installed outside in-app browsers
  if (isInstalled && !isInAppBrowser) return null;

  if (isInAppBrowser) {
    return (
      <button
        type="button"
        onClick={openInChrome}
        className="inline-flex min-h-[38px] cursor-pointer items-center gap-1 rounded-xl border border-[#FF6B00]/80 bg-[#FF6B00]/15 px-2.5 sm:px-3 py-1.5 text-[11px] sm:text-xs font-bold text-[#FFB380] transition-colors hover:bg-[#FF6B00]/25 whitespace-nowrap shrink-0"
        title="Chrome Me Kholo"
      >
        <ExternalLink className="h-3.5 w-3.5 shrink-0" />
        <span className="sm:hidden">Chrome</span>
        <span className="hidden sm:inline">Chrome Me Kholo</span>
      </button>
    );
  }

  // Show Install App button ONLY when installation is actually available (beforeinstallprompt or iOS Safari)
  if (!isInstallable && !isIOS) return null;

  const handleClick = async () => {
    await promptInstall();
  };

  return (
    <button
      type="button"
      onClick={() => void handleClick()}
      className="inline-flex min-h-[38px] cursor-pointer items-center gap-1 rounded-xl border border-[#D9A93E]/60 bg-[#0D1E3E] px-2 sm:px-3 py-1.5 text-[11px] sm:text-xs font-semibold text-[#F6DC8C] transition-colors hover:border-[#E8BE59] hover:bg-[#132952] whitespace-nowrap shrink-0"
      title={t(lang, 'मोबाइल ऐप इंस्टॉल करें', 'Install mobile app')}
    >
      <Download className="h-3.5 w-3.5 shrink-0" />
      <span className="sm:hidden">{t(lang, 'इंस्टॉल', 'Install')}</span>
      <span className="hidden sm:inline">{t(lang, 'App Install Karo', 'Install App')}</span>
    </button>
  );
}
