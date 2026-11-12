import { kvGet, kvSet } from '@/lib/kvService';

export interface MonthLockItem {
  monthId: string;
  isLocked: boolean;
  deadline?: string | null; // e.g. '2026-11-20T23:59'
  lockedBy?: string | null;
  lockedAt?: string | null;
  unlockedBy?: string | null;
  unlockedAt?: string | null;
  reason?: string | null;
}

const SCORE_LOCKS_KEY = 'school_score_locks';

export async function fetchScoreLocks(): Promise<Record<string, MonthLockItem>> {
  return kvGet<Record<string, MonthLockItem>>(SCORE_LOCKS_KEY, {});
}

export async function saveScoreLock(
  monthId: string,
  updates: Partial<MonthLockItem>
): Promise<Record<string, MonthLockItem>> {
  const current = await fetchScoreLocks();
  const existing = current[monthId] || {
    monthId,
    isLocked: false,
    deadline: null,
  };

  const updated: MonthLockItem = {
    ...existing,
    ...updates,
    monthId,
  };

  const newConfig = {
    ...current,
    [monthId]: updated,
  };

  await kvSet(SCORE_LOCKS_KEY, newConfig);
  return newConfig;
}

export function evaluateMonthLock(
  monthId: string,
  locks: Record<string, MonthLockItem>
): {
  isLocked: boolean;
  isPastDeadline: boolean;
  deadlineDisplay?: string;
  reason: string;
} {
  const item = locks[monthId];
  if (!item) {
    return {
      isLocked: false,
      isPastDeadline: false,
      reason: 'បើកទូលាយ (Open)',
    };
  }

  // 1. Explicit manual lock
  if (item.isLocked) {
    return {
      isLocked: true,
      isPastDeadline: false,
      deadlineDisplay: item.deadline ? new Date(item.deadline).toLocaleString('km-KH') : undefined,
      reason: item.reason || 'ត្រូវបានចាក់សោរដោយគណៈគ្រប់គ្រង',
    };
  }

  // 2. Deadline check
  if (item.deadline) {
    const deadlineDate = new Date(item.deadline);
    const now = new Date();
    if (now > deadlineDate) {
      return {
        isLocked: true,
        isPastDeadline: true,
        deadlineDisplay: deadlineDate.toLocaleString('km-KH'),
        reason: `ហួសកាលបរិច្ឆេទកំណត់បញ្ចូលពិន្ទុ (ត្រឹម ${deadlineDate.toLocaleString('km-KH')})`,
      };
    }

    return {
      isLocked: false,
      isPastDeadline: false,
      deadlineDisplay: deadlineDate.toLocaleString('km-KH'),
      reason: `ផុតកំណត់ត្រឹម ${deadlineDate.toLocaleString('km-KH')}`,
    };
  }

  return {
    isLocked: false,
    isPastDeadline: false,
    reason: 'បើកទូលាយ (Open)',
  };
}
