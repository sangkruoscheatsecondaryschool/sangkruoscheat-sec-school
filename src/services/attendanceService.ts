import { supabase, isSupabaseConfigured } from '@/lib/supabase';
import { AttendanceStatus } from '@/types/database.types';

export interface AttendanceEntry {
  student_id: string;
  date: string; // YYYY-MM-DD
  status: AttendanceStatus;
}

export async function fetchAttendanceByDate(
  dateStr: string,
  studentIds: string[]
): Promise<Record<string, AttendanceStatus>> {
  const result: Record<string, AttendanceStatus> = {};
  if (!isSupabaseConfigured || studentIds.length === 0) {
    return result;
  }

  try {
    const { data, error } = await supabase
      .from('attendance')
      .select('student_id, status')
      .eq('date', dateStr)
      .in('student_id', studentIds);

    if (!error && data) {
      data.forEach((row: any) => {
        result[row.student_id] = row.status as AttendanceStatus;
      });
    }
  } catch (err) {
    console.warn('Failed to fetch attendance from Supabase:', err);
  }

  return result;
}

export async function fetchMonthlyAttendance(
  year: number,
  monthNumber: number,
  studentIds: string[]
): Promise<Record<string, Record<number, AttendanceStatus>>> {
  // Returns: { [studentId]: { [day]: status } }
  const result: Record<string, Record<number, AttendanceStatus>> = {};
  if (!isSupabaseConfigured || studentIds.length === 0) {
    return result;
  }

  const startDate = `${year}-${String(monthNumber).padStart(2, '0')}-01`;
  const lastDay = new Date(year, monthNumber, 0).getDate();
  const endDate = `${year}-${String(monthNumber).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;

  try {
    const { data, error } = await supabase
      .from('attendance')
      .select('student_id, date, status')
      .gte('date', startDate)
      .lte('date', endDate)
      .in('student_id', studentIds);

    if (!error && data) {
      data.forEach((row: any) => {
        const day = parseInt(row.date.split('-')[2], 10);
        if (!result[row.student_id]) {
          result[row.student_id] = {};
        }
        result[row.student_id][day] = row.status as AttendanceStatus;
      });
    }
  } catch (err) {
    console.warn('Failed to fetch monthly attendance:', err);
  }

  return result;
}

export async function saveBatchAttendance(entries: AttendanceEntry[]): Promise<boolean> {
  if (!isSupabaseConfigured || entries.length === 0) {
    return true;
  }

  try {
    const { error } = await supabase.from('attendance').upsert(
      entries.map((e) => ({
        student_id: e.student_id,
        date: e.date,
        status: e.status,
        updated_at: new Date().toISOString(),
      })),
      { onConflict: 'student_id,date' }
    );

    if (error) {
      console.warn('Error saving attendance to Supabase:', error.message);
      return false;
    }
    return true;
  } catch (err) {
    console.warn('Exception saving attendance:', err);
    return false;
  }
}
