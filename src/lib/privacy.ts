/**
 * Masks a phone number for privacy display (e.g. "9565412345" -> "95654XXXXX").
 * Full phone numbers should only be shown to authenticated Admins.
 */
export function maskPhoneNumber(raw?: string | null): string {
  const digits = String(raw || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.length === 12 && digits.startsWith('91')) {
    return `${digits.slice(2, 7)}XXXXX`;
  }
  if (digits.length >= 10) {
    return `${digits.slice(0, 5)}${'X'.repeat(digits.length - 5)}`;
  }
  if (digits.length >= 4) {
    return `${digits.slice(0, 2)}${'X'.repeat(digits.length - 2)}`;
  }
  return 'XXXXX';
}
