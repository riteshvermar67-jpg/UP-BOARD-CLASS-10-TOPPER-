import { useState } from 'react';
import type { SubjectMeta } from '../types.ts';
import literatureImg from '../assets/images/subject_literature_visual_1797070857413.jpg';
import mathsImg from '../assets/images/subject_maths_visual_1797070859856.jpg';
import scienceImg from '../assets/images/subject_science_visual_1797070857335.jpg';

const BUNDLED_SUBJECT_IMAGES: Partial<Record<SubjectMeta['id'], string>> = {
  hindi: literatureImg,
  maths: mathsImg,
  science: scienceImg,
};

interface Props {
  subject: SubjectMeta;
  className?: string;
}

export function SubjectArtwork({ subject, className = 'h-40 w-full' }: Props) {
  const [imgFailed, setImgFailed] = useState(false);
  const resolvedSrc = BUNDLED_SUBJECT_IMAGES[subject.id] || subject.image_url;

  if (resolvedSrc && !imgFailed) {
    return (
      <div className={`relative overflow-hidden bg-[#0B1830] ${className}`}>
        <img
          src={resolvedSrc}
          alt={subject.name_en}
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
        />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0B1830] via-[#0B1830]/35 to-transparent" />
      </div>
    );
  }

  return (
    <div
      className={`relative flex items-center justify-center overflow-hidden bg-gradient-to-br from-[#0F2142] via-[#0A162D] to-[#071124] ${className}`}
      aria-hidden="true"
    >
      {subject.svg_theme === 'english' && (
        <svg viewBox="0 0 320 200" className="h-full w-full opacity-90">
          <defs>
            <linearGradient id="goldLineEng" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#F6DC8C" stopOpacity="0.85" />
              <stop offset="100%" stopColor="#B88725" stopOpacity="0.25" />
            </linearGradient>
          </defs>
          <rect x="28" y="24" width="264" height="152" rx="8" fill="none" stroke="url(#goldLineEng)" strokeWidth="1" />
          <path d="M160 44 C132 44 102 52 84 64 L84 148 C104 136 132 130 160 132 C188 130 216 136 236 148 L236 64 C218 52 188 44 160 44 Z" fill="none" stroke="#E8BE59" strokeWidth="1.5" />
          <line x1="160" y1="44" x2="160" y2="132" stroke="#E8BE59" strokeWidth="1.2" />
          <line x1="100" y1="78" x2="144" y2="74" stroke="#F6DC8C" strokeOpacity="0.55" strokeWidth="1.2" />
          <line x1="100" y1="94" x2="144" y2="90" stroke="#F6DC8C" strokeOpacity="0.4" strokeWidth="1.2" />
          <line x1="100" y1="110" x2="138" y2="107" stroke="#F6DC8C" strokeOpacity="0.3" strokeWidth="1.2" />
          <line x1="176" y1="74" x2="220" y2="78" stroke="#F6DC8C" strokeOpacity="0.55" strokeWidth="1.2" />
          <line x1="176" y1="90" x2="220" y2="94" stroke="#F6DC8C" strokeOpacity="0.4" strokeWidth="1.2" />
          <circle cx="248" cy="48" r="14" fill="none" stroke="#D9A93E" strokeOpacity="0.4" strokeWidth="1" />
        </svg>
      )}

      {subject.svg_theme === 'social' && (
        <svg viewBox="0 0 320 200" className="h-full w-full opacity-90">
          <circle cx="160" cy="100" r="64" fill="none" stroke="#E8BE59" strokeWidth="1.4" strokeOpacity="0.8" />
          <ellipse cx="160" cy="100" rx="34" ry="64" fill="none" stroke="#D9A93E" strokeWidth="1" strokeOpacity="0.55" />
          <ellipse cx="160" cy="100" rx="64" ry="22" fill="none" stroke="#D9A93E" strokeWidth="1" strokeOpacity="0.55" />
          <line x1="96" y1="100" x2="224" y2="100" stroke="#F6DC8C" strokeWidth="1" strokeOpacity="0.45" />
          <line x1="160" y1="36" x2="160" y2="164" stroke="#F6DC8C" strokeWidth="1" strokeOpacity="0.45" />
          <path d="M56 154 L104 154 M216 46 L264 46" stroke="#E8BE59" strokeWidth="1" strokeOpacity="0.35" />
          <circle cx="160" cy="100" r="82" fill="none" stroke="#D9A93E" strokeDasharray="3 6" strokeWidth="1" strokeOpacity="0.35" />
        </svg>
      )}

      {subject.svg_theme === 'drawing' && (
        <svg viewBox="0 0 320 200" className="h-full w-full opacity-90">
          <circle cx="160" cy="100" r="56" fill="none" stroke="#E8BE59" strokeWidth="1.4" strokeOpacity="0.8" />
          <polygon points="160,44 208,128 112,128" fill="none" stroke="#F6DC8C" strokeWidth="1.2" strokeOpacity="0.7" />
          <polygon points="160,156 208,72 112,72" fill="none" stroke="#D9A93E" strokeWidth="1" strokeOpacity="0.45" />
          <circle cx="160" cy="100" r="18" fill="none" stroke="#F6DC8C" strokeWidth="1.2" strokeOpacity="0.85" />
          <path d="M64 100 Q112 52 160 100 T256 100" fill="none" stroke="#D9A93E" strokeWidth="1" strokeOpacity="0.4" />
        </svg>
      )}

      {(subject.svg_theme === 'literature' || subject.svg_theme === 'maths' || subject.svg_theme === 'science') && (
        <svg viewBox="0 0 320 200" className="h-full w-full opacity-85">
          <rect x="44" y="34" width="232" height="132" rx="10" fill="none" stroke="#D9A93E" strokeOpacity="0.45" strokeWidth="1.2" />
          <circle cx="160" cy="100" r="44" fill="none" stroke="#E8BE59" strokeOpacity="0.7" strokeWidth="1.4" />
          <line x1="90" y1="100" x2="230" y2="100" stroke="#F6DC8C" strokeOpacity="0.35" strokeWidth="1" />
        </svg>
      )}

      <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0B1830] via-transparent to-transparent" />
    </div>
  );
}
