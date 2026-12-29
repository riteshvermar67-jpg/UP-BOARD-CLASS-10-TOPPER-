import { useEffect, useState } from 'react';

export interface CheckoutPaymentConfig {
  loaded: boolean;
  upiId: string;
  phonepeNumber: string;
  payeeName: string;
  coursePriceInr: number;
  qrImageUrl: string;
}

const EMPTY_CHECKOUT_CONFIG: CheckoutPaymentConfig = {
  loaded: false,
  upiId: '',
  phonepeNumber: '',
  payeeName: 'RITESH BABU',
  coursePriceInr: 49,
  qrImageUrl: '',
};

let cachedConfig: CheckoutPaymentConfig | null = null;
let inflightPromise: Promise<CheckoutPaymentConfig> | null = null;

export function buildWhatsAppRedirectHref(message: string): string {
  const cleanText = String(message || '').slice(0, 1500);
  return `/api/whatsapp-link?text=${encodeURIComponent(cleanText)}`;
}

async function fetchPaymentCheckoutConfig(): Promise<CheckoutPaymentConfig> {
  if (cachedConfig?.loaded && cachedConfig.upiId) return cachedConfig;
  if (inflightPromise) return inflightPromise;

  inflightPromise = fetch('/api/payment-settings', {
    cache: 'no-store',
    credentials: 'same-origin',
  })
    .then(async (res) => {
      if (!res.ok) return { ...EMPTY_CHECKOUT_CONFIG, loaded: true };
      const data = await res.json();
      const s = data?.settings || {};
      const next: CheckoutPaymentConfig = {
        loaded: true,
        upiId: String(s.upi_id || '').trim(),
        phonepeNumber: String(s.phonepe_number || '').trim(),
        payeeName: String(s.payee_name || 'RITESH BABU').trim() || 'RITESH BABU',
        coursePriceInr: Number(s.course_price_inr || 49) || 49,
        qrImageUrl: String(s.qr_image_url || '').trim(),
      };
      cachedConfig = next;
      return next;
    })
    .catch(() => ({ ...EMPTY_CHECKOUT_CONFIG, loaded: true }))
    .finally(() => {
      inflightPromise = null;
    });

  return inflightPromise;
}

export function usePaymentCheckoutConfig(enabled = true): CheckoutPaymentConfig {
  const [config, setConfig] = useState<CheckoutPaymentConfig>(
    () => cachedConfig || EMPTY_CHECKOUT_CONFIG
  );

  useEffect(() => {
    if (!enabled) return;
    let active = true;
    void fetchPaymentCheckoutConfig().then((next) => {
      if (active) setConfig(next);
    });
    return () => {
      active = false;
    };
  }, [enabled]);

  return config;
}
