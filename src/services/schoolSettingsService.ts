import { supabase, isSupabaseConfigured } from '@/lib/supabase';
import { kvGet, kvSetCache } from '@/lib/kvService';
import { SchoolSettings } from '@/types/database.types';

const SCHOOL_CACHE_KEY = '__school';
export const SCHOOL_SETTINGS_EVENT = 'school_settings_updated';

/** School info currently loaded from the database (empty until configured in Settings). */
export function getSchoolSettings(): Partial<SchoolSettings> {
  return kvGet<Partial<SchoolSettings>>(SCHOOL_CACHE_KEY, {});
}

function publish(settings: Partial<SchoolSettings>) {
  kvSetCache(SCHOOL_CACHE_KEY, settings);
  window.dispatchEvent(new Event(SCHOOL_SETTINGS_EVENT));
}

export async function fetchSchoolSettings(): Promise<Partial<SchoolSettings>> {
  if (!isSupabaseConfigured) return getSchoolSettings();

  try {
    const { data, error } = await supabase.from('school_settings').select('*').limit(1).maybeSingle();
    if (!error && data) {
      publish(data);
      return data;
    }
  } catch (err) {
    console.warn('Failed to fetch school settings:', err);
  }
  return getSchoolSettings();
}

export async function updateSchoolSettings(updates: Partial<SchoolSettings>): Promise<boolean> {
  if (!isSupabaseConfigured) return false;

  try {
    let { error } = await supabase
      .from('school_settings')
      .update({ ...updates, updated_at: new Date().toISOString() })
      .neq('id', '00000000-0000-0000-0000-000000000000');

    // If address_kh column is not yet added in Supabase, retry without it
    if (error && error.message.includes('address_kh')) {
      const { address_kh, ...safeUpdates } = updates;
      const retry = await supabase
        .from('school_settings')
        .update({ ...safeUpdates, updated_at: new Date().toISOString() })
        .neq('id', '00000000-0000-0000-0000-000000000000');
      error = retry.error;
    }

    if (error) {
      console.warn('Error updating school settings:', error.message);
      return false;
    }
    publish({ ...getSchoolSettings(), ...updates });
    return true;
  } catch (err) {
    console.warn('Exception updating school settings:', err);
    return false;
  }
}
