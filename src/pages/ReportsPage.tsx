import { getSchoolSettings } from '@/services/schoolSettingsService';
import React, { useState, useEffect, useMemo } from 'react';
import { useAcademicYear } from '@/hooks/useAcademicYear';
import { useAuth } from '@/contexts/AuthContext';
import { km } from '@/locales/km';
import { toKhmerNum, formatKhmerDate } from '@/lib/khmerNumerals';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Select } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { fetchClasses, ClassItem } from '@/services/classesService';
import { fetchStudents, StudentWithClass } from '@/services/studentsService';
import { fetchTeachers, TeacherRecord } from '@/services/teachersService';
import { fetchSubjects, SubjectItem } from '@/services/subjectsService';
import { fetchTermMonths, fetchAllScoresForStudents, TermMonthItem, ScoreItem } from '@/services/scoresService';
import { fetchPeriods, fetchAllTimetableEntriesForYear, PeriodItem, TimetableEntryItem } from '@/services/timetableService';
import { supabase, isSupabaseConfigured } from '@/lib/supabase';
import { StudentAgeDemographicsReport } from '@/components/reports/StudentAgeDemographicsReport';
import { StudentDropoutReport } from '@/components/reports/StudentDropoutReport';
import { YearEndSubjectResultsReport } from '@/components/reports/YearEndSubjectResultsReport';
import { StaffTeacherDemographicsReport } from '@/components/reports/StaffTeacherDemographicsReport';
import { ClassNominalRollReport } from '@/components/reports/ClassNominalRollReport';
import { SchoolWideAcademicSummaryReport } from '@/components/reports/SchoolWideAcademicSummaryReport';
import { Grade9DiplomaCandidatesReport } from '@/components/reports/Grade9DiplomaCandidatesReport';
import { EmisSubjectScoreDistributionReport } from '@/components/reports/EmisSubjectScoreDistributionReport';
import {
  Printer,
  FileSpreadsheet,
  Award,
  Layers,
  Calendar,
  UserCheck,
  FileText,
  Clock,
  Sparkles,
  ChevronRight,
  AlertTriangle,
  ChevronLeft,
  Users,
  BarChart3,
  Briefcase,
  ClipboardList,
  GraduationCap,
} from 'lucide-react';

type ReportCategory = 'rankings' | 'timetables' | 'attendance' | 'honors' | 'planning';

interface ReportDefinition {
  id: string;
  title: string;
  description: string;
  category: ReportCategory;
  paperSize: 'A4 Portrait' | 'A4 Landscape' | 'A3 Landscape';
  icon: any;
}

/**
 * Safely format Khmer month name without duplicate "ខែ" prefix
 * Example: 'ខែមករា' -> 'ខែមករា', 'ខែខែមករា' -> 'ខែមករា', 'មករា' -> 'ខែមករា'
 */
function formatMonthName(monthName?: string | null): string {
  if (!monthName) return '';
  const trimmed = monthName.trim();
  const stripped = trimmed.replace(/^(ខែ\s*)+/, '');
  return `ខែ${stripped}`;
}

/**
 * Format period time from HH:mm:ss to HH:mm (e.g. "07:00:00" -> "07:00")
 */
function formatPeriodTime(timeStr?: string | null): string {
  if (!timeStr) return '';
  return timeStr.trim().slice(0, 5);
}

const REPORT_CATALOG: ReportDefinition[] = [
  // 1. Rankings & Results
  {
    id: 'monthly_ranking',
    title: 'ចំណាត់ថ្នាក់សិស្សប្រចាំខែ',
    description: 'តារាងចំណាត់ថ្នាក់ពិន្ទុសរុប និងមធ្យមភាគ (out of 50) ប្រចាំខែសម្រាប់ថ្នាក់នីមួយៗ ដោយមានតម្រងរើសខែ',
    category: 'rankings',
    paperSize: 'A4 Portrait',
    icon: Award,
  },
  {
    id: 'semester_exam_result',
    title: 'លទ្ធផល & ចំណាត់ថ្នាក់ប្រឡងឆមាស',
    description: 'តារាងពិន្ទុ និងចំណាត់ថ្នាក់នៃការប្រឡងឆមាសសុទ្ធ (Semester Exam) ប្រចាំឆមាសនីមួយៗ',
    category: 'rankings',
    paperSize: 'A4 Portrait',
    icon: FileText,
  },
  {
    id: 'semester_ranking',
    title: 'ចំណាត់ថ្នាក់សិស្សប្រចាំឆមាស (រួម)',
    description: 'គណនាមធ្យមភាគខែធម្មតា បូកជាមួយពិន្ទុប្រឡងឆមាស ចែកជាពីរ (៥០%)',
    category: 'rankings',
    paperSize: 'A4 Portrait',
    icon: Award,
  },
  {
    id: 'annual_ranking',
    title: 'ចំណាត់ថ្នាក់សិស្សប្រចាំឆ្នាំ',
    description: 'គណនាមធ្យមភាគឆមាសទី១ និងឆមាសទី២ ចែកជាពីរ (៥០%) និងកំណត់សិស្សជាប់/ធ្លាក់',
    category: 'rankings',
    paperSize: 'A4 Portrait',
    icon: Award,
  },
  {
    id: 'year_end_subject_results',
    title: 'របាយការណ៍លទ្ធផលចុងឆ្នាំតាមមុខវិជ្ជា',
    description: 'បូកសរុបចំនួន/ភាគរយសិស្សតាមនិទ្ទេស A-F, សិស្សជាប់, ក្រុម ABC និង DEF តាមមុខវិជ្ជា (គំរូផ្លូវការ)',
    category: 'rankings',
    paperSize: 'A4 Landscape',
    icon: BarChart3,
  },
  {
    id: 'school_wide_academic_summary',
    title: 'បូកសរុបលទ្ធផលសិក្សាតាមថ្នាក់ (ឆមាស / ប្រចាំឆ្នាំ)',
    description: 'តារាងបូកសរុបសិស្សដើមគ្រា បោះបង់ ឡើងថ្នាក់ ត្រួតថ្នាក់ និងនិទ្ទេស A-F គ្រប់ថ្នាក់ក្នុងសាលា',
    category: 'rankings',
    paperSize: 'A4 Landscape',
    icon: Layers,
  },
  {
    id: 'grade9_diploma_candidates',
    title: 'បញ្ជីបេក្ខជនប្រឡងឌីប្លូម (ថ្នាក់ទី ៩)',
    description: 'បញ្ជីរាយនាមបេក្ខជនប្រឡងសញ្ញាបត្របឋមភូមិ ភ្ជាប់មធ្យមភាគប្រចាំឆ្នាំ និងអវត្តមាន',
    category: 'rankings',
    paperSize: 'A4 Landscape',
    icon: GraduationCap,
  },
  {
    id: 'wide_score_sheet',
    title: 'តារាងពិន្ទុទូទៅខែ-ទៅ-ខែ (Wide Month-by-Month)',
    description: 'តារាងពិន្ទុពេញលេញគ្រប់មុខវិជ្ជា និងគ្រប់ខែបង្ហាញលើផ្ទាំងតែមួយ',
    category: 'rankings',
    paperSize: 'A4 Landscape',
    icon: FileSpreadsheet,
  },
  {
    id: 'batch_report_cards',
    title: 'ព្រឹត្តិបត្រពិន្ទុផ្លូវការជាបណ្តុំ (Batch Print Report Cards)',
    description: 'បោះពុម្ពព្រឹត្តិបត្រពិន្ទុផ្លូវការសិស្សទាំងអស់ក្នុងថ្នាក់ក្នុងពេលតែមួយ (១ទំព័រ/សិស្ស)',
    category: 'rankings',
    paperSize: 'A4 Portrait',
    icon: FileText,
  },

  // 2. Timetables
  {
    id: 'class_timetable',
    title: 'កាលវិភាគបង្រៀនតាមថ្នាក់រៀន',
    description: 'កាលវិភាគប្រចាំសប្តាហ៍សម្រាប់បិទប្រកាសក្នុងថ្នាក់រៀន (ទម្រង់ A4 Portrait ត្រឹម ១ ទំព័រ)',
    category: 'timetables',
    paperSize: 'A4 Portrait',
    icon: Calendar,
  },
  {
    id: 'teacher_timetable',
    title: 'កាលវិភាគរបស់គ្រូ',
    description: 'កាលវិភាគបង្រៀនផ្ទាល់ខ្លួនរបស់គ្រូ បង្ហាញអក្សរកាត់មុខវិជ្ជា និងថ្នាក់ (ទម្រង់ A4 Portrait ត្រឹម ១ ទំព័រ)',
    category: 'timetables',
    paperSize: 'A4 Portrait',
    icon: Clock,
  },
  {
    id: 'master_timetable',
    title: 'កាលវិភាគរួម',
    description: 'កាលវិភាគរួមគ្រប់គ្រូទាំងអស់ បែងចែក ព្រឹក ៤ម៉ោង និងល្ងាច ៤ម៉ោង លើផ្ទាំង A3 Landscape (ត្រឹម ១ ទំព័រ)',
    category: 'timetables',
    paperSize: 'A3 Landscape',
    icon: Layers,
  },

  // 3. Attendance
  {
    id: 'monthly_attendance_grid',
    title: 'តារាងវត្តមានប្រចាំខែ (Monthly Grid)',
    description: 'តារាងកត់ត្រាវត្តមាន សម្រាប់គ្រូបន្ទុកថ្នាក់ព្រីនតាមដាន',
    category: 'attendance',
    paperSize: 'A4 Landscape',
    icon: UserCheck,
  },
  {
    id: 'chronic_absenteeism',
    title: 'របាយការណ៍សិស្សប្រឈមនឹងការបោះបង់ការសិក្សា',
    description: 'បញ្ជីឈ្មោះសិស្សដែលមានអវត្តមានច្រើន (លើសពី ៣ថ្ងៃគ្មានច្បាប់ ឬ ៥ថ្ងៃសរុប)',
    category: 'attendance',
    paperSize: 'A4 Portrait',
    icon: UserCheck,
  },

  // 4. Honors
  {
    id: 'honor_roll',
    title: 'តារាងកិត្តិយស & សិស្សពូកែ',
    description: 'តារាងកិត្តិយសសិស្សឆ្នើមចំណាត់ថ្នាក់លេខ ១ ដល់ ៥ ប្រចាំថ្នាក់នីមួយៗ (ទម្រង់ A4 Portrait ត្រឹម ១ ទំព័រ)',
    category: 'honors',
    paperSize: 'A4 Portrait',
    icon: Sparkles,
  },

  // 5. Planning & EMIS Statistics (MoEYS Official)
  {
    id: 'student_age_demographics',
    title: 'ស្ថិតិសិស្សតាមក្រុមអាយុ (តារាង ២.ក)',
    description: 'តារាងស្ថិតិសិស្សថ្មី សិស្សឡើងថ្នាក់ និងសិស្សត្រួតថ្នាក់ ដើមឆ្នាំសិក្សា ផ្ញើការិយាល័យផែនការ ឬមន្ទីរអប់រំ',
    category: 'planning',
    paperSize: 'A4 Landscape',
    icon: Users,
  },
  {
    id: 'student_dropout_summary',
    title: 'របាយការណ៍សិស្សបោះបង់ការសិក្សា (Dropout Report)',
    description: 'តាមដានស្ថានភាពសិស្សបោះបង់តាមឆមាសទី ១ ឆមាសទី ២ និងមូលហេតុបោះបង់',
    category: 'planning',
    paperSize: 'A4 Portrait',
    icon: AlertTriangle,
  },
  {
    id: 'staff_teacher_demographics',
    title: 'ស្ថិតិ និងស្ថានភាពបុគ្គលិក-គ្រូបង្រៀន',
    description: 'ស្ថិតិគ្រូតាមក្របខណ្ឌ កាំប្រាក់ មុខវិជ្ជាឯកទេស និងបន្ទុកម៉ោងបង្រៀនជាក់ស្ដែង (ដើមឆ្នាំ)',
    category: 'planning',
    paperSize: 'A4 Landscape',
    icon: Briefcase,
  },
  {
    id: 'class_nominal_roll',
    title: 'បញ្ជីរាយនាមសិស្សផ្លូវការតាមថ្នាក់',
    description: 'បញ្ជីឈ្មោះសិស្សដើមឆ្នាំភ្ជាប់អត្តលេខ ប្រភេទសិស្ស ឪពុកម្ដាយ និងអាសយដ្ឋានផ្លូវការ',
    category: 'planning',
    paperSize: 'A4 Landscape',
    icon: ClipboardList,
  },
  {
    id: 'emis_subject_score_distribution',
    title: 'តារាងពិន្ទុតាមមុខវិជ្ជា (EMIS មធ្យមសិក្សា)',
    description: 'បែងចែកសិស្សតាមចន្លោះពិន្ទុ ០ ដល់ ៩១-១០០ តាមភេទ កម្រិតថ្នាក់ និងសរុបសិស្សជាប់ សម្រាប់បញ្ចូល EMIS ចុងឆ្នាំ',
    category: 'planning',
    paperSize: 'A4 Landscape',
    icon: BarChart3,
  },
];

const TIMETABLE_DAYS = ['ច័ន្ទ', 'អង្គារ', 'ពុធ', 'ព្រហស្បតិ៍', 'សុក្រ', 'សៅរ៍'];

interface HonorStudent {
  rank: number;
  code: string;
  name: string;
  gender: 'ប្រុស' | 'ស្រី';
  className: string;
  avg: number;
  award: string;
  title: string;
}

function getGradeFromAvg50(avg50: number): { gradeKh: string; gradeEn: string } {
  if (avg50 >= 45) return { gradeKh: 'ល្អប្រសើរ', gradeEn: 'A' };
  if (avg50 >= 40) return { gradeKh: 'ល្អណាស់', gradeEn: 'B' };
  if (avg50 >= 35) return { gradeKh: 'ល្អ', gradeEn: 'C' };
  if (avg50 >= 30) return { gradeKh: 'ល្អបង្គួរ', gradeEn: 'D' };
  if (avg50 >= 25) return { gradeKh: 'មធ្យម', gradeEn: 'E' };
  return { gradeKh: 'ខ្សោយ', gradeEn: 'F' };
}

function getSubjectGradeLetter(scoreVal: number, maxScore: number): string {
  const pct = maxScore > 0 ? (scoreVal / maxScore) * 100 : 0;
  if (pct >= 90) return 'A';
  if (pct >= 80) return 'B';
  if (pct >= 70) return 'C';
  if (pct >= 60) return 'D';
  if (pct >= 50) return 'E';
  return 'F';
}

function getGradeLetterClass(letter: string): string {
  switch (letter) {
    case 'A':
      return 'text-emerald-700 bg-emerald-50/70 font-bold';
    case 'B':
      return 'text-blue-700 bg-blue-50/50 font-bold';
    case 'C':
      return 'text-sky-700 font-semibold';
    case 'D':
      return 'text-amber-700 font-semibold';
    case 'E':
      return 'text-orange-700 font-semibold';
    case 'F':
      return 'text-rose-600 bg-rose-50/70 font-bold';
    default:
      return 'text-slate-300';
  }
}

function getGradeFromPct(pct: number): string {
  if (pct >= 90) return 'ល្អប្រសើរ';
  if (pct >= 80) return 'ល្អណាស់';
  if (pct >= 70) return 'ល្អ';
  if (pct >= 60) return 'ល្អបង្គួរ';
  if (pct >= 50) return 'មធ្យម';
  return 'ខ្សោយ';
}

function assignCompetitionRanks<T extends { rank: number }>(
  items: T[],
  getScore: (item: T) => number
): T[] {
  const sorted = [...items].sort((a, b) => getScore(b) - getScore(a));
  let currentRank = 1;
  return sorted.map((item, idx) => {
    if (idx > 0 && Math.abs(getScore(item) - getScore(sorted[idx - 1])) > 0.001) {
      currentRank = idx + 1;
    }
    return { ...item, rank: currentRank };
  });
}

// Khmer-style (kbach) corner ornament
function KbachCorner({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 40 40" className={`pointer-events-none absolute h-7 w-7 print:h-6 print:w-6 ${className}`} fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" aria-hidden="true">
      <path d="M2 38 V10 C2 5 5 2 10 2 H38" strokeWidth="2" />
      <path d="M8 32 V14 C8 10.5 10.5 8 14 8 H32" />
      <path d="M14 26 C14 20 16 18 20 18 C18 16 18 13 21 12 C21 15 23 16 26 16 C23 17 22 19 24 22 C20 21 18 23 18 26" fill="currentColor" fillOpacity="0.25" />
      <circle cx="5" cy="5" r="1.8" fill="currentColor" />
      <path d="M12 4 C14 6 16 6 18 4 M4 12 C6 14 6 16 4 18" />
    </svg>
  );
}

export function ReportsPage() {
  const { canManageAcademics, isHomeroomTeacher, homeroomClassIds } = useAuth();
  const { activeYear, activeYearId } = useAcademicYear();
  const isScopedToHomeroom = isHomeroomTeacher && !canManageAcademics;

  const [selectedCategory, setSelectedCategory] = useState<ReportCategory>('rankings');
  const [activeReportId, setActiveReportId] = useState<string>('monthly_ranking');
  const [selectedClass, setSelectedClass] = useState('');
  const [selectedTerm, setSelectedTerm] = useState<'1' | '2'>('1');
  const [selectedMonth, setSelectedMonth] = useState('');
  const [honorPeriod, setHonorPeriod] = useState('');
  const [selectedTeacherId, setSelectedTeacherId] = useState('');
  const [batchStudentIndex, setBatchStudentIndex] = useState(0);

  // Database state
  const [classes, setClasses] = useState<ClassItem[]>([]);
  const [students, setStudents] = useState<StudentWithClass[]>([]);
  const [teachers, setTeachers] = useState<TeacherRecord[]>([]);
  const [subjects, setSubjects] = useState<SubjectItem[]>([]);
  const [termMonths, setTermMonths] = useState<TermMonthItem[]>([]);
  const [scores, setScores] = useState<ScoreItem[]>([]);
  const [periods, setPeriods] = useState<PeriodItem[]>([]);
  const [timetableEntries, setTimetableEntries] = useState<TimetableEntryItem[]>([]);
  const [attendanceRows, setAttendanceRows] = useState<{ student_id: string; date: string; status: string }[]>([]);

  useEffect(() => {
    let mounted = true;
    async function loadAllReportData() {
      try {
        const [clsList, stuList, tchrList, subjList, tmList, prdList, ttList] = await Promise.all([
          fetchClasses(activeYearId || undefined),
          fetchStudents(undefined, activeYearId || undefined),
          fetchTeachers(),
          fetchSubjects(),
          fetchTermMonths(activeYearId || undefined),
          fetchPeriods(activeYearId || undefined),
          fetchAllTimetableEntriesForYear(activeYearId || undefined),
        ]);
        if (!mounted) return;

        const classIds = new Set(clsList.map((c) => c.id));
        const yearStudents = stuList.filter((s) => s.class_id && classIds.has(s.class_id));

        const effectiveClasses = isScopedToHomeroom
          ? clsList.filter((c) => homeroomClassIds.includes(c.id))
          : clsList;
        const effectiveClassIds = new Set(effectiveClasses.map((c) => c.id));
        const effectiveStudents = isScopedToHomeroom
          ? yearStudents.filter((s) => s.class_id && effectiveClassIds.has(s.class_id))
          : yearStudents;

        setClasses(effectiveClasses);
        setStudents(effectiveStudents);
        setTeachers(tchrList);
        setSubjects(subjList.filter((s) => s.active !== false));
        setTermMonths(tmList);
        setPeriods(prdList);
        setTimetableEntries(ttList);

        if (effectiveClasses.length > 0) {
          setSelectedClass((prev) =>
            effectiveClasses.some((c) => c.class_name === prev) ? prev : effectiveClasses[0].class_name
          );
        } else {
          setSelectedClass('');
        }

        if (tchrList.length > 0) {
          setSelectedTeacherId((prev) =>
            tchrList.some((t) => t.id === prev) ? prev : tchrList[0].id
          );
        } else {
          setSelectedTeacherId('');
        }

        const stuIds = yearStudents.map((s) => s.id);
        const tmIds = tmList.map((m) => m.id);

        if (stuIds.length > 0 && tmIds.length > 0) {
          const scoreData = await fetchAllScoresForStudents(stuIds, tmIds);
          if (mounted) setScores(scoreData);
        } else {
          if (mounted) setScores([]);
        }

        if (isSupabaseConfigured && stuIds.length > 0) {
          const { data: attData } = await supabase
            .from('attendance')
            .select('student_id, date, status')
            .in('student_id', stuIds);
          if (mounted) setAttendanceRows(attData || []);
        } else {
          if (mounted) setAttendanceRows([]);
        }
      } catch (err) {
        console.error('Error loading report data:', err);
      }
    }
    loadAllReportData();
    return () => {
      mounted = false;
    };
  }, [activeYearId, isScopedToHomeroom, homeroomClassIds.join(',')]);

  // Filter termMonths for selectedTerm
  const currentTermMonths = useMemo(() => {
    const termNum = Number(selectedTerm);
    return termMonths.filter((m) => m.term_number === termNum);
  }, [termMonths, selectedTerm]);

  useEffect(() => {
    if (currentTermMonths.length > 0) {
      if (!currentTermMonths.some((m) => m.id === selectedMonth)) {
        setSelectedMonth(currentTermMonths[0].id);
      }
    } else {
      setSelectedMonth('');
    }
  }, [currentTermMonths, selectedMonth]);

  const currentMonthObj = useMemo(
    () => currentTermMonths.find((m) => m.id === selectedMonth) || currentTermMonths[0],
    [currentTermMonths, selectedMonth]
  );

  // Honor roll period options from real termMonths
  const honorPeriodOptions = useMemo(() => {
    const opts: { id: string; kind: 'month' | 'semester' | 'exam' | 'annual'; group: string; label: string; title: string; termNumber?: number }[] = [];
    for (const t of [1, 2] as const) {
      const tms = termMonths.filter((m) => m.term_number === t);
      for (const m of tms.filter((x) => !x.is_semester_exam)) {
        opts.push({
          id: m.id,
          kind: 'month',
          group: `ឆមាសទី ${toKhmerNum(t)}`,
          label: formatMonthName(m.month_name_kh),
          title: `តារាងកិត្តិយសប្រចាំ${formatMonthName(m.month_name_kh)}`,
          termNumber: t,
        });
      }
      opts.push({
        id: `sem${t}`,
        kind: 'semester',
        group: `ឆមាសទី ${toKhmerNum(t)}`,
        label: `ប្រចាំឆមាសទី ${toKhmerNum(t)}`,
        title: `តារាងកិត្តិយសប្រចាំឆមាសទី ${toKhmerNum(t)}`,
        termNumber: t,
      });
      opts.push({
        id: `exam${t}`,
        kind: 'exam',
        group: `ឆមាសទី ${toKhmerNum(t)}`,
        label: `ប្រឡងឆមាសទី ${toKhmerNum(t)}`,
        title: `តារាងកិត្តិយសប្រឡងឆមាសទី ${toKhmerNum(t)}`,
        termNumber: t,
      });
    }
    opts.push({
      id: 'annual',
      kind: 'annual',
      group: 'ប្រចាំឆ្នាំ',
      label: 'ប្រចាំឆ្នាំ',
      title: 'តារាងកិត្តិយសប្រចាំឆ្នាំ',
    });
    return opts;
  }, [termMonths]);

  useEffect(() => {
    if (honorPeriodOptions.length > 0 && !honorPeriodOptions.some((o) => o.id === honorPeriod)) {
      setHonorPeriod(honorPeriodOptions[0].id);
    }
  }, [honorPeriodOptions, honorPeriod]);

  const currentHonorPeriod = useMemo(
    () =>
      honorPeriodOptions.find((o) => o.id === honorPeriod) ||
      honorPeriodOptions[0] || {
        id: 'annual',
        kind: 'annual' as const,
        group: 'ប្រចាំឆ្នាំ',
        label: 'ប្រចាំឆ្នាំ',
        title: 'តារាងកិត្តិយសប្រចាំឆ្នាំ',
      },
    [honorPeriodOptions, honorPeriod]
  );

  const currentClassObj = useMemo(
    () => classes.find((c) => c.class_name === selectedClass) || classes[0],
    [classes, selectedClass]
  );

  const classStudents = useMemo(
    () => students.filter((s) => s.class_name === selectedClass || (currentClassObj && s.class_id === currentClassObj.id)),
    [students, selectedClass, currentClassObj]
  );

  useEffect(() => {
    setBatchStudentIndex(0);
  }, [selectedClass]);

  const getSubjectMaxForClass = (subj: SubjectItem, gradeLevel: number): number => {
    if (gradeLevel === 8) return subj.maxG8 || 50;
    if (gradeLevel === 9) return subj.maxG9 || 50;
    return subj.maxG7 || 50;
  };

  // Fast score lookup: `${student_id}_${subject_id}_${term_month_id}` -> number
  const scoreMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const sc of scores) {
      if (sc.score_value !== null && sc.score_value !== undefined) {
        map.set(`${sc.student_id}_${sc.subject_id}_${sc.term_month_id}`, Number(sc.score_value));
      }
    }
    return map;
  }, [scores]);

  // Compute student's score stats for a given term_month_id
  const computeStudentMonthStats = (studentId: string, tmId: string, gradeLevel: number) => {
    let rawTotal = 0;
    let scoredMax = 0;
    let fullMax = 0;
    for (const subj of subjects) {
      if (!subj.id) continue;
      const max = getSubjectMaxForClass(subj, gradeLevel);
      fullMax += max;
      const val = scoreMap.get(`${studentId}_${subj.id}_${tmId}`);
      if (val !== undefined) {
        rawTotal += val;
        scoredMax += max;
      }
    }
    const denom = scoredMax > 0 ? scoredMax : fullMax;
    const avg50 = scoredMax > 0 && denom > 0 ? Number(((rawTotal / denom) * 50).toFixed(2)) : 0;
    return {
      rawTotal: Number(rawTotal.toFixed(2)),
      maxTotal: denom || 100,
      fullMax,
      scoredMax,
      avg50,
    };
  };

  // Compute student's semester stats for termNumber (1 or 2)
  const computeStudentSemesterStats = (studentId: string, termNumber: number, gradeLevel: number) => {
    const tms = termMonths.filter((m) => m.term_number === termNumber);
    const regularMonths = tms.filter((m) => !m.is_semester_exam);
    const examMonth = tms.find((m) => m.is_semester_exam);

    const monthlyAvgs: number[] = [];
    for (const m of regularMonths) {
      const st = computeStudentMonthStats(studentId, m.id, gradeLevel);
      if (st.scoredMax > 0) monthlyAvgs.push(st.avg50);
    }

    const monthlyAvg =
      monthlyAvgs.length > 0
        ? Number((monthlyAvgs.reduce((a, b) => a + b, 0) / monthlyAvgs.length).toFixed(2))
        : 0;

    const examStats = examMonth
      ? computeStudentMonthStats(studentId, examMonth.id, gradeLevel)
      : { rawTotal: 0, maxTotal: 100, fullMax: 100, scoredMax: 0, avg50: 0 };

    const examAvg = examStats.avg50;

    let semAvg = 0;
    if (monthlyAvgs.length > 0 && examStats.scoredMax > 0) {
      semAvg = Number(((monthlyAvg + examAvg) / 2).toFixed(2));
    } else if (monthlyAvgs.length > 0) {
      semAvg = monthlyAvg;
    } else if (examStats.scoredMax > 0) {
      semAvg = examAvg;
    }

    return {
      monthlyAvg,
      examAvg,
      semAvg,
      rawExam: examStats.rawTotal,
      maxExam: examStats.maxTotal,
    };
  };

  // Subjects that actually have at least one entered score in the selected month for this class
  const monthlyScoredSubjects = useMemo(() => {
    if (!selectedMonth || classStudents.length === 0) return [];
    return subjects.filter((subj) => {
      if (!subj.id) return false;
      return classStudents.some((stu) =>
        scoreMap.has(`${stu.id}_${subj.id}_${selectedMonth}`)
      );
    });
  }, [subjects, classStudents, selectedMonth, scoreMap]);

  // 1. Monthly Ranking Data
  const monthlyRankingData = useMemo(() => {
    const grade = currentClassObj?.grade_level || 7;
    const rows = classStudents.map((stu) => {
      const st = selectedMonth
        ? computeStudentMonthStats(stu.id, selectedMonth, grade)
        : { rawTotal: 0, maxTotal: 100, fullMax: 100, scoredMax: 0, avg50: 0 };
      const { gradeKh, gradeEn } = getGradeFromAvg50(st.avg50);
      const subjectGrades: Record<string, string> = {};
      if (selectedMonth) {
        for (const subj of monthlyScoredSubjects) {
          if (!subj.id) continue;
          const val = scoreMap.get(`${stu.id}_${subj.id}_${selectedMonth}`);
          if (val !== undefined) {
            const max = getSubjectMaxForClass(subj, grade);
            subjectGrades[subj.id] = getSubjectGradeLetter(val, max);
          } else {
            subjectGrades[subj.id] = '—';
          }
        }
      }
      return {
        rank: 1,
        code: stu.student_code,
        name: stu.name_kh,
        gender: stu.gender,
        subjectGrades,
        rawTotal: st.rawTotal,
        avg50: st.avg50,
        gradeKh,
        gradeEn,
      };
    });
    return assignCompetitionRanks(rows, (r) => r.avg50);
  }, [classStudents, selectedMonth, currentClassObj, subjects, monthlyScoredSubjects, scoreMap]);

  // 2. Semester Exam Result Data
  const semesterExamData = useMemo(() => {
    const grade = currentClassObj?.grade_level || 7;
    const termNum = Number(selectedTerm);
    const rows = classStudents.map((stu) => {
      const st = computeStudentSemesterStats(stu.id, termNum, grade);
      const { gradeKh, gradeEn } = getGradeFromAvg50(st.examAvg);
      return {
        rank: 1,
        code: stu.student_code,
        name: stu.name_kh,
        gender: stu.gender,
        rawExam: st.rawExam,
        maxExam: st.maxExam,
        avg50: st.examAvg,
        gradeKh,
        gradeEn,
      };
    });
    return assignCompetitionRanks(rows, (r) => r.avg50);
  }, [classStudents, selectedTerm, currentClassObj, subjects, termMonths, scoreMap]);

  // 3. Semester Combined Ranking Data
  const semesterCombinedData = useMemo(() => {
    const grade = currentClassObj?.grade_level || 7;
    const termNum = Number(selectedTerm);
    const rows = classStudents.map((stu) => {
      const st = computeStudentSemesterStats(stu.id, termNum, grade);
      const { gradeKh, gradeEn } = getGradeFromAvg50(st.semAvg);
      return {
        rank: 1,
        code: stu.student_code,
        name: stu.name_kh,
        gender: stu.gender,
        monthlyAvg: st.monthlyAvg,
        examAvg: st.examAvg,
        semAvg: st.semAvg,
        gradeKh,
        gradeEn,
      };
    });
    return assignCompetitionRanks(rows, (r) => r.semAvg);
  }, [classStudents, selectedTerm, currentClassObj, subjects, termMonths, scoreMap]);

  // 4. Annual Ranking Data
  const annualRankingData = useMemo(() => {
    const grade = currentClassObj?.grade_level || 7;
    const rows = classStudents.map((stu) => {
      const t1 = computeStudentSemesterStats(stu.id, 1, grade);
      const t2 = computeStudentSemesterStats(stu.id, 2, grade);
      let annualAvg = 0;
      if (t1.semAvg > 0 && t2.semAvg > 0) {
        annualAvg = Number(((t1.semAvg + t2.semAvg) / 2).toFixed(2));
      } else if (t1.semAvg > 0) {
        annualAvg = t1.semAvg;
      } else if (t2.semAvg > 0) {
        annualAvg = t2.semAvg;
      }
      const { gradeKh, gradeEn } = getGradeFromAvg50(annualAvg);
      return {
        rank: 1,
        code: stu.student_code,
        name: stu.name_kh,
        gender: stu.gender,
        term1Avg: t1.semAvg,
        term2Avg: t2.semAvg,
        annualAvg,
        result: annualAvg >= 25 ? 'ជាប់' : 'ធ្លាក់',
        honor: `និទ្ទេស${gradeKh} (${gradeEn})`,
      };
    });
    return assignCompetitionRanks(rows, (r) => r.annualAvg);
  }, [classStudents, currentClassObj, subjects, termMonths, scoreMap]);

  // 5. Wide Score Sheet Data (All active subjects for selectedMonth)
  const wideScoreData = useMemo(() => {
    const grade = currentClassObj?.grade_level || 7;
    const rows = classStudents.map((stu) => {
      const subjScores: Record<string, number | null> = {};
      for (const subj of subjects) {
        if (!subj.id) continue;
        const val = selectedMonth ? scoreMap.get(`${stu.id}_${subj.id}_${selectedMonth}`) : undefined;
        subjScores[subj.id] = val !== undefined ? val : null;
      }
      const st = selectedMonth
        ? computeStudentMonthStats(stu.id, selectedMonth, grade)
        : { rawTotal: 0, maxTotal: 100, fullMax: 100, scoredMax: 0, avg50: 0 };
      return {
        rank: 1,
        code: stu.student_code,
        name: stu.name_kh,
        gender: stu.gender,
        subjScores,
        totalRaw: st.rawTotal,
        maxTotal: st.fullMax,
        avg50: st.avg50,
      };
    });
    return assignCompetitionRanks(rows, (r) => r.avg50);
  }, [classStudents, selectedMonth, currentClassObj, subjects, scoreMap]);

  // 6. Batch Report Cards Data
  const batchStudentsData = useMemo(() => {
    const grade = currentClassObj?.grade_level || 7;
    const termNum = Number(selectedTerm);
    const tms = termMonths.filter((m) => m.term_number === termNum);
    const regularMonths = tms.filter((m) => !m.is_semester_exam);
    const examMonth = tms.find((m) => m.is_semester_exam);

    const rankMap = new Map<string, number>();
    semesterCombinedData.forEach((r) => rankMap.set(r.code, r.rank));

    return classStudents.map((stu) => {
      const semSt = computeStudentSemesterStats(stu.id, termNum, grade);
      const { gradeKh, gradeEn } = getGradeFromAvg50(semSt.semAvg);

      const subjRows = subjects.map((subj) => {
        const subjId = subj.id || '';
        const max = getSubjectMaxForClass(subj, grade);
        const mVals: number[] = [];
        for (const rm of regularMonths) {
          const v = scoreMap.get(`${stu.id}_${subjId}_${rm.id}`);
          if (v !== undefined) mVals.push(v);
        }
        const monthly = mVals.length > 0 ? Number((mVals.reduce((a, b) => a + b, 0) / mVals.length).toFixed(1)) : 0;
        const examVal = examMonth ? scoreMap.get(`${stu.id}_${subjId}_${examMonth.id}`) : undefined;
        const exam = examVal !== undefined ? examVal : 0;
        let semAvg = 0;
        if (mVals.length > 0 && examVal !== undefined) {
          semAvg = Number(((monthly + exam) / 2).toFixed(1));
        } else if (mVals.length > 0) {
          semAvg = monthly;
        } else if (examVal !== undefined) {
          semAvg = exam;
        }
        const pct = max > 0 ? (semAvg / max) * 100 : 0;
        return {
          id: subjId,
          name: subj.name,
          max,
          monthly,
          exam,
          semAvg,
          grade: getGradeFromPct(pct),
        };
      });

      const stuAtt = attendanceRows.filter((a) => a.student_id === stu.id);
      const present = stuAtt.filter((a) => a.status === 'present').length;
      const permission = stuAtt.filter((a) => a.status === 'absent_permission').length;
      const absent = stuAtt.filter((a) => a.status === 'absent_no_permission').length;

      return {
        id: stu.id,
        code: stu.student_code,
        nameKh: stu.name_kh,
        nameEn: stu.name_en || '',
        gender: stu.gender,
        dob: stu.dob ? formatKhmerDate(stu.dob) : '-',
        className: stu.class_name || selectedClass,
        homeroomTeacher: currentClassObj?.homeroom || 'មិនទាន់កំណត់',
        rank: rankMap.get(stu.student_code) || 1,
        totalStudents: classStudents.length,
        semesterAvg: semSt.semAvg,
        khmerGrade: gradeKh,
        englishGrade: gradeEn,
        conduct: semSt.semAvg >= 35 ? 'ល្អណាស់' : 'ល្អ',
        attendance: { present, permission, absent },
        teacherRemark:
          semSt.semAvg >= 40
            ? 'សិស្សមានការខិតខំប្រឹងប្រែងរៀនសូត្រ វាងវៃ និងមានវិន័យល្អប្រសើរ។'
            : semSt.semAvg >= 25
            ? 'សិស្សមានការខិតខំប្រឹងប្រែងរៀនសូត្រ និងគោរពវិន័យសាលាបានល្អ។'
            : 'សូមបង្កើនការយកចិត្តទុកដាក់រៀនសូត្រ និងធ្វើលំហាត់បន្ថែមទៀត។',
        subjects: subjRows,
      };
    });
  }, [classStudents, currentClassObj, selectedClass, selectedTerm, termMonths, subjects, scoreMap, semesterCombinedData, attendanceRows]);

  const currentBatchStudent = batchStudentsData[batchStudentIndex] || batchStudentsData[0] || {
    code: '-',
    nameKh: 'មិនមានសិស្ស',
    nameEn: '',
    gender: '-',
    dob: '-',
    className: selectedClass,
    homeroomTeacher: currentClassObj?.homeroom || '-',
    rank: 0,
    totalStudents: 0,
    semesterAvg: 0,
    khmerGrade: '-',
    englishGrade: '-',
    conduct: '-',
    attendance: { present: 0, permission: 0, absent: 0 },
    teacherRemark: '-',
    subjects: [],
  };

  // 7, 8, 9. Timetables Data (Real periods & timetable_entries)
  const morningPeriods = useMemo(
    () => periods.filter((p) => p.session_type === 'morning').sort((a, b) => a.period_number - b.period_number),
    [periods]
  );
  const afternoonPeriods = useMemo(
    () => periods.filter((p) => p.session_type === 'afternoon').sort((a, b) => a.period_number - b.period_number),
    [periods]
  );

  const classTimetableMap = useMemo(() => {
    const map = new Map<string, TimetableEntryItem>();
    if (!currentClassObj) return map;
    for (const e of timetableEntries) {
      if (e.class_id === currentClassObj.id) {
        map.set(`${e.period_id}_${e.day_of_week}`, e);
      }
    }
    return map;
  }, [timetableEntries, currentClassObj]);

  const selectedTeacherObj = useMemo(
    () => teachers.find((t) => t.id === selectedTeacherId) || teachers[0],
    [teachers, selectedTeacherId]
  );

  const teacherTimetableMap = useMemo(() => {
    const map = new Map<string, TimetableEntryItem>();
    if (!selectedTeacherObj) return map;
    for (const e of timetableEntries) {
      if (e.teacher_id === selectedTeacherObj.id) {
        map.set(`${e.period_id}_${e.day_of_week}`, e);
      }
    }
    return map;
  }, [timetableEntries, selectedTeacherObj]);

  const selectedTeacherHours = useMemo(() => {
    if (!selectedTeacherObj) return 0;
    return timetableEntries.filter((e) => e.teacher_id === selectedTeacherObj.id).length;
  }, [timetableEntries, selectedTeacherObj]);

  const masterTimetableMap = useMemo(() => {
    const map = new Map<string, TimetableEntryItem>();
    for (const e of timetableEntries) {
      map.set(`${e.teacher_id}_${e.day_of_week}_${e.period_id}`, e);
    }
    return map;
  }, [timetableEntries]);

  // 10. Monthly Attendance Grid Data
  const monthlyAttendanceStudents = useMemo(() => {
    const targetMonthNum = currentMonthObj?.month_number;
    return classStudents.map((stu, idx) => {
      const stuAtt = attendanceRows.filter((a) => {
        if (a.student_id !== stu.id) return false;
        if (targetMonthNum && a.date) {
          const m = new Date(a.date).getMonth() + 1;
          return m === targetMonthNum;
        }
        return true;
      });
      const effectiveAtt = stuAtt.length > 0 ? stuAtt : attendanceRows.filter((a) => a.student_id === stu.id);
      const p = effectiveAtt.filter((a) => a.status === 'present').length;
      const l = effectiveAtt.filter((a) => a.status === 'absent_permission').length;
      const a = effectiveAtt.filter((a) => a.status === 'absent_no_permission').length;
      const total = effectiveAtt.length;
      const rate = total > 0 ? Number(((p / total) * 100).toFixed(1)) : 100;
      return {
        no: idx + 1,
        code: stu.student_code,
        name: stu.name_kh,
        gender: stu.gender,
        p,
        l,
        a,
        rate,
      };
    });
  }, [classStudents, attendanceRows, currentMonthObj]);

  // 11. Chronic Absenteeism Data
  const chronicAbsentees = useMemo(() => {
    const list: {
      code: string;
      name: string;
      gender: string;
      className: string;
      parentName: string;
      phone: string;
      absentNoPerm: number;
      absentWithPerm: number;
      totalAbsent: number;
      riskLevel: string;
      actionTaken: string;
    }[] = [];

    const targetStudents = selectedClass ? classStudents : students;
    for (const stu of targetStudents) {
      const stuAtt = attendanceRows.filter((a) => a.student_id === stu.id);
      const absentNoPerm = stuAtt.filter((a) => a.status === 'absent_no_permission').length;
      const absentWithPerm = stuAtt.filter((a) => a.status === 'absent_permission').length;
      const totalAbsent = absentNoPerm + absentWithPerm;

      if (absentNoPerm >= 3 || totalAbsent >= 5) {
        const isHigh = absentNoPerm >= 4 || totalAbsent >= 6;
        list.push({
          code: stu.student_code,
          name: stu.name_kh,
          gender: stu.gender,
          className: stu.class_name || selectedClass,
          parentName: stu.father_name ? `${stu.father_name} (ឪពុក)` : stu.mother_name ? `${stu.mother_name} (ម្តាយ)` : '-',
          phone: stu.contact_number || '-',
          absentNoPerm,
          absentWithPerm,
          totalAbsent,
          riskLevel: isHigh ? 'ខ្ពស់' : 'មធ្យម',
          actionTaken: isHigh
            ? 'គ្រូបន្ទុកថ្នាក់ត្រូវទំនាក់ទំនងមាតាបិតា ឬអាណាព្យាបាលជាបន្ទាន់'
            : 'តាមដានវត្តមានបន្ត និងសាកសួរមូលហេតុពីសិស្ស',
        });
      }
    }
    return list.sort((a, b) => b.totalAbsent - a.totalAbsent);
  }, [classStudents, students, selectedClass, attendanceRows]);

  // 12. Honor Roll Data (Top 1-5 Students in selectedClass for currentHonorPeriod)
  const honorRollStudents = useMemo((): HonorStudent[] => {
    const grade = currentClassObj?.grade_level || 7;
    const scored = classStudents.map((stu) => {
      let avg = 0;
      if (currentHonorPeriod.kind === 'month') {
        avg = computeStudentMonthStats(stu.id, currentHonorPeriod.id, grade).avg50;
      } else if (currentHonorPeriod.kind === 'semester') {
        avg = computeStudentSemesterStats(stu.id, currentHonorPeriod.termNumber || 1, grade).semAvg;
      } else if (currentHonorPeriod.kind === 'exam') {
        avg = computeStudentSemesterStats(stu.id, currentHonorPeriod.termNumber || 1, grade).examAvg;
      } else {
        const t1 = computeStudentSemesterStats(stu.id, 1, grade).semAvg;
        const t2 = computeStudentSemesterStats(stu.id, 2, grade).semAvg;
        avg = t1 > 0 && t2 > 0 ? Number(((t1 + t2) / 2).toFixed(2)) : t1 > 0 ? t1 : t2;
      }
      return {
        rank: 1,
        code: stu.student_code,
        name: stu.name_kh,
        gender: stu.gender as 'ប្រុស' | 'ស្រី',
        className: stu.class_name || selectedClass,
        avg,
        award: '',
        title: '',
      };
    });

    const ranked = assignCompetitionRanks(scored, (s) => s.avg).filter((s) => s.rank <= 5);
    const rankCounts = new Map<number, number>();
    ranked.forEach((r) => rankCounts.set(r.rank, (rankCounts.get(r.rank) || 0) + 1));

    return ranked.map((r) => {
      const isTied = (rankCounts.get(r.rank) || 0) > 1;
      return {
        ...r,
        award:
          r.rank === 1
            ? 'មេដាយមាស & ប័ណ្ណសរសើរសិស្សពូកែឆ្នើម'
            : r.rank === 2
            ? 'មេដាយប្រាក់ & ប័ណ្ណសរសើរសិស្សពូកែ'
            : r.rank === 3
            ? 'មេដាយសំរឹទ្ធ & ប័ណ្ណសរសើរសិស្សពូកែ'
            : 'ប័ណ្ណសរសើរសិស្សកិត្តិយស',
        title: `សិស្សពូកែលេខ ${toKhmerNum(r.rank)}${isTied ? ' (ស្មើ)' : ''}`,
      };
    });
  }, [classStudents, currentClassObj, selectedClass, currentHonorPeriod, subjects, termMonths, scoreMap]);

  const handleTermChange = (newTerm: '1' | '2') => {
    setSelectedTerm(newTerm);
  };

  const activeReport = REPORT_CATALOG.find((r) => r.id === activeReportId) || REPORT_CATALOG[0];
  const effectivePaperSize =
    activeReportId === 'monthly_ranking' && monthlyScoredSubjects.length >= 4
      ? 'A4 Landscape'
      : activeReport.paperSize;
  const isCustomReportView =
    activeReport.category === 'planning' ||
    activeReportId === 'year_end_subject_results' ||
    activeReportId === 'school_wide_academic_summary' ||
    activeReportId === 'grade9_diploma_candidates';

  const categories = [
    { key: 'rankings', label: 'ចំណាត់ថ្នាក់ & លទ្ធផលសិក្សា', count: REPORT_CATALOG.filter((r) => r.category === 'rankings').length },
    { key: 'timetables', label: 'កាលវិភាគសិក្សា', count: REPORT_CATALOG.filter((r) => r.category === 'timetables').length },
    { key: 'attendance', label: 'វត្តមាន & វិន័យ', count: REPORT_CATALOG.filter((r) => r.category === 'attendance').length },
    { key: 'honors', label: 'តារាងកិត្តិយស & សិស្សពូកែ', count: REPORT_CATALOG.filter((r) => r.category === 'honors').length },
    { key: 'planning', label: 'ស្ថិតិ & ផែនការអប់រំ (EMIS)', count: REPORT_CATALOG.filter((r) => r.category === 'planning').length },
  ];

  const handlePrint = () => {
    window.print();
  };

  const academicYearName = activeYear?.year_name || '២០២៦~២០២៧';

  return (
    <div className="space-y-6">
      {/* Page Title & Print Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 no-print">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight font-sans">
            {km.nav.reports}
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            មជ្ឈមណ្ឌលរបាយការណ៍សាលារៀន ចំណាត់ថ្នាក់ កាលវិភាគ និងព្រឹត្តិបត្រពិន្ទុផ្លូវការ • ឆ្នាំសិក្សា {academicYearName}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={handlePrint} className="text-xs font-semibold">
            <Printer className="h-4 w-4 mr-1.5 text-slate-500" />
            បោះពុម្ព ({effectivePaperSize})
          </Button>
        </div>
      </div>

      {/* Category Tabs (Hidden on Print) */}
      <div className="no-print">
        <div className="flex border-b border-slate-200 overflow-x-auto space-x-2">
          {categories.map((c) => (
            <button
              key={c.key}
              onClick={() => {
                setSelectedCategory(c.key as ReportCategory);
                const first = REPORT_CATALOG.find((r) => r.category === c.key);
                if (first) setActiveReportId(first.id);
              }}
              className={`pb-3 px-3 text-xs font-semibold whitespace-nowrap border-b-2 transition-all flex items-center gap-1.5 ${
                selectedCategory === c.key
                  ? 'border-blue-600 text-blue-700'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              <span>{c.label}</span>
              <span className="text-[10px] bg-slate-100 text-slate-600 px-1.5 py-0.2 rounded-full">
                {toKhmerNum(c.count)}
              </span>
            </button>
          ))}
        </div>
      </div>

      {/* Report Selector Pills in Active Category */}
      <div className="no-print grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {REPORT_CATALOG.filter((r) => r.category === selectedCategory).map((report) => {
          const Icon = report.icon;
          const isActive = report.id === activeReportId;
          return (
            <button
              key={report.id}
              onClick={() => setActiveReportId(report.id)}
              className={`text-left p-3.5 rounded-xl border transition-all flex items-start space-x-3 ${
                isActive
                  ? 'bg-blue-50/70 border-blue-400 shadow-xs ring-1 ring-blue-500/20'
                  : 'bg-white border-slate-200 hover:border-slate-300'
              }`}
            >
              <div
                className={`p-2 rounded-lg shrink-0 ${
                  isActive ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-600'
                }`}
              >
                <Icon className="h-4 w-4" />
              </div>
              <div className="overflow-hidden">
                <div className="flex items-center justify-between gap-1">
                  <h4 className="text-xs font-bold text-slate-900 truncate">{report.title}</h4>
                  <Badge variant="outline" className="text-[9px] px-1 py-0 shrink-0">
                    {report.paperSize}
                  </Badge>
                </div>
                <p className="text-[11px] text-slate-500 mt-1 line-clamp-2 leading-relaxed">
                  {report.description}
                </p>
              </div>
            </button>
          );
        })}
      </div>

      {/* Control Bar for Report Parameters */}
      {!isCustomReportView && (
      <Card className="border-slate-200 shadow-xs no-print">
        <CardContent className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3">
            {/* 1. Class Selector */}
            {activeReportId !== 'teacher_timetable' && activeReportId !== 'master_timetable' && (
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  ជ្រើសរើសថ្នាក់
                </label>
                <Select value={selectedClass} onChange={(e) => setSelectedClass(e.target.value)} className="w-36">
                  {classes.length === 0 ? (
                    <option value="">មិនមានថ្នាក់</option>
                  ) : (
                    classes.map((c) => (
                      <option key={c.id} value={c.class_name}>
                        ថ្នាក់ {c.class_name}
                      </option>
                    ))
                  )}
                </Select>
              </div>
            )}

            {/* 2. Teacher Selector (for teacher timetable) */}
            {activeReportId === 'teacher_timetable' && (
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  ជ្រើសរើសគ្រូបង្រៀន
                </label>
                <Select
                  value={selectedTeacherId}
                  onChange={(e) => setSelectedTeacherId(e.target.value)}
                  className="w-60 bg-blue-50/50 border-blue-300 font-medium"
                >
                  {teachers.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name_kh} ({t.spec1}{t.spec2 ? ` - ${t.spec2}` : ''})
                    </option>
                  ))}
                </Select>
              </div>
            )}

            {/* 3. Term Selector */}
            {activeReportId !== 'annual_ranking' &&
              activeReportId !== 'honor_roll' &&
              activeReportId !== 'class_timetable' &&
              activeReportId !== 'teacher_timetable' &&
              activeReportId !== 'master_timetable' && (
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    ឆមាស
                  </label>
                  <Select
                    value={selectedTerm}
                    onChange={(e) => handleTermChange(e.target.value as '1' | '2')}
                    className="w-36"
                  >
                    <option value="1">ឆមាសទី ១</option>
                    <option value="2">ឆមាសទី ២</option>
                  </Select>
                </div>
              )}

            {/* 4. Month Dropdown Filter */}
            {(activeReportId === 'monthly_ranking' ||
              activeReportId === 'wide_score_sheet' ||
              activeReportId === 'monthly_attendance_grid') && (
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  ជ្រើសរើសខែ
                </label>
                <Select
                  value={selectedMonth}
                  onChange={(e) => setSelectedMonth(e.target.value)}
                  className="w-52 bg-blue-50/50 border-blue-300 font-medium"
                >
                  {currentTermMonths.map((m) => (
                    <option key={m.id} value={m.id}>
                      {formatMonthName(m.month_name_kh)}
                    </option>
                  ))}
                </Select>
              </div>
            )}

            {/* 4b. Honor Roll Period Selector */}
            {activeReportId === 'honor_roll' && (
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  ជ្រើសរើសរយៈពេល
                </label>
                <Select
                  value={honorPeriod}
                  onChange={(e) => setHonorPeriod(e.target.value)}
                  className="w-52 bg-blue-50/50 border-blue-300 font-medium"
                >
                  {(['1', '2'] as const).map((t) => (
                    <optgroup key={t} label={`ឆមាសទី ${toKhmerNum(t)}`}>
                      {honorPeriodOptions
                        .filter((o) => o.group === `ឆមាសទី ${toKhmerNum(t)}`)
                        .map((o) => (
                          <option key={o.id} value={o.id}>
                            {o.label}
                          </option>
                        ))}
                    </optgroup>
                  ))}
                  <option value="annual">ប្រចាំឆ្នាំ</option>
                </Select>
              </div>
            )}

            {/* 5. Batch Report Cards: Student Switcher */}
            {activeReportId === 'batch_report_cards' && batchStudentsData.length > 0 && (
              <div className="flex items-center space-x-2 pt-4">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={batchStudentIndex === 0}
                  onClick={() => setBatchStudentIndex((prev) => Math.max(0, prev - 1))}
                  className="h-8 px-2 text-xs"
                >
                  <ChevronLeft className="h-3.5 w-3.5 mr-0.5" />
                  មុន
                </Button>
                <span className="text-xs font-semibold text-slate-700 px-1">
                  សិស្ស {toKhmerNum(batchStudentIndex + 1)} / {toKhmerNum(batchStudentsData.length)} ({currentBatchStudent.nameKh})
                </span>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={batchStudentIndex >= batchStudentsData.length - 1}
                  onClick={() => setBatchStudentIndex((prev) => Math.min(batchStudentsData.length - 1, prev + 1))}
                  className="h-8 px-2 text-xs"
                >
                  បន្ទាប់
                  <ChevronRight className="h-3.5 w-3.5 ml-0.5" />
                </Button>
              </div>
            )}

            {/* 7. Semester Exam Indicator Badge */}
            {activeReportId === 'semester_exam_result' && (
              <div className="pt-4">
                <Badge variant="warning" className="px-3 py-1.5 text-xs font-semibold bg-amber-100 text-amber-900 border-amber-300">
                  ការប្រឡងឆមាសទី {toKhmerNum(selectedTerm)} (Semester Exam)
                </Badge>
              </div>
            )}
          </div>

          <div className="text-xs text-slate-500 font-medium lg:text-right">
            <span>ទម្រង់ទំព័រគំរូ៖ </span>
            <span className="font-bold text-slate-900">{activeReport.paperSize}</span>
          </div>
        </CardContent>
      </Card>
      )}

      {/* Dynamic @page configuration based on selected active report */}
      <style
        dangerouslySetInnerHTML={{
          __html: `
            @media print {
              @page {
                size: ${
                  activeReport.paperSize === 'A3 Landscape'
                    ? 'A3 landscape'
                    : activeReport.paperSize === 'A4 Landscape'
                    ? 'A4 landscape'
                    : 'A4 portrait'
                } !important;
                margin: 1cm !important;
              }
            }
          `,
        }}
      />

      {/* 5. Custom Standalone Report Components (Planning & Year-End Subject Results) */}
      {isCustomReportView ? (
        <div className="space-y-6 print-container">
          {activeReportId === 'student_age_demographics' && (
            <StudentAgeDemographicsReport
              students={students}
              academicYearName={academicYearName}
              startDate={activeYear?.start_date || '2026-11-01'}
              startYear={parseInt(activeYear?.start_date?.slice(0, 4) || '2026', 10) || 2026}
            />
          )}
          {activeReportId === 'student_dropout_summary' && (
            <StudentDropoutReport
              students={students}
              academicYearName={academicYearName}
            />
          )}
          {activeReportId === 'year_end_subject_results' && (
            <YearEndSubjectResultsReport
              students={students}
              classes={classes}
              subjects={subjects}
              termMonths={termMonths}
              scores={scores}
              academicYearName={academicYearName}
              homeroomOnly={isScopedToHomeroom}
            />
          )}
          {activeReportId === 'staff_teacher_demographics' && (
            <StaffTeacherDemographicsReport
              teachers={teachers}
              timetableEntries={timetableEntries}
              academicYearName={academicYearName}
            />
          )}
          {activeReportId === 'class_nominal_roll' && (
            <ClassNominalRollReport
              students={students}
              classes={classes}
              academicYearName={academicYearName}
              homeroomOnly={isScopedToHomeroom}
            />
          )}
          {activeReportId === 'school_wide_academic_summary' && (
            <SchoolWideAcademicSummaryReport
              classes={classes}
              students={students}
              subjects={subjects}
              termMonths={termMonths}
              scores={scores}
              academicYearName={academicYearName}
            />
          )}
          {activeReportId === 'grade9_diploma_candidates' && (
            <Grade9DiplomaCandidatesReport
              classes={classes}
              students={students}
              subjects={subjects}
              termMonths={termMonths}
              scores={scores}
              attendanceRows={attendanceRows}
              academicYearName={academicYearName}
              homeroomOnly={isScopedToHomeroom}
            />
          )}
          {activeReportId === 'emis_subject_score_distribution' && (
            <EmisSubjectScoreDistributionReport
              students={students}
              classes={classes}
              subjects={subjects}
              termMonths={termMonths}
              scores={scores}
              academicYearName={academicYearName}
            />
          )}
        </div>
      ) : (
        /* Printable Report Preview */
        <div className="print-container">
        <div className="bg-white border border-slate-300 p-6 sm:p-8 rounded-xl shadow-sm text-slate-900 print-card">
          {/* Header (Honor Roll renders its own full poster header inside the golden frame) */}
          {activeReportId !== 'honor_roll' && (
          <>
          <div className="flex justify-between items-start text-center mb-4 print:mb-2 border-b pb-3 print:pb-1.5 border-slate-200">
            <div className="text-left text-xs print:text-[8.5pt]">
              <br /><p className="font-moul text-sm print:text-[11pt] text-slate-700">{getSchoolSettings().district_line_kh}</p>
              <h3 className="font-semibold text-blue-900 mt-1">{getSchoolSettings().school_name_kh}</h3>
            </div>
            <div className="text-center text-xs print:text-[8.5pt]">
              <p className="font-moul text-sm print:text-[10pt] text-slate-800">ព្រះរាជាណាចក្រកម្ពុជា</p>
              <p className="font-moul text-xs print:text-[8pt] text-slate-700 mt-0.5">ជាតិ សាសនា ព្រះមហាក្សត្រ</p>
              <div className="flex justify-center mt-0.5">
                <span className="inline-block w-14 border-b border-slate-400"></span>
              </div>
            </div>
          </div>

          {/* Title based on active report and filter */}
          <div className="text-center mb-4 print:mb-2">
            <h2 className="font-moul text-base text-blue-900">
              {activeReportId === 'monthly_ranking'
                ? `ចំណាត់ថ្នាក់សិស្សប្រចាំ${formatMonthName(currentMonthObj?.month_name_kh)} - ថ្នាក់ ${selectedClass}`
                : activeReportId === 'semester_exam_result'
                ? `លទ្ធផល និងចំណាត់ថ្នាក់ប្រឡងឆមាសទី ${toKhmerNum(selectedTerm)} - ថ្នាក់ ${selectedClass}`
                : activeReportId === 'semester_ranking'
                ? `ចំណាត់ថ្នាក់សិស្សប្រចាំឆមាសទី ${toKhmerNum(selectedTerm)} (រួម) - ថ្នាក់ ${selectedClass}`
                : activeReportId === 'annual_ranking'
                ? `ចំណាត់ថ្នាក់សិស្សប្រចាំឆ្នាំ - ថ្នាក់ ${selectedClass}`
                : activeReportId === 'wide_score_sheet'
                ? `តារាងស្រង់ពិន្ទុទូទៅគ្រប់មុខវិជ្ជា (${formatMonthName(currentMonthObj?.month_name_kh)}) - ថ្នាក់ ${selectedClass}`
                : activeReportId === 'batch_report_cards'
                ? `ព្រឹត្តិបត្រពិន្ទុផ្លូវការសិស្ស (ឆមាសទី ${toKhmerNum(selectedTerm)}) - ថ្នាក់ ${selectedClass}`
                : activeReportId === 'class_timetable'
                ? `កាលវិភាគបង្រៀនប្រចាំសប្តាហ៍ - ថ្នាក់ ${selectedClass}`
                : activeReportId === 'teacher_timetable'
                ? `កាលវិភាគរបស់គ្រូ - ${selectedTeacherObj?.name_kh || '-'} (ឯកទេស៖ ${selectedTeacherObj?.spec1 || '-'})`
                : activeReportId === 'master_timetable'
                ? `កាលវិភាគរួម - ឆ្នាំសិក្សា ${academicYearName}`
                : activeReportId === 'monthly_attendance_grid'
                ? `តារាងវត្តមានសិស្សប្រចាំ${formatMonthName(currentMonthObj?.month_name_kh)} - ថ្នាក់ ${selectedClass}`
                : activeReportId === 'chronic_absenteeism'
                ? `របាយការណ៍សិស្សប្រឈមនឹងការបោះបង់ការសិក្សា (Early Warning) - ថ្នាក់ ${selectedClass}`
                : `${currentHonorPeriod.title} - ថ្នាក់ ${selectedClass}`}
            </h2>
            <p className="text-xs text-slate-600 mt-1">
              {activeReportId === 'annual_ranking'
                ? `ឆ្នាំសិក្សា ${academicYearName} (ឆមាសទី១ និងឆមាសទី២)`
                : activeReportId === 'semester_exam_result'
                ? `ឆ្នាំសិក្សា ${academicYearName} (ការប្រឡងបញ្ចប់ឆមាសផ្លូវការ - Semester Exam)`
                : activeReportId === 'teacher_timetable'
                ? `ទូរស័ព្ទ: ${selectedTeacherObj?.phone || '-'} | បន្ទុកម៉ោងបង្រៀន: ${toKhmerNum(selectedTeacherHours)} ម៉ោង/សប្តាហ៍`
                : activeReportId === 'master_timetable'
                ? `កាលវិភាគរួមគ្រូបង្រៀនទូទាំងសាលា (ព្រឹក ៤ ម៉ោង និងល្ងាច ៤ ម៉ោង)`
                : activeReportId === 'honor_roll'
                ? `ឆ្នាំសិក្សា ${academicYearName} - សិស្សចំណាត់ថ្នាក់លេខ ១ ដល់លេខ ៥`
                : `ឆ្នាំសិក្សា ${academicYearName} (ឆមាសទី ${toKhmerNum(selectedTerm)})`}
            </p>
          </div>
          </>
          )}

          {/* 1. MONTHLY RANKING */}
          {activeReportId === 'monthly_ranking' && (
            <div className="overflow-x-auto rounded-lg border border-slate-300 mb-6">
              {monthlyScoredSubjects.length >= 4 && (
                <style dangerouslySetInnerHTML={{ __html: `
                  @media print {
                    @page { size: A4 landscape; margin: 8mm; }
                  }
                ` }} />
              )}
              <table className="w-full text-xs print:text-[8.5pt] text-left">
                <thead className="bg-slate-100 text-slate-800 font-bold border-b border-slate-300">
                  <tr>
                    <th className="p-2 print:p-1 text-center w-12">ចំណាត់ថ្នាក់</th>
                    <th className="p-2 print:p-1 whitespace-nowrap">អត្តលេខ</th>
                    <th className="p-2 print:p-1 whitespace-nowrap">គោត្តនាម និងនាម</th>
                    <th className="p-2 print:p-1 text-center">ភេទ</th>
                    {monthlyScoredSubjects.map((subj) => (
                      <th
                        key={subj.id}
                        className="p-1.5 print:p-1 text-center text-[10.5px] print:text-[7.5pt] leading-tight min-w-[44px] border-l border-slate-200 bg-blue-50/40"
                        title={subj.name}
                      >
                        {subj.name}
                      </th>
                    ))}
                    <th className="p-2 print:p-1 text-center border-l border-slate-200 whitespace-nowrap">ពិន្ទុសរុប</th>
                    <th className="p-2 print:p-1 text-center whitespace-nowrap">មធ្យមភាគ (៥០)</th>
                    <th className="p-2 print:p-1 text-center whitespace-nowrap">និទ្ទេស</th>
                    <th className="p-2 print:p-1 text-center whitespace-nowrap">និទ្ទេសABC</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {monthlyRankingData.length === 0 ? (
                    <tr>
                      <td colSpan={8 + monthlyScoredSubjects.length} className="p-6 text-center text-slate-400">
                        មិនមានទិន្នន័យសិស្សក្នុងថ្នាក់នេះទេ
                      </td>
                    </tr>
                  ) : (
                    monthlyRankingData.map((r) => (
                      <tr key={r.code} className="hover:bg-slate-50/60">
                        <td className="p-2 print:p-1 text-center font-bold font-sans">
                          {r.rank === 1 ? (
                            <span className="inline-flex items-center justify-center h-6 w-6 print:h-5 print:w-5 rounded-full bg-amber-400 text-slate-900 font-bold">
                              {toKhmerNum(r.rank)}
                            </span>
                          ) : r.rank === 2 ? (
                            <span className="inline-flex items-center justify-center h-6 w-6 print:h-5 print:w-5 rounded-full bg-slate-300 text-slate-800 font-bold">
                              {toKhmerNum(r.rank)}
                            </span>
                          ) : r.rank === 3 ? (
                            <span className="inline-flex items-center justify-center h-6 w-6 print:h-5 print:w-5 rounded-full bg-amber-700/60 text-white font-bold">
                              {toKhmerNum(r.rank)}
                            </span>
                          ) : (
                            toKhmerNum(r.rank)
                          )}
                        </td>
                        <td className="p-2 print:p-1 font-sans font-medium text-blue-700 whitespace-nowrap">{r.code}</td>
                        <td className="p-2 print:p-1 font-semibold text-slate-900 whitespace-nowrap">{r.name}</td>
                        <td className="p-2 print:p-1 text-center">{r.gender}</td>
                        {monthlyScoredSubjects.map((subj) => {
                          const letter = subj.id ? (r.subjectGrades[subj.id] || '—') : '—';
                          return (
                            <td
                              key={subj.id}
                              className={`p-1.5 print:p-1 text-center font-sans border-l border-slate-200 ${getGradeLetterClass(letter)}`}
                            >
                              {letter}
                            </td>
                          );
                        })}
                        <td className="p-2 print:p-1 text-center font-sans text-slate-700 border-l border-slate-200">{toKhmerNum(r.rawTotal)}</td>
                        <td className="p-2 print:p-1 text-center font-bold font-sans text-blue-800">{toKhmerNum(r.avg50)}</td>
                        <td className="p-2 print:p-1 text-center font-semibold text-emerald-700 whitespace-nowrap">{r.gradeKh}</td>
                        <td className={`p-2 print:p-1 text-center font-sans ${getGradeLetterClass(r.gradeEn)}`}>{r.gradeEn}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}

          {/* 2. SEMESTER EXAM RESULT */}
          {activeReportId === 'semester_exam_result' && (
            <div className="overflow-x-auto rounded-lg border border-amber-300 mb-6 bg-amber-50/10">
              <table className="w-full text-xs text-left">
                <thead className="bg-amber-100/70 text-amber-950 font-bold border-b border-amber-300">
                  <tr>
                    <th className="p-2.5 text-center w-14">ចំណាត់ថ្នាក់</th>
                    <th className="p-2.5">អត្តលេខ</th>
                    <th className="p-2.5">គោត្តនាម និងនាម</th>
                    <th className="p-2.5 text-center">ភេទ</th>
                    <th className="p-2.5 text-center">ពិន្ទុប្រឡងសរុប</th>
                    <th className="p-2.5 text-center">មធ្យមភាគប្រឡង (៥០)</th>
                    <th className="p-2.5 text-center">និទ្ទេស</th>
                    <th className="p-2.5 text-center">និទ្ទេសABC</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-amber-100">
                  {semesterExamData.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="p-6 text-center text-slate-400">
                        មិនមានទិន្នន័យសិស្សក្នុងថ្នាក់នេះទេ
                      </td>
                    </tr>
                  ) : (
                    semesterExamData.map((r) => (
                      <tr key={r.code} className="hover:bg-amber-50/40">
                        <td className="p-2.5 text-center font-bold font-sans">
                          {r.rank === 1 ? (
                            <span className="inline-flex items-center justify-center h-6 w-6 rounded-full bg-amber-400 text-slate-900 font-bold">
                              {toKhmerNum(r.rank)}
                            </span>
                          ) : r.rank === 2 ? (
                            <span className="inline-flex items-center justify-center h-6 w-6 rounded-full bg-slate-300 text-slate-800 font-bold">
                              {toKhmerNum(r.rank)}
                            </span>
                          ) : r.rank === 3 ? (
                            <span className="inline-flex items-center justify-center h-6 w-6 rounded-full bg-amber-700/60 text-white font-bold">
                              {toKhmerNum(r.rank)}
                            </span>
                          ) : (
                            toKhmerNum(r.rank)
                          )}
                        </td>
                        <td className="p-2.5 font-sans font-medium text-blue-700">{r.code}</td>
                        <td className="p-2.5 font-semibold text-slate-900">{r.name}</td>
                        <td className="p-2.5 text-center">{r.gender}</td>
                        <td className="p-2.5 text-center font-sans font-semibold text-slate-800">
                          {toKhmerNum(r.rawExam)} / {toKhmerNum(r.maxExam)}
                        </td>
                        <td className="p-2.5 text-center font-bold font-sans text-amber-800">
                          {toKhmerNum(r.avg50)}
                        </td>
                        <td className="p-2.5 text-center font-semibold text-emerald-700">{r.gradeKh}</td>
                        <td className="p-2.5 text-center font-bold font-sans text-slate-800">{r.gradeEn}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}

          {/* 3. SEMESTER COMBINED RANKING */}
          {activeReportId === 'semester_ranking' && (
            <div className="overflow-x-auto rounded-lg border border-slate-300 mb-6">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-100 text-slate-800 font-bold border-b border-slate-300">
                  <tr>
                    <th className="p-2.5 text-center w-14">ចំណាត់ថ្នាក់</th>
                    <th className="p-2.5">អត្តលេខ</th>
                    <th className="p-2.5">គោត្តនាម និងនាម</th>
                    <th className="p-2.5 text-center">ភេទ</th>
                    <th className="p-2.5 text-center">មធ្យមភាគខែ (៥០)</th>
                    <th className="p-2.5 text-center">មធ្យមភាគប្រឡង (៥០)</th>
                    <th className="p-2.5 text-center bg-blue-50 text-blue-900">មធ្យមភាគឆមាស (៥០)</th>
                    <th className="p-2.5 text-center">និទ្ទេស</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {semesterCombinedData.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="p-6 text-center text-slate-400">
                        មិនមានទិន្នន័យសិស្សក្នុងថ្នាក់នេះទេ
                      </td>
                    </tr>
                  ) : (
                    semesterCombinedData.map((r) => (
                      <tr key={r.code} className="hover:bg-slate-50/60">
                        <td className="p-2.5 text-center font-bold font-sans">
                          {r.rank === 1 ? (
                            <span className="inline-flex items-center justify-center h-6 w-6 rounded-full bg-amber-400 text-slate-900 font-bold">
                              {toKhmerNum(r.rank)}
                            </span>
                          ) : (
                            toKhmerNum(r.rank)
                          )}
                        </td>
                        <td className="p-2.5 font-sans font-medium text-blue-700">{r.code}</td>
                        <td className="p-2.5 font-semibold text-slate-900">{r.name}</td>
                        <td className="p-2.5 text-center">{r.gender}</td>
                        <td className="p-2.5 text-center font-sans text-slate-600">{toKhmerNum(r.monthlyAvg)}</td>
                        <td className="p-2.5 text-center font-sans text-amber-700">{toKhmerNum(r.examAvg)}</td>
                        <td className="p-2.5 text-center font-bold font-sans text-blue-800 bg-blue-50/50">
                          {toKhmerNum(r.semAvg)}
                        </td>
                        <td className="p-2.5 text-center font-semibold text-emerald-700">{r.gradeKh} ({r.gradeEn})</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}

          {/* 4. ANNUAL RANKING */}
          {activeReportId === 'annual_ranking' && (
            <div className="overflow-x-auto rounded-lg border border-slate-300 mb-6">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-100 text-slate-800 font-bold border-b border-slate-300">
                  <tr>
                    <th className="p-2.5 text-center w-14">ចំណាត់ថ្នាក់</th>
                    <th className="p-2.5">អត្តលេខ</th>
                    <th className="p-2.5">គោត្តនាម និងនាម</th>
                    <th className="p-2.5 text-center">ភេទ</th>
                    <th className="p-2.5 text-center">ឆមាសទី ១ (៥០)</th>
                    <th className="p-2.5 text-center">ឆមាសទី ២ (៥០)</th>
                    <th className="p-2.5 text-center bg-blue-50 text-blue-900">មធ្យមភាគប្រចាំឆ្នាំ (៥០)</th>
                    <th className="p-2.5 text-center">លទ្ធផល</th>
                    <th className="p-2.5 text-center">និទ្ទេសកិត្តិយស</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {annualRankingData.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="p-6 text-center text-slate-400">
                        មិនមានទិន្នន័យសិស្សក្នុងថ្នាក់នេះទេ
                      </td>
                    </tr>
                  ) : (
                    annualRankingData.map((r) => (
                      <tr key={r.code} className="hover:bg-slate-50/60">
                        <td className="p-2.5 text-center font-bold font-sans">
                          {r.rank === 1 ? (
                            <span className="inline-flex items-center justify-center h-6 w-6 rounded-full bg-amber-400 text-slate-900 font-bold">
                              {toKhmerNum(r.rank)}
                            </span>
                          ) : (
                            toKhmerNum(r.rank)
                          )}
                        </td>
                        <td className="p-2.5 font-sans font-medium text-blue-700">{r.code}</td>
                        <td className="p-2.5 font-semibold text-slate-900">{r.name}</td>
                        <td className="p-2.5 text-center">{r.gender}</td>
                        <td className="p-2.5 text-center font-sans text-slate-600">{toKhmerNum(r.term1Avg)}</td>
                        <td className="p-2.5 text-center font-sans text-slate-600">{toKhmerNum(r.term2Avg)}</td>
                        <td className="p-2.5 text-center font-bold font-sans text-blue-800 bg-blue-50/50">
                          {toKhmerNum(r.annualAvg)}
                        </td>
                        <td className="p-2.5 text-center">
                          <Badge
                            variant="default"
                            className={r.result === 'ជាប់' ? 'bg-emerald-600 text-white font-semibold' : 'bg-rose-600 text-white font-semibold'}
                          >
                            {r.result}
                          </Badge>
                        </td>
                        <td className="p-2.5 text-center font-semibold text-slate-700">{r.honor}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}

          {/* 5. WIDE MONTH-BY-MONTH SCORE SHEET (Ledger) */}
          {activeReportId === 'wide_score_sheet' && (
            <div className="overflow-x-auto rounded-lg border border-slate-300 mb-6 text-[11px] print:overflow-visible print:border-none print:m-0">
              <table className="w-full text-left border-collapse print:text-[7.5pt]">
                <thead className="bg-slate-100 text-slate-800 font-bold border-b border-slate-300">
                  <tr>
                    <th className="p-2 text-center w-8 border-r border-slate-200">ល.រ</th>
                    <th className="p-2 border-r border-slate-200">អត្តលេខ</th>
                    <th className="p-2 border-r border-slate-200 whitespace-nowrap">គោត្តនាម និងនាម</th>
                    <th className="p-2 text-center border-r border-slate-200">ភេទ</th>
                    {subjects.map((subj) => (
                      <th key={subj.id || subj.code} className="p-1.5 text-center border-r border-slate-200 whitespace-nowrap" title={subj.name}>
                        {subj.code} ({toKhmerNum(getSubjectMaxForClass(subj, currentClassObj?.grade_level || 7))})
                      </th>
                    ))}
                    <th className="p-2 text-center bg-blue-50/70 border-r border-slate-200 font-bold text-blue-900 whitespace-nowrap">
                      សរុប
                    </th>
                    <th className="p-2 text-center bg-blue-100 text-blue-950 font-bold whitespace-nowrap">
                      មធ្យមភាគ (៥០)
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 font-sans">
                  {wideScoreData.length === 0 ? (
                    <tr>
                      <td colSpan={6 + subjects.length} className="p-6 text-center text-slate-400 font-sans">
                        មិនមានទិន្នន័យសិស្សក្នុងថ្នាក់នេះទេ
                      </td>
                    </tr>
                  ) : (
                    wideScoreData.map((r, idx) => (
                      <tr key={r.code} className="hover:bg-slate-50/60 text-slate-800">
                        <td className="p-2 text-center border-r border-slate-200 font-semibold">{toKhmerNum(idx + 1)}</td>
                        <td className="p-2 border-r border-slate-200 text-blue-700 font-medium">{r.code}</td>
                        <td className="p-2 border-r border-slate-200 font-sans font-semibold text-slate-900 whitespace-nowrap">{r.name}</td>
                        <td className="p-2 text-center border-r border-slate-200 font-sans">{r.gender}</td>
                        {subjects.map((subj) => {
                          const sId = subj.id || '';
                          const val = r.subjScores[sId];
                          return (
                            <td key={sId || subj.code} className="p-1.5 text-center border-r border-slate-200">
                              {val !== null && val !== undefined ? toKhmerNum(val) : <span className="text-slate-300">-</span>}
                            </td>
                          );
                        })}
                        <td className="p-2 text-center bg-blue-50/50 border-r border-slate-200 font-bold text-blue-800">
                          {toKhmerNum(r.totalRaw)}
                        </td>
                        <td className="p-2 text-center bg-blue-50 font-bold text-blue-900">
                          {toKhmerNum(r.avg50)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}

          {/* 6. BATCH REPORT CARDS (Individual Student Transcript Preview) */}
          {activeReportId === 'batch_report_cards' && (
            <div className="space-y-4 mb-6">
              <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/60 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div>
                  <span className="text-slate-400 block text-[10px]">គោត្តនាម និងនាម</span>
                  <span className="font-bold text-slate-900 text-sm">{currentBatchStudent.nameKh}</span>
                  <span className="text-slate-500 block text-[11px] font-sans">{currentBatchStudent.nameEn}</span>
                </div>
                <div>
                  <span className="text-slate-400 block text-[10px]">អត្តលេខ / ភេទ</span>
                  <span className="font-semibold text-blue-700 font-sans">{currentBatchStudent.code}</span>
                  <span className="text-slate-700 block text-xs">ភេទ {currentBatchStudent.gender}</span>
                </div>
                <div>
                  <span className="text-slate-400 block text-[10px]">ថ្ងៃខែឆ្នាំកំណើត</span>
                  <span className="font-medium text-slate-800">{currentBatchStudent.dob}</span>
                  <span className="text-slate-500 block text-[11px]">ថ្នាក់ {currentBatchStudent.className}</span>
                </div>
                <div>
                  <span className="text-slate-400 block text-[10px]">ចំណាត់ថ្នាក់ & មធ្យមភាគ</span>
                  <span className="font-bold text-amber-700 text-sm">
                    លេខ {toKhmerNum(currentBatchStudent.rank)} / {toKhmerNum(currentBatchStudent.totalStudents)}
                  </span>
                  <span className="text-blue-800 font-bold block text-xs">
                    មធ្យមភាគ {toKhmerNum(currentBatchStudent.semesterAvg)} / ៥០
                  </span>
                </div>
              </div>

              <div className="overflow-x-auto rounded-lg border border-slate-300">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-100 text-slate-800 font-bold border-b border-slate-300">
                    <tr>
                      <th className="p-2.5">មុខវិជ្ជា</th>
                      <th className="p-2.5 text-center">ពិន្ទុអតិបរមា</th>
                      <th className="p-2.5 text-center">មធ្យមភាគខែ</th>
                      <th className="p-2.5 text-center">ពិន្ទុប្រឡងឆមាស</th>
                      <th className="p-2.5 text-center bg-blue-50 text-blue-900 font-bold">មធ្យមភាគឆមាស</th>
                      <th className="p-2.5 text-center">និទ្ទេស</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {currentBatchStudent.subjects.map((s) => (
                      <tr key={s.id || s.name} className="hover:bg-slate-50/60">
                        <td className="p-2.5 font-semibold text-slate-900">{s.name}</td>
                        <td className="p-2.5 text-center font-sans text-slate-500">{toKhmerNum(s.max)}</td>
                        <td className="p-2.5 text-center font-sans text-slate-700">{toKhmerNum(s.monthly)}</td>
                        <td className="p-2.5 text-center font-sans text-amber-700 font-semibold">{toKhmerNum(s.exam)}</td>
                        <td className="p-2.5 text-center font-sans font-bold text-blue-800 bg-blue-50/40">{toKhmerNum(s.semAvg)}</td>
                        <td className="p-2.5 text-center font-semibold text-emerald-700">{s.grade}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="p-3 bg-slate-50 rounded-lg border border-slate-200 text-xs flex flex-col sm:flex-row justify-between gap-2">
                <div>
                  <span className="font-semibold text-slate-700">ការវាយតម្លៃរបស់គ្រូបន្ទុកថ្នាក់៖ </span>
                  <span className="text-slate-600">{currentBatchStudent.teacherRemark}</span>
                </div>
                <div className="flex items-center space-x-3 text-slate-600 shrink-0">
                  <span>វត្តមាន៖ <strong className="text-emerald-700">{toKhmerNum(currentBatchStudent.attendance.present)}</strong></span>
                  <span>ច្បាប់៖ <strong className="text-amber-700">{toKhmerNum(currentBatchStudent.attendance.permission)}</strong></span>
                  <span>ឥតច្បាប់៖ <strong className="text-red-700">{toKhmerNum(currentBatchStudent.attendance.absent)}</strong></span>
                </div>
              </div>
            </div>
          )}

          {/* 7. CLASS TIMETABLE GRID */}
          {activeReportId === 'class_timetable' && (
            <div className="space-y-2 mb-4">
              <div className="flex justify-between items-center text-xs print:text-[8.5pt]">
                <div className="text-left font-semibold text-slate-800">
                  <span className="text-slate-500 font-normal">គ្រូបន្ទុកថ្នាក់៖ </span>
                  <span className="font-bold text-blue-900">{currentClassObj?.homeroom || 'មិនទាន់កំណត់'}</span>
                </div>
                <div className="text-right text-slate-500 text-[11px] print:text-[8pt]">
                  <span>បន្ទប់សិក្សា៖ </span>
                  <span className="font-bold text-slate-800 font-sans">{currentClassObj?.room || `បន្ទប់ ${selectedClass}`}</span>
                </div>
              </div>

              <div className="overflow-x-auto rounded-lg border border-slate-300 text-xs print:overflow-visible print:border-none print:m-0">
                <table className="w-full text-center border-collapse">
                  <thead className="bg-slate-100 text-slate-800 font-bold border-b border-slate-300">
                    <tr>
                      <th className="p-2 w-24 print:w-20 min-w-[80px] border-r border-slate-300 print:text-[8pt] text-center whitespace-nowrap">ម៉ោងសិក្សា</th>
                      {TIMETABLE_DAYS.map((day) => (
                        <th key={day} className="p-2 border-r border-slate-300 last:border-r-0 print:text-[8.5pt]">
                          {day}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    <tr className="bg-blue-100/70 border-y border-blue-200">
                      <td colSpan={7} className="py-0.5 px-3 text-center font-bold text-blue-900 text-xs print:text-[8pt]">
                        ពេលព្រឹក ({toKhmerNum(morningPeriods.length)} ម៉ោងសិក្សា)
                      </td>
                    </tr>
                    {morningPeriods.map((period) => (
                      <tr key={period.id} className="hover:bg-slate-50/50">
                        <td className="p-1 border-r border-slate-300 bg-slate-50/80 font-sans font-semibold text-slate-800 text-xs print:text-[8pt] text-center whitespace-nowrap w-24 print:w-20">
                          {formatPeriodTime(period.start_time)}-{formatPeriodTime(period.end_time)}
                        </td>
                        {TIMETABLE_DAYS.map((_, dayIdx) => {
                          const cell = classTimetableMap.get(`${period.id}_${dayIdx + 1}`);
                          return (
                            <td key={dayIdx} className="p-1 border-r border-slate-300 last:border-r-0 align-middle">
                              {cell ? (
                                <div className="py-1 px-1 rounded bg-blue-50/70 border border-blue-100 print:bg-transparent print:border-none print:p-0">
                                  <p className="font-bold text-blue-900 font-sans text-sm print:text-[10pt] leading-tight">{cell.subject_code}</p>
                                  <p className="text-[10px] print:text-[7.5pt] text-slate-600 mt-0.5 leading-tight truncate">{cell.teacher_name}</p>
                                </div>
                              ) : (
                                <span className="text-slate-300 text-xs">-</span>
                              )}
                            </td>
                          );
                        })}
                      </tr>
                    ))}

                    <tr className="bg-amber-100/70 border-y border-amber-200">
                      <td colSpan={7} className="py-0.5 px-3 text-center font-bold text-amber-900 text-xs print:text-[8pt]">
                        ពេលរសៀល ({toKhmerNum(afternoonPeriods.length)} ម៉ោងសិក្សា)
                      </td>
                    </tr>
                    {afternoonPeriods.map((period) => (
                      <tr key={period.id} className="hover:bg-slate-50/50">
                        <td className="p-1 border-r border-slate-300 bg-slate-50/80 font-sans font-semibold text-slate-800 text-xs print:text-[8pt] text-center whitespace-nowrap w-24 print:w-20">
                          {formatPeriodTime(period.start_time)}-{formatPeriodTime(period.end_time)}
                        </td>
                        {TIMETABLE_DAYS.map((_, dayIdx) => {
                          const cell = classTimetableMap.get(`${period.id}_${dayIdx + 1}`);
                          return (
                            <td key={dayIdx} className="p-1 border-r border-slate-300 last:border-r-0 align-middle">
                              {cell ? (
                                <div className="py-1 px-1 rounded bg-amber-50/50 border border-amber-100 print:bg-transparent print:border-none print:p-0">
                                  <p className="font-bold text-amber-900 font-sans text-sm print:text-[10pt] leading-tight">{cell.subject_code}</p>
                                  <p className="text-[10px] print:text-[7.5pt] text-slate-600 mt-0.5 leading-tight truncate">{cell.teacher_name}</p>
                                </div>
                              ) : (
                                <span className="text-slate-300 text-xs">-</span>
                              )}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="mt-2.5 pt-2 border-t border-slate-200 text-xs print:text-[7.5pt] text-slate-700 page-break-avoid">
                <div className="flex items-center gap-1.5 font-bold text-slate-800 mb-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-blue-600 inline-block"></span>
                  <span>អក្សរកាត់មុខវិជ្ជា (Subject Abbreviations)៖</span>
                </div>
                <div className="flex flex-wrap gap-x-2.5 gap-y-0.5 text-slate-600 leading-normal">
                  {subjects.map((item, idx) => (
                    <span key={item.id || item.code} className="inline-flex items-center">
                      <strong className="text-blue-900 font-sans font-bold mr-0.5">{item.code}</strong>
                      <span>-{item.name}</span>
                      {idx < subjects.length - 1 && <span className="text-slate-300 ml-2.5">|</span>}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* 8. TEACHER TIMETABLE */}
          {activeReportId === 'teacher_timetable' && (
            <div className="space-y-2 mb-4">
              <div className="p-2 bg-blue-50 rounded-lg border border-blue-200 flex flex-col sm:flex-row sm:items-center justify-between text-xs print:text-[8pt] text-blue-900 gap-1.5 print:bg-transparent print:border-none print:p-0">
                <div className="flex items-center space-x-2">
                  <Clock className="h-3.5 w-3.5 text-blue-600 shrink-0 print:hidden" />
                  <span>
                    គ្រូបង្រៀន៖ <strong>{selectedTeacherObj?.name_kh || '-'}</strong> (ឯកទេស៖ {selectedTeacherObj?.spec1 || '-'})
                  </span>
                </div>
                <div>
                  <span>
                    ម៉ោងបង្រៀនសរុប៖ <strong>{toKhmerNum(selectedTeacherHours)} ម៉ោង/សប្តាហ៍</strong>
                  </span>
                </div>
              </div>

              <div className="overflow-x-auto rounded-lg border border-slate-300 text-xs print:overflow-visible print:border-none print:m-0">
                <table className="w-full text-center border-collapse">
                  <thead className="bg-slate-100 text-slate-800 font-bold border-b border-slate-300">
                    <tr>
                      <th className="p-2 w-24 print:w-20 min-w-[80px] border-r border-slate-300 print:text-[8pt] text-center whitespace-nowrap">ម៉ោងសិក្សា</th>
                      {TIMETABLE_DAYS.map((day) => (
                        <th key={day} className="p-2 border-r border-slate-300 last:border-r-0 print:text-[8.5pt]">
                          {day}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    <tr className="bg-blue-100/70 border-y border-blue-200">
                      <td colSpan={7} className="py-0.5 px-3 text-center font-bold text-blue-900 text-xs print:text-[8pt]">
                        ពេលព្រឹក ({toKhmerNum(morningPeriods.length)} ម៉ោងសិក្សា)
                      </td>
                    </tr>
                    {morningPeriods.map((period) => (
                      <tr key={period.id}>
                        <td className="p-1 border-r border-slate-300 bg-slate-50 font-sans font-semibold text-slate-800 text-xs print:text-[8pt] text-center whitespace-nowrap w-24 print:w-20">
                          {formatPeriodTime(period.start_time)}-{formatPeriodTime(period.end_time)}
                        </td>
                        {TIMETABLE_DAYS.map((_, dayIdx) => {
                          const slot = teacherTimetableMap.get(`${period.id}_${dayIdx + 1}`);
                          return (
                            <td key={dayIdx} className="p-1 border-r border-slate-300 last:border-r-0">
                              {slot ? (
                                <div className="py-1 px-1 rounded bg-emerald-50 border border-emerald-200 print:bg-transparent print:border-none print:p-0">
                                  <p className="font-bold text-emerald-900 font-sans text-xs print:text-[9.5pt] leading-tight">
                                    {slot.subject_code} ({slot.class_name})
                                  </p>
                                </div>
                              ) : (
                                <span className="text-slate-300 text-xs">-</span>
                              )}
                            </td>
                          );
                        })}
                      </tr>
                    ))}

                    <tr className="bg-amber-100/70 border-y border-amber-200">
                      <td colSpan={7} className="py-0.5 px-3 text-center font-bold text-amber-900 text-xs print:text-[8pt]">
                        ពេលរសៀល ({toKhmerNum(afternoonPeriods.length)} ម៉ោងសិក្សា)
                      </td>
                    </tr>
                    {afternoonPeriods.map((period) => (
                      <tr key={period.id}>
                        <td className="p-1 border-r border-slate-300 bg-slate-50 font-sans font-semibold text-slate-800 text-xs print:text-[8pt] text-center whitespace-nowrap w-24 print:w-20">
                          {formatPeriodTime(period.start_time)}-{formatPeriodTime(period.end_time)}
                        </td>
                        {TIMETABLE_DAYS.map((_, dayIdx) => {
                          const slot = teacherTimetableMap.get(`${period.id}_${dayIdx + 1}`);
                          return (
                            <td key={dayIdx} className="p-1 border-r border-slate-300 last:border-r-0">
                              {slot ? (
                                <div className="py-1 px-1 rounded bg-amber-50 border border-amber-200 print:bg-transparent print:border-none print:p-0">
                                  <p className="font-bold text-amber-900 font-sans text-xs print:text-[9.5pt] leading-tight">
                                    {slot.subject_code} ({slot.class_name})
                                  </p>
                                </div>
                              ) : (
                                <span className="text-slate-300 text-xs">-</span>
                              )}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="mt-2.5 pt-2 border-t border-slate-200 text-xs print:text-[7.5pt] text-slate-700 page-break-avoid">
                <div className="flex items-center gap-1.5 font-bold text-slate-800 mb-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-blue-600 inline-block"></span>
                  <span>អក្សរកាត់មុខវិជ្ជា (Subject Abbreviations)៖</span>
                </div>
                <div className="flex flex-wrap gap-x-2.5 gap-y-0.5 text-slate-600 leading-normal">
                  {subjects.map((item, idx) => (
                    <span key={item.id || item.code} className="inline-flex items-center">
                      <strong className="text-blue-900 font-sans font-bold mr-0.5">{item.code}</strong>
                      <span>-{item.name}</span>
                      {idx < subjects.length - 1 && <span className="text-slate-300 ml-2.5">|</span>}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* 9. MASTER TIMETABLE */}
          {activeReportId === 'master_timetable' && (
            <div className="overflow-x-auto rounded-lg border border-slate-300 mb-6 text-[10px] print:overflow-visible print:border-none print:m-0 print:p-0">
              <table className="w-full text-center border-collapse master-schedule-table">
                <thead>
                  <tr className="bg-slate-800 text-white font-bold print:bg-slate-800 print:text-white">
                    <th rowSpan={3} className="p-1 border border-slate-700 teacher-col text-center text-xs print:text-[7pt] print:p-0.5">
                      ឈ្មោះគ្រូបង្រៀន
                    </th>
                    {TIMETABLE_DAYS.map((day) => (
                      <th
                        key={day}
                        colSpan={Math.max(1, morningPeriods.length + afternoonPeriods.length)}
                        className="p-1 border border-slate-700 text-center font-bold print:text-[6.5pt] print:p-0.5"
                      >
                        {day}
                      </th>
                    ))}
                    <th
                      rowSpan={3}
                      className="p-1 border border-slate-700 text-center font-bold text-[10px] print:text-[6pt] print:p-0.5 w-12 print:w-9 bg-slate-900 leading-tight"
                    >
                      ម៉ោងសរុប
                    </th>
                  </tr>
                  <tr className="bg-slate-700 text-white print:text-white">
                    {TIMETABLE_DAYS.map((day) => (
                      <React.Fragment key={`sess_${day}`}>
                        <th
                          colSpan={Math.max(1, morningPeriods.length)}
                          className="p-0.5 border border-slate-600 bg-blue-900/80 print:bg-blue-900 text-blue-100 text-[9px] print:text-[5.5pt] font-bold"
                        >
                          ព្រឹក ({toKhmerNum(morningPeriods.length)}ម៉ោង)
                        </th>
                        <th
                          colSpan={Math.max(1, afternoonPeriods.length)}
                          className="p-0.5 border border-slate-600 bg-amber-900/80 print:bg-amber-900 text-amber-100 text-[9px] print:text-[5.5pt] font-bold"
                        >
                          ល្ងាច ({toKhmerNum(afternoonPeriods.length)}ម៉ោង)
                        </th>
                      </React.Fragment>
                    ))}
                  </tr>
                  <tr className="bg-slate-100 text-slate-700 print:bg-slate-100 print:text-slate-700">
                    {TIMETABLE_DAYS.map((day) => (
                      <React.Fragment key={`p_${day}`}>
                        {morningPeriods.map((p, idx) => (
                          <th key={`mp_${p.id}`} className="p-0.5 border border-slate-300 text-[8px] print:text-[5pt]">
                            {toKhmerNum(idx + 1)}
                          </th>
                        ))}
                        {afternoonPeriods.map((p, idx) => (
                          <th key={`ap_${p.id}`} className="p-0.5 border border-slate-300 text-[8px] print:text-[5pt]">
                            {toKhmerNum(idx + 1)}
                          </th>
                        ))}
                      </React.Fragment>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {teachers.map((t) => {
                    const allPeriods = [...morningPeriods, ...afternoonPeriods];
                    let teacherTotalHours = 0;
                    TIMETABLE_DAYS.forEach((_, dayIdx) => {
                      allPeriods.forEach((prd) => {
                        if (masterTimetableMap.has(`${t.id}_${dayIdx + 1}_${prd.id}`)) {
                          teacherTotalHours += 1;
                        }
                      });
                    });

                    return (
                    <tr key={t.id} className="hover:bg-slate-50">
                      <td className="p-1 border border-slate-300 bg-slate-50 text-left font-medium teacher-col print:p-0.5">
                        <p className="font-bold text-slate-900 text-[10px] print:text-[6.5pt] leading-tight truncate">{t.name_kh}</p>
                        <p className="text-[8.5px] print:text-[5pt] text-slate-500 font-medium leading-none">({t.spec1}{t.spec2 && `-${t.spec2}`})</p>
                      </td>
                      {TIMETABLE_DAYS.map((_, dayIdx) => (
                        <React.Fragment key={`td_${t.id}_${dayIdx}`}>
                          {allPeriods.map((prd, pIdx) => {
                            const entry = masterTimetableMap.get(`${t.id}_${dayIdx + 1}_${prd.id}`);
                            const isAfternoon = pIdx >= morningPeriods.length;

                            return (
                              <td
                                key={`td_${t.id}_${dayIdx}_${prd.id}`}
                                className={`p-0.5 border border-slate-300 text-center font-sans ${
                                  isAfternoon ? 'bg-amber-50/20' : ''
                                }`}
                              >
                                {entry ? (
                                  <div className="leading-tight py-0.5">
                                    <span className="block font-bold text-blue-900 text-[8.5px] print:text-[6pt] leading-none">
                                      {entry.subject_code}
                                    </span>
                                    {entry.class_name && (
                                      <span className="block text-[7.5px] print:text-[5pt] text-slate-600 font-semibold leading-none mt-0.5">
                                        {entry.class_name}
                                      </span>
                                    )}
                                  </div>
                                ) : (
                                  <span className="text-slate-300 print:text-slate-300 text-[7px] print:text-[5pt]">-</span>
                                )}
                              </td>
                            );
                          })}
                        </React.Fragment>
                      ))}
                      <td className="p-1 border border-slate-300 bg-blue-50/60 print:bg-slate-100 text-center font-bold text-blue-900 text-[10px] print:text-[6.5pt] tabular-nums">
                        {toKhmerNum(teacherTotalHours)}h
                      </td>
                    </tr>
                    );
                  })}
                </tbody>
              </table>

              <div className="mt-2.5 pt-2 border-t border-slate-200 text-xs print:text-[6.5pt] text-slate-700 page-break-avoid">
                <div className="flex items-center gap-1.5 font-bold text-slate-800 mb-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-blue-600 inline-block"></span>
                  <span>អក្សរកាត់មុខវិជ្ជា (Subject Abbreviations)៖</span>
                </div>
                <div className="flex flex-wrap gap-x-2.5 gap-y-0.5 text-slate-600 leading-normal">
                  {subjects.map((item, idx) => (
                    <span key={item.id || item.code} className="inline-flex items-center">
                      <strong className="text-blue-900 font-sans font-bold mr-0.5">{item.code}</strong>
                      <span>-{item.name}</span>
                      {idx < subjects.length - 1 && <span className="text-slate-300 ml-2">|</span>}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* 10. MONTHLY ATTENDANCE GRID */}
          {activeReportId === 'monthly_attendance_grid' && (
            <div className="overflow-x-auto rounded-lg border border-slate-300 mb-6 text-xs print:overflow-visible print:border-none print:m-0">
              <table className="w-full text-left border-collapse print:text-[8.5pt]">
                <thead className="bg-slate-100 text-slate-800 font-bold border-b border-slate-300">
                  <tr>
                    <th className="p-2 text-center w-10 border-r border-slate-200">ល.រ</th>
                    <th className="p-2 border-r border-slate-200">អត្តលេខ</th>
                    <th className="p-2 border-r border-slate-200">គោត្តនាម និងនាម</th>
                    <th className="p-2 text-center border-r border-slate-200">ភេទ</th>
                    <th className="p-2 text-center border-r border-slate-200 bg-emerald-50 text-emerald-800">វត្តមាន (P)</th>
                    <th className="p-2 text-center border-r border-slate-200 bg-amber-50 text-amber-800">ច្បាប់ (L)</th>
                    <th className="p-2 text-center border-r border-slate-200 bg-red-50 text-red-800">ឥតច្បាប់ (A)</th>
                    <th className="p-2 text-center font-bold">ភាគរយវត្តមាន</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 font-sans">
                  {monthlyAttendanceStudents.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="p-6 text-center text-slate-400 font-sans">
                        មិនមានទិន្នន័យសិស្សក្នុងថ្នាក់នេះទេ
                      </td>
                    </tr>
                  ) : (
                    monthlyAttendanceStudents.map((st) => (
                      <tr key={st.code} className="hover:bg-slate-50/60">
                        <td className="p-2 text-center border-r border-slate-200">{toKhmerNum(st.no)}</td>
                        <td className="p-2 border-r border-slate-200 text-blue-700 font-semibold">{st.code}</td>
                        <td className="p-2 border-r border-slate-200 font-sans font-semibold text-slate-900">{st.name}</td>
                        <td className="p-2 text-center border-r border-slate-200 font-sans">{st.gender}</td>
                        <td className="p-2 text-center border-r border-slate-200 font-bold text-emerald-700">{toKhmerNum(st.p)}</td>
                        <td className="p-2 text-center border-r border-slate-200 font-semibold text-amber-700">{toKhmerNum(st.l)}</td>
                        <td className="p-2 text-center border-r border-slate-200 font-bold text-red-600">{toKhmerNum(st.a)}</td>
                        <td className="p-2 text-center font-bold text-blue-900">{toKhmerNum(st.rate)}%</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}

          {/* 11. CHRONIC ABSENTEEISM & DROPOUT RISK */}
          {activeReportId === 'chronic_absenteeism' && (
            <div className="space-y-4 mb-6">
              <div className="p-3.5 bg-red-50 border border-red-200 rounded-xl flex items-center space-x-3 text-xs text-red-900">
                <AlertTriangle className="h-5 w-5 text-red-600 shrink-0" />
                <p>
                  <strong>ប្រព័ន្ធប្រកាសអាសន្នទាន់ពេល (Early Warning System)៖</strong> បញ្ជីសិស្សដែលមានអវត្តមានឥតច្បាប់ចាប់ពី ៣ដង ឬអវត្តមានសរុបលើសពី ៥ដង ដែលត្រូវការការអន្តរាគមន៍បន្ទាន់ពីគ្រូបន្ទុកថ្នាក់ និងគណៈគ្រប់គ្រងសាលា។
                </p>
              </div>

              <div className="overflow-x-auto rounded-lg border border-slate-300 text-xs print:overflow-visible print:border-none print:m-0">
                <table className="w-full text-left">
                  <thead className="bg-slate-100 text-slate-800 font-bold border-b border-slate-300">
                    <tr>
                      <th className="p-2.5">អត្តលេខ</th>
                      <th className="p-2.5">គោត្តនាម និងនាម</th>
                      <th className="p-2.5">អាណាព្យាបាល / ទូរស័ព្ទ</th>
                      <th className="p-2.5 text-center">ឥតច្បាប់</th>
                      <th className="p-2.5 text-center">សរុបអវត្តមាន</th>
                      <th className="p-2.5 text-center">កម្រិតហានិភ័យ</th>
                      <th className="p-2.5">វិធានការដោះស្រាយរបស់សាលា</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {chronicAbsentees.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="p-6 text-center text-emerald-700 font-medium">
                          មិនមានសិស្សដែលមានអវត្តមានលើសកម្រិតកំណត់ក្នុងថ្នាក់នេះឡើយ
                        </td>
                      </tr>
                    ) : (
                      chronicAbsentees.map((st) => (
                        <tr key={st.code} className="hover:bg-slate-50/60">
                          <td className="p-2.5 font-sans font-medium text-blue-700">{st.code}</td>
                          <td className="p-2.5 font-semibold text-slate-900">{st.name} ({st.className})</td>
                          <td className="p-2.5">
                            <p className="text-slate-800 font-medium">{st.parentName}</p>
                            <p className="text-[11px] text-blue-600 font-sans">{st.phone}</p>
                          </td>
                          <td className="p-2.5 text-center font-bold text-red-600 font-sans">{toKhmerNum(st.absentNoPerm)}</td>
                          <td className="p-2.5 text-center font-sans font-semibold text-slate-700">{toKhmerNum(st.totalAbsent)}</td>
                          <td className="p-2.5 text-center">
                            <Badge variant={st.riskLevel === 'ខ្ពស់' ? 'destructive' : 'warning'} className="text-[10px]">
                              {st.riskLevel}
                            </Badge>
                          </td>
                          <td className="p-2.5 text-slate-600 leading-relaxed text-[11px]">{st.actionTaken}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* 12. HONOR ROLL - CLASSIC CAMBODIAN POSTER INSIDE GOLDEN KBACH FRAME */}
          {activeReportId === 'honor_roll' && (() => {
            const tier1 = honorRollStudents.filter((h) => h.rank === 1);
            const tier2 = honorRollStudents.filter((h) => h.rank === 2 || h.rank === 3);
            const tier3 = honorRollStudents.filter((h) => h.rank >= 4);

            const RedRibbonHeart = ({ side }: { side: 'left' | 'right' }) => (
              <svg
                viewBox="0 0 64 64"
                className={`pointer-events-none absolute -top-4 ${
                  side === 'left' ? '-left-4 -scale-x-100' : '-right-4'
                } w-12 h-12 print:w-11 print:h-11 drop-shadow-sm z-10`}
                aria-hidden="true"
              >
                {/* Top curling ribbon */}
                <path
                  d="M8,16 C18,6 28,12 36,18 C30,22 20,18 10,20 Z"
                  fill="#b91c1c"
                />
                <path
                  d="M14,15 C22,9 29,14 35,18"
                  stroke="#ef4444"
                  strokeWidth="2.2"
                  fill="none"
                />
                {/* Side hanging ribbon */}
                <path
                  d="M44,26 C48,38 46,50 43,60 L49,54 L53,61 C53,48 53,36 49,24 Z"
                  fill="#991b1b"
                />
                <path
                  d="M46,25 C50,36 49,47 47,56"
                  stroke="#ef4444"
                  strokeWidth="2"
                  fill="none"
                />
                {/* Glossy Red Heart */}
                <path
                  d="M43,29 C43,29 31,21 31,13 C31,8.5 34.8,5.5 38.8,5.5 C41.2,5.5 43,6.9 43.8,8.6 C44.6,6.9 46.4,5.5 48.8,5.5 C52.8,5.5 56.5,8.5 56.5,13 C56.5,21 44.5,29 43,29 Z"
                  fill="#dc2626"
                  stroke="#7f1d1d"
                  strokeWidth="1.2"
                />
                <ellipse cx="37.5" cy="11.5" rx="2.5" ry="1.4" transform="rotate(-25 37.5 11.5)" fill="#fca5a5" opacity="0.8" />
              </svg>
            );

            const renderCard = (h: HonorStudent) => {
              const isRank1 = h.rank === 1;

              return (
                <div
                  key={h.code}
                  className={`flex flex-col items-center ${isRank1 ? 'max-w-sm mx-auto w-full' : 'w-full'}`}
                >
                  {/* Floating Red Khmer Rank Number */}
                  <div
                    className={`font-moul text-red-600 leading-none mb-2 select-none ${
                      isRank1 ? 'text-4xl print:text-3xl' : 'text-3xl print:text-2xl'
                    }`}
                    style={{
                      textShadow: '0 1px 0 #ffffff, 1px 1px 0 rgba(37, 99, 235, 0.45), -1px -1px 0 rgba(37, 99, 235, 0.25)',
                    }}
                  >
                    {toKhmerNum(h.rank)}
                  </div>

                  {/* Classic Red Double-Bordered White Box with Ribbon Heart */}
                  <div className="relative w-full bg-white border-[3px] border-red-600 p-[3px] shadow-[2px_3px_8px_rgba(0,0,0,0.14)]">
                    {isRank1 && <RedRibbonHeart side="left" />}
                    <RedRibbonHeart side="right" />

                    <div className="border border-red-500/80 bg-white px-4 py-4 print:py-3 text-center">
                      <h3
                        className={`font-moul text-slate-900 leading-snug ${
                          isRank1 ? 'text-xl print:text-lg' : 'text-base sm:text-lg print:text-base'
                        }`}
                      >
                        {h.gender === 'ស្រី' ? `ក. ${h.name}` : h.name}
                      </h3>
                      <p className="text-[11px] print:text-[8pt] text-slate-500 mt-1 font-sans">
                        មធ្យមភាគ៖ <span className="font-bold text-slate-700">{toKhmerNum(h.avg)}</span> / ៥០
                      </p>
                    </div>
                  </div>
                </div>
              );
            };

            const schoolSettings = getSchoolSettings();
            const honorPeriodLabel = currentHonorPeriod.title.replace('តារាងកិត្តិយស', '').trim();

            return (
              <div className="relative text-amber-700 border-4 border-double border-amber-600/80 rounded-md p-5 sm:p-7 print:p-5 print:min-h-[268mm] flex flex-col justify-between bg-white">
                <KbachCorner className="top-0 left-0 !h-12 !w-12" />
                <KbachCorner className="top-0 right-0 rotate-90 !h-12 !w-12" />
                <KbachCorner className="bottom-0 right-0 rotate-180 !h-12 !w-12" />
                <KbachCorner className="bottom-0 left-0 -rotate-90 !h-12 !w-12" />
                <div className="absolute inset-1.5 border border-amber-600/50 rounded-sm pointer-events-none" />

                {/* Top Poster Header */}
                <div className="relative text-slate-900 space-y-2">
                  <div className="text-center">
                    <p className="font-moul text-sm print:text-[11pt] text-slate-900">
                      ព្រះរាជាណាចក្រកម្ពុជា
                    </p>
                    <p className="font-moul text-xs print:text-[9.5pt] text-slate-800 mt-0.5">
                      ជាតិ សាសនា ព្រះមហាក្សត្រ
                    </p>
                    <div className="flex justify-center mt-1">
                      <span className="text-slate-700 text-xs tracking-widest">~~~~ ❖ ~~~~</span>
                    </div>
                  </div>

                  <div className="text-left text-xs print:text-[9.5pt] leading-relaxed pl-1">
                    {schoolSettings.district_line_kh && (
                      <p className="font-moul text-slate-800">{schoolSettings.district_line_kh}</p>
                    )}
                    <p className="font-bold text-slate-900">{schoolSettings.school_name_kh}</p>
                  </div>

                  <div className="text-center pt-1 pb-2">
                    <h2
                      className="font-moul text-3xl sm:text-4xl print:text-3xl text-blue-900 tracking-wide"
                      style={{
                        textShadow: '0 2px 0 rgba(191, 219, 254, 0.9), 0 3px 6px rgba(30, 58, 138, 0.18)',
                      }}
                    >
                      តារាងកិត្តិយស
                    </h2>
                    <p className="font-moul text-lg sm:text-xl print:text-base text-slate-800 mt-1.5">
                      {honorPeriodLabel || 'ប្រចាំខែ'} • ថ្នាក់ទី {toKhmerNum(selectedClass)}
                    </p>
                  </div>
                </div>

                {/* Middle Rank 1-5 Pyramid */}
                {honorRollStudents.length === 0 ? (
                  <div className="text-center py-12 text-slate-400 text-xs">
                    មិនមានទិន្នន័យសិស្សក្នុងថ្នាក់នេះទេ
                  </div>
                ) : (
                  <div className="relative space-y-6 print:space-y-5 text-slate-900 py-2">
                    <div className="flex justify-center">
                      <div
                        className={
                          tier1.length > 1
                            ? 'grid grid-cols-1 sm:grid-cols-2 gap-6 max-w-xl w-full'
                            : 'w-full max-w-sm'
                        }
                      >
                        {tier1.map((h) => renderCard(h))}
                      </div>
                    </div>

                    <div
                      className={`grid grid-cols-1 ${
                        tier2.length === 3 ? 'sm:grid-cols-3 max-w-3xl' : 'sm:grid-cols-2 max-w-2xl'
                      } gap-6 print:gap-5 mx-auto`}
                    >
                      {tier2.map((h) => renderCard(h))}
                    </div>

                    <div
                      className={`grid grid-cols-1 ${
                        tier3.length === 1
                          ? 'max-w-sm mx-auto'
                          : tier3.length === 2
                          ? 'sm:grid-cols-2 max-w-2xl mx-auto'
                          : tier3.length === 3
                          ? 'sm:grid-cols-3 max-w-3xl mx-auto'
                          : 'sm:grid-cols-4 max-w-4xl mx-auto'
                      } gap-6 print:gap-5`}
                    >
                      {tier3.map((h) => renderCard(h))}
                    </div>
                  </div>
                )}

                {/* Bottom Poster Signatures inside Frame */}
                <div className="relative grid grid-cols-2 text-center text-xs print:text-[8.5pt] pt-4 text-slate-900 page-break-avoid">
                  <div className="flex flex-col justify-end">
                    <p className="text-slate-700 font-medium mb-0.5">បានឃើញ និងឯកភាព</p>
                    <p className="font-moul text-xs print:text-[9pt] text-slate-900">
                      {km.publicPortal.principalSignature}
                    </p>
                    <div className="h-16 print:h-16" />
                  </div>
                  <div>
                    <p className="text-slate-600 text-[11px] print:text-[7.5pt] mb-0.5">
                      ថ្ងៃ.................. ខែ............. ឆ្នាំ.......... ....ស័ក ព.ស.២៥......
                    </p>
                    <p className="text-slate-600 text-[11px] print:text-[7.5pt] mb-0.5">
                      {schoolSettings.school_name_kh || ''}, ថ្ងៃទី....... ខែ........ ឆ្នាំ២០......
                    </p>
                    <p className="font-bold text-slate-900">
                      គ្រូបន្ទុកថ្នាក់
                    </p>
                    <div className="h-16 print:h-16 flex items-end justify-center">
                      <span className="text-slate-800 font-semibold indent-14">{currentClassObj?.homeroom || ''}</span>
                    </div>
                  </div>
                </div>
              </div>
            );
          })()}

          {/* Signatures at Bottom (Other Reports) */}
          {activeReportId !== 'honor_roll' && (
          <div className="grid grid-cols-2 text-center text-xs print:text-[8pt] pt-3 print:pt-2 border-t border-slate-200 page-break-avoid">
            <div>
              <div className="h-[2.8em]" aria-hidden="true" />
              <p className="mb-0.5">បានឃើញ និងឯកភាព</p>
              <p className="font-moul text-slate-900">{km.publicPortal.principalSignature}</p>
              <div className="h-14 print:h-12" />
            </div>
            <div>
              <p className="text-[11px] print:text-[7.5pt] mb-0.5">
                ថ្ងៃ........................ ខែ.................. ឆ្នាំ.......... ....ស័ក ព.ស.២៥......
              </p>
              <p className="text-[11px] print:text-[7.5pt] mb-0.5">
                {getSchoolSettings().school_name_kh}, ថ្ងៃទី....... ខែ........ ឆ្នាំ២០......
              </p>
              <p className="font-bold text-slate-900">
                {activeReportId === 'teacher_timetable'
                  ? 'គ្រូបង្រៀន'
                  : activeReportId === 'master_timetable'
                  ? 'អ្នកធ្វើតារាង'
                  : km.publicPortal.homeroomSignature}
              </p>
              <div className="h-14 print:h-12 flex items-end justify-center">
                <span className="text-slate-700 font-medium indent-14">
                  {activeReportId === 'teacher_timetable'
                    ? selectedTeacherObj?.name_kh || ''
                    : activeReportId === 'master_timetable'
                    ? ''
                    : currentClassObj?.homeroom || ''}
                </span>
              </div>
            </div>
          </div>
          )}
        </div>
      </div>
      )}
    </div>
  );
}
