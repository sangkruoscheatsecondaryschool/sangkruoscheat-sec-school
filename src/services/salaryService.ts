import { supabase } from '@/lib/supabase';

export interface SalaryPosition {
  id: string;
  cadre_code: string;
  class_number: number;
  rank_number: number | null;
  display_label: string;
  sort_order: number;
  created_at?: string;
}

export interface TeacherSalaryHistoryItem {
  id: string;
  teacher_id: string;
  salary_position_id?: string | null;
  salary_grade: string;
  rank_level?: string | null;
  effective_date: string;
  promotion_type: string;
  reference_document?: string | null;
  notes?: string | null;
  created_at?: string;
}

export const TEACHER_FRAMEWORKS = [
  'ក្របខណ្ឌគ្រូបង្រៀនកម្រិតឧត្តម',
  'ក្របខណ្ឌគ្រូបង្រៀនកម្រិតមូលដ្ឋាន',
  'ក្របខណ្ឌគ្រូបង្រៀនកម្រិតបឋម',
  'គ្រូកិច្ចសន្យា / គ្រូបង្រៀនជាប់កិច្ចសន្យា',
  'គ្រូកិច្ចព្រមព្រៀង',
  'គ្រូសហគមន៍',
] as const;

export function hasRankAndSalary(framework?: string): boolean {
  if (!framework) return true;
  if (
    framework.includes('កិច្ចសន្យា') ||
    framework.includes('កិច្ចព្រមព្រៀង') ||
    framework.includes('សហគមន៍')
  ) {
    return false;
  }
  return true;
}

export interface CivilServantIdCheck {
  isValidFormat: boolean;
  error?: string;
  warnings: string[];
  genderLabel?: 'ប្រុស' | 'ស្រី';
  birthYear2Digits?: string;
  provinceCode?: string;
  serialNumber?: string;
}

/**
 * Validates and decodes Cambodian Civil Servant ID (អត្តលេខមន្ត្រីរាជការ ១០ ខ្ទង់ ឧ. 1020700003).
 * Format:
 * - Digit 1: 1 (Male) or 2 (Female)
 * - Digits 2-3: Last 2 digits of birth year (e.g. 02 for 2002 / 1902)
 * - Digits 4-5: Geographic province code (e.g. 07 = Kampot)
 * - Digits 6-10: Running serial number
 */
export function validateCivilServantId(
  rawId?: string | null,
  gender?: 'ប្រុស' | 'ស្រី',
  dob?: string
): CivilServantIdCheck {
  const id = (rawId || '').trim();
  if (!id) {
    return { isValidFormat: true, warnings: [] };
  }
  if (!/^\d{10}$/.test(id)) {
    return {
      isValidFormat: false,
      error: 'អត្តលេខបុគ្គលិកក្របខណ្ឌត្រូវមាន ១០ ខ្ទង់ជាលេខ (ឧ. 1020700003)',
      warnings: [],
    };
  }
  const d1 = id[0];
  if (d1 !== '1' && d1 !== '2') {
    return {
      isValidFormat: false,
      error: 'ខ្ទង់ទី ១ នៃអត្តលេខត្រូវតែជា "1" (ប្រុស) ឬ "2" (ស្រី)',
      warnings: [],
    };
  }

  const genderLabel: 'ប្រុស' | 'ស្រី' = d1 === '1' ? 'ប្រុស' : 'ស្រី';
  const birthYear2Digits = id.slice(1, 3);
  const provinceCode = id.slice(3, 5);
  const serialNumber = id.slice(5);

  const warnings: string[] = [];
  if (gender && gender !== genderLabel) {
    warnings.push(`ខ្ទង់ទី ១ (${d1}=${genderLabel}) មិនត្រូវនឹងភេទ "${gender}"`);
  }
  if (dob && /^\d{4}/.test(dob) && dob.slice(2, 4) !== birthYear2Digits) {
    warnings.push(`ខ្ទង់ឆ្នាំ (${birthYear2Digits}) ខុសពីឆ្នាំកំណើត (${dob.slice(0, 4)})`);
  }

  return {
    isValidFormat: true,
    warnings,
    genderLabel,
    birthYear2Digits,
    provinceCode,
    serialNumber,
  };
}

export interface TeacherRankOption {
  rankOrder: 1 | 2 | 3 | 0; // 1=ដើមខ្សែពិសេស, 2=ដើមខ្សែ, 3=ធម្មតា, 0=គ្មាន
  cadreCode: 'ក' | 'ខ' | 'គ' | '';
  value: string;            // Official rank name stored in DB
  label: string;            // Descriptive label in UI
  classCount: number;       // 6, 4, 4, or 0
}

/**
 * មាត្រា ១៤ (ឧត្តម), មាត្រា ១៦ (មូលដ្ឋាន), និង មាត្រា ១៨ (បឋម)
 * រាល់កម្រិតនីមួយៗមាន ៣ ឋានន្តរស័ក្តិ៖
 * - ឋានន្តរស័ក្តិទី១៖ ...ដើមខ្សែពិសេស (មាន ៦ ថ្នាក់)
 * - ឋានន្តរស័ក្តិទី២៖ ...ដើមខ្សែ (មាន ៤ ថ្នាក់)
 * - ឋានន្តរស័ក្តិទី៣៖ ... (មាន ៤ ថ្នាក់)
 */
export const RANKS_BY_FRAMEWORK: Record<string, TeacherRankOption[]> = {
  'ក្របខណ្ឌគ្រូបង្រៀនកម្រិតឧត្តម': [
    {
      rankOrder: 1,
      cadreCode: 'ក',
      value: 'គ្រូបង្រៀនកម្រិតឧត្តមដើមខ្សែពិសេស',
      label: 'ឋានន្តរស័ក្តិទី១៖ គ្រូបង្រៀនកម្រិតឧត្តមដើមខ្សែពិសេស (៦ ថ្នាក់)',
      classCount: 6,
    },
    {
      rankOrder: 2,
      cadreCode: 'ក',
      value: 'គ្រូបង្រៀនកម្រិតឧត្តមដើមខ្សែ',
      label: 'ឋានន្តរស័ក្តិទី២៖ គ្រូបង្រៀនកម្រិតឧត្តមដើមខ្សែ (៤ ថ្នាក់)',
      classCount: 4,
    },
    {
      rankOrder: 3,
      cadreCode: 'ក',
      value: 'គ្រូបង្រៀនកម្រិតឧត្តម',
      label: 'ឋានន្តរស័ក្តិទី៣៖ គ្រូបង្រៀនកម្រិតឧត្តម (៤ ថ្នាក់)',
      classCount: 4,
    },
  ],
  'ក្របខណ្ឌគ្រូបង្រៀនកម្រិតមូលដ្ឋាន': [
    {
      rankOrder: 1,
      cadreCode: 'ខ',
      value: 'គ្រូបង្រៀនកម្រិតមូលដ្ឋានដើមខ្សែពិសេស',
      label: 'ឋានន្តរស័ក្តិទី១៖ គ្រូបង្រៀនកម្រិតមូលដ្ឋានដើមខ្សែពិសេស (៦ ថ្នាក់)',
      classCount: 6,
    },
    {
      rankOrder: 2,
      cadreCode: 'ខ',
      value: 'គ្រូបង្រៀនកម្រិតមូលដ្ឋានដើមខ្សែ',
      label: 'ឋានន្តរស័ក្តិទី២៖ គ្រូបង្រៀនកម្រិតមូលដ្ឋានដើមខ្សែ (៤ ថ្នាក់)',
      classCount: 4,
    },
    {
      rankOrder: 3,
      cadreCode: 'ខ',
      value: 'គ្រូបង្រៀនកម្រិតមូលដ្ឋាន',
      label: 'ឋានន្តរស័ក្តិទី៣៖ គ្រូបង្រៀនកម្រិតមូលដ្ឋាន (៤ ថ្នាក់)',
      classCount: 4,
    },
  ],
  'ក្របខណ្ឌគ្រូបង្រៀនកម្រិតបឋម': [
    {
      rankOrder: 1,
      cadreCode: 'គ',
      value: 'គ្រូបង្រៀនកម្រិតបឋមដើមខ្សែពិសេស',
      label: 'ឋានន្តរស័ក្តិទី១៖ គ្រូបង្រៀនកម្រិតបឋមដើមខ្សែពិសេស (៦ ថ្នាក់)',
      classCount: 6,
    },
    {
      rankOrder: 2,
      cadreCode: 'គ',
      value: 'គ្រូបង្រៀនកម្រិតបឋមដើមខ្សែ',
      label: 'ឋានន្តរស័ក្តិទី២៖ គ្រូបង្រៀនកម្រិតបឋមដើមខ្សែ (៤ ថ្នាក់)',
      classCount: 4,
    },
    {
      rankOrder: 3,
      cadreCode: 'គ',
      value: 'គ្រូបង្រៀនកម្រិតបឋម',
      label: 'ឋានន្តរស័ក្តិទី៣៖ គ្រូបង្រៀនកម្រិតបឋម (៤ ថ្នាក់)',
      classCount: 4,
    },
  ],
  'គ្រូកិច្ចសន្យា / គ្រូបង្រៀនជាប់កិច្ចសន្យា': [
    {
      rankOrder: 0,
      cadreCode: '',
      value: 'គ្មាន',
      label: 'គ្មាន (មិនមានឋានន្តរស័ក្ដិ)',
      classCount: 0,
    },
  ],
  'គ្រូកិច្ចព្រមព្រៀង': [
    {
      rankOrder: 0,
      cadreCode: '',
      value: 'គ្មាន',
      label: 'គ្មាន (មិនមានឋានន្តរស័ក្ដិ)',
      classCount: 0,
    },
  ],
  'គ្រូសហគមន៍': [
    {
      rankOrder: 0,
      cadreCode: '',
      value: 'គ្មាន',
      label: 'គ្មាន (មិនមានឋានន្តរស័ក្ដិ)',
      classCount: 0,
    },
  ],
};

export const ALL_TEACHER_RANK_VALUES: string[] = [
  'គ្រូបង្រៀនកម្រិតឧត្តមដើមខ្សែពិសេស',
  'គ្រូបង្រៀនកម្រិតឧត្តមដើមខ្សែ',
  'គ្រូបង្រៀនកម្រិតឧត្តម',
  'គ្រូបង្រៀនកម្រិតមូលដ្ឋានដើមខ្សែពិសេស',
  'គ្រូបង្រៀនកម្រិតមូលដ្ឋានដើមខ្សែ',
  'គ្រូបង្រៀនកម្រិតមូលដ្ឋាន',
  'គ្រូបង្រៀនកម្រិតបឋមដើមខ្សែពិសេស',
  'គ្រូបង្រៀនកម្រិតបឋមដើមខ្សែ',
  'គ្រូបង្រៀនកម្រិតបឋម',
  'គ្មាន',
];

export function getRanksForFramework(framework?: string): TeacherRankOption[] {
  if (!framework) return RANKS_BY_FRAMEWORK['ក្របខណ្ឌគ្រូបង្រៀនកម្រិតឧត្តម'];
  if (RANKS_BY_FRAMEWORK[framework]) return RANKS_BY_FRAMEWORK[framework];
  if (framework.includes('ឧត្តម') || framework.includes('ឧត្ដម')) {
    return RANKS_BY_FRAMEWORK['ក្របខណ្ឌគ្រូបង្រៀនកម្រិតឧត្តម'];
  }
  if (framework.includes('មូលដ្ឋាន')) {
    return RANKS_BY_FRAMEWORK['ក្របខណ្ឌគ្រូបង្រៀនកម្រិតមូលដ្ឋាន'];
  }
  if (framework.includes('បឋម')) {
    return RANKS_BY_FRAMEWORK['ក្របខណ្ឌគ្រូបង្រៀនកម្រិតបឋម'];
  }
  if (framework.includes('កិច្ចព្រមព្រៀង')) {
    return RANKS_BY_FRAMEWORK['គ្រូកិច្ចព្រមព្រៀង'];
  }
  if (framework.includes('សហគមន៍')) {
    return RANKS_BY_FRAMEWORK['គ្រូសហគមន៍'];
  }
  if (framework.includes('កិច្ចសន្យា')) {
    return RANKS_BY_FRAMEWORK['គ្រូកិច្ចសន្យា / គ្រូបង្រៀនជាប់កិច្ចសន្យា'];
  }
  return RANKS_BY_FRAMEWORK['ក្របខណ្ឌគ្រូបង្រៀនកម្រិតឧត្តម'];
}

export function filterSalaryPositions(
  positions: SalaryPosition[],
  framework?: string,
  rankLevel?: string
): SalaryPosition[] {
  if (!hasRankAndSalary(framework)) {
    return [];
  }

  const ranks = getRanksForFramework(framework);
  const selectedRank = ranks.find((r) => r.value === rankLevel) || ranks[0];

  if (!selectedRank || !selectedRank.cadreCode) {
    return [];
  }

  const filtered = positions.filter(
    (p) =>
      p.cadre_code === selectedRank.cadreCode &&
      p.class_number === selectedRank.rankOrder
  );

  return filtered.length > 0 ? filtered : positions.filter((p) => p.cadre_code === selectedRank.cadreCode);
}

export const FALLBACK_SALARY_POSITIONS: SalaryPosition[] = [
  // Cadre ក (ក្របខណ្ឌគ្រូបង្រៀនកម្រិតឧត្តម៖ ៦ + ៤ + ៤ ថ្នាក់)
  { id: 'pos-k-1-1', cadre_code: 'ក', class_number: 1, rank_number: 1, display_label: 'ក.១.១ (ថ្នាក់លេខ ១)', sort_order: 1 },
  { id: 'pos-k-1-2', cadre_code: 'ក', class_number: 1, rank_number: 2, display_label: 'ក.១.២ (ថ្នាក់លេខ ២)', sort_order: 2 },
  { id: 'pos-k-1-3', cadre_code: 'ក', class_number: 1, rank_number: 3, display_label: 'ក.១.៣ (ថ្នាក់លេខ ៣)', sort_order: 3 },
  { id: 'pos-k-1-4', cadre_code: 'ក', class_number: 1, rank_number: 4, display_label: 'ក.១.៤ (ថ្នាក់លេខ ៤)', sort_order: 4 },
  { id: 'pos-k-1-5', cadre_code: 'ក', class_number: 1, rank_number: 5, display_label: 'ក.១.៥ (ថ្នាក់លេខ ៥)', sort_order: 5 },
  { id: 'pos-k-1-6', cadre_code: 'ក', class_number: 1, rank_number: 6, display_label: 'ក.១.៦ (ថ្នាក់លេខ ៦)', sort_order: 6 },
  { id: 'pos-k-2-1', cadre_code: 'ក', class_number: 2, rank_number: 1, display_label: 'ក.២.១ (ថ្នាក់លេខ ១)', sort_order: 7 },
  { id: 'pos-k-2-2', cadre_code: 'ក', class_number: 2, rank_number: 2, display_label: 'ក.២.២ (ថ្នាក់លេខ ២)', sort_order: 8 },
  { id: 'pos-k-2-3', cadre_code: 'ក', class_number: 2, rank_number: 3, display_label: 'ក.២.៣ (ថ្នាក់លេខ ៣)', sort_order: 9 },
  { id: 'pos-k-2-4', cadre_code: 'ក', class_number: 2, rank_number: 4, display_label: 'ក.២.៤ (ថ្នាក់លេខ ៤)', sort_order: 10 },
  { id: 'pos-k-3-1', cadre_code: 'ក', class_number: 3, rank_number: 1, display_label: 'ក.៣.១ (ថ្នាក់លេខ ១)', sort_order: 11 },
  { id: 'pos-k-3-2', cadre_code: 'ក', class_number: 3, rank_number: 2, display_label: 'ក.៣.២ (ថ្នាក់លេខ ២)', sort_order: 12 },
  { id: 'pos-k-3-3', cadre_code: 'ក', class_number: 3, rank_number: 3, display_label: 'ក.៣.៣ (ថ្នាក់លេខ ៣)', sort_order: 13 },
  { id: 'pos-k-3-4', cadre_code: 'ក', class_number: 3, rank_number: 4, display_label: 'ក.៣.៤ (ថ្នាក់លេខ ៤)', sort_order: 14 },
  // Cadre ខ (ក្របខណ្ឌគ្រូបង្រៀនកម្រិតមូលដ្ឋាន៖ ៦ + ៤ + ៤ ថ្នាក់)
  { id: 'pos-kh-1-1', cadre_code: 'ខ', class_number: 1, rank_number: 1, display_label: 'ខ.១.១ (ថ្នាក់លេខ ១)', sort_order: 15 },
  { id: 'pos-kh-1-2', cadre_code: 'ខ', class_number: 1, rank_number: 2, display_label: 'ខ.១.២ (ថ្នាក់លេខ ២)', sort_order: 16 },
  { id: 'pos-kh-1-3', cadre_code: 'ខ', class_number: 1, rank_number: 3, display_label: 'ខ.១.៣ (ថ្នាក់លេខ ៣)', sort_order: 17 },
  { id: 'pos-kh-1-4', cadre_code: 'ខ', class_number: 1, rank_number: 4, display_label: 'ខ.១.៤ (ថ្នាក់លេខ ៤)', sort_order: 18 },
  { id: 'pos-kh-1-5', cadre_code: 'ខ', class_number: 1, rank_number: 5, display_label: 'ខ.១.៥ (ថ្នាក់លេខ ៥)', sort_order: 19 },
  { id: 'pos-kh-1-6', cadre_code: 'ខ', class_number: 1, rank_number: 6, display_label: 'ខ.១.៦ (ថ្នាក់លេខ ៦)', sort_order: 20 },
  { id: 'pos-kh-2-1', cadre_code: 'ខ', class_number: 2, rank_number: 1, display_label: 'ខ.២.១ (ថ្នាក់លេខ ១)', sort_order: 21 },
  { id: 'pos-kh-2-2', cadre_code: 'ខ', class_number: 2, rank_number: 2, display_label: 'ខ.២.២ (ថ្នាក់លេខ ២)', sort_order: 22 },
  { id: 'pos-kh-2-3', cadre_code: 'ខ', class_number: 2, rank_number: 3, display_label: 'ខ.២.៣ (ថ្នាក់លេខ ៣)', sort_order: 23 },
  { id: 'pos-kh-2-4', cadre_code: 'ខ', class_number: 2, rank_number: 4, display_label: 'ខ.២.៤ (ថ្នាក់លេខ ៤)', sort_order: 24 },
  { id: 'pos-kh-3-1', cadre_code: 'ខ', class_number: 3, rank_number: 1, display_label: 'ខ.៣.១ (ថ្នាក់លេខ ១)', sort_order: 25 },
  { id: 'pos-kh-3-2', cadre_code: 'ខ', class_number: 3, rank_number: 2, display_label: 'ខ.៣.២ (ថ្នាក់លេខ ២)', sort_order: 26 },
  { id: 'pos-kh-3-3', cadre_code: 'ខ', class_number: 3, rank_number: 3, display_label: 'ខ.៣.៣ (ថ្នាក់លេខ ៣)', sort_order: 27 },
  { id: 'pos-kh-3-4', cadre_code: 'ខ', class_number: 3, rank_number: 4, display_label: 'ខ.៣.៤ (ថ្នាក់លេខ ៤)', sort_order: 28 },
  // Cadre គ (ក្របខណ្ឌគ្រូបង្រៀនកម្រិតបឋម៖ ៦ + ៤ + ៤ ថ្នាក់)
  { id: 'pos-k-c-1-1', cadre_code: 'គ', class_number: 1, rank_number: null, display_label: 'គ.១ (ថ្នាក់លេខ ១)', sort_order: 29 },
  { id: 'pos-k-c-1-2', cadre_code: 'គ', class_number: 1, rank_number: null, display_label: 'គ.២ (ថ្នាក់លេខ ២)', sort_order: 30 },
  { id: 'pos-k-c-1-3', cadre_code: 'គ', class_number: 1, rank_number: null, display_label: 'គ.៣ (ថ្នាក់លេខ ៣)', sort_order: 31 },
  { id: 'pos-k-c-1-4', cadre_code: 'គ', class_number: 1, rank_number: null, display_label: 'គ.៤ (ថ្នាក់លេខ ៤)', sort_order: 32 },
  { id: 'pos-k-c-1-5', cadre_code: 'គ', class_number: 1, rank_number: null, display_label: 'គ.៥ (ថ្នាក់លេខ ៥)', sort_order: 33 },
  { id: 'pos-k-c-1-6', cadre_code: 'គ', class_number: 1, rank_number: null, display_label: 'គ.៦ (ថ្នាក់លេខ ៦)', sort_order: 34 },
  { id: 'pos-k-c-2-1', cadre_code: 'គ', class_number: 2, rank_number: null, display_label: 'គ.៧ (ថ្នាក់លេខ ៧)', sort_order: 35 },
  { id: 'pos-k-c-2-2', cadre_code: 'គ', class_number: 2, rank_number: null, display_label: 'គ.៨ (ថ្នាក់លេខ ៨)', sort_order: 36 },
  { id: 'pos-k-c-2-3', cadre_code: 'គ', class_number: 2, rank_number: null, display_label: 'គ.៩ (ថ្នាក់លេខ ៩)', sort_order: 37 },
  { id: 'pos-k-c-2-4', cadre_code: 'គ', class_number: 2, rank_number: null, display_label: 'គ.១០ (ថ្នាក់លេខ ១០)', sort_order: 38 },
  { id: 'pos-k-c-3-1', cadre_code: 'គ', class_number: 3, rank_number: null, display_label: 'គ.១១ (ថ្នាក់លេខ ១១)', sort_order: 39 },
  { id: 'pos-k-c-3-2', cadre_code: 'គ', class_number: 3, rank_number: null, display_label: 'គ.១២ (ថ្នាក់លេខ ១២)', sort_order: 40 },
  { id: 'pos-k-c-3-3', cadre_code: 'គ', class_number: 3, rank_number: null, display_label: 'គ.១៣ (ថ្នាក់លេខ ១៣)', sort_order: 41 },
  { id: 'pos-k-c-3-4', cadre_code: 'គ', class_number: 3, rank_number: null, display_label: 'គ.១៤ (ថ្នាក់លេខ ១៤)', sort_order: 42 },
];

let cachedPositions: SalaryPosition[] | null = null;

/**
 * Fetch all salary positions from public.salary_positions
 */
export async function fetchSalaryPositions(): Promise<SalaryPosition[]> {
  if (cachedPositions && cachedPositions.length > 0) {
    return cachedPositions;
  }

  try {
    const { data, error } = await supabase
      .from('salary_positions')
      .select('*')
      .order('sort_order', { ascending: true });

    if (error || !data || data.length === 0) {
      console.warn('salary_positions query returned fallback:', error?.message);
      return FALLBACK_SALARY_POSITIONS;
    }

    cachedPositions = data as SalaryPosition[];
    return cachedPositions;
  } catch (err) {
    console.error('Failed to fetch salary_positions:', err);
    return FALLBACK_SALARY_POSITIONS;
  }
}

/**
 * Fetch salary history for a specific teacher
 */
export async function fetchTeacherSalaryHistory(teacherId: string): Promise<TeacherSalaryHistoryItem[]> {
  try {
    const { data, error } = await supabase
      .from('teacher_salary_history')
      .select('*')
      .eq('teacher_id', teacherId)
      .order('effective_date', { ascending: false });

    if (error) {
      console.warn('teacher_salary_history fetch error:', error.message);
      return [];
    }

    return (data || []) as TeacherSalaryHistoryItem[];
  } catch (err) {
    console.error('Failed to fetch teacher_salary_history:', err);
    return [];
  }
}

/**
 * Record a new salary promotion in teacher_salary_history and update profiles
 */
export async function addTeacherSalaryPromotion(params: {
  teacher_id: string;
  salary_position_id?: string | null;
  salary_grade: string;
  rank_level?: string | null;
  effective_date: string;
  promotion_type: string;
  reference_document?: string | null;
  notes?: string | null;
}): Promise<{ success: boolean; error?: string }> {
  try {
    // 1. Insert history record
    const { error: histError } = await supabase
      .from('teacher_salary_history')
      .insert({
        teacher_id: params.teacher_id,
        salary_position_id: params.salary_position_id || null,
        salary_grade: params.salary_grade,
        rank_level: params.rank_level || null,
        effective_date: params.effective_date,
        promotion_type: params.promotion_type,
        reference_document: params.reference_document || null,
        notes: params.notes || null,
      });

    if (histError) {
      console.error('Failed to insert teacher_salary_history:', histError);
      return { success: false, error: histError.message };
    }

    // 2. Update profiles table with newest salary grade & rank
    const updatePayload: Record<string, any> = {
      salary_grade: params.salary_grade,
      updated_at: new Date().toISOString(),
    };
    if (params.rank_level) {
      updatePayload.rank_level = params.rank_level;
    }

    const { error: profileError } = await supabase
      .from('profiles')
      .update(updatePayload)
      .eq('id', params.teacher_id);

    if (profileError) {
      console.warn('Updated history but profile update error:', profileError.message);
    }

    return { success: true };
  } catch (err: any) {
    console.error('Error adding teacher salary promotion:', err);
    return { success: false, error: err.message || 'Error occurred' };
  }
}

/**
 * Delete a teacher salary promotion record
 */
export async function deleteTeacherSalaryPromotion(id: string): Promise<boolean> {
  try {
    const { error } = await supabase.from('teacher_salary_history').delete().eq('id', id);
    return !error;
  } catch {
    return false;
  }
}
