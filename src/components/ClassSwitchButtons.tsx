interface Props {
  activeClass: '10' | '12';
  onSwitch: (level: '10' | '12') => void;
  className?: string;
}

export function ClassSwitchButtons({ activeClass, onSwitch, className = '' }: Props) {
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
        aria-pressed={is12}
        onClick={(e) => {
          e.stopPropagation();
          onSwitch('12');
        }}
        className={`min-h-[48px] w-full cursor-pointer rounded-xl border-2 px-4 py-2.5 text-center text-sm font-extrabold tracking-wide transition-all active:scale-[0.98] sm:text-base ${
          is12
            ? 'border-pink-500 bg-pink-600 text-white shadow-lg'
            : 'border-slate-300 bg-white text-slate-900 shadow-sm hover:border-pink-400 hover:bg-pink-50'
        }`}
      >
        CLASS 12th
      </button>
    </div>
  );
}
