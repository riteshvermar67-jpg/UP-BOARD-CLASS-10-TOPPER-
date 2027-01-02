import { useRef, useState } from 'react';
import { AlertCircle, ArrowRight, Phone, ShieldCheck, User } from 'lucide-react';
import type { Language, UserProfile } from '../types.ts';
import { APP_BRAND } from '../data/syllabus.ts';
import { apiRequest, setAuthToken, t } from '../lib/api.ts';
import { BrandLogo } from './BrandLogo.tsx';
import {
  captureReferralCodeFromUrl,
  clearSavedReferralCode,
  normalizeReferralCode,
} from '../lib/referral.ts';
import { getClientPhoneModel } from '../lib/deviceModel.ts';

interface Props {
  lang: Language;
  onLangChange: (lang: Language) => void;
  onSuccess: (user: UserProfile, chosenClass?: '10' | '12') => void;
  onOpenAdmin: () => void;
  onOpenPrivacy?: () => void;
}

function getOrCreateDeviceKey(): string {
  try {
    const existing = window.localStorage.getItem('topper_device_key');
    if (existing && /^[a-zA-Z0-9_-]{16,128}$/.test(existing)) {
      return existing;
    }
    const bytes = new Uint8Array(18);
    window.crypto.getRandomValues(bytes);
    const created = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
    window.localStorage.setItem('topper_device_key', created);
    return created;
  } catch {
    return '';
  }
}

export const SAVED_STUDENT_RECORD_KEY = 'topper_saved_student_record';
export const MANUAL_LOGOUT_FLAG_KEY = 'topper_manual_logout';

interface SavedStudentRecord {
  name: string;
  phone: string;
  class_name: string;
  first_login_at: string;
  last_login_at: string;
}

function readSavedStudentRecord(): SavedStudentRecord | null {
  try {
    const raw = window.localStorage.getItem(SAVED_STUDENT_RECORD_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SavedStudentRecord>;
    if (!parsed || typeof parsed.name !== 'string' || typeof parsed.phone !== 'string') return null;
    const digits = parsed.phone.replace(/\D/g, '');
    if (parsed.name.trim().length < 3 || digits.length !== 10) return null;
    return {
      name: parsed.name.trim(),
      phone: digits,
      class_name: parsed.class_name === 'Class 12' ? 'Class 12' : 'Class 10',
      first_login_at: typeof parsed.first_login_at === 'string' ? parsed.first_login_at : new Date().toISOString(),
      last_login_at: typeof parsed.last_login_at === 'string' ? parsed.last_login_at : new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

export function PhoneLoginGate({ lang, onLangChange, onSuccess, onOpenAdmin, onOpenPrivacy }: Props) {
  const [name, setName] = useState(() => readSavedStudentRecord()?.name || '');
  const [phone, setPhone] = useState(() => readSavedStudentRecord()?.phone || '');
  const [referralCode, setReferralCode] = useState(() => captureReferralCodeFromUrl());
  const classLevel: '10' = '10';
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const secretAdminTapsRef = useRef<number[]>([]);

  const handleHiddenAdminTap = () => {
    const now = Date.now();
    const recent = secretAdminTapsRef.current.filter((ts) => now - ts < 2500);
    recent.push(now);
    if (recent.length >= 5) {
      secretAdminTapsRef.current = [];
      onOpenAdmin();
    } else {
      secretAdminTapsRef.current = recent;
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    const cleanName = name.trim();
    const rawDigits = phone.replace(/\D/g, '');
    const className = 'Class 10';

    if (cleanName.length < 3) {
      setError(
        t(
          lang,
          'कृपया कम से कम 3 अक्षरों का अपना नाम लिखें।',
          'Please enter a name with at least 3 letters.'
        )
      );
      return;
    }
    if (rawDigits.length !== 10 || !/^[6-9]\d{9}$/.test(rawDigits)) {
      setError(
        t(
          lang,
          'मोबाइल नंबर ठीक 10 अंकों का होना चाहिए और 6, 7, 8 या 9 से शुरू होना चाहिए।',
          'Mobile number must be exactly 10 digits and start with 6, 7, 8, or 9.'
        )
      );
      return;
    }

    const deviceKey = getOrCreateDeviceKey();
    setLoading(true);
    try {
      const cleanRef = normalizeReferralCode(referralCode);
      const res = await apiRequest<{ token: string; user: UserProfile }>('/api/auth/phone-login', {
        method: 'POST',
        body: JSON.stringify({
          name: cleanName,
          phone: rawDigits,
          class_name: className,
          device_key: deviceKey,
          phone_model: getClientPhoneModel(),
          ...(cleanRef ? { referral_code: cleanRef } : {}),
        }),
      });
      if (cleanRef) clearSavedReferralCode();
      try {
        // Keep student identity safely in localStorage — never delete old records!
        const existingRecord = readSavedStudentRecord();
        const nowIso = new Date().toISOString();
        const savedRecord: SavedStudentRecord = {
          name: cleanName,
          phone: rawDigits,
          class_name: className,
          first_login_at:
            existingRecord && existingRecord.phone === rawDigits
              ? existingRecord.first_login_at
              : res.user?.created_at || nowIso,
          last_login_at: nowIso,
        };
        window.localStorage.setItem(SAVED_STUDENT_RECORD_KEY, JSON.stringify(savedRecord));
        window.localStorage.removeItem(MANUAL_LOGOUT_FLAG_KEY);
        window.localStorage.setItem('topper_selected_class', classLevel);
      } catch {
        // ignore storage errors
      }
      setAuthToken(res.token);
      onSuccess(res.user, classLevel);
    } catch (err: any) {
      setError(err?.message || t(lang, 'लॉगिन नहीं हो सका। पुनः प्रयास करें।', 'Login failed. Please try again.'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col justify-between bg-[#071124] px-4 py-6 text-[#F4F1E8]">
      {/* Top compact bar with Global Language Switch */}
      <div className="mx-auto flex w-full max-w-md items-center justify-between gap-3">
        <div
          onClick={handleHiddenAdminTap}
          className="inline-flex min-w-0 select-none items-center gap-2 font-display text-xs font-bold text-[#F6DC8C] sm:text-sm"
        >
          <BrandLogo variant="icon" size="sm" />
          <span className="truncate">{APP_BRAND}</span>
        </div>
        <div
          className="inline-flex items-center rounded-xl border border-[#1E3766] bg-[#0B1830] p-0.5 shrink-0"
          role="group"
          aria-label="Language"
        >
          <button
            type="button"
            onClick={() => onLangChange('hi')}
            className={`min-h-[30px] rounded-lg px-2.5 text-[11px] font-bold transition-colors ${
              lang === 'hi' ? 'bg-[#D9A93E] text-[#071124]' : 'text-[#C7C4B8] hover:text-white'
            }`}
          >
            हिंदी
          </button>
          <button
            type="button"
            onClick={() => onLangChange('en')}
            className={`min-h-[30px] rounded-lg px-2.5 text-[11px] font-bold transition-colors ${
              lang === 'en' ? 'bg-[#D9A93E] text-[#071124]' : 'text-[#C7C4B8] hover:text-white'
            }`}
          >
            English
          </button>
        </div>
      </div>

      {/* Center Login Card */}
      <div className="mx-auto my-8 w-full max-w-md space-y-6 rounded-2xl border border-[#D9A93E]/45 bg-[#0B1830] p-6 shadow-2xl sm:p-8">
        <div className="space-y-2 text-center">
          <div className="mx-auto flex justify-center">
            <BrandLogo variant="horizontal" size="md" />
          </div>
          <h1 className="pt-2 text-xl font-bold text-[#F4F1E8] sm:text-2xl">
            {t(lang, 'छात्र लॉगिन / साइनअप', 'Student Login / Signup')}
          </h1>
          <p className="text-xs leading-5 text-[#C7C4B8] sm:text-sm">
            {t(
              lang,
              'पढ़ाई शुरू करने के लिए अपना नाम और मोबाइल नंबर डालें।',
              'Enter your Name and Mobile Number to start studying.'
            )}
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <label className="block space-y-1.5">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#F6DC8C]">
              <User className="h-3.5 w-3.5" />
              {t(lang, 'आपका नाम', 'Full Name')}
            </span>
            <input
              type="text"
              required
              autoComplete="name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={t(lang, 'जैसे: राहुल वर्मा', 'e.g. Rahul Verma')}
              className="min-h-[48px] w-full rounded-xl border border-[#1E3766] bg-[#071124] px-4 text-sm text-[#F4F1E8] placeholder:text-[#6B7694] focus:border-[#D9A93E] focus:outline-none"
            />
          </label>

          <label className="block space-y-1.5">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#F6DC8C]">
              <Phone className="h-3.5 w-3.5" />
              {t(lang, 'मोबाइल नंबर', 'Mobile Number')}
            </span>
            <input
              type="tel"
              required
              inputMode="numeric"
              autoComplete="tel"
              maxLength={10}
              value={phone}
              onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
              placeholder={t(lang, '10 अंकों का मोबाइल नंबर', '10 digit mobile number')}
              className="min-h-[48px] w-full rounded-xl border border-[#1E3766] bg-[#071124] px-4 font-mono text-sm tracking-wider text-[#F4F1E8] placeholder:font-sans placeholder:tracking-normal placeholder:text-[#6B7694] focus:border-[#D9A93E] focus:outline-none"
            />
          </label>

          <div className="rounded-xl border border-[#D9A93E]/45 bg-[#071124] px-4 py-2.5 text-center text-xs font-bold text-[#F6DC8C]">
            {t(lang, 'कक्षा 10 · UP Board', 'Class 10 · UP Board')}
          </div>

          <label className="block space-y-1">
            <span className="text-[11px] font-semibold text-[#C7C4B8]">
              {t(lang, 'Referral Code (वैकल्पिक / Optional)', 'Referral Code (Optional)')}
            </span>
            <input
              type="text"
              maxLength={20}
              value={referralCode}
              onChange={(e) => setReferralCode(normalizeReferralCode(e.target.value))}
              placeholder={t(lang, 'जैसे: TOP7K4M9', 'e.g. TOP7K4M9')}
              className="min-h-[40px] w-full rounded-xl border border-[#1E3766] bg-[#071124] px-3.5 font-mono text-xs uppercase tracking-wider text-[#F4F1E8] placeholder:font-sans placeholder:normal-case placeholder:tracking-normal placeholder:text-[#6B7694] focus:border-[#D9A93E] focus:outline-none"
            />
          </label>

          {error && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-rose-500/45 bg-rose-950/45 p-3 text-xs font-semibold text-rose-200"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
              <span>{error}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#D9A93E] px-5 py-3 text-sm font-bold text-[#071124] transition-colors hover:bg-[#E8BE59] disabled:opacity-60"
          >
            <span>
              {loading
                ? t(lang, 'लॉगिन हो रहा है...', 'Logging in...')
                : t(lang, 'लॉगिन / पढ़ाई शुरू करें', 'Login / Start Learning')}
            </span>
            <ArrowRight className="h-4 w-4" />
          </button>

          <p className="text-center text-xs font-medium text-[#C7C4B8]">
            {t(
              lang,
              'Ye login sirf isi phone ke liye hai, koi OTP nahi aayega',
              'This login is only for this phone — no OTP required.'
            )}
          </p>
        </form>

        <div className="space-y-1.5 rounded-xl border border-[#1E3766] bg-[#071124] p-3.5 text-center text-[11px] leading-5 text-[#C7C4B8]">
          <p className="font-semibold text-emerald-300">
            {t(lang, 'पहला Chapter (सभी 6 विषय) बिल्कुल FREE!', 'First Chapter (All 6 Subjects) is FREE!')}
          </p>
          <p>
            {t(
              lang,
              'आपका नाम और मोबाइल नंबर सिर्फ इसी फोन में सुरक्षित रहेगा। किसी और छात्र का डेटा नहीं दिखेगा।',
              'Your Name and Mobile Number stay saved only on this phone. Other students’ data is never shown.'
            )}
          </p>
        </div>
      </div>

      {/* Bottom link: Privacy Policy (public only; Admin access is hidden) */}
      <div className="mx-auto flex w-full max-w-md flex-wrap items-center justify-center gap-3 pb-2 text-[11px] text-[#6B7694]">
        {onOpenPrivacy && (
          <button
            type="button"
            onClick={onOpenPrivacy}
            className="inline-flex items-center gap-1 rounded-lg px-2 py-1 font-semibold text-[#C7C4B8] transition-colors hover:text-[#F6DC8C]"
          >
            <ShieldCheck className="h-3 w-3 text-[#E8BE59]" />
            <span>{t(lang, 'गोपनीयता नीति (Privacy Policy)', 'Privacy Policy')}</span>
          </button>
        )}
      </div>
    </div>
  );
}
