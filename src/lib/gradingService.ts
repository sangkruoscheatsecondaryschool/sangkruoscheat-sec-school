import { getSchoolSettings } from '@/services/schoolSettingsService';
import ExcelJS from 'exceljs';
import { calculateKhmerGrade, calculateEnglishGrade } from './khmerNumerals';

export interface SubjectConfig {
  code: string;
  nameKh: string;
  maxScore: number;
  shortCode: string;
}

export const STANDARD_SUBJECTS: SubjectConfig[] = [
  { code: 'MATH', nameKh: 'គណិតវិទ្យា', maxScore: 100, shortCode: 'M' },
  { code: 'KHM', nameKh: 'ភាសាខ្មែរ', maxScore: 100, shortCode: 'KH' },
  { code: 'PHYS', nameKh: 'រូបវិទ្យា', maxScore: 75, shortCode: 'P' },
  { code: 'CHEM', nameKh: 'គីមីវិទ្យា', maxScore: 75, shortCode: 'C' },
  { code: 'BIO', nameKh: 'ជីវវិទ្យា', maxScore: 75, shortCode: 'B' },
  { code: 'HIST', nameKh: 'ប្រវត្តិវិទ្យា', maxScore: 75, shortCode: 'H' },
  { code: 'GEO', nameKh: 'ភូមិវិទ្យា', maxScore: 75, shortCode: 'G' },
  { code: 'ES', nameKh: 'ផែនដីវិទ្យា', maxScore: 75, shortCode: 'ES' },
  { code: 'CIV', nameKh: 'សីលធម៌-ពលរដ្ឋ', maxScore: 75, shortCode: 'CIV' },
  { code: 'ENG', nameKh: 'ភាសាអង់គ្លេស', maxScore: 75, shortCode: 'ENG' },
  { code: 'ICT', nameKh: 'ព័ត៌មានវិទ្យា', maxScore: 50, shortCode: 'ICT' },
  { code: 'PE', nameKh: 'អប់រំកាយ', maxScore: 50, shortCode: 'PE' },
];

export interface EvaluationPeriod {
  id: string;
  nameKh: string;
  term: 1 | 2;
  isSemesterExam: boolean;
  order: number;
}

export const EVALUATION_PERIODS: EvaluationPeriod[] = [
  { id: 'm_oct', nameKh: 'ខែតុលា', term: 1, isSemesterExam: false, order: 1 },
  { id: 'm_nov', nameKh: 'ខែវិច្ឆិកា', term: 1, isSemesterExam: false, order: 2 },
  { id: 'm_dec', nameKh: 'ខែធ្នូ', term: 1, isSemesterExam: false, order: 3 },
  { id: 'm_jan', nameKh: 'ខែមករា', term: 1, isSemesterExam: false, order: 4 },
  { id: 'exam1', nameKh: 'ប្រឡងឆមាសទី ១', term: 1, isSemesterExam: true, order: 5 },
  { id: 'm_feb', nameKh: 'ខែកុម្ភៈ', term: 2, isSemesterExam: false, order: 6 },
  { id: 'm_mar', nameKh: 'ខែមីនា', term: 2, isSemesterExam: false, order: 7 },
  { id: 'm_apr', nameKh: 'ខែមេសា', term: 2, isSemesterExam: false, order: 8 },
  { id: 'm_may', nameKh: 'ខែឧសភា', term: 2, isSemesterExam: false, order: 9 },
  { id: 'm_jun', nameKh: 'ខែមិថុនា', term: 2, isSemesterExam: false, order: 10 },
  { id: 'exam2', nameKh: 'ប្រឡងឆមាសទី ២', term: 2, isSemesterExam: true, order: 11 },
];

export interface StudentScoreRecord {
  id: string;
  studentCode: string;
  nameKh: string;
  nameEn?: string;
  gender: 'ប្រុស' | 'ស្រី';
  score?: number | null;
  rawInput?: string;
  percentage?: number | null;
  khmerGrade?: string;
  englishGrade?: string;
  rank?: number;
  note?: string;
}

/**
 * Calculates grade and percentage for a given raw score and max score
 */
export function computeScoreDetails(score: number | null | undefined, maxScore: number) {
  if (score === null || score === undefined || isNaN(score)) {
    return {
      percentage: null,
      khmerGrade: '-',
      englishGrade: '-',
    };
  }

  const clampedScore = Math.min(Math.max(score, 0), maxScore);
  const percentage = maxScore > 0 ? (clampedScore / maxScore) * 100 : 0;
  const roundedPct = Math.round(percentage * 10) / 10;

  return {
    percentage: roundedPct,
    khmerGrade: calculateKhmerGrade(roundedPct),
    englishGrade: calculateEnglishGrade(roundedPct),
  };
}

/**
 * Returns Tailwind badge styling for Khmer Grade
 */
export function getKhmerGradeBadgeClass(grade: string): string {
  switch (grade) {
    case 'ល្អ':
      return 'bg-emerald-50 text-emerald-700 border-emerald-300 font-bold';
    case 'ល្អបង្គួរ':
      return 'bg-blue-50 text-blue-700 border-blue-300 font-bold';
    case 'មធ្យម':
      return 'bg-amber-50 text-amber-700 border-amber-300 font-bold';
    case 'ធ្លាក់':
      return 'bg-rose-50 text-rose-700 border-rose-300 font-bold';
    default:
      return 'bg-slate-100 text-slate-500 border-slate-200';
  }
}

/**
 * Returns Tailwind badge styling for English Letter Grade
 */
export function getEnglishGradeBadgeClass(grade: string): string {
  switch (grade) {
    case 'A':
      return 'bg-emerald-100 text-emerald-800 font-bold';
    case 'B':
      return 'bg-blue-100 text-blue-800 font-bold';
    case 'C':
      return 'bg-amber-100 text-amber-800 font-bold';
    case 'D':
      return 'bg-orange-100 text-orange-800 font-bold';
    case 'E':
      return 'bg-rose-100 text-rose-800 font-bold';
    case 'F':
      return 'bg-red-100 text-red-800 font-bold';
    default:
      return 'bg-slate-100 text-slate-500';
  }
}

/**
 * Computes rankings (ties receive the same rank)
 */
export function assignRanks(students: StudentScoreRecord[]): StudentScoreRecord[] {
  // Filter scored students and sort by score descending
  const scored = students
    .filter((s) => s.score !== null && s.score !== undefined && !isNaN(s.score))
    .sort((a, b) => (b.score || 0) - (a.score || 0));

  let currentRank = 1;
  const rankMap = new Map<string, number>();

  for (let i = 0; i < scored.length; i++) {
    if (i > 0 && (scored[i].score || 0) < (scored[i - 1].score || 0)) {
      currentRank = i + 1;
    }
    rankMap.set(scored[i].id, currentRank);
  }

  return students.map((s) => ({
    ...s,
    rank: rankMap.get(s.id),
  }));
}

/**
 * Trigger browser file download from an ExcelJS buffer
 */
function downloadWorkbookBuffer(buffer: ArrayBuffer, fileName: string) {
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/**
 * 1. Download Blank/Pre-populated Excel Template specifically for filling in scores
 * (Only contains demographic info and empty score column, without grade or rank)
 */
export async function downloadScoreEntryTemplateExcel(options: {
  className: string;
  subjectName: string;
  maxScore: number;
  periodName: string;
  academicYear?: string;
  students: StudentScoreRecord[];
}) {
  const { className, subjectName, maxScore, periodName, academicYear = '២០២៦-២០២៧', students } = options;
  const workbook = new ExcelJS.Workbook();
  const sheetName = `គំរូបំពេញ_${className}_${subjectName}`.slice(0, 31);
  const worksheet = workbook.addWorksheet(sheetName, {
    pageSetup: { paperSize: 9, orientation: 'portrait', fitToPage: true },
  });

  // Top School Header
  worksheet.mergeCells('A1:E1');
  const h1 = worksheet.getCell('A1');
  h1.value = `${getSchoolSettings().school_name_kh} - តារាងគំរូបំពេញពិន្ទុសិស្ស`;
  h1.font = { name: 'Siemreap', size: 14, bold: true, color: { argb: 'FF065F46' } }; // Deep Emerald
  h1.alignment = { horizontal: 'center', vertical: 'middle' };
  worksheet.getRow(1).height = 26;

  worksheet.mergeCells('A2:E2');
  const h2 = worksheet.getCell('A2');
  h2.value = `ថ្នាក់៖ ${className} • មុខវិជ្ជា៖ ${subjectName} (ពិន្ទុពេញ ${maxScore}) • រយៈពេល៖ ${periodName} • ឆ្នាំសិក្សា៖ ${academicYear} (សូមបំពេញតែជួរពិន្ទុប៉ុណ្ណោះ)`;
  h2.font = { name: 'Siemreap', size: 10, italic: true, color: { argb: 'FF047857' } };
  h2.alignment = { horizontal: 'center', vertical: 'middle' };
  worksheet.getRow(2).height = 20;

  // Table Headers (Simplified for Score Entry: Only demographic info & score column)
  const headers = [
    'ល.រ',
    'អត្តលេខ',
    'គោត្តនាម និងនាម',
    'ភេទ',
    `ពិន្ទុ (០-${maxScore})`,
  ];

  const headerRow = worksheet.getRow(4);
  headerRow.values = headers;
  headerRow.height = 24;

  headerRow.eachCell((cell) => {
    cell.font = { name: 'Siemreap', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FF059669' }, // Emerald header
    };
    cell.alignment = { horizontal: 'center', vertical: 'middle' };
    cell.border = {
      top: { style: 'thin', color: { argb: 'FFCBD5E1' } },
      left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
      bottom: { style: 'medium', color: { argb: 'FF047857' } },
      right: { style: 'thin', color: { argb: 'FFCBD5E1' } },
    };
  });

  // Rows
  const totalRows = Math.max(students.length, 50);
  for (let idx = 0; idx < totalRows; idx++) {
    const rowNum = idx + 5;
    const row = worksheet.getRow(rowNum);
    const s = students[idx];

    if (s) {
      const scoreVal = s.score !== null && s.score !== undefined ? s.score : '';
      row.values = [
        idx + 1,
        s.studentCode,
        s.nameKh,
        s.gender,
        scoreVal,
      ];
    }
    row.height = 22;

    for (let colNum = 1; colNum <= 5; colNum++) {
      const cell = row.getCell(colNum);
      cell.font = { name: 'Siemreap', size: 10 };
      cell.border = {
        top: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        left: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        right: { style: 'thin', color: { argb: 'FFE2E8F0' } },
      };

      if (colNum === 1 || colNum === 4) {
        cell.alignment = { horizontal: 'center', vertical: 'middle' };
        cell.numFmt = colNum === 1 ? '0' : '@';
      } else if (colNum === 2) {
        cell.alignment = { horizontal: 'center', vertical: 'middle' };
        cell.font = { name: 'Inter', size: 10 };
        cell.numFmt = '@';
      } else if (colNum === 5) {
        cell.alignment = { horizontal: 'center', vertical: 'middle' };
        cell.font = { name: 'Inter', size: 10, bold: true };
        cell.numFmt = '0.##';
        cell.dataValidation = {
          type: 'decimal',
          operator: 'between',
          allowBlank: true,
          formulae: [0, maxScore],
          showInputMessage: true,
          promptTitle: `បញ្ចូលពិន្ទុ (${subjectName})`,
          prompt: `សូមបញ្ចូលពិន្ទុចន្លោះពី 0 ដល់ ${maxScore}`,
          showErrorMessage: true,
          errorStyle: 'stop',
          errorTitle: 'ពិន្ទុមិនត្រឹមត្រូវ',
          error: `ពិន្ទុសម្រាប់មុខវិជ្ជានេះត្រូវតែនៅចន្លោះពី 0 ដល់ ${maxScore} ប៉ុណ្ណោះ`,
        };
      } else {
        cell.alignment = { horizontal: 'left', vertical: 'middle' };
        cell.numFmt = '@';
      }

      if (idx % 2 === 1 && s) {
        cell.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: 'FFF8FAFC' },
        };
      }
    }
  }

  // Column widths
  worksheet.columns = [
    { width: 6 },  // ល.រ
    { width: 16, style: { numFmt: '@' } }, // អត្តលេខ
    { width: 26, style: { numFmt: '@' } }, // គោត្តនាម និងនាម
    { width: 10, style: { numFmt: '@' } }, // ភេទ
    { width: 20, style: { numFmt: '0.##' } }, // ពិន្ទុ
  ];

  const buffer = await workbook.xlsx.writeBuffer();
  downloadWorkbookBuffer(buffer, `គំរូបំពេញពិន្ទុ_${className}_${subjectName}_${periodName}.xlsx`);
}

/**
 * 2. Export Full Score Results to Excel for verification & reporting
 * (Includes: Score, Percentage, Khmer Grade, Latin Grade, and Rank)
 */
export async function exportScoreResultsToExcel(options: {
  className: string;
  subjectName: string;
  maxScore: number;
  periodName: string;
  academicYear?: string;
  students: StudentScoreRecord[];
}) {
  const { className, subjectName, maxScore, periodName, academicYear = '២០២៦-២០២៧', students } = options;
  const workbook = new ExcelJS.Workbook();
  const sheetName = `លទ្ធផល_${className}_${subjectName}`.slice(0, 31);
  const worksheet = workbook.addWorksheet(sheetName, {
    pageSetup: { paperSize: 9, orientation: 'portrait', fitToPage: true },
  });

  // Top School Header
  worksheet.mergeCells('A1:I1');
  const h1 = worksheet.getCell('A1');
  h1.value = `${getSchoolSettings().school_name_kh} - របាយការណ៍លទ្ធផលពិន្ទុសិស្ស`;
  h1.font = { name: 'Siemreap', size: 14, bold: true, color: { argb: 'FF1E3A8A' } };
  h1.alignment = { horizontal: 'center', vertical: 'middle' };
  worksheet.getRow(1).height = 26;

  worksheet.mergeCells('A2:I2');
  const h2 = worksheet.getCell('A2');
  h2.value = `ថ្នាក់៖ ${className} • មុខវិជ្ជា៖ ${subjectName} (ពិន្ទុពេញ ${maxScore}) • រយៈពេល៖ ${periodName} • ឆ្នាំសិក្សា៖ ${academicYear}`;
  h2.font = { name: 'Siemreap', size: 10, italic: true, color: { argb: 'FF475569' } };
  h2.alignment = { horizontal: 'center', vertical: 'middle' };
  worksheet.getRow(2).height = 20;

  // Table Headers with Grade, Latin Grade, and Rank
  const headers = [
    'ល.រ',
    'អត្តលេខ',
    'គោត្តនាម និងនាម',
    'ភេទ',
    `ពិន្ទុ (០-${maxScore})`,
    'ភាគរយ (%)',
    'និទ្ទេសខ្មែរ',
    'និទ្ទេសឡាតាំង',
    'ចំណាត់ថ្នាក់',
  ];

  const headerRow = worksheet.getRow(4);
  headerRow.values = headers;
  headerRow.height = 24;

  headerRow.eachCell((cell) => {
    cell.font = { name: 'Siemreap', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FF2563EB' }, // Royal Blue
    };
    cell.alignment = { horizontal: 'center', vertical: 'middle' };
    cell.border = {
      top: { style: 'thin', color: { argb: 'FFCBD5E1' } },
      left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
      bottom: { style: 'medium', color: { argb: 'FF1E40AF' } },
      right: { style: 'thin', color: { argb: 'FFCBD5E1' } },
    };
  });

  // Rows
  students.forEach((s, idx) => {
    const rowNum = idx + 5;
    const row = worksheet.getRow(rowNum);
    const scoreVal = s.score !== null && s.score !== undefined ? s.score : '';
    const pctVal = s.percentage !== null && s.percentage !== undefined ? `${s.percentage}%` : '';
    const rankVal = s.rank ? s.rank : '';

    row.values = [
      idx + 1,
      s.studentCode,
      s.nameKh,
      s.gender,
      scoreVal,
      pctVal,
      s.khmerGrade || '-',
      s.englishGrade || '-',
      rankVal,
    ];
    row.height = 20;

    row.eachCell((cell, colNum) => {
      cell.font = { name: 'Siemreap', size: 10 };
      cell.border = {
        top: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        left: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        right: { style: 'thin', color: { argb: 'FFE2E8F0' } },
      };

      if (colNum === 1 || colNum === 4 || colNum === 7 || colNum === 8 || colNum === 9) {
        cell.alignment = { horizontal: 'center', vertical: 'middle' };
      } else if (colNum === 2 || colNum === 5 || colNum === 6) {
        cell.alignment = { horizontal: 'center', vertical: 'middle' };
        cell.font = { name: 'Inter', size: 10 };
      } else {
        cell.alignment = { horizontal: 'left', vertical: 'middle' };
      }

      if (idx % 2 === 1) {
        cell.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: 'FFF8FAFC' },
        };
      }
    });
  });

  // Column widths
  worksheet.columns = [
    { width: 6 },  // ល.រ
    { width: 16 }, // អត្តលេខ
    { width: 26 }, // គោត្តនាម និងនាម
    { width: 8 },  // ភេទ
    { width: 16 }, // ពិន្ទុ
    { width: 14 }, // ភាគរយ
    { width: 14 }, // និទ្ទេសខ្មែរ
    { width: 14 }, // និទ្ទេសឡាតាំង
    { width: 14 }, // ចំណាត់ថ្នាក់
  ];

  const buffer = await workbook.xlsx.writeBuffer();
  downloadWorkbookBuffer(buffer, `លទ្ធផលពិន្ទុ_${className}_${subjectName}_${periodName}.xlsx`);
}

// Backward-compatible alias
export const exportScoreSheetToExcel = exportScoreResultsToExcel;

/**
 * Parse an uploaded Excel score sheet
 */
export async function parseScoreSheetExcel(file: File, maxScore: number) {
  const buffer = await file.arrayBuffer();
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(buffer);

  const worksheet = workbook.worksheets[0];
  if (!worksheet) {
    throw new Error('មិនអាចស្វែងរកតារាងក្នុងឯកសារ Excel បានឡើយ');
  }

  // Find header row with 'អត្តលេខ' or 'គោត្តនាម'
  let headerRowIndex = 4;
  for (let r = 1; r <= 8; r++) {
    const text = worksheet.getRow(r).getCell(2).text || worksheet.getRow(r).getCell(3).text;
    if (text.includes('អត្តលេខ') || text.includes('គោត្តនាម')) {
      headerRowIndex = r;
      break;
    }
  }

  const parsedScores: { studentCode?: string; nameKh?: string; score: number; isValid: boolean; error?: string }[] = [];
  const rowCount = worksheet.rowCount;

  for (let r = headerRowIndex + 1; r <= rowCount; r++) {
    const row = worksheet.getRow(r);
    const code = row.getCell(2).text?.trim();
    const name = row.getCell(3).text?.trim();
    const rawScore = row.getCell(5).text?.trim();

    if (!code && !name) continue;

    const numScore = parseFloat(rawScore);
    if (isNaN(numScore)) {
      parsedScores.push({
        studentCode: code,
        nameKh: name,
        score: 0,
        isValid: false,
        error: `ពិន្ទុមិនត្រឹមត្រូវ "${rawScore}"`,
      });
    } else if (numScore < 0 || numScore > maxScore) {
      parsedScores.push({
        studentCode: code,
        nameKh: name,
        score: numScore,
        isValid: false,
        error: `ពិន្ទុ ${numScore} លើសពីពិន្ទុពេញកំណត់ (${maxScore})`,
      });
    } else {
      parsedScores.push({
        studentCode: code,
        nameKh: name,
        score: numScore,
        isValid: true,
      });
    }
  }

  return parsedScores;
}
