import { supabase, isSupabaseConfigured } from '@/lib/supabase';

/**
 * Cloud key/value config store backed by the Supabase `app_kv` table.
 * All values are preloaded once at startup (see `preloadCloudConfig`) into an
 * in-memory cache, so synchronous readers keep working while every write is
 * persisted to Supabase. Nothing is stored in localStorage.
 */
const cache = new Map<string, unknown>();
let preloaded = false;

export async function preloadCloudConfig(): Promise<void> {
  if (preloaded || !isSupabaseConfigured) return;
  try {
    const { data, error } = await supabase.from('app_kv').select('key, value');
    if (!error && data) {
      data.forEach((row) => cache.set(row.key, row.value));
    }
    const { data: settings } = await supabase.from('school_settings').select('*').limit(1).maybeSingle();
    cache.set('__school', settings ?? {});
    cache.set('__logo_url', settings?.logo_url ?? null);
  } catch (err) {
    console.warn('Could not preload cloud config:', err);
  } finally {
    preloaded = true;
  }
}

export function kvGet<T>(key: string, fallback: T): T {
  return cache.has(key) ? (cache.get(key) as T) : fallback;
}

export function kvSetCache(key: string, value: unknown): void {
  cache.set(key, value);
}

export async function kvSet(key: string, value: unknown): Promise<boolean> {
  cache.set(key, value);
  if (!isSupabaseConfigured) return false;
  const { error } = await supabase
    .from('app_kv')
    .upsert({ key, value, updated_at: new Date().toISOString() }, { onConflict: 'key' });
  if (error) {
    console.warn(`Failed to save "${key}" to Supabase:`, error.message);
    return false;
  }
  return true;
}
