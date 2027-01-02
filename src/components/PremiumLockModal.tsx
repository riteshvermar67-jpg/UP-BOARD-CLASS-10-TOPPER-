import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import {
  ImagePlus,
  Lock,
  MessageCircle,
  Send,
  Smartphone,
  Trash2,
  X,
} from 'lucide-react';
import type { Language, ManualUpiPaymentRecord, UserProfile } from '../types.ts';
import { auth } from '../firebase.ts';
import { apiRequest, t } from '../lib/api.ts';
import { syncManualUpiSubmissionToFirestore } from '../lib/firestoreSync.ts';
import {
  buildWhatsAppRedirectHref,
  usePaymentCheckoutConfig,
} from '../lib/ownerContact.ts';
import {
  DEFAULT_BATCH_PRICE_INR,
  DEFAULT_PAYEE_NAME,
  DynamicUpiQr,
  UPI_APP_BUTTON_LIST,
  buildUpiAppDeepLink,
  buildUpiPaymentUri,
  sanitizeUpiPayeeName,
  type UpiAppTarget,
} from './DynamicUpiQr.tsx';

interface Props {
  open: boolean;
  lang: Language;
  user: UserProfile | null;
  classLevel?: '10' | '12';
  onClose: () => void;
  onPaymentRequested: () => void;
}

const MAX_SCREENSHOT_BYTES = 5 * 1024 * 1024;
const ALLOWED_SCREENSHOT_TYPES = new Set(['image/png', 'image/jpeg', 'image/jpg', 'image/webp']);

export function PremiumLockModal({ open, lang, user, classLevel = '10', onClose, onPaymentRequested }: Props) {
  const [submitting, setSubmitting] = useState(false);
  const [uploadingShot, setUploadingShot] = useState(false);
  const [requestedOk, setRequestedOk] = useState(false);
  const [utrNumber, setUtrNumber] = useState('');
  const [screenshotFile, setScreenshotFile] = useState<File | null>(null);
  const [screenshotPreviewUrl, setScreenshotPreviewUrl] = useState<string | null>(null);
  const [upiNotice, setUpiNotice] = useState('');
  const [selectedUpiApp, setSelectedUpiApp] = useState<UpiAppTarget>('other_upi');
  const [errorMsg, setErrorMsg] = useState('');
  const upiTimerRef = useRef<number | null>(null);
  const qrContainerRef = useRef<HTMLDivElement | null>(null);
  const checkoutConfig = usePaymentCheckoutConfig(open);
  const UPI_ID = checkoutConfig.upiId;
  const PAYEE_NAME = checkoutConfig.payeeName || DEFAULT_PAYEE_NAME;
  const BATCH_PRICE_INR = checkoutConfig.coursePriceInr || DEFAULT_BATCH_PRICE_INR;

  const serverStatus =
    classLevel === '12'
      ? user?.payment_request_status_12
      : user?.payment_request_status;

  useEffect(() => {
    setRequestedOk(false);
    setScreenshotFile(null);
    setUtrNumber('');
    setSelectedUpiApp('other_upi');
    setErrorMsg('');
  }, [classLevel, open]);

  useEffect(() => {
    if (serverStatus === 'rejected' || serverStatus === 'active') {
      setRequestedOk(false);
    }
  }, [serverStatus]);

  useEffect(() => {
    if (!screenshotFile) {
      setScreenshotPreviewUrl(null);
      return;
    }
    const objUrl = URL.createObjectURL(screenshotFile);
    setScreenshotPreviewUrl(objUrl);
    return () => {
      URL.revokeObjectURL(objUrl);
    };
  }, [screenshotFile]);

  useEffect(() => {
    if (!open) {
      setUpiNotice('');
      setErrorMsg('');
      if (upiTimerRef.current !== null) {
        window.clearTimeout(upiTimerRef.current);
        upiTimerRef.current = null;
      }
      return;
    }

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    const handleVisibility = () => {
      if (document.visibilityState === 'hidden' && upiTimerRef.current !== null) {
        window.clearTimeout(upiTimerRef.current);
        upiTimerRef.current = null;
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('visibilitychange', handleVisibility);
      if (upiTimerRef.current !== null) {
        window.clearTimeout(upiTimerRef.current);
        upiTimerRef.current = null;
      }
    };
  }, [open, onClose]);

  if (!open) return null;
  const isClassActive =
    classLevel === '12'
      ? user?.subscription_status_12 === 'active'
      : user?.subscription_status === 'active';
  if (user?.role === 'admin' || isClassActive) return null;

  const isPending = requestedOk || serverStatus === 'pending';

  const isRejected = !isPending && serverStatus === 'rejected';

  const rejectionReason =
    classLevel === '12'
      ? user?.rejection_reason_12 || ''
      : user?.rejection_reason || '';

  const upiDeepLink = buildUpiPaymentUri({
    upiId: UPI_ID,
    payeeName: PAYEE_NAME,
    amountInr: BATCH_PRICE_INR,
    classLevel,
  });

  const launchUpiTarget = (targetApp: UpiAppTarget, targetLabel: string) => {
    setSelectedUpiApp(targetApp);
    setUpiNotice('');
    if (upiTimerRef.current !== null) {
      window.clearTimeout(upiTimerRef.current);
      upiTimerRef.current = null;
    }

    const targetLink =
      targetApp === 'other_upi'
        ? upiDeepLink
        : buildUpiAppDeepLink({
            app: targetApp,
            upiId: UPI_ID,
            payeeName: PAYEE_NAME,
            amountInr: BATCH_PRICE_INR,
            classLevel,
          });

    if (!targetLink) {
      setUpiNotice(
        t(
          lang,
          'Payment details load ho rahi hain, 2 second ruk kar dobara dabao ya QR Code scan karo.',
          'Payment details are still loading. Please try again shortly or scan the QR Code.'
        )
      );
      return;
    }

    try {
      const link = document.createElement('a');
      link.href = targetLink;
      link.style.display = 'none';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } catch {
      setUpiNotice(
        t(
          lang,
          targetApp === 'other_upi'
            ? `UPI App nahi khula? Upar QR Code scan karke ₹${BATCH_PRICE_INR} pay karein.`
            : `${targetLabel} aapke phone me nahi khula — upar QR Code scan karke ₹${BATCH_PRICE_INR} pay karein.`,
          targetApp === 'other_upi'
            ? `UPI app did not open? Scan the QR Code above to pay ₹${BATCH_PRICE_INR}.`
            : `${targetLabel} did not open on your phone — scan the QR Code above to pay ₹${BATCH_PRICE_INR}.`
        )
      );
      return;
    }

    upiTimerRef.current = window.setTimeout(() => {
      if (document.visibilityState === 'visible') {
        setUpiNotice(
          t(
            lang,
            targetApp === 'other_upi'
              ? `UPI App nahi khula? Upar QR Code scan karke ₹${BATCH_PRICE_INR} pay karein.`
              : `${targetLabel} aapke phone me nahi khula — upar QR Code scan karke ₹${BATCH_PRICE_INR} pay karein.`,
            targetApp === 'other_upi'
              ? `UPI app did not open? Scan the QR Code above to pay ₹${BATCH_PRICE_INR}.`
              : `${targetLabel} did not open on your phone — scan the QR Code above to pay ₹${BATCH_PRICE_INR}.`
          )
        );
      }
      upiTimerRef.current = null;
    }, 1250);
  };

  const handleUpiPayClick = () => {
    launchUpiTarget('other_upi', 'UPI App');
  };

  const handleScreenshotChange = (e: ChangeEvent<HTMLInputElement>) => {
    setErrorMsg('');
    const file = e.target.files?.[0] || null;
    e.target.value = '';
    if (!file) return;
    if (!ALLOWED_SCREENSHOT_TYPES.has((file.type || '').toLowerCase())) {
      setErrorMsg(
        t(
          lang,
          'Sirf PNG, JPG ya WebP screenshot chunein.',
          'Please select a PNG, JPG, or WebP screenshot.'
        )
      );
      return;
    }
    if (file.size > MAX_SCREENSHOT_BYTES) {
      setErrorMsg(
        t(
          lang,
          'Screenshot 5 MB se chhota hona chahiye.',
          'Screenshot must be smaller than 5 MB.'
        )
      );
      return;
    }
    setScreenshotFile(file);
  };

  const handleSubmitScreenshot = async () => {
    const cleanedUtr = utrNumber.replace(/\s+/g, '').trim();
    if (!screenshotFile && !cleanedUtr) {
      setErrorMsg(
        t(
          lang,
          'Pehle payment screenshot select karein (ya UTR number likhein).',
          'Please select your payment screenshot (or enter your UTR number) first.'
        )
      );
      return;
    }
    if (cleanedUtr && (cleanedUtr.length < 6 || cleanedUtr.length > 64 || !/^[a-zA-Z0-9_\-]+$/.test(cleanedUtr))) {
      setErrorMsg(
        t(
          lang,
          'Sahi 6–64 akshar ka UTR / Transaction ID likhein (ya khali chhod kar sirf screenshot bhejein).',
          'Enter a valid 6–64 character UTR / Transaction ID (or leave blank and send screenshot only).'
        )
      );
      return;
    }
    setErrorMsg('');
    setUploadingShot(true);
    try {
      const formData = new FormData();
      if (screenshotFile) {
        formData.append('screenshot', screenshotFile);
      }
      if (cleanedUtr) {
        formData.append('utr_number', cleanedUtr);
      }
      formData.append('class_level', classLevel);
      formData.append('upi_app', selectedUpiApp);
      const res = await apiRequest<{
        ok: boolean;
        submission?: ManualUpiPaymentRecord;
      }>('/api/payments/upi-manual-submit', {
        method: 'POST',
        body: formData,
      });
      const firebaseUid = auth.currentUser?.uid || user?.firebase_uid || null;
      if (firebaseUid && res?.submission) {
        void syncManualUpiSubmissionToFirestore(res.submission, firebaseUid).catch(() => {});
      }
      setScreenshotFile(null);
      setUtrNumber('');
      setRequestedOk(true);
      onPaymentRequested();
    } catch (err: any) {
      setErrorMsg(
        err?.message ||
          t(
            lang,
            'Payment proof bhejne me dikkat aayi. Dobara koshish karein.',
            'Failed to upload payment proof. Please try again.'
          )
      );
    } finally {
      setUploadingShot(false);
    }
  };

  const studentName = user?.name?.trim() || 'Student';
  const classLabel = classLevel === '12' ? 'Class 12th' : 'Class 10th';
  const whatsappHref = buildWhatsAppRedirectHref(
    lang === 'en'
      ? `I have paid Rs.${BATCH_PRICE_INR} for ${classLabel}. My name is ${studentName}. Please activate my ${classLabel} account.`
      : `Maine Rs.${BATCH_PRICE_INR} Pay kar diya (${classLabel}), mera naam ${studentName} hai, please ${classLabel} Active karo`
  );

  const handlePaidClick = async () => {
    setErrorMsg('');
    setSubmitting(true);
    try {
      const endpoint =
        classLevel === '12' ? '/api/class12/payments/i-have-paid' : '/api/payments/i-have-paid';
      await apiRequest(endpoint, {
        method: 'POST',
      });
      setRequestedOk(true);
      onPaymentRequested();
    } catch (err: any) {
      setErrorMsg(
        err?.message ||
          t(
            lang,
            'Request bhejne me dikkat aayi. Dobara koshish karein.',
            'Failed to send request. Please try again.'
          )
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
      role="dialog"
      aria-modal="true"
      aria-label={t(
        lang,
        'Full Batch - Sirf ₹49 - 1 Saal Ke Liye',
        'Full Batch - Only ₹49 - For 1 Year'
      )}
      onClick={onClose}
    >
      <div
        className="relative max-h-[92vh] w-full max-w-md space-y-4 overflow-y-auto rounded-2xl border border-[#D9A93E]/70 bg-[#0B1830] p-5 text-center shadow-2xl sm:p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="absolute right-3 top-3 inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#1E3766] bg-[#071124] text-[#C7C4B8] hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-2xl border border-[#D9A93E]/50 bg-[#14284C] text-[#E8BE59]">
          <Lock className="h-5 w-5" />
        </div>

        <div className="space-y-1.5">
          <h2 className="text-lg font-extrabold text-[#F6DC8C] sm:text-xl">
            {t(
              lang,
              `Full Batch (${classLabel}) - Sirf ₹49 - 1 Saal Ke Liye`,
              `Full Batch (${classLabel}) - Only ₹49 - For 1 Year`
            )}
          </h2>
          <p className="font-mono-tabular text-4xl font-extrabold tracking-tight text-white">
            ₹49
          </p>
          <p className="text-xs font-semibold text-[#C7C4B8] sm:text-sm">
            {PAYEE_NAME}
          </p>
        </div>

        {/* Status Indicator */}
        <div
          className={`space-y-2 rounded-xl border px-3 py-2.5 text-xs font-bold ${
            isPending
              ? 'border-amber-400/60 bg-amber-950/40 text-amber-200'
              : isRejected
                ? 'border-rose-500/55 bg-rose-950/40 text-rose-200'
                : 'border-[#1E3766] bg-[#071124] text-[#F6DC8C]'
          }`}
        >
          <p>
            {isPending
              ? t(lang, 'Aapki payment check ho rahi hai, thoda wait karo', 'Your payment is being checked, please wait a moment')
              : isRejected
                ? t(lang, 'Payment Reject Ho Gayi Hai', 'Payment Rejected')
                : t(lang, 'अभी भुगतान करें — ₹49 Auto-Fill QR', 'Pay Now — ₹49 Auto-Fill QR')}
          </p>
          {isPending && (
            <>
              <p className="font-normal leading-5 text-amber-100/95">
                {t(
                  lang,
                  'Admin verify karte hi aapka Premium turant chalu ho jayega. Koi dikkat ho to neeche WhatsApp pe baat karo.',
                  'As soon as Admin verifies your payment, Premium unlocks automatically. Need help? Chat on WhatsApp below.'
                )}
              </p>
              <a
                href={whatsappHref}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[34px] items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-emerald-500"
              >
                <MessageCircle className="h-3.5 w-3.5 shrink-0" />
                <span>{t(lang, 'व्हाट्सऐप मदद', 'WhatsApp Help')}</span>
              </a>
            </>
          )}
          {isRejected && (
            <p className="font-normal leading-5 text-rose-100/95">
              {rejectionReason
                ? t(lang, `Karan: ${rejectionReason}`, `Reason: ${rejectionReason}`)
                : t(
                    lang,
                    'Payment verify nahi ho payi. Kripya sahi screenshot / payment dubara bhejein.',
                    'Payment could not be verified. Please resend a valid screenshot.'
                  )}
            </p>
          )}
        </div>

        {/* Ek hi QR + peela Pay Button + 5 bade rang-birange UPI App buttons */}
        <div className="space-y-3 pt-1">
          <div
            ref={qrContainerRef}
            className="mx-auto flex h-[210px] w-[210px] items-center justify-center rounded-2xl border-2 border-[#D9A93E]/70 bg-white p-2 shadow-lg"
          >
            <DynamicUpiQr
              upiId={UPI_ID}
              payeeName={PAYEE_NAME}
              amountInr={BATCH_PRICE_INR}
              classLevel={classLevel}
              width={420}
            />
          </div>

          <p className="text-xs font-extrabold text-[#F6DC8C] sm:text-sm">
            {t(
              lang,
              `Scan karte hi ₹${BATCH_PRICE_INR} aur ${sanitizeUpiPayeeName(PAYEE_NAME)} apne-aap bhara aayega`,
              `Scanning auto-fills ₹${BATCH_PRICE_INR} and ${sanitizeUpiPayeeName(PAYEE_NAME)}`
            )}
          </p>

          <button
            type="button"
            onClick={handleUpiPayClick}
            className="flex min-h-[50px] w-full items-center justify-center gap-2 rounded-xl border border-[#D9A93E]/70 bg-gradient-to-r from-[#D9A93E] to-[#E8BE59] px-4 py-2.5 text-sm font-extrabold text-[#071124] transition hover:brightness-105"
          >
            <Smartphone className="h-4 w-4 shrink-0" />
            <span>
              {t(
                lang,
                `₹${BATCH_PRICE_INR} Pay Karein (Kisi Bhi UPI App Se)`,
                `Pay ₹${BATCH_PRICE_INR} (Any UPI App)`
              )}
            </span>
          </button>

          <div className="flex flex-col gap-2.5 pt-1">
            {UPI_APP_BUTTON_LIST.map((app) => (
              <button
                key={app.id}
                type="button"
                onClick={() => launchUpiTarget(app.id, app.label)}
                className={`flex min-h-[54px] w-full items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-left shadow-md transition active:scale-[0.99] ${app.buttonClass}`}
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <span
                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${app.badgeClass}`}
                  >
                    <Smartphone className="h-4 w-4 shrink-0" />
                  </span>
                  <div className="min-w-0">
                    <p
                      className={`truncate text-sm font-extrabold leading-tight ${
                        app.id === 'google_pay'
                          ? 'drop-shadow-[0_1px_2px_rgba(0,0,0,0.65)]'
                          : ''
                      }`}
                    >
                      {app.label}
                    </p>
                    <p
                      className={`truncate text-[11px] font-semibold opacity-95 ${
                        app.id === 'google_pay'
                          ? 'drop-shadow-[0_1px_2px_rgba(0,0,0,0.65)]'
                          : ''
                      }`}
                    >
                      {t(lang, app.subtitleHi, app.subtitleEn)}
                    </p>
                  </div>
                </div>
                <span
                  className={`shrink-0 rounded-lg px-2 py-0.5 font-mono-tabular text-xs font-extrabold ${app.badgeClass} ${
                    app.id === 'google_pay'
                      ? 'drop-shadow-[0_1px_2px_rgba(0,0,0,0.5)]'
                      : ''
                  }`}
                >
                  ₹{BATCH_PRICE_INR}
                </span>
              </button>
            ))}
          </div>

          {upiNotice && (
            <div
              role="alert"
              className="space-y-2 rounded-xl border border-amber-400/50 bg-amber-950/40 p-3 text-xs font-semibold leading-5 text-amber-200"
            >
              <p>{upiNotice}</p>
              <button
                type="button"
                onClick={() =>
                  qrContainerRef.current?.scrollIntoView({
                    behavior: 'smooth',
                    block: 'center',
                  })
                }
                className="inline-flex min-h-[32px] items-center justify-center rounded-lg border border-[#D9A93E]/70 bg-[#14284C] px-3 py-1 text-[11px] font-extrabold text-[#F6DC8C] hover:bg-[#1E3766]"
              >
                {t(lang, 'Upar QR Code Dekhein', 'View QR Code Above')}
              </button>
            </div>
          )}
        </div>

        {/* Payment Proof: Screenshot + Optional UTR straight to Admin Pending queue */}
        {!isPending && (
          <div className="space-y-3 rounded-xl border border-dashed border-[#D9A93E]/55 bg-[#071124] p-3.5 text-left">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="space-y-0.5">
                <p className="text-xs font-extrabold text-[#F6DC8C]">
                  {t(lang, 'Payment ho gaya? Screenshot / UTR bhejein', 'Paid? Send Screenshot / UTR')}
                </p>
                <p className="text-[11px] text-[#959BB0]">
                  {t(lang, 'Seedha Admin ko Pending me dikhega', 'Goes straight to Admin Pending')}
                </p>
              </div>
              <label className="inline-flex min-h-[38px] cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-[#D9A93E]/70 bg-[#14284C] px-3 py-1.5 text-xs font-bold text-[#F6DC8C] hover:bg-[#1E3766]">
                <ImagePlus className="h-3.5 w-3.5 text-[#E8BE59]" />
                <span>
                  {screenshotFile
                    ? t(lang, 'Badlein', 'Change')
                    : t(lang, 'Screenshot Chunein', 'Select Photo')}
                </span>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handleScreenshotChange}
                  className="sr-only"
                />
              </label>
            </div>

            {screenshotFile && screenshotPreviewUrl && (
              <div className="flex items-center gap-2.5 rounded-lg border border-[#1E3766] bg-[#0B1830] p-2">
                <img
                  src={screenshotPreviewUrl}
                  alt={t(lang, 'Payment Screenshot Preview', 'Payment Screenshot Preview')}
                  className="h-12 w-12 shrink-0 rounded-md border border-[#1E3766] object-cover"
                />
                <div className="min-w-0 flex-1 text-[11px]">
                  <p className="truncate font-semibold text-[#F4F1E8]">{screenshotFile.name}</p>
                  <p className="font-mono-tabular text-emerald-300">
                    {(screenshotFile.size / 1024).toFixed(0)} KB
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setScreenshotFile(null)}
                  aria-label="Remove screenshot"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-rose-500/45 bg-rose-950/40 text-rose-200 hover:bg-rose-950/70"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            <input
              type="text"
              maxLength={64}
              value={utrNumber}
              onChange={(e) => setUtrNumber(e.target.value)}
              placeholder={t(lang, 'UTR / Transaction ID (optional)', 'UTR / Transaction ID (optional)')}
              className="min-h-[40px] w-full rounded-lg border border-[#1E3766] bg-[#0B1830] px-3 font-mono-tabular text-xs text-[#F4F1E8] placeholder:text-[#7E87A1]"
            />

            <button
              type="button"
              disabled={uploadingShot || submitting}
              onClick={() => {
                if (screenshotFile || utrNumber.trim()) {
                  void handleSubmitScreenshot();
                } else {
                  void handlePaidClick();
                }
              }}
              className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-[#D9A93E] px-4 py-2.5 text-xs font-extrabold text-[#071124] hover:bg-[#E8BE59] disabled:opacity-60 sm:text-sm"
            >
              <Send className="h-4 w-4 shrink-0" />
              <span>
                {uploadingShot || submitting
                  ? t(lang, 'Bhej Rahe Hain...', 'Sending...')
                  : t(lang, 'Payment ho gaya, Screenshot bhejo', 'Payment Done, Send Screenshot')}
              </span>
            </button>
          </div>
        )}

        <a
          href={whatsappHref}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-extrabold text-white transition-colors hover:bg-emerald-500 sm:text-sm"
        >
          <MessageCircle className="h-4 w-4 shrink-0" />
          <span>
            {t(lang, 'WhatsApp Par Screenshot Bhejo', 'Send Screenshot on WhatsApp')}
          </span>
        </a>

        {errorMsg && (
          <div className="rounded-xl border border-rose-500/45 bg-rose-950/45 p-3 text-xs font-semibold text-rose-200">
            {errorMsg}
          </div>
        )}
      </div>
    </div>
  );
}
