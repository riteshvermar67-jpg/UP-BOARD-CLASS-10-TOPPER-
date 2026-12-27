import { useState } from 'react';
import type { SubjectMeta } from '../types.ts';
import type { Class12SubjectId, Class12SubjectMeta } from '../data/class12/types.ts';
import coverHindiImg from '../assets/images/cover_hindi_saffron_1798388041498.jpg';
import coverEnglishImg from '../assets/images/cover_english_blue_1798388044788.jpg';
import coverMathsImg from '../assets/images/cover_maths_green_1798388043343.jpg';
import coverScienceImg from '../assets/images/cover_science_purple_1798388043744.jpg';
import coverSocialImg from '../assets/images/cover_social_brown_1798388042303.jpg';
import coverArtImg from '../assets/images/cover_art_pink_1798388044205.jpg';
import coverChemistryImg from '../assets/images/cover_chemistry_teal_1798388067868.jpg';
import coverPhysicsImg from '../assets/images/cover_physics_indigo_1798388067950.jpg';
import coverBiologyImg from '../assets/images/cover_biology_emerald_1798388068165.jpg';

interface CoverSpec {
  image: string;
  title: string;
  overlayGradient: string;
  accentBar: string;
  subtitleColor: string;
  fallbackBg: string;
}

const CLASS10_COVERS: Record<SubjectMeta['id'], CoverSpec> = {
  hindi: {
    image: coverHindiImg,
    title: 'हिन्दी',
    overlayGradient: 'from-[#4a1c02]/92 via-[#7a3106]/55 to-transparent',
    accentBar: 'bg-orange-400',
    subtitleColor: 'text-orange-100/95',
    fallbackBg: 'from-[#9a3d0a] to-[#3b1502]',
  },
  english: {
    image: coverEnglishImg,
    title: 'English',
    overlayGradient: 'from-[#071c4a]/92 via-[#0f347e]/55 to-transparent',
    accentBar: 'bg-sky-400',
    subtitleColor: 'text-sky-100/95',
    fallbackBg: 'from-[#14439e] to-[#06163a]',
  },
  maths: {
    image: coverMathsImg,
    title: 'गणित',
    overlayGradient: 'from-[#052e1d]/92 via-[#0a5233]/55 to-transparent',
    accentBar: 'bg-emerald-400',
    subtitleColor: 'text-emerald-100/95',
    fallbackBg: 'from-[#0d6b42] to-[#042114]',
  },
  science: {
    image: coverScienceImg,
    title: 'विज्ञान',
    overlayGradient: 'from-[#230b42]/92 via-[#43187a]/55 to-transparent',
    accentBar: 'bg-purple-300',
    subtitleColor: 'text-purple-100/95',
    fallbackBg: 'from-[#562099] to-[#1a0732]',
  },
  social_science: {
    image: coverSocialImg,
    title: 'सामाजिक विज्ञान',
    overlayGradient: 'from-[#2e170a]/92 via-[#582e14]/55 to-transparent',
    accentBar: 'bg-amber-400',
    subtitleColor: 'text-amber-100/95',
    fallbackBg: 'from-[#6e3a19] to-[#231006]',
  },
  drawing: {
    image: coverArtImg,
    title: 'कला',
    overlayGradient: 'from-[#4a0c2d]/92 via-[#831850]/55 to-transparent',
    accentBar: 'bg-pink-300',
    subtitleColor: 'text-pink-100/95',
    fallbackBg: 'from-[#9e1d60] to-[#34071f]',
  },
};

const CLASS12_COVERS: Record<Class12SubjectId, CoverSpec> = {
  hindi: {
    image: coverHindiImg,
    title: 'हिन्दी',
    overlayGradient: 'from-[#4a1c02]/92 via-[#7a3106]/55 to-transparent',
    accentBar: 'bg-orange-400',
    subtitleColor: 'text-orange-100/95',
    fallbackBg: 'from-[#9a3d0a] to-[#3b1502]',
  },
  english: {
    image: coverEnglishImg,
    title: 'English',
    overlayGradient: 'from-[#071c4a]/92 via-[#0f347e]/55 to-transparent',
    accentBar: 'bg-sky-400',
    subtitleColor: 'text-sky-100/95',
    fallbackBg: 'from-[#14439e] to-[#06163a]',
  },
  maths: {
    image: coverMathsImg,
    title: 'गणित',
    overlayGradient: 'from-[#052e1d]/92 via-[#0a5233]/55 to-transparent',
    accentBar: 'bg-emerald-400',
    subtitleColor: 'text-emerald-100/95',
    fallbackBg: 'from-[#0d6b42] to-[#042114]',
  },
  physics: {
    image: coverPhysicsImg,
    title: 'भौतिक विज्ञान',
    overlayGradient: 'from-[#1a0b3b]/92 via-[#321770]/55 to-transparent',
    accentBar: 'bg-violet-300',
    subtitleColor: 'text-violet-100/95',
    fallbackBg: 'from-[#3e1e8a] to-[#13072c]',
  },
  chemistry: {
    image: coverChemistryImg,
    title: 'रसायन विज्ञान',
    overlayGradient: 'from-[#052b36]/92 via-[#0b5063]/55 to-transparent',
    accentBar: 'bg-cyan-300',
    subtitleColor: 'text-cyan-100/95',
    fallbackBg: 'from-[#0e647c] to-[#041f27]',
  },
  biology: {
    image: coverBiologyImg,
    title: 'जीव विज्ञान',
    overlayGradient: 'from-[#052f1f]/92 via-[#0d573a]/55 to-transparent',
    accentBar: 'bg-emerald-300',
    subtitleColor: 'text-emerald-100/95',
    fallbackBg: 'from-[#12704b] to-[#042216]',
  },
};

function SubjectCoverFrame({
  cover,
  subtitle,
  alt,
  className,
}: {
  cover: CoverSpec;
  subtitle: string;
  alt: string;
  className: string;
}) {
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <div
      className={`relative overflow-hidden bg-gradient-to-br ${cover.fallbackBg} ${className}`}
    >
      {!imgFailed && (
        <img
          src={cover.image}
          alt={alt}
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="h-full w-full object-cover object-center transition-transform duration-300 group-hover:scale-[1.03]"
        />
      )}

      {/* Smooth directional color-matched overlay so title is razor-sharp */}
      <div
        className={`pointer-events-none absolute inset-0 bg-gradient-to-r ${cover.overlayGradient}`}
      />
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/45 via-transparent to-black/10" />

      {/* Clean, Exact-Spelling Subject Title + Subtitle */}
      <div className="absolute inset-0 flex flex-col justify-center px-5 py-4 sm:px-6">
        <span className={`mb-2 h-1 w-9 rounded-full ${cover.accentBar}`} />
        <p className="max-w-[78%] text-2xl font-extrabold leading-tight tracking-normal text-white drop-shadow-[0_2px_8px_rgba(0,0,0,0.65)] sm:text-[26px]">
          {cover.title}
        </p>
        <p
          className={`mt-1 text-xs font-semibold tracking-wide drop-shadow-[0_1px_4px_rgba(0,0,0,0.7)] ${cover.subtitleColor}`}
        >
          {subtitle}
        </p>
      </div>
    </div>
  );
}

interface Props {
  subject: SubjectMeta;
  className?: string;
}

export function SubjectArtwork({ subject, className = 'h-40 w-full' }: Props) {
  const cover = CLASS10_COVERS[subject.id] || CLASS10_COVERS.hindi;
  return (
    <SubjectCoverFrame
      cover={cover}
      subtitle="UP Board Class 10"
      alt={`${cover.title} — UP Board Class 10`}
      className={className}
    />
  );
}

export function Class12SubjectCover({
  subject,
  className = 'h-40 w-full',
}: {
  subject: Class12SubjectMeta;
  className?: string;
}) {
  const cover = CLASS12_COVERS[subject.id] || CLASS12_COVERS.hindi;
  return (
    <SubjectCoverFrame
      cover={cover}
      subtitle="UP Board Class 12"
      alt={`${cover.title} — UP Board Class 12`}
      className={className}
    />
  );
}
