/**
 * Lightweight, permission-free client device/phone model detector & IST UTC timestamp helpers.
 */

export function getClientPhoneModel(): string {
  if (typeof navigator === 'undefined') return '';
  const ua = String(navigator.userAgent || '');
  if (!ua) return '';

  // Android phones: extract device model token after "; Android x.x; <MODEL> Build/..."
  if (/android/i.test(ua)) {
    const buildMatch = ua.match(/Android[^;]*;\s*([^;)]+?)(?:\s+Build\/|\))/i);
    if (buildMatch && buildMatch[1]) {
      const model = buildMatch[1].replace(/\bwv\b/gi, '').trim();
      if (model && model.toLowerCase() !== 'k' && model.length <= 60) {
        return `Android · ${model}`;
      }
    }
    const verMatch = ua.match(/Android\s+([0-9.]+)/i);
    return verMatch ? `Android ${verMatch[1]}` : 'Android Phone';
  }

  if (/iPhone/i.test(ua)) {
    const iosMatch = ua.match(/OS\s+([0-9_]+)/i);
    const ver = iosMatch ? iosMatch[1].replace(/_/g, '.') : '';
    return ver ? `iPhone · iOS ${ver}` : 'iPhone';
  }
  if (/iPad/i.test(ua)) {
    return 'iPad';
  }
  if (/Windows/i.test(ua)) {
    if (/Edg\//i.test(ua)) return 'Windows · Edge';
    if (/Chrome\//i.test(ua)) return 'Windows · Chrome';
    if (/Firefox\//i.test(ua)) return 'Windows · Firefox';
    return 'Windows PC';
  }
  if (/Macintosh|Mac OS X/i.test(ua)) {
    if (/Chrome\//i.test(ua)) return 'Mac · Chrome';
    if (/Safari\//i.test(ua)) return 'Mac · Safari';
    return 'Mac';
  }
  if (/Linux/i.test(ua)) return 'Linux';
  return ua.slice(0, 48);
}

/**
 * Safely parses both ISO-8601 UTC strings and SQLite "YYYY-MM-DD HH:MM:SS" UTC strings.
 */
export function parseUtcDateMs(value?: string | null): number {
  if (!value) return 0;
  const raw = String(value).trim();
  if (!raw) return 0;
  // SQLite datetime('now') format: "YYYY-MM-DD HH:MM:SS" (UTC without trailing Z)
  if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}(?:\.\d+)?$/.test(raw)) {
    const ms = new Date(`${raw.replace(' ', 'T')}Z`).getTime();
    return Number.isFinite(ms) ? ms : 0;
  }
  const ms = new Date(raw).getTime();
  return Number.isFinite(ms) ? ms : 0;
}

function getIstDateKey(ms: number): string {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Kolkata',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date(ms));
  } catch {
    return new Date(ms).toISOString().slice(0, 10);
  }
}

export function isIstToday(value?: string | null): boolean {
  const ms = parseUtcDateMs(value);
  if (!ms) return false;
  return getIstDateKey(ms) === getIstDateKey(Date.now());
}

export function formatIstDateTime(value?: string | null): string {
  const ms = parseUtcDateMs(value);
  if (!ms) return '—';
  try {
    return new Intl.DateTimeFormat('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    }).format(new Date(ms));
  } catch {
    return new Date(ms).toLocaleString('en-IN');
  }
}
