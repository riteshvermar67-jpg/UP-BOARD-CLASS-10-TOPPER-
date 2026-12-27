import { useEffect, useState } from 'react';
import { CheckCircle2, Mail, Send } from 'lucide-react';
import type { Language } from '../types.ts';
import { apiRequest, t } from '../lib/api.ts';

export const SUPPORT_EMAIL = 'supportmritesh06@gmail.com';
export const SUPPORT_MAILTO = `mailto:${SUPPORT_EMAIL}`;

export interface SupportAvailabilityState {
  loaded: boolean;
  available: boolean;
  phone: string | null;
  telHref: string | null;
  windowLabel: string;
  unavailableMessage: string;
  callClosedMessage: string;
}

const DEFAULT_UNAVAILABLE_MSG =
  'किसी भी सहायता या डाउट के लिए आप हमें सीधे Gmail (supportmritesh06@gmail.com) पर मेल करें या नीचे मैसेज लिखकर भेजें।';
const DEFAULT_UNAVAILABLE_MSG_EN =
  'For any help or doubt, please email us at supportmritesh06@gmail.com or write your message below.';
const DEFAULT_CALL_CLOSED_MSG = 'किसी भी सहायता के लिए हमें मेल करें: supportmritesh06@gmail.com';
const DEFAULT_CALL_CLOSED_MSG_EN = 'Email us anytime at supportmritesh06@gmail.com';

const INITIAL_STATE: SupportAvailabilityState = {
  loaded: false,
  available: false,
  phone: null,
  telHref: null,
  windowLabel: 'Subah 7:00 AM – 8:00 AM aur Shaam 6:00 PM – 8:00 PM (IST)',
  unavailableMessage: DEFAULT_UNAVAILABLE_MSG,
  callClosedMessage: DEFAULT_CALL_CLOSED_MSG,
};

let sharedState: SupportAvailabilityState = INITIAL_STATE;
const listeners = new Set<(next: SupportAvailabilityState) => void>();
let pollStarted = false;
let fetchInFlight = false;

async function refreshSupportAvailability() {
  if (fetchInFlight) return;
  fetchInFlight = true;
  try {
    const res = await fetch('/api/support-availability', {
      cache: 'no-store',
      credentials: 'same-origin',
    });
    if (!res.ok) return;
    const data = await res.json();
    const isAvailable = Boolean(data?.available && data?.phone && data?.telHref);
    sharedState = {
      loaded: true,
      available: isAvailable,
      phone: isAvailable ? String(data.phone) : null,
      telHref: isAvailable ? String(data.telHref) : null,
      windowLabel: String(data?.windowLabel || 'Subah 7:00 AM – 8:00 AM aur Shaam 6:00 PM – 8:00 PM (IST)'),
      unavailableMessage: String(data?.unavailableMessage || DEFAULT_UNAVAILABLE_MSG),
      callClosedMessage: String(data?.callClosedMessage || DEFAULT_CALL_CLOSED_MSG),
    };
    for (const cb of listeners) cb(sharedState);
  } catch {
    if (!sharedState.loaded) {
      sharedState = { ...INITIAL_STATE, loaded: true };
      for (const cb of listeners) cb(sharedState);
    }
  } finally {
    fetchInFlight = false;
  }
}

function ensureSupportPolling() {
  if (pollStarted || typeof window === 'undefined') return;
  pollStarted = true;
  refreshSupportAvailability();
  window.setInterval(refreshSupportAvailability, 60_000);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      refreshSupportAvailability();
    }
  });
}

export function useSupportAvailability(): SupportAvailabilityState {
  const [state, setState] = useState<SupportAvailabilityState>(sharedState);

  useEffect(() => {
    listeners.add(setState);
    ensureSupportPolling();
    if (!sharedState.loaded) {
      refreshSupportAvailability();
    } else {
      setState(sharedState);
    }
    return () => {
      listeners.delete(setState);
    };
  }, []);

  return state;
}

export function SupportDoubtBox({
  sourcePage,
  compact = false,
  lang = 'hi',
}: {
  sourcePage: string;
  compact?: boolean;
  lang?: Language;
}) {
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    const trimmed = message.trim();
    if (trimmed.length < 2) {
      setFeedback({
        type: 'error',
        text: t(lang, 'Kripya apna doubt likhein.', 'Please enter your doubt.'),
      });
      return;
    }
    setSending(true);
    try {
      const res = await apiRequest<{ ok: boolean; reply?: string }>('/api/support-doubt-messages', {
        method: 'POST',
        body: JSON.stringify({
          message: trimmed,
          source_page: sourcePage,
        }),
      });
      setMessage('');
      setFeedback({
        type: 'success',
        text:
          lang === 'en'
            ? '✅ Your message has been sent to Sir!'
            : res?.reply || '✅ Aapka message Sir tak pahunch gaya hai!',
      });
    } catch (err: any) {
      setFeedback({
        type: 'error',
        text:
          err?.message ||
          t(lang, 'Message bhejne me samasya aayi.', 'Failed to send message. Please try again.'),
      });
    } finally {
      setSending(false);
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      className={`rounded-xl border border-[#1E3766] bg-[#071124]/95 ${compact ? 'p-2.5' : 'p-3.5'} space-y-2`}
    >
      <div className={`flex gap-2 ${compact ? 'flex-col sm:flex-row' : 'flex-col sm:flex-row'}`}>
        <input
          type="text"
          maxLength={1500}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          placeholder={t(lang, 'Apna Doubt Likho', 'Write your doubt')}
          className="min-h-[40px] flex-1 rounded-lg border border-[#1E3766] bg-[#0B1830] px-3 text-xs text-[#F4F1E8] placeholder-[#959BB0] outline-none focus:border-[#D9A93E]"
        />
        <button
          type="submit"
          disabled={sending}
          className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg bg-[#D9A93E] px-4 py-2 text-xs font-bold text-[#071124] hover:bg-[#E8BE59] disabled:opacity-60 shrink-0"
        >
          <Send className="h-3.5 w-3.5" />
          <span>{sending ? '...' : t(lang, 'Bhejo', 'Send')}</span>
        </button>
      </div>
      {feedback && (
        <p
          className={`flex items-center gap-1.5 text-xs font-semibold ${
            feedback.type === 'success' ? 'text-emerald-300' : 'text-rose-300'
          }`}
        >
          {feedback.type === 'success' && <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />}
          <span>{feedback.text}</span>
        </p>
      )}
    </form>
  );
}

export function SupportCallButton({
  className = '',
  size = 'md',
  lang = 'hi',
}: {
  className?: string;
  size?: 'sm' | 'md';
  lang?: Language;
}) {
  const paddingClass =
    size === 'sm' ? 'min-h-[38px] px-3.5 py-1.5 text-xs' : 'min-h-[44px] px-5 py-2.5 text-sm';
  const mailLabel = t(lang, 'Mail Karo', 'Mail Now');

  return (
    <a
      href={SUPPORT_MAILTO}
      className={`inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 font-bold text-white transition-colors hover:bg-emerald-500 ${paddingClass} ${className}`}
    >
      <Mail className="h-4 w-4 shrink-0" />
      <span>{mailLabel}</span>
    </a>
  );
}

export function SupportClosedBanner({
  sourcePage,
  compact = false,
  lang = 'hi',
}: {
  sourcePage: string;
  compact?: boolean;
  lang?: Language;
}) {
  return (
    <div className={`space-y-2.5 rounded-xl border border-[#1E3766] bg-[#0B1830]/95 ${compact ? 'p-3' : 'p-4'}`}>
      <p className={`${compact ? 'text-xs' : 'text-sm'} leading-relaxed font-medium text-[#F4F1E8]`}>
        {lang === 'en' ? DEFAULT_UNAVAILABLE_MSG_EN : DEFAULT_UNAVAILABLE_MSG}
      </p>
      <SupportDoubtBox sourcePage={sourcePage} compact={compact} lang={lang} />
      <SupportCallButton size={compact ? 'sm' : 'md'} lang={lang} />
    </div>
  );
}
