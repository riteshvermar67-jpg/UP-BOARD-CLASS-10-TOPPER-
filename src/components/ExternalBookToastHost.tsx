import React, { useEffect, useState } from 'react';
import { BookOpen, X } from 'lucide-react';
import {
  dismissExternalBookToast,
  subscribeExternalBookToast,
  type ExternalBookToastState,
} from '../lib/openExternalBook.ts';

export const ExternalBookToastHost: React.FC = () => {
  const [toast, setToast] = useState<ExternalBookToastState | null>(null);

  useEffect(() => {
    return subscribeExternalBookToast(setToast);
  }, []);

  if (!toast) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-20 left-4 right-4 sm:bottom-5 sm:left-auto sm:right-5 sm:max-w-sm z-[120] rounded-2xl bg-[#0B1830]/95 backdrop-blur text-[#F4F1E8] border border-[#D9A93E]/60 shadow-2xl px-4 py-3"
    >
      <div className="flex items-center gap-3">
        <div className="shrink-0 w-9 h-9 rounded-xl bg-[#D9A93E]/15 text-[#E8BE59] flex items-center justify-center">
          <BookOpen className="w-4 h-4" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-bold leading-snug text-[#F4F1E8]">
            {toast.message}
          </p>
          {toast.title && (
            <p className="text-[11px] text-[#959BB0] truncate mt-0.5">
              {toast.title}
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={dismissExternalBookToast}
          aria-label="Band karein"
          className="shrink-0 p-1 rounded-lg text-[#959BB0] hover:text-white hover:bg-white/10 transition"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};
