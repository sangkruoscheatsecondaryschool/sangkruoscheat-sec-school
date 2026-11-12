import { supabase } from '@/lib/supabase';
import { CAMBODIAN_PROVINCES, globalAddressTextCache } from '@/data/cambodianAddresses';

export interface AdminAddressItem {
  code: string;
  name_kh: string;
  name_en?: string;
  type: 'province' | 'district' | 'commune' | 'village';
  parent_code?: string | null;
}

// In-memory cache to guarantee ultra-fast cascading dropdowns
const provinceCache: AdminAddressItem[] = [];
const districtCache = new Map<string, AdminAddressItem[]>();
const communeCache = new Map<string, AdminAddressItem[]>();
const villageCache = new Map<string, AdminAddressItem[]>();
const addressNameCache = new Map<string, AdminAddressItem>();

/**
 * Fetch all 25 Cambodian provinces/capital from Supabase
 */
export async function fetchProvinces(): Promise<AdminAddressItem[]> {
  if (provinceCache.length > 0) {
    return provinceCache;
  }

  try {
    const { data, error } = await supabase
      .from('administrative_addresses')
      .select('code, name_kh, name_en, type, parent_code')
      .eq('type', 'province');

    if (error || !data || data.length === 0) {
      console.warn('Using fallback provinces:', error?.message);
      return CAMBODIAN_PROVINCES.map((p) => ({
        code: p.code,
        name_kh: p.nameKh,
        name_en: p.nameEn,
        type: 'province',
        parent_code: null,
      }));
    }

    // Sort numerically by NIS code
    const sorted = (data as AdminAddressItem[]).sort((a, b) => {
      const numA = parseInt(a.code, 10) || 0;
      const numB = parseInt(b.code, 10) || 0;
      return numA - numB;
    });

    provinceCache.push(...sorted);
    for (const item of sorted) {
      addressNameCache.set(item.code, item);
      addressNameCache.set(item.code.padStart(2, '0'), item);
    }

    return provinceCache;
  } catch (err) {
    console.error('Failed to fetch provinces:', err);
    return CAMBODIAN_PROVINCES.map((p) => ({
      code: p.code,
      name_kh: p.nameKh,
      name_en: p.nameEn,
      type: 'province',
      parent_code: null,
    }));
  }
}

/**
 * Fetch districts for a province code
 */
export async function fetchDistricts(provinceCode: string): Promise<AdminAddressItem[]> {
  if (!provinceCode) return [];
  const normalizedP = provinceCode.padStart(2, '0');
  const cacheKey = normalizedP;

  if (districtCache.has(cacheKey)) {
    return districtCache.get(cacheKey)!;
  }

  try {
    const validParents = [
      provinceCode,
      normalizedP,
      String(parseInt(provinceCode, 10) || provinceCode),
    ];

    const { data, error } = await supabase
      .from('administrative_addresses')
      .select('code, name_kh, name_en, type, parent_code')
      .eq('type', 'district')
      .in('parent_code', validParents)
      .order('code', { ascending: true });

    if (error || !data) {
      console.warn('Error fetching districts:', error?.message);
      return [];
    }

    const items = data as AdminAddressItem[];
    districtCache.set(cacheKey, items);
    for (const item of items) {
      addressNameCache.set(item.code, item);
    }
    return items;
  } catch (err) {
    console.error('Failed to fetch districts:', err);
    return [];
  }
}

/**
 * Fetch communes for a district code
 */
export async function fetchCommunes(districtCode: string): Promise<AdminAddressItem[]> {
  if (!districtCode) return [];
  if (communeCache.has(districtCode)) {
    return communeCache.get(districtCode)!;
  }

  try {
    const { data, error } = await supabase
      .from('administrative_addresses')
      .select('code, name_kh, name_en, type, parent_code')
      .eq('type', 'commune')
      .eq('parent_code', districtCode)
      .order('code', { ascending: true });

    if (error || !data) {
      console.warn('Error fetching communes:', error?.message);
      return [];
    }

    const items = data as AdminAddressItem[];
    communeCache.set(districtCode, items);
    for (const item of items) {
      addressNameCache.set(item.code, item);
    }
    return items;
  } catch (err) {
    console.error('Failed to fetch communes:', err);
    return [];
  }
}

/**
 * Fetch villages for a commune code
 */
export async function fetchVillages(communeCode: string): Promise<AdminAddressItem[]> {
  if (!communeCode) return [];
  if (villageCache.has(communeCode)) {
    return villageCache.get(communeCode)!;
  }

  try {
    const { data, error } = await supabase
      .from('administrative_addresses')
      .select('code, name_kh, name_en, type, parent_code')
      .eq('type', 'village')
      .eq('parent_code', communeCode)
      .order('code', { ascending: true });

    if (error || !data) {
      console.warn('Error fetching villages:', error?.message);
      return [];
    }

    const items = data as AdminAddressItem[];
    villageCache.set(communeCode, items);
    for (const item of items) {
      addressNameCache.set(item.code, item);
    }
    return items;
  } catch (err) {
    console.error('Failed to fetch villages:', err);
    return [];
  }
}

/**
 * Helper to format administrative unit with its natural Cambodian prefix
 */
export function formatKhmerUnit(item: AdminAddressItem, provinceCode?: string): string {
  const name = item.name_kh.trim();

  if (item.type === 'province') {
    const isPhnomPenh = item.code === '12' || item.code === '12' || name.includes('ភ្នំពេញ');
    if (isPhnomPenh) return name.startsWith('រាជធានី') ? name : `រាជធានី${name}`;
    return name.startsWith('ខេត្ត') ? name : `ខេត្ត${name}`;
  }

  if (item.type === 'district') {
    const isPhnomPenh = (provinceCode && (provinceCode === '12' || provinceCode.padStart(2, '0') === '12')) || item.code.startsWith('12');
    if (isPhnomPenh) return name.startsWith('ខណ្ឌ') ? name : `ខណ្ឌ${name}`;
    if (name.startsWith('ក្រុង') || name.startsWith('ស្រុក') || name.startsWith('ខណ្ឌ')) return name;
    return `ស្រុក${name}`;
  }

  if (item.type === 'commune') {
    const isPhnomPenh = (provinceCode && (provinceCode === '12' || provinceCode.padStart(2, '0') === '12')) || item.code.startsWith('12');
    if (isPhnomPenh) return name.startsWith('សង្កាត់') ? name : `សង្កាត់${name}`;
    if (name.startsWith('សង្កាត់') || name.startsWith('ឃុំ')) return name;
    return `ឃុំ${name}`;
  }

  if (item.type === 'village') {
    if (name.startsWith('ភូមិ')) return name;
    return `ភូមិ${name}`;
  }

  return name;
}

/**
 * Lookup single item by code (with cache)
 */
export async function lookupAddressItem(code: string): Promise<AdminAddressItem | null> {
  if (!code) return null;
  if (addressNameCache.has(code)) {
    return addressNameCache.get(code)!;
  }

  try {
    const { data } = await supabase
      .from('administrative_addresses')
      .select('code, name_kh, name_en, type, parent_code')
      .eq('code', code)
      .maybeSingle();

    if (data) {
      const item = data as AdminAddressItem;
      addressNameCache.set(code, item);
      return item;
    }
  } catch (err) {
    console.warn('Address lookup error:', err);
  }
  return null;
}

/**
 * Resolve a full Cambodian address text (e.g. "ភូមិ ១, សង្កាត់ផ្សារចាស់, ខណ្ឌដូនពេញ, រាជធានីភ្នំពេញ")
 */
export async function resolveAddressFromDb(code: string | null | undefined): Promise<string> {
  if (!code) return '';

  const clean = code.trim();
  if (globalAddressTextCache.has(clean)) {
    return globalAddressTextCache.get(clean)!;
  }

  const provCode = clean.slice(0, 2);
  const distCode = clean.length >= 4 ? clean.slice(0, 4) : '';
  const commCode = clean.length >= 6 ? clean.slice(0, 6) : '';
  const villCode = clean.length >= 8 ? clean.slice(0, 8) : '';

  const parts: string[] = [];

  // 1. Village
  if (villCode) {
    const vill = await lookupAddressItem(villCode);
    if (vill) {
      parts.push(formatKhmerUnit(vill, provCode));
    }
  }

  // 2. Commune
  if (commCode) {
    const comm = await lookupAddressItem(commCode);
    if (comm) {
      parts.push(formatKhmerUnit(comm, provCode));
    }
  }

  // 3. District
  if (distCode) {
    const dist = await lookupAddressItem(distCode);
    if (dist) {
      parts.push(formatKhmerUnit(dist, provCode));
    }
  }

  // 4. Province
  if (provCode) {
    let prov = await lookupAddressItem(provCode);
    if (!prov) {
      prov = await lookupAddressItem(String(parseInt(provCode, 10)));
    }
    if (prov) {
      parts.push(formatKhmerUnit(prov, provCode));
    } else {
      const staticProv = CAMBODIAN_PROVINCES.find(
        (p) => p.code === provCode || p.code === provCode.padStart(2, '0')
      );
      if (staticProv) parts.push(staticProv.nameKh);
    }
  }

  const fullText = parts.length > 0 ? parts.join(', ') : code;
  globalAddressTextCache.set(clean, fullText);
  return fullText;
}

/**
 * Fast batch resolver for multiple address codes.
 * Executes a single batched query to Supabase, populates the caches, and returns a key-value map.
 */
export async function batchResolveAddresses(
  rawCodes: (string | null | undefined)[]
): Promise<Record<string, string>> {
  const codes = Array.from(
    new Set(rawCodes.map((c) => (c ? String(c).trim() : '')).filter(Boolean))
  );

  if (codes.length === 0) return {};

  const missingCodes: string[] = [];
  const results: Record<string, string> = {};

  for (const code of codes) {
    if (globalAddressTextCache.has(code)) {
      results[code] = globalAddressTextCache.get(code)!;
    } else {
      missingCodes.push(code);
    }
  }

  if (missingCodes.length === 0) {
    return results;
  }

  const lookupCodes = new Set<string>();
  for (const c of missingCodes) {
    const prov = c.slice(0, 2);
    lookupCodes.add(prov);
    lookupCodes.add(String(parseInt(prov, 10)));
    if (c.length >= 4) lookupCodes.add(c.slice(0, 4));
    if (c.length >= 6) lookupCodes.add(c.slice(0, 6));
    if (c.length >= 8) lookupCodes.add(c.slice(0, 8));
  }

  try {
    const { data } = await supabase
      .from('administrative_addresses')
      .select('code, name_kh, name_en, type, parent_code')
      .in('code', Array.from(lookupCodes));

    if (data && data.length > 0) {
      for (const item of data as AdminAddressItem[]) {
        addressNameCache.set(item.code, item);
        if (item.type === 'province') {
          addressNameCache.set(item.code.padStart(2, '0'), item);
          addressNameCache.set(String(parseInt(item.code, 10)), item);
        }
      }
    }
  } catch (err) {
    console.warn('Error batch loading administrative addresses:', err);
  }

  for (const code of missingCodes) {
    const provCode = code.slice(0, 2);
    const distCode = code.length >= 4 ? code.slice(0, 4) : '';
    const commCode = code.length >= 6 ? code.slice(0, 6) : '';
    const villCode = code.length >= 8 ? code.slice(0, 8) : '';

    const parts: string[] = [];

    // 1. Village
    if (villCode) {
      const vill = addressNameCache.get(villCode);
      if (vill) parts.push(formatKhmerUnit(vill, provCode));
    }

    // 2. Commune
    if (commCode) {
      const comm = addressNameCache.get(commCode);
      if (comm) parts.push(formatKhmerUnit(comm, provCode));
    }

    // 3. District
    if (distCode) {
      const dist = addressNameCache.get(distCode);
      if (dist) parts.push(formatKhmerUnit(dist, provCode));
    }

    // 4. Province
    if (provCode) {
      const prov =
        addressNameCache.get(provCode) ||
        addressNameCache.get(String(parseInt(provCode, 10))) ||
        addressNameCache.get(provCode.padStart(2, '0'));
      if (prov) {
        parts.push(formatKhmerUnit(prov, provCode));
      } else {
        const staticProv = CAMBODIAN_PROVINCES.find(
          (p) => p.code === provCode || p.code === provCode.padStart(2, '0')
        );
        if (staticProv) parts.push(staticProv.nameKh);
      }
    }

    const fullText = parts.length > 0 ? parts.join(', ') : code;
    globalAddressTextCache.set(code, fullText);
    results[code] = fullText;
  }

  return results;
}
