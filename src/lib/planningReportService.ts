import ExcelJS from 'exceljs';
import { StudentWithClass } from '@/services/studentsService';
import { toKhmerNum } from '@/lib/khmerNumerals';
import {
  calculateStudentAge,
  normalizeAcademicYearStartDate,
} from '@/types/database.types';

export interface AgeDemographicsRow {
  ageKey: '12' | '13' | '14' | '15' | '16' | '17' | '18' | '19+';
  ageLabelKh: string;
  // Grade 7
  g7_new_total: number;
  g7_new_female: number;
  g7_rep_total: number;
  g7_rep_female: number;
  // Grade 8
  g8_prom_total: number;
  g8_prom_female: number;
  g8_rep_total: number;
  g8_rep_female: number;
  // Grade 9
  g9_prom_total: number;
  g9_prom_female: number;
  g9_rep_total: number;
  g9_rep_female: number;
  // Total Lower Secondary
  tot_prom_total: number;
  tot_prom_female: number;
  tot_rep_total: number;
  tot_rep_female: number;
}

export interface AgeDemographicsReportData {
  rows: AgeDemographicsRow[];
  totals: {
    g7_new_total: number;
    g7_new_female: number;
    g7_rep_total: number;
    g7_rep_female: number;
    g8_prom_total: number;
    g8_prom_female: number;
    g8_rep_total: number;
    g8_rep_female: number;
    g9_prom_total: number;
    g9_prom_female: number;
    g9_rep_total: number;
    g9_rep_female: number;
    tot_prom_total: number;
    tot_prom_female: number;
    tot_rep_total: number;
    tot_rep_female: number;
  };
  grandTotal: number;
  grandFemaleTotal: number;
}

export const BLOCKED_CELLS: Record<string, Record<string, boolean>> = {
  '12': {
    g7_rep: true,
    g8_prom: true,
    g8_rep: true,
    g9_prom: true,
    g9_rep: true,
    tot_rep: true,
  },
  '13': {
    g8_rep: true,
    g9_prom: true,
    g9_rep: true,
  },
  '14': {
    g9_rep: true,
  },
};

export function isCellBlocked(ageKey: string, colKey: string): boolean {
  return Boolean(BLOCKED_CELLS[ageKey]?.[colKey]);
}

/**
 * Calculates student age as of Academic Year start date (e.g. '2026-11-01').
 * Rule:
 * Exact age on start_date = refYear - birthYear - (before birthday ? 1 : 0)
 * Example: On 2026-11-01, born 2014-11-01 -> 12 yrs; born 2014-11-02 -> 11 yrs (counted in <= 12).
 * If student age <= 12 -> row '12'
 * If student age >= 19 -> row '19+'
 */
export function computeAgeDemographics(
  students: StudentWithClass[],
  academicYearStartDate: string | number = '2026-11-01'
): AgeDemographicsReportData {
  const refStartDate = normalizeAcademicYearStartDate(academicYearStartDate);
  const ageKeys: ('12' | '13' | '14' | '15' | '16' | '17' | '18' | '19+')[] = [
    '12',
    '13',
    '14',
    '15',
    '16',
    '17',
    '18',
    '19+',
  ];

  const rowsMap: Record<string, AgeDemographicsRow> = {};
  ageKeys.forEach((key) => {
    rowsMap[key] = {
      ageKey: key,
      ageLabelKh: key === '19+' ? '១៩+' : toKhmerNum(parseInt(key, 10)),
      g7_new_total: 0,
      g7_new_female: 0,
      g7_rep_total: 0,
      g7_rep_female: 0,
      g8_prom_total: 0,
      g8_prom_female: 0,
      g8_rep_total: 0,
      g8_rep_female: 0,
      g9_prom_total: 0,
      g9_prom_female: 0,
      g9_rep_total: 0,
      g9_rep_female: 0,
      tot_prom_total: 0,
      tot_prom_female: 0,
      tot_rep_total: 0,
      tot_rep_female: 0,
    };
  });

  students.forEach((s) => {
    // Only count active or continuing students at beginning of academic year
    // (Exclude students who never enrolled, transferred out, or graduated)
    if (
      s.dropout_status === 'transferred_out' ||
      s.student_condition === 'transferred_out' ||
      s.student_condition === 'graduated' ||
      s.status === 'graduated'
    ) {
      return;
    }

    // Determine grade level (7, 8, 9)
    let grade = s.grade_level;
    if (!grade && s.class_name) {
      const match = s.class_name.match(/\d+/);
      if (match) grade = parseInt(match[0], 10);
    }
    if (!grade || grade < 7 || grade > 9) {
      grade = 7;
    }

    const isFemale = s.gender === 'ស្រី' || s.gender === 'female' || s.gender === 'F';
    const isRepeating = s.enrollment_type === 'repeating';

    // Determine exact age as of Academic Year start date (e.g. 2026-11-01)
    const computedAge = calculateStudentAge(s.dob, refStartDate);
    const rawAge = computedAge !== null ? computedAge : parseInt(refStartDate.slice(0, 4), 10) - 2011;

    // MoEYS Dark Cells rule: clamp underage students into the minimum valid unblocked age row
    // so no student is ever hidden inside a dark cell while keeping totals 100% consistent.
    const minValidAge =
      grade === 7
        ? isRepeating
          ? 13
          : 12
        : grade === 8
        ? isRepeating
          ? 14
          : 13
        : isRepeating
        ? 15
        : 14;
    const effectiveAge = Math.max(rawAge, minValidAge);

    let targetKey: '12' | '13' | '14' | '15' | '16' | '17' | '18' | '19+';
    if (effectiveAge <= 12) {
      targetKey = '12';
    } else if (effectiveAge >= 19) {
      targetKey = '19+';
    } else {
      targetKey = String(effectiveAge) as any;
    }

    const row = rowsMap[targetKey];
    if (!row) return;

    if (grade === 7) {
      if (isRepeating) {
        row.g7_rep_total++;
        if (isFemale) row.g7_rep_female++;
        row.tot_rep_total++;
        if (isFemale) row.tot_rep_female++;
      } else {
        row.g7_new_total++;
        if (isFemale) row.g7_new_female++;
        row.tot_prom_total++;
        if (isFemale) row.tot_prom_female++;
      }
    } else if (grade === 8) {
      if (isRepeating) {
        row.g8_rep_total++;
        if (isFemale) row.g8_rep_female++;
        row.tot_rep_total++;
        if (isFemale) row.tot_rep_female++;
      } else {
        row.g8_prom_total++;
        if (isFemale) row.g8_prom_female++;
        row.tot_prom_total++;
        if (isFemale) row.tot_prom_female++;
      }
    } else if (grade === 9) {
      if (isRepeating) {
        row.g9_rep_total++;
        if (isFemale) row.g9_rep_female++;
        row.tot_rep_total++;
        if (isFemale) row.tot_rep_female++;
      } else {
        row.g9_prom_total++;
        if (isFemale) row.g9_prom_female++;
        row.tot_prom_total++;
        if (isFemale) row.tot_prom_female++;
      }
    }
  });

  const rows = ageKeys.map((k) => rowsMap[k]);

  // Totals row calculation
  const totals = {
    g7_new_total: rows.reduce((acc, r) => acc + r.g7_new_total, 0),
    g7_new_female: rows.reduce((acc, r) => acc + r.g7_new_female, 0),
    g7_rep_total: rows.reduce((acc, r) => acc + r.g7_rep_total, 0),
    g7_rep_female: rows.reduce((acc, r) => acc + r.g7_rep_female, 0),
    g8_prom_total: rows.reduce((acc, r) => acc + r.g8_prom_total, 0),
    g8_prom_female: rows.reduce((acc, r) => acc + r.g8_prom_female, 0),
    g8_rep_total: rows.reduce((acc, r) => acc + r.g8_rep_total, 0),
    g8_rep_female: rows.reduce((acc, r) => acc + r.g8_rep_female, 0),
    g9_prom_total: rows.reduce((acc, r) => acc + r.g9_prom_total, 0),
    g9_prom_female: rows.reduce((acc, r) => acc + r.g9_prom_female, 0),
    g9_rep_total: rows.reduce((acc, r) => acc + r.g9_rep_total, 0),
    g9_rep_female: rows.reduce((acc, r) => acc + r.g9_rep_female, 0),
    tot_prom_total: rows.reduce((acc, r) => acc + r.tot_prom_total, 0),
    tot_prom_female: rows.reduce((acc, r) => acc + r.tot_prom_female, 0),
    tot_rep_total: rows.reduce((acc, r) => acc + r.tot_rep_total, 0),
    tot_rep_female: rows.reduce((acc, r) => acc + r.tot_rep_female, 0),
  };

  const grandTotal = totals.tot_prom_total + totals.tot_rep_total;
  const grandFemaleTotal = totals.tot_prom_female + totals.tot_rep_female;

  return {
    rows,
    totals,
    grandTotal,
    grandFemaleTotal,
  };
}

/**
 * Trigger browser file download from an ExcelJS buffer
 */
function downloadExcelBuffer(buffer: ArrayBuffer | Uint8Array, filename: string) {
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

/**
 * Exports official Table 2.(k) to Excel format matching MoEYS EMIS specifications
 */
export async function exportStudentAgeDemographicsToExcel(params: {
  schoolNameKh: string;
  academicYearName: string;
  data: AgeDemographicsReportData;
}): Promise<void> {
  const { schoolNameKh, academicYearName, data } = params;
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet('ស្ថិតិអាយុសិស្ស (២.ក)', {
    pageSetup: {
      orientation: 'landscape',
      paperSize: 9, // A4
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 1,
    },
  });

  // Fonts and Styles
  const fontTitle: Partial<ExcelJS.Font> = { name: 'Khmer OS Siemreap', size: 12, bold: true };
  const fontHeader: Partial<ExcelJS.Font> = { name: 'Khmer OS Siemreap', size: 10, bold: true };
  const fontData: Partial<ExcelJS.Font> = { name: 'Khmer OS Siemreap', size: 10 };
  const borderThin: Partial<ExcelJS.Borders> = {
    top: { style: 'thin' },
    left: { style: 'thin' },
    bottom: { style: 'thin' },
    right: { style: 'thin' },
  };
  const darkGrayFill: ExcelJS.Fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FF4B5563' }, // Dark Gray for blocked cells
  };
  const headerFill: ExcelJS.Fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FFF3F4F6' },
  };
  const totalRowFill: ExcelJS.Fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FFE5E7EB' },
  };

  // Row 1: Main Title
  const r1 = sheet.addRow(['២. សិស្ស']);
  r1.font = fontTitle;
  r1.height = 24;
  sheet.mergeCells('A1:Q1');

  // Row 2: Subtitle
  const r2 = sheet.addRow([`២.(ក) សិស្សថ្មី សិស្សឡើងថ្នាក់ និងសិស្សត្រួតថ្នាក់ ក្នុងឆ្នាំសិក្សា ${academicYearName}`]);
  r2.font = fontTitle;
  r2.height = 24;
  sheet.mergeCells('A2:Q2');

  // Row 3: School & Report Info
  const r3 = sheet.addRow([`${schoolNameKh}`]);
  r3.font = { name: 'Khmer OS Siemreap', size: 10, italic: true };
  r3.height = 20;
  sheet.mergeCells('A3:Q3');

  // 3-Level Table Header (Rows 4, 5, 6)
  // IMPORTANT: Add all 3 rows BEFORE calling sheet.mergeCells(),
  // otherwise mergeCells('A4:A6') pre-creates rows 5-6 and pushes addRow() to rows 7-8!
  const h1 = sheet.addRow([
    'អាយុ',
    'ថ្នាក់ទី ៧', '', '', '',
    'ថ្នាក់ទី ៨', '', '', '',
    'ថ្នាក់ទី ៩', '', '', '',
    'សរុបសិស្សមធ្យមសិក្សាបឋមភូមិ', '', '', '',
  ]);
  h1.height = 26;

  const h2 = sheet.addRow([
    '',
    'សិស្សថ្មី', '', 'សិស្សត្រួតថ្នាក់', '',
    'សិស្សឡើងថ្នាក់', '', 'សិស្សត្រួតថ្នាក់', '',
    'សិស្សឡើងថ្នាក់', '', 'សិស្សត្រួតថ្នាក់', '',
    'សិស្សឡើងថ្នាក់', '', 'សិស្សត្រួតថ្នាក់', '',
  ]);
  h2.height = 28;

  const h3 = sheet.addRow([
    '',
    'សរុប', 'ស្រី', 'សរុប', 'ស្រី',
    'សរុប', 'ស្រី', 'សរុប', 'ស្រី',
    'សរុប', 'ស្រី', 'សរុប', 'ស្រី',
    'សរុប', 'ស្រី', 'សរុប', 'ស្រី',
  ]);
  h3.height = 22;

  // Apply header styling across rows 4..6 before & with merges
  for (let r = 4; r <= 6; r++) {
    const row = sheet.getRow(r);
    for (let c = 1; c <= 17; c++) {
      const cell = row.getCell(c);
      cell.font = fontHeader;
      cell.fill = headerFill;
      cell.border = borderThin;
      cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    }
  }

  // Merge Header Cells (Now safely operating on rows 4, 5, 6)
  sheet.mergeCells('A4:A6');
  sheet.mergeCells('B4:E4');
  sheet.mergeCells('F4:I4');
  sheet.mergeCells('J4:M4');
  sheet.mergeCells('N4:Q4');

  sheet.mergeCells('B5:C5');
  sheet.mergeCells('D5:E5');
  sheet.mergeCells('F5:G5');
  sheet.mergeCells('H5:I5');
  sheet.mergeCells('J5:K5');
  sheet.mergeCells('L5:M5');
  sheet.mergeCells('N5:O5');
  sheet.mergeCells('P5:Q5');

  // Data Rows (Ages: 12 to 19+)
  data.rows.forEach((r) => {
    const dataRow = sheet.addRow([
      r.ageLabelKh,
      // G7
      r.g7_new_total || '',
      r.g7_new_female || '',
      isCellBlocked(r.ageKey, 'g7_rep') ? '' : r.g7_rep_total || '',
      isCellBlocked(r.ageKey, 'g7_rep') ? '' : r.g7_rep_female || '',
      // G8
      isCellBlocked(r.ageKey, 'g8_prom') ? '' : r.g8_prom_total || '',
      isCellBlocked(r.ageKey, 'g8_prom') ? '' : r.g8_prom_female || '',
      isCellBlocked(r.ageKey, 'g8_rep') ? '' : r.g8_rep_total || '',
      isCellBlocked(r.ageKey, 'g8_rep') ? '' : r.g8_rep_female || '',
      // G9
      isCellBlocked(r.ageKey, 'g9_prom') ? '' : r.g9_prom_total || '',
      isCellBlocked(r.ageKey, 'g9_prom') ? '' : r.g9_prom_female || '',
      isCellBlocked(r.ageKey, 'g9_rep') ? '' : r.g9_rep_total || '',
      isCellBlocked(r.ageKey, 'g9_rep') ? '' : r.g9_rep_female || '',
      // Total
      r.tot_prom_total || '',
      r.tot_prom_female || '',
      isCellBlocked(r.ageKey, 'tot_rep') ? '' : r.tot_rep_total || '',
      isCellBlocked(r.ageKey, 'tot_rep') ? '' : r.tot_rep_female || '',
    ]);

    dataRow.font = fontData;
    dataRow.height = 22;
    dataRow.alignment = { vertical: 'middle', horizontal: 'center' };

    // Format cells & fill blocked cells
    for (let c = 1; c <= 17; c++) {
      const cell = dataRow.getCell(c);
      cell.border = borderThin;

      // Check blocked cells
      if (
        (c === 4 || c === 5) && isCellBlocked(r.ageKey, 'g7_rep') ||
        (c === 6 || c === 7) && isCellBlocked(r.ageKey, 'g8_prom') ||
        (c === 8 || c === 9) && isCellBlocked(r.ageKey, 'g8_rep') ||
        (c === 10 || c === 11) && isCellBlocked(r.ageKey, 'g9_prom') ||
        (c === 12 || c === 13) && isCellBlocked(r.ageKey, 'g9_rep') ||
        (c === 16 || c === 17) && isCellBlocked(r.ageKey, 'tot_rep')
      ) {
        cell.fill = darkGrayFill;
      }
    }
  });

  // Totals Row
  const totalRow = sheet.addRow([
    'សរុប',
    data.totals.g7_new_total,
    data.totals.g7_new_female,
    data.totals.g7_rep_total,
    data.totals.g7_rep_female,
    data.totals.g8_prom_total,
    data.totals.g8_prom_female,
    data.totals.g8_rep_total,
    data.totals.g8_rep_female,
    data.totals.g9_prom_total,
    data.totals.g9_prom_female,
    data.totals.g9_rep_total,
    data.totals.g9_rep_female,
    data.totals.tot_prom_total,
    data.totals.tot_prom_female,
    data.totals.tot_rep_total,
    data.totals.tot_rep_female,
  ]);
  totalRow.font = fontHeader;
  totalRow.height = 24;
  totalRow.alignment = { vertical: 'middle', horizontal: 'center' };
  for (let c = 1; c <= 17; c++) {
    const cell = totalRow.getCell(c);
    cell.fill = totalRowFill;
    cell.border = borderThin;
  }

  // Set generous column widths so merged Khmer headers never clip
  sheet.getColumn(1).width = 11;
  for (let c = 2; c <= 17; c++) {
    sheet.getColumn(c).width = c >= 14 ? 10 : 9.5;
  }

  // Generate buffer and trigger download
  const buffer = await workbook.xlsx.writeBuffer();
  downloadExcelBuffer(buffer, `ស្ថិតិអាយុសិស្ស_តារាង២ក_${academicYearName}.xlsx`);
}
