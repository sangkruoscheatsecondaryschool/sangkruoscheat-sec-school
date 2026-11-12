import { supabase, isSupabaseConfigured } from '@/lib/supabase';
import { getActiveAcademicYearId } from '@/services/calendarService';

export interface PeriodItem {
  id: string;
  academic_year_id?: string;
  period_number: number;
  start_time: string;
  end_time: string;
  label: string;
  session_type: 'morning' | 'afternoon';
}

export interface TimetableEntryItem {
  id: string;
  academic_year_id: string;
  class_id: string;
  class_name?: string;
  day_of_week: number;
  period_id: string;
  period_number?: number;
  session_type?: 'morning' | 'afternoon';
  subject_id: string;
  teacher_id: string;
  subject_name?: string;
  subject_code?: string;
  teacher_name?: string;
}

export interface SaveTimetableEntryInput {
  academic_year_id?: string;
  class_id: string;
  day_of_week: number;
  period_id: string;
  subject_id: string;
  teacher_id: string;
}

export async function fetchPeriods(academicYearId?: string): Promise<PeriodItem[]> {
  if (!isSupabaseConfigured) {
    return [];
  }
  try {
    const targetYearId = academicYearId || (await getActiveAcademicYearId());

    let { data, error } = await supabase
      .from('periods')
      .select('id, academic_year_id, period_number, start_time, end_time, label, session_type')
      .eq('academic_year_id', targetYearId)
      .order('session_type', { ascending: false })
      .order('period_number', { ascending: true });

    if (error) {
      console.warn('Error fetching periods:', error.message);
      return [];
    }

    // If this academic year has no periods yet, auto-seed standard 4 morning + 4 afternoon periods
    if (!data || data.length === 0) {
      const defaultPeriods = [
        { academic_year_id: targetYearId, period_number: 1, start_time: '07:00:00', end_time: '08:00:00', label: 'ម៉ោងទី ១ (ព្រឹក)', session_type: 'morning' },
        { academic_year_id: targetYearId, period_number: 2, start_time: '08:00:00', end_time: '09:00:00', label: 'ម៉ោងទី ២ (ព្រឹក)', session_type: 'morning' },
        { academic_year_id: targetYearId, period_number: 3, start_time: '09:00:00', end_time: '10:00:00', label: 'ម៉ោងទី ៣ (ព្រឹក)', session_type: 'morning' },
        { academic_year_id: targetYearId, period_number: 4, start_time: '10:00:00', end_time: '11:00:00', label: 'ម៉ោងទី ៤ (ព្រឹក)', session_type: 'morning' },
        { academic_year_id: targetYearId, period_number: 1, start_time: '13:00:00', end_time: '14:00:00', label: 'ម៉ោងទី ១ (រសៀល)', session_type: 'afternoon' },
        { academic_year_id: targetYearId, period_number: 2, start_time: '14:00:00', end_time: '15:00:00', label: 'ម៉ោងទី ២ (រសៀល)', session_type: 'afternoon' },
        { academic_year_id: targetYearId, period_number: 3, start_time: '15:00:00', end_time: '16:00:00', label: 'ម៉ោងទី ៣ (រសៀល)', session_type: 'afternoon' },
        { academic_year_id: targetYearId, period_number: 4, start_time: '16:00:00', end_time: '17:00:00', label: 'ម៉ោងទី ៤ (រសៀល)', session_type: 'afternoon' },
      ];
      const { data: seeded } = await supabase
        .from('periods')
        .upsert(defaultPeriods, { onConflict: 'academic_year_id,session_type,period_number' })
        .select('id, academic_year_id, period_number, start_time, end_time, label, session_type');

      if (seeded && seeded.length > 0) {
        data = seeded;
      }
    }

    const morning = (data || [])
      .filter((p) => p.session_type === 'morning')
      .sort((a, b) => a.period_number - b.period_number);
    const afternoon = (data || [])
      .filter((p) => p.session_type === 'afternoon')
      .sort((a, b) => a.period_number - b.period_number);
    return [...morning, ...afternoon];
  } catch (err) {
    console.warn('Exception fetching periods:', err);
    return [];
  }
}

export async function fetchTimetableEntries(
  classId: string,
  academicYearId?: string
): Promise<TimetableEntryItem[]> {
  if (!isSupabaseConfigured || !classId) {
    return [];
  }

  try {
    const targetYearId = academicYearId || (await getActiveAcademicYearId());

    const { data, error } = await supabase
      .from('timetable_entries')
      .select(`
        id,
        academic_year_id,
        class_id,
        day_of_week,
        period_id,
        subject_id,
        teacher_id,
        subject:subjects(subject_name, code),
        teacher:profiles!timetable_entries_teacher_id_fkey(full_name_kh),
        period:periods(period_number, session_type)
      `)
      .eq('class_id', classId)
      .eq('academic_year_id', targetYearId);

    if (error) {
      console.warn('Error fetching timetable entries:', error.message);
      return [];
    }

    return (data || []).map((row: any) => ({
      id: row.id,
      academic_year_id: row.academic_year_id,
      class_id: row.class_id,
      day_of_week: row.day_of_week,
      period_id: row.period_id,
      period_number: row.period?.period_number,
      session_type: row.period?.session_type,
      subject_id: row.subject_id,
      teacher_id: row.teacher_id,
      subject_name: row.subject?.subject_name,
      subject_code: row.subject?.code,
      teacher_name: row.teacher?.full_name_kh,
    }));
  } catch (err) {
    console.warn('Exception fetching timetable entries:', err);
    return [];
  }
}

export async function fetchAllTimetableEntriesForYear(
  academicYearId?: string
): Promise<TimetableEntryItem[]> {
  if (!isSupabaseConfigured) {
    return [];
  }

  try {
    const targetYearId = academicYearId || (await getActiveAcademicYearId());

    const { data, error } = await supabase
      .from('timetable_entries')
      .select(`
        id,
        academic_year_id,
        class_id,
        day_of_week,
        period_id,
        subject_id,
        teacher_id,
        class:classes(class_name),
        subject:subjects(subject_name, code),
        teacher:profiles!timetable_entries_teacher_id_fkey(full_name_kh),
        period:periods(period_number, session_type)
      `)
      .eq('academic_year_id', targetYearId);

    if (error) {
      console.warn('Error fetching all timetable entries:', error.message);
      return [];
    }

    return (data || []).map((row: any) => ({
      id: row.id,
      academic_year_id: row.academic_year_id,
      class_id: row.class_id,
      class_name: row.class?.class_name,
      day_of_week: row.day_of_week,
      period_id: row.period_id,
      period_number: row.period?.period_number,
      session_type: row.period?.session_type,
      subject_id: row.subject_id,
      teacher_id: row.teacher_id,
      subject_name: row.subject?.subject_name,
      subject_code: row.subject?.code,
      teacher_name: row.teacher?.full_name_kh,
    }));
  } catch (err) {
    console.warn('Exception fetching all timetable entries:', err);
    return [];
  }
}

export async function saveTimetableEntry(
  input: SaveTimetableEntryInput
): Promise<{ success: boolean; error?: string }> {
  if (!isSupabaseConfigured) {
    return { success: true };
  }

  try {
    const targetYearId = input.academic_year_id || (await getActiveAcademicYearId());

    // 1. Check if this teacher is already scheduled in ANOTHER class at the same day & period
    const { data: conflictRows } = await supabase
      .from('timetable_entries')
      .select('id, class_id, class:classes(class_name)')
      .eq('academic_year_id', targetYearId)
      .eq('day_of_week', input.day_of_week)
      .eq('period_id', input.period_id)
      .eq('teacher_id', input.teacher_id)
      .neq('class_id', input.class_id)
      .limit(1);

    if (conflictRows && conflictRows.length > 0) {
      const conflictClassName = (conflictRows[0] as any)?.class?.class_name || 'ថ្នាក់ផ្សេង';
      return {
        success: false,
        error: `មិនអាចរក្សាទុកបានទេ! គ្រូបង្រៀនរូបនេះជាប់ម៉ោងបង្រៀននៅថ្នាក់ ${conflictClassName} ក្នុងថ្ងៃ និងម៉ោងដូចគ្នា។`,
      };
    }

    // 2. Check if an entry already exists for this class slot
    const { data: existing } = await supabase
      .from('timetable_entries')
      .select('id')
      .eq('class_id', input.class_id)
      .eq('day_of_week', input.day_of_week)
      .eq('period_id', input.period_id)
      .maybeSingle();

    if (existing?.id) {
      const { error } = await supabase
        .from('timetable_entries')
        .update({
          academic_year_id: targetYearId,
          subject_id: input.subject_id,
          teacher_id: input.teacher_id,
        })
        .eq('id', existing.id);

      if (error) {
        return { success: false, error: error.message };
      }
    } else {
      const { error } = await supabase.from('timetable_entries').insert({
        academic_year_id: targetYearId,
        class_id: input.class_id,
        day_of_week: input.day_of_week,
        period_id: input.period_id,
        subject_id: input.subject_id,
        teacher_id: input.teacher_id,
      });

      if (error) {
        return { success: false, error: error.message };
      }
    }

    return { success: true };
  } catch (err: any) {
    return { success: false, error: err?.message || 'កំហុសបច្ចេកទេស' };
  }
}

export async function deleteTimetableEntry(
  classId: string,
  dayOfWeek: number,
  periodId: string
): Promise<boolean> {
  if (!isSupabaseConfigured) {
    return true;
  }

  try {
    const { error } = await supabase
      .from('timetable_entries')
      .delete()
      .eq('class_id', classId)
      .eq('day_of_week', dayOfWeek)
      .eq('period_id', periodId);

    if (error) {
      console.warn('Error deleting timetable entry:', error.message);
      return false;
    }
    return true;
  } catch (err) {
    console.warn('Exception deleting timetable entry:', err);
    return false;
  }
}
