import { useEffect, useRef, useState } from 'react';
import {
  DEFAULT_PAYEE_NAME,
  DynamicUpiQr,
} from './DynamicUpiQr.tsx';
import { buildWhatsAppRedirectHref } from '../lib/ownerContact.ts';
import {
  AlertCircle,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Crown,
  Download,
  ImagePlus,
  Lock,
  Mail,
  MessageCircle,
  ReceiptText,
  RefreshCw,
  Send,
  ShieldCheck,
  Smartphone,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import type {
  Language,
  ManualUpiPaymentRecord,
  PaymentRecord,
  PaymentSettings,
  StudentSubscriptionStatusResponse,
  SubscriptionConfig,
  UserProfile,
} from '../types.ts';
import {
  APP_OWNER,
  SUBSCRIPTION_PRICE_INR,
  SUBSCRIPTION_VALIDITY_DAYS,
  SUPPORT_HOURS_EN,
  SUPPORT_HOURS_HI,
} from '../data/syllabus.ts';
import { auth } from '../firebase.ts';
import { apiRequest, t } from '../lib/api.ts';
import {
  SUPPORT_EMAIL,
  SUPPORT_MAILTO,
  SupportCallButton,
} from './SupportContactGate.tsx';
import {
  loadPaymentSettingsFromFirestore,
  syncManualUpiSubmissionToFirestore,
} from '../lib/firestoreSync.ts';
import { useOnlineStatus } from '../hooks/useOnlineStatus.ts';
import { AuthProtectedImage } from './AuthProtectedImage.tsx';

interface Props {
  lang: Language;
  user: UserProfile | null;
  config: SubscriptionConfig | null;
  onUserUpdated: (user: UserProfile) => void;
  onOpenAuth: () => void;
}

function formatPaymentMethodLabel(id: string): string {
  switch (id) {
    case 'phonepe':
      return 'PhonePe UPI';
    case 'google_pay':
      return 'Google Pay UPI';
    case 'paytm':
      return 'Paytm UPI';
    case 'bhim':
      return 'BHIM UPI';
    case 'navi':
      return 'Navi UPI';
    default:
      return 'PhonePe / UPI';
  }
}

const OWNER_UPI_TXN_NOTE = 'UP Board Class 10 Topper Batch';

type UpiAppId = 'phonepe' | 'google_pay' | 'paytm' | 'navi' | 'bhim';

const UPI_APP_BUTTONS: { id: UpiAppId; label: string }[] = [
  { id: 'phonepe', label: 'PhonePe' },
  { id: 'google_pay', label: 'Google Pay' },
  { id: 'paytm', label: 'Paytm' },
  { id: 'navi', label: 'Navi' },
  { id: 'bhim', label: 'BHIM / Other UPI App' },
];

function buildUpiQuery(upiId: string, payeeName: string, amountInr: number): string {
  const cleanUpi = (upiId || '').trim();
  if (!cleanUpi) return '';
  const cleanPayee = (payeeName || DEFAULT_PAYEE_NAME).trim() || DEFAULT_PAYEE_NAME;
  const pa = encodeURIComponent(cleanUpi).replace(/%40/g, '@');
  const pn = encodeURIComponent(cleanPayee);
  const am = Number(amountInr || 49).toFixed(2);
  const tn = encodeURIComponent(OWNER_UPI_TXN_NOTE);
  return `pa=${pa}&pn=${pn}&am=${am}&cu=INR&tn=${tn}`;
}

function buildUpiDeepLink(appId: UpiAppId, upiId: string, payeeName: string, amountInr: number): string {
  const query = buildUpiQuery(upiId, payeeName, amountInr);
  if (!query) return '';
  switch (appId) {
    case 'phonepe':
      return `phonepe://pay?${query}`;
    case 'google_pay':
      return `tez://upi/pay?${query}`;
    case 'paytm':
      return `paytmmp://pay?${query}`;
    case 'navi':
      return `navi://pay?${query}`;
    case 'bhim':
    default:
      return `upi://pay?${query}`;
  }
}

export function SubscriptionView({ lang, user, config, onUserUpdated, onOpenAuth }: Props) {
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [subStatus, setSubStatus] = useState<StudentSubscriptionStatusResponse | null>(null);
  const [publicPaymentSettings, setPublicPaymentSettings] = useState<PaymentSettings | null>(
    () => config?.payment_settings || null
  );
  const [copiedUpiId, setCopiedUpiId] = useState(false);
  const [copiedAppFeedback, setCopiedAppFeedback] = useState<string | null>(null);
  const [upiLaunchFeedback, setUpiLaunchFeedback] = useState<{
    type: 'info' | 'warning';
    text: string;
  } | null>(null);
  const [selectedUpiApp, setSelectedUpiApp] = useState<UpiAppId>('phonepe');
  const upiCleanupRef = useRef<(() => void) | null>(null);
  const [downloadingQr, setDownloadingQr] = useState(false);
  const [utrNumber, setUtrNumber] = useState('');
  const [payerNote, setPayerNote] = useState('');
  const [screenshotFile, setScreenshotFile] = useState<File | null>(null);
  const [screenshotPreviewUrl, setScreenshotPreviewUrl] = useState<string | null>(null);
  const [previewModalSrc, setPreviewModalSrc] = useState<string | null>(null);
  const [submittingUtr, setSubmittingUtr] = useState(false);
  const [refreshingStatus, setRefreshingStatus] = useState(false);
  const [utrFeedback, setUtrFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [paymentSubmittedOk, setPaymentSubmittedOk] = useState(false);
  const [statusBanner, setStatusBanner] = useState<{
    type: 'success' | 'error' | 'pending' | 'info';
    title: string;
    text: string;
  } | null>(null);

  const isOnline = useOnlineStatus();

  const paymentSettings: PaymentSettings | null =
    subStatus?.payment_settings || publicPaymentSettings || config?.payment_settings || null;
  const planName = subStatus?.plan_name || config?.plan_name || 'Premium Student Plan';
  const priceInr =
    subStatus?.price_inr ||
    paymentSettings?.course_price_inr ||
    config?.price_inr ||
    SUBSCRIPTION_PRICE_INR;
  const validityDays = subStatus?.validity_days || config?.validity_days || SUBSCRIPTION_VALIDITY_DAYS;
  const isAdminUser = user?.role === 'admin';
  const effectiveStatus = isAdminUser
    ? 'active'
    : subStatus?.status || (user?.subscription_status === 'active' ? 'active' : 'free');
  const isPremiumActive = effectiveStatus === 'active';
  const isExpired = !isAdminUser && effectiveStatus === 'expired';
  const isPending = !isAdminUser && effectiveStatus === 'pending';
  const pendingManualPayment: ManualUpiPaymentRecord | null = !isAdminUser
    ? subStatus?.pending_manual_payment || null
    : null;
  const manualPayments: ManualUpiPaymentRecord[] = !isAdminUser
    ? subStatus?.manual_payments || []
    : [];
  const expiryNotification = !isAdminUser ? subStatus?.expiry_notification || null : null;
  const canRenew = !isAdminUser && (isExpired || isPending || Boolean(subStatus?.can_renew));
  const showCheckoutSection = !isAdminUser && (!isPremiumActive || canRenew);
  const startDate = subStatus?.start_date || user?.subscription_started_at || null;
  const expiryDate = subStatus?.expiry_date || user?.subscription_expires_at || null;
  const remainingDays =
    subStatus?.remaining_days ??
    (expiryDate && isPremiumActive
      ? Math.max(0, Math.ceil((new Date(expiryDate).getTime() - Date.now()) / (1000 * 60 * 60 * 24)))
      : 0);

  const [dynamicQrDataUrl, setDynamicQrDataUrl] = useState<string>('');
  const configuredUpiId = String(paymentSettings?.upi_id || '').trim();
  const configuredPayeeName = String(paymentSettings?.payee_name || DEFAULT_PAYEE_NAME).trim() || DEFAULT_PAYEE_NAME;
  const configuredQrUrl = dynamicQrDataUrl;
  const studentDisplayName = user?.name?.trim() || 'Student';
  const whatsappHelpHref = buildWhatsAppRedirectHref(
    lang === 'en'
      ? `Hello Admin, I have paid ₹${priceInr}. My name is ${studentDisplayName}. Please help activate my account.`
      : `नमस्ते एडमिन, मैंने ₹${priceInr} भुगतान कर दिया है। मेरा नाम ${studentDisplayName} है, कृपया मेरा अकाउंट सक्रिय करें।`
  );

  useEffect(() => {
    return () => {
      if (upiCleanupRef.current) {
        upiCleanupRef.current();
        upiCleanupRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (!screenshotFile) {
      setScreenshotPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(screenshotFile);
    setScreenshotPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [screenshotFile]);

  const loadPublicPaymentSettings = async () => {
    let serverSettings: PaymentSettings | null = null;
    try {
      const res = await apiRequest<{ settings: PaymentSettings }>('/api/payment-settings');
      if (res.settings) {
        serverSettings = res.settings;
        setPublicPaymentSettings(res.settings);
      }
    } catch {
      // fallback below
    }
    try {
      const fbSettings = await loadPaymentSettingsFromFirestore();
      if (fbSettings) {
        if (!serverSettings) {
          setPublicPaymentSettings(fbSettings);
        } else {
          const fbTime = Date.parse(fbSettings.updated_at || '');
          const srvTime = Date.parse(serverSettings.updated_at || '');
          const fbIsNewer = !Number.isNaN(fbTime) && !Number.isNaN(srvTime) && fbTime > srvTime;
          if (fbIsNewer) {
            setPublicPaymentSettings({
              ...serverSettings,
              upi_id: fbSettings.upi_id,
              phonepe_number: fbSettings.phonepe_number,
              payee_name: fbSettings.payee_name || serverSettings.payee_name,
              course_price_inr: fbSettings.course_price_inr || serverSettings.course_price_inr,
              qr_image_url: fbSettings.qr_image_url,
              qr_original_name: fbSettings.qr_original_name,
              updated_at: fbSettings.updated_at || serverSettings.updated_at,
            });
          }
        }
      }
    } catch {
      // ignore if not configured yet
    }
  };

  const loadSubscriptionData = async () => {
    if (!user || user.role === 'admin') {
      setPayments([]);
      setSubStatus(null);
      return;
    }
    try {
      const statusRes = await apiRequest<StudentSubscriptionStatusResponse>('/api/subscription/status');
      setSubStatus(statusRes);
      if (statusRes.payment_settings) {
        setPublicPaymentSettings(statusRes.payment_settings);
      }
      setPayments(statusRes.payments || []);
      if (statusRes.status === 'active' && user.subscription_status !== 'active') {
        onUserUpdated({
          ...user,
          subscription_status: 'active',
          subscription_started_at: statusRes.start_date || user.subscription_started_at,
          subscription_expires_at: statusRes.expiry_date || user.subscription_expires_at,
        });
      } else if (statusRes.status === 'expired' && user.subscription_status === 'active') {
        onUserUpdated({ ...user, subscription_status: 'free' });
      }
    } catch {
      try {
        const res = await apiRequest<{ payments: PaymentRecord[] }>('/api/payments/history');
        setPayments(res.payments || []);
      } catch {
        // ignore transient fetch errors
      }
    }
  };

  useEffect(() => {
    if (config?.payment_settings) {
      setPublicPaymentSettings(config.payment_settings);
    }
    void loadPublicPaymentSettings();
  }, [config?.payment_settings]);

  useEffect(() => {
    void loadSubscriptionData();
  }, [user?.id, user?.subscription_status, user?.subscription_expires_at]);

  const copyTextSafely = async (text: string): Promise<boolean> => {
    if (!text) return false;
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch {
      // fallback below
    }
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      ta.remove();
      return ok;
    } catch {
      return false;
    }
  };

  const handleCopyUpiId = async () => {
    if (await copyTextSafely(configuredUpiId)) {
      setCopiedUpiId(true);
      setCopiedAppFeedback(
        t(lang, `UPI आईडी ${configuredUpiId} कॉपी हो गई!`, `UPI ID ${configuredUpiId} copied!`)
      );
      setTimeout(() => setCopiedUpiId(false), 2500);
    }
  };

  const triggerDeepLinkUrl = (url: string) => {
    try {
      const link = document.createElement('a');
      link.href = url;
      link.style.display = 'none';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } catch {
      // handled by fallback timer below
    }
  };

  const handleLaunchUpiApp = (appId: UpiAppId, appLabel: string) => {
    setSelectedUpiApp(appId);
    setCopiedAppFeedback(null);
    if (upiCleanupRef.current) {
      upiCleanupRef.current();
      upiCleanupRef.current = null;
    }

    const primaryUrl = buildUpiDeepLink(appId, configuredUpiId, configuredPayeeName, priceInr);
    const genericUrl = buildUpiDeepLink('bhim', configuredUpiId, configuredPayeeName, priceInr);
    if (!primaryUrl) {
      setUpiLaunchFeedback({
        type: 'warning',
        text: t(lang, 'UPI जानकारी लोड हो रही है, कृपया कुछ सेकंड बाद पुनः प्रयास करें।', 'UPI details are still loading. Please try again in a moment.'),
      });
      return;
    }

    setUpiLaunchFeedback({
      type: 'info',
      text: t(
        lang,
        `${appLabel} खोल रहे हैं (₹${priceInr})...`,
        `Opening ${appLabel} (₹${priceInr})...`
      ),
    });

    let appOpened = false;
    let fallbackTimer: number | null = null;
    let warningTimer: number | null = null;

    const cleanup = () => {
      if (fallbackTimer !== null) {
        window.clearTimeout(fallbackTimer);
        fallbackTimer = null;
      }
      if (warningTimer !== null) {
        window.clearTimeout(warningTimer);
        warningTimer = null;
      }
      document.removeEventListener('visibilitychange', onLeave);
      window.removeEventListener('pagehide', onLeave);
      window.removeEventListener('blur', onLeave);
    };

    const onLeave = () => {
      if (document.visibilityState === 'hidden' || !document.hasFocus()) {
        appOpened = true;
        setUpiLaunchFeedback(null);
        cleanup();
        upiCleanupRef.current = null;
      }
    };

    document.addEventListener('visibilitychange', onLeave);
    window.addEventListener('pagehide', onLeave);
    window.addEventListener('blur', onLeave);
    upiCleanupRef.current = cleanup;

    triggerDeepLinkUrl(primaryUrl);

    if (appId !== 'bhim') {
      fallbackTimer = window.setTimeout(() => {
        if (appOpened || document.visibilityState === 'hidden') return;
        // Fallback to generic UPI chooser so any installed UPI app can open
        triggerDeepLinkUrl(genericUrl);
      }, 900);
    }

    warningTimer = window.setTimeout(() => {
      cleanup();
      upiCleanupRef.current = null;
      if (appOpened || document.visibilityState === 'hidden') return;
      setUpiLaunchFeedback({
        type: 'warning',
        text: t(
          lang,
          'UPI App nahi khula? UPI ID Copy karke manually payment karein',
          'UPI app did not open? Copy the UPI ID and pay manually.'
        ),
      });
    }, appId !== 'bhim' ? 2200 : 1400);
  };

  const handleOpenManualQrPayment = () => {
    const el = document.getElementById('manual-qr-payment-page');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handleDownloadQrCode = async () => {
    if (!configuredQrUrl) return;
    setDownloadingQr(true);
    try {
      const anchor = document.createElement('a');
      anchor.href = configuredQrUrl;
      anchor.download = 'UP_Board_Topper_PhonePe_QR.png';
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
    } finally {
      setDownloadingQr(false);
    }
  };

  const handleRefreshStatus = async () => {
    if (!user) return;
    setRefreshingStatus(true);
    try {
      await loadSubscriptionData();
    } finally {
      setRefreshingStatus(false);
    }
  };

  const handleScreenshotSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    setUtrFeedback(null);
    const file = e.target.files?.[0] || null;
    e.target.value = '';
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setUtrFeedback({
        type: 'error',
        text: t(
          lang,
          'कृपया केवल JPG, PNG या WebP फ़ॉर्मेट का पेमेंट स्क्रीनशॉट चुनें।',
          'Please select a valid JPG, PNG, or WebP payment screenshot.'
        ),
      });
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setUtrFeedback({
        type: 'error',
        text: t(
          lang,
          'स्क्रीनशॉट फ़ाइल 5 MB से कम होनी चाहिए।',
          'Screenshot file must be smaller than 5 MB.'
        ),
      });
      return;
    }
    setScreenshotFile(file);
  };

  const handleManualUtrSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setUtrFeedback(null);
    if (!isOnline) {
      setUtrFeedback({
        type: 'error',
        text: t(
          lang,
          'भुगतान विवरण जमा करने के लिए सक्रिय इंटरनेट कनेक्शन आवश्यक है।',
          'Active internet connection is required to submit payment details.'
        ),
      });
      return;
    }
    if (!user) {
      onOpenAuth();
      return;
    }

    const cleanedUtr = utrNumber.replace(/\s+/g, '').trim();
    if (!screenshotFile && !cleanedUtr) {
      setUtrFeedback({
        type: 'error',
        text: t(
          lang,
          'कृपया भुगतान का Screenshot अपलोड करें (या Transaction ID / UTR नंबर दर्ज करें)।',
          'Please upload your payment Screenshot (or enter your Transaction ID / UTR number).'
        ),
      });
      return;
    }

    if (cleanedUtr && (cleanedUtr.length < 6 || cleanedUtr.length > 64 || !/^[a-zA-Z0-9_\-]+$/.test(cleanedUtr))) {
      setUtrFeedback({
        type: 'error',
        text: t(
          lang,
          'कृपया सही 6–64 अक्षरों का UTR नंबर दर्ज करें (या खाली छोड़कर केवल Screenshot अपलोड करें)।',
          'Please enter a valid 6–64 character UTR number (or leave blank and upload Screenshot only).'
        ),
      });
      return;
    }

    setSubmittingUtr(true);
    try {
      const formData = new FormData();
      if (cleanedUtr) {
        formData.append('utr_number', cleanedUtr);
      }
      formData.append('upi_app', selectedUpiApp);
      formData.append('class_level', '10');
      formData.append('payer_note', payerNote.trim());
      if (screenshotFile) {
        formData.append('screenshot', screenshotFile);
      }

      const res = await apiRequest<{
        ok: boolean;
        submission: ManualUpiPaymentRecord;
        message?: string;
      }>('/api/payments/upi-manual-submit', {
        method: 'POST',
        body: formData,
      });

      const firebaseUid = auth.currentUser?.uid || user.firebase_uid || null;
      if (firebaseUid && res.submission) {
        void syncManualUpiSubmissionToFirestore(res.submission, firebaseUid).catch(() => {});
      }

      setUtrNumber('');
      setPayerNote('');
      setScreenshotFile(null);
      setPaymentSubmittedOk(true);
      const exactConfirmation = t(
        lang,
        'Aapki payment check ho rahi hai, thoda wait karo. Admin verify karte hi aapka Premium turant chalu ho jayega. Koi dikkat ho to neeche WhatsApp pe baat karo.',
        'Your payment is being checked, please wait a moment. As soon as Admin verifies it, Premium unlocks immediately. Need help? Chat on WhatsApp below.'
      );
      setUtrFeedback({
        type: 'success',
        text: exactConfirmation,
      });
      setStatusBanner({
        type: 'pending',
        title: t(lang, 'भुगतान सत्यापन प्रतीक्षारत है', 'Payment Verification Pending'),
        text: exactConfirmation,
      });
      await loadSubscriptionData();
    } catch (err: any) {
      setUtrFeedback({
        type: 'error',
        text:
          err.message ||
          t(
            lang,
            'भुगतान विवरण सबमिट करने में त्रुटि हुई। कृपया पुनः प्रयास करें।',
            'Failed to submit payment verification. Please retry.'
          ),
      });
    } finally {
      setSubmittingUtr(false);
    }
  };

  return (
    <div className="space-y-8 pb-12">
      {/* Page Header */}
      <div className="border-b border-[#1E3766] pb-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#C7C4B8]">
            <span className="font-semibold text-[#E8BE59]">{planName}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono-tabular">₹{priceInr}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono-tabular">
              {t(lang, `वैधता: ${validityDays} दिन`, `Validity: ${validityDays} Days`)}
            </span>
          </div>
          <span className="rounded-lg border border-[#8B5CF6]/45 bg-[#2A1454]/80 px-3 py-1 text-[11px] font-bold text-[#DDD6FE]">
            {t(lang, 'PhonePe UPI भुगतान सक्रिय', 'PhonePe UPI Checkout Active')}
          </span>
        </div>
        <h1 className="mt-2 text-2xl font-bold text-[#F4F1E8] sm:text-3xl">
          {t(lang, 'प्रीमियम सदस्यता एवं PhonePe UPI भुगतान', 'Premium Subscription & PhonePe UPI Checkout')}
        </h1>
        <p className="mt-1.5 max-w-2xl text-sm text-[#C7C4B8]">
          {t(
            lang,
            `PhonePe QR कोड, UPI ID या PhonePe नंबर पर ₹${priceInr} का भुगतान करें और Transaction ID (UTR) व भुगतान स्क्रीनशॉट सबमिट करके पूरे ${validityDays} दिनों के लिए सभी 6 विषयों का Premium Access अनलॉक करें।`,
            `Pay ₹${priceInr} via PhonePe QR Code, UPI ID, or PhonePe Number, then submit your Transaction ID (UTR) and payment screenshot to unlock ${validityDays} days of Premium Access across all 6 subjects.`
          )}
        </p>
      </div>

      {/* Free Plan vs Premium Plan Comparison */}
      <section className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div className="rounded-2xl border border-[#1E3766] bg-[#0B1830] p-5">
          <div className="flex items-center justify-between gap-2 border-b border-[#1E3766] pb-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-[#959BB0]">
                {t(lang, 'निःशुल्क योजना', 'Starter Access')}
              </p>
              <h2 className="mt-0.5 text-lg font-bold text-[#F4F1E8]">
                {t(lang, 'फ्री प्लान', 'Free Plan')}
              </h2>
            </div>
            <span className="font-mono-tabular text-2xl font-bold text-[#C7C4B8]">₹0</span>
          </div>
          <ul className="mt-4 space-y-2.5 text-xs text-[#C7C4B8]">
            {[
              { hi: 'सीमित Notes (प्रारंभिक डेमो अध्याय नोट्स)', en: 'Limited Notes (Free demo chapter notes)' },
              { hi: 'सीमित Practice Tests (चयनित अभ्यास टेस्ट)', en: 'Limited Practice Tests (Selected practice sets)' },
              { hi: 'कुछ PYQ (सीमित पिछले वर्षों के प्रश्न)', en: 'Selected PYQs (Limited previous year questions)' },
            ].map((item, idx) => (
              <li key={idx} className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#959BB0]" />
                <span>{t(lang, item.hi, item.en)}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="rounded-2xl border border-[#D9A93E]/60 bg-[#0F203F] p-5">
          <div className="flex items-center justify-between gap-2 border-b border-[#1E3766] pb-3">
            <div>
              <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#E8BE59]">
                <Crown className="h-3.5 w-3.5" />
                {t(lang, 'सर्वश्रेष्ठ बोर्ड तैयारी प्लान', 'Complete Board Exam Plan')}
              </p>
              <h2 className="mt-0.5 text-lg font-bold text-[#F4F1E8]">
                {t(lang, `प्रीमियम प्लान (${validityDays} दिन)`, `Premium Plan (${validityDays} Days)`)}
              </h2>
            </div>
            <div className="text-right">
              <span className="font-mono-tabular text-2xl font-bold text-[#E8BE59]">₹{priceInr}</span>
              <p className="font-mono-tabular text-[11px] text-[#F6DC8C]">
                {t(lang, `${validityDays} दिन वैधता`, `${validityDays} Days`)}
              </p>
            </div>
          </div>
          <ul className="mt-4 space-y-2.5 text-xs text-[#F4F1E8]">
            {[
              { hi: 'सभी 6 Subjects के संपूर्ण Notes एवं PDF (ऐप में पढ़ें)', en: 'Complete Notes & PDFs for all 6 Subjects (Read in App)' },
              { hi: 'सभी उपलब्ध PYQ (2022–2026, 5 Years Board Papers)', en: 'All available PYQs (2022–2026, 5 Years Papers)' },
              { hi: 'सभी Practice Tests एवं Online Mock Test Series', en: 'All Practice Tests & Online Mock Test Series' },
              { hi: 'सभी Model Papers एवं संभावित बोर्ड प्रश्न-पत्र', en: 'All Model Papers & Expected Board Question Papers' },
              { hi: `सभी Premium Study Materials (पूरे ${validityDays} दिन)`, en: `All Premium Study Materials for ${validityDays} Days` },
            ].map((item, idx) => (
              <li key={idx} className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#E8BE59]" />
                <span>{t(lang, item.hi, item.en)}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* Student Subscription Management Card */}
      {user && !isAdminUser && (
        <section className="rounded-2xl border border-[#1E3766] bg-[#0B1830] p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1E3766] pb-4">
            <div>
              <h2 className="text-base font-bold text-[#F4F1E8]">
                {t(lang, 'मेरी सदस्यता प्रबंधन (Subscription Status)', 'My Subscription Management')}
              </h2>
              <p className="mt-0.5 text-xs text-[#959BB0]">
                {user.name}
                {user.email && !user.email.endsWith('.upboardtopper.local') ? ` · ${user.email}` : ''}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1 text-xs font-bold ${
                  isPremiumActive
                    ? 'border-emerald-500/45 bg-emerald-950/45 text-emerald-200'
                    : isPending
                      ? 'border-amber-400/50 bg-amber-950/45 text-amber-200'
                      : isExpired
                        ? 'border-rose-500/45 bg-rose-950/45 text-rose-200'
                        : 'border-[#1E3766] bg-[#071124] text-[#C7C4B8]'
                }`}
              >
                {isPremiumActive ? (
                  <>
                    <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
                    {t(lang, 'सक्रिय (Active)', 'Active')}
                  </>
                ) : isPending ? (
                  <>
                    <Clock className="h-3.5 w-3.5 text-amber-300" />
                    {t(lang, 'सत्यापन प्रतीक्षारत (Pending)', 'Pending Verification')}
                  </>
                ) : isExpired ? (
                  <>
                    <AlertCircle className="h-3.5 w-3.5 text-rose-400" />
                    {t(lang, 'समाप्त (Expired)', 'Expired')}
                  </>
                ) : (
                  <>
                    <Lock className="h-3.5 w-3.5 text-[#959BB0]" />
                    {t(lang, 'फ्री प्लान (Free)', 'Free Plan')}
                  </>
                )}
              </span>

              <button
                type="button"
                disabled={refreshingStatus}
                onClick={() => void handleRefreshStatus()}
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-[#1E3766] bg-[#071124] px-3 text-xs font-semibold text-[#C7C4B8] hover:border-[#D9A93E]/60 hover:text-white disabled:opacity-50"
              >
                <RefreshCw className={`h-3.5 w-3.5 text-[#E8BE59] ${refreshingStatus ? 'animate-spin' : ''}`} />
                <span>{t(lang, 'स्थिति जाँचें', 'Refresh Status')}</span>
              </button>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="rounded-xl border border-[#1E3766] bg-[#071124] p-4">
              <div className="flex items-center gap-2 text-xs text-[#959BB0]">
                <Calendar className="h-3.5 w-3.5 text-[#E8BE59]" />
                <span>{t(lang, 'सदस्यता प्रारंभ तिथि', 'Subscription Start Date')}</span>
              </div>
              <p className="mt-1.5 font-mono-tabular text-sm font-bold text-[#F4F1E8]">
                {startDate ? new Date(startDate).toLocaleDateString('hi-IN') : '—'}
              </p>
            </div>

            <div className="rounded-xl border border-[#1E3766] bg-[#071124] p-4">
              <div className="flex items-center gap-2 text-xs text-[#959BB0]">
                <Calendar className="h-3.5 w-3.5 text-[#E8BE59]" />
                <span>{t(lang, 'सदस्यता समाप्ति तिथि', 'Expiry Date')}</span>
              </div>
              <p
                className={`mt-1.5 font-mono-tabular text-sm font-bold ${
                  isExpired ? 'text-rose-300' : isPremiumActive ? 'text-emerald-300' : 'text-[#F4F1E8]'
                }`}
              >
                {expiryDate ? new Date(expiryDate).toLocaleDateString('hi-IN') : '—'}
              </p>
            </div>

            <div className="rounded-xl border border-[#1E3766] bg-[#071124] p-4">
              <div className="flex items-center gap-2 text-xs text-[#959BB0]">
                <Clock className="h-3.5 w-3.5 text-[#E8BE59]" />
                <span>{t(lang, 'शेष वैधता दिन', 'Remaining Days')}</span>
              </div>
              <p
                className={`mt-1.5 font-mono-tabular text-sm font-bold ${
                  isPremiumActive
                    ? remainingDays <= 30
                      ? 'text-amber-300'
                      : 'text-[#E8BE59]'
                    : isPending
                      ? 'text-amber-300'
                      : 'text-[#959BB0]'
                }`}
              >
                {isPremiumActive
                  ? t(lang, `${remainingDays} दिन शेष`, `${remainingDays} Days Left`)
                  : isPending
                    ? t(lang, 'सत्यापन प्रतीक्षारत (Pending)', 'Awaiting Verification')
                    : isExpired
                      ? t(lang, '0 दिन (समाप्त)', '0 Days (Expired)')
                      : t(lang, 'सक्रिय नहीं', 'Not Active')}
              </p>
            </div>
          </div>

          {(expiryNotification || pendingManualPayment) && (
            <div
              role="alert"
              className={`mt-4 flex flex-col gap-3 rounded-xl border p-4 text-xs sm:flex-row sm:items-center sm:justify-between ${
                expiryNotification?.severity === 'expired'
                  ? 'border-rose-500/45 bg-rose-950/35 text-rose-100'
                  : 'border-amber-400/45 bg-amber-950/35 text-amber-100'
              }`}
            >
              <div className="flex items-start gap-2.5">
                {expiryNotification?.severity === 'expired' ? (
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
                ) : (
                  <Clock className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
                )}
                <div className="space-y-0.5">
                  <p className="font-bold">
                    {expiryNotification
                      ? t(lang, expiryNotification.title_hi, expiryNotification.title_en)
                      : t(
                          lang,
                          'Aapki payment check ho rahi hai, thoda wait karo',
                          'Your payment is being checked, please wait a moment'
                        )}
                  </p>
                  <p className="leading-5 opacity-90">
                    {expiryNotification
                      ? t(lang, expiryNotification.message_hi, expiryNotification.message_en)
                      : t(
                          lang,
                          'Admin verify karte hi aapka Premium turant chalu ho jayega. Koi dikkat ho to neeche WhatsApp pe baat karo.',
                          'As soon as Admin verifies your payment, Premium unlocks automatically. Need help? Chat on WhatsApp below.'
                        )}
                  </p>
                  {pendingManualPayment && (
                    <div className="pt-2">
                      <a
                        href={whatsappHelpHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-emerald-500"
                      >
                        <MessageCircle className="h-3.5 w-3.5 shrink-0" />
                        <span>{t(lang, 'व्हाट्सऐप मदद', 'WhatsApp Help')}</span>
                      </a>
                    </div>
                  )}
                </div>
              </div>
              {pendingManualPayment && (
                <span className="inline-flex min-h-[34px] shrink-0 items-center rounded-lg border border-amber-400/50 bg-amber-950/60 px-3 py-1 font-mono-tabular text-[11px] font-bold text-amber-200">
                  UTR: {pendingManualPayment.utr_number} · {t(lang, 'लंबित', 'Pending')}
                </span>
              )}
            </div>
          )}
        </section>
      )}

      {/* Status Notification Banner */}
      {statusBanner && (
        <div
          role="alert"
          className={`rounded-2xl border p-5 ${
            statusBanner.type === 'success'
              ? 'border-emerald-500/45 bg-emerald-950/40 text-emerald-100'
              : statusBanner.type === 'error'
                ? 'border-rose-500/45 bg-rose-950/40 text-rose-100'
                : 'border-[#D9A93E]/45 bg-[#0F203F] text-[#F6DC8C]'
          }`}
        >
          <div className="flex items-start gap-3">
            {statusBanner.type === 'success' ? (
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-400" />
            ) : statusBanner.type === 'error' ? (
              <XCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-400" />
            ) : (
              <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-[#E8BE59]" />
            )}
            <div className="space-y-1">
              <p className="text-sm font-bold">{statusBanner.title}</p>
              <p className="text-xs leading-6 opacity-90">{statusBanner.text}</p>
            </div>
          </div>
        </div>
      )}

      {/* Main 2-Column PhonePe Payment Layout */}
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
        {/* Left Column: PhonePe QR, UPI ID, Pay Now, Screenshot Upload & UTR Submission */}
        <section className="space-y-5 rounded-2xl border border-[#1E3766] bg-[#0B1830] p-5 sm:p-7 lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1E3766] pb-4">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#8B5CF6]/50 bg-[#5F259F] font-display text-lg font-bold text-white">
                पे
              </div>
              <div>
                <h2 className="text-lg font-bold text-[#F4F1E8]">
                  {isExpired || (isPremiumActive && canRenew)
                    ? t(lang, 'PhonePe UPI से सदस्यता नवीनीकरण', 'Renew Subscription via PhonePe UPI')
                    : t(lang, 'PhonePe UPI भुगतान एवं सत्यापन', 'PhonePe UPI Payment & Verification')}
                </h2>
                <p className="mt-0.5 text-xs text-[#959BB0]">
                  {t(
                    lang,
                    `₹${priceInr} PhonePe से भेजें, फिर नीचे Transaction ID (UTR) व स्क्रीनशॉट जमा करें`,
                    `Pay ₹${priceInr} via PhonePe, then submit your Transaction ID (UTR) & screenshot below`
                  )}
                </p>
              </div>
            </div>
            <span className="font-mono-tabular text-xs font-semibold text-[#E8BE59]">
              PhonePe · ₹{priceInr}
            </span>
          </div>

          {isPremiumActive && (
            <div className="space-y-3 rounded-xl border border-emerald-500/40 bg-emerald-950/35 p-5">
              <div className="flex items-start gap-3">
                <ShieldCheck className="mt-0.5 h-6 w-6 shrink-0 text-emerald-400" />
                <div>
                  <p className="text-base font-bold text-emerald-200">
                    {t(lang, `${planName} सक्रिय है`, `${planName} is Active`)}
                  </p>
                  <p className="mt-1 text-xs text-emerald-200/80">
                    {t(
                      lang,
                      'आपको सभी 6 विषयों के प्रीमियम नोट्स, महत्वपूर्ण प्रश्नोत्तर, 5 वर्ष के PYQ, ऑनलाइन टेस्ट सीरीज़ और मॉडल पेपर का पूर्ण एक्सेस प्राप्त है।',
                      'You have full access to all 6 subjects, premium notes, Q&A banks, 5-year PYQs, online test series, and model papers.'
                    )}
                  </p>
                  {expiryDate && (
                    <p className="mt-2 font-mono-tabular text-xs font-semibold text-[#F6DC8C]">
                      {t(lang, 'सदस्यता समाप्ति तिथि:', 'Expiry Date:')}{' '}
                      {new Date(expiryDate).toLocaleDateString('hi-IN')} ({remainingDays}{' '}
                      {t(lang, 'दिन शेष', 'days left')})
                    </p>
                  )}
                </div>
              </div>
            </div>
          )}

          {showCheckoutSection && (
            <div className="space-y-5">
              {!isOnline && (
                <p className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-200">
                  {t(
                    lang,
                    'आप अभी ऑफ़लाइन हैं — ₹49 PhonePe भुगतान और UTR जमा करने के लिए इंटरनेट चालू करें।',
                    'You are offline — connect to the internet to complete ₹49 PhonePe payment & verification.'
                  )}
                </p>
              )}

              {/* Dedicated Manual QR Payment Page */}
              <div
                id="manual-qr-payment-page"
                className="space-y-5 rounded-2xl border border-[#D9A93E]/55 bg-[#071124] p-4 sm:p-6"
              >
                {/* 1. Sabse upar bada QR Code */}
                <div className="flex flex-col items-center rounded-2xl border border-[#1E3766] bg-[#0B1830] p-5 text-center">
                  <span className="mb-3 inline-flex items-center rounded-full border border-[#D9A93E]/45 bg-[#14284C] px-3 py-1 text-[11px] font-bold text-[#F6DC8C]">
                    ₹{priceInr} · {validityDays} {t(lang, 'दिन वैधता', 'Days Validity')}
                  </span>

                  <div className="h-64 w-64 max-w-full rounded-2xl bg-white p-3 shadow-md sm:h-72 sm:w-72">
                    <DynamicUpiQr
                      upiId={configuredUpiId}
                      payeeName={configuredPayeeName}
                      amountInr={priceInr}
                      classLevel="10"
                      width={512}
                      className="h-full w-full rounded-lg object-contain"
                      onGenerated={setDynamicQrDataUrl}
                    />
                  </div>

                  <p className="mt-3 text-sm font-bold text-[#F4F1E8]">MR, RITESH BABU</p>
                  <p className="mt-1 text-xs font-semibold text-[#F6DC8C]">
                    {t(
                      lang,
                      `Scan karte hi ₹${priceInr} khud bhara hua aayega`,
                      `Scanning auto-fills ₹${priceInr} in your UPI app`
                    )}
                  </p>

                  <button
                    type="button"
                    disabled={downloadingQr || !configuredQrUrl}
                    onClick={() => void handleDownloadQrCode()}
                    className="mt-3 inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-[#D9A93E]/60 bg-[#14284C] px-4 py-2 text-xs font-bold text-[#F6DC8C] hover:bg-[#1E3766] disabled:opacity-60"
                  >
                    <Download className="h-4 w-4 text-[#E8BE59]" />
                    <span>
                      {downloadingQr
                        ? t(lang, 'डाउनलोड हो रहा है...', 'Downloading...')
                        : t(lang, 'QR कोड डाउनलोड करें', 'Download QR Code')}
                    </span>
                  </button>
                </div>

                {/* 2. UPI ID + Copy button */}
                <div className="space-y-2 rounded-xl border border-[#1E3766] bg-[#0B1830] p-4">
                  <p className="text-xs font-semibold text-[#959BB0]">
                    {t(lang, 'UPI आईडी:', 'UPI ID:')}
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    <code className="min-w-[160px] flex-1 break-all rounded-xl border border-[#D9A93E]/40 bg-[#071124] px-4 py-3 font-mono-tabular text-sm font-bold text-[#E8BE59] sm:text-base">
                      {configuredUpiId || t(lang, 'लोड हो रहा है...', 'Loading...')}
                    </code>
                    <button
                      type="button"
                      onClick={() => void handleCopyUpiId()}
                      className="inline-flex min-h-[46px] shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[#D9A93E] px-4 text-xs font-extrabold text-[#071124] hover:bg-[#E8BE59]"
                    >
                      {copiedUpiId ? (
                        <>
                          <Check className="h-4 w-4" />
                          <span>{t(lang, 'कॉपी हो गया!', 'Copied!')}</span>
                        </>
                      ) : (
                        <>
                          <Copy className="h-4 w-4" />
                          <span>{t(lang, 'कॉपी करें', 'Copy')}</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>

                {/* 3. Kisi bhi UPI App se Pay Karo + 5 buttons */}
                <div className="space-y-2.5 rounded-xl border border-[#1E3766] bg-[#0B1830] p-4">
                  <p className="text-sm font-bold text-[#F4F1E8]">
                    {t(lang, 'किसी भी UPI ऐप से भुगतान करें:', 'Pay with any UPI App:')}
                  </p>
                  <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                    {UPI_APP_BUTTONS.map((app) => (
                      <button
                        key={app.id}
                        type="button"
                        onClick={() => handleLaunchUpiApp(app.id, app.label)}
                        className={`inline-flex min-h-[46px] items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold transition ${
                          selectedUpiApp === app.id
                            ? 'border-[#D9A93E] bg-[#14284C] text-[#F6DC8C]'
                            : 'border-[#254073] bg-[#071124] text-[#F4F1E8] hover:border-[#D9A93E]/60 hover:bg-[#14284C]'
                        }`}
                      >
                        <Smartphone className="h-3.5 w-3.5 shrink-0 text-[#E8BE59]" />
                        <span className="truncate">{app.label}</span>
                      </button>
                    ))}
                  </div>
                  {upiLaunchFeedback && (
                    <p
                      role={upiLaunchFeedback.type === 'warning' ? 'alert' : 'status'}
                      className={`rounded-lg border px-3 py-2 text-xs font-semibold ${
                        upiLaunchFeedback.type === 'warning'
                          ? 'border-amber-400/50 bg-amber-950/45 text-amber-200'
                          : 'border-[#D9A93E]/40 bg-[#14284C]/80 text-[#F6DC8C]'
                      }`}
                    >
                      {upiLaunchFeedback.text}
                    </p>
                  )}
                  {copiedAppFeedback && (
                    <p
                      role="status"
                      className="rounded-lg border border-emerald-500/40 bg-emerald-950/40 px-3 py-2 text-xs font-semibold text-emerald-200"
                    >
                      {copiedAppFeedback}
                    </p>
                  )}
                </div>

                {/* 4. Exact 3 steps */}
                <div className="rounded-xl border border-[#D9A93E]/45 bg-[#0B1830] p-4 text-xs sm:text-sm">
                  <p className="font-bold leading-6 text-[#F6DC8C]">
                    {t(
                      lang,
                      `1. QR स्कैन करें या UPI आईडी कॉपी करें, 2. ₹${priceInr} भेजें, 3. स्क्रीनशॉट यहाँ अपलोड करें`,
                      `1. Scan QR or copy UPI ID, 2. Send ₹${priceInr}, 3. Upload payment screenshot here`
                    )}
                  </p>
                </div>

                {/* 5. Screenshot Upload + Submit for Verification */}
                <form onSubmit={handleManualUtrSubmit} className="space-y-4 border-t border-[#1E3766] pt-4">
                  {utrFeedback && (
                    <div
                      role="alert"
                      className={`flex items-start gap-2.5 rounded-xl border p-3.5 text-xs font-semibold sm:text-sm ${
                        utrFeedback.type === 'success'
                          ? 'border-emerald-500/50 bg-emerald-950/45 text-emerald-100'
                          : 'border-rose-500/45 bg-rose-950/40 text-rose-100'
                      }`}
                    >
                      {utrFeedback.type === 'success' ? (
                        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                      ) : (
                        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
                      )}
                      <span>{utrFeedback.text}</span>
                    </div>
                  )}

                  {paymentSubmittedOk && (
                    <div className="space-y-3 rounded-xl border border-amber-400/50 bg-amber-950/35 p-4 text-center">
                      <p className="text-sm font-bold leading-6 text-amber-200">
                        {t(
                          lang,
                          'Aapki payment check ho rahi hai, thoda wait karo. Admin verify karte hi aapka Premium turant chalu ho jayega. Koi dikkat ho to neeche WhatsApp pe baat karo.',
                          'Your payment is being checked, please wait a moment. As soon as Admin verifies it, Premium unlocks immediately. Need help? Chat on WhatsApp below.'
                        )}
                      </p>
                      <a
                        href={whatsappHelpHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-1.5 text-xs font-bold text-white hover:bg-emerald-500"
                      >
                        <MessageCircle className="h-4 w-4 shrink-0" />
                        <span>{t(lang, 'व्हाट्सऐप पर मदद लें', 'Chat on WhatsApp')}</span>
                      </a>
                    </div>
                  )}

                  {/* Screenshot Upload Button + Live Preview */}
                  <div className="rounded-xl border border-dashed border-[#2C4980] bg-[#0B1830] p-4">
                    <div className="flex flex-col items-center gap-3 text-center sm:flex-row sm:justify-between sm:text-left">
                      <div className="space-y-0.5">
                        <p className="text-sm font-bold text-[#F4F1E8]">
                          {t(lang, 'भुगतान स्क्रीनशॉट अपलोड करें *', 'Upload Payment Screenshot *')}
                        </p>
                        <p className="text-[11px] text-[#959BB0]">
                          {t(lang, 'JPG, PNG या WebP · अधिकतम 5 MB', 'JPG, PNG, or WebP · Max 5 MB')}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center justify-center gap-2">
                        <label className="inline-flex min-h-[46px] cursor-pointer items-center justify-center gap-2 rounded-xl border border-[#D9A93E]/70 bg-[#14284C] px-5 py-2.5 text-xs font-bold text-[#F6DC8C] hover:bg-[#1E3766]">
                          <ImagePlus className="h-4 w-4 text-[#E8BE59]" />
                          <span>
                            {screenshotFile
                              ? t(lang, 'स्क्रीनशॉट बदलें', 'Change Screenshot')
                              : t(lang, 'स्क्रीनशॉट अपलोड करें', 'Upload Screenshot')}
                          </span>
                          <input
                            type="file"
                            accept="image/png,image/jpeg,image/webp"
                            onChange={handleScreenshotSelected}
                            className="sr-only"
                          />
                        </label>

                        {screenshotFile && (
                          <button
                            type="button"
                            onClick={() => setScreenshotFile(null)}
                            className="inline-flex min-h-[46px] items-center gap-1 rounded-xl border border-rose-500/45 bg-rose-950/40 px-3 text-xs font-semibold text-rose-200 hover:bg-rose-950/70"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            <span>{t(lang, 'हटाएँ', 'Remove')}</span>
                          </button>
                        )}
                      </div>
                    </div>

                    {screenshotPreviewUrl && screenshotFile && (
                      <div className="mt-3 flex items-center gap-3 rounded-xl border border-[#1E3766] bg-[#071124] p-2.5">
                        <img
                          src={screenshotPreviewUrl}
                          alt={t(lang, 'चुना गया भुगतान स्क्रीनशॉट', 'Selected payment screenshot')}
                          className="h-16 w-16 shrink-0 rounded-lg border border-[#1E3766] object-cover"
                        />
                        <div className="min-w-0 flex-1 text-left text-xs">
                          <p className="truncate font-semibold text-[#F4F1E8]">{screenshotFile.name}</p>
                          <p className="font-mono-tabular text-[11px] text-emerald-300">
                            {(screenshotFile.size / 1024).toFixed(0)} KB · {t(lang, 'भेजने के लिए तैयार', 'Ready to submit')}
                          </p>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Optional UTR / Note */}
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-[#C7C4B8]">
                        {t(lang, 'ट्रांज़ैक्शन आईडी / UTR (वैकल्पिक)', 'Transaction ID / UTR (Optional)')}
                      </label>
                      <input
                        type="text"
                        maxLength={64}
                        value={utrNumber}
                        onChange={(e) => setUtrNumber(e.target.value)}
                        placeholder={t(lang, 'जैसे: T2410... (वैकल्पिक)', 'e.g. T2410... (optional)')}
                        className="min-h-[44px] w-full rounded-xl border border-[#1E3766] bg-[#0B1830] px-3.5 font-mono-tabular text-xs text-[#F4F1E8]"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-[#C7C4B8]">
                        {t(lang, 'भुगतानकर्ता का नाम / नोट (वैकल्पिक)', 'Payer Name / Note (Optional)')}
                      </label>
                      <input
                        type="text"
                        maxLength={300}
                        value={payerNote}
                        onChange={(e) => setPayerNote(e.target.value)}
                        placeholder={t(lang, 'जैसे: रितेश कुमार · ₹49', 'e.g. Ritesh Kumar · ₹49')}
                        className="min-h-[44px] w-full rounded-xl border border-[#1E3766] bg-[#0B1830] px-3.5 text-xs text-[#F4F1E8]"
                      />
                    </div>
                  </div>

                  <div className="space-y-2.5 pt-1">
                    {user ? (
                      <button
                        type="submit"
                        disabled={submittingUtr || !isOnline}
                        className="flex min-h-[50px] w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#D9A93E] to-[#E8BE59] px-6 py-3 text-sm font-extrabold text-[#071124] transition hover:brightness-105 disabled:opacity-60"
                      >
                        <Send className="h-4 w-4 shrink-0" />
                        <span>
                          {submittingUtr
                            ? t(lang, 'भेजा जा रहा है...', 'Submitting...')
                            : t(lang, 'मैंने भुगतान कर दिया (जाँच के लिए भेजें)', 'Submit for Verification')}
                        </span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={onOpenAuth}
                        className="flex min-h-[50px] w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#D9A93E] to-[#E8BE59] px-6 py-3 text-sm font-extrabold text-[#071124] transition hover:brightness-105"
                      >
                        <Lock className="h-4 w-4 shrink-0" />
                        <span>
                          {t(
                            lang,
                            `लॉगिन करके स्क्रीनशॉट भेजें (₹${priceInr})`,
                            `Login to Submit Screenshot (₹${priceInr})`
                          )}
                        </span>
                      </button>
                    )}

                    <div className="text-center">
                      <a
                        href={whatsappHelpHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-950/35 px-3 py-1.5 text-[11px] font-semibold text-emerald-200 hover:bg-emerald-950/60"
                      >
                        <MessageCircle className="h-3.5 w-3.5 shrink-0" />
                        <span>{t(lang, 'कोई दिक्कत हो? व्हाट्सऐप मदद', 'Need help? Chat on WhatsApp')}</span>
                      </a>
                    </div>
                  </div>
                </form>
              </div>
            </div>
          )}

          {/* Security Notice (Zero UPI PIN Storage & Admin Verification Policy) */}
          <div className="rounded-xl border border-[#1E3766] bg-[#071124] p-4 text-xs leading-5 text-[#C7C4B8]">
            <div className="flex items-start gap-2.5">
              <Lock className="mt-0.5 h-4 w-4 shrink-0 text-[#E8BE59]" />
              <div className="space-y-1">
                <p className="font-semibold text-[#F4F1E8]">
                  {t(
                    lang,
                    'भुगतान सुरक्षा नीति (Zero UPI PIN Storage & Admin Verification)',
                    'Payment Safety Policy (Zero UPI PIN Storage & Admin Verification)'
                  )}
                </p>
                <p>
                  {t(
                    lang,
                    `यह ऐप कभी भी आपका UPI PIN, बैंक पासवर्ड या CVV नहीं माँगता और न ही सहेजता है। प्रत्येक भुगतान की जाँच एडमिन (${APP_OWNER}) द्वारा PhonePe / बैंक में होने के बाद ही पूरे ${validityDays} दिनों की प्रीमियम सदस्यता सक्रिय की जाती है।`,
                    `This app never asks for or stores UPI PINs, bank passwords, or card CVVs. Premium access for ${validityDays} days is activated strictly after Admin (${APP_OWNER}) verifies your UTR and screenshot.`
                  )}
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Right Column: Plan Summary Card + Customer Support (7–8 AM & 6–8 PM) */}
        <aside className="space-y-5 lg:col-span-5">
          <div className="rounded-2xl border border-[#D9A93E]/45 bg-[#0F203F] p-6">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#E8BE59]">
                <Crown className="h-4 w-4" />
                {planName}
              </span>
              <span className="font-mono-tabular text-xs text-[#F6DC8C]">
                {t(lang, `${validityDays} दिन वैधता`, `${validityDays} Days Validity`)}
              </span>
            </div>

            <div className="mt-4 flex items-baseline gap-2 border-b border-[#1E3766] pb-5">
              <span className="font-mono-tabular text-4xl font-bold text-[#F4F1E8]">
                ₹{priceInr}
              </span>
              <span className="text-xs text-[#C7C4B8]">
                / {t(lang, `एकमुश्त वार्षिक शुल्क (${validityDays} दिन)`, `one-time for ${validityDays} days`)}
              </span>
            </div>

            <dl className="mt-4 space-y-2.5 text-xs">
              <div className="flex items-center justify-between">
                <dt className="text-[#959BB0]">{t(lang, 'योजना का नाम', 'Plan Name')}</dt>
                <dd className="font-semibold text-[#F4F1E8]">{planName}</dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="text-[#959BB0]">{t(lang, 'कुल देय राशि', 'Total Amount')}</dt>
                <dd className="font-mono-tabular font-bold text-[#E8BE59]">₹{priceInr}.00 INR</dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="text-[#959BB0]">{t(lang, 'सदस्यता अवधि', 'Plan Validity')}</dt>
                <dd className="font-mono-tabular font-semibold text-[#F4F1E8]">
                  {t(lang, `${validityDays} दिन`, `${validityDays} Days`)}
                </dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="text-[#959BB0]">{t(lang, 'भुगतान माध्यम', 'Payment Method')}</dt>
                <dd className="font-semibold text-[#DDD6FE]">PhonePe UPI / QR</dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="text-[#959BB0]">{t(lang, 'एक्सेस सक्रियण', 'Access Activation')}</dt>
                <dd className="font-semibold text-emerald-300">
                  {t(lang, 'एडमिन UTR सत्यापन के बाद', 'After Admin Verification')}
                </dd>
              </div>
            </dl>

            <ul className="mt-6 space-y-2.5 border-t border-[#1E3766] pt-5 text-xs leading-5 text-[#E6E2D6]">
              {[
                {
                  hi: 'सभी 6 UP बोर्ड विषयों के संपूर्ण अध्यायवार नोट्स (ऐप में पढ़ें)',
                  en: 'All 6 UP Board subjects complete chapter notes (read in app)',
                },
                {
                  hi: 'महत्वपूर्ण, लघु एवं दीर्घ उत्तरीय सत्यापित प्रश्नोत्तर बैंक',
                  en: 'Verified Important, Short & Long Answer Question Banks',
                },
                {
                  hi: 'पिछले 5 वर्षों के बोर्ड प्रश्न-पत्र (PYQ) एवं मॉडल पेपर्स',
                  en: "Previous 5 Years' Board Exam PYQs & Model Papers",
                },
                {
                  hi: 'असीमित अध्याय प्रैक्टिस टेस्ट एवं फुल सिलेबस मॉक टेस्ट सीरीज़',
                  en: 'Unlimited Chapter Practice & Full Syllabus Mock Test Series',
                },
              ].map((item, idx) => (
                <li key={idx} className="flex items-start gap-2">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#E8BE59]" />
                  <span>{t(lang, item.hi, item.en)}</span>
                </li>
              ))}
            </ul>

            {showCheckoutSection && (
              <button
                type="button"
                onClick={handleOpenManualQrPayment}
                className="mt-5 flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#D9A93E] to-[#E8BE59] px-5 py-3 text-sm font-extrabold text-[#071124] transition hover:brightness-105"
              >
                <span>{t(lang, `अभी खरीदें ₹${priceInr}`, `Buy Now ₹${priceInr}`)}</span>
              </button>
            )}
          </div>

          {/* Student Support Helpline (7:00–8:00 AM & 6:00–8:00 PM IST Daily) */}
          <SubscriptionSupportCard lang={lang} whatsappHelpHref={whatsappHelpHref} />
        </aside>
      </div>

      {/* Submitted PhonePe Verifications Status */}
      {user && !isAdminUser && manualPayments.length > 0 && (
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-bold text-[#E8BE59] sm:text-lg">
              {t(lang, 'मेरे भेजे गए PhonePe भुगतान सत्यापन अनुरोध', 'My Submitted PhonePe Payment Verifications')}
            </h2>
            <span className="font-mono-tabular text-xs text-[#959BB0]">
              {manualPayments.length} {t(lang, 'अनुरोध', 'submissions')}
            </span>
          </div>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {manualPayments.map((m) => (
              <div
                key={m.id}
                className="space-y-2.5 rounded-2xl border border-[#1E3766] bg-[#0B1830] p-4 text-xs"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate font-mono-tabular text-sm font-bold text-[#E8BE59]">
                      UTR: {m.utr_number}
                    </p>
                    <p className="font-mono-tabular text-[11px] text-[#959BB0]">
                      ₹{m.amount_inr} · {formatPaymentMethodLabel(m.upi_app)} ·{' '}
                      {new Date(m.created_at).toLocaleDateString('hi-IN')}
                    </p>
                  </div>
                  <span
                    className={`shrink-0 rounded-md border px-2.5 py-0.5 text-[11px] font-bold ${
                      m.status === 'approved'
                        ? 'border-emerald-500/45 bg-emerald-950/45 text-emerald-300'
                        : m.status === 'rejected'
                          ? 'border-rose-500/45 bg-rose-950/45 text-rose-300'
                          : 'border-amber-400/45 bg-amber-950/45 text-amber-200'
                    }`}
                  >
                    {m.status === 'approved'
                      ? t(lang, 'सत्यापित व सक्रिय', 'Approved & Active')
                      : m.status === 'rejected'
                        ? t(lang, 'अस्वीकृत', 'Rejected')
                        : t(lang, 'एडमिन जाँच लंबित', 'Pending Admin Review')}
                  </span>
                </div>

                {m.screenshot_url && (
                  <div className="flex items-center gap-3 rounded-xl border border-[#1E3766] bg-[#071124] p-2">
                    <button
                      type="button"
                      onClick={() => setPreviewModalSrc(m.screenshot_url || null)}
                      className="shrink-0 overflow-hidden rounded-lg border border-[#D9A93E]/40"
                    >
                      <AuthProtectedImage
                        src={m.screenshot_url}
                        alt={t(lang, 'भुगतान स्क्रीनशॉट', 'Payment screenshot')}
                        className="h-14 w-14 object-cover"
                      />
                    </button>
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold text-[#F4F1E8]">
                        {m.screenshot_original_name || t(lang, 'भुगतान स्क्रीनशॉट संलग्न', 'Payment Screenshot Attached')}
                      </p>
                      <button
                        type="button"
                        onClick={() => setPreviewModalSrc(m.screenshot_url || null)}
                        className="mt-0.5 text-[11px] font-semibold text-[#E8BE59] hover:underline"
                      >
                        {t(lang, 'स्क्रीनशॉट बड़ा देखें →', 'View Full Screenshot →')}
                      </button>
                    </div>
                  </div>
                )}

                {m.admin_note && (
                  <p className="rounded-lg border border-[#1E3766] bg-[#071124] px-3 py-1.5 text-[11px] text-[#C7C4B8]">
                    {t(lang, 'एडमिन नोट:', 'Admin Note:')} {m.admin_note}
                  </p>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Payment History & Receipts */}
      {user && !isAdminUser && (
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <ReceiptText className="h-5 w-5 text-[#E8BE59]" />
              <h2 className="text-lg font-bold text-[#F4F1E8]">
                {t(lang, 'भुगतान इतिहास एवं रसीदें (Payment History)', 'Payment History & Receipts')}
              </h2>
            </div>
            <span className="font-mono-tabular text-xs text-[#959BB0]">
              {payments.length} {t(lang, 'रिकॉर्ड', 'records')}
            </span>
          </div>

          {payments.length === 0 ? (
            <div className="rounded-2xl border border-[#1E3766] bg-[#0B1830] p-6 text-xs text-[#959BB0]">
              {t(
                lang,
                'अभी तक कोई स्वीकृत भुगतान रसीद दर्ज नहीं है। एडमिन द्वारा PhonePe UTR सत्यापित होने के बाद 365 दिन की रसीद यहाँ दिखाई देगी।',
                'No verified payment receipts yet. Once your PhonePe UTR payment is verified by Admin, your 365-day receipt will appear here.'
              )}
            </div>
          ) : (
            <>
              {/* Mobile-Friendly Payment History Cards */}
              <div className="space-y-3 md:hidden">
                {payments.map((p) => (
                  <div
                    key={p.id}
                    className="space-y-2.5 rounded-2xl border border-[#1E3766] bg-[#0B1830] p-4 text-xs"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate font-mono-tabular font-bold text-[#E8BE59]">
                          {p.razorpay_payment_id}
                        </p>
                        <p className="truncate font-mono-tabular text-[11px] text-[#959BB0]">
                          {p.razorpay_order_id}
                        </p>
                      </div>
                      <span
                        className={`shrink-0 rounded-md border px-2 py-0.5 text-[11px] font-bold ${
                          p.status === 'verified'
                            ? 'border-emerald-500/40 bg-emerald-950/45 text-emerald-300'
                            : p.status === 'pending'
                              ? 'border-amber-400/45 bg-amber-950/45 text-amber-200'
                              : 'border-rose-500/40 bg-rose-950/45 text-rose-300'
                        }`}
                      >
                        {p.status === 'verified'
                          ? t(lang, 'सत्यापित', 'Verified')
                          : p.status === 'pending'
                            ? t(lang, 'प्रतीक्षारत', 'Pending')
                            : t(lang, 'असफल', 'Failed')}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#1E3766]/80 bg-[#071124] px-3 py-2">
                      <span className="text-[#C7C4B8]">
                        {p.plan_name} · {formatPaymentMethodLabel(p.upi_app)}
                      </span>
                      <span className="font-mono-tabular font-bold text-[#F4F1E8]">
                        ₹{Math.round(p.amount_paise / 100)}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#959BB0]">
                      <span>
                        {t(lang, 'दिनांक:', 'Date:')}{' '}
                        <strong className="font-mono-tabular text-[#C7C4B8]">
                          {new Date(p.payment_date).toLocaleDateString('hi-IN')}
                        </strong>
                      </span>
                      <span>
                        {t(lang, 'वैधता:', 'Valid Until:')}{' '}
                        <strong className="font-mono-tabular text-emerald-300">
                          {p.expiry_date ? new Date(p.expiry_date).toLocaleDateString('hi-IN') : '—'}
                        </strong>
                      </span>
                    </div>
                  </div>
                ))}
              </div>

              {/* Desktop Payment History Table */}
              <div className="hidden overflow-x-auto rounded-2xl border border-[#1E3766] bg-[#0B1830] md:block">
                <table className="w-full min-w-[780px] text-left text-xs">
                  <thead className="border-b border-[#1E3766] text-[#959BB0]">
                    <tr>
                      <th className="px-4 py-3 font-semibold">{t(lang, 'ट्रांज़ैक्शन / रेफरेंस आईडी', 'Transaction / Reference ID')}</th>
                      <th className="px-4 py-3 font-semibold">{t(lang, 'योजना व माध्यम', 'Plan & Method')}</th>
                      <th className="px-4 py-3 font-semibold">{t(lang, 'राशि', 'Amount')}</th>
                      <th className="px-4 py-3 font-semibold">{t(lang, 'स्थिति', 'Status')}</th>
                      <th className="px-4 py-3 font-semibold">{t(lang, 'दिनांक', 'Date')}</th>
                      <th className="px-4 py-3 font-semibold">{t(lang, 'समाप्ति तिथि', 'Expiry Date')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#1E3766]/70">
                    {payments.map((p) => (
                      <tr key={p.id} className="text-[#E6E2D6]">
                        <td className="px-4 py-3 font-mono-tabular">
                          <div className="font-semibold text-[#E8BE59]">{p.razorpay_payment_id}</div>
                          <div className="text-[11px] text-[#959BB0]">{p.razorpay_order_id}</div>
                        </td>
                        <td className="px-4 py-3">
                          {p.plan_name} · {formatPaymentMethodLabel(p.upi_app)}
                        </td>
                        <td className="px-4 py-3 font-mono-tabular font-semibold">
                          ₹{Math.round(p.amount_paise / 100)}
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`font-semibold ${
                              p.status === 'verified'
                                ? 'text-emerald-300'
                                : p.status === 'pending'
                                  ? 'text-amber-300'
                                  : 'text-rose-300'
                            }`}
                          >
                            {p.status === 'verified'
                              ? t(lang, 'सत्यापित (Verified)', 'Verified')
                              : p.status === 'pending'
                                ? t(lang, 'प्रतीक्षारत (Pending)', 'Pending')
                                : t(lang, 'असफल (Failed)', 'Failed')}
                          </span>
                          <span className="block text-[10px] text-[#959BB0]">
                            {p.verification_source === 'admin_upi_verify'
                              ? t(lang, 'एडमिन PhonePe सत्यापन', 'Admin PhonePe Verified')
                              : p.verification_source}
                          </span>
                        </td>
                        <td className="px-4 py-3 font-mono-tabular text-[#C7C4B8]">
                          {new Date(p.payment_date).toLocaleDateString('hi-IN')}
                        </td>
                        <td className="px-4 py-3 font-mono-tabular text-emerald-300">
                          {p.expiry_date ? new Date(p.expiry_date).toLocaleDateString('hi-IN') : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </section>
      )}

      {/* Payment Screenshot Lightbox Modal */}
      {previewModalSrc && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
          onClick={() => setPreviewModalSrc(null)}
        >
          <div
            className="relative max-h-[90vh] max-w-2xl overflow-hidden rounded-2xl border border-[#D9A93E]/50 bg-[#0B1830] p-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-2 flex items-center justify-between gap-2">
              <p className="text-xs font-bold text-[#E8BE59]">
                {t(lang, 'भुगतान स्क्रीनशॉट पूर्वावलोकन', 'Payment Screenshot Preview')}
              </p>
              <button
                type="button"
                onClick={() => setPreviewModalSrc(null)}
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#1E3766] bg-[#071124] text-[#C7C4B8] hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <AuthProtectedImage
              src={previewModalSrc}
              alt={t(lang, 'भुगतान स्क्रीनशॉट', 'Payment screenshot')}
              className="max-h-[75vh] w-auto max-w-full rounded-xl object-contain"
            />
          </div>
        </div>
      )}
    </div>
  );
}

function SubscriptionSupportCard({
  lang,
  whatsappHelpHref,
}: {
  lang: Language;
  whatsappHelpHref: string;
}) {
  return (
    <div className="rounded-2xl border border-[#D9A93E]/30 bg-[#0B1830] p-5 text-xs text-[#C7C4B8]">
      <p className="font-semibold text-[#E8BE59]">
        {t(lang, SUPPORT_HOURS_HI, SUPPORT_HOURS_EN)}
      </p>
      <p className="mt-1 text-sm font-bold text-[#F4F1E8]">{APP_OWNER}</p>
      <p className="mt-1 leading-5">
        {t(
          lang,
          'PhonePe भुगतान, UTR सत्यापन या अध्ययन सामग्री से जुड़ी सहायता के लिए नीचे Gmail पर मेल करें या WhatsApp पर संपर्क करें।',
          'For PhonePe payment verification or study material assistance, email us below or message on WhatsApp.'
        )}
      </p>
      <div className="mt-3 space-y-2">
        <a
          href={SUPPORT_MAILTO}
          className="inline-flex items-center gap-1.5 text-sm font-bold text-[#F6DC8C] hover:underline break-all"
        >
          <Mail className="h-4 w-4 shrink-0 text-[#E8BE59]" />
          <span>{SUPPORT_EMAIL}</span>
        </a>
        <div>
          <SupportCallButton size="sm" lang={lang} />
        </div>
      </div>
      <div className="mt-3">
        <a
          href={whatsappHelpHref}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-1.5 text-[11px] font-bold text-white hover:bg-emerald-500"
        >
          <MessageCircle className="h-3.5 w-3.5 shrink-0" />
          <span>{t(lang, 'व्हाट्सऐप मदद', 'WhatsApp Help')}</span>
        </a>
      </div>
    </div>
  );
}
