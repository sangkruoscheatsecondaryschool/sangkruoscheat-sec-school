import { supabase, isSupabaseConfigured } from '@/lib/supabase';
import { getActiveAcademicYearId } from '@/services/calendarService';

export interface AssignmentItem {
  id: string;
  teacher_id: string;
  teacher_name: string;
  class_id: string;
  class_name: string;
  subject_id: string;
  subject_name: string;
  subject_code: string;
  is_homeroom?: boolean;
}

export async function fetchAssignments(academicYearId?: string): Promise<AssignmentItem[]> {
  if (!isSupabaseConfigured) return [];

  try {
    const targetYearId = academicYearId || (await getActiveAcademicYearId());

    const { data, error } = await supabase
      .from('teacher_assignments')
      .select(`
        id,
        teacher_id,
        class_id,
        subject_id,
        profiles (full_name_kh),
        classes!inner (class_name, homeroom_teacher_id, academic_year_id),
        subjects (subject_name, code)
      `)
      .eq('classes.academic_year_id', targetYearId);

    if (error) {
      console.warn('Failed to fetch assignments:', error.message);
      return [];
    }

    if (!data) return [];

    return data.map((row: any) => ({
      id: row.id,
      teacher_id: row.teacher_id,
      teacher_name: row.profiles?.full_name_kh || 'គ្រូបង្រៀន',
      class_id: row.class_id,
      class_name: row.classes?.class_name || 'ថ្នាក់',
      subject_id: row.subject_id,
      subject_name: row.subjects?.subject_name || 'មុខវិជ្ជា',
      subject_code: row.subjects?.code || 'GEN',
      is_homeroom: row.classes?.homeroom_teacher_id === row.teacher_id,
    }));
  } catch (err) {
    console.warn('Exception fetching assignments:', err);
    return [];
  }
}

export async function createAssignment(payload: {
  teacher_id: string;
  class_id: string;
  subject_id: string;
}): Promise<AssignmentItem> {
  if (!isSupabaseConfigured) throw new Error('Supabase មិនទាន់ត្រូវបានកំណត់');

  // Check if this subject in this class already has an assigned teacher
  const { data: existing, error: checkErr } = await supabase
    .from('teacher_assignments')
    .select('id, teacher_id, profiles(full_name_kh)')
    .eq('class_id', payload.class_id)
    .eq('subject_id', payload.subject_id)
    .limit(1);

  if (checkErr) {
    throw checkErr;
  }

  if (existing && existing.length > 0) {
    const existingTeacherName = (existing[0] as any)?.profiles?.full_name_kh || 'គ្រូផ្សេង';
    throw new Error(
      `មុខវិជ្ជានេះក្នុងថ្នាក់នេះត្រូវបានចាត់តាំងឱ្យ "${existingTeacherName}" រួចហើយ! មិនអាចមានគ្រូ ២ នាក់បង្រៀនមុខវិជ្ជាដូចគ្នាក្នុងថ្នាក់តែមួយបានទេ។`
    );
  }

  const { data, error } = await supabase
    .from('teacher_assignments')
    .insert({
      teacher_id: payload.teacher_id,
      class_id: payload.class_id,
      subject_id: payload.subject_id,
    })
    .select(`
      id,
      teacher_id,
      class_id,
      subject_id,
      profiles (full_name_kh),
      classes (class_name),
      subjects (subject_name, code)
    `)
    .single();

  if (error) throw error;

  return {
    id: data.id,
    teacher_id: data.teacher_id,
    teacher_name: (data as any).profiles?.full_name_kh || '',
    class_id: data.class_id,
    class_name: (data as any).classes?.class_name || '',
    subject_id: data.subject_id,
    subject_name: (data as any).subjects?.subject_name || '',
    subject_code: (data as any).subjects?.code || '',
  };
}

export async function deleteAssignment(id: string): Promise<boolean> {
  if (!isSupabaseConfigured) return false;
  try {
    const { error } = await supabase.from('teacher_assignments').delete().eq('id', id);
    if (error) throw error;
    return true;
  } catch (err) {
    console.error('Error deleting assignment:', err);
    return false;
  }
}

/**
 * Batch-sync all subject assignments for one teacher in an academic year.
 * Performs minimal diff (1 batch delete + 1 conflict check + 1 batch insert).
 */
export async function syncTeacherAssignmentsForTeacher(params: {
  teacherId: string;
  classIdsInYear: string[];
  desiredPairs: { class_id: string; subject_id: string }[];
}): Promise<{ added: number; removed: number }> {
  if (!isSupabaseConfigured) throw new Error('Supabase មិនទាន់ត្រូវបានកំណត់');

  const { teacherId, classIdsInYear, desiredPairs } = params;
  if (classIdsInYear.length === 0) return { added: 0, removed: 0 };

  // 1. Fetch all current assignments in this academic year's classes
  const { data: currentAll, error: fetchErr } = await supabase
    .from('teacher_assignments')
    .select('id, teacher_id, class_id, subject_id, profiles(full_name_kh), classes(class_name), subjects(subject_name)')
    .in('class_id', classIdsInYear);

  if (fetchErr) throw fetchErr;

  const existingAll = currentAll || [];
  const existingForTeacher = existingAll.filter((r: any) => r.teacher_id === teacherId);

  const desiredKeys = new Set(desiredPairs.map((p) => `${p.class_id}__${p.subject_id}`));
  const existingTeacherKeys = new Map<string, string>();
  existingForTeacher.forEach((r: any) => {
    existingTeacherKeys.set(`${r.class_id}__${r.subject_id}`, r.id);
  });

  // 2. Determine rows to delete and rows to insert
  const toDeleteIds: string[] = [];
  existingTeacherKeys.forEach((id, key) => {
    if (!desiredKeys.has(key)) {
      toDeleteIds.push(id);
    }
  });

  const toInsert = desiredPairs.filter((p) => !existingTeacherKeys.has(`${p.class_id}__${p.subject_id}`));

  // 3. Conflict check against other teachers before inserting
  const otherTeacherMap = new Map<string, any>();
  existingAll
    .filter((r: any) => r.teacher_id !== teacherId)
    .forEach((r: any) => {
      otherTeacherMap.set(`${r.class_id}__${r.subject_id}`, r);
    });

  for (const item of toInsert) {
    const conflict = otherTeacherMap.get(`${item.class_id}__${item.subject_id}`);
    if (conflict) {
      const tName = conflict.profiles?.full_name_kh || 'គ្រូផ្សេង';
      const cName = conflict.classes?.class_name || '';
      const sName = conflict.subjects?.subject_name || '';
      throw new Error(
        `មុខវិជ្ជា "${sName}" ក្នុងថ្នាក់ ${cName} ត្រូវបានចាត់តាំងឱ្យ "${tName}" រួចហើយ!`
      );
    }
  }

  // 4. Execute batch delete & batch insert
  if (toDeleteIds.length > 0) {
    const { error: delErr } = await supabase
      .from('teacher_assignments')
      .delete()
      .in('id', toDeleteIds);
    if (delErr) throw delErr;
  }

  if (toInsert.length > 0) {
    const { error: insErr } = await supabase
      .from('teacher_assignments')
      .insert(
        toInsert.map((item) => ({
          teacher_id: teacherId,
          class_id: item.class_id,
          subject_id: item.subject_id,
        }))
      );
    if (insErr) throw insErr;
  }

  return { added: toInsert.length, removed: toDeleteIds.length };
}
