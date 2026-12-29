import { ArrowRight } from 'lucide-react';
import { BrandLogo } from './BrandLogo.tsx';
import type { ClassLevel } from '../lib/classLevel.ts';

interface Props {
  currentClass?: ClassLevel | null;
  onSelect: (level: ClassLevel) => void;
  isAdmin?: boolean;
}

export function ClassPickerScreen({ currentClass, onSelect, isAdmin = false }: Props) {
  const handleClass12Click = () => {
    if (!isAdmin) return;
    onSelect('12');
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#071124] px-4 py-10 text-[#F4F1E8]">
      <div className="w-full max-w-xl space-y-8 text-center">
        {/* Existing App Brand */}
        <div className="flex flex-col items-center gap-3">
          <BrandLogo variant="emblem" size="md" />
          <p className="text-xs font-bold tracking-[0.2em] text-[#E8BE59] uppercase">
            MR, RITESH BABU KA TOPPER BATCH
          </p>
        </div>

        {/* Main Prompt */}
        <div className="space-y-2">
          <h1 className="font-display text-3xl font-extrabold tracking-tight text-[#F4F1E8] sm:text-4xl">
            Tum Kis Class Me Ho?
          </h1>
          <p className="text-sm text-[#C7C4B8]">
            Apni Class chuno — Notes, Important Q&amp;A, 5 Year PYQ, Book &amp; Mock Test
          </p>
        </div>

        {/* CLASS 10th (and CLASS 12th for Admin only) */}
        <div className={`grid grid-cols-1 gap-4 ${isAdmin ? 'sm:grid-cols-2' : 'mx-auto max-w-xs'}`}>
          <button
            type="button"
            onClick={() => onSelect('10')}
            className={`group flex min-h-[210px] flex-col items-center justify-between rounded-2xl border-2 p-6 text-center transition-all hover:scale-[1.02] active:scale-[0.98] ${
              currentClass === '10'
                ? 'border-[#E8BE59] bg-[#14284C] shadow-[0_0_28px_rgba(232,190,89,0.28)]'
                : 'border-[#D9A93E]/65 bg-[#0B1830] hover:border-[#F6DC8C] hover:bg-[#14284C]'
            }`}
          >
            <div className="space-y-1">
              <h2 className="font-display text-3xl font-extrabold tracking-tight text-[#F4F1E8] sm:text-4xl">
                CLASS 10th
              </h2>
              <p className="text-xs font-bold tracking-[0.2em] text-[#E8BE59] uppercase">
                UP BOARD
              </p>
            </div>
            <p className="text-xs font-medium text-[#C7C4B8]">
              Hindi, English, Maths, Science, SST, Art
            </p>
            <span className="inline-flex items-center gap-1.5 rounded-xl bg-[#D9A93E] px-4 py-2 text-xs font-extrabold text-[#071124] group-hover:bg-[#E8BE59]">
              <span>Aage Badho</span>
              <ArrowRight className="h-4 w-4" />
            </span>
          </button>

          {isAdmin && (
            <button
              type="button"
              onClick={handleClass12Click}
              aria-label="CLASS 12th UP BOARD"
              className={`group relative flex min-h-[210px] flex-col items-center justify-between overflow-hidden rounded-2xl border-2 p-6 text-center transition-all ${
                currentClass === '12'
                  ? 'border-[#E8BE59] bg-[#14284C] shadow-[0_0_28px_rgba(232,190,89,0.28)] hover:scale-[1.02] active:scale-[0.98]'
                  : 'border-[#D9A93E]/65 bg-[#0B1830] hover:scale-[1.02] hover:border-[#F6DC8C] hover:bg-[#14284C] active:scale-[0.98]'
              }`}
            >
              <div className="space-y-1">
                <h2 className="font-display text-3xl font-extrabold tracking-tight text-[#F4F1E8] sm:text-4xl">
                  CLASS 12th
                </h2>
                <p className="text-xs font-bold tracking-[0.2em] text-[#E8BE59] uppercase">
                  UP BOARD
                </p>
              </div>
              <p className="text-xs font-medium text-[#C7C4B8]">
                Hindi, English, Physics, Chemistry, Maths, Biology
              </p>
              <span className="inline-flex items-center gap-1.5 rounded-xl bg-[#D9A93E] px-4 py-2 text-xs font-extrabold text-[#071124] group-hover:bg-[#E8BE59]">
                <span>Aage Badho (Admin)</span>
                <ArrowRight className="h-4 w-4" />
              </span>
            </button>
          )}
        </div>

        {isAdmin && (
          <p className="text-xs text-[#959BB0]">
            Baad me kabhi bhi Menu (Setting) se <strong className="text-[#F6DC8C]">Class Badlo</strong> option se Class badal sakte ho.
          </p>
        )}
      </div>
    </div>
  );
}

