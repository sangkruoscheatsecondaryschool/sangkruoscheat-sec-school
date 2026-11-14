import { kvGet, kvSet } from '@/lib/kvService';

export interface ClassMonitorRecord {
  classId: string;
  className: string;
  studentId: string;
  studentNameKh: string;
  username: string;
  password: string;
  createdAt: string;
  updatedAt: string;
}

const REGISTRY_KEY = 'class_monitors_registry';

/**
 * Returns all saved class monitor accounts from app_kv.
 */
export async function getAllClassMonitors(): Promise<Record<string, ClassMonitorRecord>> {
  return kvGet<Record<string, ClassMonitorRecord>>(REGISTRY_KEY, {});
}

/**
 * Fetch monitor by classroom ID.
 */
export async function fetchClassMonitor(classId: string): Promise<ClassMonitorRecord | null> {
  if (!classId) return null;
  const registry = await getAllClassMonitors();
  return registry[classId] || null;
}

/**
 * Save or update class monitor account. Persists to app_kv and memory cache.
 */
export async function saveClassMonitor(record: ClassMonitorRecord): Promise<boolean> {
  if (!record.classId) return false;
  const registry = { ...(await getAllClassMonitors()) };
  registry[record.classId] = {
    ...record,
    updatedAt: new Date().toISOString(),
  };
  return kvSet(REGISTRY_KEY, registry);
}

/**
 * Delete a class monitor account.
 */
export async function deleteClassMonitor(classId: string): Promise<boolean> {
  if (!classId) return false;
  const registry = { ...(await getAllClassMonitors()) };
  delete registry[classId];
  return kvSet(REGISTRY_KEY, registry);
}

/**
 * Lookup monitor by login credentials.
 */
export async function findMonitorByCredentials(
  usernameOrEmail: string,
  pass: string
): Promise<ClassMonitorRecord | null> {
  const registry = await getAllClassMonitors();
  const cleanInput = usernameOrEmail.trim().toLowerCase().replace('@school.local', '');

  for (const monitor of Object.values(registry)) {
    const cleanMonitorUser = monitor.username.trim().toLowerCase();
    if ((cleanMonitorUser === cleanInput || `${cleanMonitorUser}@school.local` === cleanInput) && monitor.password === pass) {
      return monitor;
    }
  }
  return null;
}

// ============================================================
// Class Leadership (ប្រធានថ្នាក់ ១ នាក់ + អនុប្រធានថ្នាក់ ២ នាក់)
// ============================================================

export interface ClassLeadershipRecord {
  classId: string;
  className: string;
  monitorStudentId: string | null;
  viceMonitorStudentIds: string[]; // Up to 2 vice monitors
  excludeLeadersFromCleaning: boolean;
  updatedBy?: string;
  updatedAt?: string;
}

const LEADERSHIP_REGISTRY_KEY = 'class_leadership_registry';

export async function getAllClassLeadership(): Promise<Record<string, ClassLeadershipRecord>> {
  return kvGet<Record<string, ClassLeadershipRecord>>(LEADERSHIP_REGISTRY_KEY, {});
}

export async function fetchClassLeadership(
  classId: string,
  className = ''
): Promise<ClassLeadershipRecord> {
  if (!classId) {
    return {
      classId: '',
      className,
      monitorStudentId: null,
      viceMonitorStudentIds: [],
      excludeLeadersFromCleaning: true,
    };
  }

  const registry = await getAllClassLeadership();
  const existing = registry[classId];
  if (existing) {
    return {
      ...existing,
      viceMonitorStudentIds: Array.isArray(existing.viceMonitorStudentIds)
        ? existing.viceMonitorStudentIds.slice(0, 2)
        : [],
      excludeLeadersFromCleaning: existing.excludeLeadersFromCleaning ?? true,
    };
  }

  // Fallback to existing class monitor login record if present
  const monitor = await fetchClassMonitor(classId);
  return {
    classId,
    className: className || monitor?.className || '',
    monitorStudentId: monitor?.studentId || null,
    viceMonitorStudentIds: [],
    excludeLeadersFromCleaning: true,
  };
}

export async function saveClassLeadership(record: ClassLeadershipRecord): Promise<boolean> {
  if (!record.classId) return false;
  const registry = { ...(await getAllClassLeadership()) };
  const uniqueVices = Array.from(
    new Set((record.viceMonitorStudentIds || []).filter((id) => id && id !== record.monitorStudentId))
  ).slice(0, 2);

  registry[record.classId] = {
    ...record,
    monitorStudentId: record.monitorStudentId || null,
    viceMonitorStudentIds: uniqueVices,
    excludeLeadersFromCleaning: record.excludeLeadersFromCleaning ?? true,
    updatedAt: new Date().toISOString(),
  };
  return kvSet(LEADERSHIP_REGISTRY_KEY, registry);
}

export function getLeaderStudentIds(leadership?: ClassLeadershipRecord | null): string[] {
  if (!leadership) return [];
  const ids = [leadership.monitorStudentId, ...(leadership.viceMonitorStudentIds || [])].filter(
    (id): id is string => Boolean(id)
  );
  return Array.from(new Set(ids));
}
