import { getSchoolSettings } from '@/services/schoolSettingsService';
import ExcelJS from 'exceljs';
import {
  Student,
  StudentCondition,
  StudentDropoutStatus,
  StudentEnrollmentType,
  STUDENT_CONDITION_LABELS,
  calculateStudentAge,
  deriveStudentCondition,
  syncFieldsFromCondition,
} from '@/types/database.types';
import { resolveAddress } from '@/data/cambodianAddresses';
import { batchResolveAddresses } from '@/services/addressService';
import { formatDobDDMMYYYY } from '@/lib/khmerNumerals';
import { supabase, isSupabaseConfigured } from '@/lib/supabase';
import {
  normalizeExcelDate,
  normalizePhoneText,
  normalizeAdminCode,
} from '@/lib/excelTeacherService';

export interface ParsedStudentRow {
  rowNumber: number;
  studentCode: string;
  nameKh: string;
  nameEn?: string;
  gender: 'ប្រុស' | 'ស្រី';
  dob: string;
  className: string;
  contactNumber?: string;
  fatherName?: string;
  motherName?: string;
  placeOfBirthCode?: string;
  currentAddressCode?: string;
  status: 'active' | 'dropped' | 'graduated';
  studentCondition: StudentCondition;
  enrollmentType: StudentEnrollmentType;
  dropoutStatus: StudentDropoutStatus;
  previousGrade?: string;
  previousSchool?: string;
  isValid: boolean;
  errors: string[];
  warnings: string[];
}

export function parseStudentConditionCell(raw?: string | null): StudentCondition {
  const val = (raw || '').trim();
  if (!val) return 'new';
  const lower = val.toLowerCase();
  if (val.includes('ត្រួត') || lower === 'repeating') return 'repeating';
  if (val.includes('ចូលរៀនវិញ') || lower === 're_enrolled') return 're_enrolled';
  if (val.includes('ផ្ទេរចូល') || lower === 'transferred_in') return 'transferred_in';
  if (val.includes('ផ្ទេរចេញ') || lower === 'transferred_out') return 'transferred_out';
  if (val.includes('បោះបង់') || lower.includes('dropout') || lower === 'dropped') {
    if (val.includes('១') || val.includes('1') || lower.includes('sem1')) return 'dropout_sem1';
    if (val.includes('២') || val.includes('2') || lower.includes('sem2')) return 'dropout_sem2';
    return 'dropped';
  }
  if (val.includes('បញ្ចប់') || lower === 'graduated') return 'graduated';
  return 'new';
}

export interface ExcelImportReport {
  rows: ParsedStudentRow[];
  totalCount: number;
  validCount: number;
  errorCount: number;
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
 * 1. Export Students to a beautifully styled Excel spreadsheet
 */
export async function exportStudentsToExcel(
  students: Student[],
  className?: string,
  academicYearStartDate: string = '2026-11-01'
) {
  // Pre-resolve all administrative address codes from database for full Khmer text
  const addressCodes = students.flatMap((s) => [s.current_address_code, s.place_of_birth_code]).filter(Boolean);
  if (addressCodes.length > 0) {
    await batchResolveAddresses(addressCodes);
  }

  const workbook = new ExcelJS.Workbook();
  workbook.creator = `${getSchoolSettings().school_name_en || 'School'} System`;
  workbook.created = new Date();

  const sheetName = className && className !== 'all' ? `បញ្ជីសិស្សថ្នាក់_${className}` : 'បញ្ជីសិស្សសរុប';
  const worksheet = workbook.addWorksheet(sheetName, {
    pageSetup: { paperSize: 9, orientation: 'landscape', fitToPage: true, fitToWidth: 1 },
  });

  // Top School Header
  worksheet.mergeCells('A1:O1');
  const titleCell1 = worksheet.getCell('A1');
  titleCell1.value = `${getSchoolSettings().school_name_kh} - បញ្ជីឈ្មោះសិស្សជាផ្លូវការ`;
  titleCell1.font = { name: 'Siemreap', size: 14, bold: true, color: { argb: 'FF1E3A8A' } };
  titleCell1.alignment = { horizontal: 'center', vertical: 'middle' };
  worksheet.getRow(1).height = 28;

  worksheet.mergeCells('A2:O2');
  const titleCell2 = worksheet.getCell('A2');
  titleCell2.value = `ឆ្នាំសិក្សា ២០២៦-២០២៧ ${className && className !== 'all' ? `(ថ្នាក់ ${className})` : '(គ្រប់ថ្នាក់)'} • កាលបរិច្ឆេទបង្កើត៖ ${new Date().toLocaleDateString('km-KH')}`;
  titleCell2.font = { name: 'Siemreap', size: 10, italic: true, color: { argb: 'FF475569' } };
  titleCell2.alignment = { horizontal: 'center', vertical: 'middle' };
  worksheet.getRow(2).height = 20;

  // Table Headers (Row 4)
  const headers = [
    'ល.រ',
    'អត្តលេខ',
    'គោត្តនាម និងនាម',
    'ឈ្មោះឡាតាំង',
    'ភេទ',
    'ថ្ងៃខែឆ្នាំកំណើត',
    'អាយុ',
    'ថ្នាក់',
    'លក្ខខណ្ឌសិស្ស',
    'មកពីថ្នាក់ទី',
    'មកពីសាលា',
    'លេខទូរស័ព្ទ',
    'ឈ្មោះឪពុក',
    'ឈ្មោះម្តាយ',
    'អាសយដ្ឋានបច្ចុប្បន្ន',
  ];

  const headerRow = worksheet.getRow(4);
  headerRow.values = headers;
  headerRow.height = 26;

  headerRow.eachCell((cell) => {
    cell.font = { name: 'Siemreap', size: 11, bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FF2563EB' }, // Primary Royal Blue
    };
    cell.alignment = { horizontal: 'center', vertical: 'middle' };
    cell.border = {
      top: { style: 'thin', color: { argb: 'FFCBD5E1' } },
      left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
      bottom: { style: 'medium', color: { argb: 'FF1E40AF' } },
      right: { style: 'thin', color: { argb: 'FFCBD5E1' } },
    };
  });

  // Populate Data Rows
  students.forEach((s, idx) => {
    const rowIndex = idx + 5;
    const row = worksheet.getRow(rowIndex);
    const resolvedAddr = resolveAddress(s.current_address_code);
    const cond = deriveStudentCondition({
      student_condition: s.student_condition,
      enrollment_type: s.enrollment_type,
      dropout_status: s.dropout_status,
      status: s.status,
    });
    const calculatedAge = calculateStudentAge(s.dob, academicYearStartDate);
    const age = calculatedAge !== null ? calculatedAge : '';

    row.values = [
      idx + 1,
      s.student_code,
      s.name_kh,
      s.name_en || '',
      s.gender,
      formatDobDDMMYYYY(s.dob, ''),
      age,
      s.class?.class_name || (s as any).class_name || '',
      STUDENT_CONDITION_LABELS[cond],
      s.previous_grade || '',
      s.previous_school || '',
      s.contact_number || '',
      s.father_name || '',
      s.mother_name || '',
      resolvedAddr || s.current_address_code || '',
    ];
    row.height = 22;

    row.eachCell((cell, colNumber) => {
      cell.font = { name: 'Siemreap', size: 10 };
      cell.border = {
        top: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        left: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        right: { style: 'thin', color: { argb: 'FFE2E8F0' } },
      };

      // Alignment per column
      if (colNumber === 1 || colNumber === 5 || colNumber === 7 || colNumber === 8 || colNumber === 9 || colNumber === 10) {
        cell.alignment = { horizontal: 'center', vertical: 'middle' };
      } else if (colNumber === 2 || colNumber === 6 || colNumber === 12) {
        cell.alignment = { horizontal: 'center', vertical: 'middle' };
        cell.font = { name: 'Inter', size: 10 };
      } else {
        cell.alignment = { horizontal: 'left', vertical: 'middle' };
      }

      // Alternate row shading
      if (idx % 2 === 1) {
        cell.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: 'FFF8FAFC' },
        };
      }
    });
  });

  // Auto-fit column widths
  worksheet.columns = [
    { width: 6 },  // No
    { width: 14 }, // Code
    { width: 22 }, // Name Kh
    { width: 18 }, // Name En
    { width: 8 },  // Gender
    { width: 14 }, // DOB
    { width: 7 },  // Age
    { width: 9 },  // Class
    { width: 18 }, // Condition
    { width: 12 }, // Previous Grade
    { width: 22 }, // Previous School
    { width: 15 }, // Phone
    { width: 18 }, // Father
    { width: 18 }, // Mother
    { width: 32 }, // Address
  ];

  const buffer = await workbook.xlsx.writeBuffer();
  const fileDate = new Date().toISOString().slice(0, 10);
  downloadWorkbookBuffer(buffer, `${sheetName}_${fileDate}.xlsx`);
}

/**
 * Normalize and format student code according to school guidelines:
 * - Regular students: "0000" (e.g. "0123", "0042", 4-digit numeric code preserving leading zeros)
 * - Transfer students: "ts000" (e.g. "ts001", "ts023", "ts123", case-insensitive)
 */
export function normalizeStudentCode(
  rawVal: any,
  fallbackIndex?: number
): { code: string; isTransfer: boolean } {
  let str = rawVal !== undefined && rawVal !== null ? String(rawVal).trim() : '';

  if (!str) {
    const num = fallbackIndex !== undefined ? fallbackIndex : (Date.now() % 10000);
    return {
      code: String(num % 10000).padStart(4, '0'),
      isTransfer: false,
    };
  }

  // 1. Transfer Student: begins with "ts" or "TS" (case-insensitive)
  if (/^ts/i.test(str)) {
    const numPart = str.replace(/^ts\s*/i, '').trim();
    if (/^\d+$/.test(numPart)) {
      // Pad to at least 3 digits (e.g., ts1 -> ts001, ts23 -> ts023, ts123 -> ts123)
      const padded = numPart.length < 3 ? numPart.padStart(3, '0') : numPart;
      return { code: `ts${padded}`, isTransfer: true };
    }
    return { code: str.toLowerCase(), isTransfer: true };
  }

  // 2. Regular Student: numeric code, pad to at least 4 digits ("0000", e.g. 123 -> 0123, 1 -> 0001)
  if (/^\d+$/.test(str)) {
    const padded = str.length < 4 ? str.padStart(4, '0') : str;
    return { code: padded, isTransfer: false };
  }

  // Any other alphanumeric code provided by user
  return { code: str, isTransfer: false };
}

/**
 * 2. Generate a standard blank template for importing students with native Excel formatting & data validation
 */
export async function downloadStudentTemplateExcel() {
  const workbook = new ExcelJS.Workbook();
  const worksheet = workbook.addWorksheet('ទម្រង់នាំចូលសិស្ស');

  // Hidden reference sheet for dropdown lists
  const listsSheet = workbook.addWorksheet('Lists');
  listsSheet.state = 'hidden';

  // 1. Genders
  const genders = ['ប្រុស', 'ស្រី'];
  genders.forEach((g, idx) => {
    listsSheet.getCell(`A${idx + 1}`).value = g;
  });

  // 2. Classes from Supabase
  let classList = ['7A', '7B', '8A', '8B', '9A', '9B'];
  if (isSupabaseConfigured) {
    try {
      const { data: dbClasses } = await supabase.from('classes').select('class_name').order('class_name');
      if (dbClasses && dbClasses.length > 0) {
        classList = dbClasses.map((c: any) => c.class_name);
      }
    } catch {
      // keep default fallback
    }
  }
  classList.forEach((c, idx) => {
    listsSheet.getCell(`B${idx + 1}`).value = c;
  });

  // 3. Student Conditions (លក្ខខណ្ឌសិស្ស)
  const conditions = [
    'ថ្មី',
    'ត្រួត',
    'ចូលរៀនវិញ',
    'ផ្ទេរចូល',
    'ផ្ទេរចេញ',
    'បោះបង់ - ឆមាសទី ១',
    'បោះបង់ - ឆមាសទី ២',
    'បោះបង់',
  ];
  conditions.forEach((cond, idx) => {
    listsSheet.getCell(`C${idx + 1}`).value = cond;
  });

  // Header Note
  worksheet.mergeCells('A1:N1');
  const noteCell = worksheet.getCell('A1');
  noteCell.value = 'ទម្រង់គំរូនាំចូលសិស្ស (អត្តលេខទូទៅ ៤ ខ្ទង់ "0000" ឬសិស្សផ្ទេរចូល "ts000" • ជ្រើសរើសពីបញ្ជី Dropdown • បំពេញចាប់ពីជួរទី ៣ ទៅ • កុំកែប្រែក្បាលតារាងជួរទី ២)';
  noteCell.font = { name: 'Siemreap', size: 10, bold: true, color: { argb: 'FF1E40AF' } };
  noteCell.alignment = { horizontal: 'left', vertical: 'middle' };
  worksheet.getRow(1).height = 26;

  const headers = [
    'អត្តលេខសិស្ស (* 0000 ឬ ts000)',
    'គោត្តនាម-នាម (*)',
    'ឈ្មោះឡាតាំង',
    'ភេទ (*)',
    'ថ្ងៃខែឆ្នាំកំណើត (YYYY-MM-DD) (*)',
    'ថ្នាក់ (*)',
    'លក្ខខណ្ឌសិស្ស',
    'មកពីថ្នាក់ទី',
    'មកពីសាលា',
    'លេខទូរស័ព្ទ',
    'ឈ្មោះឪពុក',
    'ឈ្មោះម្តាយ',
    'កូដរដ្ឋបាលទីកន្លែងកំណើត',
    'កូដរដ្ឋបាលអាសយដ្ឋានបច្ចុប្បន្ន',
  ];

  const headerRow = worksheet.getRow(2);
  headerRow.values = headers;
  headerRow.height = 24;

  headerRow.eachCell((cell) => {
    cell.font = { name: 'Siemreap', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FF059669' }, // Emerald theme for import
    };
    cell.alignment = { horizontal: 'center', vertical: 'middle' };
    cell.border = {
      top: { style: 'thin', color: { argb: 'FFCBD5E1' } },
      left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
      bottom: { style: 'medium', color: { argb: 'FF047857' } },
      right: { style: 'thin', color: { argb: 'FFCBD5E1' } },
    };
  });

  // 2 Sample Rows
  // Sample 1: Regular Student (0000 format, e.g. 0123)
  const sample1 = worksheet.getRow(3);
  sample1.values = [
    '0123',
    'សុខ សម្បត្តិ',
    'Sok Sambath',
    'ប្រុស',
    '2011-05-15',
    classList[0] || '7A',
    'ថ្មី',
    '6',
    'បឋមសង្គ្រោះជាតិ',
    '012345678',
    'សុខ វណ្ណា',
    'ជា សុខា',
    '07',
    '07020801',
  ];

  // Sample 2: Transfer Student (ts000 format, e.g. ts001)
  const sample2 = worksheet.getRow(4);
  sample2.values = [
    'ts001',
    'ចាន់ មុនីរ័ត្ន',
    'Chan Monyrath',
    'ស្រី',
    '2011-08-20',
    classList[0] || '7A',
    'ផ្ទេរចូល',
    '7',
    'អនុវិទ្យាល័យផ្សេង',
    '098765432',
    'ចាន់ មុនី',
    'អ៊ុំ រតនា',
    '08',
    '07020801',
  ];

  // Column widths & default number formats
  worksheet.columns = [
    { width: 26, style: { numFmt: '@' } }, // 1: Student Code
    { width: 22, style: { numFmt: '@' } }, // 2: Name Kh
    { width: 18, style: { numFmt: '@' } }, // 3: Name En
    { width: 12, style: { numFmt: '@' } }, // 4: Gender
    { width: 28, style: { numFmt: 'yyyy-mm-dd' } }, // 5: DOB
    { width: 14, style: { numFmt: '@' } }, // 6: Class
    { width: 20, style: { numFmt: '@' } }, // 7: Student Condition
    { width: 14, style: { numFmt: '@' } }, // 8: Previous Grade
    { width: 22, style: { numFmt: '@' } }, // 9: Previous School
    { width: 18, style: { numFmt: '@' } }, // 10: Phone
    { width: 20, style: { numFmt: '@' } }, // 11: Father Name
    { width: 20, style: { numFmt: '@' } }, // 12: Mother Name
    { width: 24, style: { numFmt: '@' } }, // 13: POB Code
    { width: 26, style: { numFmt: '@' } }, // 14: Current Address Code
  ];

  // Format cells & apply Data Validations to rows 3 to 200
  const maxRow = 200;
  for (let r = 3; r <= maxRow; r++) {
    const row = worksheet.getRow(r);
    row.height = 22;

    for (let c = 1; c <= 14; c++) {
      const cell = row.getCell(c);
      cell.font = { name: 'Siemreap', size: 10 };
      cell.border = {
        top: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        left: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        right: { style: 'thin', color: { argb: 'FFE2E8F0' } },
      };

      if (c === 1 || c === 4 || c === 5 || c === 6 || c === 7 || c === 8 || c === 10 || c === 13 || c === 14) {
        cell.alignment = { horizontal: 'center', vertical: 'middle' };
      } else {
        cell.alignment = { horizontal: 'left', vertical: 'middle' };
      }

      if (c === 5) {
        cell.numFmt = 'yyyy-mm-dd';
      } else {
        cell.numFmt = '@';
      }
    }

    // Col A (Column 1): Student Code (Format 0000 or ts000)
    worksheet.getCell(`A${r}`).dataValidation = {
      type: 'custom',
      allowBlank: true,
      formulae: ['OR(ISNUMBER(--A' + r + '), LEFT(LOWER(A' + r + '),2)="ts")'],
      showInputMessage: true,
      promptTitle: 'អត្តលេខសិស្ស (* 0000 ឬ ts000)',
      prompt: 'សិស្សទូទៅប្រើលេខ ៤ ខ្ទង់ (ឧ. 0123) • សិស្សផ្ទេរចូលប្រើ ts + ៣ ខ្ទង់ (ឧ. ts001)',
      showErrorMessage: true,
      errorStyle: 'warning',
      errorTitle: 'ទម្រង់អត្តលេខសិស្ស',
      error: 'អត្តលេខសិស្សគួរតែជាលេខ ៤ ខ្ទង់ (ឧ. 0123) ឬអត្តលេខសិស្សផ្ទេរចូល ts000 (ឧ. ts001)',
    };

    // Col B (Column 2): Khmer Name
    worksheet.getCell(`B${r}`).dataValidation = {
      type: 'textLength',
      operator: 'greaterThanOrEqual',
      allowBlank: true,
      formulae: [2],
      showInputMessage: true,
      promptTitle: 'គោត្តនាម និងនាមសិស្ស (*)',
      prompt: 'សូមបញ្ចូលឈ្មោះសិស្សជាអក្សរខ្មែរ (ចាំបាច់)',
      showErrorMessage: true,
      errorStyle: 'stop',
      errorTitle: 'ឈ្មោះមិនត្រឹមត្រូវ',
      error: 'សូមបញ្ចូលគោត្តនាម និងនាមសិស្សយ៉ាងតិច ២ តួអក្សរ',
    };

    // Col C (Column 3): Latin Name
    worksheet.getCell(`C${r}`).dataValidation = {
      type: 'custom',
      allowBlank: true,
      formulae: ['LEN(C' + r + ')>=0'],
      showInputMessage: true,
      promptTitle: 'ឈ្មោះឡាតាំង',
      prompt: 'សូមបញ្ចូលឈ្មោះសិស្សជាអក្សរឡាតាំង (ឧ. Sok Sambath)',
    };

    // Col D (Column 4): Gender Dropdown
    worksheet.getCell(`D${r}`).dataValidation = {
      type: 'list',
      allowBlank: false,
      formulae: ['Lists!$A$1:$A$2'],
      showInputMessage: true,
      promptTitle: 'ភេទ (*)',
      prompt: 'សូមជ្រើសរើស "ប្រុស" ឬ "ស្រី" ពីបញ្ជីទម្លាក់ចុះ',
      showErrorMessage: true,
      errorStyle: 'stop',
      errorTitle: 'ភេទមិនត្រឹមត្រូវ',
      error: 'សូមជ្រើសរើសតែ "ប្រុស" ឬ "ស្រី" ពីបញ្ជីទម្លាក់ចុះប៉ុណ្ណោះ',
    };

    // Col E (Column 5): Date of Birth
    worksheet.getCell(`E${r}`).dataValidation = {
      type: 'custom',
      allowBlank: false,
      formulae: ['LEN(E' + r + ')>=8'],
      showInputMessage: true,
      promptTitle: 'ថ្ងៃខែឆ្នាំកំណើត (*)',
      prompt: 'សូមបញ្ចូលតាមទម្រង់ YYYY-MM-DD (ឧ. 2011-05-15)',
      showErrorMessage: true,
      errorStyle: 'warning',
      errorTitle: 'ទម្រង់ថ្ងៃខែឆ្នាំកំណើត',
      error: 'សូមបញ្ចូលថ្ងៃខែឆ្នាំកំណើតតាមទម្រង់ YYYY-MM-DD (ឧ. 2011-05-15)',
    };

    // Col F (Column 6): Class Dropdown
    worksheet.getCell(`F${r}`).dataValidation = {
      type: 'list',
      allowBlank: false,
      formulae: [`Lists!$B$1:$B$${classList.length}`],
      showInputMessage: true,
      promptTitle: 'ថ្នាក់រៀន (*)',
      prompt: 'សូមជ្រើសរើសថ្នាក់រៀនពីបញ្ជីទម្លាក់ចុះ',
      showErrorMessage: true,
      errorStyle: 'stop',
      errorTitle: 'ថ្នាក់រៀនមិនត្រឹមត្រូវ',
      error: 'សូមជ្រើសរើសថ្នាក់រៀនដែលមានក្នុងបញ្ជីទម្លាក់ចុះ',
    };

    // Col G (Column 7): Student Condition Dropdown
    worksheet.getCell(`G${r}`).dataValidation = {
      type: 'list',
      allowBlank: true,
      formulae: [`Lists!$C$1:$C$${conditions.length}`],
      showInputMessage: true,
      promptTitle: 'លក្ខខណ្ឌសិស្ស',
      prompt: 'ជ្រើសរើស៖ ថ្មី, ត្រួត, ចូលរៀនវិញ, ផ្ទេរចូល, ផ្ទេរចេញ, បោះបង់...',
      showErrorMessage: true,
      errorStyle: 'warning',
      errorTitle: 'លក្ខខណ្ឌសិស្ស',
      error: 'សូមជ្រើសរើសពីបញ្ជីទម្លាក់ចុះ',
    };

    // Col J (Column 10): Contact Phone Number
    worksheet.getCell(`J${r}`).dataValidation = {
      type: 'textLength',
      operator: 'between',
      allowBlank: true,
      formulae: [8, 15],
      showInputMessage: true,
      promptTitle: 'លេខទូរស័ព្ទទំនាក់ទំនង',
      prompt: 'សូមបញ្ចូលលេខទូរស័ព្ទ ៨ ទៅ ១៥ ខ្ទង់ (ឧ. 012345678)',
      showErrorMessage: true,
      errorStyle: 'warning',
      errorTitle: 'លេខទូរស័ព្ទមិនត្រឹមត្រូវ',
      error: 'លេខទូរស័ព្ទគួរមានចន្លោះពី ៨ ទៅ ១៥ ខ្ទង់ (ឧ. 012345678)',
    };

    // Col K (Column 11): Father Name
    worksheet.getCell(`K${r}`).dataValidation = {
      type: 'custom',
      allowBlank: true,
      formulae: ['LEN(K' + r + ')>=0'],
      showInputMessage: true,
      promptTitle: 'ឈ្មោះឪពុក',
      prompt: 'បញ្ចូលគោត្តនាម និងនាមឪពុកសិស្ស',
    };

    // Col L (Column 12): Mother Name
    worksheet.getCell(`L${r}`).dataValidation = {
      type: 'custom',
      allowBlank: true,
      formulae: ['LEN(L' + r + ')>=0'],
      showInputMessage: true,
      promptTitle: 'ឈ្មោះម្តាយ',
      prompt: 'បញ្ចូលគោត្តនាម និងនាមម្តាយសិស្ស',
    };

    // Col M (Column 13): Place of Birth Code
    worksheet.getCell(`M${r}`).dataValidation = {
      type: 'textLength',
      operator: 'between',
      allowBlank: true,
      formulae: [2, 8],
      showInputMessage: true,
      promptTitle: 'កូដរដ្ឋបាលទីកន្លែងកំណើត',
      prompt: 'បញ្ចូលកូដខេត្ត (២ ខ្ទង់ ឧ. 07) ឬកូដភូមិ (៨ ខ្ទង់ ឧ. 07020801)',
      showErrorMessage: true,
      errorStyle: 'warning',
      errorTitle: 'កូដទីកន្លែងកំណើត',
      error: 'កូដរដ្ឋបាលគួរមានចន្លោះពី ២ ទៅ ៨ ខ្ទង់ (ឧ. 07 ឬ 07020801)',
    };

    // Col N (Column 14): Current Address Code
    worksheet.getCell(`N${r}`).dataValidation = {
      type: 'textLength',
      operator: 'between',
      allowBlank: true,
      formulae: [2, 8],
      showInputMessage: true,
      promptTitle: 'កូដរដ្ឋបាលអាសយដ្ឋានបច្ចុប្បន្ន',
      prompt: 'បញ្ចូលកូដភូមិ ៨ ខ្ទង់ (ឧ. 07020801)',
      showErrorMessage: true,
      errorStyle: 'warning',
      errorTitle: 'កូដអាសយដ្ឋានបច្ចុប្បន្ន',
      error: 'កូដរដ្ឋបាលគួរមានចន្លោះពី ២ ទៅ ៨ ខ្ទង់ (ឧ. 07020801)',
    };
  }

  const buffer = await workbook.xlsx.writeBuffer();
  downloadWorkbookBuffer(buffer, 'ទម្រង់គំរូនាំចូលសិស្ស_Template.xlsx');
}

/**
 * 3. Parse and validate an uploaded Excel file row by row
 */
export async function parseAndValidateStudentExcel(file: File): Promise<ExcelImportReport> {
  const buffer = await file.arrayBuffer();
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(buffer);

  const worksheet = workbook.worksheets[0];
  if (!worksheet) {
    throw new Error('មិនអាចស្វែងរកទំព័រតារាងក្នុងឯកសារ Excel នេះបានឡើយ');
  }

  const rows: ParsedStudentRow[] = [];

  // Determine starting row & column mapping dynamically
  let startRow = 3;
  let hasStudentCodeCol = false;
  let hasConditionCols = false;
  let isMoeysEmisSheet = false;

  const colIndex: Record<string, number> = {};

  for (let r = 1; r <= 10; r++) {
    const row = worksheet.getRow(r);
    const c1 = row.getCell(1).text?.trim() || '';
    const c2 = row.getCell(2).text?.trim() || '';
    const c3 = row.getCell(3).text?.trim() || '';
    const c4 = row.getCell(4).text?.trim() || '';

    // Ignore title/note rows
    if (c1.includes('ទម្រង់គំរូ') || c1.includes('បំពេញចាប់ពីជួរទី')) {
      continue;
    }

    // Check row cells across columns to detect EMIS sheet or new/legacy template
    const colCount = Math.max(worksheet.columnCount || 16, 16);
    const headerTexts: string[] = [];
    for (let c = 1; c <= colCount; c++) {
      headerTexts[c] = row.getCell(c).text?.trim() || '';
    }
    const joined = headerTexts.join(' ');

    if (joined.includes('លក្ខខណ្ឌសិស្ស') && (joined.includes('កម្រិតថ្នាក់') || joined.includes('ថ្ងៃទី(DD)'))) {
      isMoeysEmisSheet = true;
      for (let c = 1; c <= colCount; c++) {
        const h = headerTexts[c];
        if (h.includes('អត្តលេខ')) colIndex.code = c;
        else if (h.includes('គោត្តនាម')) colIndex.nameStart = c;
        else if (h.includes('ភេទ')) colIndex.gender = c;
        else if (h.includes('ថ្ងៃទី')) colIndex.day = c;
        else if (h.includes('ខែ')) colIndex.month = c;
        else if (h.includes('ឆ្នាំ(YYYY)')) colIndex.year = c;
        else if (h.includes('ថ្ងៃខែឆ្នាំកំណើត')) colIndex.dob = c;
        else if (h.includes('កម្រិតថ្នាក់')) colIndex.gradeLevel = c;
        else if (h.includes('ប្រភេទនៃថ្នាក់')) colIndex.section = c;
        else if (h.includes('លក្ខខណ្ឌសិស្ស')) colIndex.condition = c;
        else if (h.includes('ចូលរៀនថ្នាក់ទី')) colIndex.className = c;
        else if (h.includes('មកពីថ្នាក់ទី')) colIndex.prevGrade = c;
        else if (h.includes('មកពីសាលា')) colIndex.prevSchool = c;
      }
      // Check if next row is column numbering row (1, 2, 3...)
      const nextC1 = worksheet.getRow(r + 1).getCell(1).text?.trim() || '';
      startRow = /^\d+$/.test(nextC1) ? r + 2 : r + 1;
      break;
    }

    // Standard template with Student Code (14-col new or 11-col old)
    if (c1.includes('អត្តលេខ') && (c2.includes('គោត្តនាម') || c2.includes('ឈ្មោះ') || c2.includes('នាម'))) {
      hasStudentCodeCol = true;
      hasConditionCols = joined.includes('លក្ខខណ្ឌសិស្ស');
      startRow = r + 1;
      break;
    }

    // Legacy template without Student Code (Col 1: គោត្តនាម/ឈ្មោះ, Col 3 or 4: ភេទ)
    if ((c1.includes('គោត្តនាម') || c1.includes('ឈ្មោះ')) && (c3.includes('ភេទ') || c4.includes('ភេទ'))) {
      hasStudentCodeCol = false;
      startRow = r + 1;
      break;
    }
  }

  const totalRowCount = worksheet.rowCount;
  const seenCodes = new Set<string>();
  let codeCounter = Date.now() % 10000;

  for (let r = startRow; r <= totalRowCount; r++) {
    const row = worksheet.getRow(r);

    let rawCode = '';
    let nameKh = '';
    let nameEn: string | undefined;
    let rawGender = '';
    let rawDob: string | undefined;
    let className = '';
    let rawCondition = '';
    let previousGrade: string | undefined;
    let previousSchool: string | undefined;
    let rawContact: string | undefined;
    let fatherName: string | undefined;
    let motherName: string | undefined;
    let placeOfBirthCode: string | undefined;
    let currentAddressCode: string | undefined;

    if (isMoeysEmisSheet) {
      const codeCol = colIndex.code || 2;
      const cVal = row.getCell(codeCol).value;
      rawCode = row.getCell(codeCol).text?.trim() || (cVal !== null && cVal !== undefined ? String(cVal).trim() : '');
      const nCol = colIndex.nameStart || 3;
      const surname = row.getCell(nCol).text?.trim() || '';
      const givenName = row.getCell(nCol + 1).text?.trim() || '';
      nameKh = [surname, givenName].filter(Boolean).join(' ').trim();
      rawGender = colIndex.gender ? row.getCell(colIndex.gender).text?.trim() : '';

      // Prefer DD/MM/YYYY split or combined DOB cell
      if (colIndex.day && colIndex.month && colIndex.year) {
        const dd = parseInt(row.getCell(colIndex.day).text?.trim() || '', 10);
        const mm = parseInt(row.getCell(colIndex.month).text?.trim() || '', 10);
        const yyyy = parseInt(row.getCell(colIndex.year).text?.trim() || '', 10);
        if (dd >= 1 && dd <= 31 && mm >= 1 && mm <= 12 && yyyy >= 1990 && yyyy <= 2030) {
          rawDob = `${yyyy}-${String(mm).padStart(2, '0')}-${String(dd).padStart(2, '0')}`;
        }
      }
      if (!rawDob && colIndex.dob) {
        const dobTxt = row.getCell(colIndex.dob).text?.trim();
        const ddmmyyyy = dobTxt?.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
        if (ddmmyyyy) {
          rawDob = `${ddmmyyyy[3]}-${ddmmyyyy[2].padStart(2, '0')}-${ddmmyyyy[1].padStart(2, '0')}`;
        } else {
          rawDob = normalizeExcelDate(row.getCell(colIndex.dob).value, dobTxt);
        }
      }

      const rawClassCell = colIndex.className ? row.getCell(colIndex.className).text?.trim() : '';
      const rawGradeCell = colIndex.gradeLevel ? row.getCell(colIndex.gradeLevel).text?.trim() : '';
      const rawSectionCell = colIndex.section ? row.getCell(colIndex.section).text?.trim() : '';
      className = (rawClassCell || `${rawGradeCell}${rawSectionCell}`).replace(/^ថ្នាក់\s*/, '').trim();
      rawCondition = colIndex.condition ? row.getCell(colIndex.condition).text?.trim() : '';
      previousGrade = colIndex.prevGrade ? row.getCell(colIndex.prevGrade).text?.trim() || undefined : undefined;
      previousSchool = colIndex.prevSchool ? row.getCell(colIndex.prevSchool).text?.trim() || undefined : undefined;
    } else if (hasStudentCodeCol && hasConditionCols) {
      const c1Val = row.getCell(1).value;
      rawCode = row.getCell(1).text?.trim() || (c1Val !== null && c1Val !== undefined ? String(c1Val).trim() : '');
      nameKh = row.getCell(2).text?.trim();
      nameEn = row.getCell(3).text?.trim() || undefined;
      rawGender = row.getCell(4).text?.trim();
      rawDob = normalizeExcelDate(row.getCell(5).value, row.getCell(5).text);
      className = row.getCell(6).text?.trim().replace(/^ថ្នាក់\s*/, '');
      rawCondition = row.getCell(7).text?.trim() || '';
      previousGrade = row.getCell(8).text?.trim() || undefined;
      previousSchool = row.getCell(9).text?.trim() || undefined;
      rawContact = normalizePhoneText(row.getCell(10).text);
      fatherName = row.getCell(11).text?.trim() || undefined;
      motherName = row.getCell(12).text?.trim() || undefined;
      placeOfBirthCode = normalizeAdminCode(row.getCell(13).text);
      currentAddressCode = normalizeAdminCode(row.getCell(14).text);
    } else if (hasStudentCodeCol) {
      const c1Val = row.getCell(1).value;
      rawCode = row.getCell(1).text?.trim() || (c1Val !== null && c1Val !== undefined ? String(c1Val).trim() : '');
      nameKh = row.getCell(2).text?.trim();
      nameEn = row.getCell(3).text?.trim() || undefined;
      rawGender = row.getCell(4).text?.trim();
      rawDob = normalizeExcelDate(row.getCell(5).value, row.getCell(5).text);
      className = row.getCell(6).text?.trim().replace(/^ថ្នាក់\s*/, '');
      rawContact = normalizePhoneText(row.getCell(7).text);
      fatherName = row.getCell(8).text?.trim() || undefined;
      motherName = row.getCell(9).text?.trim() || undefined;
      placeOfBirthCode = normalizeAdminCode(row.getCell(10).text);
      currentAddressCode = normalizeAdminCode(row.getCell(11).text);
    } else {
      // Backward compatibility with legacy template
      nameKh = row.getCell(1).text?.trim();
      nameEn = row.getCell(2).text?.trim() || undefined;
      rawGender = row.getCell(3).text?.trim();
      rawDob = normalizeExcelDate(row.getCell(4).value, row.getCell(4).text);
      className = row.getCell(5).text?.trim().replace(/^ថ្នាក់\s*/, '');
      rawContact = normalizePhoneText(row.getCell(6).text);
      fatherName = row.getCell(7).text?.trim() || undefined;
      motherName = row.getCell(8).text?.trim() || undefined;
      placeOfBirthCode = normalizeAdminCode(row.getCell(9).text);
      currentAddressCode = normalizeAdminCode(row.getCell(10).text);
    }

    // Skip completely empty rows
    if (!nameKh && !rawCode) continue;

    // Safety Header Guard: skip if this row contains column header labels
    const isHeaderRow =
      rawCode.includes('អត្តលេខ') ||
      nameKh.includes('គោត្តនាម') ||
      nameKh.includes('ឈ្មោះឡាតាំង') ||
      rawGender.includes('ភេទ') ||
      className.includes('ថ្នាក់ (*)') ||
      (rawDob && (rawDob.includes('YYYY') || rawDob.includes('ថ្ងៃខែ')));

    if (isHeaderRow) continue;

    const errors: string[] = [];
    const warnings: string[] = [];

    // Normalize and validate Student Code
    codeCounter++;
    const { code: studentCode, isTransfer } = normalizeStudentCode(rawCode, codeCounter);

    if (!rawCode) {
      warnings.push(`មិនបានបញ្ចូលអត្តលេខ ប្រព័ន្ធបានបង្កើតស្វ័យប្រវត្ត៖ ${studentCode}`);
    } else {
      // Validate format: either 4+ digits (0000) or ts + 3+ digits (ts000)
      const isValidFormat = /^(ts\d{3,}|\d{4,})$/i.test(studentCode);
      if (!isValidFormat) {
        warnings.push(`ទម្រង់អត្តលេខ "${rawCode}" មិនត្រូវតាមស្ដង់ដារ (ទូទៅ "0000" ឧ. 0123 ឬសិស្សផ្ទេរចូល "ts000" ឧ. ts001)`);
      }
    }

    // Check duplicate student codes inside the file
    const lowerCode = studentCode.toLowerCase();
    if (seenCodes.has(lowerCode)) {
      errors.push(`អត្តលេខសិស្ស "${studentCode}" ស្ទួនគ្នានៅក្នុងឯកសារ Excel`);
    } else {
      seenCodes.add(lowerCode);
    }

    // Validate Name Kh
    if (!nameKh) {
      errors.push('ខ្វះគោត្តនាម និងនាមសិស្ស (ជាភាសាខ្មែរ)');
    }

    // Validate Gender (supports 'ប្រុស', 'ស្រី', 'ប', 'ស', 'M', 'F')
    let gender: 'ប្រុស' | 'ស្រី' = 'ប្រុស';
    if (!rawGender) {
      errors.push('ខ្វះព័ត៌មានភេទ');
    } else if (
      rawGender === 'ស្រី' ||
      rawGender === 'ស' ||
      rawGender.toLowerCase() === 'f' ||
      rawGender.toLowerCase() === 'female'
    ) {
      gender = 'ស្រី';
    } else if (
      rawGender === 'ប្រុស' ||
      rawGender === 'ប' ||
      rawGender.toLowerCase() === 'm' ||
      rawGender.toLowerCase() === 'male'
    ) {
      gender = 'ប្រុស';
    } else {
      errors.push(`ភេទ "${rawGender}" មិនត្រឹមត្រូវ (ត្រូវតែជា "ប្រុស" ឬ "ស្រី")`);
    }

    // Derive studentCondition & synced status fields
    let parsedCondition = parseStudentConditionCell(rawCondition);
    if (!rawCondition && isTransfer) {
      parsedCondition = 'transferred_in';
    }
    const synced = syncFieldsFromCondition(parsedCondition);

    // Validate Class
    if (!className) {
      errors.push('ខ្វះថ្នាក់រៀន');
    }

    // Validate Date of Birth
    const dob = rawDob;
    if (!dob) {
      errors.push('ខ្វះថ្ងៃខែឆ្នាំកំណើត');
    } else {
      const isValidDate = /^\d{4}-\d{2}-\d{2}$/.test(dob) && !isNaN(new Date(dob).getTime());
      if (!isValidDate) {
        warnings.push(`ទម្រង់ថ្ងៃខែឆ្នាំកំណើត "${dob}" មិនត្រឹមត្រូវ (គំរូ៖ 2011-05-15)`);
      }
    }

    if (!rawContact) {
      warnings.push('មិនទាន់មានលេខទូរស័ព្ទទំនាក់ទំនង');
    }

    rows.push({
      rowNumber: r,
      studentCode,
      nameKh: nameKh || '',
      nameEn,
      gender,
      dob: dob || '2011-01-01',
      className: className || '7A',
      contactNumber: rawContact || undefined,
      fatherName,
      motherName,
      placeOfBirthCode,
      currentAddressCode,
      status: synced.status,
      studentCondition: synced.student_condition,
      enrollmentType: synced.enrollment_type,
      dropoutStatus: synced.dropout_status,
      previousGrade,
      previousSchool,
      isValid: errors.length === 0,
      errors,
      warnings,
    });
  }

  const validCount = rows.filter((r) => r.isValid).length;
  const errorCount = rows.filter((r) => !r.isValid).length;

  return {
    rows,
    totalCount: rows.length,
    validCount,
    errorCount,
  };
}
