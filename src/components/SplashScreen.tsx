import { useEffect, useState } from 'react';
import { APP_BRAND, APP_BRAND_OWNER, APP_TAGLINE, ACADEMIC_SESSION } from '../data/syllabus.ts';
import type { Language } from '../types.ts';
import { t } from '../lib/api.ts';
import { BrandLogo } from './BrandLogo.tsx';

interface SplashScreenProps {
  lang: Language;
  visible: boolean;
  onFinish: () => void;
}

export function SplashScreen({ lang, visible, onFinish }: SplashScreenProps) {
  const [exiting, setExiting] = useState(false);

  useEffect(() => {
    if (!visible) {
      setExiting(false);
      return;
    }

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const holdMs = prefersReduced ? 900 : 2300;
    const exitMs = prefersReduced ? 120 : 420;

    const exitTimer = window.setTimeout(() => {
      setExiting(true);
    }, holdMs);

    const doneTimer = window.setTimeout(() => {
      onFinish();
    }, holdMs + exitMs);

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') {
        setExiting(true);
        window.setTimeout(onFinish, 180);
      }
    };
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      window.clearTimeout(exitTimer);
      window.clearTimeout(doneTimer);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [visible, onFinish]);

  if (!visible) return null;

  const handleSkip = () => {
    if (exiting) return;
    setExiting(true);
    window.setTimeout(onFinish, 220);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={APP_BRAND}
      className={`fixed inset-0 z-50 flex flex-col items-center justify-center overflow-hidden bg-[#071124] px-6 text-center transition-opacity duration-400 ease-out ${
        exiting ? 'pointer-events-none opacity-0' : 'opacity-100'
      }`}
    >
      {/* Subtle Royal Navy & Warm Academic Gold Ambient Radial Field */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_38%,rgba(217,169,62,0.16),rgba(15,32,63,0.55)_42%,rgba(7,17,36,1)_78%)]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[#D9A93E]/50 to-transparent"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-px bg-gradient-to-r from-transparent via-[#D9A93E]/40 to-transparent"
      />

      {/* Quick Skip Button (accessible touch target >= 44px) */}
      <button
        type="button"
        onClick={handleSkip}
        className="absolute right-4 top-4 z-20 inline-flex min-h-[44px] items-center justify-center rounded-xl border border-[#1E3766] bg-[#0B1830]/85 px-4 text-xs font-semibold text-[#C7C4B8] transition-colors hover:border-[#D9A93E]/60 hover:text-[#F6DC8C] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E8BE59] sm:right-6 sm:top-6"
      >
        {t(lang, 'आगे बढ़ें', 'Skip')}
      </button>

      {/* Main Centered Branding Stage */}
      <div
        className={`relative z-10 flex w-full max-w-lg flex-col items-center transition-transform duration-400 ease-out ${
          exiting ? 'scale-95' : 'scale-100'
        }`}
      >
        {/* Animated App Logo (Book + Graduation Cap + Education Symbol + App Name Ribbon) */}
        <div className="splash-logo-reveal relative flex items-center justify-center">
          <div
            aria-hidden="true"
            className="splash-ring-glow pointer-events-none absolute -inset-4 rounded-full border border-[#D9A93E]/30"
          />
          <BrandLogo variant="emblem" size="lg" />
        </div>

        {/* App Name */}
        <h1 className="splash-fade-up-1 mt-7 font-display text-2xl font-bold tracking-wide text-[#F4F1E8] sm:text-4xl">
          {APP_BRAND}
        </h1>

        {/* Brand Owner Signature */}
        <div className="splash-fade-up-2 mt-3 flex items-center justify-center gap-3">
          <span aria-hidden="true" className="h-px w-8 bg-gradient-to-r from-transparent to-[#D9A93E]/80 sm:w-12" />
          <p className="text-sm font-bold tracking-[0.2em] text-[#E8BE59] sm:text-base">
            {APP_BRAND_OWNER}
          </p>
          <span aria-hidden="true" className="h-px w-8 bg-gradient-to-l from-transparent to-[#D9A93E]/80 sm:w-12" />
        </div>

        {/* Official Tagline */}
        <p className="splash-fade-up-3 mt-4 text-xs font-semibold tracking-[0.24em] text-[#C7C4B8] sm:text-sm">
          {APP_TAGLINE}
        </p>

        {/* Smooth GPU-Composited Launch Progress Bar */}
        <div className="splash-fade-up-3 mt-8 w-56 sm:w-64">
          <div className="h-1 w-full overflow-hidden rounded-full bg-[#14284C]">
            <div className="splash-progress-bar h-full w-full origin-left rounded-full bg-gradient-to-r from-[#B88725] via-[#F6DC8C] to-[#D9A93E]" />
          </div>
          <p className="mt-3 text-[11px] font-medium text-[#959BB0]">
            {t(
              lang,
              `उत्तर प्रदेश बोर्ड कक्षा 10 · सत्र ${ACADEMIC_SESSION}`,
              `UP Board Class 10 · Academic Session ${ACADEMIC_SESSION}`
            )}
          </p>
        </div>
      </div>
    </div>
  );
}
