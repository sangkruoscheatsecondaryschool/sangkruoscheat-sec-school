import ExcelJS from 'exceljs';
import { TeacherRecord } from '@/services/teachersService';
import { ClassItem } from '@/services/classesService';
import { StudentWithClass } from '@/services/studentsService';
import { STUDENT_CONDITION_LABELS, deriveStudentCondition } from '@/types/database.types';
import { SubjectItem } from '@/services/subjectsService';
import { TermMonthItem, ScoreItem } from '@/services/scoresService';
import { TimetableEntryItem } from '@/services/timetableService';
import { TEACHER_FRAMEWORKS } from '@/services/salaryService';
import { resolveAddress } from '@/data/cambodianAddresses';
import { toKhmerNum } from '@/lib/khmerNumerals';

function downloadExcelFile(buffer: ArrayBuffer | Uint8Array, filename: string) {
  const blob = new Blob([buffer as any], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

const FONT_MOUL: Partial<ExcelJS.Font> = { name: 'Khmer OS Muol Light', size: 11, bold: true };
const FONT_BOLD: Partial<ExcelJS.Font> = { name: 'Khmer OS Siemreap', size: 10, bold: true };
const FONT_REGULAR: Partial<ExcelJS.Font> = { name: 'Khmer OS Siemreap', size: 10 };
const BORDER_THIN: Partial<ExcelJS.Borders> = {
  top: { style: 'thin' },
  left: { style: 'thin' },
  bottom: { style: 'thin' },
  right: { style: 'thin' },
};
const HEADER_FILL: ExcelJS.Fill = {
  type: 'pattern',
  pattern: 'solid',
  fgColor: { argb: 'FFFEF3C7' },
};
const SUBTOTAL_FILL: ExcelJS.Fill = {
  type: 'pattern',
  pattern: 'solid',
  fgColor: { argb: 'FFE2E8F0' },
};

function addOfficialTopHeader(
  sheet: ExcelJS.Worksheet,
  totalCols: number,
  params: {
    ministryLineKh: string;
    departmentLineKh: string;
    schoolNameKh: string;
    reportTitle: string;
  }
) {
  const lastCol = sheet.getColumn(totalCols).letter;

  const r1 = sheet.addRow(['ព្រះរាជាណាចក្រកម្ពុជា']);
  r1.font = FONT_MOUL;
  r1.alignment = { horizontal: 'center', vertical: 'middle' };
  r1.height = 22;

  const r2 = sheet.addRow(['ជាតិ សាសនា ព្រះមហាក្សត្រ']);
  r2.font = { ...FONT_BOLD, size: 11 };
  r2.alignment = { horizontal: 'center', vertical: 'middle' };
  r2.height = 20;

  const r3 = sheet.addRow([params.ministryLineKh]);
  r3.font = FONT_BOLD;
  r3.height = 18;
  const r4 = sheet.addRow([params.departmentLineKh]);
  r4.font = FONT_BOLD;
  r4.height = 18;
  const r5 = sheet.addRow([params.schoolNameKh]);
  r5.font = FONT_BOLD;
  r5.height = 18;

  const r6 = sheet.addRow([params.reportTitle]);
  r6.font = FONT_MOUL;
  r6.alignment = { horizontal: 'center', vertical: 'middle' };
  r6.height = 24;

  sheet.mergeCells(`A1:${lastCol}1`);
  sheet.mergeCells(`A2:${lastCol}2`);
  sheet.mergeCells(`A3:${sheet.getColumn(Math.min(5, totalCols)).letter}3`);
  sheet.mergeCells(`A4:${sheet.getColumn(Math.min(5, totalCols)).letter}4`);
  sheet.mergeCells(`A5:${sheet.getColumn(Math.min(5, totalCols)).letter}5`);
  sheet.mergeCells(`A6:${lastCol}6`);
}

// ============================================================================
// 1. STAGE 1: STAFF & TEACHER DEMOGRAPHICS + WEEKLY TEACHING LOAD
// ============================================================================

export interface StaffFrameworkStat {
  framework: string;
  total: number;
  female: number;
  male: number;
  totalWeeklyHours: number;
}

export interface StaffSpecialistStat {
  specialist: string;
  total: number;
  female: number;
  male: number;
}

export interface TeacherLoadRow {
  teacher: TeacherRecord;
  weeklyPeriods: number;
  assignedClassesLabel: string;
}

export interface StaffDemographicsData {
  totalTeachers: number;
  totalFemale: number;
  totalMale: number;
  homeroomCount: number;
  totalWeeklyPeriods: number;
  frameworkStats: StaffFrameworkStat[];
  specialistStats: StaffSpecialistStat[];
  teacherRows: TeacherLoadRow[];
}

export function computeStaffDemographics(
  teachers: TeacherRecord[],
  timetableEntries: TimetableEntryItem[]
): StaffDemographicsData {
  // Count weekly periods & unique classes per teacher from timetable
  const periodsByTeacher = new Map<string, number>();
  const classesByTeacher = new Map<string, Set<string>>();

  for (const entry of timetableEntries) {
    if (!entry.teacher_id) continue;
    periodsByTeacher.set(entry.teacher_id, (periodsByTeacher.get(entry.teacher_id) || 0) + 1);
    if (entry.class_name) {
      if (!classesByTeacher.has(entry.teacher_id)) {
        classesByTeacher.set(entry.teacher_id, new Set());
      }
      classesByTeacher.get(entry.teacher_id)!.add(entry.class_name);
    }
  }

  const fwMap = new Map<string, StaffFrameworkStat>();
  TEACHER_FRAMEWORKS.forEach((fw) => {
    fwMap.set(fw, { framework: fw, total: 0, female: 0, male: 0, totalWeeklyHours: 0 });
  });

  const specMap = new Map<string, StaffSpecialistStat>();

  const teacherRows: TeacherLoadRow[] = teachers.map((t) => {
    const fw = (t.framework || 'មិនបានបញ្ជាក់').trim();
    if (!fwMap.has(fw)) {
      fwMap.set(fw, { framework: fw, total: 0, female: 0, male: 0, totalWeeklyHours: 0 });
    }
    const fwRow = fwMap.get(fw)!;
    const weeklyPeriods = periodsByTeacher.get(t.id) || 0;
    fwRow.total += 1;
    if (t.gender === 'ស្រី') fwRow.female += 1;
    else fwRow.male += 1;
    fwRow.totalWeeklyHours += weeklyPeriods;

    const spec = (t.spec1 || 'មិនទាន់កំណត់').trim();
    if (!specMap.has(spec)) {
      specMap.set(spec, { specialist: spec, total: 0, female: 0, male: 0 });
    }
    const sRow = specMap.get(spec)!;
    sRow.total += 1;
    if (t.gender === 'ស្រី') sRow.female += 1;
    else sRow.male += 1;

    const clsSet = classesByTeacher.get(t.id);
    const assignedClassesLabel = clsSet ? Array.from(clsSet).sort().join(', ') : '-';

    return {
      teacher: t,
      weeklyPeriods,
      assignedClassesLabel,
    };
  });

  return {
    totalTeachers: teachers.length,
    totalFemale: teachers.filter((t) => t.gender === 'ស្រី').length,
    totalMale: teachers.filter((t) => t.gender !== 'ស្រី').length,
    homeroomCount: teachers.filter((t) => Boolean(t.homeroom)).length,
    totalWeeklyPeriods: teacherRows.reduce((acc, r) => acc + r.weeklyPeriods, 0),
    frameworkStats: Array.from(fwMap.values()).filter((f) => f.total > 0),
    specialistStats: Array.from(specMap.values()).sort((a, b) => b.total - a.total),
    teacherRows,
  };
}

export async function exportStaffDemographicsToExcel(params: {
  ministryLineKh: string;
  departmentLineKh: string;
  schoolNameKh: string;
  academicYearName: string;
  data: StaffDemographicsData;
}): Promise<void> {
  const { ministryLineKh, departmentLineKh, schoolNameKh, academicYearName, data } = params;
  const workbook = new ExcelJS.Workbook();

  // Sheet 1: Framework & Specialist Summary
  const s1 = workbook.addWorksheet('ស្ថិតិបុគ្គលិកសង្ខេប', {
    pageSetup: { orientation: 'landscape', paperSize: 9, fitToPage: true, fitToWidth: 1, fitToHeight: 1 },
  });
  addOfficialTopHeader(s1, 6, {
    ministryLineKh,
    departmentLineKh,
    schoolNameKh,
    reportTitle: `ស្ថិតិ និងស្ថានភាពបុគ្គលិក-គ្រូបង្រៀន ឆ្នាំសិក្សា ${toKhmerNum(academicYearName)}`,
  });

  s1.addRow([]);
  const sec1 = s1.addRow(['១. ស្ថិតិបុគ្គលិកតាមក្របខណ្ឌ']);
  sec1.font = FONT_BOLD;
  s1.mergeCells(`A${sec1.number}:F${sec1.number}`);

  const h1 = s1.addRow(['ល.រ', 'ក្របខណ្ឌ / ប្រភេទគ្រូ', 'សរុប', 'ស្រី', 'ប្រុស', 'ម៉ោងបង្រៀនសរុប/សប្ដាហ៍']);
  h1.height = 24;
  for (let c = 1; c <= 6; c++) {
    const cell = h1.getCell(c);
    cell.font = FONT_BOLD;
    cell.fill = HEADER_FILL;
    cell.border = BORDER_THIN;
    cell.alignment = { horizontal: 'center', vertical: 'middle' };
  }

  data.frameworkStats.forEach((f, idx) => {
    const r = s1.addRow([idx + 1, f.framework, f.total, f.female, f.male, f.totalWeeklyHours]);
    r.height = 20;
    r.font = FONT_REGULAR;
    for (let c = 1; c <= 6; c++) {
      const cell = r.getCell(c);
      cell.border = BORDER_THIN;
      cell.alignment = { horizontal: c === 2 ? 'left' : 'center', vertical: 'middle' };
    }
  });

  const tot1 = s1.addRow(['', 'សរុបរួម', data.totalTeachers, data.totalFemale, data.totalMale, data.totalWeeklyPeriods]);
  tot1.height = 22;
  tot1.font = FONT_BOLD;
  for (let c = 1; c <= 6; c++) {
    const cell = tot1.getCell(c);
    cell.fill = SUBTOTAL_FILL;
    cell.border = BORDER_THIN;
    cell.alignment = { horizontal: c === 2 ? 'left' : 'center', vertical: 'middle' };
  }

  s1.addRow([]);
  const sec2 = s1.addRow(['២. ស្ថិតិគ្រូបង្រៀនតាមមុខវិជ្ជាឯកទេស']);
  sec2.font = FONT_BOLD;
  s1.mergeCells(`A${sec2.number}:E${sec2.number}`);

  const h2 = s1.addRow(['ល.រ', 'មុខវិជ្ជាឯកទេស', 'សរុប', 'ស្រី', 'ប្រុស']);
  h2.height = 22;
  for (let c = 1; c <= 5; c++) {
    const cell = h2.getCell(c);
    cell.font = FONT_BOLD;
    cell.fill = HEADER_FILL;
    cell.border = BORDER_THIN;
    cell.alignment = { horizontal: 'center', vertical: 'middle' };
  }

  data.specialistStats.forEach((sp, idx) => {
    const r = s1.addRow([idx + 1, sp.specialist, sp.total, sp.female, sp.male]);
    r.height = 20;
    r.font = FONT_REGULAR;
    for (let c = 1; c <= 5; c++) {
      const cell = r.getCell(c);
      cell.border = BORDER_THIN;
      cell.alignment = { horizontal: c === 2 ? 'left' : 'center', vertical: 'middle' };
    }
  });

  s1.getColumn(1).width = 8;
  s1.getColumn(2).width = 36;
  s1.getColumn(3).width = 12;
  s1.getColumn(4).width = 12;
  s1.getColumn(5).width = 12;
  s1.getColumn(6).width = 24;

  // Sheet 2: Full Roster with Weekly Teaching Load
  const s2 = workbook.addWorksheet('បញ្ជីរាយនាមគ្រូ និងបន្ទុកម៉ោង', {
    pageSetup: { orientation: 'landscape', paperSize: 9, fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
  });
  addOfficialTopHeader(s2, 11, {
    ministryLineKh,
    departmentLineKh,
    schoolNameKh,
    reportTitle: `បញ្ជីរាយនាមគ្រូបង្រៀន និងបន្ទុកម៉ោងបង្រៀន ឆ្នាំសិក្សា ${toKhmerNum(academicYearName)}`,
  });

  const rh = s2.addRow([
    'ល.រ',
    'អត្តលេខបុគ្គលិក',
    'គោត្តនាម និងនាម',
    'ភេទ',
    'ថ្ងៃខែឆ្នាំកំណើត',
    'ក្របខណ្ឌ',
    'កាំប្រាក់',
    'ឯកទេស (១/២)',
    'បន្ទុកថ្នាក់',
    'ម៉ោង/សប្ដាហ៍',
    'លេខទូរស័ព្ទ',
  ]);
  rh.height = 26;
  for (let c = 1; c <= 11; c++) {
    const cell = rh.getCell(c);
    cell.font = FONT_BOLD;
    cell.fill = HEADER_FILL;
    cell.border = BORDER_THIN;
    cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
  }

  data.teacherRows.forEach((row, idx) => {
    const t = row.teacher;
    const specText = t.spec2 ? `${t.spec1} / ${t.spec2}` : t.spec1 || '-';
    const rankText = t.rank_level && t.salary_grade ? `${t.rank_level}-${t.salary_grade}` : t.salary_grade || '-';
    const dr = s2.addRow([
      idx + 1,
      t.civil_servant_id || '-',
      t.name_kh,
      t.gender,
      t.dob || '-',
      t.framework || '-',
      rankText,
      specText,
      t.homeroom ? `ថ្នាក់ ${t.homeroom}` : row.assignedClassesLabel,
      row.weeklyPeriods,
      t.phone || '',
    ]);
    dr.height = 20;
    dr.font = FONT_REGULAR;
    for (let c = 1; c <= 11; c++) {
      const cell = dr.getCell(c);
      cell.border = BORDER_THIN;
      cell.alignment = { horizontal: c === 3 || c === 6 || c === 8 ? 'left' : 'center', vertical: 'middle' };
    }
  });

  [6, 15, 22, 8, 13, 28, 12, 24, 16, 14, 15].forEach((w, i) => {
    s2.getColumn(i + 1).width = w;
  });

  const buffer = await workbook.xlsx.writeBuffer();
  downloadExcelFile(buffer, `ស្ថិតិបុគ្គលិក_គ្រូបង្រៀន_${academicYearName}.xlsx`);
}

// ============================================================================
// 2. STAGE 1: OFFICIAL CLASS NOMINAL ROLL (បញ្ជីរាយនាមសិស្សផ្លូវការ)
// ============================================================================

export async function exportClassNominalRollToExcel(params: {
  ministryLineKh: string;
  departmentLineKh: string;
  schoolNameKh: string;
  academicYearName: string;
  scopeTitle: string;
  students: StudentWithClass[];
  addressMap?: Record<string, string>;
}): Promise<void> {
  const { ministryLineKh, departmentLineKh, schoolNameKh, academicYearName, scopeTitle, students, addressMap = {} } = params;
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet('បញ្ជីរាយនាមសិស្សផ្លូវការ', {
    pageSetup: { orientation: 'landscape', paperSize: 9, fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
  });

  addOfficialTopHeader(sheet, 13, {
    ministryLineKh,
    departmentLineKh,
    schoolNameKh,
    reportTitle: `បញ្ជីរាយនាមសិស្សផ្លូវការ ${scopeTitle} ឆ្នាំសិក្សា ${toKhmerNum(academicYearName)}`,
  });

  const h = sheet.addRow([
    'ល.រ',
    'អត្តលេខ',
    'គោត្តនាម និងនាម',
    'អក្សរឡាតាំង',
    'ភេទ',
    'ថ្ងៃខែឆ្នាំកំណើត',
    'ថ្នាក់',
    'លក្ខខណ្ឌសិស្ស',
    'មកពីថ្នាក់ទី',
    'មកពីសាលា',
    'ឈ្មោះឪពុក / ម្ដាយ',
    'ទីលំនៅបច្ចុប្បន្ន',
    'លេខទូរស័ព្ទ',
  ]);
  h.height = 26;
  for (let c = 1; c <= 13; c++) {
    const cell = h.getCell(c);
    cell.font = FONT_BOLD;
    cell.fill = HEADER_FILL;
    cell.border = BORDER_THIN;
    cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
  }

  students.forEach((s, idx) => {
    const cond = deriveStudentCondition({
      student_condition: s.student_condition,
      enrollment_type: s.enrollment_type,
      dropout_status: s.dropout_status,
      status: s.status,
    });
    const enrollLabel = STUDENT_CONDITION_LABELS[cond];
    const parents = [s.father_name, s.mother_name].filter(Boolean).join(' / ') || s.guardian_name || '-';
    const addr = (s.current_address_code && addressMap[s.current_address_code]) || resolveAddress(s.current_address_code) || '-';
    const r = sheet.addRow([
      idx + 1,
      s.student_code,
      s.name_kh,
      s.name_en || '',
      s.gender,
      s.dob || '',
      s.class_name || '',
      enrollLabel,
      s.previous_grade || '',
      s.previous_school || '',
      parents,
      addr,
      s.contact_number || '',
    ]);
    r.height = 20;
    r.font = FONT_REGULAR;
    for (let c = 1; c <= 13; c++) {
      const cell = r.getCell(c);
      cell.border = BORDER_THIN;
      cell.alignment = {
        horizontal: c === 3 || c === 4 || c === 10 || c === 11 || c === 12 ? 'left' : 'center',
        vertical: 'middle',
      };
    }
  });

  const femCount = students.filter((s) => s.gender === 'ស្រី').length;
  const repCount = students.filter((s) => s.enrollment_type === 'repeating').length;
  const sumRow = sheet.addRow([
    `សរុបសិស្សទាំងអស់៖ ${toKhmerNum(students.length)} នាក់ (ស្រី ${toKhmerNum(femCount)} នាក់) • ត្រួតថ្នាក់៖ ${toKhmerNum(repCount)} នាក់`,
  ]);
  sumRow.font = FONT_BOLD;
  sumRow.height = 22;
  sheet.mergeCells(`A${sumRow.number}:M${sumRow.number}`);

  [6, 12, 22, 20, 8, 13, 8, 16, 11, 22, 24, 28, 14].forEach((w, i) => {
    sheet.getColumn(i + 1).width = w;
  });

  const buffer = await workbook.xlsx.writeBuffer();
  downloadExcelFile(buffer, `បញ្ជីរាយនាមសិស្សផ្លូវការ_${academicYearName}.xlsx`);
}

// ============================================================================
// 3. STAGE 2 & STAGE 3: SCHOOL-WIDE ACADEMIC SUMMARY BY CLASS & GRADE LEVEL
// ============================================================================

export type AcademicSummaryPeriod = 'sem1' | 'sem2' | 'annual';

export interface ClassAcademicSummaryRow {
  key: string;
  label: string;
  gradeLevel: number;
  isSubtotal?: boolean;
  isGrandTotal?: boolean;
  initialTotal: number;
  initialFemale: number;
  dropoutTotal: number;
  dropoutFemale: number;
  activeTotal: number;
  activeFemale: number;
  passedTotal: number;
  passedFemale: number;
  failedTotal: number;
  failedFemale: number;
  gradeA: number;
  gradeB: number;
  gradeC: number;
  gradeD: number;
  gradeE: number;
  gradeF: number;
}

function getGradeLetterFromAvg50(avg50: number): 'A' | 'B' | 'C' | 'D' | 'E' | 'F' {
  if (avg50 >= 45) return 'A';
  if (avg50 >= 40) return 'B';
  if (avg50 >= 35) return 'C';
  if (avg50 >= 30) return 'D';
  if (avg50 >= 25) return 'E';
  return 'F';
}

function getSubjectMaxScore(subj: SubjectItem, gradeLevel: number): number {
  if (gradeLevel === 8) return subj.maxG8 || 50;
  if (gradeLevel === 9) return subj.maxG9 || 50;
  return subj.maxG7 || 50;
}

export function computeStudentPeriodAvg50(params: {
  studentId: string;
  gradeLevel: number;
  subjects: SubjectItem[];
  termMonths: TermMonthItem[];
  scoreMap: Map<string, number>;
  period: AcademicSummaryPeriod;
}): number | null {
  const { studentId, gradeLevel, subjects, termMonths, scoreMap, period } = params;

  const computeMonthAvg = (tmId: string): number | null => {
    let rawTotal = 0;
    let scoredMax = 0;
    for (const subj of subjects) {
      if (!subj.id) continue;
      const val = scoreMap.get(`${studentId}_${subj.id}_${tmId}`);
      if (val !== undefined) {
        rawTotal += val;
        scoredMax += getSubjectMaxScore(subj, gradeLevel);
      }
    }
    if (scoredMax <= 0) return null;
    return (rawTotal / scoredMax) * 50;
  };

  const computeTermAvg = (termNumber: 1 | 2): number | null => {
    const tms = termMonths.filter((m) => m.term_number === termNumber);
    const regular = tms.filter((m) => !m.is_semester_exam);
    const exam = tms.find((m) => m.is_semester_exam);

    const mAvgs: number[] = [];
    for (const m of regular) {
      const a = computeMonthAvg(m.id);
      if (a !== null) mAvgs.push(a);
    }
    const examAvg = exam ? computeMonthAvg(exam.id) : null;

    if (mAvgs.length > 0 && examAvg !== null) {
      const monthly = mAvgs.reduce((acc, v) => acc + v, 0) / mAvgs.length;
      return Number(((monthly + examAvg) / 2).toFixed(2));
    }
    if (mAvgs.length > 0) {
      return Number((mAvgs.reduce((acc, v) => acc + v, 0) / mAvgs.length).toFixed(2));
    }
    if (examAvg !== null) {
      return Number(examAvg.toFixed(2));
    }
    return null;
  };

  if (period === 'sem1') return computeTermAvg(1);
  if (period === 'sem2') return computeTermAvg(2);

  const a1 = computeTermAvg(1);
  const a2 = computeTermAvg(2);
  if (a1 !== null && a2 !== null) return Number(((a1 + a2) / 2).toFixed(2));
  return a1 !== null ? a1 : a2;
}

export function computeSchoolWideAcademicSummary(params: {
  classes: ClassItem[];
  students: StudentWithClass[];
  subjects: SubjectItem[];
  termMonths: TermMonthItem[];
  scores: ScoreItem[];
  period: AcademicSummaryPeriod;
}): ClassAcademicSummaryRow[] {
  const { classes, students, subjects, termMonths, scores, period } = params;

  const scoreMap = new Map<string, number>();
  scores.forEach((sc) => {
    if (sc.score_value !== null && sc.score_value !== undefined) {
      scoreMap.set(`${sc.student_id}_${sc.subject_id}_${sc.term_month_id}`, Number(sc.score_value));
    }
  });

  const sortedClasses = [...classes].sort((a, b) => {
    if (a.grade_level !== b.grade_level) return a.grade_level - b.grade_level;
    return a.class_name.localeCompare(b.class_name);
  });

  const emptyRow = (key: string, label: string, gradeLevel: number, isSubtotal = false, isGrandTotal = false): ClassAcademicSummaryRow => ({
    key,
    label,
    gradeLevel,
    isSubtotal,
    isGrandTotal,
    initialTotal: 0,
    initialFemale: 0,
    dropoutTotal: 0,
    dropoutFemale: 0,
    activeTotal: 0,
    activeFemale: 0,
    passedTotal: 0,
    passedFemale: 0,
    failedTotal: 0,
    failedFemale: 0,
    gradeA: 0,
    gradeB: 0,
    gradeC: 0,
    gradeD: 0,
    gradeE: 0,
    gradeF: 0,
  });

  const accumulate = (target: ClassAcademicSummaryRow, src: ClassAcademicSummaryRow) => {
    target.initialTotal += src.initialTotal;
    target.initialFemale += src.initialFemale;
    target.dropoutTotal += src.dropoutTotal;
    target.dropoutFemale += src.dropoutFemale;
    target.activeTotal += src.activeTotal;
    target.activeFemale += src.activeFemale;
    target.passedTotal += src.passedTotal;
    target.passedFemale += src.passedFemale;
    target.failedTotal += src.failedTotal;
    target.failedFemale += src.failedFemale;
    target.gradeA += src.gradeA;
    target.gradeB += src.gradeB;
    target.gradeC += src.gradeC;
    target.gradeD += src.gradeD;
    target.gradeE += src.gradeE;
    target.gradeF += src.gradeF;
  };

  const rows: ClassAcademicSummaryRow[] = [];
  const grandTotal = emptyRow('grand_total', 'សរុបរួមទូទាំងសាលា', 0, false, true);

  for (const gradeLevel of [7, 8, 9]) {
    const gradeClasses = sortedClasses.filter((c) => c.grade_level === gradeLevel);
    if (gradeClasses.length === 0) continue;

    const gradeSubtotal = emptyRow(`grade_${gradeLevel}`, `សរុបថ្នាក់ទី ${toKhmerNum(gradeLevel)}`, gradeLevel, true);

    for (const cls of gradeClasses) {
      const cStudents = students.filter((s) => s.class_id === cls.id);
      const row = emptyRow(cls.id, `ថ្នាក់ ${cls.class_name}`, gradeLevel);

      for (const s of cStudents) {
        const isFemale = s.gender === 'ស្រី';
        row.initialTotal += 1;
        if (isFemale) row.initialFemale += 1;

        const ds = s.dropout_status;
        const isDropped =
          ds === 'transferred_out' ||
          (period === 'sem1'
            ? ds === 'dropout_sem1' || (s.status === 'dropped' && ds !== 'dropout_sem2')
            : s.status === 'dropped' || ds === 'dropout_sem1' || ds === 'dropout_sem2' || ds === 'dropped');

        if (isDropped) {
          row.dropoutTotal += 1;
          if (isFemale) row.dropoutFemale += 1;
          continue;
        }

        row.activeTotal += 1;
        if (isFemale) row.activeFemale += 1;

        const avg50 = computeStudentPeriodAvg50({
          studentId: s.id,
          gradeLevel: cls.grade_level,
          subjects,
          termMonths,
          scoreMap,
          period,
        });

        if (avg50 !== null) {
          const g = getGradeLetterFromAvg50(avg50);
          if (g === 'A') row.gradeA += 1;
          else if (g === 'B') row.gradeB += 1;
          else if (g === 'C') row.gradeC += 1;
          else if (g === 'D') row.gradeD += 1;
          else if (g === 'E') row.gradeE += 1;
          else row.gradeF += 1;

          if (avg50 >= 25) {
            row.passedTotal += 1;
            if (isFemale) row.passedFemale += 1;
          } else {
            row.failedTotal += 1;
            if (isFemale) row.failedFemale += 1;
          }
        }
      }

      rows.push(row);
      accumulate(gradeSubtotal, row);
    }

    rows.push(gradeSubtotal);
    accumulate(grandTotal, gradeSubtotal);
  }

  if (rows.length > 0) {
    rows.push(grandTotal);
  }

  return rows;
}

export async function exportSchoolWideAcademicSummaryToExcel(params: {
  ministryLineKh: string;
  departmentLineKh: string;
  schoolNameKh: string;
  academicYearName: string;
  period: AcademicSummaryPeriod;
  rows: ClassAcademicSummaryRow[];
}): Promise<void> {
  const { ministryLineKh, departmentLineKh, schoolNameKh, academicYearName, period, rows } = params;
  const periodTitle =
    period === 'sem1'
      ? 'ប្រចាំឆមាសទី ១'
      : period === 'sem2'
      ? 'ប្រចាំឆមាសទី ២'
      : 'ប្រចាំឆ្នាំសិក្សា (ឡើងថ្នាក់ / ត្រួតថ្នាក់)';

  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet('បូកសរុបលទ្ធផលតាមថ្នាក់', {
    pageSetup: { orientation: 'landscape', paperSize: 9, fitToPage: true, fitToWidth: 1, fitToHeight: 1 },
  });

  addOfficialTopHeader(sheet, 18, {
    ministryLineKh,
    departmentLineKh,
    schoolNameKh,
    reportTitle: `របាយការណ៍បូកសរុបលទ្ធផលសិក្សាតាមថ្នាក់ ${periodTitle} ឆ្នាំសិក្សា ${toKhmerNum(academicYearName)}`,
  });

  const h1 = sheet.addRow([
    'ថ្នាក់រៀន',
    'សិស្សដើមគ្រា', '',
    'បោះបង់', '',
    'សិស្សនៅរៀន', '',
    'សិស្សប្រឡងជាប់ (>=២៥)', '', '',
    'សិស្សធ្លាក់ (<២៥)', '', '',
    'ចំនួនសិស្សតាមនិទ្ទេស', '', '', '', '', '',
  ]);
  // Note: 18 columns total: 1 + 2 + 2 + 2 + 3 + 3 + 6 = 19 cols! Wait let's use exact 19 cols cleanly
  sheet.spliceRows(h1.number, 1);

  const h1Fixed = sheet.addRow([
    'ថ្នាក់រៀន',
    'សិស្សដើមគ្រា', '',
    'បោះបង់', '',
    'សិស្សនៅរៀន', '',
    'ប្រឡងជាប់ (>=២៥)', '', '',
    'ធ្លាក់/ត្រួត (<២៥)', '', '',
    'និទ្ទេស', '', '', '', '', '',
  ]);
  h1Fixed.height = 24;

  const h2Fixed = sheet.addRow([
    '',
    'សរុប', 'ស្រី',
    'សរុប', 'ស្រី',
    'សរុប', 'ស្រី',
    'សរុប', 'ស្រី', '%',
    'សរុប', 'ស្រី', '%',
    'A', 'B', 'C', 'D', 'E', 'F',
  ]);
  h2Fixed.height = 20;

  // Fix top banner merge to column S (19)
  try {
    sheet.unMergeCells('A1:R1');
    sheet.unMergeCells('A2:R2');
    sheet.unMergeCells('A6:R6');
  } catch {
    // ignore
  }
  sheet.mergeCells('A1:S1');
  sheet.mergeCells('A2:S2');
  sheet.mergeCells('A6:S6');

  for (let r = h1Fixed.number; r <= h2Fixed.number; r++) {
    const rowObj = sheet.getRow(r);
    for (let c = 1; c <= 19; c++) {
      const cell = rowObj.getCell(c);
      cell.font = FONT_BOLD;
      cell.fill = HEADER_FILL;
      cell.border = BORDER_THIN;
      cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    }
  }

  const rTop = h1Fixed.number;
  const rBot = h2Fixed.number;
  sheet.mergeCells(`A${rTop}:A${rBot}`);
  sheet.mergeCells(`B${rTop}:C${rTop}`);
  sheet.mergeCells(`D${rTop}:E${rTop}`);
  sheet.mergeCells(`F${rTop}:G${rTop}`);
  sheet.mergeCells(`H${rTop}:J${rTop}`);
  sheet.mergeCells(`K${rTop}:M${rTop}`);
  sheet.mergeCells(`N${rTop}:S${rTop}`);

  rows.forEach((row) => {
    const passPct = row.activeTotal > 0 ? `${((row.passedTotal / row.activeTotal) * 100).toFixed(1)}%` : '0%';
    const failPct = row.activeTotal > 0 ? `${((row.failedTotal / row.activeTotal) * 100).toFixed(1)}%` : '0%';
    const er = sheet.addRow([
      row.label,
      row.initialTotal, row.initialFemale,
      row.dropoutTotal, row.dropoutFemale,
      row.activeTotal, row.activeFemale,
      row.passedTotal, row.passedFemale, passPct,
      row.failedTotal, row.failedFemale, failPct,
      row.gradeA, row.gradeB, row.gradeC, row.gradeD, row.gradeE, row.gradeF,
    ]);
    er.height = 20;
    const isHighlight = row.isSubtotal || row.isGrandTotal;
    er.font = isHighlight ? FONT_BOLD : FONT_REGULAR;
    for (let c = 1; c <= 19; c++) {
      const cell = er.getCell(c);
      cell.border = BORDER_THIN;
      cell.alignment = { horizontal: c === 1 ? 'left' : 'center', vertical: 'middle' };
      if (row.isGrandTotal) {
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFDBEAFE' } };
      } else if (row.isSubtotal) {
        cell.fill = SUBTOTAL_FILL;
      }
    }
  });

  sheet.getColumn(1).width = 24;
  for (let c = 2; c <= 19; c++) {
    sheet.getColumn(c).width = c === 10 || c === 13 ? 8 : 6.5;
  }

  const buffer = await workbook.xlsx.writeBuffer();
  downloadExcelFile(buffer, `បូកសរុបលទ្ធផលតាមថ្នាក់_${period}_${academicYearName}.xlsx`);
}

// ============================================================================
// 4. STAGE 3: GRADE 9 DIPLOMA CANDIDATES REGISTER (បេក្ខជនប្រឡងឌីប្លូម)
// ============================================================================

export interface Grade9CandidateRow {
  student: StudentWithClass;
  annualAvg50: number | null;
  gradeEn: string;
  excusedAbsences: number;
  unexcusedAbsences: number;
  isEligible: boolean;
  eligibilityLabel: string;
}

export function computeGrade9DiplomaCandidates(params: {
  classes: ClassItem[];
  students: StudentWithClass[];
  subjects: SubjectItem[];
  termMonths: TermMonthItem[];
  scores: ScoreItem[];
  attendanceRows: { student_id: string; date: string; status: string }[];
  classIdFilter?: string; // 'all' or specific class id
}): Grade9CandidateRow[] {
  const { classes, students, subjects, termMonths, scores, attendanceRows, classIdFilter = 'all' } = params;

  const grade9Classes = classes.filter((c) => c.grade_level === 9);
  const g9Ids = new Set(grade9Classes.map((c) => c.id));

  const scoreMap = new Map<string, number>();
  scores.forEach((sc) => {
    if (sc.score_value !== null && sc.score_value !== undefined) {
      scoreMap.set(`${sc.student_id}_${sc.subject_id}_${sc.term_month_id}`, Number(sc.score_value));
    }
  });

  const attStats = new Map<string, { excused: number; unexcused: number }>();
  attendanceRows.forEach((a) => {
    if (!attStats.has(a.student_id)) {
      attStats.set(a.student_id, { excused: 0, unexcused: 0 });
    }
    const st = attStats.get(a.student_id)!;
    if (a.status === 'absent_permission') st.excused += 1;
    if (a.status === 'absent_no_permission') st.unexcused += 1;
  });

  const candidates = students.filter((s) => {
    if (!s.class_id || !g9Ids.has(s.class_id)) return false;
    if (classIdFilter !== 'all' && s.class_id !== classIdFilter) return false;
    // Exclude dropouts / graduated
    if (s.status === 'dropped' || s.status === 'graduated') return false;
    if (
      s.dropout_status === 'dropout_sem1' ||
      s.dropout_status === 'dropout_sem2' ||
      s.dropout_status === 'dropped' ||
      s.dropout_status === 'transferred_out'
    ) {
      return false;
    }
    return true;
  });

  return candidates
    .map((s) => {
      const annualAvg50 = computeStudentPeriodAvg50({
        studentId: s.id,
        gradeLevel: 9,
        subjects,
        termMonths,
        scoreMap,
        period: 'annual',
      });
      const gradeEn = annualAvg50 !== null ? getGradeLetterFromAvg50(annualAvg50) : '-';
      const att = attStats.get(s.id) || { excused: 0, unexcused: 0 };

      // Standard check: excessive unexcused absences >= 15 sessions flagged for review
      const needsAttendanceReview = att.unexcused >= 15;
      const missingScore = annualAvg50 === null;
      const isEligible = !needsAttendanceReview && !missingScore;

      let eligibilityLabel = 'មានសិទ្ធិប្រឡង';
      if (needsAttendanceReview) eligibilityLabel = 'ពិនិត្យអវត្តមាន (អ.ច្រើន)';
      else if (missingScore) eligibilityLabel = 'មិនទាន់មានពិន្ទុ';

      return {
        student: s,
        annualAvg50,
        gradeEn,
        excusedAbsences: att.excused,
        unexcusedAbsences: att.unexcused,
        isEligible,
        eligibilityLabel,
      };
    })
    .sort((a, b) => {
      const cCmp = (a.student.class_name || '').localeCompare(b.student.class_name || '');
      if (cCmp !== 0) return cCmp;
      return a.student.name_kh.localeCompare(b.student.name_kh);
    });
}

export async function exportGrade9DiplomaCandidatesToExcel(params: {
  ministryLineKh: string;
  departmentLineKh: string;
  schoolNameKh: string;
  academicYearName: string;
  rows: Grade9CandidateRow[];
  addressMap?: Record<string, string>;
}): Promise<void> {
  const { ministryLineKh, departmentLineKh, schoolNameKh, academicYearName, rows, addressMap = {} } = params;
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet('បេក្ខជនប្រឡងឌីប្លូម ថ្នាក់ទី៩', {
    pageSetup: { orientation: 'landscape', paperSize: 9, fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
  });

  addOfficialTopHeader(sheet, 12, {
    ministryLineKh,
    departmentLineKh,
    schoolNameKh,
    reportTitle: `បញ្ជីរាយនាមបេក្ខជនប្រឡងសញ្ញាបត្រមធ្យមសិក្សាបឋមភូមិ (ឌីប្លូម) ឆ្នាំសិក្សា ${toKhmerNum(academicYearName)}`,
  });

  const h = sheet.addRow([
    'ល.រ',
    'អត្តលេខ',
    'គោត្តនាម និងនាម',
    'អក្សរឡាតាំង',
    'ភេទ',
    'ថ្ងៃខែឆ្នាំកំណើត',
    'ថ្នាក់',
    'ទីកន្លែងកំណើត',
    'ឈ្មោះឪពុក / ម្ដាយ',
    'មធ្យមភាគឆ្នាំ',
    'អវត្តមាន (អត់ច្បាប់)',
    'ស្ថានភាពសិទ្ធិប្រឡង',
  ]);
  h.height = 26;
  for (let c = 1; c <= 12; c++) {
    const cell = h.getCell(c);
    cell.font = FONT_BOLD;
    cell.fill = HEADER_FILL;
    cell.border = BORDER_THIN;
    cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
  }

  rows.forEach((item, idx) => {
    const s = item.student;
    const pob = (s.place_of_birth_code && addressMap[s.place_of_birth_code]) || resolveAddress(s.place_of_birth_code) || '-';
    const parents = [s.father_name, s.mother_name].filter(Boolean).join(' / ') || '-';
    const r = sheet.addRow([
      idx + 1,
      s.student_code,
      s.name_kh,
      s.name_en || '',
      s.gender,
      s.dob || '',
      s.class_name || '',
      pob,
      parents,
      item.annualAvg50 !== null ? item.annualAvg50.toFixed(2) : '-',
      item.unexcusedAbsences,
      item.eligibilityLabel,
    ]);
    r.height = 20;
    r.font = FONT_REGULAR;
    for (let c = 1; c <= 12; c++) {
      const cell = r.getCell(c);
      cell.border = BORDER_THIN;
      cell.alignment = {
        horizontal: c === 3 || c === 4 || c === 8 || c === 9 ? 'left' : 'center',
        vertical: 'middle',
      };
    }
  });

  const femCount = rows.filter((r) => r.student.gender === 'ស្រី').length;
  const eligCount = rows.filter((r) => r.isEligible).length;
  const sumRow = sheet.addRow([
    `សរុបបេក្ខជនថ្នាក់ទី ៩៖ ${toKhmerNum(rows.length)} នាក់ (ស្រី ${toKhmerNum(femCount)} នាក់) • គ្រប់លក្ខខណ្ឌប្រឡង៖ ${toKhmerNum(eligCount)} នាក់`,
  ]);
  sumRow.font = FONT_BOLD;
  sumRow.height = 22;
  sheet.mergeCells(`A${sumRow.number}:L${sumRow.number}`);

  [6, 12, 22, 20, 8, 13, 8, 22, 24, 13, 14, 20].forEach((w, i) => {
    sheet.getColumn(i + 1).width = w;
  });

  const buffer = await workbook.xlsx.writeBuffer();
  downloadExcelFile(buffer, `បេក្ខជនប្រឡងឌីប្លូម_ថ្នាក់ទី៩_${academicYearName}.xlsx`);
}
