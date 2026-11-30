import { useState, useMemo, useEffect, useRef } from 'react';
import { useBlocker } from 'react-router-dom';
import { km } from '@/locales/km';
import { toKhmerNum } from '@/lib/khmerNumerals';
import { UnsavedChangesDialog } from '@/components/common/UnsavedChangesDialog';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Select } from '@/components/ui/select';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import {
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
} from '@/components/ui/table';
import {
  StudentScoreRecord,
  computeScoreDetails,
  assignRanks,
  getKhmerGradeBadgeClass,
  getEnglishGradeBadgeClass,
  exportScoreResultsToExcel,
} from '@/lib/gradingService';
import { MobileNumericKeypadModal } from '@/components/grades/MobileNumericKeypadModal';
import { ScoreExcelModal } from '@/components/grades/ScoreExcelModal';
import {
  saveBatchScores,
  fetchScoresByClassAndSubject,
  fetchTermMonths,
  TermMonthItem,
  ScoreItem,
} from '@/services/scoresService';
import { fetchClasses, ClassItem } from '@/services/classesService';
import { fetchSubjects, SubjectItem } from '@/services/subjectsService';
import { fetchStudents, StudentWithClass } from '@/services/studentsService';
import { fetchAssignments, AssignmentItem } from '@/services/assignmentsService';
import { useAcademicYear } from '@/hooks/useAcademicYear';
import { useAuth } from '@/contexts/AuthContext';
import {
  fetchScoreLocks,
  evaluateMonthLock,
  MonthLockItem,
} from '@/services/scoreLockService';
import { ScoreLockModal } from '@/components/scores/ScoreLockModal';
import {
  Save,
  Check,
  AlertTriangle,
  Download,
  FileSpreadsheet,
  Smartphone,
  LayoutGrid,
  List,
  Search,
  CheckCircle2,
  X,
  Users,
  Award,
  TrendingUp,
  Lock,
  Unlock,
  UserCheck,
} from 'lucide-react';

export function ScoreEntryPage() {
  const { profile, isPrincipalOrAssistant, isSuperAdmin } = useAuth();
  const { activeYearId } = useAcademicYear();
  const [classes, setClasses] = useState<ClassItem[]>([]);
  const [subjects, setSubjects] = useState<SubjectItem[]>([]);
  const [assignments, setAssignments] = useState<AssignmentItem[]>([]);
  const [termMonths, setTermMonths] = useState<TermMonthItem[]>([]);
  const [students, setStudents] = useState<StudentWithClass[]>([]);

  const [selectedClassId, setSelectedClassId] = useState<string>('');
  const [selectedSubjectId, setSelectedSubjectId] = useState<string>('');
  const [selectedTermMonthId, setSelectedTermMonthId] = useState<string>('');
  const [searchTerm, setSearchTerm] = useState('');
  const [viewMode, setViewMode] = useState<'matrix' | 'cards'>(() =>
    typeof window !== 'undefined' && window.innerWidth < 768 ? 'cards' : 'matrix'
  );
  const [, setLoading] = useState(true);

  // Score Lock states
  const [scoreLocks, setScoreLocks] = useState<Record<string, MonthLockItem>>({});
  const [lockModalOpen, setLockModalOpen] = useState(false);

  // Load Score Locks
  useEffect(() => {
    fetchScoreLocks().then(setScoreLocks).catch(console.warn);
  }, []);

  const canManageLock = isSuperAdmin || isPrincipalOrAssistant;
  const lockEvaluation = useMemo(
    () => evaluateMonthLock(selectedTermMonthId, scoreLocks),
    [selectedTermMonthId, scoreLocks]
  );
  const isLockedForCurrentUser = lockEvaluation.isLocked && !canManageLock;

  // Key-value store of scores: key = studentId -> score_value
  const [scoresDb, setScoresDb] = useState<Record<string, number | null>>({});
  // Server-persisted snapshot to accurately detect unsaved changes (even after keypad/excel apply)
  const [savedScoresSnapshot, setSavedScoresSnapshot] = useState<Record<string, number | null>>({});
  // Local inputs state for fast typing: key = studentId -> string
  const [localInputs, setLocalInputs] = useState<Record<string, string>>({});

  // Unsaved-changes guard states (MS Office style Save / Don't Save / Cancel)
  const [pendingFilterChange, setPendingFilterChange] = useState<{
    type: 'class' | 'subject' | 'month';
    value: string;
  } | null>(null);
  const [savingBeforeLeave, setSavingBeforeLeave] = useState(false);
  const bypassBlockerRef = useRef(false);

  // Modals state
  const [keypadOpen, setKeypadOpen] = useState(false);
  const [keypadStudentIndex, setKeypadStudentIndex] = useState(0);
  const [excelModalOpen, setExcelModalOpen] = useState(false);

  // Notifications
  const [savedSuccess, setSavedSuccess] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 3500);
  };

  // 1. Initial Load of Metadata (Classes, Subjects, Term Months) when activeYearId changes
  useEffect(() => {
    if (!activeYearId) return;
    async function loadMeta() {
      setLoading(true);
      try {
        const [cList, sList, mList, aList] = await Promise.all([
          fetchClasses(activeYearId),
          fetchSubjects(),
          fetchTermMonths(activeYearId),
          fetchAssignments(activeYearId),
        ]);
        const activeSubs = sList.filter((s) => s.active !== false);
        setClasses(cList);
        setSubjects(activeSubs);
        setTermMonths(mList);
        setAssignments(aList);

        setSelectedClassId(cList[0]?.id || '');
        if (activeSubs.length > 0 && !selectedSubjectId) {
          setSelectedSubjectId(activeSubs[0].id || '');
        }
        setSelectedTermMonthId(mList[0]?.id || '');
        if (cList.length === 0) {
          setStudents([]);
        }
      } catch (err) {
        console.error('Failed to load initial metadata:', err);
      } finally {
        setLoading(false);
      }
    }
    loadMeta();
  }, [activeYearId]);

  // 2. Load Students when selectedClassId changes
  useEffect(() => {
    if (!selectedClassId) return;
    async function loadClassStudents() {
      try {
        const stuList = await fetchStudents(selectedClassId);
        setStudents(stuList);
      } catch (err) {
        console.error('Failed to load students for class:', err);
      }
    }
    loadClassStudents();
  }, [selectedClassId]);

  const currentPeriod = useMemo(() => {
    const tm = termMonths.find((m) => m.id === selectedTermMonthId);
    const mNum = tm?.month_number || 10;
    const termNumber = tm?.term_number || (mNum >= 2 && mNum <= 7 ? 2 : 1);
    return {
      id: tm?.id || '',
      nameKh: tm?.month_name_kh || '',
      isSemesterExam: tm?.is_semester_exam || false,
      termNumber,
    };
  }, [termMonths, selectedTermMonthId]);

  // Filter eligible students based on Dropout status & current semester:
  // 1. If dropped in Semester 1 (dropout_sem1) -> NEVER show in score entry (neither Sem 1 nor Sem 2)
  // 2. If dropped in Semester 2 (dropout_sem2) -> SHOW in Semester 1, HIDE in Semester 2
  // 3. If standard dropped / transferred_out -> HIDE
  const eligibleStudents = useMemo(() => {
    return students.filter((stu) => {
      if (stu.dropout_status === 'dropout_sem1') {
        return false;
      }
      if (stu.dropout_status === 'dropout_sem2') {
        return currentPeriod.termNumber === 1;
      }
      if (stu.status === 'dropped' || stu.dropout_status === 'dropped') {
        return false;
      }
      if (stu.dropout_status === 'transferred_out') {
        return false;
      }
      return true;
    });
  }, [students, currentPeriod.termNumber]);

  const hiddenDropoutCount = students.length - eligibleStudents.length;

  // 3. Load Scores when Class, Subject, TermMonth, or Students change
  useEffect(() => {
    if (!selectedTermMonthId || !selectedSubjectId || eligibleStudents.length === 0) {
      setScoresDb({});
      setSavedScoresSnapshot({});
      setLocalInputs({});
      return;
    }

    async function loadScores() {
      try {
        const studentIds = eligibleStudents.map((s) => s.id);
        const existing = await fetchScoresByClassAndSubject(
          selectedTermMonthId,
          selectedSubjectId,
          studentIds
        );
        setScoresDb(existing);
        setSavedScoresSnapshot(existing);

        const newInputs: Record<string, string> = {};
        studentIds.forEach((id) => {
          if (existing[id] !== undefined && existing[id] !== null) {
            newInputs[id] = String(existing[id]);
          }
        });
        setLocalInputs(newInputs);
      } catch (err) {
        console.error('Failed to load scores:', err);
      }
    }
    loadScores();
  }, [selectedTermMonthId, selectedSubjectId, eligibleStudents]);

  const isManager = isSuperAdmin || isPrincipalOrAssistant;

  // 1. Classes accessible to the current user
  const allowedClasses = useMemo(() => {
    if (isManager) return classes;
    const myTeacherId = profile?.id;
    const myNameKh = profile?.full_name_kh?.trim();

    const filtered = classes.filter((c) => {
      const isHomeroom =
        (myTeacherId && c.homeroom_teacher_id === myTeacherId) ||
        (myNameKh && c.homeroom?.trim() === myNameKh);
      const teachesInClass = assignments.some(
        (a) =>
          ((myTeacherId && a.teacher_id === myTeacherId) ||
            (myNameKh && a.teacher_name?.trim() === myNameKh)) &&
          a.class_id === c.id
      );
      return isHomeroom || teachesInClass;
    });

    return filtered.length > 0 ? filtered : classes;
  }, [classes, assignments, isManager, profile]);

  // Ensure selectedClassId is always within allowedClasses
  useEffect(() => {
    if (allowedClasses.length > 0 && !allowedClasses.some((c) => c.id === selectedClassId)) {
      setSelectedClassId(allowedClasses[0].id);
    }
  }, [allowedClasses, selectedClassId]);

  const currentClass = useMemo(
    () => classes.find((c) => c.id === selectedClassId) || allowedClasses[0] || classes[0],
    [classes, allowedClasses, selectedClassId]
  );

  // 2. Check if current user is the homeroom teacher of the currently selected class
  const isHomeroomForSelectedClass = useMemo(() => {
    if (isManager) return true;
    if (!currentClass || !profile) return false;
    const myTeacherId = profile.id;
    const myNameKh = profile.full_name_kh?.trim();
    return Boolean(
      (myTeacherId && currentClass.homeroom_teacher_id === myTeacherId) ||
      (myNameKh && currentClass.homeroom?.trim() === myNameKh)
    );
  }, [currentClass, profile, isManager]);

  // 3. Subjects allowed for score entry in the currently selected class
  // Rule:
  // - If Homeroom teacher (or Manager): ALL subjects in this class can be entered!
  // - If Subject teacher only: ONLY assigned subjects in this class can be entered!
  const allowedSubjects = useMemo(() => {
    if (isManager || isHomeroomForSelectedClass) {
      return subjects;
    }
    const myTeacherId = profile?.id;
    const myNameKh = profile?.full_name_kh?.trim();
    const mySubjectIds = new Set(
      assignments
        .filter(
          (a) =>
            ((myTeacherId && a.teacher_id === myTeacherId) ||
              (myNameKh && a.teacher_name?.trim() === myNameKh)) &&
            a.class_id === selectedClassId
        )
        .map((a) => a.subject_id)
    );
    const filtered = subjects.filter((s) => s.id && mySubjectIds.has(s.id));
    return filtered.length > 0 ? filtered : subjects;
  }, [subjects, assignments, isManager, isHomeroomForSelectedClass, selectedClassId, profile]);

  // Auto-switch selectedSubjectId if not in allowedSubjects
  useEffect(() => {
    if (allowedSubjects.length > 0 && !allowedSubjects.some((s) => s.id === selectedSubjectId)) {
      setSelectedSubjectId(allowedSubjects[0].id || '');
    }
  }, [allowedSubjects, selectedSubjectId]);

  const canEditCurrentSubject = useMemo(() => {
    if (isManager || isHomeroomForSelectedClass) return true;
    return allowedSubjects.some((s) => s.id === selectedSubjectId);
  }, [isManager, isHomeroomForSelectedClass, allowedSubjects, selectedSubjectId]);

  const currentSubject = useMemo(() => {
    const s = subjects.find((sub) => sub.id === selectedSubjectId);
    const grade = currentClass?.grade_level || 7;
    const maxScore =
      grade === 8
        ? s?.maxG8 || 100
        : grade === 9
        ? s?.maxG9 || 100
        : s?.maxG7 || 100;
    return {
      id: s?.id || '',
      code: s?.code || '',
      nameKh: s?.subject_name || s?.name || '',
      maxScore,
    };
  }, [subjects, selectedSubjectId, currentClass]);

  // Combine real eligible students with scores and calculate rankings
  const studentRecords: StudentScoreRecord[] = useMemo(() => {
    const rawList = eligibleStudents.map((stu) => {
      const savedScore = scoresDb[stu.id] ?? null;
      const rawInput =
        localInputs[stu.id] !== undefined
          ? localInputs[stu.id]
          : savedScore !== null
          ? String(savedScore)
          : '';
      const numScore = rawInput === '' ? null : parseFloat(rawInput);
      const validScore =
        numScore !== null && !isNaN(numScore)
          ? Math.min(Math.max(numScore, 0), currentSubject.maxScore)
          : null;
      const details = computeScoreDetails(validScore, currentSubject.maxScore);

      return {
        id: stu.id,
        studentCode: stu.student_code,
        nameKh: stu.name_kh,
        nameEn: stu.name_en || '',
        gender: stu.gender as 'ប្រុស' | 'ស្រី',
        score: validScore,
        rawInput,
        percentage: details.percentage,
        khmerGrade: details.khmerGrade,
        englishGrade: details.englishGrade,
      };
    });

    return assignRanks(rawList);
  }, [students, scoresDb, localInputs, currentSubject.maxScore]);

  // Filtered for search
  const filteredRecords = useMemo(() => {
    if (!searchTerm.trim()) return studentRecords;
    const q = searchTerm.trim().toLowerCase();
    return studentRecords.filter(
      (r) =>
        r.nameKh.toLowerCase().includes(q) ||
        (r.nameEn && r.nameEn.toLowerCase().includes(q)) ||
        r.studentCode.toLowerCase().includes(q)
    );
  }, [studentRecords, searchTerm]);

  // Statistics
  const scoredCount = studentRecords.filter((r) => r.score !== null).length;
  const totalStudents = studentRecords.length;
  const avgScore =
    scoredCount > 0
      ? Math.round((studentRecords.reduce((acc, r) => acc + (r.score || 0), 0) / scoredCount) * 10) /
        10
      : 0;
  const avgPercentage =
    currentSubject.maxScore > 0 ? Math.round((avgScore / currentSubject.maxScore) * 100) : 0;
  const passCount = studentRecords.filter((r) => r.percentage != null && r.percentage >= 50).length;
  const passRate = scoredCount > 0 ? Math.round((passCount / scoredCount) * 100) : 0;

  const validScores = studentRecords
    .map((r) => r.score)
    .filter((s): s is number => s !== null && s !== undefined);
  const maxRecordedScore = validScores.length > 0 ? Math.max(...validScores) : 0;
  const minRecordedScore = validScores.length > 0 ? Math.min(...validScores) : 0;

  // Unsaved edits detection & navigation/tab-close guards
  const dirtyCount = useMemo(() => {
    if (isLockedForCurrentUser || !canEditCurrentSubject) return 0;
    return studentRecords.filter((r) => {
      const currentVal = r.score ?? null;
      const savedVal = savedScoresSnapshot[r.id] ?? null;
      if (currentVal === null && savedVal === null) return false;
      if (currentVal === null || savedVal === null) return true;
      return Math.abs(currentVal - savedVal) > 0.001;
    }).length;
  }, [studentRecords, savedScoresSnapshot, isLockedForCurrentUser, canEditCurrentSubject]);

  const hasUnsavedChanges = dirtyCount > 0;

  // Browser tab close / reload warning
  useEffect(() => {
    if (!hasUnsavedChanges) return;
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [hasUnsavedChanges]);

  // In-app route navigation / browser Back-button blocker
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      !bypassBlockerRef.current &&
      hasUnsavedChanges &&
      currentLocation.pathname !== nextLocation.pathname
  );

  // Handlers
  const handleInputChange = (studentId: string, val: string) => {
    if (isLockedForCurrentUser || !canEditCurrentSubject) return;
    if (val === '' || /^\d*\.?\d*$/.test(val)) {
      setLocalInputs((prev) => ({ ...prev, [studentId]: val }));
      setSavedSuccess(false);
    }
  };

  const handleUpdateScoreFromKeypad = (studentId: string, score: number | null) => {
    if (isLockedForCurrentUser || !canEditCurrentSubject) return;
    setScoresDb((prev) => ({ ...prev, [studentId]: score }));
    setLocalInputs((prev) => ({ ...prev, [studentId]: score !== null ? String(score) : '' }));
  };

  const handleSaveAll = async (): Promise<boolean> => {
    if (isLockedForCurrentUser) {
      alert(`ការបញ្ចូលពិន្ទុត្រូវបានចាក់សោរ! ${lockEvaluation.reason}`);
      return false;
    }
    if (!canEditCurrentSubject) {
      alert('លោកគ្រូ-អ្នកគ្រូគ្មានសិទ្ធិបញ្ចូលពិន្ទុសម្រាប់មុខវិជ្ជានេះទេ!');
      return false;
    }
    if (!selectedSubjectId || !selectedTermMonthId) {
      alert('សូមជ្រើសរើសមុខវិជ្ជា និងខែប្រឡងជាមុន!');
      return false;
    }

    const newDb = { ...scoresDb };
    studentRecords.forEach((r) => {
      newDb[r.id] = r.score ?? null;
    });
    setScoresDb(newDb);

    const payload: ScoreItem[] = studentRecords
      .filter((r) => r.score !== null && r.score !== undefined)
      .map((r) => ({
        student_id: r.id,
        subject_id: selectedSubjectId,
        term_month_id: selectedTermMonthId,
        score_value: r.score as number,
        score_type: currentPeriod.isSemesterExam ? 'semester_exam' : 'monthly',
      }));

    const ok = await saveBatchScores(payload);
    if (ok) {
      setSavedScoresSnapshot(newDb);
      setSavedSuccess(true);
      showToast('រក្សាទុកទិន្នន័យក្នុងម៉ាស៊ីនមេដោយជោគជ័យ');
      setTimeout(() => setSavedSuccess(false), 3000);
      return true;
    } else {
      showToast('មានបញ្ហាក្នុងការរក្សាទុកទិន្នន័យ');
      return false;
    }
  };

  const applyFilterChange = (change: { type: 'class' | 'subject' | 'month'; value: string }) => {
    setLocalInputs({});
    if (change.type === 'class') setSelectedClassId(change.value);
    else if (change.type === 'subject') setSelectedSubjectId(change.value);
    else if (change.type === 'month') setSelectedTermMonthId(change.value);
  };

  const requestFilterChange = (type: 'class' | 'subject' | 'month', value: string) => {
    if (
      (type === 'class' && value === selectedClassId) ||
      (type === 'subject' && value === selectedSubjectId) ||
      (type === 'month' && value === selectedTermMonthId)
    ) {
      return;
    }
    if (hasUnsavedChanges) {
      setPendingFilterChange({ type, value });
    } else {
      applyFilterChange({ type, value });
    }
  };

  const handleUnsavedSaveAndContinue = async () => {
    setSavingBeforeLeave(true);
    try {
      const ok = await handleSaveAll();
      if (!ok) return;
      if (pendingFilterChange) {
        const next = pendingFilterChange;
        setPendingFilterChange(null);
        applyFilterChange(next);
      } else if (blocker.state === 'blocked') {
        bypassBlockerRef.current = true;
        blocker.proceed();
      }
    } finally {
      setSavingBeforeLeave(false);
    }
  };

  const handleUnsavedDiscardAndContinue = () => {
    if (pendingFilterChange) {
      const next = pendingFilterChange;
      setPendingFilterChange(null);
      applyFilterChange(next);
    } else if (blocker.state === 'blocked') {
      bypassBlockerRef.current = true;
      blocker.proceed();
    }
  };

  const handleUnsavedCancel = () => {
    setPendingFilterChange(null);
    if (blocker.state === 'blocked') {
      blocker.reset();
    }
  };

  const handleApplyExcelScores = (imported: { id: string; score: number }[]) => {
    const newDb = { ...scoresDb };
    const newInputs = { ...localInputs };
    imported.forEach((item) => {
      newDb[item.id] = item.score;
      newInputs[item.id] = String(item.score);
    });
    setScoresDb(newDb);
    setLocalInputs(newInputs);
    showToast(`បាននាំចូលពិន្ទុចំនួន ${toKhmerNum(imported.length)} នាក់ដោយជោគជ័យ!`);
  };

  const handleOpenKeypadForStudent = (studentId: string) => {
    if (isLockedForCurrentUser || !canEditCurrentSubject) return;
    const idx = studentRecords.findIndex((s) => s.id === studentId);
    setKeypadStudentIndex(idx >= 0 ? idx : 0);
    setKeypadOpen(true);
  };

  const handleExportExcelDirect = async () => {
    try {
      await exportScoreResultsToExcel({
        className: currentClass?.class_name || 'ថ្នាក់រៀន',
        subjectName: currentSubject.nameKh,
        maxScore: currentSubject.maxScore,
        periodName: currentPeriod.nameKh,
        students: studentRecords,
      });
      showToast('បានទាញយករបាយការណ៍លទ្ធផលពិន្ទុ Excel ដោយជោគជ័យ');
    } catch (e) {
      console.error(e);
      alert('មានបញ្ហាក្នុងការទាញយក Excel');
    }
  };

  return (
    <div className="space-y-6 pb-28 md:pb-10">
      {/* Toast Notification */}
      {toastMsg && (
        <div className="fixed bottom-36 md:bottom-6 right-4 md:right-6 z-50 flex items-center gap-2 px-4 py-3 bg-slate-900 text-white rounded-xl shadow-xl border border-slate-700 animate-in slide-in-from-bottom-3 duration-200 text-xs">
          <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
          <span className="font-medium">{toastMsg}</span>
          <button onClick={() => setToastMsg(null)} className="ml-2 text-slate-400 hover:text-white">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Page Header & Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight font-moul">
            {km.grading.title}
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            បញ្ចូលពិន្ទុសិស្សតាមថ្នាក់ មុខវិជ្ជា និងខែ គណនានិទ្ទេសខ្មែរ/អន្តរជាតិ និងចំណាត់ថ្នាក់ស្វ័យប្រវត្តិ
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {/* Export Excel */}
          <Button
            variant="outline"
            size="sm"
            onClick={handleExportExcelDirect}
            className="text-xs font-semibold border-slate-300 text-slate-700 hover:bg-slate-50"
          >
            <Download className="h-4 w-4 mr-1.5 text-blue-600" />
            ទាញយក Excel
          </Button>

          {/* Import Excel */}
          <Button
            variant="outline"
            size="sm"
            disabled={isLockedForCurrentUser || !canEditCurrentSubject}
            onClick={() => setExcelModalOpen(true)}
            className="text-xs font-semibold border-emerald-300 text-emerald-700 hover:bg-emerald-50 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <FileSpreadsheet className="h-4 w-4 mr-1.5 text-emerald-600" />
            នាំចូល Excel
          </Button>

          {/* Mobile Keypad Trigger */}
          <Button
            variant="outline"
            size="sm"
            disabled={isLockedForCurrentUser || !canEditCurrentSubject}
            onClick={() => {
              setKeypadStudentIndex(0);
              setKeypadOpen(true);
            }}
            className="text-xs font-semibold border-indigo-300 text-indigo-700 hover:bg-indigo-50 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <Smartphone className="h-4 w-4 mr-1.5 text-indigo-600" />
            ក្តារចុចទូរស័ព្ទ
          </Button>

          {/* Save All */}
          <Button
            size="sm"
            disabled={isLockedForCurrentUser || !canEditCurrentSubject}
            onClick={() => void handleSaveAll()}
            className={`text-xs font-semibold text-white shadow-xs transition-all ${
              isLockedForCurrentUser || !canEditCurrentSubject
                ? 'bg-slate-400 cursor-not-allowed'
                : savedSuccess
                ? 'bg-emerald-600 hover:bg-emerald-700'
                : hasUnsavedChanges
                ? 'bg-amber-600 hover:bg-amber-700 ring-2 ring-amber-300'
                : 'bg-blue-700 hover:bg-blue-800'
            }`}
          >
            {savedSuccess ? (
              <>
                <Check className="h-4 w-4 mr-1.5 text-emerald-200" />
                {km.grading.saveSuccess}
              </>
            ) : (
              <>
                <Save className="h-4 w-4 mr-1.5" />
                {hasUnsavedChanges
                  ? `រក្សាទុក (${toKhmerNum(dirtyCount)})`
                  : km.grading.saveAll}
              </>
            )}
          </Button>
        </div>
      </div>

      {/* Score Lock / Deadline Banner */}
      <div
        className={`rounded-2xl p-4 border flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs ${
          lockEvaluation.isLocked
            ? 'bg-rose-50/90 border-rose-200 text-rose-950'
            : lockEvaluation.deadlineDisplay
            ? 'bg-amber-50/90 border-amber-200 text-amber-950'
            : 'bg-emerald-50/90 border-emerald-200 text-emerald-950'
        }`}
      >
        <div className="flex items-center gap-3">
          <div
            className={`p-2.5 rounded-xl shrink-0 ${
              lockEvaluation.isLocked
                ? 'bg-rose-600 text-white shadow-sm'
                : lockEvaluation.deadlineDisplay
                ? 'bg-amber-500 text-white shadow-sm'
                : 'bg-emerald-600 text-white shadow-sm'
            }`}
          >
            {lockEvaluation.isLocked ? <Lock className="h-5 w-5" /> : <Unlock className="h-5 w-5" />}
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h4 className="font-bold text-sm font-moul">
                {lockEvaluation.isLocked ? 'ការបញ្ចូលពិន្ទុត្រូវបានចាក់សោរ' : 'ការបញ្ចូលពិន្ទុបើកដំណើរការ'}
              </h4>
              <Badge
                variant="outline"
                className={`text-[10px] font-sans ${
                  lockEvaluation.isLocked
                    ? 'border-rose-300 text-rose-700 bg-white'
                    : 'border-emerald-300 text-emerald-700 bg-white'
                }`}
              >
                {currentPeriod.nameKh}
              </Badge>
            </div>
            <p className="text-xs opacity-90 mt-0.5">
              {lockEvaluation.reason}
              {canManageLock && lockEvaluation.isLocked && ' (អ្នកគ្រប់គ្រងមានសិទ្ធិកែប្រែជានិច្ច)'}
            </p>
          </div>
        </div>

        {canManageLock && (
          <Button
            size="sm"
            onClick={() => setLockModalOpen(true)}
            className="text-xs font-semibold bg-white border border-slate-300 text-slate-800 hover:bg-slate-100 shadow-xs shrink-0"
          >
            <Lock className="h-3.5 w-3.5 mr-1.5 text-blue-600" />
            កំណត់ចាក់សោរ / Deadline
          </Button>
        )}
      </div>

      {/* Selectors Bar */}
      <Card className="border-slate-200 shadow-xs">
        <CardContent className="p-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {/* Class Selector */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {km.grading.selectClass}
              </label>
              <Select
                value={selectedClassId}
                onChange={(e) => requestFilterChange('class', e.target.value)}
                className="text-xs"
              >
                {allowedClasses.map((cls) => {
                  const isMyHomeroom =
                    !isManager &&
                    ((profile?.id && cls.homeroom_teacher_id === profile.id) ||
                      (profile?.full_name_kh && cls.homeroom?.trim() === profile.full_name_kh.trim()));
                  return (
                    <option key={cls.id} value={cls.id}>
                      ថ្នាក់ {cls.class_name} (កម្រិត {toKhmerNum(cls.grade_level)})
                      {isMyHomeroom ? ' ★ [បន្ទុកថ្នាក់]' : ''}
                    </option>
                  );
                })}
              </Select>
            </div>

            {/* Subject Selector */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {km.grading.selectSubject}
              </label>
              <Select
                value={selectedSubjectId}
                onChange={(e) => requestFilterChange('subject', e.target.value)}
                className="text-xs"
              >
                {allowedSubjects.map((subj) => (
                  <option key={subj.id} value={subj.id}>
                    {subj.subject_name} ({subj.code})
                  </option>
                ))}
              </Select>
            </div>

            {/* Evaluation Period Selector */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {km.grading.selectMonth}
              </label>
              <Select
                value={selectedTermMonthId}
                onChange={(e) => requestFilterChange('month', e.target.value)}
                className={`text-xs ${
                  currentPeriod.isSemesterExam
                    ? 'border-amber-400 bg-amber-50/40 text-amber-900 font-bold'
                    : ''
                }`}
              >
                {termMonths.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.month_name_kh} {p.is_semester_exam ? '★ (ប្រឡងឆមាស)' : '(ប្រចាំខែ)'}
                  </option>
                ))}
              </Select>
            </div>

            {/* Search Input */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                ស្វែងរកសិស្ស
              </label>
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                <Input
                  placeholder="ឈ្មោះ ឬអត្តលេខ..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="pl-9 text-xs"
                />
              </div>
            </div>
          </div>

          {/* Teacher Role & Privilege Status Banner */}
          {!isManager && (
            <div
              className={`mt-4 p-3.5 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs transition-all ${
                isHomeroomForSelectedClass
                  ? 'bg-gradient-to-r from-amber-50 to-orange-50 border-amber-200 text-amber-950'
                  : 'bg-gradient-to-r from-blue-50 to-indigo-50 border-blue-200 text-blue-950'
              }`}
            >
              <div className="flex items-center gap-3">
                <div
                  className={`p-2 rounded-xl shrink-0 ${
                    isHomeroomForSelectedClass
                      ? 'bg-amber-500 text-white shadow-sm'
                      : 'bg-blue-600 text-white shadow-sm'
                  }`}
                >
                  <UserCheck className="h-5 w-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h5 className="font-bold text-sm font-moul">
                      {isHomeroomForSelectedClass ? (
                        <span>គ្រូបន្ទុកថ្នាក់ {currentClass?.class_name} (សិទ្ធិពេញលេញ)</span>
                      ) : (
                        <span>គ្រូបង្រៀនមុខវិជ្ជា (ថ្នាក់ {currentClass?.class_name})</span>
                      )}
                    </h5>
                    <Badge
                      variant="outline"
                      className={`text-[10px] font-bold ${
                        isHomeroomForSelectedClass
                          ? 'border-amber-300 bg-white text-amber-800'
                          : 'border-blue-300 bg-white text-blue-800'
                      }`}
                    >
                      {isHomeroomForSelectedClass ? 'Homeroom Teacher' : 'Subject Teacher'}
                    </Badge>
                  </div>
                  <p className="text-[11px] opacity-90 mt-0.5">
                    {isHomeroomForSelectedClass
                      ? `ដោយសារលោកគ្រូ-អ្នកគ្រូជាគ្រូបន្ទុកថ្នាក់ ${currentClass?.class_name} ដូច្នេះលោកគ្រូ-អ្នកគ្រូមានសិទ្ធិបញ្ចូល និងកែប្រែពិន្ទុគ្រប់មុខវិជ្ជាទាំងអស់សម្រាប់ថ្នាក់នេះ។`
                      : `លោកគ្រូ-អ្នកគ្រូអាចជ្រើសរើស និងបញ្ចូលពិន្ទុបានតែលើមុខវិជ្ជាណាដែលលោកគ្រូ-អ្នកគ្រូទទួលបន្ទុកបង្រៀនក្នុងថ្នាក់ ${currentClass?.class_name} ប៉ុណ្ណោះ។`}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 self-end sm:self-center shrink-0">
                <span className="text-[11px] text-slate-500 font-medium">មុខវិជ្ជាអាចបញ្ចូលបាន៖</span>
                <Badge className={`font-sans text-xs font-bold ${
                  isHomeroomForSelectedClass
                    ? 'bg-amber-600 text-white'
                    : 'bg-blue-600 text-white'
                }`}>
                  {isHomeroomForSelectedClass ? `ទាំងអស់ (${toKhmerNum(subjects.length)})` : `${toKhmerNum(allowedSubjects.length)} មុខវិជ្ជា`}
                </Badge>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Amber Banner when Semester Exam is Selected */}
      {currentPeriod.isSemesterExam && (
        <div className="flex items-center justify-between p-3.5 rounded-2xl bg-gradient-to-r from-amber-50 to-orange-50 border border-amber-300 text-amber-900 text-xs shadow-xs">
          <div className="flex items-center gap-2.5">
            <div className="h-8 w-8 rounded-xl bg-amber-200 text-amber-800 flex items-center justify-center shrink-0">
              <AlertTriangle className="h-4 w-4" />
            </div>
            <div>
              <span className="font-bold block">
                {km.grading.examNotice}: កំពុងបញ្ចូលពិន្ទុ «{currentPeriod.nameKh}»
              </span>
              <span className="text-[11px] text-amber-800">
                ពិន្ទុប្រឡងឆមាសនេះនឹងត្រូវទាញយកដោយស្វ័យប្រវត្តិទៅគណនាមធ្យមភាគឆមាសរួម (ទម្ងន់ ៥០%)
              </span>
            </div>
          </div>
          <Badge className="bg-amber-600 text-white font-sans text-[10px] hidden sm:inline-flex">
            SEMESTER EXAM
          </Badge>
        </div>
      )}

      {/* KPI Metrics Banner */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="border-slate-200 shadow-xs">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs text-slate-500 font-medium">សិស្សបានបញ្ចូលពិន្ទុ</p>
              <p className="text-xl font-bold font-sans text-slate-900 mt-0.5">
                {toKhmerNum(scoredCount)} / {toKhmerNum(totalStudents)}{' '}
                <span className="text-xs font-normal font-sans text-slate-500">នាក់</span>
              </p>
            </div>
            <div className="h-10 w-10 rounded-xl bg-blue-50 text-blue-700 flex items-center justify-center">
              <Users className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="border-slate-200 shadow-xs">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs text-slate-500 font-medium">មធ្យមភាគពិន្ទុថ្នាក់</p>
              <p className="text-xl font-bold font-sans text-indigo-700 mt-0.5">
                {toKhmerNum(avgScore)}{' '}
                <span className="text-xs font-normal font-sans text-slate-500">
                  ({toKhmerNum(avgPercentage)}%)
                </span>
              </p>
            </div>
            <div className="h-10 w-10 rounded-xl bg-indigo-50 text-indigo-700 flex items-center justify-center">
              <TrendingUp className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="border-slate-200 shadow-xs">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs text-slate-500 font-medium">អត្រាជាប់ (≥ ៥០%)</p>
              <p className="text-xl font-bold font-sans text-emerald-700 mt-0.5">
                {toKhmerNum(passRate)}%{' '}
                <span className="text-xs font-normal font-sans text-slate-500">
                  ({toKhmerNum(passCount)} នាក់)
                </span>
              </p>
            </div>
            <div className="h-10 w-10 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center">
              <Award className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="border-slate-200 shadow-xs">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs text-slate-500 font-medium">ពិន្ទុខ្ពស់ / ទាបបំផុត</p>
              <p className="text-xl font-bold font-sans text-slate-900 mt-0.5">
                <span className="text-emerald-700">{toKhmerNum(maxRecordedScore)}</span>
                <span className="text-slate-300 mx-1.5">/</span>
                <span className="text-rose-700">{toKhmerNum(minRecordedScore)}</span>
              </p>
            </div>
            <div className="h-10 w-10 rounded-xl bg-slate-50 text-slate-700 flex items-center justify-center font-bold text-xs font-sans">
              MAX
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Main View Mode Selector & Tools */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 bg-slate-100 p-1 rounded-xl text-xs">
          <button
            type="button"
            onClick={() => setViewMode('matrix')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-medium transition-colors ${
              viewMode === 'matrix'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <List className="h-4 w-4" />
            តារាងពិន្ទុ (Matrix View)
          </button>
          <button
            type="button"
            onClick={() => setViewMode('cards')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-medium transition-colors ${
              viewMode === 'cards'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <LayoutGrid className="h-4 w-4" />
            កាតទូរស័ព្ទ (Cards View)
          </button>
        </div>

        <div className="flex items-center gap-2">
          {hiddenDropoutCount > 0 && (
            <span className="text-[11px] font-medium px-2.5 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200">
              បានលាក់សិស្សបោះបង់ {toKhmerNum(hiddenDropoutCount)} នាក់ (ចេញពី{currentPeriod.termNumber === 2 ? 'ឆមាសទី ២' : 'ឆមាសទី ១'})
            </span>
          )}
          <span className="text-xs text-slate-500">
            បង្ហាញសិស្ស <span className="font-bold text-slate-800">{toKhmerNum(filteredRecords.length)}</span> នាក់
          </span>
        </div>
      </div>

      {/* VIEW 1: MATRIX TABLE VIEW */}
      {viewMode === 'matrix' && (
        <Card className="border-slate-200 overflow-hidden shadow-xs">
          <Table>
            <TableHeader>
              <TableRow className="bg-slate-50/80">
                <TableHead className="w-12 text-center text-xs">ល.រ</TableHead>
                <TableHead className="text-xs">អត្តលេខ</TableHead>
                <TableHead className="text-xs">គោត្តនាម និងនាម</TableHead>
                <TableHead className="text-center text-xs">ភេទ</TableHead>
                <TableHead className="text-center text-xs w-36">
                  ពិន្ទុ (០ - {toKhmerNum(currentSubject.maxScore)})
                </TableHead>
                <TableHead className="text-center text-xs">ភាគរយ</TableHead>
                <TableHead className="text-center text-xs">និទ្ទេសខ្មែរ</TableHead>
                <TableHead className="text-center text-xs">និទ្ទេសអង់គ្លេស</TableHead>
                <TableHead className="text-center text-xs">ចំណាត់ថ្នាក់</TableHead>
                <TableHead className="text-right text-xs">ក្តារចុច</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredRecords.map((r, idx) => {
                const rawVal = r.rawInput || '';
                const numVal = rawVal === '' ? null : parseFloat(rawVal);
                const isOver = numVal !== null && numVal > currentSubject.maxScore;

                return (
                  <TableRow
                    key={r.id}
                    className={`hover:bg-slate-50/70 transition-colors ${
                      isOver ? 'bg-red-50/50' : ''
                    }`}
                  >
                    <TableCell className="text-center font-sans text-xs text-slate-400">
                      {toKhmerNum(idx + 1)}
                    </TableCell>
                    <TableCell className="font-sans text-xs font-medium text-blue-700">
                      {r.studentCode}
                    </TableCell>
                    <TableCell className="text-xs font-semibold text-slate-900">
                      {r.nameKh}
                      {r.nameEn && (
                        <span className="block text-[11px] font-normal text-slate-400 font-sans">
                          {r.nameEn}
                        </span>
                      )}
                    </TableCell>
                    <TableCell className="text-center text-xs">
                      <span
                        className={`inline-block px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                          r.gender === 'ស្រី'
                            ? 'bg-pink-100 text-pink-700'
                            : 'bg-blue-100 text-blue-700'
                        }`}
                      >
                        {r.gender}
                      </span>
                    </TableCell>

                    {/* Inline Score Input */}
                    <TableCell className="text-center">
                      <div className="relative inline-block w-28">
                        <input
                          type="text"
                          inputMode="decimal"
                          value={rawVal}
                          disabled={isLockedForCurrentUser || !canEditCurrentSubject}
                          placeholder="-"
                          onChange={(e) => handleInputChange(r.id, e.target.value)}
                          className={`w-full text-center font-sans font-bold text-sm h-9 rounded-lg border focus:outline-none transition-all ${
                            isLockedForCurrentUser || !canEditCurrentSubject
                              ? 'bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed'
                              : isOver
                              ? 'border-red-500 bg-red-50 text-red-700'
                              : rawVal !== ''
                              ? 'border-blue-400 bg-blue-50/30 text-blue-900'
                              : 'border-slate-300 text-slate-700 hover:border-slate-400'
                          }`}
                        />
                        {isOver && (
                          <span className="text-[9px] text-red-600 block mt-0.5 font-sans font-medium">
                            &gt; {toKhmerNum(currentSubject.maxScore)}
                          </span>
                        )}
                      </div>
                    </TableCell>

                    <TableCell className="text-center font-sans text-xs font-semibold text-slate-700">
                      {r.percentage !== null ? `${toKhmerNum(r.percentage)}%` : '-'}
                    </TableCell>

                    <TableCell className="text-center">
                      {r.khmerGrade && r.khmerGrade !== '-' ? (
                        <span
                          className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] border ${getKhmerGradeBadgeClass(
                            r.khmerGrade
                          )}`}
                        >
                          {r.khmerGrade}
                        </span>
                      ) : (
                        <span className="text-slate-400 text-xs">-</span>
                      )}
                    </TableCell>

                    <TableCell className="text-center">
                      {r.englishGrade && r.englishGrade !== '-' ? (
                        <span
                          className={`inline-block px-2 py-0.5 rounded text-[10px] ${getEnglishGradeBadgeClass(
                            r.englishGrade
                          )}`}
                        >
                          {r.englishGrade}
                        </span>
                      ) : (
                        <span className="text-slate-400 text-xs">-</span>
                      )}
                    </TableCell>

                    <TableCell className="text-center font-sans text-xs font-bold text-slate-800">
                      {r.rank ? (
                        <span
                          className={`inline-flex items-center justify-center h-6 w-6 rounded-full text-xs ${
                            r.rank === 1
                              ? 'bg-amber-100 text-amber-800 font-bold'
                              : r.rank === 2
                              ? 'bg-slate-200 text-slate-800'
                              : r.rank === 3
                              ? 'bg-orange-100 text-orange-800'
                              : 'text-slate-600'
                          }`}
                        >
                          {toKhmerNum(r.rank)}
                        </span>
                      ) : (
                        '-'
                      )}
                    </TableCell>

                    <TableCell className="text-right">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => handleOpenKeypadForStudent(r.id)}
                        title="បើកក្តារចុចលេខ"
                        className="h-8 w-8 p-0 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50"
                      >
                        <Smartphone className="h-4 w-4" />
                      </Button>
                    </TableCell>
                  </TableRow>
                );
              })}

              {filteredRecords.length === 0 && (
                <TableRow>
                  <TableCell colSpan={10} className="text-center py-12 text-slate-400 text-xs">
                    មិនមានសិស្សក្នុងថ្នាក់នេះ ឬតាមលក្ខខណ្ឌស្វែងរកឡើយ
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </Card>
      )}

      {/* VIEW 2: MOBILE TOUCH CARDS VIEW */}
      {viewMode === 'cards' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
          {filteredRecords.map((r, idx) => {
            const rawVal = r.rawInput || '';
            const numVal = rawVal === '' ? null : parseFloat(rawVal);
            const isOver = numVal !== null && numVal > currentSubject.maxScore;

            return (
              <Card
                key={r.id}
                onClick={() => handleOpenKeypadForStudent(r.id)}
                className={`border transition-all cursor-pointer hover:border-blue-400 hover:shadow-md ${
                  currentPeriod.isSemesterExam ? 'bg-amber-50/15' : 'bg-white'
                } ${isOver ? 'border-red-300 bg-red-50/30' : 'border-slate-200'}`}
              >
                <CardContent className="p-4 flex flex-col justify-between h-full">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-1.5 text-xs text-slate-400">
                        <span className="font-sans">#{toKhmerNum(idx + 1)}</span>
                        <span>•</span>
                        <span className="font-sans text-blue-700 font-medium">
                          {r.studentCode}
                        </span>
                      </div>
                      <h4 className="font-bold text-sm text-slate-900 mt-0.5">{r.nameKh}</h4>
                    </div>

                    <span
                      className={`text-[10px] px-1.5 py-0.5 rounded font-semibold ${
                        r.gender === 'ស្រី'
                          ? 'bg-pink-100 text-pink-700'
                          : 'bg-blue-100 text-blue-700'
                      }`}
                    >
                      {r.gender}
                    </span>
                  </div>

                  {/* Big Touch Score Display / Quick Tap */}
                  <div className="my-3 py-2 px-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between">
                    <div>
                      <span className="text-[10px] text-slate-400 block font-medium">ពិន្ទុ</span>
                      <span
                        className={`text-2xl font-bold font-sans ${
                          isOver ? 'text-red-600' : rawVal !== '' ? 'text-blue-800' : 'text-slate-300'
                        }`}
                      >
                        {rawVal !== '' ? toKhmerNum(rawVal) : '០'}
                      </span>
                      <span className="text-xs text-slate-400 font-sans ml-1">
                        / {toKhmerNum(currentSubject.maxScore)}
                      </span>
                    </div>

                    <div className="text-right flex flex-col items-end gap-1">
                      {r.khmerGrade && r.khmerGrade !== '-' && (
                        <span
                          className={`text-[10px] px-2 py-0.5 rounded-full border ${getKhmerGradeBadgeClass(
                            r.khmerGrade
                          )}`}
                        >
                          {r.khmerGrade}
                        </span>
                      )}
                      {r.rank && (
                        <span className="text-[11px] font-sans text-slate-500">
                          លេខ {toKhmerNum(r.rank)}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center justify-between text-xs text-slate-400 pt-1">
                    <span>ចុចលើកាតដើម្បីបើកក្តារចុច</span>
                    <Smartphone className="h-4 w-4 text-indigo-500" />
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* Mobile Numeric Keypad Modal */}
      <MobileNumericKeypadModal
        open={keypadOpen}
        onClose={() => setKeypadOpen(false)}
        students={studentRecords}
        initialIndex={keypadStudentIndex}
        maxScore={currentSubject.maxScore}
        subjectName={currentSubject.nameKh}
        className={currentClass?.class_name || ''}
        onUpdateScore={handleUpdateScoreFromKeypad}
      />

      {/* Excel Import/Export Modal */}
      <ScoreExcelModal
        open={excelModalOpen}
        onClose={() => setExcelModalOpen(false)}
        className={currentClass?.class_name || ''}
        subjectName={currentSubject.nameKh}
        maxScore={currentSubject.maxScore}
        periodName={currentPeriod.nameKh}
        students={studentRecords}
        onApplyScores={handleApplyExcelScores}
      />

      {/* Score Lock / Deadline Config Modal */}
      <ScoreLockModal
        open={lockModalOpen}
        onClose={() => setLockModalOpen(false)}
        monthId={selectedTermMonthId}
        monthName={currentPeriod.nameKh}
        currentLock={scoreLocks[selectedTermMonthId] || null}
        onSaved={(updated) => {
          setScoreLocks(updated);
          showToast('បានរក្សាទុកការកំណត់ចាក់សោរពិន្ទុ');
        }}
        userName={profile?.full_name_kh || 'គណៈគ្រប់គ្រង'}
      />

      {/* Sticky Mobile Save Bar */}
      <div className="md:hidden fixed bottom-[68px] left-3 right-3 z-30 bg-white/95 backdrop-blur-md border border-slate-200 rounded-2xl shadow-xl px-3 py-2 flex items-center justify-between gap-2 no-print">
        <div className="min-w-0">
          <p className="text-[11px] font-bold text-slate-800 truncate">
            {currentClass?.class_name || ''} • {currentSubject.nameKh}
          </p>
          <p className="text-[10px] text-slate-500">
            បានបញ្ចូល {toKhmerNum(scoredCount)}/{toKhmerNum(totalStudents)} នាក់
          </p>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={isLockedForCurrentUser || !canEditCurrentSubject}
            onClick={() => {
              setKeypadStudentIndex(0);
              setKeypadOpen(true);
            }}
            className="h-9 px-2.5 text-xs font-semibold border-indigo-300 text-indigo-700"
          >
            <Smartphone className="h-4 w-4" />
          </Button>
          <Button
            type="button"
            size="sm"
            disabled={isLockedForCurrentUser || !canEditCurrentSubject}
            onClick={() => void handleSaveAll()}
            className={`h-9 px-3.5 text-xs font-bold text-white shadow-sm ${
              isLockedForCurrentUser || !canEditCurrentSubject
                ? 'bg-slate-400 cursor-not-allowed'
                : savedSuccess
                ? 'bg-emerald-600 hover:bg-emerald-700'
                : hasUnsavedChanges
                ? 'bg-amber-600 hover:bg-amber-700'
                : 'bg-blue-700 hover:bg-blue-800'
            }`}
          >
            {savedSuccess ? (
              <>
                <Check className="h-4 w-4 mr-1" />
                {km.grading.saveSuccess}
              </>
            ) : (
              <>
                <Save className="h-4 w-4 mr-1" />
                {hasUnsavedChanges ? `រក្សាទុក (${toKhmerNum(dirtyCount)})` : 'រក្សាទុកពិន្ទុ'}
              </>
            )}
          </Button>
        </div>
      </div>

      {/* MS Office-style Unsaved Changes Confirmation Dialog */}
      <UnsavedChangesDialog
        open={blocker.state === 'blocked' || pendingFilterChange !== null}
        dirtyCount={dirtyCount}
        saving={savingBeforeLeave}
        contextLabel={`${currentClass?.class_name ? `ថ្នាក់ ${currentClass.class_name}` : ''} • ${currentSubject.nameKh} • ${currentPeriod.nameKh}`.trim()}
        onSaveAndContinue={() => void handleUnsavedSaveAndContinue()}
        onDiscardAndContinue={handleUnsavedDiscardAndContinue}
        onCancel={handleUnsavedCancel}
      />
    </div>
  );
}
