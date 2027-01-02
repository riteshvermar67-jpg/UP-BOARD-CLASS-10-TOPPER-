import { CheckCircle2, Loader2, RotateCcw, AlertCircle } from 'lucide-react';
import { formatBytesCompact, type DirectUploadProgressState } from '../lib/supabaseDirectUpload.ts';

interface Props {
  state: DirectUploadProgressState;
  onRetry?: () => void;
  className?: string;
}

export function DirectUploadProgress({ state, onRetry, className = '' }: Props) {
  if (!state || state.status === 'idle') return null;

  const isUploading = state.status === 'uploading';
  const isSuccess = state.status === 'success';
  const isError = state.status === 'error';
  const remainingBytes =
    typeof state.bytesRemaining === 'number'
      ? Math.max(0, state.bytesRemaining)
      : Math.max(0, (state.bytesTotal || 0) - (state.bytesUploaded || 0));

  const modeLabel =
    state.mode === 'chunked' ? 'Chunked Upload' : `Direct Upload (${state.bucket || 'Storage'})`;

  return (
    <div
      role="status"
      aria-live="polite"
      className={`rounded-xl border p-3 text-xs ${
        isError
          ? 'border-rose-500/50 bg-rose-950/50 text-rose-100'
          : isSuccess
            ? 'border-emerald-500/50 bg-emerald-950/45 text-emerald-100'
            : 'border-amber-400/45 bg-[#071124] text-[#F4F1E8]'
      } ${className}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          {isUploading && <Loader2 className="h-4 w-4 shrink-0 animate-spin text-[#E8BE59]" />}
          {isSuccess && <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />}
          {isError && <AlertCircle className="h-4 w-4 shrink-0 text-rose-400" />}
          <span className="truncate font-bold">
            {isUploading
              ? state.saving || state.percent >= 98
                ? `Save ho raha hai... ${state.fileName}`
                : state.resuming
                  ? `${state.percent}% से दोबारा चालू: ${state.fileName}`
                  : `${modeLabel}: ${state.fileName}`
              : isSuccess
                ? `Upload Poora Hua: ${state.fileName}`
                : `Upload Ruka (${state.percent}%): ${state.fileName || 'File'}`}
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-2 font-mono-tabular font-extrabold">
          {isUploading && (
            <>
              <span className="text-[#F6DC8C]">
                {state.saving || state.percent >= 98 ? 'Save ho raha hai...' : `${state.percent}%`}
              </span>
              {!(state.saving || state.percent >= 98) && (
                <span className="text-[11px] font-semibold text-[#C7C4B8]">
                  {`(${formatBytesCompact(state.bytesUploaded)} / ${formatBytesCompact(state.bytesTotal)} · बाकी ${formatBytesCompact(remainingBytes)})`}
                </span>
              )}
            </>
          )}
          {isSuccess && (
            <span className="text-emerald-300">{`100% (${formatBytesCompact(state.bytesTotal)})`}</span>
          )}
          {isError && (
            <>
              {state.percent > 0 && (
                <span className="text-[11px] font-semibold text-rose-200">
                  {`${formatBytesCompact(state.bytesUploaded)} / ${formatBytesCompact(state.bytesTotal)}`}
                </span>
              )}
              {onRetry && (
                <button
                  type="button"
                  onClick={onRetry}
                  className="inline-flex min-h-[30px] cursor-pointer items-center gap-1 rounded-lg bg-rose-600 px-3 py-1 text-[11px] font-extrabold text-white hover:bg-rose-500"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>Retry</span>
                </button>
              )}
            </>
          )}
        </div>
      </div>

      {(isUploading || isSuccess || (isError && state.percent > 0)) && (
        <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[#1E3766]">
          <div
            className={`h-full rounded-full transition-all duration-150 ${
              isSuccess ? 'bg-emerald-500' : isError ? 'bg-rose-500' : 'bg-[#E8BE59]'
            }`}
            style={{ width: `${Math.max(isUploading ? 2 : 0, Math.min(100, state.percent))}%` }}
          />
        </div>
      )}

      {isError && state.error && (
        <p className="mt-1.5 text-[11px] font-medium text-rose-200 break-words">{state.error}</p>
      )}
    </div>
  );
}
