import { createClient, type SupabaseClient } from '@supabase/supabase-js';

export interface SupabaseConfigStatus {
  configured: boolean;
  source: 'vite-env' | 'runtime-api' | 'none';
  urlSet: boolean;
  urlValid: boolean;
  publishableKeySet: boolean;
  publishableKeySafe: boolean;
  reason?: string;
}

const readEnv = (key: string): string => {
  const val = (import.meta.env as Record<string, unknown>)[key];
  return typeof val === 'string' ? val.trim() : '';
};

const envSupabaseUrl = readEnv('VITE_SUPABASE_URL');
const envPublishableKey =
  readEnv('VITE_SUPABASE_ANON_KEY') || readEnv('VITE_SUPABASE_PUBLISHABLE_KEY');

function validateSupabaseUrl(url: string): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' && parsed.hostname.length > 0;
  } catch {
    return false;
  }
}

function isSafePublishableKey(key: string): boolean {
  if (!key || key.length < 16) return false;
  // Block any accidental privileged Supabase secret / service_role key in browser code.
  const lowered = key.toLowerCase();
  if (lowered.startsWith('sb_secret_') || lowered.includes('service_role')) {
    return false;
  }
  return true;
}

function createSafeSupabaseClient(url: string, key: string): SupabaseClient {
  return createClient(url, key, {
    auth: {
      // Keep Firebase Authentication as the sole auth provider — do not take over browser auth sessions.
      autoRefreshToken: false,
      persistSession: false,
      detectSessionInUrl: false,
    },
  });
}

function buildStatus(
  url: string,
  key: string,
  source: 'vite-env' | 'runtime-api' | 'none'
): SupabaseConfigStatus {
  const urlSet = Boolean(url);
  const urlValid = validateSupabaseUrl(url);
  const publishableKeySet = Boolean(key);
  const publishableKeySafe = isSafePublishableKey(key);

  if (!urlSet || !publishableKeySet) {
    return {
      configured: false,
      source: 'none',
      urlSet,
      urlValid,
      publishableKeySet,
      publishableKeySafe,
      reason:
        'VITE_SUPABASE_URL and/or VITE_SUPABASE_ANON_KEY (or VITE_SUPABASE_PUBLISHABLE_KEY) are not configured.',
    };
  }
  if (!urlValid) {
    return {
      configured: false,
      source: 'none',
      urlSet,
      urlValid,
      publishableKeySet,
      publishableKeySafe,
      reason: 'VITE_SUPABASE_URL must be a valid HTTPS Supabase project URL.',
    };
  }
  if (!publishableKeySafe) {
    return {
      configured: false,
      source: 'none',
      urlSet,
      urlValid,
      publishableKeySet,
      publishableKeySafe,
      reason:
        'Blocked unsafe key in VITE_SUPABASE_ANON_KEY / VITE_SUPABASE_PUBLISHABLE_KEY. Only use a public Anon / Publishable key.',
    };
  }
  return {
    configured: true,
    source,
    urlSet: true,
    urlValid: true,
    publishableKeySet: true,
    publishableKeySafe: true,
  };
}

let activeStatus: SupabaseConfigStatus = buildStatus(
  envSupabaseUrl,
  envPublishableKey,
  envSupabaseUrl && envPublishableKey ? 'vite-env' : 'none'
);

export let supabase: SupabaseClient | null = activeStatus.configured
  ? createSafeSupabaseClient(envSupabaseUrl, envPublishableKey)
  : null;

export let isSupabaseConfigured: boolean = activeStatus.configured;

export function getSupabaseConfigStatus(): SupabaseConfigStatus {
  return { ...activeStatus };
}

let runtimeLoadPromise: Promise<SupabaseClient | null> | null = null;

/**
 * Resolves the Supabase client from build-time VITE_* env vars first,
 * falling back to the safe server runtime endpoint (/api/supabase/public-config)
 * so server runtime environment secrets work even without a rebuild.
 */
export async function ensureSupabaseClient(): Promise<SupabaseClient | null> {
  if (supabase) return supabase;
  if (typeof window === 'undefined') return null;
  if (runtimeLoadPromise) return runtimeLoadPromise;

  runtimeLoadPromise = (async () => {
    try {
      const resp = await fetch('/api/supabase/public-config', {
        credentials: 'same-origin',
        cache: 'no-store',
      });
      if (!resp.ok) return null;
      const data = (await resp.json()) as {
        configured?: boolean;
        url?: string;
        publishableKey?: string;
      };
      if (!data.configured || !data.url || !data.publishableKey) {
        return null;
      }
      const nextStatus = buildStatus(data.url, data.publishableKey, 'runtime-api');
      if (!nextStatus.configured) {
        console.warn('[Supabase]', nextStatus.reason);
        return null;
      }
      activeStatus = nextStatus;
      isSupabaseConfigured = true;
      supabase = createSafeSupabaseClient(data.url, data.publishableKey);
      return supabase;
    } catch {
      return null;
    } finally {
      runtimeLoadPromise = null;
    }
  })();

  return runtimeLoadPromise;
}

export async function testSupabaseConnection(): Promise<{
  ok: boolean;
  configured: boolean;
  source: SupabaseConfigStatus['source'];
  subjectsCount?: number;
  error?: string;
}> {
  const client = await ensureSupabaseClient();
  if (!client) {
    return {
      ok: false,
      configured: false,
      source: activeStatus.source,
      error: activeStatus.reason || 'Supabase is not configured.',
    };
  }
  try {
    const { count, error } = await client
      .from('subjects')
      .select('id', { count: 'exact', head: true });
    if (error) {
      return {
        ok: false,
        configured: true,
        source: activeStatus.source,
        error: error.message,
      };
    }
    return {
      ok: true,
      configured: true,
      source: activeStatus.source,
      subjectsCount: count ?? 0,
    };
  } catch (err) {
    return {
      ok: false,
      configured: true,
      source: activeStatus.source,
      error: err instanceof Error ? err.message : 'Connection failed.',
    };
  }
}
