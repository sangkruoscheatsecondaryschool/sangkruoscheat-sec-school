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
