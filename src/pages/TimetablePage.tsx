import { getSchoolSettings } from '@/services/schoolSettingsService';
import { useState, useEffect, useMemo, useRef } from 'react';
import { Link } from 'react-router-dom';
import { km } from '@/locales/km';
import { toKhmerNum } from '@/lib/khmerNumerals';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Select } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import {
  Printer,
  X,
  AlertTriangle,
  Plus,
  Trash2,
  CheckCircle2,
  ChevronDown,
  Ban,
  UserCheck,
  Clock,
  BookOpen,
  ExternalLink,
  Check,
} from 'lucide-react';
import { fetchClasses, ClassItem } from '@/services/classesService';
import { fetchSubjects, SubjectItem } from '@/services/subjectsService';
import { fetchAssignments, AssignmentItem } from '@/services/assignmentsService';
import {
  fetchPeriods,
  fetchAllTimetableEntriesForYear,
  saveTimetableEntry,
  deleteTimetableEntry,
  PeriodItem,
  TimetableEntryItem,
} from '@/services/timetableService';
import { useAcademicYear } from '@/hooks/useAcademicYear';
import { useAuth } from '@/contexts/AuthContext';

const DAYS = [
  { day: 1, label: km.timetable.monday },
  { day: 2, label: km.timetable.tuesday },
  { day: 3, label: km.timetable.wednesday },
  { day: 4, label: km.timetable.thursday },
  { day: 5, label: km.timetable.friday },
  { day: 6, label: km.timetable.saturday },
];

interface SubjectOptionStatus {
  subject: SubjectItem;
  assignment?: AssignmentItem;
  conflictEntry?: TimetableEntryItem;
  hoursInClassWeek: number;
  hoursInClassDay: number;
  disabled: boolean;
  reason?: 'conflict' | 'unassigned';
}

export function TimetablePage() {
  const { profile, isClassMonitor, canManageAcademics } = useAuth();
  const isReadOnly = isClassMonitor || !canManageAcademics;

  const { activeYear, activeYearId } = useAcademicYear();
  const [classes, setClasses] = useState<ClassItem[]>([]);
  const [subjects, setSubjects] = useState<SubjectItem[]>([]);
  const [assignments, setAssignments] = useState<AssignmentItem[]>([]);
  const [periods, setPeriods] = useState<PeriodItem[]>([]);
  const [allYearEntries, setAllYearEntries] = useState<TimetableEntryItem[]>([]);

  const [selectedClassId, setSelectedClassId] = useState<string>('');
  const [activeCell, setActiveCell] = useState<{ day: number; periodId: string } | null>(null);
  const [modalSubjectId, setModalSubjectId] = useState<string>('');
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  // Notifications
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 3500);
  };

  // Close custom dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // 1. Load Classes, Subjects, Assignments, Periods, and ALL Timetable Entries for activeYearId
  const loadAllTimetableData = async (yearId: string, preserveClassId?: string) => {
    try {
      let [cList, sList, aList, pList, allEntries] = await Promise.all([
        fetchClasses(yearId),
        fetchSubjects(),
        fetchAssignments(yearId),
        fetchPeriods(yearId),
        fetchAllTimetableEntriesForYear(yearId),
      ]);

      // If class monitor, make sure their assigned class is present
      if (isClassMonitor && profile?.class_id) {
        let matching = cList.filter((c) => c.id === profile.class_id);
        if (matching.length === 0) {
          const allClasses = await fetchClasses();
          matching = allClasses.filter((c) => c.id === profile.class_id);
          if (matching.length > 0) {
            cList = [...cList, ...matching];
          }
        }
      }

      setClasses(cList);
      setSubjects(sList.filter((s) => s.active !== false));
      setAssignments(aList);
      setPeriods(pList);
      setAllYearEntries(allEntries);

      if (isClassMonitor && profile?.class_id) {
        setSelectedClassId(profile.class_id);
      } else if (cList.length > 0) {
        if (preserveClassId && cList.some((c) => c.id === preserveClassId)) {
          setSelectedClassId(preserveClassId);
        } else {
          setSelectedClassId((prev) => (cList.some((c) => c.id === prev) ? prev : cList[0].id));
        }
      } else {
        setSelectedClassId('');
      }
    } catch (err) {
      console.error('Failed to load timetable metadata:', err);
    }
  };

  useEffect(() => {
    if (!activeYearId) return;
    loadAllTimetableData(activeYearId);
  }, [activeYearId]);

  const reloadEntries = async () => {
    if (!activeYearId) return;
    const [aList, allEntries] = await Promise.all([
      fetchAssignments(activeYearId),
      fetchAllTimetableEntriesForYear(activeYearId),
    ]);
    setAssignments(aList);
    setAllYearEntries(allEntries);
  };

  // Entries for the currently selected class
  const entries = useMemo(
    () => allYearEntries.filter((e) => e.class_id === selectedClassId),
    [allYearEntries, selectedClassId]
  );

  // Assignments for the currently selected class: subject_id -> AssignmentItem
  const classAssignmentsMap = useMemo(() => {
    const map = new Map<string, AssignmentItem>();
    assignments
      .filter((a) => a.class_id === selectedClassId)
      .forEach((a) => map.set(a.subject_id, a));
    return map;
  }, [assignments, selectedClassId]);

  const currentClass = useMemo(
    () => classes.find((c) => c.id === selectedClassId) || classes[0],
    [classes, selectedClassId]
  );

  const morningPeriods = useMemo(
    () => periods.filter((p) => p.session_type === 'morning').sort((a, b) => a.period_number - b.period_number),
    [periods]
  );

  const afternoonPeriods = useMemo(
    () => periods.filter((p) => p.session_type === 'afternoon').sort((a, b) => a.period_number - b.period_number),
    [periods]
  );

  // Map of entries for quick lookup in current class: `${day}_${periodId}` -> TimetableEntryItem
  const entriesMap = useMemo(() => {
    const map: Record<string, TimetableEntryItem> = {};
    entries.forEach((e) => {
      map[`${e.day_of_week}_${e.period_id}`] = e;
    });
    return map;
  }, [entries]);

  // Check if a teacher is busy in ANOTHER class at (day, periodId)
  const getTeacherConflictInOtherClass = (teacherId: string, day: number, periodId: string): TimetableEntryItem | undefined => {
    return allYearEntries.find(
      (e) =>
        e.teacher_id === teacherId &&
        e.day_of_week === day &&
        e.period_id === periodId &&
        e.class_id !== selectedClassId
    );
  };

  // Build subject option statuses for the active modal cell
  const subjectOptionsForActiveCell: SubjectOptionStatus[] = useMemo(() => {
    if (!activeCell) return [];
    return subjects.map((s) => {
      const sId = s.id || '';
      const assignment = classAssignmentsMap.get(sId);
      const hoursInClassWeek = entries.filter((e) => e.subject_id === sId).length;
      const hoursInClassDay = entries.filter(
        (e) => e.subject_id === sId && e.day_of_week === activeCell.day && e.period_id !== activeCell.periodId
      ).length;

      if (!assignment) {
        return {
          subject: s,
          assignment: undefined,
          conflictEntry: undefined,
          hoursInClassWeek,
          hoursInClassDay,
          disabled: true,
          reason: 'unassigned',
        };
      }

      const conflictEntry = getTeacherConflictInOtherClass(
        assignment.teacher_id,
        activeCell.day,
        activeCell.periodId
      );

      return {
        subject: s,
        assignment,
        conflictEntry,
        hoursInClassWeek,
        hoursInClassDay,
        disabled: Boolean(conflictEntry),
        reason: conflictEntry ? 'conflict' : undefined,
      };
    });
  }, [activeCell, subjects, classAssignmentsMap, entries, allYearEntries, selectedClassId]);

  // Open modal for cell
  const handleOpenCell = (day: number, periodId: string) => {
    const key = `${day}_${periodId}`;
    const existing = entriesMap[key];
    setActiveCell({ day, periodId });
    setDropdownOpen(false);

    if (existing) {
      setModalSubjectId(existing.subject_id);
    } else {
      // Auto-select the first available (assigned & non-conflicting) subject
      const firstAvailable = subjects.find((s) => {
        const sId = s.id || '';
        const assign = classAssignmentsMap.get(sId);
        if (!assign) return false;
        const conflict = getTeacherConflictInOtherClass(assign.teacher_id, day, periodId);
        return !conflict;
      });
      setModalSubjectId(firstAvailable?.id || '');
    }
  };

  const selectedSubjectOption = useMemo(
    () => subjectOptionsForActiveCell.find((opt) => opt.subject.id === modalSubjectId),
    [subjectOptionsForActiveCell, modalSubjectId]
  );

  // Save cell using the assigned teacher for the chosen subject in this class
  const handleSaveCell = async () => {
    if (!activeCell || !modalSubjectId) return;

    const chosenOption = subjectOptionsForActiveCell.find((o) => o.subject.id === modalSubjectId);
    if (!chosenOption || !chosenOption.assignment) {
      alert('មុខវិជ្ជានេះមិនទាន់មានគ្រូបង្រៀនទទួលបន្ទុកក្នុងថ្នាក់នេះទេ! សូមចាត់តាំងគ្រូជាមុនសិន។');
      return;
    }

    if (chosenOption.conflictEntry) {
      alert(
        `មិនអាចជ្រើសរើសបានទេ! គ្រូ "${chosenOption.assignment.teacher_name}" ជាប់ម៉ោងបង្រៀននៅថ្នាក់ ${chosenOption.conflictEntry.class_name} ក្នុងថ្ងៃ និងម៉ោងដូចគ្នា។`
      );
      return;
    }

    setIsSaving(true);
    try {
      const res = await saveTimetableEntry({
        academic_year_id: activeYearId,
        class_id: selectedClassId,
        day_of_week: activeCell.day,
        period_id: activeCell.periodId,
        subject_id: modalSubjectId,
        teacher_id: chosenOption.assignment.teacher_id,
      });

      if (res.success) {
        await reloadEntries();
        setActiveCell(null);
        showToast('រក្សាទុកទិន្នន័យក្នុងម៉ាស៊ីនមេដោយជោគជ័យ');
      } else {
        alert(res.error || 'មានបញ្ហាក្នុងការរក្សាទុក');
      }
    } catch (err: any) {
      alert(err?.message || 'កំហុសបច្ចេកទេស');
    } finally {
      setIsSaving(false);
    }
  };

  // Delete cell
  const handleDeleteCell = async () => {
    if (!activeCell) return;
    setIsSaving(true);
    try {
      const ok = await deleteTimetableEntry(selectedClassId, activeCell.day, activeCell.periodId);
      if (ok) {
        await reloadEntries();
        setActiveCell(null);
        showToast('បានសម្អាតក្រឡាកាលវិភាគដោយជោគជ័យ');
      } else {
        alert('មានបញ្ហាក្នុងការលុប');
      }
    } finally {
      setIsSaving(false);
    }
  };

  // Class subject hours summary
  const classSubjectSummary = useMemo(() => {
    return subjects.map((s) => {
      const sId = s.id || '';
      const assign = classAssignmentsMap.get(sId);
      const hours = entries.filter((e) => e.subject_id === sId).length;
      return {
        subject: s,
        assignment: assign,
        hours,
      };
    });
  }, [subjects, classAssignmentsMap, entries]);

  const unassignedCount = useMemo(
    () => classSubjectSummary.filter((item) => !item.assignment).length,
    [classSubjectSummary]
  );

  const renderPeriodRow = (p: PeriodItem, isAfternoon: boolean) => (
    <tr key={p.id} className="hover:bg-slate-50/50">
      <td className="p-2 border-r border-slate-300 bg-slate-50/80 font-sans font-semibold text-slate-800 text-xs print:text-[8pt] text-center whitespace-nowrap w-24 print:w-20">
        {p.start_time.slice(0, 5)}-{p.end_time.slice(0, 5)}
      </td>
      {DAYS.map((d) => {
        const key = `${d.day}_${p.id}`;
        const e = entriesMap[key];
        const isActive = activeCell?.day === d.day && activeCell?.periodId === p.id;
        const cellConflict = e
          ? getTeacherConflictInOtherClass(e.teacher_id, d.day, p.id)
          : undefined;

        return (
          <td
            key={d.day}
            className={`p-1 border-r border-slate-300 last:border-r-0 align-middle ${
              isActive ? 'bg-blue-100/70 ring-2 ring-inset ring-blue-500' : ''
            }`}
          >
            {/* If Read-Only (Class Monitor / Student): clean document sheet cell */}
            {isReadOnly ? (
              <div className="min-h-[46px] rounded-lg flex flex-col items-center justify-center text-center p-1">
                {e ? (
                  <div
                    className={`w-full py-1 px-1 rounded-md border ${
                      isAfternoon
                        ? 'bg-amber-50/70 text-amber-950 border-amber-200'
                        : 'bg-blue-50/70 text-blue-950 border-blue-200'
                    }`}
                  >
                    <span className="block font-bold text-xs leading-tight">
                      {e.subject_name} ({e.subject_code})
                    </span>
                    <span className="block text-[10px] text-slate-600 mt-0.5 leading-tight truncate">
                      {e.teacher_name}
                    </span>
                  </div>
                ) : (
                  <span className="text-slate-300 text-sm font-semibold select-none">-</span>
                )}
              </div>
            ) : (
              /* Screen Interactive Button for Academic Manager */
              <div className="no-print">
                <button
                  type="button"
                  onClick={() => handleOpenCell(d.day, p.id)}
                  className={`w-full min-h-[46px] rounded-lg border px-1.5 py-1.5 transition-all cursor-pointer ${
                    e
                      ? cellConflict
                        ? 'bg-red-50 border-red-300 hover:bg-red-100/80 text-red-900 shadow-2xs'
                        : isAfternoon
                        ? 'bg-amber-50/60 border-amber-200 hover:border-amber-400 hover:bg-amber-100/70 shadow-2xs'
                        : 'bg-blue-50/60 border-blue-200 hover:border-blue-400 hover:bg-blue-100/70 shadow-2xs'
                      : 'border-dashed border-slate-300 text-slate-400 hover:border-blue-500 hover:text-blue-600 hover:bg-blue-50/40'
                  }`}
                  title={
                    e
                      ? `${e.subject_name} (${e.subject_code}) — គ្រូ៖ ${e.teacher_name}${
                          cellConflict ? ` [ជាន់ម៉ោងនៅថ្នាក់ ${cellConflict.class_name}]` : ''
                        }`
                      : 'ចុចដើម្បីជ្រើសរើសមុខវិជ្ជា'
                  }
                >
                  {e ? (
                    <>
                      <span
                        className={`block font-bold text-xs leading-tight ${
                          cellConflict
                            ? 'text-red-700'
                            : isAfternoon
                            ? 'text-amber-900'
                            : 'text-blue-900'
                        }`}
                      >
                        {e.subject_name} ({e.subject_code})
                      </span>
                      <span className="block text-[10px] text-slate-500 mt-0.5 leading-tight truncate">
                        {e.teacher_name}
                      </span>
                      {cellConflict && (
                        <span className="mt-0.5 inline-flex items-center gap-0.5 text-[9px] font-bold text-red-600 bg-red-100 px-1.5 py-0.2 rounded">
                          <AlertTriangle className="h-2.5 w-2.5" />
                          ជាន់ម៉ោងថ្នាក់ {cellConflict.class_name}
                        </span>
                      )}
                    </>
                  ) : (
                    <Plus className="h-4 w-4 mx-auto text-slate-400" />
                  )}
                </button>
              </div>
            )}

            {/* Print Direct Display (for non-readOnly; for readOnly the on-screen view is already printed cleanly) */}
            {!isReadOnly && (
              <div className="hidden print:block text-center py-0.5">
                {e ? (
                  <div
                    className={`py-0.5 px-1 rounded ${
                      isAfternoon ? 'bg-amber-50/40 text-amber-950' : 'bg-blue-50/50 text-blue-950'
                    }`}
                  >
                    <p className="font-bold text-[9pt] leading-tight">
                      {e.subject_name} ({e.subject_code})
                    </p>
                    <p className="text-[7pt] text-slate-600 mt-0.5 leading-tight truncate">
                      {e.teacher_name}
                    </p>
                  </div>
                ) : (
                  <span className="text-slate-300 text-xs">-</span>
                )}
              </div>
            )}
          </td>
        );
      })}
    </tr>
  );

  return (
    <div className="space-y-6">
      {/* Toast Notification */}
      {toastMsg && (
        <div className="fixed bottom-6 right-6 z-50 flex items-center gap-2 px-4 py-3 bg-slate-900 text-white rounded-xl shadow-xl border border-slate-700 animate-in slide-in-from-bottom-3 duration-200 text-xs">
          <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
          <span className="font-medium">{toastMsg}</span>
          <button onClick={() => setToastMsg(null)} className="ml-2 text-slate-400 hover:text-white">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Top Bar */}
      {isReadOnly ? (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 no-print bg-white p-4 rounded-2xl border border-slate-200 shadow-xs">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-2xl bg-blue-600 text-white flex items-center justify-center shadow-md shadow-blue-500/20 shrink-0">
              <BookOpen className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-base sm:text-lg font-bold text-slate-900 font-moul">
                  កាលវិភាគសិក្សាប្រចាំសប្តាហ៍
                </h1>
                {isClassMonitor && (
                  <Badge className="bg-indigo-100 text-indigo-800 border-indigo-200 text-[10px]">
                    ប្រធានថ្នាក់
                  </Badge>
                )}
              </div>
              <p className="text-xs text-slate-500">
                ទម្រង់សន្លឹកកាលវិភាគសិក្សាផ្លូវការ — សម្រាប់សិស្សានុសិស្ស និងប្រធានថ្នាក់ពិនិត្យមើល
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-slate-600">ថ្នាក់រៀន៖</span>
              <Select
                value={selectedClassId}
                onChange={(e) => setSelectedClassId(e.target.value)}
                disabled={isClassMonitor}
                className="text-xs w-36 font-bold text-blue-900"
              >
                {classes.map((c) => (
                  <option key={c.id} value={c.id}>
                    ថ្នាក់ {c.class_name}
                  </option>
                ))}
              </Select>
            </div>

            <Button
              size="sm"
              onClick={() => window.print()}
              className="bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold shadow-xs"
            >
              <Printer className="h-4 w-4 mr-1.5" />
              បោះពុម្ព (Print)
            </Button>
          </div>
        </div>
      ) : (
        <>
          {/* Top Bar for Admin / Principal Manager (Screen only) */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 no-print">
            <div>
              <h1 className="text-2xl font-bold text-slate-900 tracking-tight font-moul">
                {km.timetable.title}
              </h1>
              <p className="text-xs text-slate-500 mt-1">
                កាលវិភាគបង្រៀនប្រចាំសប្តាហ៍ ភ្ជាប់ជាមួយការចាត់តាំងគ្រូតាមថ្នាក់ និងពិនិត្យការជាន់ម៉ោងដោយស្វ័យប្រវត្តិ
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Link
                to="/assignments"
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-blue-200 bg-blue-50/70 hover:bg-blue-100 text-blue-800 text-xs font-semibold transition-colors"
              >
                <UserCheck className="h-3.5 w-3.5 text-blue-600" />
                <span>ចាត់តាំងគ្រូតាមមុខវិជ្ជា</span>
              </Link>
              <Button
                variant="outline"
                size="sm"
                onClick={() => window.print()}
                className="text-xs font-semibold"
              >
                <Printer className="h-4 w-4 mr-1.5 text-slate-500" />
                បោះពុម្ពកាលវិភាគ (A4 Portrait)
              </Button>
            </div>
          </div>

          {/* Control Card & Class Subject Summary (Screen only) */}
          <Card className="border-slate-200 shadow-xs no-print">
            <CardContent className="p-4 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="w-60">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">ជ្រើសរើសថ្នាក់</label>
                  <Select
                    value={selectedClassId}
                    onChange={(e) => {
                      setSelectedClassId(e.target.value);
                      setActiveCell(null);
                    }}
                    className="text-xs"
                  >
                    {classes.map((c) => (
                      <option key={c.id} value={c.id}>
                        ថ្នាក់ {c.class_name} (កម្រិត {toKhmerNum(c.grade_level)})
                      </option>
                    ))}
                  </Select>
                </div>

                <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600">
                  <div>
                    <span className="font-medium text-slate-500">គ្រូបន្ទុកថ្នាក់៖ </span>
                    <span className="font-bold text-slate-900">
                      {currentClass?.homeroom || 'មិនទាន់ចាត់តាំង'}
                    </span>
                  </div>
                  <div className="h-4 w-px bg-slate-200 hidden sm:block" />
                  <div className="flex items-center gap-1.5">
                    <Clock className="h-3.5 w-3.5 text-blue-600" />
                    <span>ម៉ោងសិក្សាបានរៀបចំ៖</span>
                    <Badge variant="outline" className="font-sans text-xs font-bold text-blue-800 bg-blue-50 border-blue-200">
                      {toKhmerNum(entries.length)} / {toKhmerNum(periods.length * DAYS.length)} ម៉ោង
                    </Badge>
                  </div>
                </div>
              </div>

              {/* Class Assigned Subjects & Weekly Hours Bar */}
              <div className="pt-3 border-t border-slate-100">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-[11px] font-bold text-slate-700 flex items-center gap-1.5">
                    <BookOpen className="h-3.5 w-3.5 text-blue-600" />
                    មុខវិជ្ជា និងគ្រូទទួលបន្ទុកក្នុងថ្នាក់ {currentClass?.class_name}៖
                  </span>
                  {unassignedCount > 0 && (
                    <Link
                      to="/assignments"
                      className="text-[11px] text-amber-700 hover:text-amber-900 font-semibold flex items-center gap-1 bg-amber-50 px-2.5 py-0.5 rounded-full border border-amber-200"
                    >
                      <AlertTriangle className="h-3 w-3 text-amber-600" />
                      <span>នៅសល់ {toKhmerNum(unassignedCount)} មុខវិជ្ជាមិនទាន់ចាត់តាំងគ្រូ (ចុចដើម្បីចាត់តាំង)</span>
                      <ExternalLink className="h-3 w-3" />
                    </Link>
                  )}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {classSubjectSummary.map(({ subject, assignment, hours }) => (
                    <div
                      key={subject.id || subject.code}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] ${
                        assignment
                          ? hours > 0
                            ? 'bg-blue-50/70 border-blue-200 text-slate-800'
                            : 'bg-white border-slate-200 text-slate-600'
                          : 'bg-red-50/60 border-red-200 text-red-700'
                      }`}
                    >
                      <span className="font-bold text-slate-900">{subject.subject_name}</span>
                      <span className="text-[10px] font-sans text-slate-400">({subject.code})</span>
                      <span className="text-slate-300">•</span>
                      {assignment ? (
                        <>
                          <span className="text-blue-800 font-medium">{assignment.teacher_name}</span>
                          <span className="ml-0.5 px-1.5 py-0.2 rounded bg-white border border-slate-200 font-sans font-bold text-[10px] text-slate-700">
                            {toKhmerNum(hours)} ម៉ោង
                          </span>
                        </>
                      ) : (
                        <span className="text-red-600 font-medium">មិនទាន់មានគ្រូ</span>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </CardContent>
          </Card>
        </>
      )}

      {/* Dedicated @page CSS for A4 Portrait print */}
      <style
        dangerouslySetInnerHTML={{
          __html: `
            @media print {
              @page {
                size: A4 portrait !important;
                margin: 1cm !important;
              }
            }
          `,
        }}
      />

      {/* Printable Report Document Card */}
      <div className="print-container">
        <div className="bg-white border border-slate-200 p-4 sm:p-6 rounded-2xl shadow-xs text-slate-900 print-card print:p-0 print:border-none">
          {/* Header (Shown when printing, or on screen when isReadOnly) */}
          <div className={`${isReadOnly ? 'flex' : 'hidden print:flex'} justify-between items-start text-center mb-4 print:mb-2 border-b pb-3 print:pb-1.5 border-slate-200`}>
            <div className="text-left text-xs print:text-[8.5pt]">
              <br /><br /><p className="font-moul text-slate-700">
                {getSchoolSettings().district_line_kh || 'មន្ទីរអប់រំ យុវជន និងកីឡា'}
              </p>
              <h3 className="text-sm sm:text-base print:text-[11pt] text-blue-900 mt-1">
                {getSchoolSettings().school_name_kh || 'សាលារៀន'}
              </h3>
            </div>
            <div className="text-center text-xs print:text-[8.5pt]">
              <p className="font-moul text-sm sm:text-base print:text-[10pt] text-slate-800">ព្រះរាជាណាចក្រកម្ពុជា</p>
              <p className="font-moul text-xs print:text-[8pt] text-slate-700 mt-0.5">
                ជាតិ សាសនា ព្រះមហាក្សត្រ
              </p>
              <div className="flex justify-center mt-1">
                <span className="inline-block w-14 border-b border-slate-400"></span>
              </div>
            </div>
          </div>

          {/* Title (Shown when printing, or on screen when isReadOnly) */}
          <div className={`${isReadOnly ? 'block' : 'hidden print:block'} text-center mb-3 print:mb-2`}>
            <h2 className="font-moul text-base sm:text-lg print:text-sm text-blue-900">
              កាលវិភាគបង្រៀនប្រចាំសប្តាហ៍ - ថ្នាក់ {currentClass?.class_name}
            </h2>
            <p className="text-xs print:text-[8pt] text-slate-600 mt-1 font-semibold">
              ឆ្នាំសិក្សា {activeYear.year_name}
            </p>
          </div>

          {/* Class metadata: Homeroom Teacher & Room (Shown when printing, or on screen when isReadOnly) */}
          <div className={`${isReadOnly ? 'flex' : 'hidden print:flex'} justify-between items-center text-xs print:text-[8.5pt] mb-3 font-semibold bg-slate-50 p-2 rounded-xl border border-slate-200`}>
            <div className="text-left text-slate-800">
              <span className="text-slate-500 font-normal">គ្រូបន្ទុកថ្នាក់៖ </span>
              <span className="font-bold text-blue-900 font-moul text-xs">
                {currentClass?.homeroom || 'មិនទាន់ចាត់តាំង'}
              </span>
            </div>
            <div className="text-right text-slate-500 text-[11px] print:text-[8pt]">
              <span>បន្ទប់សិក្សា៖ </span>
              <span className="font-bold text-slate-800 font-sans bg-white px-2 py-0.5 rounded border border-slate-200">
                {currentClass?.room || 'បន្ទប់សិក្សា'}
              </span>
            </div>
          </div>

          {/* Timetable Table */}
          <div className="overflow-x-auto rounded-lg border border-slate-300 print:overflow-visible print:border-none print:m-0">
            <table className="w-full text-center border-collapse">
              <thead className="bg-slate-100 text-slate-800 font-bold border-b border-slate-300">
                <tr>
                  <th className="p-2 w-24 print:w-20 min-w-[80px] border-r border-slate-300 print:text-[8pt] text-center whitespace-nowrap">
                    ម៉ោងសិក្សា
                  </th>
                  {DAYS.map((d) => (
                    <th
                      key={d.day}
                      className="p-2 border-r border-slate-300 last:border-r-0 print:text-[8.5pt]"
                    >
                      {d.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {/* ពេលព្រឹក (Morning Session) */}
                <tr className="bg-blue-100/70 border-y border-blue-200">
                  <td
                    colSpan={7}
                    className="py-1 print:py-0.5 px-3 text-center font-bold text-blue-900 text-xs print:text-[8pt]"
                  >
                    ពេលព្រឹក ({toKhmerNum(morningPeriods.length)} ម៉ោងសិក្សា)
                  </td>
                </tr>
                {morningPeriods.map((p) => renderPeriodRow(p, false))}

                {/* ពេលរសៀល (Afternoon Session) */}
                <tr className="bg-amber-100/70 border-y border-amber-200">
                  <td
                    colSpan={7}
                    className="py-1 print:py-0.5 px-3 text-center font-bold text-amber-900 text-xs print:text-[8pt]"
                  >
                    ពេលរសៀល ({toKhmerNum(afternoonPeriods.length)} ម៉ោងសិក្សា)
                  </td>
                </tr>
                {afternoonPeriods.map((p) => renderPeriodRow(p, true))}
              </tbody>
            </table>
          </div>

          {/* Subject Abbreviations Legend under Table */}
          <div className="mt-2.5 pt-2 border-t border-slate-200 text-xs print:text-[7.5pt] text-slate-700 page-break-avoid">
            <div className="flex items-center gap-1.5 font-bold text-slate-800 mb-1">
              <span className="w-1.5 h-1.5 rounded-full bg-blue-600 inline-block"></span>
              <span>បញ្ជីមុខវិជ្ជាសិក្សា ៖</span>
            </div>
            <div className="flex flex-wrap gap-x-2.5 gap-y-0.5 text-slate-600 leading-normal">
              {subjects.map((item, idx) => (
                <span key={item.id} className="inline-flex items-center">
                  <strong className="text-blue-900 font-sans font-bold mr-0.5">{item.code}</strong>
                  <span>-{item.subject_name}</span>
                  {idx < subjects.length - 1 && <span className="text-slate-300 ml-2.5">|</span>}
                </span>
              ))}
            </div>
          </div>

          {/* Signatures at Bottom (Shown when printing, or directly on screen when isReadOnly) */}
          <div className={`${isReadOnly ? 'grid' : 'hidden print:grid'} grid-cols-2 text-center text-xs print:text-[8pt] pt-4 print:pt-2 border-t border-slate-200 page-break-avoid mt-6`}>
            <div>
              <div className="h-[2.8em]" aria-hidden="true" />
              <p className="text-slate-500 mb-0.5">បានឃើញ និងឯកភាព</p>
              <p className="font-moul text-slate-900">{km.publicPortal.principalSignature}</p>
              <div className="h-14 print:h-12 flex items-end justify-center">
                <span className="font-medium font-moul indent-14">{getSchoolSettings().principal_name_kh || ''}</span>
              </div>
            </div>
            <div>
              <p className="text-slate-500 text-[11px] print:text-[7.5pt] mb-0.5">
                ថ្ងៃ........................ ខែ.................. ឆ្នាំ.......... ....ស័ក ព.ស.២៥......
              </p>
              <p className="text-slate-500 text-[11px] print:text-[7.5pt] mb-0.5">
                {getSchoolSettings().school_name_kh}, ថ្ងៃទី....... ខែ........ ឆ្នាំ២០......
              </p>
              <p className="font-moul text-slate-900">{km.publicPortal.homeroomSignature}</p>
              <div className="h-14 print:h-12 flex items-end justify-center">
                <span className="text-slate-700 font-medium indent-20">
                  {currentClass?.homeroom || 'គ្រូបន្ទុកថ្នាក់'}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Modal Dialog for choosing Subject (Only for Admin / Principal Manager) */}
      {!isReadOnly && activeCell && (() => {
        const dayObj = DAYS.find((d) => d.day === activeCell.day);
        const periodObj = periods.find((p) => p.id === activeCell.periodId);
        const sessionLabel = periodObj?.session_type === 'morning' ? 'ពេលព្រឹក' : 'ពេលរសៀល';
        const key = `${activeCell.day}_${activeCell.periodId}`;
        const currentEntry = entriesMap[key];

        const conflictOptions = subjectOptionsForActiveCell.filter((o) => o.reason === 'conflict');

        return (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 no-print backdrop-blur-xs animate-in fade-in duration-150"
            onClick={() => setActiveCell(null)}
          >
            <div
              className="w-full max-w-lg rounded-2xl bg-white shadow-2xl border border-slate-200 overflow-visible animate-in zoom-in-95 duration-150"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Modal Header */}
              <div className="flex items-start justify-between p-4 sm:p-5 border-b border-slate-200 bg-slate-50/80 rounded-t-2xl">
                <div>
                  <h3 className="font-moul text-base text-blue-900">
                    កំណត់មុខវិជ្ជាបង្រៀន
                  </h3>
                  <div className="flex flex-wrap items-center gap-2 mt-1.5 text-xs text-slate-600">
                    <span className="font-bold bg-blue-100 text-blue-800 px-2 py-0.5 rounded">
                      ថ្នាក់ {currentClass?.class_name}
                    </span>
                    <span>•</span>
                    <span className="font-semibold text-slate-800">{dayObj?.label}</span>
                    <span>({sessionLabel})</span>
                    <span>•</span>
                    <span className="font-sans font-bold text-slate-800">
                      {periodObj?.start_time.slice(0, 5)}-{periodObj?.end_time.slice(0, 5)}
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveCell(null)}
                  className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 transition-colors"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              {/* Modal Body */}
              <div className="p-4 sm:p-5 space-y-4">
                {currentEntry && (
                  <div className="p-2.5 rounded-lg bg-blue-50/70 border border-blue-200 text-xs flex items-center justify-between">
                    <div className="text-slate-700">
                      <span className="text-slate-500">មុខវិជ្ជាបច្ចុប្បន្ន៖ </span>
                      <strong className="text-blue-900 font-bold">
                        {currentEntry.subject_name} ({currentEntry.subject_code})
                      </strong>
                      <span className="text-slate-600 ml-2 font-medium">
                        — គ្រូ៖ {currentEntry.teacher_name}
                      </span>
                    </div>
                  </div>
                )}

                {/* Single Combined Subject + Assigned Teacher Dropdown with Red Conflict Highlighting */}
                <div ref={dropdownRef} className="relative">
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    ជ្រើសរើសមុខវិជ្ជា (បង្ហាញជាមួយឈ្មោះគ្រូទទួលបន្ទុកក្នុងថ្នាក់ {currentClass?.class_name})
                  </label>

                  {/* Trigger Button styled like a standard Select input */}
                  <button
                    type="button"
                    onClick={() => setDropdownOpen((prev) => !prev)}
                    className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl border text-left text-xs transition-all cursor-pointer ${
                      selectedSubjectOption?.disabled
                        ? 'border-red-300 bg-red-50 text-red-700'
                        : 'border-slate-300 bg-white hover:border-blue-400 text-slate-900 focus:ring-2 focus:ring-blue-500/20'
                    }`}
                  >
                    {selectedSubjectOption ? (
                      <div className="flex items-center flex-wrap gap-1.5 pr-2">
                        <span className="font-bold text-slate-900">
                          {selectedSubjectOption.subject.subject_name} ({selectedSubjectOption.subject.code})
                        </span>
                        <span className="text-slate-400">—</span>
                        {selectedSubjectOption.assignment ? (
                          <span className="font-semibold text-blue-700">
                            គ្រូ៖ {selectedSubjectOption.assignment.teacher_name}
                          </span>
                        ) : (
                          <span className="font-semibold text-red-600">
                            មិនទាន់ចាត់តាំងគ្រូ
                          </span>
                        )}
                        {selectedSubjectOption.conflictEntry && (
                          <span className="text-[11px] font-bold text-red-600 bg-red-100 px-2 py-0.5 rounded-md">
                            (ជាប់ម៉ោងនៅថ្នាក់ {selectedSubjectOption.conflictEntry.class_name})
                          </span>
                        )}
                      </div>
                    ) : (
                      <span className="text-slate-400">-- សូមជ្រើសរើសមុខវិជ្ជា និងគ្រូបង្រៀន --</span>
                    )}
                    <ChevronDown
                      className={`h-4 w-4 text-slate-400 shrink-0 transition-transform ${
                        dropdownOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>

                  {/* Custom Rich Dropdown Menu */}
                  {dropdownOpen && (
                    <div className="absolute left-0 right-0 z-50 mt-1.5 max-h-72 overflow-y-auto rounded-xl bg-white border border-slate-200 shadow-2xl divide-y divide-slate-100 animate-in fade-in zoom-in-95 duration-100">
                      {subjectOptionsForActiveCell.map((opt) => {
                        const sId = opt.subject.id || '';
                        const isSelected = sId === modalSubjectId;
                        const isConflict = opt.reason === 'conflict';
                        const isUnassigned = opt.reason === 'unassigned';

                        return (
                          <button
                            key={sId || opt.subject.code}
                            type="button"
                            disabled={opt.disabled}
                            onClick={() => {
                              if (opt.disabled) return;
                              setModalSubjectId(sId);
                              setDropdownOpen(false);
                            }}
                            className={`w-full px-3.5 py-2.5 text-left text-xs flex items-center justify-between gap-2 transition-colors ${
                              isConflict
                                ? 'bg-red-50/90 text-red-600 cursor-not-allowed'
                                : isUnassigned
                                ? 'bg-rose-50/40 text-rose-500 cursor-not-allowed'
                                : isSelected
                                ? 'bg-blue-50 text-blue-950 font-semibold cursor-pointer'
                                : 'hover:bg-slate-50 text-slate-800 cursor-pointer'
                            }`}
                          >
                            <div className="flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-2 min-w-0">
                              <div className="flex items-center gap-1.5">
                                {isConflict || isUnassigned ? (
                                  <Ban className="h-3.5 w-3.5 text-red-500 shrink-0" />
                                ) : isSelected ? (
                                  <Check className="h-3.5 w-3.5 text-blue-600 shrink-0" />
                                ) : (
                                  <span className="w-3.5 h-3.5 inline-block shrink-0" />
                                )}
                                <span
                                  className={`font-bold ${
                                    isConflict || isUnassigned ? 'text-red-600 line-through decoration-red-400' : 'text-slate-900'
                                  }`}
                                >
                                  {opt.subject.subject_name} ({opt.subject.code})
                                </span>
                              </div>

                              <span className="hidden sm:inline text-slate-300">—</span>

                              {opt.assignment ? (
                                <span
                                  className={`font-medium ${
                                    isConflict ? 'text-red-600 font-semibold' : 'text-blue-700'
                                  }`}
                                >
                                  គ្រូ៖ {opt.assignment.teacher_name}
                                </span>
                              ) : (
                                <span className="text-red-500 font-medium">
                                  មិនទាន់ចាត់តាំងគ្រូក្នុងថ្នាក់នេះ
                                </span>
                              )}
                            </div>

                            <div className="flex items-center gap-1.5 shrink-0">
                              {isConflict && opt.conflictEntry && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-red-100 border border-red-200 text-red-700 font-bold text-[10px]">
                                  <AlertTriangle className="h-3 w-3 text-red-600" />
                                  ជាប់ម៉ោងនៅថ្នាក់ {opt.conflictEntry.class_name}
                                </span>
                              )}

                              {isUnassigned && (
                                <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-red-100/80 text-red-600 font-semibold text-[10px]">
                                  មិនអាចជ្រើសរើស
                                </span>
                              )}

                              {!opt.disabled && (
                                <>
                                  {opt.hoursInClassDay > 0 && (
                                    <span className="px-1.5 py-0.5 rounded bg-amber-50 border border-amber-200 text-amber-800 text-[10px] font-medium">
                                      មាន {toKhmerNum(opt.hoursInClassDay)} ម៉ោងថ្ងៃនេះ
                                    </span>
                                  )}
                                  <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 font-sans text-[10px]">
                                    {toKhmerNum(opt.hoursInClassWeek)} ម៉ោង/សប្តាហ៍
                                  </span>
                                </>
                              )}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Helpful Conflict Summary Box if any teacher is busy in this slot */}
                {conflictOptions.length > 0 && (
                  <div className="p-3 rounded-xl bg-red-50/80 border border-red-200 text-xs space-y-1.5">
                    <div className="flex items-center gap-1.5 font-bold text-red-800">
                      <AlertTriangle className="h-4 w-4 text-red-600 shrink-0" />
                      <span>គ្រូដែលជាប់ម៉ោងបង្រៀននៅថ្នាក់ផ្សេងក្នុងម៉ោងនេះ ({dayObj?.label} • {periodObj?.start_time.slice(0, 5)}-{periodObj?.end_time.slice(0, 5)})៖</span>
                    </div>
                    <ul className="pl-5 list-disc text-red-700 space-y-0.5 text-[11px]">
                      {conflictOptions.map((co) => (
                        <li key={co.subject.id}>
                          <strong>{co.subject.subject_name} ({co.subject.code})</strong> — គ្រូ <strong>{co.assignment?.teacher_name}</strong> កំពុងបង្រៀននៅ{' '}
                          <span className="underline font-bold">ថ្នាក់ {co.conflictEntry?.class_name}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {unassignedCount > 0 && (
                  <div className="flex items-center justify-between p-2.5 rounded-xl bg-amber-50/70 border border-amber-200 text-[11px] text-amber-900">
                    <span>
                      មុខវិជ្ជាពណ៌ក្រហមដែលមិនទាន់មានគ្រូ គឺត្រូវកំណត់នៅក្នុងមុខងារចាត់តាំងគ្រូជាមុនសិន។
                    </span>
                    <Link
                      to="/assignments"
                      className="font-bold text-blue-700 hover:underline shrink-0 ml-2 flex items-center gap-1"
                    >
                      <span>ទៅចាត់តាំងគ្រូ</span>
                      <ExternalLink className="h-3 w-3" />
                    </Link>
                  </div>
                )}
              </div>

              {/* Modal Footer */}
              <div className="flex items-center justify-between p-4 sm:p-5 border-t border-slate-200 bg-slate-50/80 rounded-b-2xl">
                {currentEntry ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={isSaving}
                    onClick={handleDeleteCell}
                    className="text-xs text-red-600 hover:text-red-700 hover:bg-red-50 border-red-200"
                  >
                    <Trash2 className="h-3.5 w-3.5 mr-1 text-red-500" />
                    លុបក្រឡានេះ
                  </Button>
                ) : (
                  <div></div>
                )}

                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setActiveCell(null)}
                    className="text-xs font-semibold"
                  >
                    បោះបង់
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    disabled={
                      isSaving ||
                      !modalSubjectId ||
                      !selectedSubjectOption ||
                      selectedSubjectOption.disabled
                    }
                    onClick={handleSaveCell}
                    className="text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white"
                  >
                    {isSaving ? 'កំពុងរក្សាទុក...' : 'រក្សាទុកក្រឡា'}
                  </Button>
                </div>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}
