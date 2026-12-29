import { useEffect, useState } from 'react';
import {
  Check,
  GraduationCap,
  LogOut,
  MessageSquare,
  Moon,
  Palette,
  Send,
  Share2,
  ShieldCheck,
  Star,
  Sun,
  X,
} from 'lucide-react';
import { BrandLogo } from './BrandLogo.tsx';
import {
  THEME_OPTIONS,
  getSavedMode,
  getSavedTheme,
  saveAndApplyTheme,
  type AppDisplayMode,
  type AppThemeId,
} from '../lib/theme.ts';
import { apiRequest } from '../lib/api.ts';

interface Props {
  open: boolean;
  onClose: () => void;
  classLevel?: '10' | '12';
  onChangeClass?: () => void;
  onLogout?: () => void;
}

const SHARE_TEXT_PREFIX = 'UP Board Class 10 Topper App Download Karo - Sirf Rs 49 me - ';
const DEFAULT_LIVE_APP_URL =
  'https://ais-pre-y2j7ujmgptjqpiq2pgctho-704546041249.asia-east1.run.app';
function getLiveShareUrl(): string {
  if (typeof window !== 'undefined' && window.location?.origin) {
    const origin = window.location.origin;
    if (/^https?:\/\//i.test(origin) && !/localhost|127\.0\.0\.1/i.test(origin)) {
      return origin;
    }
  }
  return DEFAULT_LIVE_APP_URL;
}
const WHATSAPP_NUMBER = '917458901336';
const PRIVACY_TEXT =
  'हम आपका नाम, मोबाइल नंबर और कक्षा सिर्फ आपके बैच के लिए लेते हैं। हम आपका डेटा किसी को बेचते नहीं हैं और किसी के साथ शेयर नहीं करते। आपका मोबाइल नंबर किसी अन्य छात्र को नहीं दिखता (दिखने पर भी 95654XXXXX जैसा छिपा रहता है) और भुगतान स्क्रीनशॉट सिर्फ Admin देखते हैं।';

type ActivePopup = 'none' | 'feedback' | 'privacy' | 'rate';

export function SideMenuDrawer({ open, onClose, classLevel = '10', onChangeClass, onLogout }: Props) {
  const [theme, setTheme] = useState<AppThemeId>(() => getSavedTheme());
  const [mode, setMode] = useState<AppDisplayMode>(() => getSavedMode());
  const [shareFeedback, setShareFeedback] = useState<string>('');
  const [activePopup, setActivePopup] = useState<ActivePopup>('none');

  // Feedback modal state
  const [feedbackText, setFeedbackText] = useState('');

  // Rate modal state
  const [rating, setRating] = useState(5);
  const [ratingComment, setRatingComment] = useState('');
  const [ratingSubmitting, setRatingSubmitting] = useState(false);
  const [ratingError, setRatingError] = useState('');
  const [ratingSubmitted, setRatingSubmitted] = useState(false);

  const isDarkMode = mode === 'dark';

  // Sync saved preferences when drawer opens
  useEffect(() => {
    if (open) {
      setTheme(getSavedTheme());
      setMode(getSavedMode());
      setShareFeedback('');
    }
  }, [open]);

  // Close drawer or popup on Escape
  useEffect(() => {
    if (!open && activePopup === 'none') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (activePopup !== 'none') {
          setActivePopup('none');
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, activePopup, onClose]);

  const handleSelectTheme = (nextTheme: AppThemeId) => {
    setTheme(nextTheme);
    saveAndApplyTheme(nextTheme, mode);
  };

  const handleSelectMode = (nextMode: AppDisplayMode) => {
    setMode(nextMode);
    saveAndApplyTheme(theme, nextMode);
  };

  const handleToggleDarkMode = () => {
    const nextMode: AppDisplayMode = isDarkMode ? 'light' : 'dark';
    setMode(nextMode);
    saveAndApplyTheme(theme, nextMode);
  };

  const handleShareApp = async () => {
    setShareFeedback('');
    const shareText = `${SHARE_TEXT_PREFIX}${getLiveShareUrl()}`;
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: 'UP Board Class 10 Topper App',
          text: shareText,
        });
        return;
      } catch (err: any) {
        if (err?.name === 'AbortError') return;
      }
    }
    try {
      await navigator.clipboard.writeText(shareText);
      setShareFeedback('Share link copy ho gaya! Ab WhatsApp ya doston ko bhej dein.');
    } catch {
      setShareFeedback(shareText);
    }
  };

  const trimmedFeedback = feedbackText.trim();
  const feedbackWhatsAppHref = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(
    `Feedback for UP Board Class 10 Topper App:\n${trimmedFeedback || 'Mujhe App me kuch sujhav dena hai.'}`
  )}`;

  const trimmedRatingComment = ratingComment.trim();
  const rateWhatsAppHref = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(
    `App Rating: ${rating}/5 Star (Class ${classLevel})\n${trimmedRatingComment || 'Mujhe UP Board Topper App ke baare me feedback dena hai.'}`
  )}`;

  const handleSubmitRating = async () => {
    if (ratingSubmitting) return;
    setRatingSubmitting(true);
    setRatingError('');
    try {
      const res = await apiRequest<{ ok?: boolean; id?: number; error?: string }>(
        '/api/app-ratings',
        {
          method: 'POST',
          body: JSON.stringify({
            rating,
            feedback: trimmedRatingComment,
            class_level: classLevel,
          }),
        }
      );
      if (res?.ok && res?.id) {
        setRatingSubmitted(true);
      } else {
        setRatingError(res?.error || 'Rating save nahi ho payi — kripya dobara koshish karein.');
      }
    } catch (err: any) {
      setRatingError(err?.message || 'Rating save nahi ho payi — kripya dobara koshish karein.');
    } finally {
      setRatingSubmitting(false);
    }
  };

  const openPopup = (popup: ActivePopup) => {
    onClose();
    if (popup === 'rate') {
      setRatingSubmitted(false);
      setRatingComment('');
      setRatingError('');
      setRatingSubmitting(false);
    }
    if (popup === 'feedback') {
      setFeedbackText('');
    }
    setActivePopup(popup);
  };

  return (
    <>
      {/* Left-Side Slide Drawer */}
      {open && (
        <div
          className="fixed inset-0 z-50 flex"
          role="dialog"
          aria-modal="true"
          aria-label="App Menu"
        >
          {/* Backdrop */}
          <div
            className="fixed inset-0 bg-black/70 backdrop-blur-sm transition-opacity"
            onClick={onClose}
          />

          {/* Drawer Panel */}
          <aside className="relative z-10 flex h-full w-[290px] max-w-[84vw] flex-col border-r border-[#1E3766] bg-[#071124] shadow-2xl">
            {/* Drawer Header */}
            <div className="flex items-center justify-between gap-2 border-b border-[#1E3766] bg-[#0B1830] px-4 py-4">
              <div className="flex min-w-0 items-center gap-2.5">
                <BrandLogo variant="icon" size="sm" />
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold text-[#F6DC8C]">
                    UP Board Topper
                  </p>
                  <p className="truncate text-[11px] text-[#959BB0]">
                    {`Class ${classLevel}th · Menu`}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close Menu"
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#1E3766] bg-[#071124] text-[#C7C4B8] hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Menu Items with Thin Divider Lines */}
            <nav className="flex-1 overflow-y-auto divide-y divide-[#1E3766]/70 px-2 py-2">
              {/* 1. Theme / App Ka Color — 6 Round Color Buttons */}
              <div className="px-2 py-3">
                <div className="mb-3 flex items-center justify-between gap-2 px-1">
                  <span className="flex items-center gap-2.5 text-sm font-semibold text-[#F4F1E8]">
                    <Palette className="h-5 w-5 shrink-0 text-[#E8BE59]" />
                    <span>Theme / App Ka Color</span>
                  </span>
                  <span className="text-[11px] font-semibold text-[#959BB0]">
                    {THEME_OPTIONS.find((opt) => opt.id === theme)?.label || 'Blue'}
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  {THEME_OPTIONS.map((opt) => {
                    const active = theme === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => handleSelectTheme(opt.id)}
                        aria-pressed={active}
                        aria-label={opt.label}
                        className={`flex flex-col items-center gap-1.5 rounded-xl border px-2 py-2.5 text-[11px] font-semibold transition-all ${
                          active
                            ? 'border-[#D9A93E] bg-[#0B1830] text-[#F6DC8C] scale-[1.03]'
                            : 'border-[#1E3766] bg-[#0B1830]/60 text-[#C7C4B8] hover:border-[#D9A93E]/60'
                        }`}
                      >
                        <span
                          className="relative flex h-9 w-9 items-center justify-center rounded-full border-2 shadow-sm"
                          style={{
                            backgroundColor: opt.swatch,
                            borderColor: active ? '#FFFFFF' : opt.ring,
                          }}
                        >
                          {active && <Check className="h-4 w-4 text-white stroke-[3]" />}
                        </span>
                        <span>{opt.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 2. Light Mode / Dark Mode + ON / OFF Switch */}
              <div className="px-2 py-3 space-y-2.5">
                <button
                  type="button"
                  role="switch"
                  aria-checked={isDarkMode}
                  onClick={handleToggleDarkMode}
                  className="flex min-h-[46px] w-full items-center justify-between gap-3 rounded-xl px-2 py-2 text-left text-sm font-semibold text-[#F4F1E8] transition-colors hover:bg-[#0B1830]"
                >
                  <span className="flex items-center gap-2.5">
                    {isDarkMode ? (
                      <Moon className="h-5 w-5 shrink-0 text-[#E8BE59]" />
                    ) : (
                      <Sun className="h-5 w-5 shrink-0 text-[#E8BE59]" />
                    )}
                    <span>{isDarkMode ? 'Dark Mode' : 'Light Mode'}</span>
                  </span>
                  <span className="flex items-center gap-2">
                    <span className="text-[11px] font-bold text-[#959BB0]">
                      {isDarkMode ? 'ON' : 'OFF'}
                    </span>
                    <span
                      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors ${
                        isDarkMode
                          ? 'border-[#E8BE59] bg-[#D9A93E]'
                          : 'border-[#1E3766] bg-[#0B1830]'
                      }`}
                    >
                      <span
                        className={`inline-block h-4 w-4 transform rounded-full transition-transform ${
                          isDarkMode
                            ? 'translate-x-5 bg-[#071124]'
                            : 'translate-x-1 bg-[#C7C4B8]'
                        }`}
                      />
                    </span>
                  </span>
                </button>

                <div className="grid grid-cols-2 gap-2 px-1">
                  <button
                    type="button"
                    onClick={() => handleSelectMode('light')}
                    aria-pressed={mode === 'light'}
                    className={`flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border px-2.5 text-xs font-bold transition-all ${
                      mode === 'light'
                        ? 'border-[#D9A93E] bg-[#D9A93E] text-[#071124]'
                        : 'border-[#1E3766] bg-[#0B1830] text-[#C7C4B8] hover:border-[#D9A93E]/60'
                    }`}
                  >
                    <Sun className="h-4 w-4 shrink-0" />
                    <span>Light Mode</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSelectMode('dark')}
                    aria-pressed={mode === 'dark'}
                    className={`flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border px-2.5 text-xs font-bold transition-all ${
                      mode === 'dark'
                        ? 'border-[#D9A93E] bg-[#D9A93E] text-[#071124]'
                        : 'border-[#1E3766] bg-[#0B1830] text-[#C7C4B8] hover:border-[#D9A93E]/60'
                    }`}
                  >
                    <Moon className="h-4 w-4 shrink-0" />
                    <span>Dark Mode</span>
                  </button>
                </div>
              </div>

              {/* Class Badlo (Switch between Class 10th & Class 12th) */}
              {onChangeClass && (
                <div className="py-1">
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onChangeClass();
                    }}
                    className="flex min-h-[50px] w-full items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-semibold text-[#F4F1E8] transition-colors hover:bg-[#0B1830]"
                  >
                    <span className="flex items-center gap-3">
                      <GraduationCap className="h-5 w-5 shrink-0 text-[#E8BE59]" />
                      <span>Class Badlo</span>
                    </span>
                    <span className="text-xs font-bold text-[#F6DC8C]">
                      {`Class ${classLevel}th`}
                    </span>
                  </button>
                </div>
              )}

              {/* 3. Share This App */}
              <div className="py-1">
                <button
                  type="button"
                  onClick={() => void handleShareApp()}
                  className="flex min-h-[50px] w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-semibold text-[#F4F1E8] transition-colors hover:bg-[#0B1830]"
                >
                  <Share2 className="h-5 w-5 shrink-0 text-[#E8BE59]" />
                  <span>Share This App</span>
                </button>
                {shareFeedback && (
                  <p className="mx-3 mb-2 rounded-lg border border-[#D9A93E]/40 bg-[#0B1830] px-2.5 py-2 text-[11px] leading-snug text-[#F6DC8C] break-words">
                    {shareFeedback}
                  </p>
                )}
              </div>

              {/* 4. Feedback for Improvement */}
              <div className="py-1">
                <button
                  type="button"
                  onClick={() => openPopup('feedback')}
                  className="flex min-h-[50px] w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-semibold text-[#F4F1E8] transition-colors hover:bg-[#0B1830]"
                >
                  <MessageSquare className="h-5 w-5 shrink-0 text-[#E8BE59]" />
                  <span>Feedback for Improvement</span>
                </button>
              </div>

              {/* 5. Privacy Policy */}
              <div className="py-1">
                <button
                  type="button"
                  onClick={() => openPopup('privacy')}
                  className="flex min-h-[50px] w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-semibold text-[#F4F1E8] transition-colors hover:bg-[#0B1830]"
                >
                  <ShieldCheck className="h-5 w-5 shrink-0 text-[#E8BE59]" />
                  <span>Privacy Policy</span>
                </button>
              </div>

              {/* 6. Rate It ! Motivate Us */}
              <div className="py-1">
                <button
                  type="button"
                  onClick={() => openPopup('rate')}
                  className="flex min-h-[50px] w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-semibold text-[#F4F1E8] transition-colors hover:bg-[#0B1830]"
                >
                  <Star className="h-5 w-5 shrink-0 text-[#E8BE59]" />
                  <span>Rate It ! Motivate Us</span>
                </button>
              </div>
            </nav>

            {/* Bottom Logout Button */}
            {onLogout && (
              <div className="border-t border-[#1E3766] bg-[#0B1830] p-3">
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onLogout();
                  }}
                  className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-rose-600 px-4 py-2.5 text-sm font-extrabold text-white transition-colors hover:bg-rose-500"
                >
                  <LogOut className="h-4 w-4 shrink-0" />
                  <span>Logout</span>
                </button>
              </div>
            )}
          </aside>
        </div>
      )}

      {/* Feedback Modal */}
      {activePopup === 'feedback' && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="Feedback for Improvement"
          onClick={() => setActivePopup('none')}
        >
          <div
            className="w-full max-w-md space-y-4 rounded-2xl border border-[#D9A93E]/50 bg-[#0B1830] p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 text-base font-bold text-[#F6DC8C]">
                <MessageSquare className="h-5 w-5 text-[#E8BE59]" />
                <span>Feedback for Improvement</span>
              </h2>
              <button
                type="button"
                onClick={() => setActivePopup('none')}
                aria-label="Close"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#1E3766] text-[#C7C4B8] hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <textarea
              value={feedbackText}
              onChange={(e) => setFeedbackText(e.target.value)}
              rows={4}
              placeholder="Apni baat ya sujhav yahan likhein..."
              className="w-full rounded-xl border border-[#1E3766] bg-[#071124] p-3 text-sm text-[#F4F1E8] placeholder-[#959BB0] focus:border-[#D9A93E] focus:outline-none"
            />
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setActivePopup('none')}
                className="min-h-[42px] rounded-xl border border-[#1E3766] bg-[#071124] px-4 text-xs font-semibold text-[#C7C4B8] hover:text-white"
              >
                Cancel
              </button>
              <a
                href={feedbackWhatsAppHref}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => setActivePopup('none')}
                className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-emerald-600 px-4 text-xs font-bold text-white hover:bg-emerald-500"
              >
                <Send className="h-4 w-4" />
                <span>WhatsApp pe Bhejein</span>
              </a>
            </div>
          </div>
        </div>
      )}

      {/* Privacy Policy Popup */}
      {activePopup === 'privacy' && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="Privacy Policy"
          onClick={() => setActivePopup('none')}
        >
          <div
            className="w-full max-w-md space-y-4 rounded-2xl border border-[#D9A93E]/50 bg-[#0B1830] p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 text-base font-bold text-[#F6DC8C]">
                <ShieldCheck className="h-5 w-5 text-[#E8BE59]" />
                <span>Privacy Policy</span>
              </h2>
              <button
                type="button"
                onClick={() => setActivePopup('none')}
                aria-label="Close"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#1E3766] text-[#C7C4B8] hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="rounded-xl border border-[#1E3766] bg-[#071124] p-4 text-sm leading-relaxed text-[#F4F1E8]">
              {PRIVACY_TEXT}
            </p>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setActivePopup('none')}
                className="min-h-[42px] rounded-xl bg-[#D9A93E] px-5 text-xs font-bold text-[#071124] hover:bg-[#E8BE59]"
              >
                OK
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Rate It ! Motivate Us Popup */}
      {activePopup === 'rate' && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="Rate It ! Motivate Us"
          onClick={() => setActivePopup('none')}
        >
          <div
            className="w-full max-w-sm space-y-4 rounded-2xl border border-[#D9A93E]/50 bg-[#0B1830] p-6 text-center shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-bold text-[#F6DC8C]">
                Rate It ! Motivate Us
              </h2>
              <button
                type="button"
                onClick={() => setActivePopup('none')}
                aria-label="Close"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#1E3766] text-[#C7C4B8] hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {ratingSubmitted ? (
              <div className="space-y-3 py-2">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#D9A93E]/20">
                  <Star className="h-6 w-6 fill-[#E8BE59] text-[#E8BE59]" />
                </div>
                <p className="text-lg font-extrabold text-[#F6DC8C]">
                  Dhanyavaad!
                </p>
                <p className="text-sm leading-relaxed text-[#C7C4B8]">
                  Aapki {rating} Star rating{trimmedRatingComment ? ' aur feedback' : ''} save ho gayi hai aur Ritesh Sir ke Admin Inbox me pahunch gayi hai.
                </p>
                <a
                  href={rateWhatsAppHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 text-xs font-bold text-white hover:bg-emerald-500"
                >
                  <Send className="h-3.5 w-3.5" />
                  WhatsApp pe Feedback Bhejein
                </a>
                <button
                  type="button"
                  onClick={() => setActivePopup('none')}
                  className="min-h-[42px] w-full rounded-xl bg-[#D9A93E] px-5 text-xs font-bold text-[#071124] hover:bg-[#E8BE59]"
                >
                  OK
                </button>
              </div>
            ) : (
              <div className="space-y-4 py-1">
                <p className="text-sm font-semibold leading-relaxed text-[#F4F1E8]">
                  Star rating dein aur apna feedback seedha Ritesh Sir tak bhejein
                </p>

                <div className="flex items-center justify-center gap-2">
                  {[1, 2, 3, 4, 5].map((starNum) => (
                    <button
                      key={starNum}
                      type="button"
                      disabled={ratingSubmitting}
                      onClick={() => setRating(starNum)}
                      aria-label={`${starNum} Star`}
                      className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-[#1E3766] bg-[#071124] transition-transform hover:scale-110 active:scale-95 disabled:opacity-60"
                    >
                      <Star
                        className={`h-6 w-6 ${
                          starNum <= rating
                            ? 'fill-[#E8BE59] text-[#E8BE59]'
                            : 'text-[#959BB0]'
                        }`}
                      />
                    </button>
                  ))}
                </div>

                <textarea
                  value={ratingComment}
                  onChange={(e) => setRatingComment(e.target.value)}
                  disabled={ratingSubmitting}
                  rows={3}
                  maxLength={1000}
                  placeholder="Apna sujhav ya feedback likhein (optional)..."
                  className="w-full resize-none rounded-xl border border-[#1E3766] bg-[#071124] px-3 py-2.5 text-left text-sm text-[#F4F1E8] placeholder:text-[#959BB0] focus:border-[#D9A93E] focus:outline-none disabled:opacity-60"
                />

                {ratingError && (
                  <p className="rounded-xl border border-rose-500/40 bg-rose-950/50 px-3 py-2 text-xs font-medium text-rose-200">
                    {ratingError}
                  </p>
                )}

                <div className="space-y-2">
                  <button
                    type="button"
                    disabled={ratingSubmitting}
                    onClick={handleSubmitRating}
                    className="min-h-[44px] w-full rounded-xl bg-[#D9A93E] px-5 text-sm font-bold text-[#071124] hover:bg-[#E8BE59] disabled:opacity-60"
                  >
                    {ratingSubmitting ? 'Save ho raha hai...' : `Submit (${rating} Star)`}
                  </button>
                  <a
                    href={rateWhatsAppHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-600/20 px-4 text-xs font-bold text-emerald-200 hover:bg-emerald-600/30"
                  >
                    <Send className="h-3.5 w-3.5" />
                    WhatsApp pe Feedback Bhejein
                  </a>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
