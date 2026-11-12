import { supabase, isSupabaseConfigured } from '@/lib/supabase';
import { getSchoolSettings } from '@/services/schoolSettingsService';
import { kvGet, kvSet } from '@/lib/kvService';
import ExcelJS from 'exceljs';
import { resolveAddress } from '@/data/cambodianAddresses';

export const STORAGE_KEY_GSHEET_WEBHOOK = 'school_gsheet_webhook_url';
export const STORAGE_KEY_GSHEET_LAST_SYNC = 'school_gsheet_last_sync';
export const STORAGE_KEY_GSHEET_AUTOSYNC = 'school_gsheet_autosync';

export interface BackupResult {
  success: boolean;
  message: string;
  timestamp: string;
  stats?: {
    teachersCount: number;
    studentsCount: number;
    classesCount: number;
    subjectsCount: number;
  };
}

export function getGoogleSheetsWebhookUrl(): string {
  return kvGet<string>(STORAGE_KEY_GSHEET_WEBHOOK, '');
}

export async function saveGoogleSheetsWebhookUrl(url: string): Promise<void> {
  await kvSet(STORAGE_KEY_GSHEET_WEBHOOK, url.trim());
}

export function getGoogleSheetsLastSync(): string {
  return kvGet<string>(STORAGE_KEY_GSHEET_LAST_SYNC, 'មិនទាន់បានបម្រុងទុក');
}

export async function saveGoogleSheetsLastSync(timeStr: string): Promise<void> {
  await kvSet(STORAGE_KEY_GSHEET_LAST_SYNC, timeStr);
}

/**
 * Gather full database state for backup
 */
export async function gatherFullBackupData() {
  const school = getSchoolSettings();

  let teachers: any[] = [];
  let students: any[] = [];
  let classes: any[] = [];
  let subjects: any[] = [];

  if (isSupabaseConfigured) {
    try {
      const [tRes, sRes, cRes, subRes] = await Promise.all([
        supabase.from('profiles').select('*').order('full_name_kh'),
        supabase.from('students').select('*, classes(class_name)').order('student_code'),
        supabase.from('classes').select('*, profiles:homeroom_teacher_id(full_name_kh)').order('class_name'),
        supabase.from('subjects').select('*').order('display_order'),
      ]);

      teachers = tRes.data || [];
      students = sRes.data || [];
      classes = cRes.data || [];
      subjects = subRes.data || [];
    } catch (err) {
      console.warn('Could not fetch data for backup:', err);
    }
  }

  return {
    school,
    teachers,
    students,
    classes,
    subjects,
    exportedAt: new Date().toISOString(),
  };
}

/**
 * 1. Sync live database data to Google Spreadsheet via Google Apps Script Webhook
 */
export async function syncToGoogleSheets(webhookUrlInput?: string): Promise<BackupResult> {
  const webhookUrl = (webhookUrlInput || getGoogleSheetsWebhookUrl()).trim();
  if (!webhookUrl) {
    throw new Error('សូមបញ្ចូល Google Apps Script Webhook URL មុនពេលធ្វើសមកាលកម្ម');
  }

  const data = await gatherFullBackupData();

  // Transform into tabular arrays for Google Sheets
  const payload = {
    action: 'backup_all',
    schoolName: data.school.school_name_kh,
    timestamp: new Date().toLocaleString('km-KH'),
    sheets: {
      Teachers: [
        ['អត្តលេខ/ID', 'គោត្តនាម និងនាម', 'ឈ្មោះឡាតាំង', 'ភេទ', 'ថ្ងៃខែឆ្នាំកំណើត', 'លេខទូរស័ព្ទ', 'អ៊ីមែល', 'ក្របខណ្ឌរដ្ឋ', 'ឋានន្តរស័ក្ដិ', 'ថ្នាក់', 'តួនាទី'],
        ...data.teachers.map((t) => [
          t.id,
          t.full_name_kh || '',
          t.full_name_en || '',
          t.gender || '',
          t.dob || '',
          t.phone || '',
          t.email || '',
          t.framework_code || '',
          t.rank_level || '',
          t.salary_grade || '',
          t.role || 'teacher',
        ]),
      ],
      Students: [
        ['អត្តលេខសិស្ស', 'គោត្តនាម និងនាម', 'ឈ្មោះឡាតាំង', 'ភេទ', 'ថ្ងៃខែឆ្នាំកំណើត', 'ថ្នាក់', 'លេខទូរស័ព្ទ', 'ឈ្មោះឪពុក', 'ឈ្មោះម្តាយ', 'អាសយដ្ឋានបច្ចុប្បន្ន', 'ស្ថានភាព'],
        ...data.students.map((s) => [
          s.student_code || '',
          s.name_kh || '',
          s.name_en || '',
          s.gender || '',
          s.dob || '',
          s.classes?.class_name || s.class_name || '',
          s.contact_number || '',
          s.father_name || '',
          s.mother_name || '',
          resolveAddress(s.current_address_code) || s.current_address_code || '',
          s.status === 'active' ? 'កំពុងរៀន' : s.status === 'dropped' ? 'ឈប់រៀន' : 'បញ្ចប់ការសិក្សា',
        ]),
      ],
      Classes: [
        ['ឈ្មោះថ្នាក់', 'កម្រិតថ្នាក់', 'បន្ទប់រៀន', 'គ្រូបន្ទុកថ្នាក់', 'កាលបរិច្ឆេទបង្កើត'],
        ...data.classes.map((c) => [
          c.class_name || '',
          c.grade_level ? `ថ្នាក់ទី ${c.grade_level}` : '',
          c.room_number || '',
          c.profiles?.full_name_kh || '',
          c.created_at || '',
        ]),
      ],
      SchoolInfo: [
        ['ការកំណត់', 'តម្លៃ'],
        ['ឈ្មោះគ្រឹះស្ថានសិក្សា', data.school.school_name_kh],
        ['ឈ្មោះឡាតាំង', data.school.school_name_en || ''],
        ['កូដសាលា', data.school.school_code || ''],
        ['ក្រសួង (ជួរទី ១)', data.school.ministry_line_kh || ''],
        ['មន្ទីរអប់រំ (ជួរទី ២)', data.school.department_line_kh || ''],
        ['ការិយាល័យអប់រំ (ជួរទី ៣)', data.school.district_line_kh || ''],
        ['នាយកសាលា', data.school.principal_name_kh || ''],
        ['លេខទូរស័ព្ទ', data.school.phone_contact || ''],
        ['អ៊ីមែលសាលា', data.school.email_contact || ''],
        ['កាលបរិច្ឆេទបម្រុងទុក', new Date().toLocaleString('km-KH')],
      ],
    },
  };

  try {
    // Send to Google Apps Script Webhook
    // Use no-cors mode so Google Apps Script redirects don't block the request
    await fetch(webhookUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'text/plain;charset=utf-8',
      },
      body: JSON.stringify(payload),
      mode: 'no-cors',
    });

    const nowStr = `ថ្ងៃនេះ ម៉ោង ${new Date().toLocaleTimeString('km-KH', { hour: '2-digit', minute: '2-digit' })}`;
    await saveGoogleSheetsLastSync(nowStr);

    return {
      success: true,
      message: 'បានបម្រុងទុកទិន្នន័យទៅកាន់ Google Sheets ដោយជោគជ័យ!',
      timestamp: nowStr,
      stats: {
        teachersCount: data.teachers.length,
        studentsCount: data.students.length,
        classesCount: data.classes.length,
        subjectsCount: data.subjects.length,
      },
    };
  } catch (err: any) {
    console.error('Failed to sync to Google Sheets:', err);
    throw new Error(err?.message || 'បរាជ័យក្នុងការតភ្ជាប់ទៅ Google Sheets Webhook');
  }
}

/**
 * 2. Download full offline backup as a multi-tab Excel spreadsheet
 */
export async function downloadFullOfflineBackupExcel() {
  const data = await gatherFullBackupData();
  const workbook = new ExcelJS.Workbook();
  workbook.creator = `${data.school.school_name_en || 'School'} System`;
  workbook.created = new Date();

  const primaryFill: ExcelJS.Fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FF1E40AF' },
  };

  // Helper to format table headers
  const formatHeader = (sheet: ExcelJS.Worksheet, headers: string[]) => {
    const row = sheet.getRow(1);
    row.values = headers;
    row.height = 24;
    row.eachCell((c) => {
      c.font = { name: 'Siemreap', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
      c.fill = primaryFill;
      c.alignment = { horizontal: 'center', vertical: 'middle' };
      c.border = {
        top: { style: 'thin', color: { argb: 'FFCBD5E1' } },
        bottom: { style: 'medium', color: { argb: 'FF1E3A8A' } },
        left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
        right: { style: 'thin', color: { argb: 'FFCBD5E1' } },
      };
    });
  };

  // Sheet 1: Teachers
  const wsTeachers = workbook.addWorksheet('គ្រូបង្រៀន');
  formatHeader(wsTeachers, ['ល.រ', 'គោត្តនាម-នាម', 'ឈ្មោះឡាតាំង', 'ភេទ', 'ថ្ងៃខែឆ្នាំកំណើត', 'លេខទូរស័ព្ទ', 'អ៊ីមែល', 'ក្របខណ្ឌរដ្ឋ', 'ឋានន្តរស័ក្ដិ', 'ថ្នាក់', 'តួនាទី']);
  data.teachers.forEach((t, i) => {
    wsTeachers.addRow([
      i + 1,
      t.full_name_kh || '',
      t.full_name_en || '',
      t.gender || '',
      t.dob || '',
      t.phone || '',
      t.email || '',
      t.framework_code || '',
      t.rank_level || '',
      t.salary_grade || '',
      t.role || 'teacher',
    ]);
  });
  wsTeachers.columns = [{ width: 8 }, { width: 22 }, { width: 18 }, { width: 10 }, { width: 14 }, { width: 16 }, { width: 26 }, { width: 26 }, { width: 24 }, { width: 12 }, { width: 14 }];

  // Sheet 2: Students
  const wsStudents = workbook.addWorksheet('សិស្សានុសិស្ស');
  formatHeader(wsStudents, ['ល.រ', 'អត្តលេខ', 'គោត្តនាម និងនាម', 'ឈ្មោះឡាតាំង', 'ភេទ', 'ថ្ងៃខែឆ្នាំកំណើត', 'ថ្នាក់', 'លេខទូរស័ព្ទ', 'ឈ្មោះឪពុក', 'ឈ្មោះម្តាយ', 'អាសយដ្ឋានបច្ចុប្បន្ន', 'ស្ថានភាព']);
  data.students.forEach((s, i) => {
    wsStudents.addRow([
      i + 1,
      s.student_code || '',
      s.name_kh || '',
      s.name_en || '',
      s.gender || '',
      s.dob || '',
      s.classes?.class_name || s.class_name || '',
      s.contact_number || '',
      s.father_name || '',
      s.mother_name || '',
      resolveAddress(s.current_address_code) || s.current_address_code || '',
      s.status === 'active' ? 'កំពុងរៀន' : s.status === 'dropped' ? 'ឈប់រៀន' : 'បញ្ចប់ការសិក្សា',
    ]);
  });
  wsStudents.columns = [{ width: 6 }, { width: 14 }, { width: 22 }, { width: 18 }, { width: 10 }, { width: 14 }, { width: 10 }, { width: 16 }, { width: 18 }, { width: 18 }, { width: 32 }, { width: 14 }];

  // Sheet 3: Classes
  const wsClasses = workbook.addWorksheet('ថ្នាក់រៀន');
  formatHeader(wsClasses, ['ល.រ', 'ឈ្មោះថ្នាក់', 'កម្រិតថ្នាក់', 'បន្ទប់រៀន', 'គ្រូបន្ទុកថ្នាក់']);
  data.classes.forEach((c, i) => {
    wsClasses.addRow([
      i + 1,
      c.class_name || '',
      c.grade_level ? `ថ្នាក់ទី ${c.grade_level}` : '',
      c.room_number || '',
      c.profiles?.full_name_kh || '',
    ]);
  });
  wsClasses.columns = [{ width: 8 }, { width: 16 }, { width: 16 }, { width: 16 }, { width: 24 }];

  // Sheet 4: School Info
  const wsSchool = workbook.addWorksheet('ព័ត៌មានគ្រឹះស្ថានសិក្សា');
  formatHeader(wsSchool, ['ប៉ារ៉ាម៉ែត្រ', 'តម្លៃ']);
  wsSchool.addRow(['ឈ្មោះគ្រឹះស្ថានសិក្សា (ខ្មែរ)', data.school.school_name_kh]);
  wsSchool.addRow(['ឈ្មោះឡាតាំង', data.school.school_name_en || '']);
  wsSchool.addRow(['កូដសាលា', data.school.school_code || '']);
  wsSchool.addRow(['ក្រសួង', data.school.ministry_line_kh || '']);
  wsSchool.addRow(['មន្ទីរអប់រំ', data.school.department_line_kh || '']);
  wsSchool.addRow(['ការិយាល័យអប់រំ', data.school.district_line_kh || '']);
  wsSchool.addRow(['នាយកសាលា', data.school.principal_name_kh || '']);
  wsSchool.addRow(['លេខទូរស័ព្ទ', data.school.phone_contact || '']);
  wsSchool.addRow(['អ៊ីមែល', data.school.email_contact || '']);
  wsSchool.addRow(['កាលបរិច្ឆេទបង្កើត Backup', new Date().toLocaleString('km-KH')]);
  wsSchool.columns = [{ width: 28 }, { width: 45 }];

  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `School_Full_Backup_${new Date().toISOString().slice(0, 10)}.xlsx`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/**
 * Ready-to-use Google Apps Script code that the user pastes into their Google Spreadsheet
 */
export const GOOGLE_APPS_SCRIPT_TEMPLATE = `// ====================================================================
// GOOGLE APPS SCRIPT FOR AUTOMATIC SCHOOL BACKUP
// Instructions:
// 1. Create a Google Spreadsheet (e.g. "School_Management_Backup").
// 2. Click Extensions -> Apps Script.
// 3. Delete any default code, paste this entire script, and click Save.
// 4. Click Deploy -> New deployment -> Select type: Web app.
// 5. Configuration:
//    - Description: "School Backup Receiver"
//    - Execute as: "Me"
//    - Who has access: "Anyone" (allows system to post data)
// 6. Click Deploy, Authorize access, and copy the Web App URL.
// 7. Paste that Web App URL into the School System Settings.
// ====================================================================

function doPost(e) {
  try {
    var contents = JSON.parse(e.postData.contents);
    var ss = SpreadsheetApp.getActiveSpreadsheet();

    // Loop through each sheet in payload and populate
    for (var sheetName in contents.sheets) {
      var rows = contents.sheets[sheetName];
      var sheet = ss.getSheetByName(sheetName);
      if (!sheet) {
        sheet = ss.insertSheet(sheetName);
      }
      sheet.clearContents();

      if (rows && rows.length > 0) {
        var numRows = rows.length;
        var numCols = rows[0].length;
        var range = sheet.getRange(1, 1, numRows, numCols);
        range.setValues(rows);

        // Header styling
        var headerRange = sheet.getRange(1, 1, 1, numCols);
        headerRange.setBackground("#1E40AF");
        headerRange.setFontColor("#FFFFFF");
        headerRange.setFontWeight("bold");
        headerRange.setHorizontalAlignment("center");
      }
    }

    return ContentService.createTextOutput(JSON.stringify({
      status: "success",
      message: "Backup updated successfully at " + new Date().toISOString()
    })).setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService.createTextOutput(JSON.stringify({
      status: "error",
      message: err.toString()
    })).setMimeType(ContentService.MimeType.JSON);
  }
}
`;
