import { useEffect, useState } from 'react';
import { Lock, X } from 'lucide-react';
import { signInWithPopup, signOut } from 'firebase/auth';
import type { UserProfile } from '../types.ts';
import { apiRequest, setManualAuthInProgress } from '../lib/api.ts';
import { auth, googleProvider } from '../firebase.ts';
import { ensureAdminDocInFirestore } from '../lib/firestoreSync.ts';
import { OWNER_ADMIN_EMAIL } from '../lib/firestoreAdminContent.ts';

interface Props {
  open: boolean;
  onClose: () => void;
  onSuccess: (token: string, adminUser: UserProfile) => void;
}

export function SecretAdminModeModal({ open, onClose, onSuccess }: Props) {
  const [passcode, setPasscode] = useState('');
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (open) {
      setPasscode('');
      setErrorMsg('');
      setLoading(false);
      setGoogleLoading(false);
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const handleGoogleOwnerLogin = async () => {
    setErrorMsg('');
    setGoogleLoading(true);
    setManualAuthInProgress(true);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      const email = (cred.user.email || '').trim().toLowerCase();
      if (!cred.user.emailVerified || email !== OWNER_ADMIN_EMAIL) {
        await signOut(auth).catch(() => {});
        setErrorMsg(
          `Sirf Owner Admin Gmail (${OWNER_ADMIN_EMAIL}) se hi Admin Login hoga. Dusre Gmail se ADD / DELETE nahi chalega.`
        );
        return;
      }
      const idToken = await cred.user.getIdToken(true);
      const res = await apiRequest<{ token: string; user: UserProfile }>('/api/auth/firebase-session', {
        method: 'POST',
        body: JSON.stringify({ idToken, mode: 'admin' }),
      });
      if (!res?.token || !res?.user || res.user.role !== 'admin') {
        await signOut(auth).catch(() => {});
        setErrorMsg('Admin Login safal nahi hua. Kripya Owner Admin Gmail se dobara koshish karein.');
        return;
      }
      await ensureAdminDocInFirestore(cred.user).catch(() => {});
      setPasscode('');
      onSuccess(res.token, res.user);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Google Admin Login me samasya aayi. Dobara koshish karein.');
    } finally {
      setManualAuthInProgress(false);
      setGoogleLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = passcode;
    if (!trimmed) {
      setErrorMsg('Galat Password');
      return;
    }
    setLoading(true);
    setErrorMsg('');
    try {
      const res = await apiRequest<{ token: string; user: UserProfile }>('/api/admin/login', {
        method: 'POST',
        body: JSON.stringify({ passcode: trimmed }),
      });
      if (!res?.token || !res?.user || res.user.role !== 'admin') {
        setErrorMsg('Galat Password');
        return;
      }
      setPasscode('');
      onSuccess(res.token, res.user);
    } catch (err: any) {
      if (err?.status === 401) {
        setErrorMsg('Galat Password');
      } else if (err?.status === 429) {
        setErrorMsg('Bahut baar galat koshish hui. Thodi der baad dobara koshish karein.');
      } else if (err?.status === 400) {
        setErrorMsg('Admin Password abhi server settings me set nahi hai.');
      } else {
        setErrorMsg('Galat Password');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Admin Mode Login"
      onClick={onClose}
    >
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-sm space-y-4 rounded-2xl border border-[#D9A93E]/55 bg-[#0B1830] p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-base font-bold text-[#F6DC8C]">
            <Lock className="h-4 w-4 text-[#E8BE59]" />
            <span>Admin Login</span>
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#1E3766] text-[#C7C4B8] hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <button
          type="button"
          disabled={googleLoading || loading}
          onClick={() => void handleGoogleOwnerLogin()}
          className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-emerald-500/60 bg-emerald-950/60 px-4 text-xs font-bold text-emerald-200 transition-colors hover:bg-emerald-900/70 disabled:opacity-60"
        >
          <span>
            {googleLoading ? 'Checking Gmail...' : 'Owner Admin Gmail se Login Karein'}
          </span>
        </button>

        <div className="flex items-center gap-2 text-[11px] text-[#959BB0]">
          <div className="h-px flex-1 bg-[#1E3766]" />
          <span>ya Password se</span>
          <div className="h-px flex-1 bg-[#1E3766]" />
        </div>

        <div className="space-y-2">
          <label className="block text-xs font-semibold text-[#C7C4B8]">
            Password
          </label>
          <input
            type="password"
            autoComplete="off"
            value={passcode}
            onChange={(e) => {
              setPasscode(e.target.value);
              if (errorMsg) setErrorMsg('');
            }}
            placeholder="Password daalein..."
            className="min-h-[44px] w-full rounded-xl border border-[#1E3766] bg-[#071124] px-3.5 text-sm text-[#F4F1E8] placeholder-[#959BB0] focus:border-[#D9A93E] focus:outline-none"
          />
          {errorMsg && (
            <p className="text-xs font-bold text-rose-400" role="alert">
              {errorMsg}
            </p>
          )}
        </div>

        <div className="grid grid-cols-2 gap-2.5 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[42px] rounded-xl border border-[#1E3766] bg-[#071124] px-4 text-xs font-semibold text-[#C7C4B8] hover:text-white"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={loading || googleLoading}
            className="min-h-[42px] rounded-xl bg-[#D9A93E] px-4 text-xs font-bold text-[#071124] hover:bg-[#E8BE59] disabled:opacity-60"
          >
            {loading ? 'Checking...' : 'Login'}
          </button>
        </div>
      </form>
    </div>
  );
}
