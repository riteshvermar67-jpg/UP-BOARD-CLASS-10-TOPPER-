/**
 * Single source of truth for the public Supabase project URL and legacy anon JWT key.
 * All client and server public-key callers must read from here so stale
 * `sb_publishable_*` keys from legacy environment variables cannot override it.
 *
 * NOTE: This file holds ONLY the public client `anon` role key — never put
 * `service_role` or `sb_secret_*` keys here.
 */
export const SUPABASE_PROJECT_URL = 'https://jzpjjzfjhmkydjdbxgtk.supabase.co';

export const SUPABASE_LEGACY_ANON_KEY =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imp6cGpqemZqaG1reWRqZGJ4Z3RrIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTc2OTQwNDgsImV4cCI6MjExMzI3MDA0OH0.5KGmSli7UyZpzKftdFa84BS7_46qrzYOfFBPRq6ig_Y';

export function resolvePublicSupabaseUrl(envUrl?: string | null): string {
  const cleaned = String(envUrl || '').trim().replace(/\/+$/, '');
  if (cleaned) {
    try {
      const parsed = new URL(cleaned);
      if (
        parsed.protocol === 'https:' &&
        (parsed.hostname.endsWith('.supabase.co') || parsed.hostname.endsWith('.supabase.in'))
      ) {
        return parsed.origin;
      }
    } catch {
      // fall back to canonical project URL
    }
  }
  return SUPABASE_PROJECT_URL;
}

/**
 * Always resolves to the legacy anon JWT key (rejects `sb_publishable_*`,
 * `sb_secret_*`, and `service_role` values so only the active legacy anon key is used).
 */
export function resolvePublicSupabaseKey(envKey?: string | null): string {
  const cleaned = String(envKey || '').trim();
  const lowered = cleaned.toLowerCase();
  if (
    cleaned &&
    cleaned.split('.').length === 3 &&
    !lowered.startsWith('sb_publishable_') &&
    !lowered.startsWith('sb_secret_') &&
    !lowered.includes('service_role')
  ) {
    return cleaned;
  }
  return SUPABASE_LEGACY_ANON_KEY;
}
