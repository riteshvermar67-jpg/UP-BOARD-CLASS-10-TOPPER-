import { useEffect, useRef, useState } from 'react';
import {
  EmailAuthProvider,
  reauthenticateWithCredential,
  updatePassword,
} from 'firebase/auth';
import {
  CalendarClock,
  Camera,
  CheckCircle2,
  Crown,
  KeyRound,
  LogOut,
  Mail,
  Phone,
  Save,
  ShieldCheck,
  Trash2,
  User as UserIcon,
} from 'lucide-react';
import type { Language, UserProfile } from '../types.ts';
import { apiRequest, t } from '../lib/api.ts';
import { auth } from '../firebase.ts';
import {
  isFirebaseStudentReady,
  syncStudentProfileToFirestore,
  type FirestoreStudentDoc,
} from '../lib/firestoreSync.ts';

interface Props {
  lang: Language;
  user: UserProfile;
  firestoreProfile?: FirestoreStudentDoc | null;
  firestoreProfileLoading?: boolean;
  firestoreProfileError?: string | null;
  onFirestoreProfileUpdated?: (updated: FirestoreStudentDoc) => void;
  onUserUpdated: (updated: UserProfile) => void;
  onOpenSubscription: () => void;
  onLogout: () => void;
}

export function isSafeAvatarUrl(url: string | null | undefined): boolean {
  if (!url) return false;
  return /^(\/api\/avatars\/[a-zA-Z0-9._\-]+|https:\/\/[a-zA-Z0-9._\-/=?&%:+~]+)$/.test(url);
}

export function StudentProfileSection({
  lang,
  user,
  firestoreProfile = null,
  firestoreProfileLoading = false,
  firestoreProfileError = null,
  onFirestoreProfileUpdated,
  onUserUpdated,
  onOpenSubscription,
  onLogout,
}: Props) {
  const isLocalPseudoEmail = user.email.endsWith('.upboardtopper.local');
  const isFirebaseAccount = Boolean(user.firebase_uid || firestoreProfile?.uid);
  const isFirebasePasswordUser = Boolean(
    isFirebaseAccount &&
      auth.currentUser?.email &&
      auth.currentUser.providerData.some((p) => p.providerId === 'password')
  );
  const isGoogleOrPhoneOnlyAccount = isFirebaseAccount && !isFirebasePasswordUser;

  const [name, setName] = useState(firestoreProfile?.name || user.name || '');
  const [phone, setPhone] = useState(firestoreProfile?.phone || user.phone || '');
  const [email, setEmail] = useState(
    firestoreProfile?.email || (isLocalPseudoEmail ? '' : user.email || '')
  );
  const [savingProfile, setSavingProfile] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);

  // Sync controlled inputs whenever Firestore profile loads or refreshes
  useEffect(() => {
    setName(firestoreProfile?.name || user.name || '');
    setPhone(firestoreProfile?.phone || user.phone || '');
    setEmail(firestoreProfile?.email || (isLocalPseudoEmail ? '' : user.email || ''));
  }, [
    firestoreProfile?.name,
    firestoreProfile?.phone,
    firestoreProfile?.email,
    user.name,
    user.phone,
    user.email,
    isLocalPseudoEmail,
  ]);

  // Password change state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);

  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const formatTimestamp = (iso: string | null | undefined): string => {
    if (!iso) return t(lang, 'उपलब्ध नहीं', 'Not recorded yet');
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) return t(lang, 'उपलब्ध नहीं', 'Not recorded yet');
    return date.toLocaleString(lang === 'hi' ? 'hi-IN' : 'en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const avatarSrc = isSafeAvatarUrl(firestoreProfile?.photoUrl)
    ? firestoreProfile!.photoUrl!
    : isSafeAvatarUrl(user.photo_url)
      ? user.photo_url!
      : isSafeAvatarUrl(auth.currentUser?.photoURL)
        ? auth.currentUser!.photoURL!
        : null;

  const initials = ((firestoreProfile?.name || user.name || 'S'))
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((s) => s[0]?.toUpperCase() || '')
    .join('');

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    if (name.trim().length < 2) {
      setFeedback({
        type: 'error',
        text: t(lang, 'कृपया कम से कम 2 अक्षरों का सही नाम लिखें।', 'Please enter a valid name (at least 2 characters).'),
      });
      return;
    }

    setSavingProfile(true);
    try {
      const payload: Record<string, string> = {
        name: name.trim(),
        phone: phone.trim(),
      };
      if (!isFirebaseAccount && email.trim()) {
        payload.email = email.trim();
      }
      const res = await apiRequest<{ ok: boolean; user: UserProfile }>('/api/student/profile', {
        method: 'PUT',
        body: JSON.stringify(payload),
      });
      onUserUpdated(res.user);

      if (isFirebaseStudentReady(auth.currentUser) && auth.currentUser) {
        const syncedDoc = await syncStudentProfileToFirestore({
          uid: auth.currentUser.uid,
          name: res.user.name,
          phone: res.user.phone,
          className: res.user.class_name || 'Class 10',
        });
        if (syncedDoc && onFirestoreProfileUpdated) {
          onFirestoreProfileUpdated(syncedDoc);
        }
      }

      setFeedback({
        type: 'success',
        text: t(lang, 'आपकी प्रोफ़ाइल सफलतापूर्वक अपडेट हो गई है।', 'Your profile has been updated successfully.'),
      });
    } catch (err: any) {
      setFeedback({
        type: 'error',
        text: err.message || t(lang, 'प्रोफ़ाइल अपडेट करने में त्रुटि आई।', 'Failed to update profile.'),
      });
    } finally {
      setSavingProfile(false);
    }
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFeedback(null);

    if (file.size > 2 * 1024 * 1024) {
      setFeedback({
        type: 'error',
        text: t(lang, 'फ़ोटो का आकार अधिकतम 2 MB होना चाहिए।', 'Profile photo must be 2 MB or smaller.'),
      });
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }

    setUploadingPhoto(true);
    try {
      const formData = new FormData();
      formData.append('photo', file);
      const res = await apiRequest<{ ok: boolean; photo_url: string; user: UserProfile }>(
        '/api/student/profile/photo',
        {
          method: 'POST',
          body: formData,
        }
      );
      onUserUpdated(res.user);

      if (isFirebaseStudentReady(auth.currentUser) && auth.currentUser) {
        const syncedDoc = await syncStudentProfileToFirestore({
          uid: auth.currentUser.uid,
          photoUrl: res.photo_url,
        });
        if (syncedDoc && onFirestoreProfileUpdated) {
          onFirestoreProfileUpdated(syncedDoc);
        }
      }

      setFeedback({
        type: 'success',
        text: t(lang, 'प्रोफ़ाइल फ़ोटो सफलतापूर्वक अपलोड हो गई।', 'Profile photo uploaded successfully.'),
      });
    } catch (err: any) {
      setFeedback({
        type: 'error',
        text: err.message || t(lang, 'फ़ोटो अपलोड करने में समस्या आई।', 'Failed to upload photo.'),
      });
    } finally {
      setUploadingPhoto(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleRemovePhoto = async () => {
    setFeedback(null);
    setUploadingPhoto(true);
    try {
      const res = await apiRequest<{ ok: boolean; user: UserProfile }>('/api/student/profile/photo', {
        method: 'DELETE',
      });
      onUserUpdated(res.user);

      if (isFirebaseStudentReady(auth.currentUser) && auth.currentUser) {
        const syncedDoc = await syncStudentProfileToFirestore({
          uid: auth.currentUser.uid,
          photoUrl: '',
        });
        if (syncedDoc && onFirestoreProfileUpdated) {
          onFirestoreProfileUpdated(syncedDoc);
        }
      }

      setFeedback({
        type: 'success',
        text: t(lang, 'प्रोफ़ाइल फ़ोटो हटा दी गई।', 'Profile photo removed.'),
      });
    } catch (err: any) {
      setFeedback({
        type: 'error',
        text: err.message || t(lang, 'फ़ोटो हटाने में त्रुटि आई।', 'Failed to remove photo.'),
      });
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);

    if (newPassword.length < 6) {
      setFeedback({
        type: 'error',
        text: t(lang, 'नया पासवर्ड कम से कम 6 अक्षरों का रखें।', 'New password must be at least 6 characters.'),
      });
      return;
    }
    if (newPassword !== confirmPassword) {
      setFeedback({
        type: 'error',
        text: t(lang, 'नया पासवर्ड और पुष्टि पासवर्ड मेल नहीं खा रहे हैं।', 'New password and confirmation do not match.'),
      });
      return;
    }

    setSavingPassword(true);
    try {
      if (isFirebasePasswordUser && auth.currentUser && auth.currentUser.email) {
        const credential = EmailAuthProvider.credential(auth.currentUser.email, currentPassword);
        await reauthenticateWithCredential(auth.currentUser, credential);
        await updatePassword(auth.currentUser, newPassword);
      } else {
        await apiRequest('/api/student/profile/change-password', {
          method: 'POST',
          body: JSON.stringify({
            currentPassword,
            newPassword,
          }),
        });
      }
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setFeedback({
        type: 'success',
        text: t(
          lang,
          'आपका पासवर्ड सफलतापूर्वक बदल दिया गया है।',
          'Your password has been updated successfully.'
        ),
      });
    } catch (err: any) {
      const code = String(err?.code || '');
      if (code === 'auth/wrong-password' || code === 'auth/invalid-credential') {
        setFeedback({
          type: 'error',
          text: t(lang, 'वर्तमान पासवर्ड गलत है। कृपया सही पासवर्ड दर्ज करें।', 'Current password is incorrect.'),
        });
      } else if (code === 'auth/weak-password') {
        setFeedback({
          type: 'error',
          text: t(lang, 'कृपया कम से कम 6 अक्षरों का मजबूत नया पासवर्ड चुनें।', 'Please choose a stronger password.'),
        });
      } else {
        setFeedback({
          type: 'error',
          text: err.message || t(lang, 'पासवर्ड बदलने में त्रुटि आई।', 'Unable to change password.'),
        });
      }
    } finally {
      setSavingPassword(false);
    }
  };

  return (
    <div className="space-y-6">
      {feedback && (
        <div
          className={`flex items-center gap-2 rounded-xl border p-4 text-xs font-medium ${
            feedback.type === 'success'
              ? 'border-emerald-500/40 bg-emerald-950/40 text-emerald-200'
              : 'border-rose-500/40 bg-rose-950/40 text-rose-200'
          }`}
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{feedback.text}</span>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: Profile Photo & Personal Info Form */}
        <div className="space-y-6 rounded-2xl border border-[#1E3766] bg-[#0B1830] p-5 sm:p-6 lg:col-span-7">
          <div className="flex flex-col gap-4 border-b border-[#1E3766] pb-5 sm:flex-row sm:items-center">
            <div className="relative flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-2xl border-2 border-[#D9A93E]/60 bg-[#071124]">
              {avatarSrc ? (
                <img
                  src={avatarSrc}
                  alt={user.name}
                  className="h-full w-full object-cover"
                />
              ) : (
                <span className="font-display text-2xl font-bold text-[#E8BE59]">{initials || 'S'}</span>
              )}
            </div>

            <div className="flex-1 space-y-2">
              <div>
                <p className="text-xs font-semibold text-[#E8BE59]">
                  {user.class_name || 'Class 10'} · UP Board 2026-27
                </p>
                <h3 className="text-lg font-bold text-[#F4F1E8]">{user.name}</h3>
              </div>

              {user.role === 'student' && (
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={handlePhotoUpload}
                    className="hidden"
                  />
                  <button
                    type="button"
                    disabled={uploadingPhoto}
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[#D9A93E] px-3.5 py-1.5 text-xs font-bold text-[#071124] hover:bg-[#E8BE59] disabled:opacity-60"
                  >
                    <Camera className="h-3.5 w-3.5" />
                    <span>
                      {uploadingPhoto
                        ? t(lang, 'अपलोड हो रहा है...', 'Uploading...')
                        : t(lang, 'प्रोफ़ाइल फ़ोटो अपलोड करें', 'Upload Profile Photo')}
                    </span>
                  </button>

                  {user.photo_url && (
                    <button
                      type="button"
                      disabled={uploadingPhoto}
                      onClick={() => void handleRemovePhoto()}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-rose-500/40 bg-rose-950/30 px-3 py-1.5 text-xs font-semibold text-rose-200 hover:bg-rose-950/50"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>{t(lang, 'फ़ोटो हटाएँ', 'Remove')}</span>
                    </button>
                  )}
                </div>
              )}
              <p className="text-[11px] text-[#959BB0]">
                {t(lang, 'स्वीकृत प्रारूप: JPG, PNG या WebP (अधिकतम 2 MB)', 'Supported: JPG, PNG, or WebP (max 2 MB)')}
              </p>
            </div>
          </div>

          <form onSubmit={handleSaveProfile} className="space-y-4">
            <h4 className="text-sm font-bold text-[#F4F1E8]">
              {t(lang, 'व्यक्तिगत विवरण संपादित करें (Edit Profile)', 'Edit Personal Information')}
            </h4>

            <label className="block space-y-1.5">
              <span className="flex items-center gap-1.5 text-xs font-semibold text-[#C7C4B8]">
                <UserIcon className="h-3.5 w-3.5 text-[#E8BE59]" />
                {t(lang, 'विद्यार्थी का नाम (Full Name)', 'Student Name')}
              </span>
              <input
                type="text"
                required
                minLength={2}
                maxLength={80}
                disabled={user.role === 'admin'}
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-[#1E3766] bg-[#071124] px-3.5 text-sm text-[#F4F1E8] focus:border-[#D9A93E] focus:outline-none disabled:opacity-60"
              />
            </label>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <label className="block space-y-1.5">
                <span className="flex items-center gap-1.5 text-xs font-semibold text-[#C7C4B8]">
                  <Phone className="h-3.5 w-3.5 text-[#E8BE59]" />
                  {t(lang, 'मोबाइल नंबर (Mobile Number)', 'Mobile Number')}
                </span>
                <input
                  type="tel"
                  disabled={user.role === 'admin'}
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+91 9876543210"
                  className="min-h-[44px] w-full rounded-xl border border-[#1E3766] bg-[#071124] px-3.5 font-mono-tabular text-sm text-[#F4F1E8] focus:border-[#D9A93E] focus:outline-none disabled:opacity-60"
                />
              </label>

              <label className="block space-y-1.5">
                <span className="flex items-center gap-1.5 text-xs font-semibold text-[#C7C4B8]">
                  <Mail className="h-3.5 w-3.5 text-[#E8BE59]" />
                  {t(lang, 'ईमेल पता (Email)', 'Email Address')}
                </span>
                <input
                  type="email"
                  disabled={isFirebaseAccount || user.role === 'admin'}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder={isLocalPseudoEmail ? t(lang, 'फ़ोन OTP लॉगिन', 'Phone OTP Login') : 'student@gmail.com'}
                  className="min-h-[44px] w-full rounded-xl border border-[#1E3766] bg-[#071124] px-3.5 text-sm text-[#F4F1E8] focus:border-[#D9A93E] focus:outline-none disabled:opacity-60"
                />
              </label>
            </div>

            {isFirebaseAccount && (
              <div className="space-y-3 rounded-xl border border-[#1E3766] bg-[#071124] p-4 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-300">
                    <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
                    <span>
                      {t(lang, 'Firebase Firestore छात्र रिकॉर्ड', 'Firebase Firestore Student Record')}
                    </span>
                  </span>
                  <span className="font-mono-tabular text-[11px] text-[#959BB0]">
                    {firestoreProfileLoading
                      ? t(lang, 'लोड हो रहा है...', 'Loading...')
                      : firestoreProfile
                        ? `students/${firestoreProfile.uid.slice(0, 10)}…`
                        : t(lang, 'सत्यापित खाता', 'Verified Account')}
                  </span>
                </div>

                {firestoreProfileError && (
                  <p className="text-[11px] text-rose-300">{firestoreProfileError}</p>
                )}

                {firestoreProfile && (
                  <div className="grid grid-cols-1 gap-2.5 border-t border-[#1E3766]/70 pt-3 sm:grid-cols-2">
                    <div>
                      <p className="text-[11px] text-[#959BB0]">
                        {t(lang, 'Firebase UID (Document ID)', 'Firebase UID (Document ID)')}
                      </p>
                      <p className="mt-0.5 truncate font-mono-tabular text-[11px] font-semibold text-[#F4F1E8]">
                        {firestoreProfile.uid}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] text-[#959BB0]">
                        {t(lang, 'भूमिका एवं योजना (सुरक्षित)', 'Role & Plan (Protected)')}
                      </p>
                      <p className="mt-0.5 text-[11px] font-semibold text-[#F6DC8C]">
                        {firestoreProfile.role} · {firestoreProfile.subscriptionStatus}
                      </p>
                    </div>
                    <div>
                      <p className="inline-flex items-center gap-1 text-[11px] text-[#959BB0]">
                        <CalendarClock className="h-3 w-3 text-[#E8BE59]" />
                        <span>{t(lang, 'प्रोफ़ाइल निर्माण तिथि', 'Profile Created Date')}</span>
                      </p>
                      <p className="mt-0.5 font-mono-tabular text-[11px] text-[#C7C4B8]">
                        {formatTimestamp(firestoreProfile.createdAtIso)}
                      </p>
                    </div>
                    <div>
                      <p className="inline-flex items-center gap-1 text-[11px] text-[#959BB0]">
                        <CalendarClock className="h-3 w-3 text-[#E8BE59]" />
                        <span>{t(lang, 'अंतिम लॉगिन तिथि', 'Last Login Date')}</span>
                      </p>
                      <p className="mt-0.5 font-mono-tabular text-[11px] text-[#C7C4B8]">
                        {formatTimestamp(firestoreProfile.lastLoginAtIso)}
                      </p>
                    </div>
                  </div>
                )}
              </div>
            )}

            {user.role === 'student' && (
              <button
                type="submit"
                disabled={savingProfile}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#D9A93E] px-5 py-2.5 text-xs font-bold text-[#071124] hover:bg-[#E8BE59] disabled:opacity-60"
              >
                <Save className="h-4 w-4" />
                <span>
                  {savingProfile
                    ? t(lang, 'सहेजा जा रहा है...', 'Saving...')
                    : t(lang, 'प्रोफ़ाइल बदलाव सहेजें', 'Save Profile Changes')}
                </span>
              </button>
            )}
          </form>
        </div>

        {/* Right: Password Security, Subscription Status & Logout */}
        <div className="space-y-5 lg:col-span-5">
          {/* Change Password Card */}
          <div className="space-y-4 rounded-2xl border border-[#1E3766] bg-[#0B1830] p-5 sm:p-6">
            <div className="flex items-center gap-2">
              <KeyRound className="h-5 w-5 text-[#E8BE59]" />
              <h4 className="text-sm font-bold text-[#F4F1E8]">
                {t(lang, 'पासवर्ड बदलें (Change Password)', 'Change Password')}
              </h4>
            </div>

            {isGoogleOrPhoneOnlyAccount ? (
              <div className="rounded-xl border border-[#1E3766] bg-[#071124] p-4 text-xs leading-6 text-[#C7C4B8]">
                {t(
                  lang,
                  'आपने Google Gmail (Firebase Authentication) से लॉगिन किया है। आपकी सुरक्षा Google खाते द्वारा प्रबंधित है, इसलिए अलग ऐप पासवर्ड की आवश्यकता नहीं है।',
                  'You signed in via Google Gmail (Firebase Authentication). Your login security is managed directly by your Google account.'
                )}
              </div>
            ) : user.role === 'admin' ? (
              <div className="rounded-xl border border-[#1E3766] bg-[#071124] p-4 text-xs text-[#C7C4B8]">
                {t(lang, 'एडमिन सुरक्षा पासकोड सर्वर सेटिंग्स से प्रबंधित होता है।', 'Admin passcode is managed via server settings.')}
              </div>
            ) : (
              <form onSubmit={handleChangePassword} className="space-y-3">
                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-[#C7C4B8]">
                    {t(lang, 'वर्तमान पासवर्ड', 'Current Password')}
                  </span>
                  <input
                    type="password"
                    required
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    className="min-h-[42px] w-full rounded-xl border border-[#1E3766] bg-[#071124] px-3.5 text-sm text-[#F4F1E8] focus:border-[#D9A93E] focus:outline-none"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-[#C7C4B8]">
                    {t(lang, 'नया पासवर्ड (न्यूनतम 6 अक्षर)', 'New Password (min 6 chars)')}
                  </span>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    className="min-h-[42px] w-full rounded-xl border border-[#1E3766] bg-[#071124] px-3.5 text-sm text-[#F4F1E8] focus:border-[#D9A93E] focus:outline-none"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-[#C7C4B8]">
                    {t(lang, 'नए पासवर्ड की पुष्टि करें', 'Confirm New Password')}
                  </span>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    className="min-h-[42px] w-full rounded-xl border border-[#1E3766] bg-[#071124] px-3.5 text-sm text-[#F4F1E8] focus:border-[#D9A93E] focus:outline-none"
                  />
                </label>

                <button
                  type="submit"
                  disabled={savingPassword}
                  className="min-h-[42px] w-full rounded-xl border border-[#D9A93E]/60 bg-[#071124] px-4 py-2 text-xs font-bold text-[#F6DC8C] hover:bg-[#14284C] disabled:opacity-60"
                >
                  {savingPassword
                    ? t(lang, 'अपडेट हो रहा है...', 'Updating...')
                    : t(lang, 'पासवर्ड अपडेट करें', 'Update Password')}
                </button>
              </form>
            )}
          </div>

          {/* Membership & Logout Card */}
          <div className="space-y-4 rounded-2xl border border-[#1E3766] bg-[#0B1830] p-5 sm:p-6">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Crown className="h-5 w-5 text-[#E8BE59]" />
                <h4 className="text-sm font-bold text-[#F4F1E8]">
                  {t(lang, 'सदस्यता व सत्र (Account)', 'Membership & Session')}
                </h4>
              </div>
              <span
                className={`rounded-md px-2 py-0.5 text-[11px] font-bold ${
                  user.subscription_status === 'active' || user.role === 'admin'
                    ? 'bg-emerald-950/60 text-emerald-300'
                    : 'bg-[#14284C] text-[#F6DC8C]'
                }`}
              >
                {user.subscription_status === 'active' || user.role === 'admin'
                  ? t(lang, '₹199 प्रीमियम सक्रिय', 'Premium Active')
                  : t(lang, 'फ्री खाता', 'Free Plan')}
              </span>
            </div>

            <div className="flex flex-wrap gap-2.5">
              <button
                type="button"
                onClick={onOpenSubscription}
                className="flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#D9A93E] px-4 py-2 text-xs font-bold text-[#071124] hover:bg-[#E8BE59]"
              >
                <Crown className="h-4 w-4" />
                <span>
                  {user.subscription_status === 'active'
                    ? t(lang, 'सदस्यता विवरण देखें', 'View Subscription')
                    : t(lang, '₹199 प्रीमियम अनलॉक करें', 'Upgrade ₹199 Plan')}
                </span>
              </button>

              <button
                type="button"
                onClick={onLogout}
                className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-rose-500/45 bg-rose-950/30 px-4 py-2 text-xs font-bold text-rose-200 hover:bg-rose-950/55"
              >
                <LogOut className="h-4 w-4" />
                <span>{t(lang, 'लॉगआउट (Logout)', 'Logout')}</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
