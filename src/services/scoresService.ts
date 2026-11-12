import { supabase, isSupabaseConfigured } from '@/lib/supabase';
import {
  getActiveAcademicYearId,
  fetchAcademicTerms,
  sortTermMonthsChronologically,
} from '@/services/calendarService';

export interface ScoreItem {
  id?: string;
  student_id: string;
  subject_id: string;
  term_month_id: string;
  score_value: number;
  score_type?: 'monthly' | 'semester_exam';
}

export interface TermMonthItem {
  id: string;
  academic_term_id: string;
  term_number?: number;
  term_name_kh?: string;
  month_number: number;
  month_name_kh: string;
  is_semester_exam: boolean;
  display_order?: number;
}

export async function fetchTermMonths(academicYearId?: string): Promise<TermMonthItem[]> {
  if (!isSupabaseConfigured) {
    return [];
  }
  try {
    const targetYearId = academicYearId || (await getActiveAcademicYearId());
    const terms = await fetchAcademicTerms(targetYearId);
    if (terms.length === 0) return [];

    const termIds = terms.map((t) => t.id);
    const { data, error } = await supabase
      .from('term_months')
      .select('id, academic_term_id, month_number, month_name_kh, is_semester_exam, display_order')
      .in('academic_term_id', termIds);

    if (error) {
      console.warn('Error fetching term_months:', error.message);
      return [];
    }

    const result: TermMonthItem[] = [];
    for (const term of terms.sort((a, b) => a.term_number - b.term_number)) {
      const mRows = (data || []).filter((m: any) => m.academic_term_id === term.id);
      const sorted = sortTermMonthsChronologically(mRows);
      sorted.forEach((m: any) => {
        result.push({
          ...m,
          term_number: term.term_number,
          term_name_kh: term.term_name_kh,
        });
      });
    }
    return result;
  } catch (err) {
    console.warn('Exception fetching term_months:', err);
    return [];
  }
}

export async function fetchScoresByClassAndSubject(
  termMonthId: string,
  subjectId: string,
  studentIds: string[]
): Promise<Record<string, number>> {
  const result: Record<string, number> = {};
  if (!isSupabaseConfigured || studentIds.length === 0 || !termMonthId || !subjectId) {
    return result;
  }

  try {
    const { data, error } = await supabase
      .from('scores')
      .select('student_id, score_value')
      .eq('term_month_id', termMonthId)
      .eq('subject_id', subjectId)
      .in('student_id', studentIds);

    if (!error && data) {
      data.forEach((row: any) => {
        result[row.student_id] = Number(row.score_value);
      });
    }
  } catch (err) {
    console.warn('Failed to load scores from Supabase:', err);
  }

  return result;
}

export async function fetchAllScoresForStudents(
  studentIds: string[],
  termMonthIds?: string[]
): Promise<ScoreItem[]> {
  if (!isSupabaseConfigured || studentIds.length === 0) {
    return [];
  }

  try {
    let query = supabase
      .from('scores')
      .select('id, student_id, subject_id, term_month_id, score_value, score_type')
      .in('student_id', studentIds);

    if (termMonthIds && termMonthIds.length > 0) {
      query = query.in('term_month_id', termMonthIds);
    }

    const { data, error } = await query;
    if (error || !data) {
      return [];
    }

    return data.map((r: any) => ({
      id: r.id,
      student_id: r.student_id,
      subject_id: r.subject_id,
      term_month_id: r.term_month_id,
      score_value: Number(r.score_value),
      score_type: r.score_type,
    }));
  } catch (err) {
    console.warn('Exception fetching all scores for students:', err);
    return [];
  }
}

export async function saveBatchScores(scores: ScoreItem[]): Promise<boolean> {
  if (!isSupabaseConfigured || scores.length === 0) {
    return true;
  }

  try {
    const { error } = await supabase.from('scores').upsert(
      scores.map((s) => ({
        student_id: s.student_id,
        subject_id: s.subject_id,
        term_month_id: s.term_month_id,
        score_value: s.score_value,
        score_type: s.score_type || 'monthly',
        updated_at: new Date().toISOString(),
      })),
      { onConflict: 'student_id,subject_id,term_month_id' }
    );

    if (error) {
      console.warn('Error saving scores to Supabase:', error.message);
      return false;
    }
    return true;
  } catch (err) {
    console.warn('Exception saving scores:', err);
    return false;
  }
}
