import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Cloud,
  IndianRupee,
  Phone,
  QrCode,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  ShieldCheck,
  Trash2,
  Upload,
  X,
  XCircle,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { Language, ManualUpiPaymentRecord, PaymentSettings } from '../types.ts';
import { auth } from '../firebase.ts';
import { apiRequest, t } from '../lib/api.ts';
import {
  deleteQrFromFirebaseStorage,
  formatFileSize,
  uploadQrToFirebaseStorage,
  validateQrImageFileClient,
} from '../lib/firebaseStorage.ts';
import {
  savePaymentSettingsToFirestore,
  verifyManualUpiSubmissionInFirestore,
} from '../lib/firestoreSync.ts';
import { AuthProtectedImage } from './AuthProtectedImage.tsx';

interface Props {
  lang: Language;
  firebaseAdminLinked: boolean;
  onRequestGoogleAdminLink?: () => void;
  googleAuthLoading?: boolean;
  onSettingsSaved: () => void;
  onVerificationCompleted: () => void;
}

export function AdminPaymentSettingsManager({
  lang,
  firebaseAdminLinked,
  onRequestGoogleAdminLink,
  googleAuthLoading,
  onSettingsSaved,
  onVerificationCompleted,
}: Props) {
  const [loadingSettings, setLoadingSettings] = useState(true);
  const [savingSettings, setSavingSettings] = useState(false);

  const [payeeName, setPayeeName] = useState('MR, RITESH BABU');
  const [upiId, setUpiId] = useState('');
  const [phonePeNumber, setPhonePeNumber] = useState('');
  const [coursePriceInr, setCoursePriceInr] = useState('49');
  const [manualUpiEnabled, setManualUpiEnabled] = useState(true);
  const [currentQrUrl, setCurrentQrUrl] = useState('');
  const [currentQrName, setCurrentQrName] = useState('');
  const [selectedQrFile, setSelectedQrFile] = useState<File | null>(null);
  const [selectedQrMeta, setSelectedQrMeta] = useState<{
    mime: 'image/jpeg' | 'image/png' | 'image/webp';
    ext: 'jpg' | 'png' | 'webp';
  } | null>(null);
  const [previewQrObjectUrl, setPreviewQrObjectUrl] = useState<string | null>(null);
  const [qrUploadProgress, setQrUploadProgress] = useState<number>(0);
  const [qrImageLoadError, setQrImageLoadError] = useState(false);
  const [removeExistingQr, setRemoveExistingQr] = useState(false);
  const [lastUpdatedAt, setLastUpdatedAt] = useState<string | null>(null);
  const [firebaseSynced, setFirebaseSynced] = useState<'synced' | 'pending' | null>(null);
  const qrFileInputRef = useRef<HTMLInputElement | null>(null);

  const [submissions, setSubmissions] = useState<ManualUpiPaymentRecord[]>([]);
  const [queueCounts, setQueueCounts] = useState({ pending: 0, approved: 0, rejected: 0 });
  const [loadingQueue, setLoadingQueue] = useState(true);
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'approved' | 'rejected'>('pending');
  const [queueQuery, setQueueQuery] = useState('');
  const [adminNotesById, setAdminNotesById] = useState<Record<number, string>>({});
  const [verifyingId, setVerifyingId] = useState<number | null>(null);
  const [previewScreenshot, setPreviewScreenshot] = useState<{
    url: string;
    utr: string;
    studentName: string;
  } | null>(null);
  const [screenshotZoom, setScreenshotZoom] = useState(1);
  const [confirmRejectId, setConfirmRejectId] = useState<number | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);

  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    if (!selectedQrFile) {
      setPreviewQrObjectUrl(null);
      return;
    }
    const url = URL.createObjectURL(selectedQrFile);
    setPreviewQrObjectUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [selectedQrFile]);

  const applySettings = (s: PaymentSettings) => {
    setPayeeName(s.payee_name || 'MR, RITESH BABU');
    setUpiId(s.upi_id || '');
    setPhonePeNumber(s.phonepe_number || '');
    setCoursePriceInr(String(s.course_price_inr || 49));
    setManualUpiEnabled(s.manual_upi_enabled !== false);
    setCurrentQrUrl(s.qr_image_url || '');
    setCurrentQrName(s.qr_original_name || '');
    setLastUpdatedAt(s.updated_at || null);
    setRemoveExistingQr(false);
    setSelectedQrFile(null);
    setSelectedQrMeta(null);
    setQrUploadProgress(0);
    setQrImageLoadError(false);
  };

  const handleQrFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] || null;
    e.target.value = '';
    if (!file) return;

    const validation = await validateQrImageFileClient(file);
    if (!validation.valid || !validation.normalizedMime || !validation.normalizedExt) {
      setFeedback({
        type: 'error',
        text: t(
          lang,
          validation.errorHi || 'केवल JPG, JPEG, PNG या WebP QR कोड इमेज चुनें।',
          validation.errorEn || 'Please select a valid JPG, JPEG, PNG, or WebP QR image.'
        ),
      });
      return;
    }

    setFeedback(null);
    setQrImageLoadError(false);
    setSelectedQrFile(file);
    setSelectedQrMeta({
      mime: validation.normalizedMime,
      ext: validation.normalizedExt,
    });
    setRemoveExistingQr(false);
  };

  const loadPaymentSettings = async () => {
    setLoadingSettings(true);
    try {
      const res = await apiRequest<{ settings: PaymentSettings }>('/api/admin/payment-settings');
      if (res.settings) applySettings(res.settings);
    } catch {
      // handled by parent auth
    } finally {
      setLoadingSettings(false);
    }
  };

  const loadManualQueue = async (silent = false) => {
    if (!silent) setLoadingQueue(true);
    try {
      const res = await apiRequest<{
        submissions: ManualUpiPaymentRecord[];
        counts: { pending: number; approved: number; rejected: number };
      }>(`/api/admin/payments/upi-manual?t=${Date.now()}`, { cache: 'no-store' });
      setSubmissions(res.submissions || []);
      setQueueCounts(
        res.counts || {
          pending: (res.submissions || []).filter((s) => s.status === 'pending').length,
          approved: (res.submissions || []).filter((s) => s.status === 'approved').length,
          rejected: (res.submissions || []).filter((s) => s.status === 'rejected').length,
        }
      );
    } catch {
      // handled by parent auth
    } finally {
      if (!silent) setLoadingQueue(false);
    }
  };

  useEffect(() => {
    void loadPaymentSettings();
    void loadManualQueue();
    const interval = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void loadManualQueue(true);
      }
    }, 5000);
    return () => window.clearInterval(interval);
  }, []);

  const persistPaymentSettings = async () => {
    setFeedback(null);

    const trimmedUpi = upiId.trim();
    if (trimmedUpi && !/^[a-zA-Z0-9._\-]{2,}@[a-zA-Z0-9.\-]{2,}$/.test(trimmedUpi)) {
      setFeedback({
        type: 'error',
        text: t(
          lang,
          'कृपया मान्य UPI ID दर्ज करें (जैसे: yourname@upi या name@okaxis)।',
          'Please enter a valid UPI ID (example: yourname@upi or name@okaxis).'
        ),
      });
      return;
    }

    const cleanedPhone = phonePeNumber.replace(/[\s\-()]/g, '').trim();
    if (cleanedPhone && !/^\+?[0-9]{10,15}$/.test(cleanedPhone)) {
      setFeedback({
        type: 'error',
        text: t(
          lang,
          'कृपया मान्य 10-अंकीय PhonePe नंबर दर्ज करें।',
          'Please enter a valid 10-digit PhonePe payment number.'
        ),
      });
      return;
    }

    const parsedPrice = Math.round(Number(coursePriceInr));
    if (!Number.isFinite(parsedPrice) || parsedPrice < 1 || parsedPrice > 100000) {
      setFeedback({
        type: 'error',
        text: t(
          lang,
          'कोर्स शुल्क ₹1 से ₹1,00,000 के बीच होना चाहिए (डिफ़ॉल्ट ₹49)।',
          'Course price must be between ₹1 and ₹1,00,000 (default ₹49).'
        ),
      });
      return;
    }

    setSavingSettings(true);
    setQrUploadProgress(selectedQrFile ? 10 : 0);

    try {
      let uploadedStorageQrUrl = '';
      let uploadedStorageQrName = '';
      let storageUploadError = '';
      const previousQrUrl = currentQrUrl;
      const isFirebaseReady = Boolean(firebaseAdminLinked && auth.currentUser?.emailVerified);

      if (selectedQrFile && isFirebaseReady) {
        try {
          const meta = selectedQrMeta || {
            mime: 'image/png' as const,
            ext: 'png' as const,
          };
          const uploaded = await uploadQrToFirebaseStorage({
            file: selectedQrFile,
            contentType: meta.mime,
            ext: meta.ext,
            onProgress: (pct) => setQrUploadProgress(pct),
          });
          if (
            uploaded.downloadUrl &&
            uploaded.downloadUrl.startsWith('https://') &&
            uploaded.downloadUrl.length <= 400
          ) {
            uploadedStorageQrUrl = uploaded.downloadUrl;
            uploadedStorageQrName = selectedQrFile.name.slice(0, 120);
          }
        } catch (storageErr: any) {
          uploadedStorageQrUrl = '';
          storageUploadError = storageErr?.code
            ? `${storageErr.code}: ${storageErr.message || 'Firebase Storage upload failed'}`
            : storageErr?.message || 'Firebase Storage upload failed';
        }
      }

      const formData = new FormData();
      formData.append('payee_name', payeeName.trim() || 'MR, RITESH BABU');
      formData.append('upi_id', trimmedUpi);
      formData.append('phonepe_number', cleanedPhone);
      formData.append('course_price_inr', String(parsedPrice));
      formData.append('manual_upi_enabled', manualUpiEnabled ? 'true' : 'false');
      if (removeExistingQr && !selectedQrFile) {
        formData.append('remove_qr', 'true');
      } else if (uploadedStorageQrUrl) {
        formData.append('qr_image_url', uploadedStorageQrUrl);
        formData.append('qr_original_name', uploadedStorageQrName);
      } else if (selectedQrFile) {
        formData.append('qr_image', selectedQrFile);
        setQrUploadProgress(65);
      }

      const res = await apiRequest<{ ok: boolean; settings: PaymentSettings }>(
        '/api/admin/payment-settings',
        {
          method: 'POST',
          body: formData,
        }
      );

      if (selectedQrFile || removeExistingQr) {
        setQrUploadProgress(90);
      }

      if (
        previousQrUrl &&
        previousQrUrl !== res.settings.qr_image_url &&
        (removeExistingQr || Boolean(selectedQrFile))
      ) {
        void deleteQrFromFirebaseStorage(previousQrUrl);
      }

      let syncedCloud = false;
      let firestoreSyncError = '';
      if (isFirebaseReady) {
        try {
          await savePaymentSettingsToFirestore(res.settings);
          syncedCloud = true;
          setFirebaseSynced('synced');
        } catch (fbErr: any) {
          setFirebaseSynced('pending');
          firestoreSyncError = fbErr?.message ? String(fbErr.message).slice(0, 140) : '';
        }
      } else {
        setFirebaseSynced('pending');
      }

      applySettings(res.settings);
      onSettingsSaved();

      const qrActionLabel = removeExistingQr
        ? t(lang, 'QR कोड हटा दिया गया', 'QR code removed')
        : selectedQrFile
          ? t(lang, 'PhonePe QR कोड सेव हो गया', 'PhonePe QR code saved')
          : t(lang, `भुगतान सेटिंग्स (₹${res.settings.course_price_inr}) सेव हो गईं`, `Payment settings (₹${res.settings.course_price_inr}) saved`);

      if (storageUploadError) {
        setFeedback({
          type: 'error',
          text: t(
            lang,
            `${qrActionLabel} (सर्वर पर सुरक्षित), लेकिन Firebase Storage अपलोड में त्रुटि आई: ${storageUploadError}`,
            `${qrActionLabel} on server, but Firebase Storage upload failed: ${storageUploadError}`
          ),
        });
      } else if (syncedCloud) {
        setFeedback({
          type: 'success',
          text: uploadedStorageQrUrl
            ? t(
                lang,
                `${qrActionLabel} — QR इमेज Firebase Storage में और URL Firebase Database में सफलतापूर्वक सेव हो गया।`,
                `${qrActionLabel} — QR image stored persistently in Firebase Storage and URL saved in Firebase Database.`
              )
            : t(
                lang,
                `${qrActionLabel} — सभी विवरण सर्वर और Firebase Database में सफलतापूर्वक सेव हो गए।`,
                `${qrActionLabel} — Settings saved securely to server and Firebase Database.`
              ),
        });
      } else if (isFirebaseReady) {
        setFeedback({
          type: 'error',
          text: t(
            lang,
            `${qrActionLabel} (सर्वर पर सुरक्षित), लेकिन Firebase Database सिंक विफल रहा: ${firestoreSyncError || 'कृपया पुनः प्रयास करें।'}`,
            `${qrActionLabel} on server, but Firebase Database sync failed: ${firestoreSyncError || 'Please retry.'}`
          ),
        });
      } else {
        setFeedback({
          type: 'success',
          text: t(
            lang,
            `${qrActionLabel} (सर्वर पर सेव)। QR इमेज को सीधे Firebase Storage व Firestore में सेव करने के लिए "Google Admin लिंक करें" दबाएँ।`,
            `${qrActionLabel} on server. Connect Google Admin above to save QR images directly to Firebase Storage and Firestore.`
          ),
        });
      }
    } catch (err: any) {
      setFeedback({
        type: 'error',
        text: err.message || t(lang, 'भुगतान सेटिंग्स सेव करने में त्रुटि।', 'Failed to save payment settings.'),
      });
    } finally {
      setSavingSettings(false);
      setQrUploadProgress(0);
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    await persistPaymentSettings();
  };

  const handleVerifySubmission = async (
    submission: ManualUpiPaymentRecord,
    action: 'approve' | 'reject'
  ) => {
    setFeedback(null);
    setVerifyingId(submission.id);
    const note = (adminNotesById[submission.id] || '').trim();
    try {
      const res = await apiRequest<{
        ok: boolean;
        action: 'approve' | 'reject';
        submission: ManualUpiPaymentRecord;
        student_firebase_uid?: string | null;
        subscription_expires_at?: string;
        message?: string;
      }>(`/api/admin/payments/upi-manual/${submission.id}/verify`, {
        method: 'POST',
        body: JSON.stringify({ action, admin_note: note }),
      });

      if (firebaseAdminLinked && res.submission) {
        const resolvedFbUid =
          res.student_firebase_uid ||
          (res.submission.student_uid && !res.submission.student_uid.startsWith('local_')
            ? res.submission.student_uid
            : null);
        await verifyManualUpiSubmissionInFirestore({
          submission: res.submission,
          action,
          adminNote: note,
          verifiedBy: res.submission.verified_by || 'MR, RITESH BABU',
          expiryDate: res.subscription_expires_at || res.submission.expiry_date,
          studentFirebaseUid: resolvedFbUid,
        }).catch((syncErr) => {
          console.warn('[PaymentVerify Firestore sync]', syncErr);
        });
      }

      setFeedback({
        type: 'success',
        text:
          res.message ||
          (action === 'approve'
            ? t(lang, 'UTR भुगतान स्वीकृत हुआ और छात्र का प्रीमियम एक्सेस सक्रिय किया गया।', 'UTR payment approved and student Premium access activated.')
            : t(lang, 'UTR भुगतान अस्वीकृत (Rejected) किया गया।', 'UTR payment rejected.')),
      });

      setConfirmRejectId(null);
      await loadManualQueue();
      onVerificationCompleted();
    } catch (err: any) {
      setFeedback({
        type: 'error',
        text: err.message || t(lang, 'भुगतान सत्यापन कार्रवाई विफल रही।', 'Verification action failed.'),
      });
    } finally {
      setVerifyingId(null);
    }
  };

  const handleDeleteSubmission = async (id: number) => {
    setFeedback(null);
    setVerifyingId(id);
    try {
      await apiRequest(`/api/admin/payments/upi-manual/${id}`, { method: 'DELETE' });
      setConfirmDeleteId(null);
      setFeedback({
        type: 'success',
        text: t(lang, 'Payment entry delete kar di gayi.', 'Payment entry deleted.'),
      });
      await loadManualQueue();
      onVerificationCompleted();
    } catch (err: any) {
      setFeedback({
        type: 'error',
        text: err.message || t(lang, 'Entry delete nahi ho saki.', 'Failed to delete payment entry.'),
      });
    } finally {
      setVerifyingId(null);
    }
  };

  const filteredSubmissions = useMemo(() => {
    const q = queueQuery.trim().toLowerCase();
    return submissions.filter((item) => {
      if (statusFilter !== 'all' && item.status !== statusFilter) return false;
      if (
        q &&
        !item.utr_number.toLowerCase().includes(q) &&
        !item.student_name.toLowerCase().includes(q) &&
        !item.student_email.toLowerCase().includes(q) &&
        !(item.student_phone || '').toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [submissions, statusFilter, queueQuery]);

  const effectiveQrPreview = previewQrObjectUrl || (!removeExistingQr ? currentQrUrl : '');

  return (
    <div className="flex flex-col gap-6">
      {feedback && (
        <div
          role="alert"
          className={`order-0 flex items-start gap-2.5 rounded-xl border p-4 text-xs font-medium ${
            feedback.type === 'success'
              ? 'border-emerald-500/45 bg-emerald-950/40 text-emerald-100'
              : 'border-rose-500/45 bg-rose-950/40 text-rose-100'
          }`}
        >
          {feedback.type === 'success' ? (
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
          ) : (
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Section 1: Admin Payment Settings (QR Code, UPI ID, PhonePe Number, ₹49 Price) */}
      <section className="order-2 rounded-2xl border border-[#D9A93E]/50 bg-[#0B1830] p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1E3766] pb-4">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#D9A93E]/40 bg-[#14284C] text-[#E8BE59]">
              <QrCode className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-[#F4F1E8] sm:text-lg">
                {t(
                  lang,
                  'एडमिन भुगतान सेटिंग्स (UPI QR कोड · UPI ID · PhonePe · ₹49)',
                  'Admin Payment Settings (UPI QR Code · UPI ID · PhonePe · ₹49)'
                )}
              </h2>
              <p className="mt-0.5 text-xs text-[#959BB0]">
                {t(
                  lang,
                  'केवल अधिकृत एडमिन ही इन PhonePe भुगतान सेटिंग्स को बदल सकते हैं। छात्र QR कोड, UPI ID और PhonePe से ₹49 भुगतान करके UTR व स्क्रीनशॉट भेजेंगे।',
                  'Only an authenticated Admin can modify these PhonePe payment settings. Students pay ₹49 via QR, UPI ID, or PhonePe and submit UTR & screenshot.'
                )}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-[11px]">
            {firebaseAdminLinked || firebaseSynced === 'synced' ? (
              <span className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/40 bg-emerald-950/40 px-2.5 py-1 font-semibold text-emerald-300">
                <ShieldCheck className="h-3.5 w-3.5" />
                {t(lang, 'Firebase Storage व DB सक्रिय', 'Firebase Storage & DB Linked')}
              </span>
            ) : (
              <>
                <span className="inline-flex items-center gap-1 rounded-lg border border-amber-400/40 bg-amber-950/35 px-2.5 py-1 font-semibold text-amber-200">
                  {t(lang, 'सर्वर सुरक्षित मोड', 'Server Secured')}
                </span>
                {onRequestGoogleAdminLink && (
                  <button
                    type="button"
                    disabled={googleAuthLoading}
                    onClick={onRequestGoogleAdminLink}
                    className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-[#D9A93E]/60 bg-[#071124] px-3 py-1 font-semibold text-[#F6DC8C] hover:bg-[#14284C] disabled:opacity-60"
                  >
                    <Cloud className="h-3.5 w-3.5 text-[#E8BE59]" />
                    <span>
                      {googleAuthLoading
                        ? t(lang, 'लिंक हो रहा है...', 'Connecting...')
                        : t(lang, 'Google Admin लिंक करें', 'Link Google Admin')}
                    </span>
                  </button>
                )}
              </>
            )}
            {lastUpdatedAt && (
              <span className="font-mono-tabular text-[#959BB0]">
                {t(lang, 'अद्यतन:', 'Updated:')} {new Date(lastUpdatedAt).toLocaleDateString('hi-IN')}
              </span>
            )}
          </div>
        </div>

        {loadingSettings ? (
          <div className="py-8 text-center text-xs text-[#959BB0]">
            {t(lang, 'भुगतान सेटिंग्स लोड हो रही हैं...', 'Loading payment settings...')}
          </div>
        ) : (
          <form onSubmit={handleSaveSettings} className="mt-5 grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Left: Form Inputs */}
            <div className="space-y-4 lg:col-span-7">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[#C7C4B8]">
                    {t(lang, 'प्राप्तकर्ता का नाम (Payee Name)', 'Payee Display Name')}
                  </label>
                  <input
                    type="text"
                    value={payeeName}
                    onChange={(e) => setPayeeName(e.target.value)}
                    placeholder="MR, RITESH BABU"
                    className="min-h-[44px] w-full rounded-xl border border-[#1E3766] bg-[#071124] px-3.5 text-sm text-[#F4F1E8]"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[#C7C4B8]">
                    {t(lang, 'कोर्स शुल्क (Course Price INR)', 'Course Price (₹ INR)')}
                  </label>
                  <div className="flex items-center gap-2">
                    <div className="relative flex-1">
                      <IndianRupee className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#E8BE59]" />
                      <input
                        type="number"
                        min={1}
                        max={100000}
                        step={1}
                        required
                        value={coursePriceInr}
                        onChange={(e) => setCoursePriceInr(e.target.value)}
                        className="min-h-[44px] w-full rounded-xl border border-[#1E3766] bg-[#071124] pl-9 pr-3 font-mono-tabular text-sm font-bold text-[#F4F1E8]"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => setCoursePriceInr('49')}
                      className="min-h-[44px] shrink-0 rounded-xl border border-[#D9A93E]/60 bg-[#14284C] px-3 font-mono-tabular text-xs font-bold text-[#F6DC8C] hover:bg-[#1E3766]"
                    >
                      ₹49
                    </button>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[#C7C4B8]">
                    {t(lang, 'संपादित करने योग्य UPI ID (जैसे: yourname@upi)', 'Editable UPI ID (e.g. yourname@upi)')}
                  </label>
                  <input
                    type="text"
                    value={upiId}
                    onChange={(e) => setUpiId(e.target.value)}
                    placeholder="yourname@upi"
                    autoCapitalize="none"
                    autoCorrect="off"
                    className="min-h-[44px] w-full rounded-xl border border-[#1E3766] bg-[#071124] px-3.5 font-mono-tabular text-sm text-[#F4F1E8]"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[#C7C4B8]">
                    {t(lang, 'PhonePe भुगतान मोबाइल नंबर (Editable)', 'PhonePe Payment Mobile Number')}
                  </label>
                  <div className="relative">
                    <Phone className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#959BB0]" />
                    <input
                      type="tel"
                      value={phonePeNumber}
                      onChange={(e) => setPhonePeNumber(e.target.value)}
                      placeholder="98XXXXXXXX"
                      inputMode="tel"
                      className="min-h-[44px] w-full rounded-xl border border-[#1E3766] bg-[#071124] pl-9 pr-3.5 font-mono-tabular text-sm text-[#F4F1E8]"
                    />
                  </div>
                </div>
              </div>

              <label className="flex min-h-[44px] cursor-pointer items-center gap-3 rounded-xl border border-[#1E3766] bg-[#071124] px-4 py-2.5 text-xs text-[#E6E2D6]">
                <input
                  type="checkbox"
                  checked={manualUpiEnabled}
                  onChange={(e) => setManualUpiEnabled(e.target.checked)}
                  className="h-4 w-4 accent-[#D9A93E]"
                />
                <span>
                  {t(
                    lang,
                    'छात्र भुगतान पेज पर PhonePe QR कोड, मोबाइल नंबर, UPI ID कॉपी और UTR/स्क्रीनशॉट सत्यापन दिखाएं',
                    'Show PhonePe QR Code, mobile number, Copy UPI ID & UTR/Screenshot verification on student payment page'
                  )}
                </span>
              </label>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="submit"
                  disabled={savingSettings}
                  className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-[#D9A93E] px-5 py-2.5 text-sm font-bold text-[#071124] hover:bg-[#E8BE59] disabled:opacity-60 sm:w-auto"
                >
                  <Save className="h-4 w-4" />
                  <span>
                    {savingSettings
                      ? t(lang, 'सेव हो रहा है...', 'Saving Payment Settings...')
                      : t(lang, 'भुगतान सेटिंग्स सेव करें (Save Payment Settings)', 'Save Payment Settings')}
                  </span>
                </button>
              </div>
            </div>

            {/* Right: PhonePe QR Code Upload, Preview, Save QR Code & Replace/Remove */}
            <div className="space-y-3 rounded-2xl border border-[#1E3766] bg-[#071124] p-4 lg:col-span-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-bold text-[#E8BE59]">
                  {t(lang, 'PhonePe QR कोड इमेज (Upload / Save)', 'PhonePe QR Code Image')}
                </p>
                {effectiveQrPreview && (
                  <button
                    type="button"
                    disabled={savingSettings}
                    onClick={() => {
                      setSelectedQrFile(null);
                      setSelectedQrMeta(null);
                      setRemoveExistingQr(true);
                      setQrImageLoadError(false);
                    }}
                    className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-rose-500/40 bg-rose-950/35 px-2.5 text-[11px] font-semibold text-rose-200 hover:bg-rose-950/60 disabled:opacity-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>{t(lang, 'QR हटाएं (Remove)', 'Remove QR')}</span>
                  </button>
                )}
              </div>

              <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[#2C4980] bg-[#0B1830] p-4 text-center">
                {effectiveQrPreview && !qrImageLoadError ? (
                  <div className="space-y-2">
                    <div className="mx-auto inline-block rounded-xl bg-white p-2.5 shadow-sm">
                      <img
                        src={effectiveQrPreview}
                        alt={t(lang, 'एडमिन PhonePe QR कोड', 'Admin PhonePe QR Code')}
                        onError={() => setQrImageLoadError(true)}
                        className="h-44 w-44 max-w-full object-contain"
                      />
                    </div>
                    <p className="mx-auto max-w-[260px] truncate text-[11px] font-medium text-[#E6E2D6]">
                      {selectedQrFile
                        ? `${selectedQrFile.name} · ${formatFileSize(selectedQrFile.size)}`
                        : currentQrName || 'PhonePe QR'}
                    </p>
                    <p className="text-[11px] font-semibold">
                      {selectedQrFile ? (
                        <span className="text-[#E8BE59]">
                          {t(lang, 'नया QR चयनित — "Save QR Code" दबाएँ', 'New QR selected — tap "Save QR Code" to upload')}
                        </span>
                      ) : currentQrUrl.startsWith('https://firebasestorage.googleapis.com/') ? (
                        <span className="text-emerald-300">
                          {t(lang, 'Firebase Storage में सुरक्षित', 'Saved in Firebase Storage')}
                        </span>
                      ) : (
                        <span className="text-[#959BB0]">
                          {t(lang, 'वर्तमान सक्रिय PhonePe QR', 'Active PhonePe QR')}
                        </span>
                      )}
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2 py-5 text-xs text-[#959BB0]">
                    <QrCode className="mx-auto h-10 w-10 text-[#4B618C]" />
                    <p>
                      {removeExistingQr
                        ? t(
                            lang,
                            'QR कोड हटाने के लिए चिह्नित है — पुष्टि करने के लिए "Save QR Code" दबाएँ या नई इमेज चुनें।',
                            'QR code marked for removal — tap "Save QR Code" to confirm or upload a new image.'
                          )
                        : t(
                            lang,
                            'अभी कोई PhonePe QR कोड अपलोड नहीं है। फ़ोन गैलरी या फ़ाइल पिकर से JPG, PNG या WebP QR चुनें।',
                            'No PhonePe QR code uploaded yet. Choose a JPG, JPEG, PNG, or WEBP QR from your device gallery or files.'
                          )}
                    </p>
                  </div>
                )}

                {savingSettings && qrUploadProgress > 0 && (
                  <div className="mt-3 w-full space-y-1">
                    <div className="h-2 w-full overflow-hidden rounded-full bg-[#071124]">
                      <div
                        className="h-full bg-[#D9A93E] transition-all duration-200"
                        style={{ width: `${qrUploadProgress}%` }}
                      />
                    </div>
                    <p className="font-mono-tabular text-[11px] text-[#E8BE59]">
                      {t(lang, `QR अपलोड हो रहा है: ${qrUploadProgress}%`, `Uploading QR: ${qrUploadProgress}%`)}
                    </p>
                  </div>
                )}

                {/* Native-gesture Android Mobile Chrome QR File Picker + Explicit Save QR Code Action */}
                <div className="mt-3 flex w-full flex-col gap-2.5 sm:flex-row">
                  <div className="relative flex-1">
                    <button
                      type="button"
                      disabled={savingSettings}
                      onClick={() => qrFileInputRef.current?.click()}
                      className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl border border-[#D9A93E]/60 bg-[#14284C] px-4 py-2.5 text-xs font-bold text-[#F6DC8C] hover:bg-[#1E3766] disabled:opacity-60"
                    >
                      <Upload className="h-4 w-4 shrink-0 text-[#E8BE59]" />
                      <span>
                        {effectiveQrPreview
                          ? t(lang, 'QR बदलें (Replace QR)', 'Replace QR Code')
                          : t(lang, 'Upload QR Code', 'Upload QR Code')}
                      </span>
                    </button>
                    <input
                      ref={qrFileInputRef}
                      type="file"
                      disabled={savingSettings}
                      accept="image/jpeg,image/jpg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
                      aria-label={t(lang, 'Upload QR Code', 'Upload QR Code')}
                      onChange={(e) => void handleQrFileSelected(e)}
                      className="absolute inset-0 z-10 h-full w-full cursor-pointer opacity-0"
                    />
                  </div>

                  <button
                    type="button"
                    disabled={savingSettings || (!selectedQrFile && !removeExistingQr)}
                    onClick={() => void persistPaymentSettings()}
                    className="inline-flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-xl bg-[#D9A93E] px-4 py-2.5 text-xs font-bold text-[#071124] hover:bg-[#E8BE59] disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    <Save className="h-4 w-4 shrink-0" />
                    <span>
                      {savingSettings
                        ? t(lang, 'सेव हो रहा है...', 'Saving QR...')
                        : t(lang, 'Save QR Code', 'Save QR Code')}
                    </span>
                  </button>
                </div>

                <p className="mt-2 text-[11px] text-[#959BB0]">
                  {t(lang, 'स्वीकृत फ़ॉर्मेट: JPG, JPEG, PNG, WEBP · अधिकतम 5 MB', 'Supported: JPG, JPEG, PNG, WEBP · Max 5 MB')}
                </p>
              </div>
            </div>
          </form>
        )}
      </section>

      {/* Section 2: Manual UPI / UTR Payment Verification Queue */}
      <section className="order-1 space-y-4 rounded-2xl border border-[#D9A93E]/50 bg-[#0B1830] p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1E3766] pb-4">
          <div>
            <h3 className="text-base font-bold text-[#E8BE59] sm:text-lg">
              {t(
                lang,
                `Payment Requests · छात्र भुगतान अनुरोध (Pending: ${queueCounts.pending})`,
                `Payment Requests (Pending: ${queueCounts.pending})`
              )}
            </h3>
            <p className="mt-0.5 text-xs text-[#959BB0]">
              {t(
                lang,
                'हर छात्र का नाम, मोबाइल नंबर, UTR नंबर, स्क्रीनशॉट और तारीख जाँचकर ही Approve दबाएँ। Approve दबाने पर केवल उसी छात्र का प्लान 365 दिनों के लिए Active होगा।',
                'Check each student’s Name, Mobile No., UTR No., Screenshot, and Date before approving. Approving activates ONLY that student’s plan for 365 days.'
              )}
            </p>
          </div>

          <button
            type="button"
            disabled={loadingQueue}
            onClick={() => void loadManualQueue()}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#1E3766] bg-[#071124] px-3.5 text-xs font-semibold text-[#C7C4B8] hover:border-[#D9A93E]/60 hover:text-white disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 text-[#E8BE59] ${loadingQueue ? 'animate-spin' : ''}`} />
            <span>{t(lang, 'रीफ्रेश करें', 'Refresh Queue')}</span>
          </button>
        </div>

        {/* Filter Controls */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                { id: 'pending', hi: `प्रतीक्षारत (${queueCounts.pending})`, en: `Pending (${queueCounts.pending})` },
                { id: 'approved', hi: `स्वीकृत (${queueCounts.approved})`, en: `Approved (${queueCounts.approved})` },
                { id: 'rejected', hi: `अस्वीकृत (${queueCounts.rejected})`, en: `Rejected (${queueCounts.rejected})` },
                { id: 'all', hi: `सभी (${submissions.length})`, en: `All (${submissions.length})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                className={`min-h-[36px] rounded-lg border px-3 text-xs font-semibold transition-colors ${
                  statusFilter === tab.id
                    ? 'border-[#D9A93E] bg-[#D9A93E] text-[#071124]'
                    : 'border-[#1E3766] bg-[#071124] text-[#C7C4B8] hover:text-white'
                }`}
              >
                {t(lang, tab.hi, tab.en)}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:max-w-xs">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#959BB0]" />
            <input
              type="search"
              value={queueQuery}
              onChange={(e) => setQueueQuery(e.target.value)}
              placeholder={t(lang, 'UTR नंबर या छात्र खोजें...', 'Search UTR number or student...')}
              className="min-h-[40px] w-full rounded-xl border border-[#1E3766] bg-[#071124] pl-9 pr-3 text-xs text-[#F4F1E8]"
            />
          </div>
        </div>

        {/* Queue Content */}
        {loadingQueue ? (
          <div className="py-8 text-center text-xs text-[#959BB0]">
            {t(lang, 'UTR प्रविष्टियाँ लोड हो रही हैं...', 'Loading UTR submissions...')}
          </div>
        ) : filteredSubmissions.length === 0 ? (
          <div className="rounded-xl border border-[#1E3766] bg-[#071124] p-6 text-center text-xs text-[#959BB0]">
            {t(
              lang,
              'इस श्रेणी में कोई UTR / UPI भुगतान अनुरोध नहीं है।',
              'No UTR / UPI payment submissions match this filter.'
            )}
          </div>
        ) : (
          <div className="space-y-3">
            {filteredSubmissions.map((item) => {
              const busy = verifyingId === item.id;
              return (
                <div
                  key={item.id}
                  className="space-y-3 rounded-xl border border-[#1E3766] bg-[#071124] p-4 text-xs"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 flex-1 space-y-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono-tabular text-sm font-bold text-[#E8BE59]">
                          {t(lang, 'UTR No.:', 'UTR No.:')} {item.utr_number}
                        </span>
                        <span className="rounded-md border border-[#1E3766] bg-[#0B1830] px-2 py-0.5 font-mono-tabular font-bold text-[#F4F1E8]">
                          ₹{item.amount_inr}
                        </span>
                        <span className="rounded-md border border-[#1E3766] bg-[#0B1830] px-2 py-0.5 text-[11px] uppercase text-[#C7C4B8]">
                          {item.upi_app}
                        </span>
                        <span className="rounded-md border border-[#D9A93E]/45 bg-[#14284C] px-2 py-0.5 text-[11px] font-bold text-[#F6DC8C]">
                          {item.class_level === '12' ? 'Class 12' : 'Class 10'}
                        </span>
                      </div>

                      <div className="grid grid-cols-1 gap-1.5 text-[12px] text-[#F4F1E8] sm:grid-cols-3">
                        <p className="rounded-lg border border-[#1E3766]/80 bg-[#0B1830] px-2.5 py-1.5">
                          <span className="text-[#959BB0]">{t(lang, 'नाम:', 'Name:')} </span>
                          <strong>{item.student_name}</strong>{' '}
                          <span className="font-mono-tabular text-[11px] text-[#959BB0]">(#{item.student_id})</span>
                        </p>
                        <p className="rounded-lg border border-[#1E3766]/80 bg-[#0B1830] px-2.5 py-1.5">
                          <span className="text-[#959BB0]">{t(lang, 'मोबाइल नं.:', 'Mobile No.:')} </span>
                          <strong className="font-mono-tabular">
                            {item.student_phone || t(lang, 'उपलब्ध नहीं', '—')}
                          </strong>
                        </p>
                        <p className="rounded-lg border border-[#1E3766]/80 bg-[#0B1830] px-2.5 py-1.5">
                          <span className="text-[#959BB0]">{t(lang, 'तारीख:', 'Date:')} </span>
                          <strong className="font-mono-tabular">
                            {new Date(item.created_at).toLocaleString(lang === 'en' ? 'en-IN' : 'hi-IN')}
                          </strong>
                        </p>
                      </div>

                      {item.student_email && !item.student_email.endsWith('.upboardtopper.local') && (
                        <p className="text-[11px] text-[#959BB0]">
                          {t(lang, 'ईमेल:', 'Email:')} {item.student_email}
                        </p>
                      )}
                      {item.payer_note && (
                        <p className="text-[11px] text-[#C7C4B8]">
                          {t(lang, 'छात्र टिप्पणी:', 'Student Note:')} {item.payer_note}
                        </p>
                      )}
                    </div>

                    <div className="shrink-0 space-y-1 text-right">
                      <span
                        className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-0.5 text-[11px] font-bold ${
                          item.status === 'approved'
                            ? 'border-emerald-500/45 bg-emerald-950/45 text-emerald-300'
                            : item.status === 'rejected'
                              ? 'border-rose-500/45 bg-rose-950/45 text-rose-300'
                              : 'border-amber-400/45 bg-amber-950/45 text-amber-200'
                        }`}
                      >
                        {item.status === 'approved' ? (
                          <CheckCircle2 className="h-3.5 w-3.5" />
                        ) : item.status === 'rejected' ? (
                          <XCircle className="h-3.5 w-3.5" />
                        ) : (
                          <Clock className="h-3.5 w-3.5" />
                        )}
                        {item.status === 'approved'
                          ? t(lang, 'स्वीकृत (Approved)', 'Approved')
                          : item.status === 'rejected'
                            ? t(lang, 'अस्वीकृत (Rejected)', 'Rejected')
                            : t(lang, 'प्रतीक्षारत (Pending)', 'Pending')}
                      </span>
                    </div>
                  </div>

                  {item.screenshot_url ? (
                    <div className="flex flex-wrap items-center gap-3 rounded-xl border border-[#1E3766] bg-[#0B1830] p-2.5">
                      <button
                        type="button"
                        onClick={() =>
                          setPreviewScreenshot({
                            url: item.screenshot_url!,
                            utr: item.utr_number,
                            studentName: item.student_name,
                          })
                        }
                        className="shrink-0 overflow-hidden rounded-lg border border-[#D9A93E]/50"
                      >
                        <AuthProtectedImage
                          src={item.screenshot_url}
                          alt={t(lang, 'छात्र भुगतान स्क्रीनशॉट', 'Student payment screenshot')}
                          className="h-16 w-16 object-cover"
                        />
                      </button>
                      <div className="min-w-0 flex-1 space-y-1">
                        <p className="text-[11px] font-semibold text-[#F4F1E8]">
                          {t(lang, 'Screenshot संलग्न', 'Screenshot Attached')}
                          {item.screenshot_original_name ? ` · ${item.screenshot_original_name}` : ''}
                        </p>
                        <button
                          type="button"
                          onClick={() =>
                            setPreviewScreenshot({
                              url: item.screenshot_url!,
                              utr: item.utr_number,
                              studentName: item.student_name,
                            })
                          }
                          className="text-[11px] font-bold text-[#E8BE59] hover:underline"
                        >
                          {t(lang, 'पूरा Screenshot जाँचें →', 'View Full Screenshot →')}
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="rounded-xl border border-[#1E3766]/70 bg-[#0B1830] px-3 py-2 text-[11px] text-[#959BB0]">
                      {t(lang, 'Screenshot: अपलोड नहीं किया गया', 'Screenshot: Not uploaded')}
                    </div>
                  )}

                  {item.status === 'pending' ? (
                    <div className="space-y-2.5 border-t border-[#1E3766]/80 pt-3">
                      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
                        <input
                          type="text"
                          value={adminNotesById[item.id] ?? ''}
                          onChange={(e) =>
                            setAdminNotesById((prev) => ({ ...prev, [item.id]: e.target.value }))
                          }
                          placeholder={t(
                            lang,
                            'वैकल्पिक एडमिन नोट (जैसे: PhonePe पर प्राप्त / UTR मेल नहीं खाया)...',
                            'Optional Admin note (e.g. Received on PhonePe / UTR mismatch)...'
                          )}
                          className="min-h-[40px] flex-1 rounded-xl border border-[#1E3766] bg-[#0B1830] px-3 text-xs text-[#F4F1E8]"
                        />
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleVerifySubmission(item, 'approve')}
                            className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-bold text-[#051410] hover:bg-emerald-400 disabled:opacity-50 sm:flex-none"
                          >
                            <CheckCircle2 className="h-4 w-4" />
                            <span>
                              {busy
                                ? t(lang, 'प्रक्रिया...', 'Processing...')
                                : t(lang, 'Approve (365 Days)', 'Approve (365 Days)')}
                            </span>
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => {
                              setConfirmDeleteId(null);
                              setConfirmRejectId(item.id);
                            }}
                            className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-amber-400/50 bg-amber-950/40 px-4 py-2 text-xs font-bold text-amber-200 hover:bg-amber-950/70 disabled:opacity-50 sm:flex-none"
                          >
                            <XCircle className="h-4 w-4" />
                            <span>{t(lang, 'Reject', 'Reject')}</span>
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => {
                              setConfirmRejectId(null);
                              setConfirmDeleteId(item.id);
                            }}
                            className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-rose-500/50 bg-rose-950/40 px-3 py-2 text-xs font-bold text-rose-200 hover:bg-rose-950/70 disabled:opacity-50"
                          >
                            <Trash2 className="h-4 w-4" />
                            <span>Delete</span>
                          </button>
                        </div>
                      </div>
                      {confirmRejectId === item.id && (
                        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-400/60 bg-amber-950/35 p-2.5 text-xs">
                          <span className="font-bold text-amber-200">
                            Kya aap pakke hai? Reject kare?
                          </span>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void handleVerifySubmission(item, 'reject')}
                              className="rounded-lg bg-amber-500 px-3 py-1 font-bold text-[#071124]"
                            >
                              Haan, Reject
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmRejectId(null)}
                              className="rounded-lg border border-[#1E3766] bg-[#0B1830] px-3 py-1 text-[#C7C4B8]"
                            >
                              Cancel
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#1E3766]/80 pt-2.5 text-[11px] text-[#959BB0]">
                      <span>
                        {t(lang, 'सत्यापनकर्ता:', 'Verified By:')}{' '}
                        <strong className="text-[#C7C4B8]">{item.verified_by || 'MR, RITESH BABU'}</strong>
                        {item.admin_note ? ` · ${item.admin_note}` : ''}
                      </span>
                      <div className="flex items-center gap-2">
                        {item.expiry_date && (
                          <span className="font-mono-tabular text-emerald-300">
                            {t(lang, 'वैधता:', 'Valid Until:')}{' '}
                            {new Date(item.expiry_date).toLocaleDateString('hi-IN')}
                          </span>
                        )}
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => setConfirmDeleteId(item.id)}
                          className="inline-flex items-center gap-1 rounded-lg border border-rose-500/45 bg-rose-950/35 px-2 py-1 text-[10px] font-bold text-rose-200 hover:bg-rose-950/65"
                        >
                          <Trash2 className="h-3 w-3" />
                          <span>Delete</span>
                        </button>
                      </div>
                    </div>
                  )}
                  {confirmDeleteId === item.id && (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-500/60 bg-rose-950/40 p-2.5 text-xs">
                      <span className="font-bold text-rose-200">
                        Kya aap pakke hai? Ye entry Delete kare?
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleDeleteSubmission(item.id)}
                          className="rounded-lg bg-rose-600 px-3 py-1 font-bold text-white"
                        >
                          Haan, Delete
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="rounded-lg border border-[#1E3766] bg-[#0B1830] px-3 py-1 text-[#C7C4B8]"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {previewScreenshot && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4"
          onClick={() => {
            setPreviewScreenshot(null);
            setScreenshotZoom(1);
          }}
        >
          <div
            className="relative flex max-h-[92vh] w-full max-w-3xl flex-col gap-3 rounded-2xl border border-[#D9A93E]/50 bg-[#0B1830] p-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="truncate text-xs font-bold text-[#E8BE59]">
                  {previewScreenshot.studentName} · UTR: {previewScreenshot.utr}
                </p>
                <p className="text-[11px] text-[#959BB0]">
                  {t(lang, 'स्वीकृत करने से पहले UTR और राशि की पुष्टि करें।', 'Verify UTR number & paid amount before approving.')}
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setScreenshotZoom((z) => Math.max(0.5, Number((z - 0.25).toFixed(2))))}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#1E3766] bg-[#071124] text-[#F4F1E8]"
                  aria-label="Zoom out"
                >
                  <ZoomOut className="h-4 w-4" />
                </button>
                <span className="min-w-[44px] text-center font-mono text-xs text-[#E8BE59]">
                  {Math.round(screenshotZoom * 100)}%
                </span>
                <button
                  type="button"
                  onClick={() => setScreenshotZoom((z) => Math.min(3, Number((z + 0.25).toFixed(2))))}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#1E3766] bg-[#071124] text-[#F4F1E8]"
                  aria-label="Zoom in"
                >
                  <ZoomIn className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setScreenshotZoom(1)}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#1E3766] bg-[#071124] text-[#F4F1E8]"
                  aria-label="Reset zoom"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPreviewScreenshot(null);
                    setScreenshotZoom(1);
                  }}
                  className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#1E3766] bg-[#071124] text-[#C7C4B8] hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
            <div className="flex max-h-[75vh] flex-1 items-center justify-center overflow-auto rounded-xl border border-[#1E3766] bg-[#071124] p-2">
              <div style={{ transform: `scale(${screenshotZoom})`, transformOrigin: 'center center' }} className="transition-transform">
                <AuthProtectedImage
                  src={previewScreenshot.url}
                  alt={t(lang, 'छात्र भुगतान स्क्रीनशॉट', 'Student payment screenshot')}
                  className="max-h-[70vh] w-auto max-w-full rounded-xl object-contain"
                />
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
