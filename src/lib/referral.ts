const REF_STORAGE_KEY = 'topper_pending_ref_code';
const DEFAULT_LIVE_APP_URL =
  'https://ais-pre-y2j7ujmgptjqpiq2pgctho-704546041249.asia-east1.run.app';

export function normalizeReferralCode(raw: string | null | undefined): string {
  return String(raw || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 20);
}

export function captureReferralCodeFromUrl(): string {
  if (typeof window === 'undefined') return '';
  try {
    const params = new URLSearchParams(window.location.search);
    const raw = params.get('ref') || params.get('referral') || '';
    const cleaned = normalizeReferralCode(raw);
    if (cleaned.length >= 4) {
      window.localStorage.setItem(REF_STORAGE_KEY, cleaned);
      return cleaned;
    }
    return getSavedReferralCode();
  } catch {
    return '';
  }
}

export function getSavedReferralCode(): string {
  if (typeof window === 'undefined') return '';
  try {
    return normalizeReferralCode(window.localStorage.getItem(REF_STORAGE_KEY));
  } catch {
    return '';
  }
}

export function clearSavedReferralCode(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(REF_STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
}

export function getLiveAppOrigin(): string {
  if (typeof window !== 'undefined' && window.location?.origin) {
    const origin = window.location.origin;
    if (/^https?:\/\//i.test(origin) && !/localhost|127\.0\.0\.1/i.test(origin)) {
      return origin;
    }
  }
  return DEFAULT_LIVE_APP_URL;
}

export function buildReferralShareUrl(code: string): string {
  const clean = normalizeReferralCode(code);
  const base = getLiveAppOrigin();
  if (!clean) return base;
  return `${base}/?ref=${encodeURIComponent(clean)}`;
}
