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

/**
 * Create 6 empty day duty groups (Monday-Saturday) without auto-assigning students.
 */
export function createEmptyCleaningGroups(): DailyDutyGroup[] {
  return DEFAULT_DAYS.map((d) => ({
    dayOfWeek: d.dayOfWeek,
    dayNameKh: d.dayNameKh,
    groupNameKh: d.groupNameKh,
    leaderStudentId: null,
    deputyStudentId: null,
    memberStudentIds: [],
    duties: [...DEFAULT_DUTIES],
  }));
}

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
 * Optionally excludes class leadership (monitor & vice monitors) and guarantees zero duplicates.
 */
export function autoDistributeCleaningGroups(
  students: StudentWithClass[],
  _className?: string,
  excludedStudentIds: string[] = []
): DailyDutyGroup[] {
  const excludedSet = new Set(excludedStudentIds.filter(Boolean));
  const eligibleStudents = students.filter((s) => !excludedSet.has(s.id));

  if (eligibleStudents.length === 0) {
    return DEFAULT_DAYS.map((d) => ({
      ...d,
      leaderStudentId: null,
      deputyStudentId: null,
      memberStudentIds: [],
      duties: DEFAULT_DUTIES,
    }));
  }

  // Group by gender for balanced distribution
  const boys = eligibleStudents.filter((s) => s.gender === 'ប្រុស');
  const girls = eligibleStudents.filter((s) => s.gender === 'ស្រី');
  const others = eligibleStudents.filter((s) => s.gender !== 'ប្រុស' && s.gender !== 'ស្រី');

  // 6 buckets
  const buckets: string[][] = [[], [], [], [], [], []];

  boys.forEach((b, i) => {
    buckets[i % 6].push(b.id);
  });

  girls.forEach((g, i) => {
    buckets[i % 6].push(g.id);
  });

  others.forEach((o, i) => {
    buckets[i % 6].push(o.id);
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

export interface StudentDutyAssignment {
  dayOfWeek: number;
  dayNameKh: string;
  role: 'leader' | 'deputy' | 'member';
}

export interface CleaningRosterDuplicateAnalysis {
  assignmentsByStudent: Record<string, StudentDutyAssignment[]>;
  duplicateStudentIds: string[];
}

/**
 * Analyzes all 6 duty groups to detect any student assigned to more than 1 day
 * or multiple roles. A student must appear at most once in the entire weekly roster.
 */
export function analyzeCleaningRosterDuplicates(
  groups: DailyDutyGroup[]
): CleaningRosterDuplicateAnalysis {
  const assignmentsByStudent: Record<string, StudentDutyAssignment[]> = {};

  const pushEntry = (
    studentId: string | null | undefined,
    dayOfWeek: number,
    dayNameKh: string,
    role: 'leader' | 'deputy' | 'member'
  ) => {
    if (!studentId) return;
    if (!assignmentsByStudent[studentId]) {
      assignmentsByStudent[studentId] = [];
    }
    assignmentsByStudent[studentId].push({ dayOfWeek, dayNameKh, role });
  };

  for (const g of groups) {
    pushEntry(g.leaderStudentId, g.dayOfWeek, g.dayNameKh, 'leader');
    pushEntry(g.deputyStudentId, g.dayOfWeek, g.dayNameKh, 'deputy');
    for (const mId of g.memberStudentIds || []) {
      pushEntry(mId, g.dayOfWeek, g.dayNameKh, 'member');
    }
  }

  const duplicateStudentIds = Object.entries(assignmentsByStudent)
    .filter(([, list]) => list.length > 1)
    .map(([id]) => id);

  return { assignmentsByStudent, duplicateStudentIds };
}

/**
 * Removes duplicate appearances of any student across the 6 days,
 * preserving their first assignment.
 */
export function deduplicateCleaningGroups(groups: DailyDutyGroup[]): DailyDutyGroup[] {
  const seen = new Set<string>();
  return groups.map((g) => {
    let leader: string | null = g.leaderStudentId || null;
    if (leader) {
      if (seen.has(leader)) leader = null;
      else seen.add(leader);
    }

    let deputy: string | null = g.deputyStudentId || null;
    if (deputy) {
      if (seen.has(deputy)) deputy = null;
      else seen.add(deputy);
    }

    const members: string[] = [];
    for (const mId of g.memberStudentIds || []) {
      if (mId && !seen.has(mId)) {
        seen.add(mId);
        members.push(mId);
      }
    }

    return {
      ...g,
      leaderStudentId: leader,
      deputyStudentId: deputy,
      memberStudentIds: members,
    };
  });
}
