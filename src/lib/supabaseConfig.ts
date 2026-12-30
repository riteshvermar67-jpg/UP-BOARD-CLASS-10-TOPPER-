/**
 * Single source of truth for Supabase project URL and legacy anon JWT key.
 * All client and server callers connect strictly to this single project so
 * stale environment variables cannot cause a URL/key mismatch.
 *
 * NOTE: Contains ONLY the public client `anon` role key — never place
 * `service_role` or `sb_secret_*` keys here.
 */
export const SUPABASE_PROJECT_URL = 'https://jzpjjzfjhmkydjdbxgtk.supabase.co';

export const SUPABASE_PROJECT_REF = new URL(SUPABASE_PROJECT_URL).hostname.split('.')[0];

export const SUPABASE_LEGACY_ANON_KEY =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imp6cGpqemZqaG1reWRqZGJ4Z3RrIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTc2OTQwNDgsImV4cCI6MjExMzI3MDA0OH0.5KGmSli7UyZpzKftdFa84BS7_46qrzYOfFBPRq6ig_Y';

export function resolvePublicSupabaseUrl(): string {
  return SUPABASE_PROJECT_URL;
}

export function resolvePublicSupabaseKey(): string {
  return SUPABASE_LEGACY_ANON_KEY;
}
