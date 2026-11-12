import { kvGet, kvSet } from '@/lib/kvService';
import { StudentWithClass } from '@/services/studentsService';

export interface DailyDutyGroup {
  dayOfWeek: number; // 1 = Monday, 2 = Tuesday, ... 6 = Saturday
  dayNameKh: string;
  groupNameKh: string;
  leaderStudentId?: string | null;
  deputyStudentId?: string | null;
  memberStudentIds: string[];
  duties: string[];
}

export interface ClassCleaningRoster {
  classId: string;
  className: string;
  homeroomTeacherName?: string;
  groups: DailyDutyGroup[];
  updatedBy?: string;
  updatedAt?: string;
}

export const DEFAULT_DAYS = [
  { dayOfWeek: 1, dayNameKh: 'ថ្ងៃច័ន្ទ', groupNameKh: 'ក្រុមទី ១ (ច័ន្ទ)' },
  { dayOfWeek: 2, dayNameKh: 'ថ្ងៃអង្គារ', groupNameKh: 'ក្រុមទី ២ (អង្គារ)' },
  { dayOfWeek: 3, dayNameKh: 'ថ្ងៃពុធ', groupNameKh: 'ក្រុមទី ៣ (ពុធ)' },
  { dayOfWeek: 4, dayNameKh: 'ថ្ងៃព្រហស្បតិ៍', groupNameKh: 'ក្រុមទី ៤ (ព្រហស្បតិ៍)' },
  { dayOfWeek: 5, dayNameKh: 'ថ្ងៃសុក្រ', groupNameKh: 'ក្រុមទី ៥ (សុក្រ)' },
  { dayOfWeek: 6, dayNameKh: 'ថ្ងៃសៅរ៍', groupNameKh: 'ក្រុមទី ៦ (សៅរ៍)' },
];

export const DEFAULT_DUTIES = [
  'បោស និងជូតសម្អាតកម្រាលបន្ទប់',
  'ជូតក្តារខៀន និងរៀបចំតុគ្រូ',
  'ចាក់ធុងសំរាម និងសម្អាតកន្ត្រក',
  'បិទភ្លើង កង្ហារ និងបង្អួចមុនចេញ',
];

export async function fetchCleaningRoster(classId: string): Promise<ClassCleaningRoster | null> {
  if (!classId) return null;
  return kvGet<ClassCleaningRoster | null>(`cleaning_roster_${classId}`, null);
}

export async function saveCleaningRoster(roster: ClassCleaningRoster): Promise<boolean> {
  if (!roster.classId) return false;
  return kvSet(`cleaning_roster_${roster.classId}`, {
    ...roster,
    updatedAt: new Date().toISOString(),
  });
}

/**
 * Smart Auto-Distribute: Evenly spreads class students across the 6 days of the week,
 * picking leader, deputy leader, and members balanced by gender.
 */
export function autoDistributeCleaningGroups(
  students: StudentWithClass[],
  _className?: string
): DailyDutyGroup[] {
  if (students.length === 0) {
    return DEFAULT_DAYS.map((d) => ({
      ...d,
      leaderStudentId: null,
      deputyStudentId: null,
      memberStudentIds: [],
      duties: DEFAULT_DUTIES,
    }));
  }

  // Shuffle or order students
  const boys = students.filter((s) => s.gender === 'ប្រុស');
  const girls = students.filter((s) => s.gender === 'ស្រី');

  // 6 buckets
  const buckets: string[][] = [[], [], [], [], [], []];

  // Distribute boys
  boys.forEach((b, i) => {
    buckets[i % 6].push(b.id);
  });

  // Distribute girls
  girls.forEach((g, i) => {
    buckets[i % 6].push(g.id);
  });

  return DEFAULT_DAYS.map((d, index) => {
    const groupStudentIds = buckets[index] || [];
    const leader = groupStudentIds[0] || null;
    const deputy = groupStudentIds[1] || null;
    const members = groupStudentIds.slice(2);

    return {
      ...d,
      leaderStudentId: leader,
      deputyStudentId: deputy,
      memberStudentIds: members,
      duties: DEFAULT_DUTIES,
    };
  });
}
