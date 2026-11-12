import { kvGet, kvSet } from '@/lib/kvService';

export interface SemesterPresetDetails {
  startMonth: string; // e.g. 'oct'
  endMonth: string;   // e.g. 'jan'
  examMonth: string;  // e.g. 'jan'
}

export interface CalendarPreset {
  id: string;
  name: string;
  description: string;
  isDefault?: boolean;
  term1: SemesterPresetDetails;
  term2: SemesterPresetDetails;
}

export const DEFAULT_CALENDAR_PRESETS: CalendarPreset[] = [
  {
    id: 'moeys',
    name: 'ស្ដង់ដារទូទៅក្រសួង (MoEYS Standard)',
    description: 'កាលវិភាគស្ដង់ដារក្រសួងអប់រំទូទាំងប្រទេស (ឆមាសទី១៖ តុលា-មករា, ឆមាសទី២៖ កុម្ភៈ-មិថុនា)',
    isDefault: true,
    term1: { startMonth: 'oct', endMonth: 'jan', examMonth: 'jan' },
    term2: { startMonth: 'feb', endMonth: 'jun', examMonth: 'jun' },
  },
  {
    id: 'late',
    name: 'កាលវិភាគយឺត (Late Term)',
    description: 'សម្រាប់គ្រឹះស្ថានដែលបើកបវេសនកាលយឺត ១ ខែ (ឆមាសទី១៖ វិច្ឆិកា-កុម្ភៈ, ឆមាសទី២៖ មីនា-កក្កដា)',
    isDefault: false,
    term1: { startMonth: 'nov', endMonth: 'feb', examMonth: 'feb' },
    term2: { startMonth: 'mar', endMonth: 'jul', examMonth: 'jul' },
  },
  {
    id: 'calendar',
    name: 'ដើមឆ្នាំ (Jan - Oct)',
    description: 'កាលវិភាគគិតតាមឆ្នាំប្រតិទិន (ឆមាសទី១៖ មករា-ឧសភា, ឆមាសទី២៖ មិថុនា-តុលា)',
    isDefault: false,
    term1: { startMonth: 'jan', endMonth: 'may', examMonth: 'may' },
    term2: { startMonth: 'jun', endMonth: 'oct', examMonth: 'oct' },
  },
];

export const STORAGE_KEY_PRESETS = 'school_calendar_presets';

export function getCalendarPresets(): CalendarPreset[] {
  const saved = kvGet<CalendarPreset[]>(STORAGE_KEY_PRESETS, []);
  return Array.isArray(saved) && saved.length > 0 ? saved : DEFAULT_CALENDAR_PRESETS;
}

export function saveCalendarPresets(presets: CalendarPreset[]): void {
  void kvSet(STORAGE_KEY_PRESETS, presets);
}
