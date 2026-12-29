import { Lock } from 'lucide-react';

interface Props {
  activeClass: '10' | '12';
  onSwitch: (level: '10' | '12') => void;
  className?: string;
  lockClass12?: boolean;
  onLockedClass12Click?: () => void;
}

export function ClassSwitchButtons({
  activeClass,
  onSwitch,
  className = '',
  lockClass12 = false,
  onLockedClass12Click,
}: Props) {
  const is10 = activeClass === '10';
  const is12 = activeClass === '12';

  return (
    <div
      className={`grid grid-cols-2 gap-3 ${className}`}
      role="group"
      aria-label="Class Switch"
    >
      <button
        type="button"
        aria-pressed={is10}
        onClick={(e) => {
          e.stopPropagation();
          onSwitch('10');
        }}
        className={`min-h-[48px] w-full cursor-pointer rounded-xl border-2 px-4 py-2.5 text-center text-sm font-extrabold tracking-wide transition-all active:scale-[0.98] sm:text-base ${
          is10
            ? 'border-pink-500 bg-pink-600 text-white shadow-lg'
            : 'border-slate-300 bg-white text-slate-900 shadow-sm hover:border-pink-400 hover:bg-pink-50'
        }`}
      >
        CLASS 10th
      </button>

      <button
        type="button"
        aria-pressed={is12 && !lockClass12}
        onClick={(e) => {
          e.stopPropagation();
          if (lockClass12) {
            onLockedClass12Click?.();
            return;
          }
          onSwitch('12');
        }}
        className={`min-h-[48px] w-full rounded-xl border-2 px-3 py-2 text-center font-extrabold tracking-wide transition-all active:scale-[0.98] ${
          lockClass12
            ? 'cursor-not-allowed border-dashed border-[#D9A93E]/60 bg-[#0B1830] text-[#F6DC8C] hover:border-[#E8BE59]'
            : is12
              ? 'cursor-pointer border-pink-500 bg-pink-600 text-sm text-white shadow-lg sm:text-base'
              : 'cursor-pointer border-slate-300 bg-white text-sm text-slate-900 shadow-sm hover:border-pink-400 hover:bg-pink-50 sm:text-base'
        }`}
      >
        {lockClass12 ? (
          <span className="flex flex-col items-center justify-center leading-tight">
            <span className="inline-flex items-center gap-1 text-xs sm:text-sm">
              <Lock className="h-3.5 w-3.5" />
              <span>CLASS 12th</span>
            </span>
            <span className="text-[10px] font-extrabold tracking-wider text-[#E8BE59]">
              COMING SOON
            </span>
          </span>
        ) : (
          'CLASS 12th'
        )}
      </button>
    </div>
  );
}

