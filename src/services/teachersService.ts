import { supabase, isSupabaseConfigured } from '@/lib/supabase';
import { TeacherRecord } from '@/components/teachers/TeacherFormModal';
import { hasRankAndSalary } from '@/services/salaryService';
import { kvGet, kvSet } from '@/lib/kvService';

export type { TeacherRecord };
export type TeacherItem = TeacherRecord;

const TEACHERS_CIVIL_ID_FALLBACK_KEY = 'teachers_civil_id_registry';

function isMissingCivilIdColumnError(err: any): boolean {
  const msg = String(err?.message || '').toLowerCase();
  const code = String(err?.code || '');
  return code === '42703' || code === 'PGRST204' || msg.includes('civil_servant_id') || msg.includes('schema cache');
}

let subjectsCache: { id: string; name: string; code: string }[] | null = null;

export async function getOfficialSubjectNames(): Promise<string[]> {
  try {
    const list = await getSubjectsList();
    if (list && list.length > 0) {
      return list.map((s) => s.name);
    }
  } catch (err) {
    console.warn('Could not fetch subject names:', err);
  }
  return [
    'ភាសាខ្មែរ',
    'គណិតវិទ្យា',
    'រូបវិទ្យា',
    'គីមីវិទ្យា',
    'ជីវវិទ្យា',
    'ផែនដីវិទ្យា',
    'ប្រវត្តិវិទ្យា',
    'ភូមិវិទ្យា',
    'សីលធម៌-ពលរដ្ឋ',
    'គេហវិទ្យា',
    'អប់រំកាយ និងកីឡា',
    'ភាសាអង់គ្លេស',
    'ព័ត៌មានវិទ្យា (ICT)',
  ];
}

async function getSubjectsList() {
  if (!subjectsCache) {
    const { data } = await supabase.from('subjects').select('id, subject_name, code');
    subjectsCache = (data || []).map((s: any) => ({
      id: s.id,
      name: s.subject_name,
      code: s.code || '',
    }));
  }
  return subjectsCache;
}

async function findSubjectId(nameOrCode?: string): Promise<string | null> {
  if (!nameOrCode) return null;
  const list = await getSubjectsList();
  const trimmed = nameOrCode.trim();
  const lower = trimmed.toLowerCase();

  // 1. Exact match by name or code
  const exact = list.find(
    (s) =>
      s.name.trim() === trimmed ||
      (s.code && s.code.trim().toLowerCase() === lower)
  );
  if (exact) return exact.id;

  // 2. Substring match (e.g. "ព័ត៌មានវិទ្យា" matches "ព័ត៌មានវិទ្យា (ICT)" or "សីលធម៌" matches "សីលធម៌-ពលរដ្ឋ")
  const partial = list.find(
    (s) =>
      s.name.includes(trimmed) ||
      trimmed.includes(s.name) ||
      (s.code && lower.includes(s.code.toLowerCase()))
  );
  return partial?.id || null;
}

async function syncHomeroom(teacherId: string, homeroomClassName?: string | null) {
  if (!isSupabaseConfigured) return;
  try {
    // 1. Clear previous homeroom assignment for this teacher
    await supabase
      .from('classes')
      .update({ homeroom_teacher_id: null })
      .eq('homeroom_teacher_id', teacherId);

    // 2. Set new homeroom class if specified
    if (homeroomClassName && homeroomClassName !== 'គ្មាន') {
      await supabase
        .from('classes')
        .update({ homeroom_teacher_id: teacherId })
        .eq('class_name', homeroomClassName);
    }
  } catch (err) {
    console.warn('Failed to sync homeroom in classes table:', err);
  }
}

export async function fetchTeachers(): Promise<TeacherRecord[]> {
  if (!isSupabaseConfigured) return [];

  try {
    const civilIdFallbackMap = await kvGet<Record<string, string | null>>(TEACHERS_CIVIL_ID_FALLBACK_KEY, {});

    const { data, error } = await supabase
      .from('profiles')
      .select(`
        id,
        civil_servant_id,
        full_name_kh,
        full_name_en,
        gender,
        dob,
        phone,
        email,
        framework_code,
        rank_level,
        salary_grade,
        joined_date,
        address_code,
        specialist_1_subject_id,
        specialist_2_subject_id,
        spec1:subjects!specialist_1_subject_id(subject_name),
        spec2:subjects!specialist_2_subject_id(subject_name),
        classes:classes!classes_homeroom_teacher_id_fkey(class_name)
      `)
      .eq('is_teacher', true)
      .order('full_name_kh', { ascending: true });

    if (error) {
      console.warn('Error fetching teachers from Supabase:', error.message);
      // Fallback simple query (also handles missing civil_servant_id column before SQL migration)
      const { data: fallbackData } = await supabase
        .from('profiles')
        .select(`
          id,
          full_name_kh,
          full_name_en,
          gender,
          dob,
          phone,
          email,
          framework_code,
          rank_level,
          salary_grade,
          joined_date,
          address_code,
          specialist_1_subject_id,
          specialist_2_subject_id,
          spec1:subjects!specialist_1_subject_id(subject_name),
          spec2:subjects!specialist_2_subject_id(subject_name),
          classes:classes!classes_homeroom_teacher_id_fkey(class_name)
        `)
        .eq('is_teacher', true)
        .order('full_name_kh', { ascending: true });

      if (!fallbackData) return [];
      return fallbackData.map((p: any) => {
        const fw = p.framework_code || 'ក្របខណ្ឌគ្រូបង្រៀនកម្រិតឧត្តម';
        return {
          id: p.id,
          civil_servant_id: hasRankAndSalary(fw) ? (p.civil_servant_id ?? civilIdFallbackMap[p.id] ?? null) : null,
          name_kh: p.full_name_kh,
          name_en: p.full_name_en || undefined,
          gender: p.gender === 'ស្រី' || p.gender === 'female' ? 'ស្រី' : 'ប្រុស',
          dob: p.dob || undefined,
          phone: p.phone || '',
          email: p.email || undefined,
          spec1: p.spec1?.subject_name || 'គណិតវិទ្យា',
          spec2: p.spec2?.subject_name || undefined,
          framework: fw,
          rank_level: p.rank_level || undefined,
          salary_grade: p.salary_grade || undefined,
          joined_date: p.joined_date || undefined,
          homeroom: Array.isArray(p.classes) && p.classes.length > 0 ? p.classes[0].class_name : (p.classes?.class_name || null),
          address_code: p.address_code || undefined,
        };
      });
    }

    if (!data) return [];

    return data.map((p: any) => {
      const fw = p.framework_code || 'ក្របខណ្ឌគ្រូបង្រៀនកម្រិតឧត្តម';
      return {
        id: p.id,
        civil_servant_id: hasRankAndSalary(fw) ? (p.civil_servant_id ?? civilIdFallbackMap[p.id] ?? null) : null,
        name_kh: p.full_name_kh,
        name_en: p.full_name_en || undefined,
        gender: p.gender === 'ស្រី' || p.gender === 'female' ? 'ស្រី' : 'ប្រុស',
        dob: p.dob || undefined,
        phone: p.phone || '',
        email: p.email || undefined,
        spec1: p.spec1?.subject_name || 'គណិតវិទ្យា',
        spec2: p.spec2?.subject_name || undefined,
        framework: fw,
        rank_level: p.rank_level || undefined,
        salary_grade: p.salary_grade || undefined,
        joined_date: p.joined_date || undefined,
        homeroom: Array.isArray(p.classes) && p.classes.length > 0 ? p.classes[0].class_name : (p.classes?.class_name || null),
        address_code: p.address_code || undefined,
      };
    });
  } catch (err) {
    console.warn('Exception fetching teachers from Supabase:', err);
    return [];
  }
}

export async function createTeacher(teacher: TeacherRecord): Promise<TeacherRecord> {
  const newId = teacher.id && !teacher.id.startsWith('teacher-') ? teacher.id : crypto.randomUUID();
  const isCivilServant = hasRankAndSalary(teacher.framework);
  const cleanCivilId = isCivilServant && teacher.civil_servant_id?.trim() ? teacher.civil_servant_id.trim() : null;

  if (isSupabaseConfigured) {
    const spec1Id = await findSubjectId(teacher.spec1);
    const spec2Id = await findSubjectId(teacher.spec2);

    const cleanEmail = teacher.email?.trim() ? teacher.email.trim() : null;
    const cleanPhone = teacher.phone?.trim() ? teacher.phone.trim() : null;
    const cleanDob = teacher.dob?.trim() ? teacher.dob.trim() : null;
    const cleanJoinedDate = teacher.joined_date?.trim()
      ? teacher.joined_date.trim()
      : new Date().toISOString().split('T')[0];

    const baseRow = {
      id: newId,
      full_name_kh: teacher.name_kh.trim(),
      full_name_en: teacher.name_en?.trim() || null,
      role: 'teacher',
      is_teacher: true,
      gender: teacher.gender,
      dob: cleanDob,
      phone: cleanPhone,
      email: cleanEmail,
      specialist_1_subject_id: spec1Id,
      specialist_2_subject_id: spec2Id,
      framework_code: teacher.framework?.trim() || null,
      rank_level: teacher.rank_level?.trim() || null,
      salary_grade: teacher.salary_grade?.trim() || null,
      joined_date: cleanJoinedDate,
      address_code: teacher.address_code?.trim() || null,
    };

    const { error } = await supabase.from('profiles').insert({
      ...baseRow,
      civil_servant_id: cleanCivilId,
    });

    if (error) {
      if (isMissingCivilIdColumnError(error)) {
        const { error: fallbackErr } = await supabase.from('profiles').insert(baseRow);
        if (fallbackErr) {
          console.error('Error inserting teacher profile:', fallbackErr);
          throw new Error(fallbackErr.message);
        }
        if (cleanCivilId) {
          const currentMap = await kvGet<Record<string, string | null>>(TEACHERS_CIVIL_ID_FALLBACK_KEY, {});
          currentMap[newId] = cleanCivilId;
          await kvSet(TEACHERS_CIVIL_ID_FALLBACK_KEY, currentMap);
        }
      } else {
        console.error('Error inserting teacher profile:', error);
        throw new Error(error.message);
      }
    }

    if (teacher.homeroom) {
      await syncHomeroom(newId, teacher.homeroom);
    }
  }

  return { ...teacher, id: newId, civil_servant_id: cleanCivilId };
}

export async function updateTeacher(id: string, updates: Partial<TeacherRecord>): Promise<void> {
  if (isSupabaseConfigured) {
    const updateData: any = {
      updated_at: new Date().toISOString(),
    };

    if (updates.name_kh !== undefined) updateData.full_name_kh = updates.name_kh.trim();
    if (updates.name_en !== undefined) updateData.full_name_en = updates.name_en?.trim() || null;
    if (updates.gender !== undefined) updateData.gender = updates.gender;
    if (updates.dob !== undefined) updateData.dob = updates.dob?.trim() || null;
    if (updates.phone !== undefined) updateData.phone = updates.phone?.trim() || null;
    if (updates.email !== undefined) updateData.email = updates.email?.trim() ? updates.email.trim() : null;
    if (updates.framework !== undefined) updateData.framework_code = updates.framework?.trim() || null;
    if (updates.rank_level !== undefined) updateData.rank_level = updates.rank_level?.trim() || null;
    if (updates.salary_grade !== undefined) updateData.salary_grade = updates.salary_grade?.trim() || null;
    if (updates.joined_date !== undefined) updateData.joined_date = updates.joined_date?.trim() || null;
    if (updates.address_code !== undefined) updateData.address_code = updates.address_code?.trim() || null;

    const cleanCivilId =
      updates.framework !== undefined && !hasRankAndSalary(updates.framework)
        ? null
        : updates.civil_servant_id !== undefined
        ? updates.civil_servant_id?.trim() || null
        : undefined;

    if (cleanCivilId !== undefined) {
      updateData.civil_servant_id = cleanCivilId;
    }

    if (updates.spec1 !== undefined) {
      updateData.specialist_1_subject_id = await findSubjectId(updates.spec1);
    }
    if (updates.spec2 !== undefined) {
      updateData.specialist_2_subject_id = await findSubjectId(updates.spec2);
    }

    const { error } = await supabase
      .from('profiles')
      .update(updateData)
      .eq('id', id);

    if (error) {
      if (isMissingCivilIdColumnError(error)) {
        const baseUpdate = { ...updateData };
        delete baseUpdate.civil_servant_id;
        const { error: fallbackErr } = await supabase
          .from('profiles')
          .update(baseUpdate)
          .eq('id', id);
        if (fallbackErr) {
          console.error('Error updating teacher:', fallbackErr.message);
          throw new Error(fallbackErr.message);
        }
        if (cleanCivilId !== undefined) {
          const currentMap = await kvGet<Record<string, string | null>>(TEACHERS_CIVIL_ID_FALLBACK_KEY, {});
          currentMap[id] = cleanCivilId;
          await kvSet(TEACHERS_CIVIL_ID_FALLBACK_KEY, currentMap);
        }
      } else {
        console.error('Error updating teacher:', error.message);
        throw new Error(error.message);
      }
    }

    if (updates.homeroom !== undefined) {
      await syncHomeroom(id, updates.homeroom);
    }
  }
}

export async function deleteTeacher(id: string): Promise<void> {
  if (isSupabaseConfigured) {
    await syncHomeroom(id, null);
    const { error } = await supabase.from('profiles').delete().eq('id', id);
    if (error) {
      console.error('Error deleting teacher from profiles:', error.message);
      throw new Error(error.message);
    }
  }
}
