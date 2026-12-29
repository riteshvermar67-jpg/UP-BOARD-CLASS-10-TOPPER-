import { useEffect, useRef, useState } from 'react';
import {
  RecaptchaVerifier,
  createUserWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPhoneNumber,
  signInWithPopup,
  signOut,
  updateProfile,
  type ConfirmationResult,
} from 'firebase/auth';
import {
  ArrowLeft,
  Crown,
  KeyRound,
  Lock,
  Mail,
  Phone,
  ShieldCheck,
  Smartphone,
  User,
} from 'lucide-react';
import type { Language, UserProfile } from '../types.ts';
import { APP_BRAND, APP_BRAND_OWNER, APP_TAGLINE } from '../data/syllabus.ts';
import { BrandLogo } from './BrandLogo.tsx';
import { apiRequest, setAuthToken, setManualAuthInProgress, t } from '../lib/api.ts';
import {
  clearSavedReferralCode,
  getSavedReferralCode,
} from '../lib/referral.ts';
import { auth, googleProvider } from '../firebase.ts';
import { formatFirebaseAuthError } from '../lib/firebaseAuthErrors.ts';
import {
  SupportCallButton,
  SupportClosedBanner,
  useSupportAvailability,
} from './SupportContactGate.tsx';
import { ensureAdminDocInFirestore, ensureStudentDocInFirestore } from '../lib/firestoreSync.ts';

interface Props {
  lang: Language;
  initialMode?: 'login' | 'signup';
  premiumPrompt?: boolean;
  onAuthSuccess: (user: UserProfile) => void;
  onOpenAdmin: () => void;
}

export function AuthView({
  lang,
  initialMode = 'login',
  premiumPrompt = false,
  onAuthSuccess,
  onOpenAdmin,
}: Props) {
  // Active Firebase Auth methods: Google Sign-In, Email & Password, and Firebase Mobile OTP
  const [authMethod, setAuthMethod] = useState<'email' | 'phone'>('email');
  const [mode, setMode] = useState<'login' | 'signup'>(initialMode);

  // Email & Password Firebase Auth state
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');

  // Firebase Mobile OTP Auth state
  const [otpStudentName, setOtpStudentName] = useState('');
  const [otpPhoneInput, setOtpPhoneInput] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [otpSentTo, setOtpSentTo] = useState('');
  const [otpConfirmation, setOtpConfirmation] = useState<ConfirmationResult | null>(null);
  const [otpSending, setOtpSending] = useState(false);
  const [otpVerifying, setOtpVerifying] = useState(false);
  const [otpCooldown, setOtpCooldown] = useState(0);
  const recaptchaRef = useRef<RecaptchaVerifier | null>(null);

  // Shared status
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [resetLoading, setResetLoading] = useState(false);
  const [error, setError] = useState('');
  const [infoNotice, setInfoNotice] = useState('');

  const clearRecaptcha = () => {
    if (recaptchaRef.current) {
      try {
        recaptchaRef.current.clear();
      } catch {
        // ignore stale verifier cleanup error
      }
      recaptchaRef.current = null;
    }
    const container = document.getElementById('firebase-phone-recaptcha');
    if (container) {
      container.innerHTML = '';
    }
  };

  useEffect(() => {
    setMode(initialMode);
    setError('');
    setInfoNotice('');
  }, [initialMode]);

  useEffect(() => {
    return () => {
      clearRecaptcha();
    };
  }, []);

  useEffect(() => {
    if (otpCooldown <= 0) return;
    const timer = window.setInterval(() => {
      setOtpCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [otpCooldown]);

  // ===========================================================================
  // 1. GOOGLE SIGN-IN (Firebase Authentication)
  // ===========================================================================
  const handleGoogleSignIn = async () => {
    setError('');
    setInfoNotice('');
    setGoogleLoading(true);
    setManualAuthInProgress(true);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      const idToken = await cred.user.getIdToken();
      let res: { token: string; user: UserProfile };
      try {
        const savedRefCode = getSavedReferralCode();
        res = await apiRequest<{ token: string; user: UserProfile }>('/api/auth/firebase-session', {
          method: 'POST',
          body: JSON.stringify({
            idToken,
            mode: 'student',
            ...(savedRefCode ? { referral_code: savedRefCode } : {}),
          }),
        });
        if (savedRefCode) clearSavedReferralCode();
      } catch (sessionErr: any) {
        if (sessionErr?.status === 401 || sessionErr?.status === 403) {
          await signOut(auth).catch(() => {});
        }
        throw sessionErr;
      }
      setAuthToken(res.token);
      let hydratedUser = res.user;
      try {
        if (res.user.role === 'admin') {
          await ensureAdminDocInFirestore(cred.user);
        } else {
          const fsProfile = await ensureStudentDocInFirestore(cred.user, phone);
          if (fsProfile) {
            hydratedUser = {
              ...res.user,
              firebase_uid: fsProfile.uid,
              name: fsProfile.name || res.user.name,
              phone: fsProfile.phone || res.user.phone,
              photo_url: fsProfile.photoUrl || res.user.photo_url,
              class_name: fsProfile.className || res.user.class_name,
            };
          }
        }
      } catch {
        // Firestore error already logged via handleFirestoreError
      }
      onAuthSuccess(hydratedUser);
    } catch (err: unknown) {
      setError(formatFirebaseAuthError(err, lang));
    } finally {
      setManualAuthInProgress(false);
      setGoogleLoading(false);
    }
  };

  // ===========================================================================
  // 2. EMAIL & PASSWORD REGISTRATION & LOGIN (Firebase Authentication)
  // ===========================================================================
  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfoNotice('');

    const cleanEmail = email.trim().toLowerCase();
    const cleanName = name.trim().slice(0, 80);
    const cleanPhone = phone.trim().slice(0, 24);

    if (mode === 'signup' && cleanName.length < 2) {
      setError(
        t(
          lang,
          'कृपया छात्र का सही पूरा नाम दर्ज करें (कम से कम 2 अक्षर)।',
          'Please enter student full name (at least 2 characters).'
        )
      );
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setError(t(lang, 'कृपया मान्य ईमेल पता दर्ज करें।', 'Please enter a valid email address.'));
      return;
    }
    if (password.length < 6) {
      setError(
        t(lang, 'पासवर्ड कम से कम 6 अक्षरों का होना चाहिए।', 'Password must be at least 6 characters long.')
      );
      return;
    }

    setLoading(true);
    setManualAuthInProgress(true);
    try {
      let fbUser;
      if (mode === 'signup') {
        const cred = await createUserWithEmailAndPassword(auth, cleanEmail, password);
        if (cleanName) {
          await updateProfile(cred.user, { displayName: cleanName }).catch(() => {});
          await cred.user.reload().catch(() => {});
        }
        // Send verification email in background without blocking student onboarding
        void sendEmailVerification(cred.user).catch(() => {});
        fbUser = auth.currentUser || cred.user;
      } else {
        const cred = await signInWithEmailAndPassword(auth, cleanEmail, password);
        fbUser = cred.user;
      }

      const idToken = await fbUser.getIdToken(true);
      let res: { token: string; user: UserProfile };
      try {
        const savedRefCode = getSavedReferralCode();
        res = await apiRequest<{ token: string; user: UserProfile }>('/api/auth/firebase-session', {
          method: 'POST',
          body: JSON.stringify({
            idToken,
            mode: 'student',
            name: mode === 'signup' ? cleanName : undefined,
            phone: mode === 'signup' && cleanPhone ? cleanPhone : undefined,
            ...(savedRefCode ? { referral_code: savedRefCode } : {}),
          }),
        });
        if (savedRefCode) clearSavedReferralCode();
      } catch (sessionErr: any) {
        if (sessionErr?.status === 401 || sessionErr?.status === 403) {
          await signOut(auth).catch(() => {});
        }
        throw sessionErr;
      }
      setAuthToken(res.token);
      let hydratedUser = res.user;
      try {
        if (res.user.role === 'admin') {
          await ensureAdminDocInFirestore(fbUser);
        } else {
          const fsProfile = await ensureStudentDocInFirestore(fbUser, cleanPhone, cleanName);
          if (fsProfile) {
            hydratedUser = {
              ...res.user,
              firebase_uid: fsProfile.uid,
              name: fsProfile.name || res.user.name,
              phone: fsProfile.phone || res.user.phone,
              photo_url: fsProfile.photoUrl || res.user.photo_url,
              class_name: fsProfile.className || res.user.class_name,
            };
          }
        }
      } catch {
        // Firestore error already logged via handleFirestoreError
      }
      onAuthSuccess(hydratedUser);
    } catch (err: unknown) {
      setError(formatFirebaseAuthError(err, lang));
    } finally {
      setManualAuthInProgress(false);
      setLoading(false);
    }
  };

  // ===========================================================================
  // 3. PASSWORD RESET (Firebase Authentication)
  // ===========================================================================
  const handleForgotPassword = async () => {
    setError('');
    setInfoNotice('');
    const cleanEmail = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setError(
        t(
          lang,
          'पासवर्ड रीसेट लिंक भेजने के लिए कृपया पहले ऊपर अपना पंजीकृत ईमेल पता दर्ज करें।',
          'Please enter your registered email address above first to receive a password reset link.'
        )
      );
      return;
    }
    setResetLoading(true);
    try {
      await sendPasswordResetEmail(auth, cleanEmail);
      setInfoNotice(
        t(
          lang,
          `${cleanEmail} पर पासवर्ड रीसेट लिंक भेज दिया गया है। कृपया अपना ईमेल इनबॉक्स (या Spam फ़ोल्डर) जाँचें।`,
          `A password reset link has been sent to ${cleanEmail}. Please check your inbox or spam folder.`
        )
      );
    } catch (err: unknown) {
      setError(formatFirebaseAuthError(err, lang));
    } finally {
      setResetLoading(false);
    }
  };

  // ===========================================================================
  // 3. MOBILE OTP LOGIN & REGISTRATION (Firebase Phone Authentication)
  // ===========================================================================
  const formatIndianE164 = (raw: string): string | null => {
    const digits = raw.replace(/\D/g, '');
    if (digits.length === 10 && /^[6-9]\d{9}$/.test(digits)) {
      return `+91${digits}`;
    }
    if (digits.length === 12 && digits.startsWith('91') && /^[6-9]\d{9}$/.test(digits.slice(2))) {
      return `+${digits}`;
    }
    return null;
  };

  const handleSendMobileOtp = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setError('');
    setInfoNotice('');

    const e164Phone = formatIndianE164(otpPhoneInput);
    if (!e164Phone) {
      setError(
        t(
          lang,
          'कृपया मान्य 10 अंकों का भारतीय मोबाइल नंबर दर्ज करें (6, 7, 8 या 9 से शुरू)।',
          'Please enter a valid 10-digit Indian mobile number starting with 6, 7, 8, or 9.'
        )
      );
      return;
    }

    setOtpSending(true);
    try {
      clearRecaptcha();
      const verifier = new RecaptchaVerifier(auth, 'firebase-phone-recaptcha', {
        size: 'invisible',
      });
      recaptchaRef.current = verifier;

      const confirmation = await signInWithPhoneNumber(auth, e164Phone, verifier);
      setOtpConfirmation(confirmation);
      setOtpSentTo(e164Phone);
      setOtpCode('');
      setOtpCooldown(45);
      setInfoNotice(
        t(
          lang,
          `${e164Phone} पर Firebase द्वारा 6 अंकों का सत्यापन OTP भेजा गया है। कृपया नीचे OTP दर्ज करें।`,
          `A 6-digit verification OTP has been sent to ${e164Phone} via Firebase Authentication. Enter the code below.`
        )
      );
    } catch (err: unknown) {
      clearRecaptcha();
      setError(formatFirebaseAuthError(err, lang));
    } finally {
      setOtpSending(false);
    }
  };

  const handleVerifyMobileOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfoNotice('');

    if (!otpConfirmation) {
      setError(t(lang, 'कृपया पहले मोबाइल नंबर पर OTP भेजें।', 'Please send an OTP to your mobile number first.'));
      return;
    }

    const cleanCode = otpCode.replace(/\D/g, '').trim();
    if (cleanCode.length !== 6) {
      setError(t(lang, 'कृपया SMS में प्राप्त 6 अंकों का OTP दर्ज करें।', 'Please enter the exact 6-digit OTP received via SMS.'));
      return;
    }

    setOtpVerifying(true);
    setManualAuthInProgress(true);
    try {
      const cred = await otpConfirmation.confirm(cleanCode);
      const cleanName = otpStudentName.trim();
      if (cleanName.length >= 2 && !cred.user.displayName) {
        try {
          await updateProfile(cred.user, { displayName: cleanName });
        } catch {
          // non-blocking displayName update
        }
      }

      const idToken = await cred.user.getIdToken();
      let res: { token: string; user: UserProfile };
      try {
        const savedRefCode = getSavedReferralCode();
        res = await apiRequest<{ token: string; user: UserProfile }>('/api/auth/firebase-session', {
          method: 'POST',
          body: JSON.stringify({
            idToken,
            mode: 'student',
            name: cleanName.length >= 2 ? cleanName : undefined,
            phone: cred.user.phoneNumber || otpSentTo,
            ...(savedRefCode ? { referral_code: savedRefCode } : {}),
          }),
        });
        if (savedRefCode) clearSavedReferralCode();
      } catch (sessionErr: any) {
        if (sessionErr?.status === 401 || sessionErr?.status === 403) {
          await signOut(auth).catch(() => {});
        }
        throw sessionErr;
      }

      setAuthToken(res.token);
      let hydratedUser = res.user;
      try {
        const fsProfile = await ensureStudentDocInFirestore(
          cred.user,
          cred.user.phoneNumber || otpSentTo,
          cleanName
        );
        if (fsProfile) {
          hydratedUser = {
            ...res.user,
            firebase_uid: fsProfile.uid,
            name: fsProfile.name || res.user.name,
            phone: fsProfile.phone || res.user.phone,
            class_name: fsProfile.className || res.user.class_name,
            auth_provider: 'phone',
          };
        }
      } catch {
        // Firestore error already handled
      }

      clearRecaptcha();
      onAuthSuccess(hydratedUser);
    } catch (err: unknown) {
      setError(formatFirebaseAuthError(err, lang));
    } finally {
      setManualAuthInProgress(false);
      setOtpVerifying(false);
    }
  };

  const isAnyBusy = loading || googleLoading || resetLoading || otpSending || otpVerifying;

  return (
    <div className="mx-auto max-w-md space-y-6 py-4 pb-12">
      <div className="flex flex-col items-center text-center">
        <BrandLogo variant="icon" size="lg" />
        <p className="mt-3 text-xs font-bold tracking-wider text-[#E8BE59]">{APP_BRAND}</p>
        <h1 className="mt-1 text-2xl font-bold text-[#F4F1E8]">
          {t(lang, 'छात्र लॉगिन एवं पंजीकरण', 'Student Login & Registration')}
        </h1>
        <p className="mt-1.5 text-xs text-[#C7C4B8]">
          {t(
            lang,
            `${APP_BRAND_OWNER} · ${APP_TAGLINE}`,
            `${APP_BRAND_OWNER} · ${APP_TAGLINE}`
          )}
        </p>
      </div>

      {premiumPrompt && (
        <div className="flex items-start gap-2.5 rounded-2xl border border-[#D9A93E]/40 bg-[#0F203F] p-4 text-xs leading-6 text-[#F6DC8C]">
          <Crown className="mt-0.5 h-4 w-4 shrink-0 text-[#E8BE59]" />
          <span>
            {t(
              lang,
              'प्रीमियम सामग्री एक्सेस करने के लिए कृपया Google या Email व Password से लॉगिन करें। लॉगिन के बाद आपका छात्र डैशबोर्ड खुलेगा जहाँ से आप ₹49 वार्षिक योजना (365 दिन) अनलॉक कर सकते हैं।',
              'Please sign in with Google or Email & Password to access premium content. After login, your Student Dashboard opens where you can unlock the ₹49 Annual Plan (365 days).'
            )}
          </span>
        </div>
      )}

      <div className="rounded-2xl border border-[#1E3766] bg-[#0B1830] p-6">
        {/* Method 1: Google Sign-In (Firebase Authentication) */}
        <div className="mb-5 space-y-2">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-[#959BB0]">
            {t(lang, 'विधि 1 · Google Sign-In (Firebase Auth)', 'Method 1 · Google Sign-In (Firebase Auth)')}
          </p>
          <button
            type="button"
            disabled={isAnyBusy}
            onClick={handleGoogleSignIn}
            className="flex min-h-[48px] w-full items-center justify-center gap-2.5 rounded-xl border border-[#D9A93E]/60 bg-[#071124] px-4 py-3 text-sm font-bold text-[#F6DC8C] transition-colors hover:border-[#E8BE59] hover:bg-[#102347] disabled:opacity-60"
          >
            <ShieldCheck className="h-4 w-4 text-[#E8BE59]" />
            <span>
              {googleLoading
                ? t(lang, 'Google से जुड़ रहा है...', 'Connecting with Google...')
                : t(lang, 'Google / Gmail से जारी रखें', 'Continue with Google (Gmail)')}
            </span>
          </button>
        </div>

        <div className="mb-5 flex items-center gap-3 text-[11px] text-[#959BB0]">
          <span className="h-px flex-1 bg-[#1E3766]" />
          <span>{t(lang, 'अथवा Email या Mobile OTP से', 'or via Email / Mobile OTP')}</span>
          <span className="h-px flex-1 bg-[#1E3766]" />
        </div>

        {error && (
          <div
            role="alert"
            className="mb-4 rounded-xl border border-rose-500/40 bg-rose-950/40 p-3 text-xs leading-5 text-rose-200"
          >
            {error}
          </div>
        )}

        {infoNotice && (
          <div
            role="status"
            className="mb-4 rounded-xl border border-emerald-500/40 bg-emerald-950/40 p-3 text-xs leading-5 text-emerald-200"
          >
            {infoNotice}
          </div>
        )}

        {/* Method Switcher: Email & Password vs Firebase Mobile OTP */}
        <div className="mb-5 grid grid-cols-2 rounded-xl border border-[#1E3766] bg-[#071124] p-1">
          <button
            type="button"
            onClick={() => {
              setAuthMethod('email');
              setError('');
              setInfoNotice('');
            }}
            className={`inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg text-xs font-semibold transition-colors ${
              authMethod === 'email' ? 'bg-[#D9A93E] text-[#071124]' : 'text-[#C7C4B8] hover:text-white'
            }`}
          >
            <Mail className="h-3.5 w-3.5" />
            <span>{t(lang, 'ईमेल व पासवर्ड', 'Email & Password')}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setAuthMethod('phone');
              setError('');
              setInfoNotice('');
            }}
            className={`inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg text-xs font-semibold transition-colors ${
              authMethod === 'phone'
                ? 'bg-[#D9A93E] text-[#071124]'
                : 'text-[#C7C4B8] hover:text-white'
            }`}
          >
            <Smartphone className="h-3.5 w-3.5" />
            <span>{t(lang, 'मोबाइल OTP लॉगिन', 'Mobile OTP')}</span>
          </button>
        </div>

        {/* =============================================================== */}
        {/* METHOD 2: EMAIL & PASSWORD (Firebase Authentication)            */}
        {/* =============================================================== */}
        {authMethod === 'email' && (
          <div>
            <div className="mb-5 grid grid-cols-2 rounded-xl border border-[#1E3766] bg-[#071124] p-1">
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setError('');
                  setInfoNotice('');
                }}
                className={`min-h-[38px] rounded-lg text-xs font-semibold ${
                  mode === 'login' ? 'bg-[#102347] text-[#F6DC8C]' : 'text-[#C7C4B8]'
                }`}
              >
                {t(lang, 'ईमेल लॉगिन', 'Email Login')}
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('signup');
                  setError('');
                  setInfoNotice('');
                }}
                className={`min-h-[38px] rounded-lg text-xs font-semibold ${
                  mode === 'signup' ? 'bg-[#102347] text-[#F6DC8C]' : 'text-[#C7C4B8]'
                }`}
              >
                {t(lang, 'नया पंजीकरण (Sign Up)', 'Register (Sign Up)')}
              </button>
            </div>

            <form onSubmit={handleEmailSubmit} className="space-y-4">
              {mode === 'signup' && (
                <>
                  <label className="block space-y-1.5">
                    <span className="text-xs font-semibold text-[#C7C4B8]">
                      {t(lang, 'छात्र का पूरा नाम', 'Student Full Name')}
                    </span>
                    <div className="relative">
                      <User className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#959BB0]" />
                      <input
                        type="text"
                        required
                        minLength={2}
                        maxLength={80}
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder={t(lang, 'जैसे: आरव वर्मा', 'e.g. Aarav Verma')}
                        className="min-h-[46px] w-full rounded-xl border border-[#1E3766] bg-[#071124] pl-10 pr-4 text-sm text-[#F4F1E8] focus:border-[#D9A93E] focus:outline-none"
                      />
                    </div>
                  </label>

                  <label className="block space-y-1.5">
                    <span className="text-xs font-semibold text-[#C7C4B8]">
                      {t(lang, 'मोबाइल नंबर (वैकल्पिक)', 'Mobile Number (Optional)')}
                    </span>
                    <div className="relative">
                      <Phone className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#959BB0]" />
                      <input
                        type="tel"
                        maxLength={24}
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="+91 98XXXXXXXX"
                        className="min-h-[46px] w-full rounded-xl border border-[#1E3766] bg-[#071124] pl-10 pr-4 text-sm text-[#F4F1E8] focus:border-[#D9A93E] focus:outline-none"
                      />
                    </div>
                  </label>
                </>
              )}

              <label className="block space-y-1.5">
                <span className="text-xs font-semibold text-[#C7C4B8]">
                  {t(lang, 'ईमेल पता', 'Email Address')}
                </span>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#959BB0]" />
                  <input
                    type="email"
                    required
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="student@gmail.com"
                    className="min-h-[46px] w-full rounded-xl border border-[#1E3766] bg-[#071124] pl-10 pr-4 text-sm text-[#F4F1E8] focus:border-[#D9A93E] focus:outline-none"
                  />
                </div>
              </label>

              <label className="block space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[#C7C4B8]">
                    {t(lang, 'पासवर्ड (न्यूनतम 6 अक्षर)', 'Password (min 6 characters)')}
                  </span>
                  {mode === 'login' && (
                    <button
                      type="button"
                      disabled={isAnyBusy}
                      onClick={() => void handleForgotPassword()}
                      className="text-[11px] font-semibold text-[#E8BE59] hover:underline disabled:opacity-60"
                    >
                      {resetLoading
                        ? t(lang, 'भेजा जा रहा है...', 'Sending...')
                        : t(lang, 'पासवर्ड भूल गए?', 'Forgot Password?')}
                    </button>
                  )}
                </div>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#959BB0]" />
                  <input
                    type="password"
                    required
                    minLength={6}
                    autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="min-h-[46px] w-full rounded-xl border border-[#1E3766] bg-[#071124] pl-10 pr-4 text-sm text-[#F4F1E8] focus:border-[#D9A93E] focus:outline-none"
                  />
                </div>
              </label>

              <button
                type="submit"
                disabled={isAnyBusy}
                className="min-h-[48px] w-full rounded-xl bg-[#D9A93E] px-5 py-3 text-sm font-bold text-[#071124] hover:bg-[#E8BE59] disabled:opacity-60"
              >
                {loading
                  ? t(lang, 'Firebase से सत्यापित हो रहा है...', 'Authenticating with Firebase...')
                  : mode === 'login'
                    ? t(lang, 'ईमेल से लॉगिन करें', 'Sign In with Email')
                    : t(lang, 'नया छात्र खाता बनाएँ', 'Create Student Account')}
              </button>
            </form>
          </div>
        )}

        {/* =============================================================== */}
        {/* METHOD 3: MOBILE OTP LOGIN (Firebase Phone Authentication)      */}
        {/* =============================================================== */}
        {authMethod === 'phone' && (
          <div className="space-y-4">
            <div className="rounded-xl border border-[#1E3766] bg-[#071124] p-3.5 text-xs leading-5 text-[#C7C4B8]">
              <p className="font-semibold text-[#F6DC8C]">
                {t(lang, 'Firebase Mobile OTP प्रमाणीकरण', 'Firebase Phone OTP Authentication')}
              </p>
              <p className="mt-1 text-[11px] text-[#959BB0]">
                {t(
                  lang,
                  'अपना 10 अंकों का भारतीय मोबाइल नंबर दर्ज करें। सत्यापन के लिए वास्तविक Firebase SMS OTP भेजा जाएगा (कोई नकली OTP नहीं)।',
                  'Enter your 10-digit Indian mobile number. A real Firebase SMS OTP will be sent for verification (no fake OTP).'
                )}
              </p>
            </div>

            {!otpConfirmation ? (
              <form onSubmit={handleSendMobileOtp} className="space-y-4">
                <label className="block space-y-1.5">
                  <span className="text-xs font-semibold text-[#C7C4B8]">
                    {t(lang, 'छात्र का पूरा नाम (नए पंजीकरण हेतु)', 'Student Full Name (for new registration)')}
                  </span>
                  <div className="relative">
                    <User className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#959BB0]" />
                    <input
                      type="text"
                      maxLength={80}
                      value={otpStudentName}
                      onChange={(e) => setOtpStudentName(e.target.value)}
                      placeholder={t(lang, 'जैसे: आरव वर्मा (वैकल्पिक)', 'e.g. Aarav Verma (optional)')}
                      className="min-h-[46px] w-full rounded-xl border border-[#1E3766] bg-[#071124] pl-10 pr-4 text-sm text-[#F4F1E8] focus:border-[#D9A93E] focus:outline-none"
                    />
                  </div>
                </label>

                <label className="block space-y-1.5">
                  <span className="text-xs font-semibold text-[#C7C4B8]">
                    {t(lang, '10 अंकों का मोबाइल नंबर (+91)', '10-Digit Mobile Number (+91)')}
                  </span>
                  <div className="flex items-center gap-2">
                    <span className="inline-flex min-h-[46px] shrink-0 items-center rounded-xl border border-[#1E3766] bg-[#071124] px-3 font-mono-tabular text-sm font-bold text-[#E8BE59]">
                      +91
                    </span>
                    <div className="relative flex-1">
                      <Phone className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#959BB0]" />
                      <input
                        type="tel"
                        inputMode="numeric"
                        required
                        maxLength={10}
                        value={otpPhoneInput}
                        onChange={(e) => setOtpPhoneInput(e.target.value.replace(/\D/g, '').slice(0, 10))}
                        placeholder="98XXXXXXXX"
                        className="min-h-[46px] w-full rounded-xl border border-[#1E3766] bg-[#071124] pl-10 pr-4 font-mono-tabular text-sm text-[#F4F1E8] focus:border-[#D9A93E] focus:outline-none"
                      />
                    </div>
                  </div>
                </label>

                <button
                  type="submit"
                  disabled={isAnyBusy}
                  className="min-h-[48px] w-full rounded-xl bg-[#D9A93E] px-5 py-3 text-sm font-bold text-[#071124] hover:bg-[#E8BE59] disabled:opacity-60"
                >
                  {otpSending
                    ? t(lang, 'Firebase OTP भेजा जा रहा है...', 'Sending Firebase OTP...')
                    : t(lang, 'SMS OTP भेजें', 'Send SMS OTP')}
                </button>
              </form>
            ) : (
              <form onSubmit={handleVerifyMobileOtp} className="space-y-4">
                <div className="flex items-center justify-between gap-2 rounded-xl border border-[#1E3766] bg-[#071124] px-3.5 py-2.5 text-xs">
                  <span className="font-mono-tabular font-semibold text-[#F6DC8C]">{otpSentTo}</span>
                  <button
                    type="button"
                    disabled={isAnyBusy}
                    onClick={() => {
                      setOtpConfirmation(null);
                      setOtpCode('');
                      setError('');
                      setInfoNotice('');
                      clearRecaptcha();
                    }}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#C7C4B8] hover:text-white"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    <span>{t(lang, 'नंबर बदलें', 'Change Number')}</span>
                  </button>
                </div>

                <label className="block space-y-1.5">
                  <span className="text-xs font-semibold text-[#C7C4B8]">
                    {t(lang, '6 अंकों का SMS OTP दर्ज करें', 'Enter 6-Digit SMS OTP')}
                  </span>
                  <div className="relative">
                    <KeyRound className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#959BB0]" />
                    <input
                      type="text"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      required
                      maxLength={6}
                      value={otpCode}
                      onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                      placeholder="••••••"
                      className="min-h-[48px] w-full rounded-xl border border-[#1E3766] bg-[#071124] pl-10 pr-4 font-mono-tabular text-base tracking-[0.35em] text-[#F4F1E8] focus:border-[#D9A93E] focus:outline-none"
                    />
                  </div>
                </label>

                <button
                  type="submit"
                  disabled={isAnyBusy}
                  className="min-h-[48px] w-full rounded-xl bg-[#D9A93E] px-5 py-3 text-sm font-bold text-[#071124] hover:bg-[#E8BE59] disabled:opacity-60"
                >
                  {otpVerifying
                    ? t(lang, 'OTP सत्यापित हो रहा है...', 'Verifying OTP...')
                    : t(lang, 'OTP सत्यापित करें और लॉगिन करें', 'Verify OTP & Continue')}
                </button>

                <div className="flex items-center justify-between text-xs">
                  <span className="text-[#959BB0]">
                    {otpCooldown > 0
                      ? t(lang, `${otpCooldown} सेकंड में पुनः भेजें`, `Resend in ${otpCooldown}s`)
                      : t(lang, 'OTP प्राप्त नहीं हुआ?', 'Did not receive OTP?')}
                  </span>
                  <button
                    type="button"
                    disabled={otpCooldown > 0 || isAnyBusy}
                    onClick={() => void handleSendMobileOtp()}
                    className="font-semibold text-[#E8BE59] hover:underline disabled:opacity-50"
                  >
                    {t(lang, 'नया OTP भेजें', 'Resend OTP')}
                  </button>
                </div>
              </form>
            )}

            <div id="firebase-phone-recaptcha" />
          </div>
        )}
      </div>

      <div className="space-y-2 text-center">
        <button
          type="button"
          onClick={onOpenAdmin}
          className="inline-flex min-h-[40px] items-center gap-1.5 text-xs font-semibold text-[#E8BE59] hover:underline"
        >
          <ShieldCheck className="h-4 w-4" />
          <span>{t(lang, 'एडमिन पैनल लॉगिन (MR, RITESH BABU)', 'Admin Portal Login (MR, RITESH BABU)')}</span>
        </button>
        <AuthSupportHelpline lang={lang} />
      </div>
    </div>
  );
}

function AuthSupportHelpline({ lang }: { lang: Language }) {
  const support = useSupportAvailability();
  if (support.available && support.phone && support.telHref) {
    return (
      <div className="space-y-1.5 text-center">
        <p className="text-xs text-[#959BB0]">
          {t(lang, 'सहायता संपर्क (सुबह 7–8 बजे और शाम 6–8 बजे IST):', 'Support Helpline (7:00 AM–8:00 AM & 6:00 PM–8:00 PM IST):')}{' '}
          <a href={support.telHref} className="font-mono-tabular font-semibold text-[#F6DC8C] hover:underline">
            {support.phone}
          </a>
        </p>
        <SupportCallButton size="sm" lang={lang} />
      </div>
    );
  }
  return (
    <div className="mx-auto max-w-md text-left">
      <SupportClosedBanner sourcePage="auth" compact lang={lang} />
    </div>
  );
}
