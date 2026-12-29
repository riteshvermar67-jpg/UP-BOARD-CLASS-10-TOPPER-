import { useEffect, useState } from 'react';
import QRCode from 'qrcode';

export const DEFAULT_UPI_ID = '';
export const DEFAULT_PAYEE_NAME = 'RITESH BABU';
export const DEFAULT_BATCH_PRICE_INR = 49;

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
  const cleanUpi = (upiId || '').trim();
  if (!cleanUpi) return '';
  const cleanName = (payeeName || DEFAULT_PAYEE_NAME).trim() || DEFAULT_PAYEE_NAME;
  const pa = encodeURIComponent(cleanUpi).replace(/%40/g, '@');
  const pn = encodeURIComponent(cleanName);
  const numericAmount = Number(amountInr);
  const am = Number.isFinite(numericAmount) && numericAmount > 0 ? numericAmount.toFixed(2) : '49.00';
  const tn = encodeURIComponent(`UP Board Class ${classLevel} Topper Batch`);
  return `upi://pay?pa=${pa}&pn=${pn}&am=${am}&cu=INR&tn=${tn}`;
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
      alt={`UPI QR Code - ${upiId} - ${payeeName} - ₹${Number(amountInr || 49).toFixed(0)} Class ${classLevel}`}
      className={className}
    />
  );
}
