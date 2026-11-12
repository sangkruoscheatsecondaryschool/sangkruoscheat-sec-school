import { supabase, isSupabaseConfigured } from '@/lib/supabase';
import {
  Student,
  StudentCondition,
  StudentEnrollmentType,
  StudentDropoutStatus,
  deriveStudentCondition,
  syncFieldsFromCondition,
} from '@/types/database.types';
import { getActiveAcademicYearId } from '@/services/calendarService';
import { kvGet, kvSet } from '@/lib/kvService';

export interface StudentWithClass extends Student {
  class_name?: string;
  grade_level?: number;
}

const STUDENTS_META_KEY = 'students_meta_registry';

export interface StudentMetaRecord {
  student_id: string;
  student_condition?: StudentCondition;
  enrollment_type: StudentEnrollmentType;
  dropout_status: StudentDropoutStatus;
  dropout_semester?: 1 | 2 | null;
  dropout_reason?: string | null;
  previous_grade?: string | null;
  previous_school?: string | null;
}

export async function fetchStudentsMetaRegistry(): Promise<Record<string, StudentMetaRecord>> {
  return kvGet<Record<string, StudentMetaRecord>>(STUDENTS_META_KEY, {});
}

export async function saveStudentMeta(meta: StudentMetaRecord): Promise<void> {
  const current = await fetchStudentsMetaRegistry();
  current[meta.student_id] = { ...current[meta.student_id], ...meta };
  await kvSet(STUDENTS_META_KEY, current);
}

export const INITIAL_STUDENTS: StudentWithClass[] = [
  {
    id: '01000000-0000-0000-0000-000000000001',
    student_code: 'STU20260001',
    name_kh: 'សុខ សម្បត្តិ',
    name_en: 'Sok Sambath',
    gender: 'ប្រុស',
    dob: '2011-05-15',
    class_id: 'f0000000-0000-0000-0000-000000000001',
    class_name: '7A',
    status: 'active',
    contact_number: '012 345 678',
    father_name: 'សុខ វណ្ណា',
    mother_name: 'ជា សុខា',
    place_of_birth_code: '12',
    current_address_code: '12020901',
    note: 'សិស្សពូកែគណិតវិទ្យា',
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  },
  {
    id: '01000000-0000-0000-0000-000000000002',
    student_code: 'STU20260002',
    name_kh: 'ចាន់ មុនីរ័ត្ន',
    name_en: 'Chan Monyrath',
    gender: 'ស្រី',
    dob: '2011-08-20',
    class_id: 'f0000000-0000-0000-0000-000000000001',
    class_name: '7A',
    status: 'active',
    contact_number: '098 765 432',
    father_name: 'ចាន់ សារ៉េត',
    mother_name: 'អ៊ុំ ម៉ាលី',
    place_of_birth_code: '08',
    current_address_code: '12020901',
    note: 'ប្រធានថ្នាក់',
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  },
  {
    id: '01000000-0000-0000-0000-000000000003',
    student_code: 'STU20260003',
    name_kh: 'ហេង វាសនា',
    name_en: 'Heng Veasna',
    gender: 'ប្រុស',
    dob: '2011-03-10',
    class_id: 'f0000000-0000-0000-0000-000000000002',
    class_name: '7B',
    status: 'active',
    contact_number: '077 112 233',
    father_name: 'ហេង គឹមសាន',
    mother_name: 'សេង ផល្លា',
    place_of_birth_code: '14',
    current_address_code: '12020901',
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  },
  {
    id: '01000000-0000-0000-0000-000000000004',
    student_code: 'STU20260004',
    name_kh: 'ម៉ៅ សុភា',
    name_en: 'Mao Sophear',
    gender: 'ស្រី',
    dob: '2011-12-05',
    class_id: 'f0000000-0000-0000-0000-000000000002',
    class_name: '7B',
    status: 'active',
    contact_number: '089 445 566',
    father_name: 'ម៉ៅ វិបុល',
    mother_name: 'ប៉ែន ពិសី',
    place_of_birth_code: '03',
    current_address_code: '12020901',
    note: 'អនុប្រធានថ្នាក់',
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  },
  {
    id: '01000000-0000-0000-0000-000000000005',
    student_code: 'STU20260005',
    name_kh: 'ឡុង ចាន់ថន',
    name_en: 'Long Chanthon',
    gender: 'ប្រុស',
    dob: '2010-07-22',
    class_id: 'f0000000-0000-0000-0000-000000000003',
    class_name: '8A',
    status: 'active',
    contact_number: '015 889 900',
    father_name: 'ឡុង សុធា',
    mother_name: 'ម៉ែន រីណា',
    place_of_birth_code: '07',
    current_address_code: '12020901',
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  },
  {
    id: '01000000-0000-0000-0000-000000000006',
    student_code: 'STU20260006',
    name_kh: 'ជា សុខលាភ',
    name_en: 'Chea Sokleap',
    gender: 'ស្រី',
    dob: '2010-09-18',
    class_id: 'f0000000-0000-0000-0000-000000000003',
    class_name: '8A',
    status: 'active',
    contact_number: '011 223 344',
    father_name: 'ជា បូរ៉ា',
    mother_name: 'គង់ ស្រីមុំ',
    place_of_birth_code: '21',
    current_address_code: '12020901',
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  },
  {
    id: '01000000-0000-0000-0000-000000000007',
    student_code: 'STU20260007',
    name_kh: 'រ័ត្ន វិសាល',
    name_en: 'Roth Visal',
    gender: 'ប្រុស',
    dob: '2009-02-14',
    class_id: 'f0000000-0000-0000-0000-000000000005',
    class_name: '9A',
    status: 'active',
    contact_number: '069 778 899',
    father_name: 'រ័ត្ន ធីតា',
    mother_name: 'កែវ សោភា',
    place_of_birth_code: '12',
    current_address_code: '12020901',
    note: 'សិស្សពូកែរូបវិទ្យា',
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  },
  {
    id: '01000000-0000-0000-0000-000000000008',
    student_code: 'STU20260008',
    name_kh: 'អ៊ុង កល្យាណ',
    name_en: 'Oung Kalyan',
    gender: 'ស្រី',
    dob: '2009-11-30',
    class_id: 'f0000000-0000-0000-0000-000000000005',
    class_name: '9A',
    status: 'active',
    contact_number: '093 334 455',
    father_name: 'អ៊ុង វុទ្ធី',
    mother_name: 'យិន សុវណ្ណ',
    place_of_birth_code: '02',
    current_address_code: '12020901',
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  },
  {
    id: '01000000-0000-0000-0000-000000000009',
    student_code: 'STU20260009',
    name_kh: 'លឹម គង់ហេង',
    gender: 'ប្រុស',
    dob: '2011-04-11',
    class_id: 'f0000000-0000-0000-0000-000000000001',
    class_name: '7A',
    status: 'active',
    contact_number: '012 998 877',
    place_of_birth_code: '12',
    current_address_code: '12020901',
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  },
  {
    id: '01000000-0000-0000-0000-000000000010',
    student_code: 'STU20260010',
    name_kh: 'ទេព កល្យាណ',
    gender: 'ស្រី',
    dob: '2011-09-09',
    class_id: 'f0000000-0000-0000-0000-000000000001',
    class_name: '7A',
    status: 'active',
    contact_number: '098 112 244',
    place_of_birth_code: '12',
    current_address_code: '12020901',
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  },
  {
    id: '01000000-0000-0000-0000-000000000011',
    student_code: 'STU20260011',
    name_kh: 'ម៉ែន រស្មី',
    gender: 'ប្រុស',
    dob: '2011-06-18',
    class_id: 'f0000000-0000-0000-0000-000000000001',
    class_name: '7A',
    status: 'active',
    contact_number: '087 665 544',
    place_of_birth_code: '12',
    current_address_code: '12020901',
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  },
  {
    id: '01000000-0000-0000-0000-000000000012',
    student_code: 'STU20260012',
    name_kh: 'សំអុល មុន្នីកា',
    gender: 'ស្រី',
    dob: '2011-01-25',
    class_id: 'f0000000-0000-0000-0000-000000000001',
    class_name: '7A',
    status: 'active',
    contact_number: '010 334 455',
    place_of_birth_code: '12',
    current_address_code: '12020901',
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  },
  {
    id: '01000000-0000-0000-0000-000000000013',
    student_code: 'STU20260013',
    name_kh: 'ស៊ន វ៉ាន់ដា',
    gender: 'ប្រុស',
    dob: '2011-10-12',
    class_id: 'f0000000-0000-0000-0000-000000000001',
    class_name: '7A',
    status: 'active',
    contact_number: '096 778 899',
    place_of_birth_code: '12',
    current_address_code: '12020901',
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  },
  {
    id: '01000000-0000-0000-0000-000000000014',
    student_code: 'STU20260014',
    name_kh: 'អ៊ុំ ស្រីនិច',
    gender: 'ស្រី',
    dob: '2011-07-07',
    class_id: 'f0000000-0000-0000-0000-000000000001',
    class_name: '7A',
    status: 'active',
    contact_number: '012 445 566',
    place_of_birth_code: '12',
    current_address_code: '12020901',
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  },
];

export async function fetchStudents(classId?: string, academicYearId?: string): Promise<StudentWithClass[]> {
  const metaMap = await fetchStudentsMetaRegistry();

  if (!isSupabaseConfigured) {
    const baseList = classId ? INITIAL_STUDENTS.filter((s) => s.class_id === classId) : INITIAL_STUDENTS;
    return baseList.map((st) => {
      const meta = metaMap[st.id];
      const enrollment_type = meta?.enrollment_type || st.enrollment_type || 'new';
      const dropout_status = meta?.dropout_status || st.dropout_status || (st.status === 'dropped' ? 'dropped' : 'active');
      return {
        ...st,
        enrollment_type,
        dropout_status,
        dropout_semester: meta?.dropout_semester || st.dropout_semester,
        dropout_reason: meta?.dropout_reason || st.dropout_reason,
      };
    });
  }

  try {
    const targetYearId = academicYearId || (await getActiveAcademicYearId());

    let query = supabase
      .from('students')
      .select(`
        *,
        classes:classes(id, class_name, academic_year_id, grade_level)
      `)
      .order('student_code', { ascending: true });

    if (classId) {
      query = query.eq('class_id', classId);
    }

    const { data, error } = await query;

    if (error) {
      console.warn('Error fetching students from Supabase:', error.message);
      return [];
    }

    if (!data) {
      return [];
    }

    const filtered = classId
      ? data
      : data.filter((st: any) => !st.classes || st.classes.academic_year_id === targetYearId);

    return filtered.map((st: any) => {
      const meta = metaMap[st.id];
      const enrollment_type: StudentEnrollmentType = st.enrollment_type || meta?.enrollment_type || 'new';
      const dropout_status: StudentDropoutStatus =
        st.dropout_status || meta?.dropout_status || (st.status === 'dropped' ? 'dropped' : 'active');
      const student_condition = deriveStudentCondition({
        student_condition: st.student_condition || meta?.student_condition,
        enrollment_type,
        dropout_status,
        status: st.status,
      });
      return {
        ...st,
        class_name: st.classes?.class_name || 'មិនទាន់មានថ្នាក់',
        grade_level: st.classes?.grade_level || parseInt((st.classes?.class_name || '').replace(/\D/g, ''), 10) || 7,
        student_condition,
        enrollment_type,
        dropout_status,
        dropout_semester: st.dropout_semester ?? meta?.dropout_semester ?? null,
        dropout_reason: st.dropout_reason ?? meta?.dropout_reason ?? null,
        previous_grade: st.previous_grade ?? meta?.previous_grade ?? null,
        previous_school: st.previous_school ?? meta?.previous_school ?? null,
      };
    });
  } catch (err) {
    console.warn('Exception fetching students:', err);
    return [];
  }
}

async function resolveClassId(
  className?: string | null,
  existingClassId?: string | null,
  academicYearId?: string
): Promise<string | null> {
  if (existingClassId && /^[0-9a-f]{8}-[0-9a-f]{4}-/i.test(existingClassId)) {
    return existingClassId;
  }
  if (!className || !isSupabaseConfigured) return null;

  const targetYearId = academicYearId || (await getActiveAcademicYearId());
  const { data } = await supabase
    .from('classes')
    .select('id, class_name')
    .eq('academic_year_id', targetYearId);

  const classesList = data || [];
  const clean = className.trim().replace(/^ថ្នាក់\s*/, '');
  const found = classesList.find(
    (c: any) => c.class_name.trim().toLowerCase() === clean.toLowerCase()
  );
  return found?.id || (classesList[0]?.id ?? null);
}

function isMissingColumnError(err: any): boolean {
  const msg = String(err?.message || '').toLowerCase();
  const code = String(err?.code || '');
  return code === '42703' || code === 'PGRST204' || msg.includes('column') || msg.includes('schema cache');
}

export async function createStudent(student: Partial<StudentWithClass>): Promise<StudentWithClass> {
  const isValidUuid = student.id && /^[0-9a-f]{8}-[0-9a-f]{4}-/i.test(student.id);
  const newId = isValidUuid ? student.id! : crypto.randomUUID();
  const resolvedClassId = await resolveClassId(student.class_name, student.class_id);

  const condition = deriveStudentCondition({
    student_condition: student.student_condition,
    enrollment_type: student.enrollment_type,
    dropout_status: student.dropout_status,
    status: student.status,
  });
  const synced = syncFieldsFromCondition(condition);
  const prevGrade = student.previous_grade?.trim() || null;
  const prevSchool = student.previous_school?.trim() || null;
  const dropoutSem = student.dropout_semester ?? synced.dropout_semester;
  const dropoutReason = student.dropout_reason?.trim() || null;

  const basePayload = {
    id: newId,
    student_code: student.student_code?.trim() || `STU${Date.now().toString().slice(-6)}`,
    name_kh: student.name_kh?.trim() || '',
    name_en: student.name_en?.trim() || null,
    gender: student.gender || 'ប្រុស',
    dob: student.dob?.trim() || null,
    class_id: resolvedClassId,
    status: synced.status,
    contact_number: student.contact_number?.trim() || null,
    father_name: student.father_name?.trim() || null,
    mother_name: student.mother_name?.trim() || null,
    guardian_name: student.guardian_name?.trim() || null,
    place_of_birth_code: student.place_of_birth_code?.trim() || null,
    current_address_code: student.current_address_code?.trim() || null,
    note: student.note?.trim() || null,
    photo_url: student.photo_url || null,
  };

  const extendedPayload = {
    ...basePayload,
    student_condition: synced.student_condition,
    enrollment_type: synced.enrollment_type,
    dropout_status: synced.dropout_status,
    dropout_semester: dropoutSem,
    dropout_reason: dropoutReason,
    previous_grade: prevGrade,
    previous_school: prevSchool,
  };

  let savedNatively = false;

  if (isSupabaseConfigured) {
    const { error } = await supabase.from('students').insert(extendedPayload);
    if (!error) {
      savedNatively = true;
    } else if (isMissingColumnError(error)) {
      const { error: fallbackErr } = await supabase.from('students').insert(basePayload);
      if (fallbackErr) {
        console.error('Error inserting student to Supabase:', fallbackErr);
        throw new Error(fallbackErr.message);
      }
    } else {
      console.error('Error inserting student to Supabase:', error);
      throw new Error(error.message);
    }
  }

  // Only fall back to app_kv when native columns do not yet exist in Supabase
  if (!savedNatively) {
    await saveStudentMeta({
      student_id: newId,
      student_condition: synced.student_condition,
      enrollment_type: synced.enrollment_type,
      dropout_status: synced.dropout_status,
      dropout_semester: dropoutSem,
      dropout_reason: dropoutReason,
      previous_grade: prevGrade,
      previous_school: prevSchool,
    });
  }

  return {
    ...extendedPayload,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
    class_name: student.class_name,
  } as StudentWithClass;
}

export async function updateStudent(id: string, updates: Partial<StudentWithClass>): Promise<void> {
  const hasMetaUpdate =
    updates.student_condition !== undefined ||
    updates.enrollment_type !== undefined ||
    updates.dropout_status !== undefined ||
    updates.dropout_semester !== undefined ||
    updates.dropout_reason !== undefined ||
    updates.previous_grade !== undefined ||
    updates.previous_school !== undefined;

  let synced: ReturnType<typeof syncFieldsFromCondition> | null = null;
  let existingMeta: StudentMetaRecord | undefined;

  if (hasMetaUpdate) {
    const existingRegistry = await fetchStudentsMetaRegistry();
    existingMeta = existingRegistry[id];
    const condition = deriveStudentCondition({
      student_condition: updates.student_condition ?? existingMeta?.student_condition,
      enrollment_type: updates.enrollment_type ?? existingMeta?.enrollment_type,
      dropout_status: updates.dropout_status ?? existingMeta?.dropout_status,
      status: updates.status,
    });
    synced = syncFieldsFromCondition(condition);
  }

  let savedNatively = false;

  if (isSupabaseConfigured) {
    try {
      const extendedPayload: any = { ...updates, updated_at: new Date().toISOString() };
      delete extendedPayload.class_name;
      delete extendedPayload.classes;
      delete extendedPayload.grade_level;

      if (synced) {
        extendedPayload.status = synced.status;
        extendedPayload.student_condition = synced.student_condition;
        extendedPayload.enrollment_type = synced.enrollment_type;
        extendedPayload.dropout_status = synced.dropout_status;
        extendedPayload.dropout_semester =
          updates.dropout_semester !== undefined ? updates.dropout_semester : synced.dropout_semester;
      }
      if (updates.previous_grade !== undefined) {
        extendedPayload.previous_grade = updates.previous_grade?.trim() || null;
      }
      if (updates.previous_school !== undefined) {
        extendedPayload.previous_school = updates.previous_school?.trim() || null;
      }
      if (updates.dropout_reason !== undefined) {
        extendedPayload.dropout_reason = updates.dropout_reason?.trim() || null;
      }

      const { error } = await supabase.from('students').update(extendedPayload).eq('id', id);
      if (!error) {
        savedNatively = true;
      } else if (isMissingColumnError(error)) {
        const basePayload: any = { ...extendedPayload };
        delete basePayload.student_condition;
        delete basePayload.enrollment_type;
        delete basePayload.dropout_status;
        delete basePayload.dropout_semester;
        delete basePayload.dropout_reason;
        delete basePayload.previous_grade;
        delete basePayload.previous_school;
        await supabase.from('students').update(basePayload).eq('id', id);
      } else {
        console.warn('Could not update student in Supabase:', error.message);
      }
    } catch (err) {
      console.warn('Could not update student in Supabase:', err);
    }
  }

  // Fallback persistence to app_kv only if native columns aren't available yet
  if (hasMetaUpdate && !savedNatively && synced) {
    await saveStudentMeta({
      student_id: id,
      student_condition: synced.student_condition,
      enrollment_type: synced.enrollment_type,
      dropout_status: synced.dropout_status,
      dropout_semester: updates.dropout_semester !== undefined ? updates.dropout_semester : synced.dropout_semester,
      dropout_reason: updates.dropout_reason !== undefined ? (updates.dropout_reason?.trim() || null) : existingMeta?.dropout_reason || null,
      previous_grade: updates.previous_grade !== undefined ? (updates.previous_grade?.trim() || null) : existingMeta?.previous_grade || null,
      previous_school: updates.previous_school !== undefined ? (updates.previous_school?.trim() || null) : existingMeta?.previous_school || null,
    });
  }
}

export async function deleteStudent(id: string): Promise<void> {
  if (isSupabaseConfigured) {
    try {
      await supabase.from('students').delete().eq('id', id);
    } catch (err) {
      console.warn('Could not delete student in Supabase:', err);
    }
  }
}
