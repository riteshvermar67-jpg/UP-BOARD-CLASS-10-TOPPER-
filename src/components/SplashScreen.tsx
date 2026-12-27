import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { BookOpen, Pencil, Star, Trophy } from 'lucide-react';
import { APP_TAGLINE, ACADEMIC_SESSION } from '../data/syllabus.ts';
import type { Language } from '../types.ts';
import { t } from '../lib/api.ts';
import { BrandLogo } from './BrandLogo.tsx';

interface SplashScreenProps {
  lang: Language;
  visible: boolean;
  onFinish: () => void;
}

const PART1_MS = 1400;
const PART2_HOLD_MS = 1300;
const EXIT_MS = 300;

const CONFETTI_PARTICLES: Array<{
  left: string;
  size: string;
  color: string;
  dur: string;
  delay: string;
  round: boolean;
}> = [
  { left: '6%', size: 'h-2.5 w-1.5', color: 'bg-[#F6DC8C]', dur: '4.1s', delay: '0s', round: false },
  { left: '14%', size: 'h-2 w-2', color: 'bg-[#D9A93E]', dur: '4.8s', delay: '0.4s', round: true },
  { left: '22%', size: 'h-3 w-1.5', color: 'bg-[#FFF3C4]', dur: '3.9s', delay: '0.9s', round: false },
  { left: '31%', size: 'h-2 w-2', color: 'bg-[#E8BE59]', dur: '4.6s', delay: '0.2s', round: true },
  { left: '40%', size: 'h-2.5 w-1.5', color: 'bg-[#F6DC8C]', dur: '4.3s', delay: '1.1s', round: false },
  { left: '49%', size: 'h-2 w-2', color: 'bg-[#F4F1E8]', dur: '5.0s', delay: '0.5s', round: true },
  { left: '58%', size: 'h-3 w-1.5', color: 'bg-[#D9A93E]', dur: '4.0s', delay: '0.7s', round: false },
  { left: '67%', size: 'h-2 w-2', color: 'bg-[#F6DC8C]', dur: '4.5s', delay: '0.1s', round: true },
  { left: '75%', size: 'h-2.5 w-1.5', color: 'bg-[#E8BE59]', dur: '4.2s', delay: '1.3s', round: false },
  { left: '84%', size: 'h-2 w-2', color: 'bg-[#FFF3C4]', dur: '4.7s', delay: '0.3s', round: true },
  { left: '92%', size: 'h-3 w-1.5', color: 'bg-[#D9A93E]', dur: '3.8s', delay: '0.8s', round: false },
];

const STAR_PARTICLES: Array<{ left: string; top: string; size: string; dur: string; delay: string }> = [
  { left: '10%', top: '8%', size: 'h-4 w-4', dur: '4.4s', delay: '0s' },
  { left: '26%', top: '14%', size: 'h-3.5 w-3.5', dur: '4.9s', delay: '0.5s' },
  { left: '73%', top: '10%', size: 'h-4 w-4', dur: '4.1s', delay: '0.2s' },
  { left: '88%', top: '16%', size: 'h-3.5 w-3.5', dur: '4.7s', delay: '0.9s' },
  { left: '18%', top: '62%', size: 'h-3.5 w-3.5', dur: '5.0s', delay: '0.6s' },
  { left: '82%', top: '58%', size: 'h-4 w-4', dur: '4.5s', delay: '0.3s' },
];

const FLYING_ITEMS: Array<{
  id: string;
  kind: 'book' | 'pencil' | 'trophy';
  left: string;
  top: string;
  dur: string;
  delay: string;
  color: string;
}> = [
  { id: 'b1', kind: 'book', left: '8%', top: '26%', dur: '4.4s', delay: '0s', color: 'text-[#F6DC8C]/75' },
  { id: 'p1', kind: 'pencil', left: '84%', top: '28%', dur: '4.6s', delay: '0.35s', color: 'text-[#E8BE59]/80' },
  { id: 't1', kind: 'trophy', left: '12%', top: '68%', dur: '4.8s', delay: '0.65s', color: 'text-[#FFD966]/85' },
  { id: 'b2', kind: 'book', left: '80%', top: '66%', dur: '4.3s', delay: '0.2s', color: 'text-[#F6DC8C]/75' },
  { id: 'p2', kind: 'pencil', left: '20%', top: '44%', dur: '4.9s', delay: '0.9s', color: 'text-[#D9A93E]/75' },
  { id: 't2', kind: 'trophy', left: '72%', top: '20%', dur: '4.5s', delay: '0.45s', color: 'text-[#F6DC8C]/80' },
];

export function SplashScreen({ lang, visible, onFinish }: SplashScreenProps) {
  const [phase, setPhase] = useState<'part1' | 'part2'>('part1');
  const [exiting, setExiting] = useState(false);
  const [loadPct, setLoadPct] = useState(0);
  const finishedRef = useRef(false);

  useEffect(() => {
    if (!visible) {
      setPhase('part1');
      setExiting(false);
      setLoadPct(0);
      finishedRef.current = false;
      return;
    }

    finishedRef.current = false;
    setPhase('part1');
    setExiting(false);
    setLoadPct(0);

    // Back Button guard: keep Splash open if user presses Back mid-way
    const guardState = { topperSplashGuard: true };
    try {
      window.history.pushState(guardState, '');
    } catch {
      // ignore history errors in restricted frames
    }
    const handlePopState = () => {
      if (finishedRef.current) return;
      try {
        window.history.pushState(guardState, '');
      } catch {
        // ignore
      }
    };
    window.addEventListener('popstate', handlePopState);

    let pctInterval: number | null = null;
    const part2StartTimer = window.setTimeout(() => {
      setPhase('part2');
      const startTime = Date.now();
      pctInterval = window.setInterval(() => {
        const elapsed = Date.now() - startTime;
        const pct = Math.min(100, Math.round((elapsed / PART2_HOLD_MS) * 100));
        setLoadPct(pct);
        if (pct >= 100 && pctInterval !== null) {
          window.clearInterval(pctInterval);
          pctInterval = null;
        }
      }, 45);
    }, PART1_MS);

    const exitTimer = window.setTimeout(() => {
      setLoadPct(100);
      setExiting(true);
    }, PART1_MS + PART2_HOLD_MS);

    const doneTimer = window.setTimeout(() => {
      if (finishedRef.current) return;
      finishedRef.current = true;
      onFinish();
    }, PART1_MS + PART2_HOLD_MS + EXIT_MS);

    return () => {
      window.clearTimeout(part2StartTimer);
      window.clearTimeout(exitTimer);
      window.clearTimeout(doneTimer);
      if (pctInterval !== null) window.clearInterval(pctInterval);
      window.removeEventListener('popstate', handlePopState);
    };
  }, [visible, onFinish]);

  if (!visible) return null;

  const handleSkip = () => {
    if (exiting || finishedRef.current) return;
    finishedRef.current = true;
    setExiting(true);
    window.setTimeout(onFinish, 180);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="MR, RITESH BABU KA TOPPER BATCH"
      className={`fixed inset-0 z-50 overflow-hidden bg-[#071124] transition-opacity duration-300 ease-out ${
        exiting ? 'pointer-events-none opacity-0' : 'opacity-100'
      }`}
    >
      {/* Quick Skip Button (large, clear touch target) */}
      <button
        type="button"
        onClick={handleSkip}
        className="absolute right-4 top-4 z-40 inline-flex min-h-[48px] items-center justify-center rounded-xl border-2 border-[#D9A93E]/80 bg-[#0B1830] px-5 py-2.5 text-sm font-extrabold text-[#F6DC8C] shadow-lg transition-colors hover:bg-[#14284C] hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E8BE59] sm:right-6 sm:top-6"
      >
        {t(lang, 'आगे बढ़ें / छोड़ें', 'Skip')}
      </button>

      {/* ==================== PART 1 (0–5s): PURANA WALA (UNCHANGED) ==================== */}
      <div
        className={`absolute inset-0 flex flex-col items-center justify-between px-6 py-10 text-center transition-opacity duration-500 ease-out ${
          phase === 'part1' ? 'z-20 opacity-100' : 'pointer-events-none z-10 opacity-0'
        }`}
      >
        {/* Subtle Dark Blue & Warm Academic Gold Ambient Radial Field */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_40%,rgba(217,169,62,0.16),rgba(15,32,63,0.55)_42%,rgba(7,17,36,1)_78%)]"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[#D9A93E]/50 to-transparent"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-px bg-gradient-to-r from-transparent via-[#D9A93E]/40 to-transparent"
        />

        {/* Top Spacer */}
        <div aria-hidden="true" className="h-6" />

        {/* Main Centered Branding Stage */}
        <div
          className={`relative z-10 flex w-full max-w-2xl flex-col items-center transition-transform duration-300 ease-out ${
            exiting ? 'scale-95' : 'scale-100'
          }`}
        >
          {/* Existing App Logo (Golden Cap + Open Book + Golden Ribbon) */}
          <div className="splash-logo-reveal relative flex items-center justify-center">
            <div
              aria-hidden="true"
              className="splash-ring-glow pointer-events-none absolute -inset-4 rounded-full border border-[#D9A93E]/30"
            />
            <BrandLogo variant="emblem" size="lg" />
          </div>

          {/* Big Golden Heading */}
          <p className="splash-fade-up-1 mt-7 font-display text-2xl font-bold tracking-wide text-[#E8BE59] sm:text-4xl">
            MR, RITESH BABU KA
          </p>

          {/* Even Bigger White Main Title */}
          <h1 className="splash-fade-up-2 mt-2 font-display text-4xl font-extrabold tracking-wider text-white sm:text-6xl">
            TOPPER BATCH
          </h1>

          {/* Small Yellow Subtitle */}
          <p className="splash-fade-up-3 mt-4 text-xs font-bold tracking-[0.18em] text-[#F6DC8C] sm:text-sm">
            {`UP BOARD CLASS 10 - UPMSP ${ACADEMIC_SESSION}`}
          </p>

          {/* Smooth GPU-Composited Launch Progress Bar */}
          <div className="splash-fade-up-3 mt-7 w-52 sm:w-64">
            <div className="h-1 w-full overflow-hidden rounded-full bg-[#14284C]">
              <div className="splash-progress-bar h-full w-full origin-left rounded-full bg-gradient-to-r from-[#B88725] via-[#F6DC8C] to-[#D9A93E]" />
            </div>
          </div>
        </div>

        {/* Bottom Tagline */}
        <p className="splash-fade-up-3 relative z-10 text-xs font-semibold tracking-[0.24em] text-[#C7C4B8] sm:text-sm">
          {APP_TAGLINE}
        </p>
      </div>

      {/* ==================== PART 2 (5–10s): NAYA WALA (ADDED SEAMLESSLY) ==================== */}
      {phase === 'part2' && (
        <div className="absolute inset-0 z-30 flex flex-col items-center justify-between bg-[#071124] px-6 py-10 text-center">
          {/* Dark Navy Blue + Golden Shimmer Background */}
          <div
            aria-hidden="true"
            className="splash-gold-shimmer pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_42%,rgba(246,220,140,0.24),rgba(217,169,62,0.12)_28%,rgba(11,24,48,0.88)_58%,rgba(7,17,36,1)_84%)]"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-transparent via-[#F6DC8C]/75 to-transparent"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 h-[2px] bg-gradient-to-r from-transparent via-[#F6DC8C]/65 to-transparent"
          />

          {/* Falling Confetti & Golden Stars from Top */}
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
            {CONFETTI_PARTICLES.map((p, idx) => (
              <span
                key={`c-${idx}`}
                style={
                  {
                    left: p.left,
                    top: '-12px',
                    '--fall-dur': p.dur,
                    '--fall-delay': p.delay,
                  } as CSSProperties
                }
                className={`splash-fall-confetti absolute ${p.size} ${p.color} ${
                  p.round ? 'rounded-full' : 'rounded-xs'
                } opacity-90 shadow-[0_0_8px_rgba(246,220,140,0.55)]`}
              />
            ))}

            {STAR_PARTICLES.map((s, idx) => (
              <span
                key={`s-${idx}`}
                style={
                  {
                    left: s.left,
                    top: s.top,
                    '--fall-dur': s.dur,
                    '--fall-delay': s.delay,
                  } as CSSProperties
                }
                className="splash-fall-confetti absolute text-[#F6DC8C] drop-shadow-[0_0_10px_rgba(246,220,140,0.75)]"
              >
                <Star className={`${s.size} fill-[#F6DC8C]`} />
              </span>
            ))}

            {/* Flying Books, Pencils & Trophies */}
            {FLYING_ITEMS.map((item) => (
              <span
                key={item.id}
                style={
                  {
                    left: item.left,
                    top: item.top,
                    '--float-dur': item.dur,
                    '--float-delay': item.delay,
                  } as CSSProperties
                }
                className={`splash-float-item absolute flex h-11 w-11 items-center justify-center rounded-2xl border border-[#D9A93E]/35 bg-[#0B1830]/70 shadow-[0_0_20px_rgba(217,169,62,0.22)] ${item.color}`}
              >
                {item.kind === 'book' && <BookOpen className="h-5 w-5" />}
                {item.kind === 'pencil' && <Pencil className="h-5 w-5" />}
                {item.kind === 'trophy' && <Trophy className="h-5 w-5" />}
              </span>
            ))}
          </div>

          {/* Top Spacer */}
          <div aria-hidden="true" className="h-6" />

          {/* Centerpiece: Zooming Golden Logo + Rotating Golden Ring + Headline + 3 Pop Badges */}
          <div
            className={`relative z-10 flex w-full max-w-2xl flex-col items-center transition-transform duration-300 ease-out ${
              exiting ? 'scale-95' : 'scale-100'
            }`}
          >
            <div className="splash-part2-zoom relative flex items-center justify-center p-5">
              {/* Outer Rotating Golden Ring */}
              <div
                aria-hidden="true"
                className="splash-part2-spin pointer-events-none absolute inset-0 rounded-full border-2 border-dashed border-[#F6DC8C]/75 shadow-[0_0_32px_rgba(246,220,140,0.42)]"
              />
              {/* Inner Counter-Rotating Golden Arc Ring */}
              <div
                aria-hidden="true"
                className="splash-part2-spin-reverse pointer-events-none absolute inset-2.5 rounded-full border-2 border-transparent border-t-[#E8BE59] border-r-[#F6DC8C]/60"
              />
              {/* Soft Golden Halo */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-3 rounded-full bg-[#D9A93E]/15 blur-xl"
              />
              <BrandLogo variant="emblem" size="lg" />
            </div>

            {/* Required Subtitle */}
            <h2 className="splash-fade-up-1 mt-6 font-display text-lg font-extrabold tracking-[0.14em] text-[#F6DC8C] drop-shadow-[0_2px_14px_rgba(217,169,62,0.45)] sm:text-2xl">
              {`UP BOARD CLASS 10 - UPMSP ${ACADEMIC_SESSION}`}
            </h2>

            {/* 3 Popping Badges */}
            <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5 sm:gap-3">
              <span className="splash-part2-pop-1 inline-flex items-center gap-1.5 rounded-xl border border-[#F6DC8C]/65 bg-gradient-to-r from-[#0F203F] via-[#14284C] to-[#0F203F] px-3.5 py-2 text-xs font-extrabold tracking-wide text-[#F6DC8C] shadow-[0_6px_20px_rgba(217,169,62,0.28)] sm:px-4 sm:text-sm">
                <BookOpen className="h-3.5 w-3.5 text-[#E8BE59]" />
                <span>{t(lang, '6 विषय', '6 Subjects')}</span>
              </span>
              <span className="splash-part2-pop-2 inline-flex items-center gap-1.5 rounded-xl border border-[#F6DC8C]/65 bg-gradient-to-r from-[#0F203F] via-[#14284C] to-[#0F203F] px-3.5 py-2 text-xs font-extrabold tracking-wide text-[#F6DC8C] shadow-[0_6px_20px_rgba(217,169,62,0.28)] sm:px-4 sm:text-sm">
                <Pencil className="h-3.5 w-3.5 text-[#E8BE59]" />
                <span>{t(lang, 'अध्याय नोट्स', 'Chapter Notes')}</span>
              </span>
              <span className="splash-part2-pop-3 inline-flex items-center gap-1.5 rounded-xl border border-[#F6DC8C]/65 bg-gradient-to-r from-[#0F203F] via-[#14284C] to-[#0F203F] px-3.5 py-2 text-xs font-extrabold tracking-wide text-[#F6DC8C] shadow-[0_6px_20px_rgba(217,169,62,0.28)] sm:px-4 sm:text-sm">
                <Trophy className="h-3.5 w-3.5 text-[#E8BE59]" />
                <span>{t(lang, '5 वर्ष PYQ', '5 Year PYQ')}</span>
              </span>
            </div>
          </div>

          {/* Bottom Golden Loading Bar (0% to 100%) + Mission Tagline */}
          <div className="relative z-10 flex w-full max-w-xs flex-col items-center gap-2.5 sm:max-w-sm">
            <div className="flex w-full items-center justify-between text-[11px] font-bold tracking-wider text-[#F6DC8C]">
              <span>{t(lang, 'लोड हो रहा है...', 'Loading...')}</span>
              <span className="font-mono-tabular">{loadPct}%</span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full border border-[#D9A93E]/40 bg-[#14284C]">
              <div className="splash-part2-progress-bar h-full w-full origin-left rounded-full bg-gradient-to-r from-[#B88725] via-[#F6DC8C] to-[#D9A93E] shadow-[0_0_12px_rgba(246,220,140,0.65)]" />
            </div>
            <p className="mt-1 text-xs font-bold tracking-[0.24em] text-[#E8BE59] sm:text-sm">
              {APP_TAGLINE}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}

