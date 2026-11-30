import { supabase, isSupabaseConfigured } from '@/lib/supabase';
import { getSchoolSettings } from '@/services/schoolSettingsService';
import { kvGet, kvSet } from '@/lib/kvService';
import ExcelJS from 'exceljs';
import { CAMBODIAN_PROVINCES, resolveAddress } from '@/data/cambodianAddresses';
import { batchResolveAddresses } from '@/services/addressService';
import { formatDobDDMMYYYY } from '@/lib/khmerNumerals';

export const STORAGE_KEY_GSHEET_WEBHOOK = 'school_gsheet_webhook_url';
export const STORAGE_KEY_GSHEET_LAST_SYNC = 'school_gsheet_last_sync';
export const STORAGE_KEY_GSHEET_AUTOSYNC = 'school_gsheet_autosync';
const STORAGE_KEY_GSHEET_LAST_AUTO_DATE = 'school_gsheet_last_auto_date';
const STORAGE_KEY_GSHEET_ALL_ADDR_COUNT = 'school_gsheet_all_addr_count';
const STORAGE_KEY_GSHEET_ALL_ADDR_WEBHOOK = 'school_gsheet_all_addr_webhook';

export interface BackupResult {
  success: boolean;
  message: string;
  timestamp: string;
  stats?: {
    teachersCount: number;
    studentsCount: number;
    classesCount: number;
    subjectsCount: number;
    scoresCount?: number;
    attendanceCount?: number;
    addressesCount?: number;
    allAddressesCount?: number;
    allAddressesSkipped?: boolean;
    tablesCount?: number;
  };
}

export interface AddressRefRow {
  code: string;
  village: string;
  commune: string;
  district: string;
  province: string;
  fullAddress: string;
}

export interface AllAddressItem {
  code: string;
  type: string;
  name_kh: string;
  name_en?: string | null;
  parent_code?: string | null;
}

export function getGoogleSheetsWebhookUrl(): string {
  return kvGet<string>(STORAGE_KEY_GSHEET_WEBHOOK, '');
}

export async function saveGoogleSheetsWebhookUrl(url: string): Promise<void> {
  const prev = getGoogleSheetsWebhookUrl();
  const next = url.trim();
  if (prev !== next) {
    // New spreadsheet URL => reset cached All_Addresses sync state so it populates the new sheet
    localStorage.removeItem(STORAGE_KEY_GSHEET_ALL_ADDR_COUNT);
    localStorage.removeItem(STORAGE_KEY_GSHEET_ALL_ADDR_WEBHOOK);
  }
  await kvSet(STORAGE_KEY_GSHEET_WEBHOOK, next);
}

export function getGoogleSheetsLastSync(): string {
  return kvGet<string>(STORAGE_KEY_GSHEET_LAST_SYNC, 'មិនទាន់បានបម្រុងទុក');
}

export async function saveGoogleSheetsLastSync(timeStr: string): Promise<void> {
  await kvSet(STORAGE_KEY_GSHEET_LAST_SYNC, timeStr);
}

export function getGoogleSheetsAutoSync(): boolean {
  const val = kvGet<string | boolean>(STORAGE_KEY_GSHEET_AUTOSYNC, false);
  return val === true || val === 'true';
}

export async function setGoogleSheetsAutoSync(enabled: boolean): Promise<void> {
  await kvSet(STORAGE_KEY_GSHEET_AUTOSYNC, enabled ? 'true' : 'false');
}

export function resetAllAddressesSyncCache(): void {
  localStorage.removeItem(STORAGE_KEY_GSHEET_ALL_ADDR_COUNT);
  localStorage.removeItem(STORAGE_KEY_GSHEET_ALL_ADDR_WEBHOOK);
}

/**
 * Trigger an automatic daily backup silently when enabled and configured
 */
export async function runAutoBackupIfDue(): Promise<boolean> {
  try {
    if (!getGoogleSheetsAutoSync()) return false;
    const webhook = getGoogleSheetsWebhookUrl();
    if (!webhook) return false;

    const today = new Date().toISOString().slice(0, 10);
    const lastAutoDate = localStorage.getItem(STORAGE_KEY_GSHEET_LAST_AUTO_DATE);
    if (lastAutoDate === today) return false;

    await syncToGoogleSheets(webhook);
    localStorage.setItem(STORAGE_KEY_GSHEET_LAST_AUTO_DATE, today);
    return true;
  } catch (err) {
    console.warn('Auto backup skipped/failed:', err);
    return false;
  }
}

function safeData<T = any>(res: PromiseSettledResult<{ data: T[] | null; error: any }>): T[] {
  if (res.status === 'fulfilled' && res.value && !res.value.error && Array.isArray(res.value.data)) {
    return res.value.data;
  }
  return [];
}

/**
 * Fetch ALL rows of administrative_addresses only if the DB count changed since last sync
 */
async function fetchAllAddressesIfNeeded(
  webhookUrl: string,
  forceFetch = false
): Promise<{ totalCount: number; skipped: boolean; rows: AllAddressItem[] }> {
  if (!isSupabaseConfigured) {
    return { totalCount: 0, skipped: true, rows: [] };
  }

  try {
    const { count, error: countErr } = await supabase
      .from('administrative_addresses')
      .select('*', { count: 'exact', head: true });

    if (countErr || !count) {
      return { totalCount: 0, skipped: true, rows: [] };
    }

    const cachedCount = Number(localStorage.getItem(STORAGE_KEY_GSHEET_ALL_ADDR_COUNT) || '0');
    const cachedWebhook = localStorage.getItem(STORAGE_KEY_GSHEET_ALL_ADDR_WEBHOOK) || '';

    if (!forceFetch && webhookUrl && cachedCount === count && cachedWebhook === webhookUrl) {
      return { totalCount: count, skipped: true, rows: [] };
    }

    const allRows: AllAddressItem[] = [];
    const pageSize = 1000;
    for (let from = 0; from < count; from += pageSize) {
      const { data, error } = await supabase
        .from('administrative_addresses')
        .select('code, type, name_kh, name_en, parent_code')
        .order('code')
        .range(from, from + pageSize - 1);
      if (error || !data || data.length === 0) break;
      allRows.push(...(data as AllAddressItem[]));
    }

    return { totalCount: count, skipped: false, rows: allRows };
  } catch (err) {
    console.warn('Failed checking/fetching all administrative_addresses:', err);
    return { totalCount: 0, skipped: true, rows: [] };
  }
}

/**
 * Build a relational Cambodian Addresses Reference table for all codes used in Students & Teachers
 */
async function buildAddressesReference(students: any[], teachers: any[]): Promise<AddressRefRow[]> {
  const rawCodes = new Set<string>();
  for (const s of students) {
    if (s.current_address_code) rawCodes.add(String(s.current_address_code).trim());
    if (s.place_of_birth_code) rawCodes.add(String(s.place_of_birth_code).trim());
  }
  for (const t of teachers) {
    if (t.address_code) rawCodes.add(String(t.address_code).trim());
    if (t.current_address_code) rawCodes.add(String(t.current_address_code).trim());
    if (t.place_of_birth_code) rawCodes.add(String(t.place_of_birth_code).trim());
  }

  const codeList = Array.from(rawCodes).filter(Boolean);
  if (codeList.length === 0) return [];

  const resolvedMap = await batchResolveAddresses(codeList);

  const unitLookupCodes = new Set<string>();
  for (const c of codeList) {
    if (c.length >= 2) {
      unitLookupCodes.add(c.slice(0, 2));
      unitLookupCodes.add(String(parseInt(c.slice(0, 2), 10)));
    }
    if (c.length >= 4) unitLookupCodes.add(c.slice(0, 4));
    if (c.length >= 6) unitLookupCodes.add(c.slice(0, 6));
    if (c.length >= 8) unitLookupCodes.add(c.slice(0, 8));
  }

  const unitMap = new Map<string, string>();
  if (isSupabaseConfigured && unitLookupCodes.size > 0) {
    try {
      const allCodes = Array.from(unitLookupCodes);
      for (let i = 0; i < allCodes.length; i += 500) {
        const chunk = allCodes.slice(i, i + 500);
        const { data } = await supabase
          .from('administrative_addresses')
          .select('code, name_kh, type')
          .in('code', chunk);
        if (data) {
          for (const row of data) {
            unitMap.set(String(row.code), row.name_kh);
            if (row.type === 'province') {
              unitMap.set(String(row.code).padStart(2, '0'), row.name_kh);
            }
          }
        }
      }
    } catch (err) {
      console.warn('Could not fetch split address units:', err);
    }
  }

  return codeList.sort().map((code) => {
    const provCode = code.slice(0, 2);
    const distCode = code.length >= 4 ? code.slice(0, 4) : '';
    const commCode = code.length >= 6 ? code.slice(0, 6) : '';
    const villCode = code.length >= 8 ? code.slice(0, 8) : '';

    const staticProv = CAMBODIAN_PROVINCES.find(
      (p) => p.code === provCode || p.code === provCode.padStart(2, '0')
    );

    const province =
      unitMap.get(provCode) ||
      unitMap.get(String(parseInt(provCode, 10))) ||
      staticProv?.nameKh ||
      '';
    const district = distCode ? unitMap.get(distCode) || '' : '';
    const commune = commCode ? unitMap.get(commCode) || '' : '';
    const village = villCode ? unitMap.get(villCode) || '' : '';
    const fullAddress = resolvedMap[code] || resolveAddress(code) || code;

    return {
      code,
      village,
      commune,
      district,
      province,
      fullAddress,
    };
  });
}

/**
 * Gather full database state across all school tables for backup
 */
export async function gatherFullBackupData(options?: { webhookUrl?: string; forceAllAddresses?: boolean }) {
  const school = getSchoolSettings();

  let teachers: any[] = [];
  let students: any[] = [];
  let classes: any[] = [];
  let subjects: any[] = [];
  let subjectGradeConfigs: any[] = [];
  let assignments: any[] = [];
  let scores: any[] = [];
  let attendance: any[] = [];
  let academicYears: any[] = [];
  let academicTerms: any[] = [];
  let termMonths: any[] = [];
  let periods: any[] = [];
  let timetableEntries: any[] = [];
  let salaryPositions: any[] = [];
  let salaryHistory: any[] = [];
  let appKv: any[] = [];

  if (isSupabaseConfigured) {
    try {
      const results = await Promise.allSettled([
        supabase.from('profiles').select('*').order('full_name_kh'),
        supabase.from('students').select('*, classes(class_name, grade_level, academic_year_id)').order('student_code'),
        supabase.from('classes').select('*, profiles:homeroom_teacher_id(full_name_kh), academic_years(year_name)').order('class_name'),
        supabase.from('subjects').select('*').order('display_order'),
        supabase.from('subject_grade_configs').select('*'),
        supabase.from('teacher_assignments').select('*'),
        supabase.from('scores').select('*').order('updated_at', { ascending: false }).limit(15000),
        supabase.from('attendance').select('*').order('date', { ascending: false }).limit(15000),
        supabase.from('academic_years').select('*').order('year_name', { ascending: false }),
        supabase.from('academic_terms').select('*').order('start_date'),
        supabase.from('term_months').select('*').order('display_order'),
        supabase.from('periods').select('*').order('period_number'),
        supabase.from('timetable_entries').select('*'),
        supabase.from('salary_positions').select('*'),
        supabase.from('teacher_salary_history').select('*').order('created_at', { ascending: false }),
        supabase.from('app_kv').select('*').order('key'),
      ]);

      teachers = safeData(results[0]);
      students = safeData(results[1]);
      classes = safeData(results[2]);
      subjects = safeData(results[3]);
      subjectGradeConfigs = safeData(results[4]);
      assignments = safeData(results[5]);
      scores = safeData(results[6]);
      attendance = safeData(results[7]);
      academicYears = safeData(results[8]);
      academicTerms = safeData(results[9]);
      termMonths = safeData(results[10]);
      periods = safeData(results[11]);
      timetableEntries = safeData(results[12]);
      salaryPositions = safeData(results[13]);
      salaryHistory = safeData(results[14]);
      appKv = safeData(results[15]);
    } catch (err) {
      console.warn('Error fetching full backup data from Supabase:', err);
    }
  }

  const [addressesRef, allAddressesResult] = await Promise.all([
    buildAddressesReference(students, teachers),
    fetchAllAddressesIfNeeded(options?.webhookUrl || '', options?.forceAllAddresses),
  ]);

  return {
    school,
    teachers,
    students,
    classes,
    subjects,
    subjectGradeConfigs,
    assignments,
    scores,
    attendance,
    academicYears,
    academicTerms,
    termMonths,
    periods,
    timetableEntries,
    salaryPositions,
    salaryHistory,
    appKv,
    addressesRef,
    allAddressesResult,
  };
}

function mapStudentStatusKh(status: string | null | undefined): string {
  if (status === 'active') return 'កំពុងរៀន';
  if (status === 'dropped') return 'ឈប់រៀន';
  if (status === 'graduated') return 'បញ្ចប់ការសិក្សា';
  return status || 'កំពុងរៀន';
}

function mapStudentConditionKh(condition: string | null | undefined): string {
  switch (condition) {
    case 'promoted':
      return 'ឡើងថ្នាក់';
    case 'repeating':
      return 'ត្រួតថ្នាក់';
    case 'transfer_in':
      return 'ផ្ទេរចូល';
    case 'new':
      return 'សិស្សថ្មី';
    case 'dropped':
      return 'បោះបង់';
    default:
      return condition || 'ធម្មតា';
  }
}

function mapAttendanceStatusKh(status: string | null | undefined): string {
  switch (status) {
    case 'present':
      return 'មករៀន';
    case 'absent':
      return 'អវត្តមាន';
    case 'excused':
    case 'permission':
      return 'មានច្បាប់';
    case 'late':
      return 'មកយឺត';
    default:
      return status || '';
  }
}

function mapAddressTypeKh(type: string | null | undefined): string {
  switch (type) {
    case 'province':
      return 'ខេត្ត / រាជធានី';
    case 'district':
      return 'ស្រុក / ក្រុង / ខណ្ឌ';
    case 'commune':
      return 'ឃុំ / សង្កាត់';
    case 'village':
      return 'ភូមិ';
    default:
      return type || '';
  }
}

function mapDayKh(day: string | number | null | undefined): string {
  const map: Record<string, string> = {
    '1': 'ច័ន្ទ',
    '2': 'អង្គារ',
    '3': 'ពុធ',
    '4': 'ព្រហស្បតិ៍',
    '5': 'សុក្រ',
    '6': 'សៅរ៍',
    monday: 'ច័ន្ទ',
    tuesday: 'អង្គារ',
    wednesday: 'ពុធ',
    thursday: 'ព្រហស្បតិ៍',
    friday: 'សុក្រ',
    saturday: 'សៅរ៍',
  };
  return map[String(day || '').toLowerCase()] || String(day || '');
}

function formatPeriodLabel(per: any): string {
  if (!per) return '';
  const start = per.start_time ? String(per.start_time).slice(0, 5) : '';
  const end = per.end_time ? String(per.end_time).slice(0, 5) : '';
  return start && end ? `${start}-${end}` : per.name_kh || `ម៉ោងទី ${per.period_number || ''}`;
}

/**
 * Build all structured sheets with live cross-sheet formulas, printable Timetables, Transcript & Early Warning
 */
function buildRelationalSheets(data: Awaited<ReturnType<typeof gatherFullBackupData>>) {
  const studentById = new Map<string, any>();
  for (const s of data.students) studentById.set(String(s.id), s);

  const subjectById = new Map<string, any>();
  for (const sub of data.subjects) subjectById.set(String(sub.id), sub);

  const classById = new Map<string, any>();
  for (const c of data.classes) classById.set(String(c.id), c);

  const teacherById = new Map<string, any>();
  for (const t of data.teachers) teacherById.set(String(t.id), t);

  const monthById = new Map<string, any>();
  for (const m of data.termMonths) monthById.set(String(m.id), m);

  const yearById = new Map<string, any>();
  for (const y of data.academicYears) yearById.set(String(y.id), y);

  const periodById = new Map<string, any>();
  for (const p of data.periods) periodById.set(String(p.id), p);

  const currentYearObj = data.academicYears.find((y) => y.is_current) || data.academicYears[0];
  const defaultAcademicYear = currentYearObj?.year_name || 'ទាំងអស់ (All)';
  const academicYearOptions = [
    'ទាំងអស់ (All)',
    ...data.academicYears.map((y) => y.year_name).filter(Boolean),
  ];

  // Prioritize active academic year classes first so MATCH() on class_name resolves active year
  if (currentYearObj?.id) {
    data.classes.sort((a, b) => {
      const aCur = String(a.academic_year_id || '') === String(currentYearObj.id) ? 0 : 1;
      const bCur = String(b.academic_year_id || '') === String(currentYearObj.id) ? 0 : 1;
      if (aCur !== bCur) return aCur - bCur;
      return String(a.class_name || '').localeCompare(String(b.class_name || ''));
    });
  }

  const defaultClassName = data.classes[0]?.class_name || '';
  const defaultTeacherName = data.teachers[0]?.full_name_kh || '';
  const defaultStudentCode = data.students[0]?.student_code || '';
  const nowStr = new Date().toLocaleString('km-KH');

  // ------------------------------------------------------------------
  // 1. Dashboard (with Academic Year Dropdown Filter in Cell C3!)
  // ------------------------------------------------------------------
  const dashboardRows: (string | number)[][] = [
    ['ប្រព័ន្ធគ្រប់គ្រងសាលារៀន — ផ្ទាំងសង្ខេបទិន្នន័យស្វ័យប្រវត្តិ (School Mini-MIS Dashboard)', '', '', '', '', '', '', '', '', ''],
    ['គ្រឹះស្ថានសិក្សា៖', '=IFERROR(SchoolInfo!B2, "")', '', 'បម្រុងទុកចុងក្រោយ៖', '=IFERROR(SchoolInfo!B11, "")', '', 'កូដសាលា៖', '=IFERROR(SchoolInfo!B4, "")', '', ''],
    ['ជ្រើសរើសឆ្នាំសិក្សា (Filter)៖', defaultAcademicYear, '◀ ចុចជ្រើសឆ្នាំសិក្សា', '', 'សិស្សសរុបតាមឆ្នាំ៖', '=IF($B$3="ទាំងអស់ (All)", COUNTA(Students!B2:B5000), COUNTIF(Students!S2:S5000, $B$3))', 'ថ្នាក់តាមឆ្នាំ៖', '=IF($B$3="ទាំងអស់ (All)", COUNTA(Classes!B2:B500), COUNTIF(Classes!F2:F500, $B$3))', '', ''],
    ['', '', '', '', '', '', '', '', '', ''],
    ['១. សូចនាករសំខាន់ៗ (School Overview KPIs — គណនាស្វ័យប្រវត្តិតាមឆ្នាំសិក្សាដែលបានជ្រើស)', '', '', '', '', '', '', '', '', ''],
    ['បរិយាយទិន្នន័យ', 'ចំនួន / តម្លៃ', 'ឯកតា', 'សម្គាល់ / ទិន្នន័យបន្ថែម', 'តម្លៃបន្ថែម', 'ប្រភព (Sheet)', '', '', '', ''],
    ['សិស្សក្នុងបញ្ជី (តាមឆ្នាំសិក្សា)', '=IF($B$3="ទាំងអស់ (All)", COUNTA(Students!B2:B5000), COUNTIF(Students!S2:S5000, $B$3))', 'នាក់', 'សិស្សទាំងអស់ក្នុងឆ្នាំសិក្សា', '', 'Students', '', '', '', ''],
    ['សិស្សកំពុងសិក្សា (Active)', '=IF($B$3="ទាំងអស់ (All)", COUNTIF(Students!P2:P5000, "កំពុងរៀន"), COUNTIFS(Students!P2:P5000, "កំពុងរៀន", Students!S2:S5000, $B$3))', 'នាក់', 'សិស្សកំពុងរៀនបច្ចុប្បន្ន', '', 'Students', '', '', '', ''],
    ['សិស្សស្រីកំពុងសិក្សា', '=IF($B$3="ទាំងអស់ (All)", COUNTIFS(Students!E2:E5000, "ស្រី", Students!P2:P5000, "កំពុងរៀន"), COUNTIFS(Students!E2:E5000, "ស្រី", Students!P2:P5000, "កំពុងរៀន", Students!S2:S5000, $B$3))', 'នាក់', 'ភាគរយសិស្សស្រី៖', '=IFERROR(B9/B8, 0)', 'Students', '', '', '', ''],
    ['សិស្សត្រួតថ្នាក់ / បោះបង់', '=IF($B$3="ទាំងអស់ (All)", COUNTIF(Students!Q2:Q5000, "ត្រួតថ្នាក់"), COUNTIFS(Students!Q2:Q5000, "ត្រួតថ្នាក់", Students!S2:S5000, $B$3))', 'នាក់ (ត្រួត)', 'សិស្សឈប់រៀន៖', '=IF($B$3="ទាំងអស់ (All)", COUNTIF(Students!P2:P5000, "ឈប់រៀន"), COUNTIFS(Students!P2:P5000, "ឈប់រៀន", Students!S2:S5000, $B$3))', 'Students', '', '', '', ''],
    ['គ្រូបង្រៀន និងបុគ្គលិកសរុប', '=COUNTA(Teachers!C2:C1000)', 'នាក់', 'ថ្នាក់រៀនតាមឆ្នាំ៖', '=IF($B$3="ទាំងអស់ (All)", COUNTA(Classes!B2:B500), COUNTIF(Classes!F2:F500, $B$3))', 'Teachers/Classes', '', '', '', ''],
    ['កំណត់ត្រាពិន្ទុ / វត្តមាន', '=IF($B$3="ទាំងអស់ (All)", COUNTA(Scores!B2:B20000), COUNTIF(Scores!K2:K20000, $B$3))', 'ពិន្ទុ', 'កំណត់ត្រាវត្តមាន៖', '=IF($B$3="ទាំងអស់ (All)", COUNTA(Attendance!B2:B20000), COUNTIF(Attendance!H2:H20000, $B$3))', 'Scores/Attendance', '', '', '', ''],
    ['', '', '', '', '', '', '', '', '', ''],
    ['២. ស្ថិតិសិស្ស និងមធ្យមភាគពិន្ទុតាមថ្នាក់នីមួយៗ (Filter ស្វ័យប្រវត្តិតាមឆ្នាំសិក្សា $B$3)', '', '', '', '', '', '', '', '', ''],
    ['', 'សរុបរួមតាមឆ្នាំសិក្សា (TOTAL) ▶', '', '', '', '=SUM(F17:F66)', '=SUM(G17:G66)', '=SUM(H17:H66)', '=SUM(I17:I66)', '=IFERROR(AVERAGE(J17:J66), 0)'],
    ['ល.រ', 'ឈ្មោះថ្នាក់', 'កម្រិតថ្នាក់', 'បន្ទប់រៀន', 'គ្រូបន្ទុកថ្នាក់', 'សិស្សសកម្ម', 'សិស្សប្រុស', 'សិស្សស្រី', 'ត្រួតថ្នាក់', 'មធ្យមភាគ %'],
  ];

  // Row 17 spills Classes filtered by $B$3 across B17:E..., while Col A and Cols F:J calculate dynamically up to 50 classes (rows 17..66)
  for (let idx = 0; idx < 50; idx++) {
    const r = 17 + idx;
    const colB =
      idx === 0
        ? '=IFERROR(IF($B$3="ទាំងអស់ (All)", FILTER(Classes!B2:E500, Classes!B2:B500<>""), FILTER(Classes!B2:E500, Classes!F2:F500=$B$3)), "")'
        : '';
    dashboardRows.push([
      `=IF(B${r}="", "", ${idx + 1})`,
      colB,
      '',
      '',
      '',
      `=IF(B${r}="", "", IF($B$3="ទាំងអស់ (All)", COUNTIFS(Students!$G$2:$G$5000, B${r}, Students!$P$2:$P$5000, "កំពុងរៀន"), COUNTIFS(Students!$G$2:$G$5000, B${r}, Students!$P$2:$P$5000, "កំពុងរៀន", Students!$S$2:$S$5000, $B$3)))`,
      `=IF(B${r}="", "", IF($B$3="ទាំងអស់ (All)", COUNTIFS(Students!$G$2:$G$5000, B${r}, Students!$E$2:$E$5000, "ប្រុស", Students!$P$2:$P$5000, "កំពុងរៀន"), COUNTIFS(Students!$G$2:$G$5000, B${r}, Students!$E$2:$E$5000, "ប្រុស", Students!$P$2:$P$5000, "កំពុងរៀន", Students!$S$2:$S$5000, $B$3)))`,
      `=IF(B${r}="", "", IF($B$3="ទាំងអស់ (All)", COUNTIFS(Students!$G$2:$G$5000, B${r}, Students!$E$2:$E$5000, "ស្រី", Students!$P$2:$P$5000, "កំពុងរៀន"), COUNTIFS(Students!$G$2:$G$5000, B${r}, Students!$E$2:$E$5000, "ស្រី", Students!$P$2:$P$5000, "កំពុងរៀន", Students!$S$2:$S$5000, $B$3)))`,
      `=IF(B${r}="", "", IF($B$3="ទាំងអស់ (All)", COUNTIFS(Students!$G$2:$G$5000, B${r}, Students!$Q$2:$Q$5000, "ត្រួតថ្នាក់"), COUNTIFS(Students!$G$2:$G$5000, B${r}, Students!$Q$2:$Q$5000, "ត្រួតថ្នាក់", Students!$S$2:$S$5000, $B$3)))`,
      `=IF(B${r}="", "", IF($B$3="ទាំងអស់ (All)", IFERROR(AVERAGEIF(Scores!$D$2:$D$20000, B${r}, Scores!$I$2:$I$20000), 0), IFERROR(AVERAGEIFS(Scores!$I$2:$I$20000, Scores!$D$2:$D$20000, B${r}, Scores!$K$2:$K$20000, $B$3), 0)))`,
    ]);
  }

  // ------------------------------------------------------------------
  // 2. Class_Timetable (Printable Official Format with Class Filter!)
  // ------------------------------------------------------------------
  const activeYearPeriods = currentYearObj?.id
    ? data.periods.filter((p) => String(p.academic_year_id || '') === String(currentYearObj.id))
    : data.periods;
  const rawPeriods = activeYearPeriods.length > 0 ? activeYearPeriods : data.periods;

  // Deduplicate by time slot & sort chronologically by start_time
  const uniquePeriodMap = new Map<string, any>();
  for (const p of rawPeriods) {
    const label = formatPeriodLabel(p);
    if (label && !uniquePeriodMap.has(label)) {
      uniquePeriodMap.set(label, p);
    }
  }
  const sortedPeriods = Array.from(uniquePeriodMap.values()).sort((a, b) =>
    String(a.start_time || '').localeCompare(String(b.start_time || ''))
  );
  const morningPeriods = sortedPeriods.filter(
    (p) => p.session_type === 'morning' || String(p.start_time || '') < '12:00'
  );
  const afternoonPeriods = sortedPeriods.filter(
    (p) => p.session_type === 'afternoon' || String(p.start_time || '') >= '12:00'
  );
  const dayHeaders = ['ច័ន្ទ', 'អង្គារ', 'ពុធ', 'ព្រហស្បតិ៍', 'សុក្រ', 'សៅរ៍'];

  const buildTimetableGridRow = (p: any, mode: 'class' | 'teacher', rowNum: number) => {
    const label = formatPeriodLabel(p);
    const colLetters = ['B', 'C', 'D', 'E', 'F', 'G'];
    return [
      label,
      ...colLetters.map((colLet) =>
        mode === 'class'
          ? `=IFERROR(INDEX(FILTER(Timetable!$H$2:$H$5000, Timetable!$B$2:$B$5000=$B$4, Timetable!$C$2:$C$5000=${colLet}$7, Timetable!$D$2:$D$5000=$A${rowNum}, Timetable!$J$2:$J$5000=$F$4), 1), "")`
          : `=IFERROR(INDEX(FILTER(Timetable!$I$2:$I$5000, Timetable!$F$2:$F$5000=$B$4, Timetable!$C$2:$C$5000=${colLet}$7, Timetable!$D$2:$D$5000=$A${rowNum}, Timetable!$J$2:$J$5000=$F$5), 1), "")`
      ),
    ];
  };

  const classTimetableRows: (string | number)[][] = [
    [data.school.ministry_line_kh || 'ក្រសួងអប់រំ យុវជន និងកីឡា', '', '', '', '', '', ''],
    [data.school.school_name_kh || 'សាលារៀន', '', '', '', '', '', ''],
    ['កាលវិភាគបង្រៀនប្រចាំសប្តាហ៍ (តាមថ្នាក់រៀន — ទម្រង់ព្រីនផ្លូវការ)', '', '', '', '', '', ''],
    ['ជ្រើសរើសថ្នាក់រៀន៖', defaultClassName, 'គ្រូបន្ទុកថ្នាក់៖', '=IFERROR(INDEX(Classes!$E$2:$E$500, MATCH($B$4, Classes!$B$2:$B$500, 0)), "")', 'ឆ្នាំសិក្សា៖', '=IFERROR(INDEX(Classes!$F$2:$F$500, MATCH($B$4, Classes!$B$2:$B$500, 0)), "")', ''],
    ['បន្ទប់រៀន៖', '=IFERROR(INDEX(Classes!$D$2:$D$500, MATCH($B$4, Classes!$B$2:$B$500, 0)), "")', 'សិស្សសកម្ម៖', '=IFERROR(INDEX(Classes!$G$2:$G$500, MATCH($B$4, Classes!$B$2:$B$500, 0)), 0)', 'ម៉ោងសិក្សា/សប្តាហ៍៖', '=COUNTIFS(Timetable!$B$2:$B$5000, $B$4, Timetable!$J$2:$J$5000, $F$4)', 'ម៉ោង'],
    ['', '', '', '', '', '', ''],
    ['ម៉ោងសិក្សា', ...dayHeaders],
  ];

  let ctRow = 8;
  morningPeriods.forEach((p) => {
    classTimetableRows.push(buildTimetableGridRow(p, 'class', ctRow++));
  });
  if (morningPeriods.length > 0 && afternoonPeriods.length > 0) {
    classTimetableRows.push(['សម្រាកថ្ងៃត្រង់', 'សម្រាកថ្ងៃត្រង់', '', '', '', '', '']);
    ctRow++;
  }
  afternoonPeriods.forEach((p) => {
    classTimetableRows.push(buildTimetableGridRow(p, 'class', ctRow++));
  });
  classTimetableRows.push(['', '', '', '', '', '', '']);
  classTimetableRows.push(['', 'បានឃើញ និងឯកភាព', '', '', '', `នាយកសាលា៖ ${data.school.principal_name_kh || ''}`, '']);

  // ------------------------------------------------------------------
  // 3. Teacher_Timetable (Printable Official Format with Teacher Filter!)
  // ------------------------------------------------------------------
  const teacherTimetableRows: (string | number)[][] = [
    [data.school.ministry_line_kh || 'ក្រសួងអប់រំ យុវជន និងកីឡា', '', '', '', '', '', ''],
    [data.school.school_name_kh || 'សាលារៀន', '', '', '', '', '', ''],
    ['កាលវិភាគបង្រៀនប្រចាំសប្តាហ៍ (តាមគ្រូបង្រៀន — ទម្រង់ព្រីនផ្លូវការ)', '', '', '', '', '', ''],
    ['ជ្រើសរើសគ្រូបង្រៀន៖', defaultTeacherName, 'មុខវិជ្ជាឯកទេស៖', '=IFERROR(INDEX(Teachers!$L$2:$L$1000, MATCH($B$4, Teachers!$C$2:$C$1000, 0)), "")', 'លេខទូរស័ព្ទ៖', '=IFERROR(INDEX(Teachers!$G$2:$G$1000, MATCH($B$4, Teachers!$C$2:$C$1000, 0)), "")', ''],
    ['តួនាទី៖', '=IFERROR(INDEX(Teachers!$M$2:$M$1000, MATCH($B$4, Teachers!$C$2:$C$1000, 0)), "")', 'ម៉ោងបង្រៀនសរុប៖', '=COUNTIFS(Timetable!$F$2:$F$5000, $B$4, Timetable!$J$2:$J$5000, $F$5)', 'ឆ្នាំសិក្សា៖', defaultAcademicYear, ''],
    ['', '', '', '', '', '', ''],
    ['ម៉ោងសិក្សា', ...dayHeaders],
  ];

  let ttRow = 8;
  morningPeriods.forEach((p) => {
    teacherTimetableRows.push(buildTimetableGridRow(p, 'teacher', ttRow++));
  });
  if (morningPeriods.length > 0 && afternoonPeriods.length > 0) {
    teacherTimetableRows.push(['សម្រាកថ្ងៃត្រង់', 'សម្រាកថ្ងៃត្រង់', '', '', '', '', '']);
    ttRow++;
  }
  afternoonPeriods.forEach((p) => {
    teacherTimetableRows.push(buildTimetableGridRow(p, 'teacher', ttRow++));
  });
  teacherTimetableRows.push(['', '', '', '', '', '', '']);
  teacherTimetableRows.push(['', 'បានឃើញ និងឯកភាព', '', '', '', `នាយកសាលា៖ ${data.school.principal_name_kh || ''}`, '']);

  // ------------------------------------------------------------------
  // 4. Student_Transcript (Bonus: Live Student Report Card Viewer!)
  // ------------------------------------------------------------------
  const studentTranscriptRows: (string | number)[][] = [
    ['សលាកបត្រពិន្ទុ និងវត្តមានសិស្ស (Student Transcript Lookup)', '', '', '', '', ''],
    ['ជ្រើសរើសអត្តលេខសិស្ស៖', defaultStudentCode, 'ឈ្មោះសិស្ស៖', '=IFERROR(INDEX(Students!$C$2:$C$5000, MATCH($B$2, Students!$B$2:$B$5000, 0)), "")', 'ថ្នាក់៖', '=IFERROR(INDEX(Students!$G$2:$G$5000, MATCH($B$2, Students!$B$2:$B$5000, 0)), "")'],
    ['ភេទ៖', '=IFERROR(INDEX(Students!$E$2:$E$5000, MATCH($B$2, Students!$B$2:$B$5000, 0)), "")', 'ថ្ងៃខែឆ្នាំកំណើត៖', '=IFERROR(INDEX(Students!$F$2:$F$5000, MATCH($B$2, Students!$B$2:$B$5000, 0)), "")', 'គ្រូបន្ទុកថ្នាក់៖', '=IFERROR(INDEX(Students!$H$2:$H$5000, MATCH($B$2, Students!$B$2:$B$5000, 0)), "")'],
    ['អាសយដ្ឋានបច្ចុប្បន្ន៖', '=IFERROR(INDEX(Students!$M$2:$M$5000, MATCH($B$2, Students!$B$2:$B$5000, 0)), "")', '', 'មធ្យមភាគ % សរុប៖', '=IFERROR(AVERAGEIF(Scores!$B$2:$B$20000, $B$2, Scores!$I$2:$I$20000), 0)', ''],
    ['វត្តមាន៖ មករៀន', '=COUNTIFS(Attendance!$C$2:$C$20000, $B$2, Attendance!$F$2:$F$20000, "មករៀន")', 'អវត្តមាន៖', '=COUNTIFS(Attendance!$C$2:$C$20000, $B$2, Attendance!$F$2:$F$20000, "អវត្តមាន")', 'មានច្បាប់៖', '=COUNTIFS(Attendance!$C$2:$C$20000, $B$2, Attendance!$F$2:$F$20000, "មានច្បាប់")'],
    ['', '', '', '', '', ''],
    ['ខែ / ឆមាស', 'មុខវិជ្ជា', 'ពិន្ទុទទួលបាន', 'ពិន្ទុអតិបរមា', 'ភាគរយ %', 'និទ្ទេស'],
    ['=IFERROR(FILTER(Scores!E2:J20000, Scores!B2:B20000=$B$2), "មិនទាន់មានទិន្នន័យពិន្ទុ")', '', '', '', '', ''],
  ];

  // ------------------------------------------------------------------
  // 5. Students (including Academic Year Col S for Dashboard Filter!)
  // ------------------------------------------------------------------
  const studentsRows: (string | number)[][] = [
    [
      'ល.រ',
      'អត្តលេខសិស្ស',
      'គោត្តនាម និងនាម',
      'ឈ្មោះឡាតាំង',
      'ភេទ',
      'ថ្ងៃខែឆ្នាំកំណើត',
      'ថ្នាក់',
      'គ្រូបន្ទុកថ្នាក់ (Reference)',
      'លេខទូរស័ព្ទ',
      'ឈ្មោះឪពុក',
      'ឈ្មោះម្តាយ',
      'កូដអាសយដ្ឋានបច្ចុប្បន្ន',
      'អាសយដ្ឋានបច្ចុប្បន្ន (Reference)',
      'កូដទីកន្លែងកំណើត',
      'ទីកន្លែងកំណើត (Reference)',
      'ស្ថានភាព',
      'លក្ខខណ្ឌសិស្ស',
      'ID',
      'ឆ្នាំសិក្សា',
    ],
    ...data.students.map((s, idx) => {
      const r = idx + 2;
      const clsObj = classById.get(String(s.class_id || ''));
      const yrObj = yearById.get(String(s.academic_year_id || s.classes?.academic_year_id || clsObj?.academic_year_id || ''));
      const yearName = yrObj?.year_name || clsObj?.academic_years?.year_name || currentYearObj?.year_name || '';
      return [
        idx + 1,
        s.student_code || '',
        s.name_kh || '',
        s.name_en || '',
        s.gender || '',
        formatDobDDMMYYYY(s.dob, ''),
        s.classes?.class_name || s.class_name || clsObj?.class_name || '',
        `=IF(G${r}="", "", IFERROR(INDEX(Classes!$E$2:$E$500, MATCH(G${r}, Classes!$B$2:$B$500, 0)), ""))`,
        s.contact_number || '',
        s.father_name || '',
        s.mother_name || '',
        s.current_address_code || '',
        `=IF(L${r}="", "", IFERROR(INDEX(Addresses_Ref!$F$2:$F$5000, MATCH(L${r}, Addresses_Ref!$A$2:$A$5000, 0)), L${r}))`,
        s.place_of_birth_code || '',
        `=IF(N${r}="", "", IFERROR(INDEX(Addresses_Ref!$F$2:$F$5000, MATCH(N${r}, Addresses_Ref!$A$2:$A$5000, 0)), N${r}))`,
        mapStudentStatusKh(s.status),
        mapStudentConditionKh(s.student_condition),
        s.id || '',
        yearName,
      ];
    }),
  ];

  // ------------------------------------------------------------------
  // 6. Scores
  // ------------------------------------------------------------------
  const scoresRows: (string | number)[][] = [
    [
      'ល.រ',
      'អត្តលេខសិស្ស',
      'ឈ្មោះសិស្ស (Reference)',
      'ថ្នាក់ (Reference)',
      'ខែ / ឆមាស',
      'មុខវិជ្ជា',
      'ពិន្ទុទទួលបាន',
      'ពិន្ទុអតិបរមា (Reference)',
      'ភាគរយ %',
      'និទ្ទេស',
      'ឆ្នាំសិក្សា',
      'កាលបរិច្ឆេទកែប្រែ',
    ],
    ...data.scores.map((sc, idx) => {
      const r = idx + 2;
      const stu = studentById.get(String(sc.student_id));
      const sub = subjectById.get(String(sc.subject_id));
      const mon = monthById.get(String(sc.month_id || sc.term_month_id || ''));
      const yr = yearById.get(String(sc.academic_year_id || stu?.academic_year_id || ''));
      const scoreVal = sc.score_value !== null && sc.score_value !== undefined
        ? Number(sc.score_value)
        : (sc.score !== null && sc.score !== undefined ? Number(sc.score) : '');
      return [
        idx + 1,
        stu?.student_code || sc.student_code || sc.student_id || '',
        `=IF(B${r}="", "", IFERROR(INDEX(Students!$C$2:$C$5000, MATCH(B${r}, Students!$B$2:$B$5000, 0)), ""))`,
        `=IF(B${r}="", "", IFERROR(INDEX(Students!$G$2:$G$5000, MATCH(B${r}, Students!$B$2:$B$5000, 0)), ""))`,
        mon?.month_name_kh || mon?.name || sc.month_name || sc.term_month_id || '',
        sub?.subject_name || sub?.name || sc.subject_name_kh || sc.subject_id || '',
        scoreVal,
        `=IF(F${r}="", 100, IFERROR(INDEX(Subjects!$E$2:$E$200, MATCH(F${r}, Subjects!$C$2:$C$200, 0)), 100))`,
        `=IF(G${r}="", "", IFERROR(G${r}/H${r}, 0))`,
        `=IF(G${r}="", "", IF(I${r}>=0.9, "A", IF(I${r}>=0.8, "B", IF(I${r}>=0.7, "C", IF(I${r}>=0.6, "D", IF(I${r}>=0.5, "E", "F"))))))`,
        yr?.year_name || currentYearObj?.year_name || '',
        sc.updated_at || '',
      ];
    }),
  ];

  // ------------------------------------------------------------------
  // 7. Attendance (with Academic Year Col H formula from Students)
  // ------------------------------------------------------------------
  const attendanceRows: (string | number)[][] = [
    [
      'ល.រ',
      'កាលបរិច្ឆេទ',
      'អត្តលេខសិស្ស',
      'ឈ្មោះសិស្ស (Reference)',
      'ថ្នាក់ (Reference)',
      'ស្ថានភាពវត្តមាន',
      'កំណត់សម្គាល់',
      'ឆ្នាំសិក្សា (Reference)',
    ],
    ...data.attendance.map((att, idx) => {
      const r = idx + 2;
      const stu = studentById.get(String(att.student_id));
      return [
        idx + 1,
        att.date || '',
        stu?.student_code || att.student_id || '',
        `=IF(C${r}="", "", IFERROR(INDEX(Students!$C$2:$C$5000, MATCH(C${r}, Students!$B$2:$B$5000, 0)), ""))`,
        `=IF(C${r}="", "", IFERROR(INDEX(Students!$G$2:$G$5000, MATCH(C${r}, Students!$B$2:$B$5000, 0)), ""))`,
        mapAttendanceStatusKh(att.status),
        att.note || att.reason || '',
        `=IF(C${r}="", "", IFERROR(INDEX(Students!$S$2:$S$5000, MATCH(C${r}, Students!$B$2:$B$5000, 0)), ""))`,
      ];
    }),
  ];

  // ------------------------------------------------------------------
  // 8. Early_Warning (Bonus: At-Risk Students computed automatically!)
  // ------------------------------------------------------------------
  const studentAbsenceMap = new Map<string, number>();
  for (const att of data.attendance) {
    if (att.status === 'absent') {
      const sid = String(att.student_id);
      studentAbsenceMap.set(sid, (studentAbsenceMap.get(sid) || 0) + 1);
    }
  }
  const studentScoreStats = new Map<string, { sumPct: number; count: number }>();
  for (const sc of data.scores) {
    if (sc.score === null || sc.score === undefined) continue;
    const sub = subjectById.get(String(sc.subject_id));
    const maxScore = Number(sub?.max_score || 100) || 100;
    const pct = Number(sc.score) / maxScore;
    const sid = String(sc.student_id);
    const cur = studentScoreStats.get(sid) || { sumPct: 0, count: 0 };
    cur.sumPct += pct;
    cur.count += 1;
    studentScoreStats.set(sid, cur);
  }

  const earlyWarningRows: (string | number)[][] = [
    ['ល.រ', 'អត្តលេខសិស្ស', 'ឈ្មោះសិស្ស', 'ថ្នាក់', 'ចំនួនអវត្តមាន (ថ្ងៃ)', 'មធ្យមភាគពិន្ទុ %', 'កម្រិតហានិភ័យ', 'មូលហេតុព្រមាន'],
  ];
  let ewIdx = 1;
  for (const s of data.students) {
    if (s.status !== 'active') continue;
    const sid = String(s.id);
    const absences = studentAbsenceMap.get(sid) || 0;
    const scStat = studentScoreStats.get(sid);
    const avgPct = scStat && scStat.count > 0 ? scStat.sumPct / scStat.count : null;
    const lowScore = avgPct !== null && avgPct < 0.5;
    const highAbsence = absences >= 3;
    if (lowScore || highAbsence) {
      const reasons: string[] = [];
      if (lowScore) reasons.push('ពិន្ទុមធ្យមក្រោម ៥០%');
      if (highAbsence) reasons.push(`អវត្តមាន ${absences} ថ្ងៃ`);
      earlyWarningRows.push([
        ewIdx++,
        s.student_code || '',
        s.name_kh || '',
        s.classes?.class_name || s.class_name || '',
        absences,
        avgPct !== null ? Number(avgPct.toFixed(4)) : '',
        lowScore && highAbsence ? 'ខ្ពស់ (High)' : 'មធ្យម (Medium)',
        reasons.join(' + '),
      ]);
    }
  }

  // ------------------------------------------------------------------
  // 9. Classes
  // ------------------------------------------------------------------
  const classesRows: (string | number)[][] = [
    ['ល.រ', 'ឈ្មោះថ្នាក់', 'កម្រិតថ្នាក់', 'បន្ទប់រៀន', 'គ្រូបន្ទុកថ្នាក់', 'ឆ្នាំសិក្សា', 'ចំនួនសិស្សសកម្ម (Formula)', 'ID'],
    ...data.classes.map((c, idx) => {
      const r = idx + 2;
      return [
        idx + 1,
        c.class_name || '',
        c.grade_level ? `ថ្នាក់ទី ${c.grade_level}` : '',
        c.room_number || '',
        c.profiles?.full_name_kh || '',
        c.academic_years?.year_name || '',
        `=IF(B${r}="", 0, COUNTIFS(Students!$G$2:$G$5000, B${r}, Students!$P$2:$P$5000, "កំពុងរៀន"))`,
        c.id || '',
      ];
    }),
  ];

  // ------------------------------------------------------------------
  // 10. Teachers
  // ------------------------------------------------------------------
  const teachersRows: (string | number)[][] = [
    ['ល.រ', 'អត្តលេខ/ID', 'គោត្តនាម និងនាម', 'ឈ្មោះឡាតាំង', 'ភេទ', 'ថ្ងៃខែឆ្នាំកំណើត', 'លេខទូរស័ព្ទ', 'អ៊ីមែល', 'ក្របខណ្ឌរដ្ឋ', 'ឋានន្តរស័ក្ដិ', 'កាំប្រាក់', 'មុខវិជ្ជាឯកទេស', 'តួនាទី', 'ប្រាក់បៀវត្សរ៍'],
    ...data.teachers.map((t, idx) => {
      const spec1 = t.specialist_1_subject_id ? subjectById.get(String(t.specialist_1_subject_id))?.subject_name : '';
      const spec2 = t.specialist_2_subject_id ? subjectById.get(String(t.specialist_2_subject_id))?.subject_name : '';
      const specialtyText = [spec1, spec2].filter(Boolean).join(', ') || t.specialty || '';
      return [
        idx + 1,
        t.civil_servant_id || t.employee_code || t.id || '',
        t.full_name_kh || '',
        t.full_name_en || '',
        t.gender || '',
        formatDobDDMMYYYY(t.dob, ''),
        t.phone || '',
        t.email || '',
        t.framework_code || '',
        t.rank_level || '',
        t.salary_grade || '',
        specialtyText,
        t.role || 'teacher',
        t.base_salary || '',
      ];
    }),
  ];

  // ------------------------------------------------------------------
  // 11. Subjects
  // ------------------------------------------------------------------
  const subjectsRows: (string | number)[][] = [
    ['ល.រ', 'កូដមុខវិជ្ជា', 'ឈ្មោះមុខវិជ្ជា (ខ្មែរ)', 'ឈ្មោះឡាតាំង', 'ពិន្ទុអតិបរមា', 'លំដាប់បង្ហាញ', 'ID'],
    ...data.subjects.map((sub, idx) => [
      idx + 1,
      sub.code || sub.subject_code || '',
      sub.subject_name || sub.subject_name_kh || sub.name || '',
      sub.subject_name_en || sub.name_en || '',
      sub.max_score || 100,
      sub.display_order || idx + 1,
      sub.id || '',
    ]),
  ];

  // ------------------------------------------------------------------
  // 12. Assignments
  // ------------------------------------------------------------------
  const assignmentsRows: (string | number)[][] = [
    ['ល.រ', 'គ្រូបង្រៀន', 'ថ្នាក់', 'មុខវិជ្ជា', 'ឆ្នាំសិក្សា'],
    ...data.assignments.map((a, idx) => {
      const cls = classById.get(String(a.class_id));
      const yr = yearById.get(String(a.academic_year_id || cls?.academic_year_id || ''));
      const sub = subjectById.get(String(a.subject_id));
      return [
        idx + 1,
        teacherById.get(String(a.teacher_id))?.full_name_kh || a.teacher_id || '',
        cls?.class_name || a.class_id || '',
        sub?.subject_name || sub?.subject_name_kh || a.subject_id || '',
        yr?.year_name || cls?.academic_years?.year_name || a.academic_year_id || '',
      ];
    }),
  ];

  // ------------------------------------------------------------------
  // 13. Timetable (Raw data + formatted labels for Class_Timetable & Teacher_Timetable)
  // ------------------------------------------------------------------
  const timetableRows: (string | number)[][] = [
    ['ល.រ', 'ថ្នាក់', 'ថ្ងៃ', 'ម៉ោងសិក្សា', 'មុខវិជ្ជា', 'គ្រូបង្រៀន', 'បន្ទប់', 'ទម្រង់ថ្នាក់ (Class Cell)', 'ទម្រង់គ្រូ (Teacher Cell)', 'ឆ្នាំសិក្សា'],
    ...data.timetableEntries.map((tt, idx) => {
      const cls = classById.get(String(tt.class_id));
      const sub = subjectById.get(String(tt.subject_id));
      const tch = teacherById.get(String(tt.teacher_id));
      const per = periodById.get(String(tt.period_id));
      const yr = yearById.get(String(tt.academic_year_id || cls?.academic_year_id || ''));
      const periodLabel = formatPeriodLabel(per) || tt.period_id || '';
      const className = cls?.class_name || tt.class_id || '';
      const subjectName = sub?.subject_name || sub?.subject_name_kh || sub?.name || tt.subject_id || '';
      const teacherName = tch?.full_name_kh || tt.teacher_id || '';
      return [
        idx + 1,
        className,
        mapDayKh(tt.day_of_week),
        periodLabel,
        subjectName,
        teacherName,
        tt.room || cls?.room_number || '',
        `${subjectName}\n(${teacherName})`,
        `ថ្នាក់ ${className}\n(${subjectName})`,
        yr?.year_name || cls?.academic_years?.year_name || currentYearObj?.year_name || '',
      ];
    }),
  ];

  // ------------------------------------------------------------------
  // 14. AcademicYears
  // ------------------------------------------------------------------
  const academicRows: (string | number)[][] = [
    ['ល.រ', 'ប្រភេទ', 'ឈ្មោះ', 'កាលបរិច្ឆេទចាប់ផ្តើម', 'កាលបរិច្ឆេទបញ្ចប់', 'ស្ថានភាពបច្ចុប្បន្ន', 'ID'],
  ];
  let acIdx = 1;
  data.academicYears.forEach((y) => {
    academicRows.push([
      acIdx++,
      'ឆ្នាំសិក្សា',
      y.year_name || '',
      y.start_date || '',
      y.end_date || '',
      y.is_current ? 'កំពុងដំណើរការ' : 'ប្រវត្តិ',
      y.id || '',
    ]);
  });
  data.academicTerms.forEach((t) => {
    academicRows.push([
      acIdx++,
      'ឆមាស',
      t.term_name_kh || t.name || '',
      t.start_date || '',
      t.end_date || '',
      '',
      t.id || '',
    ]);
  });
  data.termMonths.forEach((m) => {
    academicRows.push([
      acIdx++,
      'ខែសិក្សា',
      m.month_name_kh || '',
      m.start_date || '',
      m.end_date || '',
      m.is_locked ? 'បានចាក់សោ' : 'បើក',
      m.id || '',
    ]);
  });

  // ------------------------------------------------------------------
  // 15. Addresses_Ref (Active used addresses for instant Student lookups)
  // ------------------------------------------------------------------
  const addressesRefRows: (string | number)[][] = [
    ['កូដអាសយដ្ឋាន', 'ភូមិ (Village)', 'ឃុំ/សង្កាត់ (Commune)', 'ស្រុក/ក្រុង/ខណ្ឌ (District)', 'ខេត្ត/រាជធានី (Province)', 'អាសយដ្ឋានពេញ (Full Address)'],
    ...data.addressesRef.map((a) => [
      a.code,
      a.village,
      a.commune,
      a.district,
      a.province,
      a.fullAddress,
    ]),
  ];

  // ------------------------------------------------------------------
  // 16. All_Addresses (Complete Cambodian Address Database — skipped if count unchanged!)
  // ------------------------------------------------------------------
  const allAddressesRows: (string | number)[][] | null =
    !data.allAddressesResult.skipped && data.allAddressesResult.rows.length > 0
      ? [
          ['កូដ (Code)', 'ប្រភេទ (Type)', 'ឈ្មោះខ្មែរ (Name KH)', 'ឈ្មោះឡាតាំង (Name EN)', 'កូដមេ (Parent Code)'],
          ...data.allAddressesResult.rows.map((a) => [
            a.code || '',
            mapAddressTypeKh(a.type),
            a.name_kh || '',
            a.name_en || '',
            a.parent_code || '',
          ]),
        ]
      : null;

  // ------------------------------------------------------------------
  // 17. SystemKV
  // ------------------------------------------------------------------
  const systemKvRows: (string | number)[][] = [
    ['Key', 'កាលបរិច្ឆេទកែប្រែ', 'ទិន្នន័យ (JSON)'],
    ...data.appKv.map((kv) => [
      kv.key || '',
      kv.updated_at || '',
      typeof kv.value === 'string' ? kv.value : JSON.stringify(kv.value ?? ''),
    ]),
  ];

  // ------------------------------------------------------------------
  // 18. SchoolInfo
  // ------------------------------------------------------------------
  const schoolInfoRows: (string | number)[][] = [
    ['ប៉ារ៉ាម៉ែត្រ (Setting)', 'តម្លៃ (Value)'],
    ['ឈ្មោះគ្រឹះស្ថានសិក្សា', data.school.school_name_kh || ''],
    ['ឈ្មោះឡាតាំង', data.school.school_name_en || ''],
    ['កូដសាលា', data.school.school_code || ''],
    ['ក្រសួង (ជួរទី ១)', data.school.ministry_line_kh || ''],
    ['មន្ទីរអប់រំ (ជួរទី ២)', data.school.department_line_kh || ''],
    ['ការិយាល័យអប់រំ (ជួរទី ៣)', data.school.district_line_kh || ''],
    ['នាយកសាលា', data.school.principal_name_kh || ''],
    ['លេខទូរស័ព្ទ', data.school.phone_contact || ''],
    ['អ៊ីមែលសាលា', data.school.email_contact || ''],
    ['កាលបរិច្ឆេទបម្រុងទុកចុងក្រោយ', nowStr],
    ['សិស្សសរុប / គ្រូសរុប / ថ្នាក់សរុប', `${data.students.length} នាក់ / ${data.teachers.length} នាក់ / ${data.classes.length} ថ្នាក់`],
    ['កំណត់ត្រាពិន្ទុ / វត្តមាន / អាសយដ្ឋានសរុប', `${data.scores.length} / ${data.attendance.length} / ${data.allAddressesResult.totalCount}`],
  ];

  const sheets: Record<string, (string | number)[][]> = {
    Dashboard: dashboardRows,
    Class_Timetable: classTimetableRows,
    Teacher_Timetable: teacherTimetableRows,
    Student_Transcript: studentTranscriptRows,
    Early_Warning: earlyWarningRows,
    Students: studentsRows,
    Scores: scoresRows,
    Attendance: attendanceRows,
    Classes: classesRows,
    Teachers: teachersRows,
    Subjects: subjectsRows,
    Assignments: assignmentsRows,
    Timetable: timetableRows,
    AcademicYears: academicRows,
    Addresses_Ref: addressesRefRows,
    ...(allAddressesRows ? { All_Addresses: allAddressesRows } : {}),
    SystemKV: systemKvRows,
    SchoolInfo: schoolInfoRows,
  };

  const sheetOrder = [
    'Dashboard',
    'Class_Timetable',
    'Teacher_Timetable',
    'Student_Transcript',
    'Early_Warning',
    'Students',
    'Scores',
    'Attendance',
    'Classes',
    'Teachers',
    'Subjects',
    'Assignments',
    'Timetable',
    'AcademicYears',
    'Addresses_Ref',
    'All_Addresses',
    'SystemKV',
    'SchoolInfo',
  ];

  return {
    nowStr,
    sheets,
    sheetOrder,
    academicYearOptions,
  };
}

/**
 * 1. Sync live database data to Google Spreadsheet via Google Apps Script Webhook
 */
export async function syncToGoogleSheets(
  webhookUrlInput?: string,
  options?: { forceAllAddresses?: boolean }
): Promise<BackupResult> {
  const webhookUrl = (webhookUrlInput || getGoogleSheetsWebhookUrl()).trim();
  if (!webhookUrl) {
    throw new Error('សូមបញ្ចូល Google Apps Script Webhook URL មុនពេលធ្វើសមកាលកម្ម');
  }

  const data = await gatherFullBackupData({
    webhookUrl,
    forceAllAddresses: options?.forceAllAddresses,
  });
  const { sheets, sheetOrder, academicYearOptions } = buildRelationalSheets(data);

  const payload = {
    action: 'backup_all_v3',
    schoolName: data.school.school_name_kh || '',
    timestamp: new Date().toLocaleString('km-KH'),
    sheetOrder,
    academicYearOptions,
    allAddressesCount: data.allAddressesResult.totalCount,
    skipAllAddressesIfSameCount: data.allAddressesResult.skipped,
    sheets,
  };

  try {
    await fetch(webhookUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'text/plain;charset=utf-8',
      },
      body: JSON.stringify(payload),
      mode: 'no-cors',
    });

    if (data.allAddressesResult.totalCount > 0) {
      localStorage.setItem(
        STORAGE_KEY_GSHEET_ALL_ADDR_COUNT,
        String(data.allAddressesResult.totalCount)
      );
      localStorage.setItem(STORAGE_KEY_GSHEET_ALL_ADDR_WEBHOOK, webhookUrl);
    }

    const nowStr = `ថ្ងៃនេះ ម៉ោង ${new Date().toLocaleTimeString('km-KH', { hour: '2-digit', minute: '2-digit' })}`;
    await saveGoogleSheetsLastSync(nowStr);

    const addrNote = data.allAddressesResult.skipped
      ? ` (រំលងការទាញ All_Addresses ព្រោះមានគ្រប់ ${data.allAddressesResult.totalCount} ជួរដដែល)`
      : data.allAddressesResult.totalCount > 0
      ? ` (បានបញ្ចូលអាសយដ្ឋានពេញ ${data.allAddressesResult.totalCount} ជួរ)`
      : '';

    return {
      success: true,
      message: `បានបម្រុងទុកទិន្នន័យទាំង ${sheetOrder.length} តារាងទៅកាន់ Google Sheets ដោយជោគជ័យ!${addrNote}`,
      timestamp: nowStr,
      stats: {
        teachersCount: data.teachers.length,
        studentsCount: data.students.length,
        classesCount: data.classes.length,
        subjectsCount: data.subjects.length,
        scoresCount: data.scores.length,
        attendanceCount: data.attendance.length,
        addressesCount: data.addressesRef.length,
        allAddressesCount: data.allAddressesResult.totalCount,
        allAddressesSkipped: data.allAddressesResult.skipped,
        tablesCount: sheetOrder.length,
      },
    };
  } catch (err: any) {
    console.error('Failed to sync to Google Sheets:', err);
    throw new Error(err?.message || 'បរាជ័យក្នុងការតភ្ជាប់ទៅ Google Sheets Webhook');
  }
}

/**
 * 2. Download full offline backup as a multi-tab relational Excel spreadsheet
 */
export async function downloadFullOfflineBackupExcel() {
  const data = await gatherFullBackupData({ forceAllAddresses: true });
  const { sheets } = buildRelationalSheets(data);
  const workbook = new ExcelJS.Workbook();
  workbook.creator = `${data.school.school_name_en || 'School'} System`;
  workbook.created = new Date();

  const primaryFill: ExcelJS.Fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FF1E3A8A' },
  };
  const dashboardFill: ExcelJS.Fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FF059669' },
  };

  for (const [key, rows] of Object.entries(sheets)) {
    const ws = workbook.addWorksheet(key);
    if (!rows || rows.length === 0) continue;

    rows.forEach((rowVals, rowIndex) => {
      const excelRowVals = rowVals.map((cell) => {
        if (typeof cell === 'string' && cell.startsWith('=')) {
          return { formula: cell.slice(1) };
        }
        return cell;
      });
      const r = ws.addRow(excelRowVals);

      if (rowIndex === 0) {
        r.height = 26;
        r.eachCell((c) => {
          c.font = { name: 'Siemreap', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
          c.fill = key === 'Dashboard' ? dashboardFill : primaryFill;
          c.alignment = { horizontal: 'center', vertical: 'middle' };
        });
      } else {
        r.eachCell((c) => {
          c.font = { name: 'Siemreap', size: 10 };
          c.alignment = { vertical: 'middle' };
        });
      }
    });

    if (
      key !== 'Dashboard' &&
      key !== 'Class_Timetable' &&
      key !== 'Teacher_Timetable' &&
      key !== 'Student_Transcript'
    ) {
      ws.views = [{ state: 'frozen', ySplit: 1 }];
    }

    const colCount = rows[0]?.length || 1;
    ws.columns = Array.from({ length: colCount }, (_, colIdx) => {
      let maxLen = 12;
      for (let r = 0; r < Math.min(rows.length, 40); r++) {
        const val = rows[r]?.[colIdx];
        if (val !== undefined && val !== null && !(typeof val === 'string' && val.startsWith('='))) {
          maxLen = Math.max(maxLen, String(val).length + 4);
        }
      }
      return { width: Math.min(Math.max(maxLen, 12), 42) };
    });
  }

  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `School_Full_Relational_Backup_${new Date().toISOString().slice(0, 10)}.xlsx`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/**
 * Ready-to-use Google Apps Script code (V3: Academic Year Filter + Printable Timetables + Transcript + Smart All_Addresses Skip)
 */
export const GOOGLE_APPS_SCRIPT_TEMPLATE = `// ====================================================================
// GOOGLE APPS SCRIPT FOR AUTOMATIC SCHOOL BACKUP (V3 - FULL MINI-MIS)
// Instructions:
// 1. Open your Google Spreadsheet -> Extensions -> Apps Script.
// 2. Replace ALL existing code with this script and click Save.
// 3. Click Deploy -> Manage deployments -> Edit (or New deployment) -> Web app.
//    - Execute as: "Me"
//    - Who has access: "Anyone"
// 4. Deploy and copy the Web App URL into School System Settings.
// ====================================================================

function doPost(e) {
  try {
    var contents = JSON.parse(e.postData.contents);
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var sheetOrder = contents.sheetOrder || Object.keys(contents.sheets || {});

    // 1. Create/Update all sheets with data & live formulas
    for (var i = 0; i < sheetOrder.length; i++) {
      var sheetName = sheetOrder[i];
      var rows = contents.sheets ? contents.sheets[sheetName] : null;

      // Smart skip for All_Addresses if already populated with matching row count
      if (sheetName === "All_Addresses" && !rows && contents.skipAllAddressesIfSameCount) {
        continue;
      }
      if (!rows) continue;

      var sheet = ss.getSheetByName(sheetName);
      if (!sheet) {
        sheet = ss.insertSheet(sheetName);
      }

      if (sheetName === "All_Addresses" && contents.allAddressesCount > 0) {
        var existingRows = Math.max(0, sheet.getLastRow() - 1);
        if (existingRows === contents.allAddressesCount) {
          continue;
        }
      }

      // Clear existing data, filters, validations, and bandings cleanly
      if (sheet.getFilter()) sheet.getFilter().remove();
      var bandings = sheet.getBandings();
      for (var b = 0; b < bandings.length; b++) bandings[b].remove();
      sheet.clear();

      if (rows.length > 0 && rows[0].length > 0) {
        var numRows = rows.length;
        var numCols = rows[0].length;
        var range = sheet.getRange(1, 1, numRows, numCols);
        // Preserve leading zeros on code/phone columns before setValues
        if (sheetName === "Teachers" && numRows > 1) {
          sheet.getRange(2, 2, numRows - 1, 1).setNumberFormat("@");
          sheet.getRange(2, 7, numRows - 1, 1).setNumberFormat("@");
        } else if (sheetName === "Students" && numRows > 1) {
          sheet.getRange(2, 2, numRows - 1, 1).setNumberFormat("@");
          sheet.getRange(2, 9, numRows - 1, 1).setNumberFormat("@");
          sheet.getRange(2, 12, numRows - 1, 1).setNumberFormat("@");
          sheet.getRange(2, 14, numRows - 1, 1).setNumberFormat("@");
        } else if ((sheetName === "Scores" || sheetName === "Early_Warning") && numRows > 1) {
          sheet.getRange(2, 2, numRows - 1, 1).setNumberFormat("@");
        } else if (sheetName === "Attendance" && numRows > 1) {
          sheet.getRange(2, 3, numRows - 1, 1).setNumberFormat("@");
        } else if (sheetName === "Addresses_Ref" && numRows > 1) {
          sheet.getRange(2, 1, numRows - 1, 1).setNumberFormat("@");
        } else if (sheetName === "All_Addresses" && numRows > 1) {
          sheet.getRange(2, 1, numRows - 1, 1).setNumberFormat("@");
          sheet.getRange(2, 5, numRows - 1, 1).setNumberFormat("@");
        }
        range.setValues(rows);
        range.setFontFamily("Siemreap");
        range.setFontSize(10);
        range.setVerticalAlignment("middle");

        if (sheetName === "Dashboard") {
          formatDashboardSheet(sheet, numRows, numCols, contents.academicYearOptions || []);
        } else if (sheetName === "Class_Timetable" || sheetName === "Teacher_Timetable") {
          formatTimetablePrintSheet(sheet, sheetName, numRows, numCols, ss);
        } else if (sheetName === "Student_Transcript") {
          formatTranscriptSheet(sheet, numRows, numCols, ss);
        } else {
          formatDataSheet(sheet, sheetName, numRows, numCols);
        }
      }
    }

    // 2. Re-order tabs logically
    var pos = 1;
    for (var idx = 0; idx < sheetOrder.length; idx++) {
      var s = ss.getSheetByName(sheetOrder[idx]);
      if (s) {
        ss.setActiveSheet(s);
        ss.moveActiveSheet(pos++);
      }
    }

    var dash = ss.getSheetByName("Dashboard");
    if (dash) ss.setActiveSheet(dash);

    SpreadsheetApp.flush();

    return ContentService.createTextOutput(JSON.stringify({
      status: "success",
      sheetsUpdated: sheetOrder.length,
      message: "Full relational backup V3 updated at " + new Date().toISOString()
    })).setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService.createTextOutput(JSON.stringify({
      status: "error",
      message: err.toString()
    })).setMimeType(ContentService.MimeType.JSON);
  }
}

function formatDataSheet(sheet, sheetName, numRows, numCols) {
  if (sheetName === "Students" || sheetName === "Scores" || sheetName === "Attendance") {
    sheet.setTabColor("#1D4ED8");
  } else if (sheetName === "Early_Warning") {
    sheet.setTabColor("#DC2626");
  } else if (sheetName === "Addresses_Ref" || sheetName === "All_Addresses" || sheetName === "SystemKV" || sheetName === "SchoolInfo") {
    sheet.setTabColor("#64748B");
  } else {
    sheet.setTabColor("#0EA5E9");
  }

  var headerRange = sheet.getRange(1, 1, 1, numCols);
  headerRange.setBackground(sheetName === "Early_Warning" ? "#991B1B" : "#1E3A8A");
  headerRange.setFontColor("#FFFFFF");
  headerRange.setFontWeight("bold");
  headerRange.setHorizontalAlignment("center");
  sheet.setRowHeight(1, 32);
  sheet.setFrozenRows(1);

  var fullRange = sheet.getRange(1, 1, numRows, numCols);
  fullRange.createFilter();
  if (numRows > 1 && numRows <= 5000) {
    fullRange.applyRowBanding(SpreadsheetApp.BandingTheme.LIGHT_GREY, true, false);
  }

  if (sheetName === "Scores" && numRows > 1) {
    sheet.getRange(2, 9, numRows - 1, 1).setNumberFormat("0.0%");
    sheet.getRange(2, 10, numRows - 1, 1).setHorizontalAlignment("center").setFontWeight("bold");
  }
  if (sheetName === "Early_Warning" && numRows > 1) {
    sheet.getRange(2, 6, numRows - 1, 1).setNumberFormat("0.0%");
  }
  if (sheetName === "Timetable" && numRows > 1) {
    sheet.getRange(2, 8, numRows - 1, 2).setWrap(true);
  }

  // Skip slow autoResize on huge 16k+ All_Addresses sheet; set clean fixed widths instead
  if (sheetName === "All_Addresses") {
    var widths = [120, 160, 220, 220, 120];
    for (var c = 1; c <= Math.min(numCols, widths.length); c++) {
      sheet.setColumnWidth(c, widths[c - 1]);
    }
    return;
  }

  for (var c = 1; c <= numCols; c++) {
    sheet.autoResizeColumn(c);
    var w = sheet.getColumnWidth(c);
    if (w < 95) sheet.setColumnWidth(c, 95);
    if (w > 320) sheet.setColumnWidth(c, 320);
  }
}

function formatDashboardSheet(sheet, numRows, numCols, academicYearOptions) {
  sheet.setTabColor("#059669");

  // Row 1: Title Banner
  var titleRange = sheet.getRange(1, 1, 1, numCols);
  titleRange.merge();
  titleRange.setBackground("#065F46").setFontColor("#FFFFFF").setFontSize(13).setFontWeight("bold").setHorizontalAlignment("center");
  sheet.setRowHeight(1, 40);

  // Row 2: School Info Bar
  sheet.getRange(2, 1, 1, numCols).setBackground("#ECFDF5").setFontWeight("bold");
  sheet.setRowHeight(2, 26);

  // Row 3: Academic Year Filter Dropdown
  sheet.getRange(3, 1, 1, numCols).setBackground("#EFF6FF").setFontWeight("bold");
  sheet.setRowHeight(3, 30);
  var filterCell = sheet.getRange(3, 2);
  filterCell.setBackground("#FEF08A").setFontColor("#1E3A8A").setFontSize(11).setHorizontalAlignment("center");
  filterCell.setBorder(true, true, true, true, false, false, "#2563EB", SpreadsheetApp.BorderStyle.SOLID_MEDIUM);
  if (academicYearOptions && academicYearOptions.length > 0) {
    var rule = SpreadsheetApp.newDataValidation().requireValueInList(academicYearOptions, true).setAllowInvalid(false).build();
    filterCell.setDataValidation(rule);
  }

  // Section 1: KPI Table (Rows 5..12)
  sheet.getRange(5, 1, 1, numCols).merge().setBackground("#1E3A8A").setFontColor("#FFFFFF").setFontWeight("bold");
  sheet.getRange(6, 1, 1, 6).setBackground("#DBEAFE").setFontWeight("bold").setHorizontalAlignment("center");
  sheet.getRange(6, 1, 7, 6).setBorder(true, true, true, true, true, true, "#CBD5E1", SpreadsheetApp.BorderStyle.SOLID);
  sheet.getRange(7, 2, 6, 1).setFontWeight("bold").setFontSize(11).setHorizontalAlignment("center");
  sheet.getRange(9, 5, 1, 1).setNumberFormat("0.0%").setFontWeight("bold");
  sheet.getRange(10, 5, 3, 1).setFontWeight("bold").setHorizontalAlignment("center");

  // Section 2: Class-by-Class Summary (Rows 14..66)
  sheet.getRange(14, 1, 1, numCols).merge().setBackground("#1E3A8A").setFontColor("#FFFFFF").setFontWeight("bold");
  sheet.getRange(15, 1, 1, numCols).setBackground("#F1F5F9").setFontWeight("bold");
  sheet.getRange(15, 10, 1, 1).setNumberFormat("0.0%");
  sheet.getRange(16, 1, 1, numCols).setBackground("#DBEAFE").setFontWeight("bold").setHorizontalAlignment("center");
  sheet.setRowHeight(16, 28);

  if (numRows >= 17) {
    sheet.getRange(16, 1, numRows - 15, numCols).setBorder(true, true, true, true, true, true, "#CBD5E1", SpreadsheetApp.BorderStyle.SOLID);
    sheet.getRange(17, 10, numRows - 16, 1).setNumberFormat("0.0%");
    sheet.getRange(17, 6, numRows - 16, 4).setHorizontalAlignment("center");
  }

  for (var c = 1; c <= numCols; c++) {
    sheet.autoResizeColumn(c);
    var w = sheet.getColumnWidth(c);
    if (w < 110) sheet.setColumnWidth(c, 110);
    if (w > 240) sheet.setColumnWidth(c, 240);
  }
}

function formatTimetablePrintSheet(sheet, sheetName, numRows, numCols, ss) {
  sheet.setTabColor("#7C3AED");

  // Ministry & School Headers
  sheet.getRange(1, 1, 1, numCols).merge().setHorizontalAlignment("center").setFontWeight("bold").setFontSize(11);
  sheet.getRange(2, 1, 1, numCols).merge().setHorizontalAlignment("center").setFontWeight("bold").setFontSize(12).setFontColor("#1E3A8A");
  sheet.getRange(3, 1, 1, numCols).merge().setHorizontalAlignment("center").setFontWeight("bold").setFontSize(12).setBackground("#EDE9FE").setFontColor("#4C1D95");
  sheet.setRowHeight(3, 30);

  // Filter Row (Row 4)
  sheet.getRange(4, 1, 2, numCols).setBackground("#F8FAFC").setFontWeight("bold");
  var selectorCell = sheet.getRange(4, 2);
  selectorCell.setBackground("#FEF08A").setFontColor("#1E3A8A").setFontSize(11).setHorizontalAlignment("center");
  selectorCell.setBorder(true, true, true, true, false, false, "#7C3AED", SpreadsheetApp.BorderStyle.SOLID_MEDIUM);

  var refSheetName = sheetName === "Class_Timetable" ? "Classes" : "Teachers";
  var refCol = sheetName === "Class_Timetable" ? "B2:B500" : "C2:C1000";
  var refSheet = ss.getSheetByName(refSheetName);
  if (refSheet) {
    var dvRule = SpreadsheetApp.newDataValidation().requireValueInRange(refSheet.getRange(refCol), true).build();
    selectorCell.setDataValidation(dvRule);
  }

  // Grid Header (Row 7)
  sheet.getRange(7, 1, 1, numCols).setBackground("#1E3A8A").setFontColor("#FFFFFF").setFontWeight("bold").setHorizontalAlignment("center");
  sheet.setRowHeight(7, 30);

  // Grid Cells (Row 8 to numRows - 2)
  var gridEnd = numRows - 2;
  if (gridEnd >= 8) {
    var gridRange = sheet.getRange(7, 1, gridEnd - 6, numCols);
    gridRange.setBorder(true, true, true, true, true, true, "#94A3B8", SpreadsheetApp.BorderStyle.SOLID);
    var bodyRange = sheet.getRange(8, 1, gridEnd - 7, numCols);
    bodyRange.setHorizontalAlignment("center").setVerticalAlignment("middle").setWrap(true);
    for (var r = 8; r <= gridEnd; r++) {
      var firstVal = String(sheet.getRange(r, 1).getValue() || "");
      if (firstVal.indexOf("សម្រាក") !== -1) {
        sheet.getRange(r, 2, 1, numCols - 1).merge().setBackground("#FEF3C7").setFontWeight("bold").setFontColor("#92400E");
        sheet.setRowHeight(r, 26);
      } else {
        sheet.getRange(r, 1).setBackground("#F1F5F9").setFontWeight("bold");
        sheet.setRowHeight(r, 46);
      }
    }
  }

  // Signature Footer
  sheet.getRange(numRows, 2, 1, 2).merge().setHorizontalAlignment("center").setFontWeight("bold");
  sheet.getRange(numRows, 6, 1, 2).merge().setHorizontalAlignment("center").setFontWeight("bold");

  sheet.setColumnWidth(1, 125);
  for (var c = 2; c <= numCols; c++) {
    sheet.setColumnWidth(c, 165);
  }
}

function formatTranscriptSheet(sheet, numRows, numCols, ss) {
  sheet.setTabColor("#D97706");
  sheet.getRange(1, 1, 1, numCols).merge().setBackground("#B45309").setFontColor("#FFFFFF").setFontSize(12).setFontWeight("bold").setHorizontalAlignment("center");
  sheet.setRowHeight(1, 34);

  sheet.getRange(2, 1, 4, numCols).setBackground("#FFFBEB").setFontWeight("bold");
  var stuCell = sheet.getRange(2, 2);
  stuCell.setBackground("#FEF08A").setFontColor("#1E3A8A").setHorizontalAlignment("center");
  stuCell.setBorder(true, true, true, true, false, false, "#D97706", SpreadsheetApp.BorderStyle.SOLID_MEDIUM);
  var stuSheet = ss.getSheetByName("Students");
  if (stuSheet) {
    var stuRule = SpreadsheetApp.newDataValidation().requireValueInRange(stuSheet.getRange("B2:B5000"), true).build();
    stuCell.setDataValidation(stuRule);
  }
  sheet.getRange(4, 5).setNumberFormat("0.0%");

  sheet.getRange(7, 1, 1, numCols).setBackground("#1E3A8A").setFontColor("#FFFFFF").setFontWeight("bold").setHorizontalAlignment("center");
  sheet.setRowHeight(7, 28);
  sheet.getRange(8, 5, 50, 1).setNumberFormat("0.0%");

  for (var c = 1; c <= numCols; c++) {
    sheet.setColumnWidth(c, 160);
  }
}
`;
