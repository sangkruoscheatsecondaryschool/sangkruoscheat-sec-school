export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type UserRole = 'admin' | 'principal' | 'secretary' | 'assistant' | 'teacher' | 'librarian' | 'class_monitor';
export type StudentStatus = 'active' | 'dropped' | 'graduated';
export type StudentEnrollmentType = 'new' | 'repeating'; // 'new' represents "សិស្សថ្មី" for Gr 7 and "សិស្សឡើងថ្នាក់" for Gr 8-9
export type StudentDropoutStatus = 'active' | 'dropout_sem1' | 'dropout_sem2' | 'dropped' | 'transferred_out';
export type StudentCondition =
  | 'new'             // ថ្មី
  | 'repeating'       // ត្រួត
  | 're_enrolled'     // ចូលរៀនវិញ
  | 'transferred_in'  // ផ្ទេរចូល
  | 'transferred_out' // ផ្ទេរចេញ
  | 'dropout_sem1'    // បោះបង់ (ឆមាសទី ១)
  | 'dropout_sem2'    // បោះបង់ (ឆមាសទី ២)
  | 'dropped'         // បោះបង់
  | 'graduated';      // បញ្ចប់ការសិក្សា

export const STUDENT_CONDITION_LABELS: Record<StudentCondition, string> = {
  new: 'ថ្មី',
  repeating: 'ត្រួត',
  re_enrolled: 'ចូលរៀនវិញ',
  transferred_in: 'ផ្ទេរចូល',
  transferred_out: 'ផ្ទេរចេញ',
  dropout_sem1: 'បោះបង់ - ឆមាសទី ១',
  dropout_sem2: 'បោះបង់ - ឆមាសទី ២',
  dropped: 'បោះបង់',
  graduated: 'បញ្ចប់ការសិក្សា',
};

export function deriveStudentCondition(opts: {
  student_condition?: StudentCondition | null;
  enrollment_type?: StudentEnrollmentType | null;
  dropout_status?: StudentDropoutStatus | null;
  status?: StudentStatus | null;
}): StudentCondition {
  if (opts.student_condition) return opts.student_condition;
  if (opts.status === 'graduated') return 'graduated';
  if (opts.dropout_status === 'dropout_sem1') return 'dropout_sem1';
  if (opts.dropout_status === 'dropout_sem2') return 'dropout_sem2';
  if (opts.dropout_status === 'dropped' || opts.status === 'dropped') return 'dropped';
  if (opts.dropout_status === 'transferred_out') return 'transferred_out';
  if (opts.enrollment_type === 'repeating') return 'repeating';
  return 'new';
}

export function syncFieldsFromCondition(condition: StudentCondition): {
  student_condition: StudentCondition;
  enrollment_type: StudentEnrollmentType;
  dropout_status: StudentDropoutStatus;
  dropout_semester: 1 | 2 | null;
  status: StudentStatus;
} {
  switch (condition) {
    case 'repeating':
      return {
        student_condition: 'repeating',
        enrollment_type: 'repeating',
        dropout_status: 'active',
        dropout_semester: null,
        status: 'active',
      };
    case 'transferred_out':
      return {
        student_condition: 'transferred_out',
        enrollment_type: 'new',
        dropout_status: 'transferred_out',
        dropout_semester: null,
        status: 'active',
      };
    case 'dropout_sem1':
      return {
        student_condition: 'dropout_sem1',
        enrollment_type: 'new',
        dropout_status: 'dropout_sem1',
        dropout_semester: 1,
        status: 'dropped',
      };
    case 'dropout_sem2':
      return {
        student_condition: 'dropout_sem2',
        enrollment_type: 'new',
        dropout_status: 'dropout_sem2',
        dropout_semester: 2,
        status: 'dropped',
      };
    case 'dropped':
      return {
        student_condition: 'dropped',
        enrollment_type: 'new',
        dropout_status: 'dropped',
        dropout_semester: null,
        status: 'dropped',
      };
    case 'graduated':
      return {
        student_condition: 'graduated',
        enrollment_type: 'new',
        dropout_status: 'active',
        dropout_semester: null,
        status: 'graduated',
      };
    case 're_enrolled':
    case 'transferred_in':
    case 'new':
    default:
      return {
        student_condition: condition,
        enrollment_type: 'new',
        dropout_status: 'active',
        dropout_semester: null,
        status: 'active',
      };
  }
}

export function normalizeAcademicYearStartDate(startDateOrYear?: string | number | null): string {
  if (typeof startDateOrYear === 'number' && !Number.isNaN(startDateOrYear)) {
    return `${startDateOrYear}-11-01`;
  }
  if (typeof startDateOrYear === 'string') {
    const trimmed = startDateOrYear.trim();
    if (/^\d{4}-\d{1,2}-\d{1,2}/.test(trimmed)) {
      return trimmed.slice(0, 10);
    }
    if (/^\d{4}$/.test(trimmed)) {
      return `${trimmed}-11-01`;
    }
  }
  return '2026-11-01';
}

/**
 * Calculate student age based on the academic year's start date (default YYYY-11-01).
 * Example: Academic year 2026-2027 (2026-11-01):
 * - Born on 2014-11-01 -> age = 12
 * - Born on 2014-11-02 -> age = 11 (has not yet reached 12 by 2026-11-01)
 */
export function calculateStudentAge(
  dob?: string | null,
  academicYearStartDate?: string | number | null
): number | null {
  if (!dob) return null;
  const dobMatch = dob.trim().match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (!dobMatch) return null;

  const birthYear = parseInt(dobMatch[1], 10);
  const birthMonth = parseInt(dobMatch[2], 10);
  const birthDay = parseInt(dobMatch[3], 10);

  const refDate = normalizeAcademicYearStartDate(academicYearStartDate);
  const refMatch = refDate.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (!refMatch) return null;

  const refYear = parseInt(refMatch[1], 10);
  const refMonth = parseInt(refMatch[2], 10);
  const refDay = parseInt(refMatch[3], 10);

  let age = refYear - birthYear;
  if (refMonth < birthMonth || (refMonth === birthMonth && refDay < birthDay)) {
    age -= 1;
  }
  return Math.max(0, age);
}
export type ScoreType = 'monthly' | 'semester_exam';
export type AttendanceStatus = 'present' | 'absent_permission' | 'absent_no_permission';
export type SessionType = 'morning' | 'afternoon';

export interface Profile {
  id: string;
  username?: string | null;
  email?: string | null;
  full_name_kh: string;
  full_name_en?: string | null;
  role: UserRole;
  is_teacher: boolean;
  gender?: string | null;
  dob?: string | null;
  phone?: string | null;
  address_code?: string | null;
  joined_date?: string | null;
  specialist_1_subject_id?: string | null;
  specialist_2_subject_id?: string | null;
  framework_code?: string | null;
  rank_level?: string | null;
  salary_grade?: string | null;
  avatar_url?: string | null;
  class_id?: string | null;
  student_id?: string | null;
  created_at: string;
  updated_at: string;
}

export interface AcademicYear {
  id: string;
  year_name: string;
  is_current: boolean;
  start_date?: string | null;
  end_date?: string | null;
  created_at: string;
  updated_at: string;
}

export interface AcademicTerm {
  id: string;
  academic_year_id: string;
  term_number: 1 | 2;
  term_name_kh: string;
  start_date?: string | null;
  end_date?: string | null;
  created_at: string;
}

export interface TermMonth {
  id: string;
  academic_term_id: string;
  month_number: number;
  month_name_kh: string;
  is_semester_exam: boolean;
  display_order: number;
  created_at: string;
}

export interface ClassRoom {
  id: string;
  class_name: string;
  academic_year_id: string;
  grade_level: number;
  homeroom_teacher_id?: string | null;
  room_number?: string | null;
  created_at: string;
  updated_at: string;
  homeroom_teacher?: Profile | null;
  academic_year?: AcademicYear | null;
}

export interface Student {
  id: string;
  student_code: string;
  name_kh: string;
  name_en?: string | null;
  gender: string;
  dob: string;
  class_id?: string | null;
  status: StudentStatus;
  student_condition?: StudentCondition; // លក្ខខណ្ឌសិស្ស (ថ្មី, ត្រួត, ចូលរៀនវិញ, ផ្ទេរចូល, ផ្ទេរចេញ, បោះបង់)
  enrollment_type?: StudentEnrollmentType; // 'new' (ថ្មី/ឡើងថ្នាក់) or 'repeating' (ត្រួតថ្នាក់)
  dropout_status?: StudentDropoutStatus; // 'active' | 'dropout_sem1' | 'dropout_sem2' | 'dropped' | 'transferred_out'
  dropout_semester?: 1 | 2 | null;
  dropout_reason?: string | null;
  previous_grade?: string | null; // មកពីថ្នាក់ទី (ឧ. 6, 7, 8, 9)
  previous_school?: string | null; // មកពីសាលា (ឧ. បឋមសង្គ្រោះជាតិ)
  contact_number?: string | null;
  mother_name?: string | null;
  father_name?: string | null;
  guardian_name?: string | null;
  place_of_birth_code?: string | null;
  current_address_code?: string | null;
  photo_url?: string | null;
  note?: string | null;
  created_at: string;
  updated_at: string;
  class?: ClassRoom | null;
}

export interface Subject {
  id: string;
  subject_name: string;
  code: string;
  display_order: number;
  created_at: string;
  updated_at: string;
}

export interface SubjectGradeConfig {
  id: string;
  subject_id: string;
  grade_level: number;
  max_score: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
  subject?: Subject;
}

export interface Score {
  id: string;
  student_id: string;
  subject_id: string;
  term_month_id: string;
  score_value: number;
  score_type: ScoreType;
  created_by?: string | null;
  created_at: string;
  updated_at: string;
}

export interface Attendance {
  id: string;
  student_id: string;
  date: string;
  status: AttendanceStatus;
  created_by?: string | null;
  created_at: string;
  updated_at: string;
}

export interface TeacherAssignment {
  id: string;
  teacher_id: string;
  class_id: string;
  subject_id: string;
  created_at: string;
  teacher?: Profile;
  class?: ClassRoom;
  subject?: Subject;
}

export interface Period {
  id: string;
  academic_year_id: string;
  period_number: number;
  start_time: string;
  end_time: string;
  label?: string | null;
  session_type: SessionType;
  created_at: string;
}

export interface TimetableEntry {
  id: string;
  academic_year_id: string;
  class_id: string;
  day_of_week: number; // 1=Mon, 6=Sat
  period_id: string;
  subject_id: string;
  teacher_id: string;
  created_at: string;
  teacher?: Profile;
  subject?: Subject;
  period?: Period;
  class?: ClassRoom;
}

export interface SchoolSettings {
  id: string;
  school_name_kh: string;
  school_name_en?: string | null;
  school_code?: string | null;
  ministry_line_kh: string;
  department_line_kh?: string | null;
  district_line_kh?: string | null;
  address_code?: string | null;
  principal_name_kh?: string | null;
  motto_kh: string;
  logo_url?: string | null;
  phone_contact?: string | null;
  email_contact?: string | null;
  address_kh?: string | null;
  created_at: string;
  updated_at: string;
}

export interface AdministrativeAddress {
  code: string;
  name_kh: string;
  name_en?: string | null;
  type: 'province' | 'district' | 'commune' | 'village';
  parent_code?: string | null;
}

// RPC Return Types
export interface MonthlyRankingResult {
  student_id: string;
  student_code: string;
  name_kh: string;
  gender: string;
  total_raw_score: number;
  total_max_score: number;
  normalized_average: number; // out of 50
  percentage: number;         // out of 100
  khmer_grade: string;
  english_grade: string;
  class_rank: number;
  subject_scores: Array<{
    subject_id: string;
    subject_code: string;
    subject_name: string;
    score_value: number | null;
    max_score: number;
    display_order: number;
  }>;
}

export interface SemesterRankingResult {
  student_id: string;
  student_code: string;
  name_kh: string;
  gender: string;
  monthly_normalized_avg: number;
  exam_normalized_avg: number;
  semester_average: number; // out of 50
  semester_percentage: number;
  khmer_grade: string;
  english_grade: string;
  semester_rank: number;
}

export interface AnnualRankingResult {
  student_id: string;
  student_code: string;
  name_kh: string;
  gender: string;
  term1_average: number;
  term2_average: number;
  annual_average: number; // out of 50
  annual_percentage: number;
  khmer_grade: string;
  english_grade: string;
  annual_rank: number;
}

export interface PublicStudentReport {
  found: boolean;
  message?: string;
  student?: {
    id: string;
    student_code: string;
    name_kh: string;
    name_en?: string;
    gender: string;
    dob: string;
    status: StudentStatus;
    father_name?: string;
    mother_name?: string;
    contact_number?: string;
    place_of_birth: string;
    current_address: string;
    photo_url?: string;
  };
  class?: {
    id: string;
    class_name: string;
    grade_level: number;
    academic_year: string;
    homeroom_teacher?: string;
  };
  school?: {
    school_name_kh: string;
    school_code?: string;
    ministry_line_kh: string;
    department_line_kh?: string;
    district_line_kh?: string;
    principal_name_kh?: string;
    motto_kh: string;
    logo_url?: string;
  };
  attendance?: {
    total_recorded: number;
    present_days: number;
    absent_permission_days: number;
    absent_no_permission_days: number;
  };
  scores?: Array<{
    subject_id: string;
    subject_name: string;
    subject_code: string;
    display_order: number;
    max_score: number;
    term_month_id: string;
    month_name_kh: string;
    month_number: number;
    is_semester_exam: boolean;
    term_number: number;
    term_name_kh: string;
    score_value?: number | null;
  }>;
}
