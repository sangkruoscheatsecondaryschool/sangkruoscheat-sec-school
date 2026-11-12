import { kvGet, kvSet } from '@/lib/kvService';
import { StudentWithClass, updateStudent } from '@/services/studentsService';

export interface StudentEnrollmentRecord {
  id: string;
  studentId: string;
  studentCode: string;
  studentNameKh: string;
  gender: string;
  fromYearId: string;
  fromYearName: string;
  fromClassId: string;
  fromClassName: string;
  toYearId?: string | null;
  toYearName?: string | null;
  toClassId?: string | null;
  toClassName?: string | null;
  decision: 'promoted' | 'repeated' | 'graduated' | 'dropped';
  decisionLabelKh: string;
  annualAvg50?: number | null;
  promotedAt: string;
  promotedBy: string;
  note?: string;
}

const ENROLLMENT_HISTORY_KEY = 'student_enrollment_history';

export async function fetchEnrollmentHistory(): Promise<StudentEnrollmentRecord[]> {
  return kvGet<StudentEnrollmentRecord[]>(ENROLLMENT_HISTORY_KEY, []);
}

export async function saveEnrollmentHistoryRecord(record: StudentEnrollmentRecord): Promise<void> {
  const current = await fetchEnrollmentHistory();
  const updated = [record, ...current.filter((r) => r.id !== record.id)];
  await kvSet(ENROLLMENT_HISTORY_KEY, updated);
}

export interface PromotionItem {
  student: StudentWithClass;
  decision: 'promoted' | 'repeated' | 'graduated' | 'dropped';
  targetClassId?: string | null;
  targetClassName?: string | null;
  annualAvg50?: number | null;
}

export interface ExecutePromotionParams {
  fromYearId: string;
  fromYearName: string;
  fromClassId: string;
  fromClassName: string;
  toYearId?: string | null;
  toYearName?: string | null;
  defaultTargetClassId?: string | null;
  defaultTargetClassName?: string | null;
  defaultRepeatClassId?: string | null;
  defaultRepeatClassName?: string | null;
  items: PromotionItem[];
  promotedBy: string;
}

export async function executePromotionBatch(
  params: ExecutePromotionParams
): Promise<{ success: boolean; count: number; error?: string }> {
  try {
    const existingHistory = await fetchEnrollmentHistory();
    const newRecords: StudentEnrollmentRecord[] = [];
    const nowIso = new Date().toISOString();
    const fromGradeMatch = params.fromClassName?.match(/\d+/);
    const fromGrade = fromGradeMatch ? fromGradeMatch[0] : undefined;

    for (const item of params.items) {
      const targetClassId =
        item.targetClassId ||
        (item.decision === 'repeated' ? params.defaultRepeatClassId || params.defaultTargetClassId : params.defaultTargetClassId);
      const targetClassName =
        item.targetClassName ||
        (item.decision === 'repeated' ? params.defaultRepeatClassName || params.defaultTargetClassName : params.defaultTargetClassName);

      let decisionLabel = 'ឡើងថ្នាក់';
      if (item.decision === 'repeated') decisionLabel = 'ត្រួតថ្នាក់';
      if (item.decision === 'graduated') decisionLabel = 'បញ្ចប់ការសិក្សា';
      if (item.decision === 'dropped') decisionLabel = 'ឈប់រៀន';

      // 1. Prepare history entry
      const rec: StudentEnrollmentRecord = {
        id: `prom_${item.student.id}_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
        studentId: item.student.id,
        studentCode: item.student.student_code,
        studentNameKh: item.student.name_kh,
        gender: item.student.gender,
        fromYearId: params.fromYearId,
        fromYearName: params.fromYearName,
        fromClassId: params.fromClassId,
        fromClassName: params.fromClassName,
        toYearId: params.toYearId || null,
        toYearName: params.toYearName || null,
        toClassId: item.decision === 'promoted' || item.decision === 'repeated' ? targetClassId : null,
        toClassName: item.decision === 'promoted' || item.decision === 'repeated' ? targetClassName : null,
        decision: item.decision,
        decisionLabelKh: decisionLabel,
        annualAvg50: item.annualAvg50 ?? null,
        promotedAt: nowIso,
        promotedBy: params.promotedBy,
      };
      newRecords.push(rec);

      // 2. Update Student natively in `students` table via updateStudent (with automatic schema fallback)
      if (item.decision === 'promoted') {
        await updateStudent(item.student.id, {
          ...(targetClassId ? { class_id: targetClassId } : {}),
          status: 'active',
          student_condition: 'new',
          enrollment_type: 'new',
          dropout_status: 'active',
          dropout_semester: null,
          dropout_reason: null,
          ...(fromGrade ? { previous_grade: fromGrade } : {}),
        });
      } else if (item.decision === 'repeated') {
        await updateStudent(item.student.id, {
          ...(targetClassId ? { class_id: targetClassId } : {}),
          status: 'active',
          student_condition: 'repeating',
          enrollment_type: 'repeating',
          dropout_status: 'active',
          dropout_semester: null,
          dropout_reason: null,
          ...(fromGrade ? { previous_grade: fromGrade } : {}),
        });
      } else if (item.decision === 'graduated') {
        await updateStudent(item.student.id, {
          status: 'graduated',
          student_condition: 'graduated',
          dropout_status: 'active',
          dropout_semester: null,
          dropout_reason: null,
        });
      } else if (item.decision === 'dropped') {
        const dropCondition =
          item.student.student_condition &&
          (item.student.student_condition === 'dropout_sem1' ||
            item.student.student_condition === 'dropout_sem2' ||
            item.student.student_condition === 'transferred_out' ||
            item.student.student_condition === 'dropped')
            ? item.student.student_condition
            : 'dropped';
        await updateStudent(item.student.id, {
          status: 'dropped',
          student_condition: dropCondition,
          dropout_status: dropCondition === 'dropped' ? 'dropped' : dropCondition,
        });
      }
    }

    // Save combined promotion history
    const updatedHistory = [...newRecords, ...existingHistory];
    await kvSet(ENROLLMENT_HISTORY_KEY, updatedHistory);

    return { success: true, count: newRecords.length };
  } catch (err: any) {
    console.error('Promotion batch failed:', err);
    return { success: false, count: 0, error: err?.message || 'បរាជ័យក្នុងការបញ្ជូនឡើងថ្នាក់' };
  }
}
