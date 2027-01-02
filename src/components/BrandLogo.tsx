import { useState } from 'react';
import { APP_BRAND, APP_BRAND_OWNER, APP_TAGLINE } from '../data/syllabus.ts';
import crestEmblemImg from '../assets/images/brand_crest_emblem_topper_1797173626566.jpg';

interface BrandLogoProps {
  variant?: 'icon' | 'emblem' | 'horizontal';
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

/**
 * Pure vector fallback & academic symbol containing:
 * - Open Academic Book
 * - Graduation Cap with Tassel
 * - Education Symbol (Laurel Wreath & Torch of Knowledge)
 */
export function EducationCrestSvg({ className = 'h-full w-full' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 120 120"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      role="img"
      aria-label={APP_BRAND}
    >
      <defs>
        <linearGradient id="topperNavyBg" x1="0" y1="0" x2="120" y2="120" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#0F2650" />
          <stop offset="100%" stopColor="#071124" />
        </linearGradient>
        <linearGradient id="topperGold" x1="20" y1="16" x2="100" y2="106" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#F6DC8C" />
          <stop offset="52%" stopColor="#E8BE59" />
          <stop offset="100%" stopColor="#B88725" />
        </linearGradient>
      </defs>

      <rect width="120" height="120" rx="24" fill="url(#topperNavyBg)" />
      <rect x="4" y="4" width="112" height="112" rx="20" stroke="url(#topperGold)" strokeOpacity="0.45" strokeWidth="1.5" />

      {/* Laurel Wreath (Education Symbol) */}
      <path
        d="M27 84C19 72 18 53 26 38M93 84C101 72 102 53 94 38"
        stroke="url(#topperGold)"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      <path
        d="M28 87C38 96 51 99 60 95C69 99 82 96 92 87"
        stroke="url(#topperGold)"
        strokeWidth="2.2"
        strokeLinecap="round"
      />

      {/* Torch of Knowledge Star Crest */}
      <path
        d="M60 15L63.5 23.5L72 24.5L65.5 30L67.5 38.5L60 34L52.5 38.5L54.5 30L48 24.5L56.5 23.5L60 15Z"
        fill="url(#topperGold)"
      />

      {/* Graduation Cap (Mortarboard + Tassel) */}
      <path d="M60 37L92 49L60 61L28 49L60 37Z" fill="url(#topperGold)" />
      <path
        d="M42 55V64C42 68.5 50 72 60 72C70 72 78 68.5 78 64V55L60 62L42 55Z"
        fill="#D9A93E"
        stroke="#071124"
        strokeWidth="1.5"
      />
      <path d="M84 52V67" stroke="#F6DC8C" strokeWidth="2.2" strokeLinecap="round" />
      <circle cx="84" cy="69" r="3" fill="#F6DC8C" />

      {/* Open Academic Book */}
      <path
        d="M28 73C38 69 50 70 59 75V92C50 87 38 86 28 89V73Z"
        fill="#F4F1E8"
        stroke="url(#topperGold)"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <path
        d="M92 73C82 69 70 70 61 75V92C70 87 82 86 92 89V73Z"
        fill="#F4F1E8"
        stroke="url(#topperGold)"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <path d="M60 75V92" stroke="#B88725" strokeWidth="2" />
    </svg>
  );
}

export function BrandLogo({ variant = 'icon', size = 'md', className = '' }: BrandLogoProps) {
  const [iconFailed, setIconFailed] = useState(false);
  const [crestFailed, setCrestFailed] = useState(false);

  if (variant === 'icon') {
    const dim =
      size === 'sm' ? 'h-8 w-8 rounded-lg' : size === 'lg' ? 'h-14 w-14 rounded-2xl' : 'h-10 w-10 rounded-xl';
    return (
      <span
        className={`relative inline-flex shrink-0 items-center justify-center overflow-hidden border border-[#D9A93E]/50 bg-[#071124] shadow-sm ${dim} ${className}`}
      >
        {!iconFailed ? (
          <img
            src="/icons/icon-192x192.png"
            alt={APP_BRAND}
            draggable={false}
            referrerPolicy="no-referrer"
            onError={() => setIconFailed(true)}
            className="h-full w-full select-none object-cover"
          />
        ) : (
          <EducationCrestSvg />
        )}
      </span>
    );
  }

  if (variant === 'emblem') {
    const outerSize =
      size === 'sm'
        ? 'h-28 w-28 sm:h-32 sm:w-32'
        : size === 'lg'
          ? 'h-40 w-40 sm:h-48 sm:w-48'
          : 'h-32 w-32 sm:h-40 sm:w-40';

    return (
      <div className={`inline-flex flex-col items-center ${className}`}>
        {/* Royal Gold Double-Ring Academic Crest with Book, Graduation Cap & Torch Symbol */}
        <div className={`relative ${outerSize} rounded-full p-[3px] bg-gradient-to-br from-[#F6DC8C] via-[#D9A93E] to-[#8C6214] shadow-[0_14px_45px_rgba(217,169,62,0.28)]`}>
          <div className="relative h-full w-full overflow-hidden rounded-full border-2 border-[#071124] bg-[#071124]">
            {!crestFailed ? (
              <img
                src={crestEmblemImg}
                alt={`${APP_BRAND} Official Education Logo`}
                draggable={false}
                referrerPolicy="no-referrer"
                onError={() => setCrestFailed(true)}
                className="h-full w-full scale-[1.06] select-none object-cover"
              />
            ) : (
              <EducationCrestSvg className="h-full w-full p-2" />
            )}
          </div>
        </div>

        {/* Engraved Logo Name Ribbon attached cleanly to the Academic Emblem */}
        <div className="-mt-4 z-10 rounded-xl border border-[#D9A93E]/70 bg-gradient-to-r from-[#0B1830] via-[#132952] to-[#0B1830] px-4 py-1.5 shadow-[0_6px_20px_rgba(7,17,36,0.9)]">
          <span className="font-display block text-center text-[11px] font-bold tracking-[0.14em] text-[#F6DC8C] sm:text-xs whitespace-nowrap">
            {APP_BRAND}
          </span>
        </div>
      </div>
    );
  }

  // Horizontal editorial lockup for Footer & Brand Showcase
  return (
    <div className={`inline-flex items-center gap-3.5 ${className}`}>
      <BrandLogo variant="icon" size={size === 'lg' ? 'lg' : 'md'} />
      <div className="min-w-0">
        <p className="font-display text-sm font-bold tracking-tight text-[#F6DC8C] sm:text-base">
          {APP_BRAND}
        </p>
        <p className="mt-0.5 text-[11px] font-semibold tracking-wider text-[#E8BE59]">
          {APP_BRAND_OWNER}
          <span aria-hidden="true" className="mx-1.5 text-[#959BB0]">
            ·
          </span>
          <span className="font-normal text-[#C7C4B8]">{APP_TAGLINE}</span>
        </p>
      </div>
    </div>
  );
}
