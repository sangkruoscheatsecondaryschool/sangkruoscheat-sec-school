import { supabase, isSupabaseConfigured } from '@/lib/supabase';

export interface SubjectItem {
  id?: string;
  code: string;
  name: string;
  subject_name?: string;
  maxG7: number;
  maxG8: number;
  maxG9: number;
  active: boolean;
  display_order?: number;
}

function defaultMaxScoreForCode(code: string): number {
  const c = (code || '').toUpperCase();
  if (c === 'KHM' || c === 'K' || c === 'MATH' || c === 'M') return 100;
  if (['PE', 'ICT', 'CIVIC', 'I', 'HE', 'AG', 'HEL', 'S', 'L'].includes(c)) return 50;
  return 75;
}

export async function fetchSubjects(): Promise<SubjectItem[]> {
  if (!isSupabaseConfigured) return [];

  try {
    const { data, error } = await supabase
      .from('subjects')
      .select('*, subject_grade_configs(grade_level, max_score, is_active)')
      .order('display_order', { ascending: true });

    if (error || !data) {
      console.warn('Error fetching subjects from Supabase:', error?.message);
      return [];
    }

    const missingConfigsToBackfill: {
      subject_id: string;
      grade_level: number;
      max_score: number;
      is_active: boolean;
    }[] = [];

    const mapped = data.map((s: any, idx: number) => {
      const configs: any[] = Array.isArray(s.subject_grade_configs) ? s.subject_grade_configs : [];
      const fallbackMax = defaultMaxScoreForCode(s.code);

      const cfg7 = configs.find((c) => Number(c.grade_level) === 7);
      const cfg8 = configs.find((c) => Number(c.grade_level) === 8);
      const cfg9 = configs.find((c) => Number(c.grade_level) === 9);

      const maxG7 = cfg7?.max_score !== undefined ? Number(cfg7.max_score) : fallbackMax;
      const maxG8 = cfg8?.max_score !== undefined ? Number(cfg8.max_score) : fallbackMax;
      const maxG9 = cfg9?.max_score !== undefined ? Number(cfg9.max_score) : fallbackMax;

      const active =
        configs.length > 0
          ? configs.some((c) => c.is_active !== false)
          : true;

      if (s.id) {
        if (!cfg7) {
          missingConfigsToBackfill.push({
            subject_id: s.id,
            grade_level: 7,
            max_score: maxG7,
            is_active: active,
          });
        }
        if (!cfg8) {
          missingConfigsToBackfill.push({
            subject_id: s.id,
            grade_level: 8,
            max_score: maxG8,
            is_active: active,
          });
        }
        if (!cfg9) {
          missingConfigsToBackfill.push({
            subject_id: s.id,
            grade_level: 9,
            max_score: maxG9,
            is_active: active,
          });
        }
      }

      return {
        id: s.id,
        code: s.code,
        name: s.subject_name,
        subject_name: s.subject_name,
        maxG7,
        maxG8,
        maxG9,
        active,
        display_order: s.display_order ?? idx + 1,
      };
    });

    if (missingConfigsToBackfill.length > 0) {
      supabase
        .from('subject_grade_configs')
        .upsert(missingConfigsToBackfill, { onConflict: 'subject_id,grade_level' })
        .then(({ error: cfgErr }) => {
          if (cfgErr) console.warn('Could not backfill subject_grade_configs:', cfgErr.message);
        });
    }

    return mapped;
  } catch (err) {
    console.warn('Exception loading subjects:', err);
    return [];
  }
}

export async function saveSubject(subject: SubjectItem): Promise<SubjectItem> {
  if (!isSupabaseConfigured) return subject;

  try {
    let subjectId = subject.id;

    if (subjectId) {
      // Update subject metadata
      const { error } = await supabase
        .from('subjects')
        .update({
          subject_name: subject.name,
          code: subject.code,
          updated_at: new Date().toISOString(),
        })
        .eq('id', subjectId);

      if (error) throw error;
    } else {
      // Insert new subject
      const newId = crypto.randomUUID();
      const { data, error } = await supabase
        .from('subjects')
        .insert({
          id: newId,
          subject_name: subject.name,
          code: subject.code,
          display_order: subject.display_order || 99,
        })
        .select()
        .single();

      if (error) throw error;
      subjectId = data.id;
    }

    // Upsert max_score & is_active for Grade 7, 8, and 9 in subject_grade_configs
    if (subjectId) {
      const now = new Date().toISOString();
      const gradeConfigsPayload = [
        {
          subject_id: subjectId,
          grade_level: 7,
          max_score: Number(subject.maxG7) || 100,
          is_active: subject.active ?? true,
          updated_at: now,
        },
        {
          subject_id: subjectId,
          grade_level: 8,
          max_score: Number(subject.maxG8) || 100,
          is_active: subject.active ?? true,
          updated_at: now,
        },
        {
          subject_id: subjectId,
          grade_level: 9,
          max_score: Number(subject.maxG9) || 100,
          is_active: subject.active ?? true,
          updated_at: now,
        },
      ];

      const { error: cfgError } = await supabase
        .from('subject_grade_configs')
        .upsert(gradeConfigsPayload, { onConflict: 'subject_id,grade_level' });

      if (cfgError) {
        console.error('Error saving subject_grade_configs:', cfgError.message);
        throw cfgError;
      }
    }

    return { ...subject, id: subjectId };
  } catch (err) {
    console.error('Error saving subject in Supabase:', err);
    throw err;
  }
}

export async function deleteSubject(id: string): Promise<boolean> {
  if (!isSupabaseConfigured) return false;
  try {
    const { error } = await supabase.from('subjects').delete().eq('id', id);
    if (error) throw error;
    return true;
  } catch (err) {
    console.error('Error deleting subject in Supabase:', err);
    return false;
  }
}
