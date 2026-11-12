import { supabase, isSupabaseConfigured } from '@/lib/supabase';

export interface AcademicYearRow {
  id: string;
  year_name: string;
  is_current: boolean;
  start_date: string;
  end_date: string;
}

export interface AcademicTermRow {
  id: string;
  academic_year_id: string;
  term_number: number;
  term_name_kh: string;
  start_date: string;
  end_date: string;
}

export interface TermMonthRow {
  id: string;
  academic_term_id: string;
  month_number: number;
  month_name_kh: string;
  is_semester_exam: boolean;
  display_order?: number;
}

const DEFAULT_FALLBACK_YEAR: AcademicYearRow = {
  id: 'b0000000-0000-0000-0000-000000000001',
  year_name: '២០២៦~២០២៧',
  is_current: true,
  start_date: '2026-11-01',
  end_date: '2027-08-31',
};

let cachedActiveYear: AcademicYearRow | null = null;

/**
 * Cambodian Academic Month Order:
 * Oct(10)=1, Nov(11)=2, Dec(12)=3, Jan(1)=4, Feb(2)=5, ..., Sep(9)=12
 */
export function getAcademicMonthOrder(monthNumber: number): number {
  return ((monthNumber + 2) % 12) + 1;
}

export function sortTermMonthsChronologically<T extends { month_number: number; display_order?: number }>(
  months: T[]
): T[] {
  return [...months].sort((a, b) => {
    const orderA = a.display_order && a.display_order > 0 ? a.display_order : 0;
    const orderB = b.display_order && b.display_order > 0 ? b.display_order : 0;
    if (orderA > 0 && orderB > 0 && orderA !== orderB) {
      return orderA - orderB;
    }
    return getAcademicMonthOrder(a.month_number) - getAcademicMonthOrder(b.month_number);
  });
}

export async function fetchAcademicYears(): Promise<AcademicYearRow[]> {
  if (!isSupabaseConfigured) {
    return [DEFAULT_FALLBACK_YEAR];
  }

  try {
    const { data, error } = await supabase
      .from('academic_years')
      .select('id, year_name, is_current, start_date, end_date')
      .order('start_date', { ascending: false });

    if (error) {
      console.warn('Error fetching academic_years:', error.message);
      return [DEFAULT_FALLBACK_YEAR];
    }

    const list = data || [];
    const current = list.find((y) => y.is_current) || list[0];
    if (current) {
      cachedActiveYear = current;
    }
    return list;
  } catch (err) {
    console.warn('Exception fetching academic_years:', err);
    return [DEFAULT_FALLBACK_YEAR];
  }
}

export async function getActiveAcademicYear(forceRefresh = false): Promise<AcademicYearRow> {
  if (cachedActiveYear && !forceRefresh) {
    return cachedActiveYear;
  }
  const years = await fetchAcademicYears();
  const active = years.find((y) => y.is_current) || years[0] || DEFAULT_FALLBACK_YEAR;
  cachedActiveYear = active;
  return active;
}

export async function getActiveAcademicYearId(forceRefresh = false): Promise<string> {
  const active = await getActiveAcademicYear(forceRefresh);
  return active.id;
}

export async function createAcademicYear(input: {
  year_name: string;
  start_date: string;
  end_date: string;
  is_current?: boolean;
}): Promise<AcademicYearRow | null> {
  if (!isSupabaseConfigured) return null;

  try {
    const { data, error } = await supabase
      .from('academic_years')
      .insert({
        year_name: input.year_name,
        start_date: input.start_date,
        end_date: input.end_date,
        is_current: input.is_current || false,
      })
      .select()
      .single();

    if (error || !data) {
      console.warn('Error creating academic year:', error?.message);
      return null;
    }

    const startYearNum = parseInt(input.start_date.slice(0, 4), 10) || new Date().getFullYear();
    const nextYearNum = startYearNum + 1;

    // Auto-create 2 terms for this academic year
    const { data: createdTerms } = await supabase
      .from('academic_terms')
      .insert([
        {
          academic_year_id: data.id,
          term_number: 1,
          term_name_kh: 'ឆមាសទី ១',
          start_date: input.start_date,
          end_date: `${nextYearNum}-02-28`,
        },
        {
          academic_year_id: data.id,
          term_number: 2,
          term_name_kh: 'ឆមាសទី ២',
          start_date: `${nextYearNum}-03-01`,
          end_date: input.end_date,
        },
      ])
      .select();

    // Auto-seed default term_months for Term 1 and Term 2
    if (createdTerms && createdTerms.length > 0) {
      const term1 = createdTerms.find((t: any) => t.term_number === 1);
      const term2 = createdTerms.find((t: any) => t.term_number === 2);
      const defaultMonths: any[] = [];

      if (term1) {
        defaultMonths.push(
          { academic_term_id: term1.id, month_number: 11, month_name_kh: 'ខែវិច្ឆិកា', is_semester_exam: false, display_order: 1 },
          { academic_term_id: term1.id, month_number: 12, month_name_kh: 'ខែធ្នូ', is_semester_exam: false, display_order: 2 },
          { academic_term_id: term1.id, month_number: 1, month_name_kh: 'ខែមករា', is_semester_exam: false, display_order: 3 },
          { academic_term_id: term1.id, month_number: 2, month_name_kh: 'ខែកុម្ភៈ', is_semester_exam: true, display_order: 4 }
        );
      }
      if (term2) {
        defaultMonths.push(
          { academic_term_id: term2.id, month_number: 3, month_name_kh: 'ខែមីនា', is_semester_exam: false, display_order: 1 },
          { academic_term_id: term2.id, month_number: 4, month_name_kh: 'ខែមេសា', is_semester_exam: false, display_order: 2 },
          { academic_term_id: term2.id, month_number: 5, month_name_kh: 'ខែឧសភា', is_semester_exam: false, display_order: 3 },
          { academic_term_id: term2.id, month_number: 6, month_name_kh: 'ខែមិថុនា', is_semester_exam: false, display_order: 4 },
          { academic_term_id: term2.id, month_number: 7, month_name_kh: 'ខែកក្កដា', is_semester_exam: true, display_order: 5 }
        );
      }
      if (defaultMonths.length > 0) {
        await supabase.from('term_months').upsert(defaultMonths, {
          onConflict: 'academic_term_id,month_number',
        });
      }
    }

    // Auto-seed standard timetable periods for the new academic year
    await supabase.from('periods').upsert(
      [
        { academic_year_id: data.id, period_number: 1, start_time: '07:00:00', end_time: '08:00:00', label: 'ម៉ោងទី ១ (ព្រឹក)', session_type: 'morning' },
        { academic_year_id: data.id, period_number: 2, start_time: '08:00:00', end_time: '09:00:00', label: 'ម៉ោងទី ២ (ព្រឹក)', session_type: 'morning' },
        { academic_year_id: data.id, period_number: 3, start_time: '09:00:00', end_time: '10:00:00', label: 'ម៉ោងទី ៣ (ព្រឹក)', session_type: 'morning' },
        { academic_year_id: data.id, period_number: 4, start_time: '10:00:00', end_time: '11:00:00', label: 'ម៉ោងទី ៤ (ព្រឹក)', session_type: 'morning' },
        { academic_year_id: data.id, period_number: 1, start_time: '13:00:00', end_time: '14:00:00', label: 'ម៉ោងទី ១ (រសៀល)', session_type: 'afternoon' },
        { academic_year_id: data.id, period_number: 2, start_time: '14:00:00', end_time: '15:00:00', label: 'ម៉ោងទី ២ (រសៀល)', session_type: 'afternoon' },
        { academic_year_id: data.id, period_number: 3, start_time: '15:00:00', end_time: '16:00:00', label: 'ម៉ោងទី ៣ (រសៀល)', session_type: 'afternoon' },
        { academic_year_id: data.id, period_number: 4, start_time: '16:00:00', end_time: '17:00:00', label: 'ម៉ោងទី ៤ (រសៀល)', session_type: 'afternoon' },
      ],
      { onConflict: 'academic_year_id,session_type,period_number' }
    );

    if (input.is_current) {
      cachedActiveYear = data;
      window.dispatchEvent(new CustomEvent('academic-year-updated', { detail: data }));
    }

    return data;
  } catch (err) {
    console.warn('Exception creating academic year:', err);
    return null;
  }
}

export async function setActiveAcademicYear(yearId: string): Promise<boolean> {
  if (!isSupabaseConfigured) return true;

  try {
    // 1. Unset all other academic years
    await supabase.from('academic_years').update({ is_current: false }).neq('id', yearId);
    // 2. Set target academic year as current
    const { data, error } = await supabase
      .from('academic_years')
      .update({ is_current: true, updated_at: new Date().toISOString() })
      .eq('id', yearId)
      .select()
      .single();

    if (error) {
      console.warn('Error setting active year:', error.message);
      return false;
    }

    if (data) {
      cachedActiveYear = data;
    } else {
      await getActiveAcademicYear(true);
    }

    // Notify all mounted components/pages that the active academic year changed
    window.dispatchEvent(
      new CustomEvent('academic-year-updated', { detail: cachedActiveYear })
    );

    return true;
  } catch (err) {
    console.warn('Exception setting active year:', err);
    return false;
  }
}

export async function fetchAcademicTerms(yearId?: string): Promise<AcademicTermRow[]> {
  if (!isSupabaseConfigured) return [];

  try {
    const targetYearId = yearId || (await getActiveAcademicYearId());
    const { data, error } = await supabase
      .from('academic_terms')
      .select('*')
      .eq('academic_year_id', targetYearId)
      .order('term_number', { ascending: true });

    if (error) {
      console.warn('Error fetching academic_terms:', error.message);
      return [];
    }
    return data || [];
  } catch (err) {
    console.warn('Exception fetching academic_terms:', err);
    return [];
  }
}

export async function fetchAllTermMonths(termIds: string[]): Promise<TermMonthRow[]> {
  if (!isSupabaseConfigured || termIds.length === 0) return [];

  try {
    const { data, error } = await supabase
      .from('term_months')
      .select('id, academic_term_id, month_number, month_name_kh, is_semester_exam, display_order')
      .in('academic_term_id', termIds)
      .order('display_order', { ascending: true });

    if (error) {
      console.warn('Error fetching term_months:', error.message);
      return [];
    }
    return sortTermMonthsChronologically(data || []);
  } catch (err) {
    console.warn('Exception fetching term_months:', err);
    return [];
  }
}

export async function saveSemesterMonthsConfig(
  termId: string,
  months: { month_number: number; month_name_kh: string; is_semester_exam: boolean }[]
): Promise<boolean> {
  if (!isSupabaseConfigured) return true;

  try {
    // 1. Sort months in proper Cambodian academic calendar order (Oct=10 -> Nov=11 -> Dec=12 -> Jan=1 -> Feb=2 ...)
    const sorted = sortTermMonthsChronologically(months);
    const keepMonthNumbers = sorted.map((m) => m.month_number);

    // 2. Delete only months that were removed from this semester (preserving existing IDs & scores for kept months)
    const { data: existingRows } = await supabase
      .from('term_months')
      .select('id, month_number')
      .eq('academic_term_id', termId);

    const toDeleteIds = (existingRows || [])
      .filter((r: any) => !keepMonthNumbers.includes(r.month_number))
      .map((r: any) => r.id);

    if (toDeleteIds.length > 0) {
      await supabase.from('term_months').delete().in('id', toDeleteIds);
    }

    // 3. Upsert months with explicit 1-based display_order
    const upsertPayload = sorted.map((m, idx) => ({
      academic_term_id: termId,
      month_number: m.month_number,
      month_name_kh: m.month_name_kh,
      is_semester_exam: m.is_semester_exam,
      display_order: idx + 1,
    }));

    const { error } = await supabase
      .from('term_months')
      .upsert(upsertPayload, { onConflict: 'academic_term_id,month_number' });

    if (error) {
      console.warn('Error saving semester months:', error.message);
      return false;
    }

    window.dispatchEvent(new CustomEvent('academic-year-updated'));
    return true;
  } catch (err) {
    console.warn('Exception saving semester months:', err);
    return false;
  }
}
