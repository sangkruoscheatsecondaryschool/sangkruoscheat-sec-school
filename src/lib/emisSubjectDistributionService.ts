import ExcelJS from 'exceljs';
import { StudentWithClass } from '@/services/studentsService';
import { ClassItem } from '@/services/classesService';
import { SubjectItem } from '@/services/subjectsService';
import { TermMonthItem, ScoreItem } from '@/services/scoresService';
import { toKhmerNum } from '@/lib/khmerNumerals';

export interface EmisScoreBinDef {
  key: string;
  label: string;
  min: number;
  max: number;
}

export const EMIS_SCORE_BINS: readonly EmisScoreBinDef[] = [
  { key: '0', label: '0', min: 0, max: 0 },
  { key: '1-10', label: '1-10', min: 0, max: 10 },
  { key: '11-20', label: '11-20', min: 10, max: 20 },
  { key: '21-30', label: '21-30', min: 20, max: 30 },
  { key: '31-40', label: '31-40', min: 30, max: 40 },
  { key: '41-50', label: '41-50', min: 40, max: 50 },
  { key: '51-60', label: '51-60', min: 50, max: 60 },
  { key: '61-70', label: '61-70', min: 60, max: 70 },
  { key: '71-80', label: '71-80', min: 70, max: 80 },
  { key: '81-90', label: '81-90', min: 80, max: 90 },
  { key: '91-100', label: '91-100', min: 90, max: 100 },
];

export interface GenderBinCounts {
  bins: number[]; // length 11 matching EMIS_SCORE_BINS
  total: number;
  passed: number;
}

export interface EmisSubjectDistributionRow {
  subjectId: string;
  subjectNameKh: string;
  maxScore: number;
  female: GenderBinCounts;
  male: GenderBinCounts;
}

export interface EmisGradeDistributionData {
  gradeLevel: number;
  rows: EmisSubjectDistributionRow[];
  hasSem1Exam: boolean;
  hasSem2Exam: boolean;
  excludedDropoutsCount: number;
}

function emptyGenderCounts(): GenderBinCounts {
  return {
    bins: new Array(EMIS_SCORE_BINS.length).fill(0),
    total: 0,
    passed: 0,
  };
}

export function getSubjectMaxForGrade(subj: SubjectItem, gradeLevel: number): number {
  if (gradeLevel === 8) return subj.maxG8 || 50;
  if (gradeLevel === 9) return subj.maxG9 || 50;
  return subj.maxG7 || 50;
}

export function isEmisBinDisabled(binIndex: number, maxScore: number): boolean {
  if (binIndex === 0) return false;
  return EMIS_SCORE_BINS[binIndex].min >= maxScore;
}

export function getEmisScoreBinIndex(score: number): number {
  if (score <= 0) return 0;
  if (score <= 10) return 1;
  if (score <= 20) return 2;
  if (score <= 30) return 3;
  if (score <= 40) return 4;
  if (score <= 50) return 5;
  if (score <= 60) return 6;
  if (score <= 70) return 7;
  if (score <= 80) return 8;
  if (score <= 90) return 9;
  return 10;
}

/**
 * Computes MoEYS EMIS "តារាងពិន្ទុតាមមុខវិជ្ជាសម្រាប់មធ្យមសិក្សា" for a specific grade level.
 * Uses (Semester 1 Exam + Semester 2 Exam) / 2, or whichever semester exam is available.
 */
export function computeEmisSubjectDistribution(params: {
  students: StudentWithClass[];
  classes: ClassItem[];
  subjects: SubjectItem[];
  termMonths: TermMonthItem[];
  scores: ScoreItem[];
  gradeLevel: number;
}): EmisGradeDistributionData {
  const { students, classes, subjects, termMonths, scores, gradeLevel } = params;

  const classById = new Map<string, ClassItem>();
  classes.forEach((c) => classById.set(c.id, c));

  const gradeStudents = students.filter((s) => {
    const cls = s.class_id ? classById.get(s.class_id) : undefined;
    return cls?.grade_level === gradeLevel;
  });

  let excludedDropoutsCount = 0;
  const eligibleStudents = gradeStudents.filter((s) => {
    if (s.status === 'graduated') return false;
    const ds = s.dropout_status;
    if (
      s.status === 'dropped' ||
      ds === 'dropout_sem1' ||
      ds === 'dropout_sem2' ||
      ds === 'dropped' ||
      ds === 'transferred_out'
    ) {
      excludedDropoutsCount++;
      return false;
    }
    return true;
  });

  const sem1Exam = termMonths.find((m) => m.term_number === 1 && m.is_semester_exam);
  const sem2Exam = termMonths.find((m) => m.term_number === 2 && m.is_semester_exam);

  const scoreMap = new Map<string, number>();
  let hasSem1Exam = false;
  let hasSem2Exam = false;

  scores.forEach((sc) => {
    if (sc.score_value === null || sc.score_value === undefined) return;
    if (sem1Exam && sc.term_month_id === sem1Exam.id) hasSem1Exam = true;
    if (sem2Exam && sc.term_month_id === sem2Exam.id) hasSem2Exam = true;
    scoreMap.set(`${sc.student_id}_${sc.subject_id}_${sc.term_month_id}`, Number(sc.score_value));
  });

  const activeSubjects = subjects.filter((subj) => Boolean(subj.id));

  const rows: EmisSubjectDistributionRow[] = activeSubjects.map((subj) => {
    const subjId = subj.id!;
    const maxScore = getSubjectMaxForGrade(subj, gradeLevel);
    const passThreshold = maxScore / 2;
    const female = emptyGenderCounts();
    const male = emptyGenderCounts();

    for (const stu of eligibleStudents) {
      const s1 = sem1Exam ? scoreMap.get(`${stu.id}_${subjId}_${sem1Exam.id}`) : undefined;
      const s2 = sem2Exam ? scoreMap.get(`${stu.id}_${subjId}_${sem2Exam.id}`) : undefined;

      let avgScore: number | null = null;
      if (s1 !== undefined && s2 !== undefined) {
        avgScore = (s1 + s2) / 2;
      } else if (s1 !== undefined) {
        avgScore = s1;
      } else if (s2 !== undefined) {
        avgScore = s2;
      }

      if (avgScore === null) continue;

      const clamped = Math.max(0, Math.min(maxScore, avgScore));
      const binIdx = getEmisScoreBinIndex(clamped);
      const bucket = stu.gender === 'ស្រី' ? female : male;

      bucket.bins[binIdx] += 1;
      bucket.total += 1;
      if (avgScore >= passThreshold) {
        bucket.passed += 1;
      }
    }

    return {
      subjectId: subjId,
      subjectNameKh: subj.name || subj.subject_name || subj.code,
      maxScore,
      female,
      male,
    };
  });

  return {
    gradeLevel,
    rows,
    hasSem1Exam,
    hasSem2Exam,
    excludedDropoutsCount,
  };
}

export async function exportEmisSubjectDistributionToExcel(params: {
  ministryLineKh: string;
  departmentLineKh: string;
  schoolNameKh: string;
  schoolNameEn?: string;
  schoolCode?: string;
  principalNameKh?: string;
  academicYearName: string;
  gradeDatasets: EmisGradeDistributionData[];
}): Promise<void> {
  const {
    ministryLineKh,
    departmentLineKh,
    schoolNameKh,
    schoolNameEn,
    schoolCode,
    principalNameKh,
    academicYearName,
    gradeDatasets,
  } = params;

  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'School Management System';

  const thinBorder: Partial<ExcelJS.Borders> = {
    top: { style: 'thin', color: { argb: 'FF0F172A' } },
    left: { style: 'thin', color: { argb: 'FF0F172A' } },
    bottom: { style: 'thin', color: { argb: 'FF0F172A' } },
    right: { style: 'thin', color: { argb: 'FF0F172A' } },
  };

  const gradeSectionPrefixes: Record<number, string> = {
    7: '១',
    8: '២',
    9: '៣',
  };

  gradeDatasets.forEach((dataset, idx) => {
    const gradeKh = toKhmerNum(dataset.gradeLevel);
    const ws = workbook.addWorksheet(`ថ្នាក់ទី ${gradeKh}`, {
      pageSetup: { paperSize: 9, orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 1 },
    });

    // Top Kingdom & MoEYS header
    ws.mergeCells('A1:O1');
    ws.getCell('A1').value = 'ព្រះរាជាណាចក្រកម្ពុជា';
    ws.getCell('A1').font = { name: 'Khmer OS Muol Light', size: 12, bold: true };
    ws.getCell('A1').alignment = { horizontal: 'center', vertical: 'middle' };

    ws.mergeCells('A2:O2');
    ws.getCell('A2').value = 'ជាតិ សាសនា ព្រះមហាក្សត្រ';
    ws.getCell('A2').font = { name: 'Khmer OS Siemreap', size: 11, bold: true };
    ws.getCell('A2').alignment = { horizontal: 'center', vertical: 'middle' };

    ws.mergeCells('A3:G3');
    ws.getCell('A3').value = ministryLineKh || 'ក្រសួងអប់រំ យុវជន និងកីឡា';
    ws.getCell('A3').font = { name: 'Khmer OS Siemreap', size: 10, bold: true };

    ws.mergeCells('A4:G4');
    ws.getCell('A4').value = departmentLineKh || 'មន្ទីរអប់រំ យុវជន និងកីឡា';
    ws.getCell('A4').font = { name: 'Khmer OS Siemreap', size: 10, bold: true };

    ws.mergeCells('A5:G5');
    ws.getCell('A5').value = `${schoolNameKh}${schoolNameEn ? ` (${schoolNameEn})` : ''}${schoolCode ? ` - កូដ៖ ${schoolCode}` : ''}`;
    ws.getCell('A5').font = { name: 'Khmer OS Siemreap', size: 10, bold: true };

    ws.mergeCells('A6:O6');
    ws.getCell('A6').value = `តារាងពិន្ទុតាមមុខវិជ្ជាសម្រាប់មធ្យមសិក្សា - ឆ្នាំសិក្សា ${toKhmerNum(academicYearName)}`;
    ws.getCell('A6').font = { name: 'Khmer OS Muol Light', size: 12, bold: true };
    ws.getCell('A6').alignment = { horizontal: 'center', vertical: 'middle' };

    const secPrefix = gradeSectionPrefixes[dataset.gradeLevel] || toKhmerNum(idx + 1);
    ws.mergeCells('A7:O7');
    ws.getCell('A7').value = `${secPrefix}. ថ្នាក់ទី ${gradeKh}`;
    ws.getCell('A7').font = { name: 'Khmer OS Siemreap', size: 11, bold: true };

    // Table Header Rows 8 & 9
    ws.mergeCells('A8:A9');
    ws.getCell('A8').value = 'មុខវិជ្ជា';
    ws.mergeCells('B8:B9');
    ws.getCell('B8').value = 'ភេទ';
    ws.mergeCells('C8:M8');
    ws.getCell('C8').value = 'ពិន្ទុមធ្យម (ប្រឡងឆមាសទី ១ + ប្រឡងឆមាសទី ២) ចែក ២';
    ws.mergeCells('N8:N9');
    ws.getCell('N8').value = 'សរុប';
    ws.mergeCells('O8:O9');
    ws.getCell('O8').value = 'សរុបសិស្សជាប់';

    EMIS_SCORE_BINS.forEach((bin, bIdx) => {
      ws.getRow(9).getCell(3 + bIdx).value = bin.label;
    });

    for (let r = 8; r <= 9; r++) {
      ws.getRow(r).height = 24;
      for (let c = 1; c <= 15; c++) {
        const cell = ws.getRow(r).getCell(c);
        cell.font = { name: 'Khmer OS Siemreap', size: 10, bold: true };
        cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF1F5F9' } };
        cell.border = thinBorder;
      }
    }

    let currentRow = 10;
    dataset.rows.forEach((row) => {
      const rFemale = currentRow;
      const rMale = currentRow + 1;
      ws.mergeCells(`A${rFemale}:A${rMale}`);
      ws.getCell(`A${rFemale}`).value = row.subjectNameKh;

      const writeGenderRow = (rowNum: number, label: string, counts: GenderBinCounts) => {
        const excelRow = ws.getRow(rowNum);
        excelRow.height = 20;
        excelRow.getCell(2).value = label;
        EMIS_SCORE_BINS.forEach((_, bIdx) => {
          const disabled = isEmisBinDisabled(bIdx, row.maxScore);
          const val = counts.bins[bIdx];
          excelRow.getCell(3 + bIdx).value = disabled ? '' : val > 0 ? val : '';
        });
        excelRow.getCell(14).value = counts.total;
        excelRow.getCell(15).value = counts.passed;

        for (let c = 1; c <= 15; c++) {
          const cell = excelRow.getCell(c);
          cell.font = { name: 'Khmer OS Siemreap', size: 10, bold: c === 1 || c === 14 || c === 15 };
          cell.alignment = { horizontal: c === 1 ? 'left' : 'center', vertical: 'middle' };
          cell.border = thinBorder;

          if (c >= 3 && c <= 13 && isEmisBinDisabled(c - 3, row.maxScore)) {
            cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFCBD5E1' } };
          } else if (c === 14) {
            cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE2E8F0' } };
          }
        }
      };

      writeGenderRow(rFemale, 'ស្រី', row.female);
      writeGenderRow(rMale, 'ប្រុស', row.male);
      currentRow += 2;
    });

    if (principalNameKh) {
      currentRow += 2;
      ws.mergeCells(`A${currentRow}:E${currentRow}`);
      ws.getCell(`A${currentRow}`).value = 'បានឃើញ និងឯកភាព';
      ws.getCell(`A${currentRow}`).alignment = { horizontal: 'center' };
      ws.getCell(`A${currentRow}`).font = { name: 'Khmer OS Siemreap', size: 10 };

      ws.mergeCells(`A${currentRow + 1}:E${currentRow + 1}`);
      ws.getCell(`A${currentRow + 1}`).value = 'នាយកសាលា';
      ws.getCell(`A${currentRow + 1}`).alignment = { horizontal: 'center' };
      ws.getCell(`A${currentRow + 1}`).font = { name: 'Khmer OS Siemreap', size: 10, bold: true };

      ws.mergeCells(`A${currentRow + 4}:E${currentRow + 4}`);
      ws.getCell(`A${currentRow + 4}`).value = principalNameKh;
      ws.getCell(`A${currentRow + 4}`).alignment = { horizontal: 'center' };
      ws.getCell(`A${currentRow + 4}`).font = { name: 'Khmer OS Siemreap', size: 10, bold: true };
    }

    ws.columns = [
      { width: 26 },
      { width: 8 },
      ...EMIS_SCORE_BINS.map(() => ({ width: 8.5 })),
      { width: 10 },
      { width: 13 },
    ];
  });

  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `EMIS_Subject_Score_Distribution_${academicYearName}.xlsx`;
  a.click();
  URL.revokeObjectURL(url);
}
