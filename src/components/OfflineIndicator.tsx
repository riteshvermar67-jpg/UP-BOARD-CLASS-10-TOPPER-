import { WifiOff } from 'lucide-react';
import type { Language } from '../types.ts';
import { t } from '../lib/api.ts';
import { useOnlineStatus } from '../hooks/useOnlineStatus.ts';

interface OfflineIndicatorProps {
  lang: Language;
}

export function OfflineIndicator({ lang }: OfflineIndicatorProps) {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="border-b border-amber-500/40 bg-amber-500/15 px-4 py-2 text-center text-xs font-medium text-amber-200"
    >
      <span className="inline-flex items-center justify-center gap-2">
        <WifiOff className="h-3.5 w-3.5 shrink-0 text-amber-300" />
        <span>
          {t(
            lang,
            'आप अभी ऑफ़लाइन हैं — कैश की गई ऐप स्क्रीन उपलब्ध है। लाइव सिंक और टेस्ट के लिए इंटरनेट जोड़ें।',
            'You are currently offline — cached app shell is available. Reconnect for live sync and tests.'
          )}
        </span>
      </span>
    </div>
  );
}
