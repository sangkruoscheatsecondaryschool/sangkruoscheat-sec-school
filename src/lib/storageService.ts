import { supabase, isSupabaseConfigured } from '@/lib/supabase';
import { kvGet, kvSetCache } from '@/lib/kvService';

export const SCHOOL_ASSETS_BUCKET = 'school-assets';
const LOGO_CACHE_KEY = '__logo_url';
const LOGO_EVENT = 'school_logo_updated';

export interface UploadLogoResult {
  success: boolean;
  url: string | null;
  error?: string;
}

/** Current school logo (in-memory copy of `school_settings.logo_url`). */
export function getCachedSchoolLogo(): string | null {
  return kvGet<string | null>(LOGO_CACHE_KEY, null);
}

/** 'supabase' when stored in Supabase Storage, otherwise an external 'url'. */
export function getLogoSource(url: string | null): 'supabase' | 'url' {
  return url && url.includes(`/storage/v1/object/public/${SCHOOL_ASSETS_BUCKET}/`) ? 'supabase' : 'url';
}

function publishLogo(url: string | null) {
  kvSetCache(LOGO_CACHE_KEY, url);
  window.dispatchEvent(new Event(LOGO_EVENT));
}

async function persistLogoUrl(url: string | null): Promise<string | null> {
  const { error } = await supabase
    .from('school_settings')
    .update({ logo_url: url, updated_at: new Date().toISOString() })
    .neq('id', '00000000-0000-0000-0000-000000000000');
  return error ? error.message : null;
}

export const SCHOOL_LOGO_EVENT = LOGO_EVENT;

/** Upload school logo to Supabase Storage and save its public URL in `school_settings`. */
export async function uploadSchoolLogo(file: File): Promise<UploadLogoResult> {
  if (file.size > 5 * 1024 * 1024) {
    return { success: false, url: null, error: 'ទំហំរូបភាពធំពេក! សូមជ្រើសរើសរូបភាពក្រោម 5MB' };
  }
  if (!isSupabaseConfigured) {
    return { success: false, url: null, error: 'ប្រព័ន្ធមិនទាន់ត្រូវបានកំណត់រចនាសម្ព័ន្ធ' };
  }

  const fileExt = file.name.split('.').pop()?.toLowerCase() || 'png';
  const filePath = `logos/school-logo-${Date.now()}.${fileExt}`;

  const { error: uploadError } = await supabase.storage
    .from(SCHOOL_ASSETS_BUCKET)
    .upload(filePath, file, { cacheControl: '3600', upsert: true, contentType: file.type });
  if (uploadError) {
    return { success: false, url: null, error: `Upload មិនបានជោគជ័យ: ${uploadError.message}` };
  }

  const { data } = supabase.storage.from(SCHOOL_ASSETS_BUCKET).getPublicUrl(filePath);
  const dbError = await persistLogoUrl(data.publicUrl);
  if (dbError) {
    return { success: false, url: null, error: `រក្សាទុកក្នុង Database មិនបាន: ${dbError}` };
  }
  publishLogo(data.publicUrl);
  return { success: true, url: data.publicUrl };
}

/** Save an external web link as the logo. */
export async function saveSchoolLogoUrl(url: string): Promise<boolean> {
  const trimmed = url.trim();
  if (!trimmed || !isSupabaseConfigured) return false;
  if (await persistLogoUrl(trimmed)) return false;
  publishLogo(trimmed);
  return true;
}

/** Remove the logo and revert to the default icon. */
export async function removeSchoolLogo(): Promise<boolean> {
  if (!isSupabaseConfigured) return false;
  if (await persistLogoUrl(null)) return false;
  publishLogo(null);
  return true;
}

/** Fetch the latest logo from Supabase `school_settings`. */
export async function fetchSchoolLogoFromCloud(): Promise<string | null> {
  if (!isSupabaseConfigured) return null;
  try {
    const { data, error } = await supabase.from('school_settings').select('logo_url').limit(1).maybeSingle();
    if (!error) {
      const url = data?.logo_url ?? null;
      if (url !== getCachedSchoolLogo()) publishLogo(url);
      return url;
    }
  } catch (err) {
    console.warn('Error fetching school logo from cloud:', err);
  }
  return getCachedSchoolLogo();
}
