import { getSchoolSettings } from '@/services/schoolSettingsService';
import ExcelJS from 'exceljs';
import { TeacherRecord } from '@/components/teachers/TeacherFormModal';
import { resolveAddress } from '@/data/cambodianAddresses';
import { batchResolveAddresses } from '@/services/addressService';
import {
  fetchSalaryPositions,
  FALLBACK_SALARY_POSITIONS,
  TEACHER_FRAMEWORKS,
  ALL_TEACHER_RANK_VALUES,
  hasRankAndSalary,
  validateCivilServantId,
} from '@/services/salaryService';
import { getOfficialSubjectNames } from '@/services/teachersService';
import { supabase, isSupabaseConfigured } from '@/lib/supabase';
import { formatDobDDMMYYYY } from '@/lib/khmerNumerals';

export interface ParsedTeacherRow {
  rowNumber: number;
  civilServantId?: string;
  nameKh: string;
  nameEn?: string;
  gender: 'ប្រុស' | 'ស្រី';
  dob?: string;
  phone: string;
  email?: string;
  spec1: string;
  spec2?: string;
  framework: string;
  rankLevel?: string;
  salaryGrade?: string;
  joinedDate?: string;
  homeroom?: string | null;
  addressCode?: string;
  isValid: boolean;
  errors: string[];
  warnings: string[];
}

export interface ExcelTeacherImportReport {
  rows: ParsedTeacherRow[];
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
 * 1. Export Teachers to a beautifully formatted Excel spreadsheet
 */
export async function exportTeachersToExcel(teachers: TeacherRecord[]) {
  const codes = teachers.map((t) => t.address_code).filter(Boolean);
  if (codes.length > 0) {
    await batchResolveAddresses(codes);
  }

  const workbook = new ExcelJS.Workbook();
  workbook.creator = `${getSchoolSettings().school_name_en || 'School'} System`;
  workbook.created = new Date();

  const sheetName = 'បញ្ជីឈ្មោះគ្រូបង្រៀន';
  const worksheet = workbook.addWorksheet(sheetName, {
    pageSetup: { paperSize: 9, orientation: 'landscape', fitToPage: true, fitToWidth: 1 },
  });

  // Top School Header
  worksheet.mergeCells('A1:P1');
  const titleCell1 = worksheet.getCell('A1');
  titleCell1.value = `${getSchoolSettings().school_name_kh} - បញ្ជីឈ្មោះលោកគ្រូ-អ្នកគ្រូជាផ្លូវការ`;
  titleCell1.font = { name: 'Siemreap', size: 14, bold: true, color: { argb: 'FF1E3A8A' } };
  titleCell1.alignment = { horizontal: 'center', vertical: 'middle' };
  worksheet.getRow(1).height = 28;

  worksheet.mergeCells('A2:P2');
  const titleCell2 = worksheet.getCell('A2');
  titleCell2.value = `ឆ្នាំសិក្សា ២០២៦-២០២៧ • សរុបចំនួន៖ ${teachers.length} នាក់ • កាលបរិច្ឆេទបង្កើត៖ ${new Date().toLocaleDateString('km-KH')}`;
  titleCell2.font = { name: 'Siemreap', size: 10, italic: true, color: { argb: 'FF475569' } };
  titleCell2.alignment = { horizontal: 'center', vertical: 'middle' };
  worksheet.getRow(2).height = 20;

  // Table Headers (Row 4)
  const headers = [
    'ល.រ',
    'អត្តលេខបុគ្គលិក',
    'គោត្តនាម និងនាម',
    'ឈ្មោះឡាតាំង',
    'ភេទ',
    'ថ្ងៃខែឆ្នាំកំណើត',
    'លេខទូរស័ព្ទ',
    'អ៊ីមែល',
    'ឯកទេសទី១',
    'ឯកទេសទី២',
    'ប្រភេទក្របខណ្ឌ',
    'ឋានន្តរស័ក្ដិ',
    'កាំប្រាក់',
    'ថ្ងៃចូលបម្រើការងារ',
    'គ្រូបន្ទុកថ្នាក់',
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
      fgColor: { argb: 'FF1D4ED8' }, // Blue 700
    };
    cell.alignment = { horizontal: 'center', vertical: 'middle' };
    cell.border = {
      top: { style: 'thin', color: { argb: 'FFCBD5E1' } },
      left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
      bottom: { style: 'medium', color: { argb: 'FF1E3A8A' } },
      right: { style: 'thin', color: { argb: 'FFCBD5E1' } },
    };
  });

  // Populate Data Rows
  teachers.forEach((t, idx) => {
    const rowIndex = idx + 5;
    const row = worksheet.getRow(rowIndex);
    const resolvedAddr = resolveAddress(t.address_code);

    row.values = [
      idx + 1,
      t.civil_servant_id || '',
      t.name_kh,
      t.name_en || '',
      t.gender,
      formatDobDDMMYYYY(t.dob, ''),
      t.phone || '',
      t.email || '',
      t.spec1 || '',
      t.spec2 || '',
      t.framework || '',
      t.rank_level || '',
      t.salary_grade || '',
      t.joined_date || '',
      t.homeroom ? `ថ្នាក់ ${t.homeroom}` : 'គ្មាន',
      resolvedAddr || t.address_code || '',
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
      if (colNumber === 1 || colNumber === 2 || colNumber === 5 || colNumber === 6 || colNumber === 7 || colNumber === 14 || colNumber === 15) {
        cell.alignment = { horizontal: 'center', vertical: 'middle' };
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

  // Column widths
  worksheet.columns = [
    { width: 6 },  // No
    { width: 16 }, // Civil Servant ID
    { width: 22 }, // Name Kh
    { width: 20 }, // Name En
    { width: 8 },  // Gender
    { width: 15 }, // DOB
    { width: 16 }, // Phone
    { width: 24 }, // Email
    { width: 18 }, // Spec 1
    { width: 18 }, // Spec 2
    { width: 32 }, // Framework
    { width: 16 }, // Rank
    { width: 20 }, // Salary Grade
    { width: 18 }, // Joined Date
    { width: 16 }, // Homeroom
    { width: 32 }, // Address
  ];

  const buffer = await workbook.xlsx.writeBuffer();
  const fileDate = new Date().toISOString().slice(0, 10);
  downloadWorkbookBuffer(buffer, `បញ្ជីឈ្មោះគ្រូបង្រៀន_${fileDate}.xlsx`);
}

/**
 * 2. Generate a standard blank template for importing teachers with native Excel dropdown validation
 */
export async function downloadTeacherTemplateExcel() {
  const workbook = new ExcelJS.Workbook();
  const worksheet = workbook.addWorksheet('ទម្រង់នាំចូលគ្រូបង្រៀន');

  // Hidden reference sheet for dropdown lists
  const listsSheet = workbook.addWorksheet('Lists');
  listsSheet.state = 'hidden';

  // 1. Genders
  const genders = ['ប្រុស', 'ស្រី'];
  genders.forEach((g, idx) => {
    listsSheet.getCell(`A${idx + 1}`).value = g;
  });

  // 2. Official Subjects
  let subjects: string[] = [];
  try {
    subjects = await getOfficialSubjectNames();
  } catch {
    subjects = [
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
  subjects.forEach((s, idx) => {
    listsSheet.getCell(`B${idx + 1}`).value = s;
  });

  // 3. Framework Categories
  const frameworks = [...TEACHER_FRAMEWORKS];
  frameworks.forEach((f, idx) => {
    listsSheet.getCell(`C${idx + 1}`).value = f;
  });

  // 4. Official Teacher Ranks (មាត្រា ១៤, ១៦, ១៨)
  const ranks = [...ALL_TEACHER_RANK_VALUES];
  ranks.forEach((r, idx) => {
    listsSheet.getCell(`D${idx + 1}`).value = r;
  });

  // 5. Salary Grades
  let salaryList: string[] = [];
  try {
    const positions = await fetchSalaryPositions();
    salaryList = positions.map((p) => p.display_label);
  } catch {
    salaryList = FALLBACK_SALARY_POSITIONS.map((p) => p.display_label);
  }
  if (salaryList.length === 0) {
    salaryList = FALLBACK_SALARY_POSITIONS.map((p) => p.display_label);
  }
  if (!salaryList.includes('គ្មាន')) {
    salaryList.push('គ្មាន');
  }
  salaryList.forEach((g, idx) => {
    listsSheet.getCell(`E${idx + 1}`).value = g;
  });

  // 6. Homeroom Classes
  let homeroomClasses = ['គ្មាន', '7A', '7B', '8A', '8B', '9A', '9B'];
  if (isSupabaseConfigured) {
    try {
      const { data: dbClasses } = await supabase.from('classes').select('class_name').order('class_name');
      if (dbClasses && dbClasses.length > 0) {
        homeroomClasses = ['គ្មាន', ...dbClasses.map((c: any) => c.class_name)];
      }
    } catch {
      // keep default
    }
  }
  homeroomClasses.forEach((c, idx) => {
    listsSheet.getCell(`F${idx + 1}`).value = c;
  });

  // Header Note
  worksheet.mergeCells('A1:O1');
  const noteCell = worksheet.getCell('A1');
  noteCell.value = 'ទម្រង់គំរូនាំចូលព័ត៌មានគ្រូបង្រៀន (អត្តលេខបុគ្គលិកបញ្ចូលដោយដៃសម្រាប់តែគ្រូក្របខណ្ឌ • សូមជ្រើសរើសទិន្នន័យពី Dropdown • បំពេញចាប់ពីជួរទី ៣ ទៅ)';
  noteCell.font = { name: 'Siemreap', size: 10, bold: true, color: { argb: 'FF1E40AF' } };
  noteCell.alignment = { horizontal: 'left', vertical: 'middle' };
  worksheet.getRow(1).height = 26;

  const headers = [
    'អត្តលេខបុគ្គលិក (១០ ខ្ទង់)',
    'គោត្តនាម-នាម (*)',
    'ឈ្មោះឡាតាំង',
    'ភេទ (*)',
    'ថ្ងៃខែឆ្នាំកំណើត (YYYY-MM-DD)',
    'លេខទូរស័ព្ទ (*)',
    'អ៊ីមែល',
    'ឯកទេសទី១ (*)',
    'ឯកទេសទី២',
    'ប្រភេទក្របខណ្ឌ',
    'ឋានន្តរស័ក្ដិ',
    'កាំប្រាក់',
    'ថ្ងៃចូលបម្រើការងារ (YYYY-MM-DD)',
    'គ្រូបន្ទុកថ្នាក់',
    'កូដរដ្ឋបាលអាសយដ្ឋាន (៨ ខ្ទង់)',
  ];

  const headerRow = worksheet.getRow(2);
  headerRow.values = headers;
  headerRow.height = 24;

  headerRow.eachCell((cell) => {
    cell.font = { name: 'Siemreap', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FF059669' }, // Emerald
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
  const sample1 = worksheet.getRow(3);
  sample1.values = [
    '2860700012',
    'សួង ចិន្តា',
    'Suong Chenda',
    'ស្រី',
    '1986-08-25',
    '012222333',
    'chenda@school.edu.kh',
    'គណិតវិទ្យា',
    'រូបវិទ្យា',
    'ក្របខណ្ឌគ្រូបង្រៀនកម្រិតឧត្តម',
    'គ្រូបង្រៀនកម្រិតឧត្តមដើមខ្សែពិសេស',
    'ក.១.៣ (ថ្នាក់លេខ ៣)',
    '2012-10-01',
    '7A',
    '07020801',
  ];

  const sample2 = worksheet.getRow(4);
  sample2.values = [
    '1840700045',
    'គង់ វណ្ណារ៉ា',
    'Kong Vannara',
    'ប្រុស',
    '1984-03-12',
    '012333444',
    'vannara@school.edu.kh',
    'ភាសាខ្មែរ',
    '',
    'ក្របខណ្ឌគ្រូបង្រៀនកម្រិតមូលដ្ឋាន',
    'គ្រូបង្រៀនកម្រិតមូលដ្ឋានដើមខ្សែ',
    'ខ.២.១ (ថ្នាក់លេខ ១)',
    '2010-10-01',
    'គ្មាន',
    '07020801',
  ];

  // Column widths & default number formats
  worksheet.columns = [
    { width: 24, style: { numFmt: '@' } }, // 1: Civil Servant ID (Text preserves leading 0)
    { width: 22, style: { numFmt: '@' } }, // 2: Name Kh
    { width: 18, style: { numFmt: '@' } }, // 3: Name En
    { width: 12, style: { numFmt: '@' } }, // 4: Gender
    { width: 26, style: { numFmt: 'yyyy-mm-dd' } }, // 5: DOB
    { width: 18, style: { numFmt: '@' } }, // 6: Phone (Text format preserves leading 0)
    { width: 24, style: { numFmt: '@' } }, // 7: Email
    { width: 20, style: { numFmt: '@' } }, // 8: Spec 1
    { width: 20, style: { numFmt: '@' } }, // 9: Spec 2
    { width: 32, style: { numFmt: '@' } }, // 10: Framework
    { width: 36, style: { numFmt: '@' } }, // 11: Rank
    { width: 24, style: { numFmt: '@' } }, // 12: Salary Grade
    { width: 26, style: { numFmt: 'yyyy-mm-dd' } }, // 13: Joined Date
    { width: 16, style: { numFmt: '@' } }, // 14: Homeroom
    { width: 28, style: { numFmt: '@' } }, // 15: Address Code (Text format preserves leading 0)
  ];

  // Format cells & apply Data Validations to rows 3 to 200
  const maxRow = 200;
  for (let r = 3; r <= maxRow; r++) {
    const row = worksheet.getRow(r);
    row.height = 22;

    for (let c = 1; c <= 15; c++) {
      const cell = row.getCell(c);
      cell.font = { name: 'Siemreap', size: 10 };
      cell.border = {
        top: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        left: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        right: { style: 'thin', color: { argb: 'FFE2E8F0' } },
      };

      if (c === 1 || c === 4 || c === 5 || c === 6 || c === 13 || c === 14 || c === 15) {
        cell.alignment = { horizontal: 'center', vertical: 'middle' };
      } else {
        cell.alignment = { horizontal: 'left', vertical: 'middle' };
      }

      if (c === 5 || c === 13) {
        cell.numFmt = 'yyyy-mm-dd';
      } else {
        cell.numFmt = '@';
      }
    }

    // Col A (Column 1): Civil Servant ID (10 digits, civil-servant only)
    worksheet.getCell(`A${r}`).dataValidation = {
      type: 'textLength',
      operator: 'equal',
      allowBlank: true,
      formulae: [10],
      showInputMessage: true,
      promptTitle: 'អត្តលេខបុគ្គលិក (១០ ខ្ទង់)',
      prompt: 'បញ្ចូលដោយដៃសម្រាប់តែគ្រូក្របខណ្ឌ (១០ខ្ទង់៖ 1=ប្រុស/2=ស្រី + ឆ្នាំកំណើត២ខ្ទង់ + កូដខេត្ត២ខ្ទង់ + លេខរៀង៥ខ្ទង់ ឧ. 1020700003)',
      showErrorMessage: true,
      errorStyle: 'warning',
      errorTitle: 'ទម្រង់អត្តលេខបុគ្គលិក',
      error: 'អត្តលេខបុគ្គលិកមន្ត្រីរាជការត្រូវមាន ១០ ខ្ទង់គត់ (សម្រាប់តែគ្រូក្របខណ្ឌរដ្ឋ)',
    };

    // Col B (Column 2): Khmer Name
    worksheet.getCell(`B${r}`).dataValidation = {
      type: 'textLength',
      operator: 'greaterThanOrEqual',
      allowBlank: true,
      formulae: [2],
      showInputMessage: true,
      promptTitle: 'គោត្តនាម និងនាម (*)',
      prompt: 'សូមបញ្ចូលឈ្មោះគ្រូបង្រៀនជាអក្សរខ្មែរ (ចាំបាច់)',
      showErrorMessage: true,
      errorStyle: 'stop',
      errorTitle: 'ឈ្មោះមិនត្រឹមត្រូវ',
      error: 'សូមបញ្ចូលគោត្តនាម និងនាមគ្រូបង្រៀនយ៉ាងតិច ២ តួអក្សរ',
    };

    // Col C (Column 3): Latin Name
    worksheet.getCell(`C${r}`).dataValidation = {
      type: 'custom',
      allowBlank: true,
      formulae: ['LEN(C' + r + ')>=0'],
      showInputMessage: true,
      promptTitle: 'ឈ្មោះឡាតាំង',
      prompt: 'សូមបញ្ចូលឈ្មោះជាអក្សរឡាតាំង (ឧ. Sok Dara)',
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
      allowBlank: true,
      formulae: ['LEN(E' + r + ')>=0'],
      showInputMessage: true,
      promptTitle: 'ថ្ងៃខែឆ្នាំកំណើត',
      prompt: 'សូមបញ្ចូលតាមទម្រង់ YYYY-MM-DD (ឧ. 1986-08-25)',
    };

    // Col F (Column 6): Phone Number (Text length 8-15, preserves leading 0)
    worksheet.getCell(`F${r}`).dataValidation = {
      type: 'textLength',
      operator: 'between',
      allowBlank: false,
      formulae: [8, 15],
      showInputMessage: true,
      promptTitle: 'លេខទូរស័ព្ទ (*)',
      prompt: 'សូមបញ្ចូលលេខទូរស័ព្ទ ៨ ទៅ ១៥ ខ្ទង់ (ឧ. 012222333)',
      showErrorMessage: true,
      errorStyle: 'stop',
      errorTitle: 'លេខទូរស័ព្ទមិនត្រឹមត្រូវ',
      error: 'លេខទូរស័ព្ទត្រូវតែមានចន្លោះពី ៨ ទៅ ១៥ ខ្ទង់ (ឧ. 012222333)',
    };

    // Col G (Column 7): Email
    worksheet.getCell(`G${r}`).dataValidation = {
      type: 'custom',
      allowBlank: true,
      formulae: ['LEN(G' + r + ')>=0'],
      showInputMessage: true,
      promptTitle: 'អ៊ីមែលផ្លូវការ',
      prompt: 'បញ្ចូលអ៊ីមែល (ឧ. teacher@school.edu.kh) ឬទុកទទេប្រសិនបើគ្មាន',
    };

    // Col H (Column 8): Spec 1 Dropdown
    worksheet.getCell(`H${r}`).dataValidation = {
      type: 'list',
      allowBlank: false,
      formulae: [`Lists!$B$1:$B$${subjects.length}`],
      showInputMessage: true,
      promptTitle: 'ឯកទេសទី១ (*)',
      prompt: 'សូមជ្រើសរើសមុខវិជ្ជាឯកទេសទី១ ពីបញ្ជីទម្លាក់ចុះ',
      showErrorMessage: true,
      errorStyle: 'stop',
      errorTitle: 'ឯកទេសទី១មិនត្រឹមត្រូវ',
      error: 'សូមជ្រើសរើសមុខវិជ្ជាឯកទេសទី១ ពីបញ្ជីទម្លាក់ចុះ',
    };

    // Col I (Column 9): Spec 2 Dropdown
    worksheet.getCell(`I${r}`).dataValidation = {
      type: 'list',
      allowBlank: true,
      formulae: [`Lists!$B$1:$B$${subjects.length}`],
      showInputMessage: true,
      promptTitle: 'ឯកទេសទី២',
      prompt: 'សូមជ្រើសរើសមុខវិជ្ជាឯកទេសទី២ ពីបញ្ជីទម្លាក់ចុះ (ឬទុកទទេ)',
      showErrorMessage: true,
      errorStyle: 'stop',
      errorTitle: 'ឯកទេសទី២មិនត្រឹមត្រូវ',
      error: 'សូមជ្រើសរើសមុខវិជ្ជាឯកទេសទី២ ពីបញ្ជីទម្លាក់ចុះ',
    };

    // Col J (Column 10): Framework Dropdown
    worksheet.getCell(`J${r}`).dataValidation = {
      type: 'list',
      allowBlank: true,
      formulae: [`Lists!$C$1:$C$${frameworks.length}`],
      showInputMessage: true,
      promptTitle: 'ប្រភេទក្របខណ្ឌ',
      prompt: 'សូមជ្រើសរើសប្រភេទក្របខណ្ឌពីបញ្ជីទម្លាក់ចុះ',
      showErrorMessage: true,
      errorStyle: 'stop',
      errorTitle: 'ក្របខណ្ឌមិនត្រឹមត្រូវ',
      error: 'សូមជ្រើសរើសប្រភេទក្របខណ្ឌ ពីបញ្ជីទម្លាក់ចុះ',
    };

    // Col K (Column 11): Rank Dropdown
    worksheet.getCell(`K${r}`).dataValidation = {
      type: 'list',
      allowBlank: true,
      formulae: [`Lists!$D$1:$D$${ranks.length}`],
      showInputMessage: true,
      promptTitle: 'ឋានន្តរស័ក្ដិ',
      prompt: 'សូមជ្រើសរើសឋានន្តរស័ក្ដិពីបញ្ជីទម្លាក់ចុះ',
      showErrorMessage: true,
      errorStyle: 'stop',
      errorTitle: 'ឋានន្តរស័ក្ដិមិនត្រឹមត្រូវ',
      error: 'សូមជ្រើសរើសឋានន្តរស័ក្ដិ ពីបញ្ជីទម្លាក់ចុះ',
    };

    // Col L (Column 12): Salary Grade Dropdown
    worksheet.getCell(`L${r}`).dataValidation = {
      type: 'list',
      allowBlank: true,
      formulae: [`Lists!$E$1:$E$${salaryList.length}`],
      showInputMessage: true,
      promptTitle: 'ថ្នាក់ និងកាំប្រាក់',
      prompt: 'សូមជ្រើសរើសថ្នាក់/កាំប្រាក់ពីបញ្ជីទម្លាក់ចុះ',
      showErrorMessage: true,
      errorStyle: 'stop',
      errorTitle: 'កាំប្រាក់មិនត្រឹមត្រូវ',
      error: 'សូមជ្រើសរើសថ្នាក់/កាំប្រាក់ ពីបញ្ជីទម្លាក់ចុះ',
    };

    // Col M (Column 13): Joined Date
    worksheet.getCell(`M${r}`).dataValidation = {
      type: 'custom',
      allowBlank: true,
      formulae: ['LEN(M' + r + ')>=0'],
      showInputMessage: true,
      promptTitle: 'ថ្ងៃចូលបម្រើការងារ',
      prompt: 'សូមបញ្ចូលតាមទម្រង់ YYYY-MM-DD (ឧ. 2012-10-01)',
    };

    // Col N (Column 14): Homeroom Dropdown
    worksheet.getCell(`N${r}`).dataValidation = {
      type: 'list',
      allowBlank: true,
      formulae: [`Lists!$F$1:$F$${homeroomClasses.length}`],
      showInputMessage: true,
      promptTitle: 'គ្រូបន្ទុកថ្នាក់',
      prompt: 'សូមជ្រើសរើសថ្នាក់បន្ទុក ឬជ្រើសរើស "គ្មាន"',
      showErrorMessage: true,
      errorStyle: 'stop',
      errorTitle: 'ថ្នាក់មិនត្រឹមត្រូវ',
      error: 'សូមជ្រើសរើសថ្នាក់បន្ទុក ពីបញ្ជីទម្លាក់ចុះ',
    };

    // Col O (Column 15): Address Code (Text format preserves leading 0)
    worksheet.getCell(`O${r}`).dataValidation = {
      type: 'textLength',
      operator: 'between',
      allowBlank: true,
      formulae: [2, 8],
      showInputMessage: true,
      promptTitle: 'កូដរដ្ឋបាលអាសយដ្ឋាន',
      prompt: 'បញ្ចូលកូដភូមិ ៨ ខ្ទង់ (ឧ. 07020801)',
      showErrorMessage: true,
      errorStyle: 'warning',
      errorTitle: 'កូដរដ្ឋបាលអាសយដ្ឋាន',
      error: 'កូដរដ្ឋបាលអាសយដ្ឋានត្រូវមានចន្លោះពី ២ ទៅ ៨ ខ្ទង់ (ឧ. 07020801)',
    };
  }

  const buffer = await workbook.xlsx.writeBuffer();
  downloadWorkbookBuffer(buffer, 'ទម្រង់គំរូនាំចូលគ្រូបង្រៀន_Template.xlsx');
}

/**
 * Normalize different Excel date representations (Date object, serial number, string) to YYYY-MM-DD
 */
export function normalizeExcelDate(cellValue: any, cellText?: string): string | undefined {
  if (cellValue === undefined || cellValue === null || cellValue === '') {
    if (!cellText || !cellText.trim()) return undefined;
  }

  // 1. If it's a Date instance
  if (cellValue instanceof Date && !isNaN(cellValue.getTime())) {
    const y = cellValue.getUTCFullYear();
    const m = String(cellValue.getUTCMonth() + 1).padStart(2, '0');
    const d = String(cellValue.getUTCDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  // 2. If it's an ExcelJS object with result/date property
  if (typeof cellValue === 'object' && cellValue !== null) {
    if ('result' in cellValue) {
      return normalizeExcelDate(cellValue.result, cellText);
    }
    if ('date' in cellValue) {
      return normalizeExcelDate(cellValue.date, cellText);
    }
  }

  // 3. If it's an Excel serial date number
  if (typeof cellValue === 'number' && cellValue > 1000 && cellValue < 100000) {
    const jsDate = new Date(Math.round((cellValue - 25569) * 86400 * 1000));
    if (!isNaN(jsDate.getTime())) {
      const y = jsDate.getUTCFullYear();
      const m = String(jsDate.getUTCMonth() + 1).padStart(2, '0');
      const d = String(jsDate.getUTCDate()).padStart(2, '0');
      return `${y}-${m}-${d}`;
    }
  }

  // 4. String parsing
  const raw = String(typeof cellValue === 'string' && cellValue.trim() ? cellValue : cellText || '').trim();
  if (!raw || raw === '-' || raw === 'គ្មាន' || raw === 'null') return undefined;

  // Format: YYYY-MM-DD or YYYY/MM/DD
  const ymdMatch = raw.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/);
  if (ymdMatch) {
    const y = ymdMatch[1];
    const m = ymdMatch[2].padStart(2, '0');
    const d = ymdMatch[3].padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  // Format: DD-MM-YYYY or DD/MM/YYYY or DD.MM.YYYY
  const dmyMatch = raw.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/);
  if (dmyMatch) {
    const d = dmyMatch[1].padStart(2, '0');
    const m = dmyMatch[2].padStart(2, '0');
    const y = dmyMatch[3];
    return `${y}-${m}-${d}`;
  }

  // Fallback: parse with Date constructor
  const parsed = new Date(raw);
  if (!isNaN(parsed.getTime())) {
    const y = parsed.getFullYear();
    const m = String(parsed.getMonth() + 1).padStart(2, '0');
    const d = String(parsed.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  return raw;
}

/**
 * Ensure Cambodian phone numbers retain their leading '0' if Excel stripped it as a number
 */
export function normalizePhoneText(raw?: string): string {
  if (!raw) return '';
  const trimmed = raw.trim();
  if (/^[1-9]\d{7,8}$/.test(trimmed)) {
    return '0' + trimmed;
  }
  return trimmed;
}

/**
 * Ensure Cambodian administrative codes (2, 4, 6, 8 digits) retain leading '0' if Excel stripped it
 */
export function normalizeAdminCode(raw?: string): string | undefined {
  if (!raw) return undefined;
  const trimmed = raw.trim();
  if (!trimmed || trimmed === '-' || trimmed === 'គ្មាន') return undefined;
  if (/^\d+$/.test(trimmed) && (trimmed.length === 1 || trimmed.length === 3 || trimmed.length === 5 || trimmed.length === 7)) {
    return '0' + trimmed;
  }
  return trimmed;
}

/**
 * 3. Parse and validate an uploaded Excel file row by row
 */
export async function parseAndValidateTeacherExcel(file: File): Promise<ExcelTeacherImportReport> {
  const buffer = await file.arrayBuffer();
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(buffer);

  const worksheet = workbook.worksheets[0];
  if (!worksheet) {
    throw new Error('មិនអាចស្វែងរកទំព័រតារាងក្នុងឯកសារ Excel នេះបានឡើយ');
  }

  const rows: ParsedTeacherRow[] = [];
  const seenEmails = new Set<string>();

  // Determine starting row & whether template includes Civil Servant ID column
  let startRow = 3;
  let hasCivilIdCol = false;
  for (let r = 1; r <= 5; r++) {
    const val = worksheet.getRow(r).getCell(1).text || '';
    if (val.includes('អត្តលេខ')) {
      hasCivilIdCol = true;
      startRow = r + 1;
      break;
    }
    if (val.includes('គោត្តនាម') || val.includes('ឈ្មោះ')) {
      startRow = r + 1;
      break;
    }
  }

  const totalRowCount = worksheet.rowCount;

  for (let r = startRow; r <= totalRowCount; r++) {
    const row = worksheet.getRow(r);
    const offset = hasCivilIdCol ? 1 : 0;
    const rawCivilId = hasCivilIdCol
      ? (row.getCell(1).text?.trim() || (row.getCell(1).value !== null && row.getCell(1).value !== undefined ? String(row.getCell(1).value).trim() : ''))
      : '';
    const nameKh = row.getCell(1 + offset).text?.trim();

    // Skip empty or header rows
    const genderCellText = row.getCell(3 + offset).text?.trim();
    if (!nameKh || nameKh.includes('គោត្តនាម') || nameKh.includes('ទម្រង់គំរូ') || (nameKh.includes('ឈ្មោះ') && genderCellText?.includes('ភេទ'))) continue;

    const nameEn = row.getCell(2 + offset).text?.trim() || undefined;
    const rawGender = genderCellText;
    const rawDob = normalizeExcelDate(row.getCell(4 + offset).value, row.getCell(4 + offset).text);
    const phone = normalizePhoneText(row.getCell(5 + offset).text);
    const rawEmail = row.getCell(6 + offset).text?.trim();
    const email = rawEmail && rawEmail.length > 0 ? rawEmail : undefined;
    const spec1 = row.getCell(7 + offset).text?.trim() || 'គណិតវិទ្យា';
    const spec2 = row.getCell(8 + offset).text?.trim() || undefined;
    const framework = row.getCell(9 + offset).text?.trim() || 'ក្របខណ្ឌគ្រូបង្រៀនកម្រិតឧត្តម';
    const isCivilServant = hasRankAndSalary(framework);
    const rankLevel = isCivilServant
      ? row.getCell(10 + offset).text?.trim() || undefined
      : 'គ្មាន';
    const salaryGrade = isCivilServant
      ? row.getCell(11 + offset).text?.trim() || undefined
      : 'គ្មាន';
    const joinedDate = normalizeExcelDate(row.getCell(12 + offset).value, row.getCell(12 + offset).text);
    const rawHomeroom = row.getCell(13 + offset).text?.trim();
    const addressCode = normalizeAdminCode(row.getCell(14 + offset).text);

    const errors: string[] = [];
    const warnings: string[] = [];

    // Validate Gender
    let gender: 'ប្រុស' | 'ស្រី' = 'ប្រុស';
    if (!rawGender) {
      errors.push('ខ្វះព័ត៌មានភេទ');
    } else if (rawGender === 'ស្រី' || rawGender.toLowerCase() === 'f' || rawGender.toLowerCase() === 'female') {
      gender = 'ស្រី';
    } else if (rawGender === 'ប្រុស' || rawGender.toLowerCase() === 'm' || rawGender.toLowerCase() === 'male') {
      gender = 'ប្រុស';
    } else {
      errors.push(`ភេទ "${rawGender}" មិនត្រឹមត្រូវ (ត្រូវតែជា "ប្រុស" ឬ "ស្រី")`);
    }

    // Validate Civil Servant ID (if provided)
    let civilServantId: string | undefined;
    if (rawCivilId) {
      if (!isCivilServant) {
        warnings.push('គ្រូមិនមានក្របខណ្ឌរដ្ឋមិនប្រើប្រាស់អត្តលេខបុគ្គលិកទេ (ប្រព័ន្ធនឹងទុកទទេ)');
      } else {
        const idCheck = validateCivilServantId(rawCivilId, gender, rawDob);
        if (!idCheck.isValidFormat) {
          errors.push(idCheck.error || `អត្តលេខបុគ្គលិក "${rawCivilId}" មិនត្រឹមត្រូវ`);
        } else {
          civilServantId = rawCivilId;
          warnings.push(...idCheck.warnings);
        }
      }
    }

    // Validate Phone
    if (!phone) {
      errors.push('ខ្វះលេខទូរស័ព្ទទំនាក់ទំនង');
    }

    // Validate Date of Birth
    if (rawDob) {
      const isValidDate = /^\d{4}-\d{2}-\d{2}$/.test(rawDob) && !isNaN(new Date(rawDob).getTime());
      if (!isValidDate) {
        warnings.push(`ទម្រង់ថ្ងៃខែឆ្នាំកំណើត "${rawDob}" មិនត្រឹមត្រូវ (គំរូ៖ 1986-08-25)`);
      }
    }

    // Validate Joined Date
    if (joinedDate) {
      const isValidDate = /^\d{4}-\d{2}-\d{2}$/.test(joinedDate) && !isNaN(new Date(joinedDate).getTime());
      if (!isValidDate) {
        warnings.push(`ទម្រង់ថ្ងៃចូលបម្រើការងារ "${joinedDate}" មិនត្រឹមត្រូវ (គំរូ៖ 2012-10-01)`);
      }
    }

    // Validate Email & check duplicates
    if (email) {
      const emailLower = email.toLowerCase();
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(email)) {
        warnings.push(`អ៊ីមែល "${email}" មិនត្រូវតាមទម្រង់ស្តង់ដារ`);
      }
      if (seenEmails.has(emailLower)) {
        errors.push(`អ៊ីមែល "${email}" ជាន់គ្នាជាមួយជួរមុន`);
      } else {
        seenEmails.add(emailLower);
      }
    }

    // Normalize Homeroom
    let homeroom: string | null = null;
    if (rawHomeroom && rawHomeroom !== 'គ្មាន' && rawHomeroom !== 'null' && rawHomeroom !== '-') {
      homeroom = rawHomeroom.replace(/^ថ្នាក់\s*/, '');
    }

    rows.push({
      rowNumber: r,
      civilServantId,
      nameKh,
      nameEn,
      gender,
      dob: rawDob,
      phone: phone || '',
      email,
      spec1,
      spec2,
      framework,
      rankLevel,
      salaryGrade,
      joinedDate,
      homeroom,
      addressCode,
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
