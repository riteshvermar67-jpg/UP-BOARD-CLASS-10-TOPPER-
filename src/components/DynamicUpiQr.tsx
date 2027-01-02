import { useEffect, useState } from 'react';
import QRCode from 'qrcode';

export const DEFAULT_UPI_ID = '';
export const DEFAULT_PAYEE_NAME = 'RITESH BABU';
export const DEFAULT_BATCH_PRICE_INR = 49;

export function sanitizeUpiPayeeName(name: string): string {
  const cleaned = String(name || '')
    .replace(/[,;&=?#\/\\]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned || DEFAULT_PAYEE_NAME;
}

export function formatUpiAmount(amountInr: number): string {
  const numericAmount = Number(amountInr);
  return Number.isFinite(numericAmount) && numericAmount > 0 ? numericAmount.toFixed(2) : '49.00';
}

export async function copyTextToClipboard(text: string): Promise<boolean> {
  const value = String(text || '').trim();
  if (!value) return false;
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(value);
      return true;
    }
  } catch {
    // Fallback to textarea copy below (older Android WebViews / iframes)
  }
  try {
    if (typeof document === 'undefined') return false;
    const ta = document.createElement('textarea');
    ta.value = value;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.left = '-9999px';
    ta.style.top = '0';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

export type UpiAppTarget = 'phonepe' | 'google_pay' | 'paytm' | 'navi' | 'other_upi';

export interface UpiAppButtonMeta {
  id: UpiAppTarget;
  label: string;
  subtitleHi: string;
  subtitleEn: string;
  buttonClass: string;
  badgeClass: string;
}

export const UPI_APP_BUTTON_LIST: UpiAppButtonMeta[] = [
  {
    id: 'phonepe',
    label: 'PhonePe',
    subtitleHi: 'Ispe dabao, PhonePe se pay karo',
    subtitleEn: 'Tap to pay with PhonePe',
    buttonClass:
      'border-[#A78BFA]/70 bg-[#5F259F] text-white hover:bg-[#4E1C85]',
    badgeClass: 'bg-white/20 text-white',
  },
  {
    id: 'google_pay',
    label: 'Google Pay',
    subtitleHi: 'Ispe dabao, Google Pay se pay karo',
    subtitleEn: 'Tap to pay with Google Pay',
    buttonClass:
      'border-[#FBBC05]/80 bg-[linear-gradient(90deg,#4285F4_0%,#34A853_35%,#FBBC05_68%,#EA4335_100%)] text-white hover:brightness-105',
    badgeClass: 'bg-black/30 text-white',
  },
  {
    id: 'paytm',
    label: 'Paytm',
    subtitleHi: 'Ispe dabao, Paytm se pay karo',
    subtitleEn: 'Tap to pay with Paytm',
    buttonClass:
      'border-[#7DD3FC]/75 bg-[#0077D4] text-white hover:bg-[#0062B0]',
    badgeClass: 'bg-white/20 text-white',
  },
  {
    id: 'navi',
    label: 'Navi',
    subtitleHi: 'Ispe dabao, Navi se pay karo',
    subtitleEn: 'Tap to pay with Navi',
    buttonClass:
      'border-[#86EFAC]/75 bg-[#16A34A] text-white hover:bg-[#15803D]',
    badgeClass: 'bg-white/20 text-white',
  },
  {
    id: 'other_upi',
    label: 'Any Other UPI App',
    subtitleHi: 'Ispe dabao, is app se pay karo',
    subtitleEn: 'Tap to pay with any other UPI app',
    buttonClass:
      'border-[#FEF08A]/85 bg-[#FACC15] text-[#071124] hover:bg-[#EAB308]',
    badgeClass: 'bg-[#071124]/15 text-[#071124]',
  },
];

export function buildUpiPaymentUri({
  upiId = '',
  payeeName = DEFAULT_PAYEE_NAME,
  amountInr = DEFAULT_BATCH_PRICE_INR,
  classLevel = '10',
}: {
  upiId?: string;
  payeeName?: string;
  amountInr?: number;
  classLevel?: '10' | '12';
}): string {
  const cleanUpi = (upiId || '').replace(/\s+/g, '').trim();
  if (!cleanUpi || !cleanUpi.includes('@')) return '';
  const cleanName = sanitizeUpiPayeeName(payeeName);
  const pa = encodeURIComponent(cleanUpi).replace(/%40/g, '@');
  const pn = encodeURIComponent(cleanName);
  const am = formatUpiAmount(amountInr);
  const tn = encodeURIComponent(`UP Board Class ${classLevel} Topper Batch`);
  return `upi://pay?pa=${pa}&pn=${pn}&am=${am}&cu=INR&tn=${tn}`;
}

export function buildUpiAppDeepLink({
  app,
  upiId = '',
  payeeName = DEFAULT_PAYEE_NAME,
  amountInr = DEFAULT_BATCH_PRICE_INR,
  classLevel = '10',
}: {
  app: UpiAppTarget;
  upiId?: string;
  payeeName?: string;
  amountInr?: number;
  classLevel?: '10' | '12';
}): string {
  const baseUri = buildUpiPaymentUri({ upiId, payeeName, amountInr, classLevel });
  if (!baseUri) return '';
  const query = baseUri.slice('upi://pay?'.length);
  switch (app) {
    case 'phonepe':
      return `phonepe://pay?${query}`;
    case 'google_pay':
      return `tez://upi/pay?${query}`;
    case 'paytm':
      return `paytmmp://pay?${query}`;
    case 'navi':
      return `navi://pay?${query}`;
    case 'other_upi':
    default:
      return baseUri;
  }
}

interface DynamicUpiQrProps {
  upiId?: string;
  payeeName?: string;
  amountInr?: number;
  classLevel?: '10' | '12';
  width?: number;
  className?: string;
  onGenerated?: (dataUrl: string) => void;
}

export function DynamicUpiQr({
  upiId = DEFAULT_UPI_ID,
  payeeName = DEFAULT_PAYEE_NAME,
  amountInr = DEFAULT_BATCH_PRICE_INR,
  classLevel = '10',
  width = 480,
  className = 'h-full w-full object-contain',
  onGenerated,
}: DynamicUpiQrProps) {
  const [dataUrl, setDataUrl] = useState<string>('');
  const upiUri = buildUpiPaymentUri({ upiId, payeeName, amountInr, classLevel });

  useEffect(() => {
    if (!upiUri) {
      setDataUrl('');
      return;
    }
    let active = true;
    QRCode.toDataURL(upiUri, {
      width,
      margin: 2,
      errorCorrectionLevel: 'M',
      color: {
        dark: '#000000',
        light: '#FFFFFF',
      },
    })
      .then((url) => {
        if (!active) return;
        setDataUrl(url);
        if (onGenerated) onGenerated(url);
      })
      .catch(() => {
        if (active) setDataUrl('');
      });
    return () => {
      active = false;
    };
  }, [upiUri, width, onGenerated]);

  if (!dataUrl) {
    return (
      <div
        className="flex h-full w-full items-center justify-center rounded-lg bg-white text-xs font-semibold text-slate-500"
        aria-label="Generating UPI QR Code"
      >
        QR...
      </div>
    );
  }

  return (
    <img
      src={dataUrl}
      alt={`UPI QR Code - ${payeeName} - ₹${Number(amountInr || 49).toFixed(0)} Class ${classLevel}`}
      className={className}
    />
  );
}
