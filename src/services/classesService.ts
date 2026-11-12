import { supabase, isSupabaseConfigured } from '@/lib/supabase';
import { getActiveAcademicYearId } from '@/services/calendarService';

export interface ClassItem {
  id: string;
  class_name: string;
  grade_level: number;
  student_count: number;
  homeroom: string;
  homeroom_teacher_id?: string | null;
  room: string;
  academic_year_id?: string;
}

export type ClassRecord = ClassItem;

export const INITIAL_CLASSES: ClassItem[] = [
  { id: 'f0000000-0000-0000-0000-000000000001', class_name: '7A', grade_level: 7, student_count: 42, homeroom: 'ម៉ៅ វុទ្ធី', room: 'B201' },
  { id: 'f0000000-0000-0000-0000-000000000002', class_name: '7B', grade_level: 7, student_count: 40, homeroom: 'សួង ចិន្តា', room: 'B202' },
  { id: 'f0000000-0000-0000-0000-000000000003', class_name: '8A', grade_level: 8, student_count: 38, homeroom: 'កែវ ពិសិដ្ឋ', room: 'B301' },
  { id: 'f0000000-0000-0000-0000-000000000004', class_name: '8B', grade_level: 8, student_count: 36, homeroom: 'ទូច វណ្ណនី', room: 'B302' },
  { id: 'f0000000-0000-0000-0000-000000000005', class_name: '9A', grade_level: 9, student_count: 45, homeroom: 'គង់ វណ្ណារ៉ា', room: 'B401' },
  { id: 'f0000000-0000-0000-0000-000000000006', class_name: '9B', grade_level: 9, student_count: 44, homeroom: 'សោម ចរិយា', room: 'B402' },
];

async function resolveTeacherIdByName(nameOrId?: string | null): Promise<string | null> {
  if (!nameOrId || nameOrId === 'មិនទាន់ចាត់តាំង' || nameOrId === 'គ្មាន') return null;
  if (/^[0-9a-f]{8}-[0-9a-f]{4}-/i.test(nameOrId)) return nameOrId;
  if (!isSupabaseConfigured) return null;

  const { data } = await supabase
    .from('profiles')
    .select('id')
    .eq('full_name_kh', nameOrId.trim())
    .limit(1)
    .maybeSingle();

  return data?.id || null;
}

export async function fetchClasses(academicYearId?: string): Promise<ClassItem[]> {
  if (!isSupabaseConfigured) {
    return INITIAL_CLASSES;
  }

  try {
    const targetYearId = academicYearId || (await getActiveAcademicYearId());

    const { data, error } = await supabase
      .from('classes')
      .select(`
        id,
        class_name,
        academic_year_id,
        grade_level,
        room_number,
        homeroom_teacher_id,
        homeroom_teacher:profiles!classes_homeroom_teacher_id_fkey(full_name_kh),
        students:students(count)
      `)
      .eq('academic_year_id', targetYearId)
      .order('grade_level', { ascending: true })
      .order('class_name', { ascending: true });

    if (error) {
      console.warn('Error fetching classes from Supabase:', error.message);
      return [];
    }

    if (!data) {
      return [];
    }

    return data.map((c: any) => ({
      id: c.id,
      class_name: c.class_name,
      academic_year_id: c.academic_year_id,
      grade_level: c.grade_level,
      student_count: c.students?.[0]?.count || 0,
      homeroom: c.homeroom_teacher?.full_name_kh || 'មិនទាន់ចាត់តាំង',
      homeroom_teacher_id: c.homeroom_teacher_id,
      room: c.room_number || 'B201',
    }));
  } catch (err) {
    console.warn('Failed to load classes from Supabase:', err);
    return [];
  }
}

export async function createClass(
  classItem: Omit<ClassItem, 'id' | 'student_count'>,
  academicYearId?: string
): Promise<ClassItem> {
  const newId = crypto.randomUUID();
  const targetYearId = academicYearId || classItem.academic_year_id || (await getActiveAcademicYearId());
  const teacherId =
    classItem.homeroom_teacher_id !== undefined
      ? classItem.homeroom_teacher_id
      : await resolveTeacherIdByName(classItem.homeroom);

  if (isSupabaseConfigured) {
    const { error } = await supabase.from('classes').insert({
      id: newId,
      class_name: classItem.class_name,
      grade_level: classItem.grade_level,
      room_number: classItem.room,
      homeroom_teacher_id: teacherId,
      academic_year_id: targetYearId,
    });
    if (error) {
      console.error('Could not save class to Supabase:', error.message);
      throw error;
    }
  }

  return {
    ...classItem,
    id: newId,
    academic_year_id: targetYearId,
    homeroom_teacher_id: teacherId,
    student_count: 0,
  };
}

export async function updateClass(id: string, updates: Partial<ClassItem>): Promise<void> {
  if (isSupabaseConfigured) {
    const teacherId =
      updates.homeroom_teacher_id !== undefined
        ? updates.homeroom_teacher_id
        : updates.homeroom !== undefined
        ? await resolveTeacherIdByName(updates.homeroom)
        : undefined;

    const payload: any = {
      class_name: updates.class_name,
      grade_level: updates.grade_level,
      room_number: updates.room,
      updated_at: new Date().toISOString(),
    };
    if (teacherId !== undefined) {
      payload.homeroom_teacher_id = teacherId;
    }

    const { error } = await supabase.from('classes').update(payload).eq('id', id);
    if (error) {
      console.error('Could not update class in Supabase:', error.message);
      throw error;
    }
  }
}

export async function deleteClass(id: string): Promise<void> {
  if (isSupabaseConfigured) {
    const { error } = await supabase.from('classes').delete().eq('id', id);
    if (error) {
      console.error('Could not delete class from Supabase:', error.message);
      throw error;
    }
  }
}
