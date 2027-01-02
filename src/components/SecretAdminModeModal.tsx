import { useEffect, useState } from 'react';
import { Lock, X } from 'lucide-react';
import { GoogleAuthProvider, signInWithPopup, signOut } from 'firebase/auth';
import type { UserProfile } from '../types.ts';
import { apiRequest, setManualAuthInProgress } from '../lib/api.ts';
import { auth } from '../firebase.ts';
import { ensureAdminDocInFirestore } from '../lib/firestoreSync.ts';
import { OWNER_ADMIN_EMAIL } from '../lib/firestoreAdminContent.ts';

interface Props {
  open: boolean;
  onClose: () => void;
  onSuccess: (token: string, adminUser: UserProfile) => void;
}

const NOT_ADMIN_GMAIL_ERROR = 'Ye Gmail Admin ka nahi hai';

export function SecretAdminModeModal({ open, onClose, onSuccess }: Props) {
  const [adminGmail, setAdminGmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (open) {
      setAdminGmail('');
      setErrorMsg('');
      setLoading(false);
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

  const handleAdminGmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const enteredEmail = adminGmail.trim().toLowerCase();
    const ownerEmail = OWNER_ADMIN_EMAIL.trim().toLowerCase();

    if (!enteredEmail || enteredEmail !== ownerEmail) {
      setErrorMsg(NOT_ADMIN_GMAIL_ERROR);
      return;
    }

    setErrorMsg('');
    setLoading(true);
    setManualAuthInProgress(true);

    try {
      let fbUser = auth.currentUser;
      const currentEmail = (fbUser?.email || '').trim().toLowerCase();
      const alreadyVerifiedOwner = Boolean(fbUser && fbUser.emailVerified && currentEmail === ownerEmail);

      if (!alreadyVerifiedOwner) {
        const ownerProvider = new GoogleAuthProvider();
        ownerProvider.addScope('email');
        ownerProvider.addScope('profile');
        ownerProvider.setCustomParameters({
          login_hint: ownerEmail,
          prompt: 'select_account',
        });
        const cred = await signInWithPopup(auth, ownerProvider);
        fbUser = cred.user;
      }

      const verifiedEmail = (fbUser?.email || '').trim().toLowerCase();
      if (!fbUser || !fbUser.emailVerified || verifiedEmail !== ownerEmail) {
        await signOut(auth).catch(() => {});
        setErrorMsg(NOT_ADMIN_GMAIL_ERROR);
        return;
      }

      const idToken = await fbUser.getIdToken(true);
      const res = await apiRequest<{ token: string; user: UserProfile }>('/api/auth/firebase-session', {
        method: 'POST',
        body: JSON.stringify({ idToken, mode: 'admin' }),
      });

      if (!res?.token || !res?.user || res.user.role !== 'admin') {
        await signOut(auth).catch(() => {});
        setErrorMsg(NOT_ADMIN_GMAIL_ERROR);
        return;
      }

      await ensureAdminDocInFirestore(fbUser).catch(() => {});
      setAdminGmail('');
      onSuccess(res.token, res.user);
    } catch (err: any) {
      if (err?.status === 403) {
        setErrorMsg(NOT_ADMIN_GMAIL_ERROR);
      } else if (err?.code === 'auth/popup-closed-by-user' || err?.code === 'auth/cancelled-popup-request') {
        setErrorMsg('Google verification band ho gayi. Dobara "Admin Kholo" dabayein.');
      } else {
        setErrorMsg(err?.message || 'Admin verification me samasya aayi. Dobara koshish karein.');
      }
    } finally {
      setManualAuthInProgress(false);
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Admin Gmail Daliye"
      onClick={onClose}
    >
      <form
        onSubmit={(e) => void handleAdminGmailSubmit(e)}
        className="w-full max-w-sm space-y-4 rounded-2xl border border-[#D9A93E]/55 bg-[#0B1830] p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-base font-bold text-[#F6DC8C]">
            <Lock className="h-4 w-4 text-[#E8BE59]" />
            <span>Admin Gmail Daliye</span>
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

        <div className="space-y-2">
          <label htmlFor="admin-gmail-input" className="block text-xs font-semibold text-[#C7C4B8]">
            Admin Gmail
          </label>
          <input
            id="admin-gmail-input"
            type="email"
            autoComplete="email"
            autoFocus
            value={adminGmail}
            onChange={(e) => {
              setAdminGmail(e.target.value);
              if (errorMsg) setErrorMsg('');
            }}
            placeholder="Gmail likhiye..."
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
            disabled={loading}
            className="min-h-[42px] rounded-xl bg-[#D9A93E] px-4 text-xs font-bold text-[#071124] hover:bg-[#E8BE59] disabled:opacity-60"
          >
            {loading ? 'Checking...' : 'Admin Kholo'}
          </button>
        </div>
      </form>
    </div>
  );
}
