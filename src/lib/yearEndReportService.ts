import ExcelJS from 'exceljs';
import { StudentWithClass } from '@/services/studentsService';
import { ClassItem } from '@/services/classesService';
import { SubjectItem } from '@/services/subjectsService';
import { TermMonthItem, ScoreItem } from '@/services/scoresService';
import { calculateEnglishGrade, toKhmerNum } from '@/lib/khmerNumerals';

export interface GradeDistributionPair {
  total: number;
  female: number;
}

export interface SubjectYearEndStats {
  id: string;
  nameKh: string;
  A: GradeDistributionPair;
  B: GradeDistributionPair;
  C: GradeDistributionPair;
  D: GradeDistributionPair;
  E: GradeDistributionPair;
  F: GradeDistributionPair;
  passed: GradeDistributionPair; // A + B + C + D + E
  abc: GradeDistributionPair;    // A + B + C
  def: GradeDistributionPair;    // D + E + F
}

export interface YearEndSubjectResultsData {
  subjectRows: SubjectYearEndStats[];
  overallRow: SubjectYearEndStats;
  totalCandidates: number;
  totalFemaleCandidates: number;
  overallPassedTotal: number;
  overallPassedFemale: number;
  excludedDropoutsCount: number;
}

export type YearEndPeriodType = 'annual' | 'sem1' | 'sem2';
export type YearEndDisplayMode = 'count' | 'percentage';

export function formatYearEndStatValue(
  value: number,
  denominator: number,
  displayMode: YearEndDisplayMode
): string | number {
  if (displayMode === 'count') return value;
  if (denominator <= 0) return '0%';
  const pct = (value / denominator) * 100;
  return `${Number(pct.toFixed(1))}%`;
}

export function getRowScoredTotals(row: SubjectYearEndStats): { totalScored: number; femaleScored: number } {
  const totalScored = row.A.total + row.B.total + row.C.total + row.D.total + row.E.total + row.F.total;
  const femaleScored = row.A.female + row.B.female + row.C.female + row.D.female + row.E.female + row.F.female;
  return { totalScored, femaleScored };
}

function createEmptyStatsRow(id: string, nameKh: string): SubjectYearEndStats {
  return {
    id,
    nameKh,
    A: { total: 0, female: 0 },
    B: { total: 0, female: 0 },
    C: { total: 0, female: 0 },
    D: { total: 0, female: 0 },
    E: { total: 0, female: 0 },
    F: { total: 0, female: 0 },
    passed: { total: 0, female: 0 },
    abc: { total: 0, female: 0 },
    def: { total: 0, female: 0 },
  };
}

function incrementGradeBucket(row: SubjectYearEndStats, gradeEn: string, isFemale: boolean) {
  const g = gradeEn as 'A' | 'B' | 'C' | 'D' | 'E' | 'F';
  if (!row[g]) return;

  row[g].total += 1;
  if (isFemale) row[g].female += 1;

  if (g !== 'F') {
    row.passed.total += 1;
    if (isFemale) row.passed.female += 1;
  }

  if (g === 'A' || g === 'B' || g === 'C') {
    row.abc.total += 1;
    if (isFemale) row.abc.female += 1;
  } else {
    row.def.total += 1;
    if (isFemale) row.def.female += 1;
  }
}

function getGradeEnFromAvg50(avg50: number): 'A' | 'B' | 'C' | 'D' | 'E' | 'F' {
  if (avg50 >= 45) return 'A';
  if (avg50 >= 40) return 'B';
  if (avg50 >= 35) return 'C';
  if (avg50 >= 30) return 'D';
  if (avg50 >= 25) return 'E';
  return 'F';
}

function getSubjectMaxForGrade(subj: SubjectItem, gradeLevel: number): number {
  if (gradeLevel === 8) return subj.maxG8 || 50;
  if (gradeLevel === 9) return subj.maxG9 || 50;
  return subj.maxG7 || 50;
}

/**
 * Computes grade distributions (A-F, Passed, ABC, DEF) across all subjects
 * and overall mention ("និទ្ទេសរួម") for the selected grade/class and period.
 */
export function computeYearEndSubjectResults(params: {
  students: StudentWithClass[];
  classes: ClassItem[];
  subjects: SubjectItem[];
  termMonths: TermMonthItem[];
  scores: ScoreItem[];
  scope: string; // 'all' | 'grade_7' | 'grade_8' | 'grade_9' | 'class:<id>'
  period: YearEndPeriodType;
  onlySubjectsWithScores?: boolean;
}): YearEndSubjectResultsData {
  const {
    students,
    classes,
    subjects,
    termMonths,
    scores,
    scope,
    period,
    onlySubjectsWithScores = false,
  } = params;

  const classById = new Map<string, ClassItem>();
  classes.forEach((c) => classById.set(c.id, c));

  // Filter by class or grade scope
  const scopedStudents = students.filter((s) => {
    const cls = s.class_id ? classById.get(s.class_id) : undefined;
    if (!cls) return false;
    if (scope === 'grade_7') return cls.grade_level === 7;
    if (scope === 'grade_8') return cls.grade_level === 8;
    if (scope === 'grade_9') return cls.grade_level === 9;
    if (scope.startsWith('class:')) {
      return cls.id === scope.slice(6);
    }
    return true;
  });

  // Exclude dropped/transferred/graduated students appropriately by period
  let excludedDropoutsCount = 0;
  const eligibleStudents = scopedStudents.filter((s) => {
    if (s.status === 'graduated') return false;
    const ds = s.dropout_status;
    if (ds === 'transferred_out') {
      excludedDropoutsCount++;
      return false;
    }
    if (period === 'sem1') {
      if (ds === 'dropout_sem1' || (s.status === 'dropped' && ds !== 'dropout_sem2')) {
        excludedDropoutsCount++;
        return false;
      }
      return true;
    }
    // For sem2 and annual, exclude any dropped student (sem1, sem2, or generic dropped)
    if (s.status === 'dropped' || ds === 'dropout_sem1' || ds === 'dropout_sem2' || ds === 'dropped') {
      excludedDropoutsCount++;
      return false;
    }
    return true;
  });

  // Fast score lookup: `${student_id}_${subject_id}_${term_month_id}` -> number
  const scoreMap = new Map<string, number>();
  scores.forEach((sc) => {
    if (sc.score_value !== null && sc.score_value !== undefined) {
      scoreMap.set(`${sc.student_id}_${sc.subject_id}_${sc.term_month_id}`, Number(sc.score_value));
    }
  });

  // Pre-split termMonths by semester
  const sem1Regular = termMonths.filter((m) => m.term_number === 1 && !m.is_semester_exam);
  const sem1Exam = termMonths.find((m) => m.term_number === 1 && m.is_semester_exam);
  const sem2Regular = termMonths.filter((m) => m.term_number === 2 && !m.is_semester_exam);
  const sem2Exam = termMonths.find((m) => m.term_number === 2 && m.is_semester_exam);

  const computeSubjectSemesterScore = (
    stuId: string,
    subjId: string,
    regularMonths: TermMonthItem[],
    examMonth?: TermMonthItem
  ): number | null => {
    const mVals: number[] = [];
    for (const rm of regularMonths) {
      const val = scoreMap.get(`${stuId}_${subjId}_${rm.id}`);
      if (val !== undefined) mVals.push(val);
    }
    const examVal = examMonth ? scoreMap.get(`${stuId}_${subjId}_${examMonth.id}`) : undefined;

    if (mVals.length > 0 && examVal !== undefined) {
      const mAvg = mVals.reduce((a, b) => a + b, 0) / mVals.length;
      return (mAvg + examVal) / 2;
    }
    if (mVals.length > 0) {
      return mVals.reduce((a, b) => a + b, 0) / mVals.length;
    }
    if (examVal !== undefined) {
      return examVal;
    }
    return null;
  };

  const computeMonthOverallAvg50 = (stuId: string, tmId: string, gradeLevel: number): number | null => {
    let rawTotal = 0;
    let scoredMax = 0;
    for (const subj of subjects) {
      if (!subj.id) continue;
      const val = scoreMap.get(`${stuId}_${subj.id}_${tmId}`);
      if (val !== undefined) {
        rawTotal += val;
        scoredMax += getSubjectMaxForGrade(subj, gradeLevel);
      }
    }
    if (scoredMax <= 0) return null;
    return (rawTotal / scoredMax) * 50;
  };

  const computeStudentSemesterAvg50 = (
    stuId: string,
    gradeLevel: number,
    regularMonths: TermMonthItem[],
    examMonth?: TermMonthItem
  ): number | null => {
    const mAvgs: number[] = [];
    for (const rm of regularMonths) {
      const avg = computeMonthOverallAvg50(stuId, rm.id, gradeLevel);
      if (avg !== null) mAvgs.push(avg);
    }
    const examAvg = examMonth ? computeMonthOverallAvg50(stuId, examMonth.id, gradeLevel) : null;

    if (mAvgs.length > 0 && examAvg !== null) {
      const mAvg = mAvgs.reduce((a, b) => a + b, 0) / mAvgs.length;
      return (mAvg + examAvg) / 2;
    }
    if (mAvgs.length > 0) {
      return mAvgs.reduce((a, b) => a + b, 0) / mAvgs.length;
    }
    if (examAvg !== null) {
      return examAvg;
    }
    return null;
  };

  const subjectRows: SubjectYearEndStats[] = [];

  for (const subj of subjects) {
    if (!subj.id) continue;
    const row = createEmptyStatsRow(subj.id, subj.name || subj.subject_name || subj.code);
    let hasAnyScoredStudent = false;

    for (const stu of eligibleStudents) {
      const cls = stu.class_id ? classById.get(stu.class_id) : undefined;
      const gradeLevel = cls?.grade_level || 7;
      const maxScore = getSubjectMaxForGrade(subj, gradeLevel);
      if (maxScore <= 0) continue;

      let stuSubjScore: number | null = null;
      if (period === 'sem1') {
        stuSubjScore = computeSubjectSemesterScore(stu.id, subj.id, sem1Regular, sem1Exam);
      } else if (period === 'sem2') {
        stuSubjScore = computeSubjectSemesterScore(stu.id, subj.id, sem2Regular, sem2Exam);
      } else {
        const s1 = computeSubjectSemesterScore(stu.id, subj.id, sem1Regular, sem1Exam);
        const s2 = computeSubjectSemesterScore(stu.id, subj.id, sem2Regular, sem2Exam);
        if (s1 !== null && s2 !== null) {
          stuSubjScore = (s1 + s2) / 2;
        } else if (s1 !== null) {
          stuSubjScore = s1;
        } else if (s2 !== null) {
          stuSubjScore = s2;
        }
      }

      if (stuSubjScore !== null) {
        hasAnyScoredStudent = true;
        const pct = Math.min(100, Math.max(0, (stuSubjScore / maxScore) * 100));
        const gradeEn = calculateEnglishGrade(pct);
        if (gradeEn !== '-') {
          incrementGradeBucket(row, gradeEn, stu.gender === 'ស្រី');
        }
      }
    }

    if (!onlySubjectsWithScores || hasAnyScoredStudent) {
      subjectRows.push(row);
    }
  }

  // Compute Overall Row ("និទ្ទេសរួម")
  const overallRow = createEmptyStatsRow('overall', 'និទ្ទេសរួម');
  for (const stu of eligibleStudents) {
    const cls = stu.class_id ? classById.get(stu.class_id) : undefined;
    const gradeLevel = cls?.grade_level || 7;

    let overallAvg: number | null = null;
    if (period === 'sem1') {
      overallAvg = computeStudentSemesterAvg50(stu.id, gradeLevel, sem1Regular, sem1Exam);
    } else if (period === 'sem2') {
      overallAvg = computeStudentSemesterAvg50(stu.id, gradeLevel, sem2Regular, sem2Exam);
    } else {
      const a1 = computeStudentSemesterAvg50(stu.id, gradeLevel, sem1Regular, sem1Exam);
      const a2 = computeStudentSemesterAvg50(stu.id, gradeLevel, sem2Regular, sem2Exam);
      if (a1 !== null && a2 !== null) {
        overallAvg = Number(((a1 + a2) / 2).toFixed(2));
      } else if (a1 !== null) {
        overallAvg = Number(a1.toFixed(2));
      } else if (a2 !== null) {
        overallAvg = Number(a2.toFixed(2));
      }
    }

    if (overallAvg !== null) {
      const gradeEn = getGradeEnFromAvg50(overallAvg);
      incrementGradeBucket(overallRow, gradeEn, stu.gender === 'ស្រី');
    }
  }

  return {
    subjectRows,
    overallRow,
    totalCandidates: eligibleStudents.length,
    totalFemaleCandidates: eligibleStudents.filter((s) => s.gender === 'ស្រី').length,
    overallPassedTotal: overallRow.passed.total,
    overallPassedFemale: overallRow.passed.female,
    excludedDropoutsCount,
  };
}

/**
 * Exports the Year-End Subject Results Report to Excel (.xlsx) matching the official MoEYS format.
 */
export async function exportYearEndSubjectResultsToExcel(params: {
  ministryLineKh: string;
  departmentLineKh: string;
  schoolNameKh: string;
  reportTitle: string;
  academicYearName: string;
  data: YearEndSubjectResultsData;
  displayMode?: YearEndDisplayMode;
}): Promise<void> {
  const {
    ministryLineKh,
    departmentLineKh,
    schoolNameKh,
    reportTitle,
    academicYearName,
    data,
    displayMode = 'count',
  } = params;

  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet('លទ្ធផលចុងឆ្នាំតាមមុខវិជ្ជា', {
    pageSetup: {
      orientation: 'landscape',
      paperSize: 9, // A4
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 1,
    },
  });

  const fontMoul: Partial<ExcelJS.Font> = { name: 'Khmer OS Muol Light', size: 12,};
  const fontMoul11: Partial<ExcelJS.Font> = { name: 'Khmer OS Muol Light', size: 11,};
  const fontMoul10: Partial<ExcelJS.Font> = { name: 'Khmer OS Muol Light', size: 10,};
  const fontBold: Partial<ExcelJS.Font> = { name: 'Khmer OS Siemreap', size: 10, bold: true };
  const fontBlueBold: Partial<ExcelJS.Font> = { name: 'Khmer OS Siemreap', size: 10, bold: true, color: { argb: 'FF1D4ED8' } };
  const fontRedBold: Partial<ExcelJS.Font> = { name: 'Khmer OS Siemreap', size: 10, bold: true, color: { argb: 'FFDC2626' } };
  const fontBlue: Partial<ExcelJS.Font> = { name: 'Khmer OS Siemreap', size: 10, color: { argb: 'FF1D4ED8' } };
  const fontRed: Partial<ExcelJS.Font> = { name: 'Khmer OS Siemreap', size: 10, color: { argb: 'FFDC2626' } };
  const fontRegular: Partial<ExcelJS.Font> = { name: 'Khmer OS Siemreap', size: 10 };

  const creamFill: ExcelJS.Fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FFFEF3C7' }, // Soft warm cream
  };
  const lightCreamFill: ExcelJS.Fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FFFFFBEB' },
  };
  const borderThin: Partial<ExcelJS.Borders> = {
    top: { style: 'thin' },
    left: { style: 'thin' },
    bottom: { style: 'thin' },
    right: { style: 'thin' },
  };

  // Official Kingdom Header (Rows 1-2)
  const r1 = sheet.addRow(['ព្រះរាជាណាចក្រកម្ពុជា']);
  r1.font = fontMoul;
  r1.alignment = { horizontal: 'center', vertical: 'middle' };
  r1.height = 22;

  const r2 = sheet.addRow(['ជាតិ សាសនា ព្រះមហាក្សត្រ']);
  r2.font = { ...fontMoul, size: 11 };
  r2.alignment = { horizontal: 'center', vertical: 'top' };
  r2.height = 22;

  // Ministry / Department / School (Rows 3-5)
  const r3 = sheet.addRow([ministryLineKh]);
  r3.font = fontMoul11;
  r3.height = 20;
  r3.alignment = { vertical: 'top' };
  const r4 = sheet.addRow([departmentLineKh]);
  r4.font = fontMoul11;
  r4.height = 20;
  r4.alignment = { vertical: 'top' };
  const r5 = sheet.addRow([schoolNameKh]);
  r5.font = fontMoul11;
  r5.height = 20;
  r5.alignment = { vertical: 'top' };
  r5.height = 20;

  // Report Title (Row 6)
  const r6 = sheet.addRow([reportTitle]);
  r6.font = fontMoul11;
  r6.alignment = { horizontal: 'center', vertical: 'top' };
  r6.height = 24;

  // Merge header rows 1..6 AFTER adding all rows
  sheet.mergeCells('A1:S1');
  sheet.mergeCells('A2:S2');
  sheet.mergeCells('A3:F3');
  sheet.mergeCells('A4:F4');
  sheet.mergeCells('A5:F5');
  sheet.mergeCells('A6:S6');

  // Table Headers (Rows 7 & 8)
  const h1 = sheet.addRow([
    displayMode === 'percentage' ? 'ជាភាគរយ (%)' : 'ជាចំនួន',
    'A', '',
    'B', '',
    'C', '',
    'D', '',
    'E', '',
    'F', '',
    'បេក្ខជនប្រឡងជាប់', '',
    'ABC', '',
    'DEF', '',
  ]);
  h1.height = 24;

  const h2 = sheet.addRow([
    'មុខវិជ្ជា',
    'សរុប', 'ស្រី',
    'សរុប', 'ស្រី',
    'សរុប', 'ស្រី',
    'សរុប', 'ស្រី',
    'សរុប', 'ស្រី',
    'សរុប', 'ស្រី',
    'សរុប', 'ស្រី',
    'សរុប', 'ស្រី',
    'សរុប', 'ស្រី',
  ]);
  h2.height = 20;

  // Style Table Header Rows 7 & 8 before merging
  const blueCols = new Set([2, 3, 4, 5, 6, 7, 14, 15, 16, 17]);
  const redCols = new Set([8, 9, 10, 11, 12, 13, 18, 19]);

  for (let c = 1; c <= 19; c++) {
    const c7 = h1.getCell(c);
    c7.fill = creamFill;
    c7.border = borderThin;
    c7.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    if (c === 1) c7.font = fontBold;
    else if (blueCols.has(c)) c7.font = fontBlueBold;
    else if (redCols.has(c)) c7.font = fontRedBold;

    const c8 = h2.getCell(c);
    c8.fill = c === 1 ? creamFill : { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFFFFF' } };
    c8.border = borderThin;
    c8.font = fontBold;
    c8.alignment = { horizontal: 'center', vertical: 'middle' };
  }

  // Merge Table Header Pairs in Row 7
  sheet.mergeCells('B7:C7');
  sheet.mergeCells('D7:E7');
  sheet.mergeCells('F7:G7');
  sheet.mergeCells('H7:I7');
  sheet.mergeCells('J7:K7');
  sheet.mergeCells('L7:M7');
  sheet.mergeCells('N7:O7');
  sheet.mergeCells('P7:Q7');
  sheet.mergeCells('R7:S7');

  // Data Rows (Subjects + និទ្ទេសរួម)
  const allRows = [...data.subjectRows, data.overallRow];
  allRows.forEach((row, idx) => {
    const isOverall = idx === allRows.length - 1;
    const { totalScored, femaleScored } = getRowScoredTotals(row);
    const fmtT = (val: number) => formatYearEndStatValue(val, totalScored, displayMode);
    const fmtF = (val: number) => formatYearEndStatValue(val, femaleScored, displayMode);

    const excelRow = sheet.addRow([
      row.nameKh,
      fmtT(row.A.total), fmtF(row.A.female),
      fmtT(row.B.total), fmtF(row.B.female),
      fmtT(row.C.total), fmtF(row.C.female),
      fmtT(row.D.total), fmtF(row.D.female),
      fmtT(row.E.total), fmtF(row.E.female),
      fmtT(row.F.total), fmtF(row.F.female),
      fmtT(row.passed.total), fmtF(row.passed.female),
      fmtT(row.abc.total), fmtF(row.abc.female),
      fmtT(row.def.total), fmtF(row.def.female),
    ]);
    excelRow.height = 20;

    for (let c = 1; c <= 19; c++) {
      const cell = excelRow.getCell(c);
      cell.border = borderThin;
      if (c === 1) {
        cell.fill = lightCreamFill;
        cell.font = isOverall ? fontBold : fontRegular;
        cell.alignment = { horizontal: 'left', vertical: 'middle' };
      } else {
        cell.alignment = { horizontal: 'center', vertical: 'middle' };
        if (isOverall) {
          cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8FAFC' } };
          cell.font = blueCols.has(c) ? fontBlueBold : fontRedBold;
        } else {
          cell.font = blueCols.has(c) ? fontBlue : fontRed;
        }
      }
    }
  });

  // Summary Line below table
  const passPctTotal = data.totalCandidates > 0 ? Number(((data.overallPassedTotal / data.totalCandidates) * 100).toFixed(1)) : 0;
  const passPctFemale = data.totalFemaleCandidates > 0 ? Number(((data.overallPassedFemale / data.totalFemaleCandidates) * 100).toFixed(1)) : 0;
  const summaryText =
    displayMode === 'percentage'
      ? `ចំនួនបេក្ខជនសរុប ${toKhmerNum(data.totalCandidates)} នាក់ ស្រី ${toKhmerNum(
          data.totalFemaleCandidates
        )} នាក់ ចំនួនបេក្ខជនប្រឡងជាប់សរុប ${toKhmerNum(data.overallPassedTotal)} នាក់ (${toKhmerNum(passPctTotal)}%) ស្រី ${toKhmerNum(
          data.overallPassedFemale
        )} នាក់ (${toKhmerNum(passPctFemale)}%)`
      : `ចំនួនបេក្ខជនសរុប ${toKhmerNum(data.totalCandidates)} នាក់ ស្រី ${toKhmerNum(
          data.totalFemaleCandidates
        )} នាក់ ចំនួនបេក្ខជនប្រឡងជាប់សរុប ${toKhmerNum(data.overallPassedTotal)} នាក់ ស្រី ${toKhmerNum(
          data.overallPassedFemale
        )} នាក់`;
  const sumRow = sheet.addRow([summaryText]);
  sumRow.font = fontRegular;
  sumRow.height = 22;
  sheet.mergeCells(`A${sumRow.number}:S${sumRow.number}`);

  // Signature Block
  sheet.addRow([]);
  const sigDateRow = sheet.addRow(['', '', '', '', '', '', '', '', '', '', 'ថ្ងៃ........................ ខែ................ ឆ្នាំ........... .....ស័ក ព.ស.២៥.......']);
  sigDateRow.font = fontRegular;
  sheet.mergeCells(`K${sigDateRow.number}:S${sigDateRow.number}`);
  sigDateRow.getCell(12).alignment = { horizontal: 'center' };

  const sigRow1 = sheet.addRow(['', 'បានឃើញ និងឯកភាព', '', '', '', '', '', '', '', '', `${schoolNameKh || 'សាលារៀន'}, ថ្ងៃទី........ ខែ.......... ឆ្នាំ២០.......`]);
  sigRow1.font = fontRegular;
  sheet.mergeCells(`B${sigRow1.number}:E${sigRow1.number}`);
  sigRow1.getCell(2).alignment = { horizontal: 'center' };
  sheet.mergeCells(`K${sigRow1.number}:S${sigRow1.number}`);
  sigRow1.getCell(12).alignment = { horizontal: 'center' };

  const sigRow2 = sheet.addRow(['', 'នាយកសាលា', '', '', '', '', '', '', '', '', 'អ្នកធ្វើតារាង']);
  sigRow2.font = fontMoul10;
  sheet.mergeCells(`B${sigRow2.number}:E${sigRow2.number}`);
  sigRow2.getCell(2).alignment = { horizontal: 'center' };
  sheet.mergeCells(`K${sigRow2.number}:S${sigRow2.number}`);
  sigRow2.getCell(12).alignment = { horizontal: 'center' };

  // Column widths
  sheet.getColumn(1).width = 18;
  for (let c = 2; c <= 19; c++) {
    sheet.getColumn(c).width = displayMode === 'percentage' ? (c === 14 || c === 15 ? 9 : 7.5) : (c === 14 || c === 15 ? 8.5 : 6);
  }

  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer as any], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `របាយការណ៍លទ្ធផលចុងឆ្នាំតាមមុខវិជ្ជា_${displayMode === 'percentage' ? 'ភាគរយ_' : 'ចំនួន_'}${academicYearName}.xlsx`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
