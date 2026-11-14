import { useState, useEffect } from 'react';
import { AcademicYearRow, fetchAcademicYears } from '@/services/calendarService';
import { ClassItem, fetchClasses } from '@/services/classesService';
import { fetchStudents, StudentWithClass } from '@/services/studentsService';
import { fetchSubjects } from '@/services/subjectsService';
import { fetchTermMonths, fetchAllScoresForStudents } from '@/services/scoresService';
import { computeStudentPeriodAvg50 } from '@/lib/moeysReportsService';
import {
  StudentEnrollmentRecord,
  PromotionItem,
  fetchEnrollmentHistory,
  executePromotionBatch,
} from '@/services/studentPromotionService';
import { toKhmerNum } from '@/lib/khmerNumerals';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import {
  GraduationCap,
  History,
  Search,
  X,
  Check,
  Sparkles,
} from 'lucide-react';

interface StudentPromotionModalProps {
  open: boolean;
  onClose: () => void;
  onSuccess: () => void;
  promotedBy: string;
}

export function StudentPromotionModal({
  open,
  onClose,
  onSuccess,
  promotedBy,
}: StudentPromotionModalProps) {
  const [activeTab, setActiveTab] = useState<'promote' | 'history'>('promote');

  // Academic Years & Classes
  const [years, setYears] = useState<AcademicYearRow[]>([]);
  const [fromYearId, setFromYearId] = useState('');
  const [toYearId, setToYearId] = useState('');

  const [fromClasses, setFromClasses] = useState<ClassItem[]>([]);
  const [toClasses, setToClasses] = useState<ClassItem[]>([]);
  const [fromClassId, setFromClassId] = useState('');
  const [toClassId, setToClassId] = useState('');
  const [repeatToClassId, setRepeatToClassId] = useState('');

  // Students, Scores & Decisions
  const [students, setStudents] = useState<StudentWithClass[]>([]);
  const [annualAvgMap, setAnnualAvgMap] = useState<Record<string, number | null>>({});
  const [decisions, setDecisions] = useState<Record<string, 'promoted' | 'repeated' | 'graduated' | 'dropped'>>({});
  const [loading, setLoading] = useState(false);
  const [executing, setExecuting] = useState(false);

  // History Tab states
  const [historyRecords, setHistoryRecords] = useState<StudentEnrollmentRecord[]>([]);
  const [historySearch, setHistorySearch] = useState('');
  const [historyFilterDecision, setHistoryFilterDecision] = useState('all');

  // 1. Load Academic Years on Open
  useEffect(() => {
    if (!open) return;
    let active = true;

    async function loadYears() {
      try {
        const yList = await fetchAcademicYears();
        if (!active) return;
        setYears(yList);

        const currentYear = yList.find((y) => y.is_current) || yList[0];
        if (currentYear) {
          setFromYearId(currentYear.id);
          // Set toYear as next year or same if only 1 year exists
          const nextYear = yList.find((y) => y.id !== currentYear.id) || currentYear;
          setToYearId(nextYear.id);
        }
      } catch (err) {
        console.error('Failed to load academic years:', err);
      }
    }

    loadYears();
    loadHistory();

    return () => {
      active = false;
    };
  }, [open]);

  // 2. Load Classes for fromYearId
  useEffect(() => {
    if (!fromYearId) return;
    async function loadFromClasses() {
      try {
        const list = await fetchClasses(fromYearId);
        setFromClasses(list);
        if (list.length > 0) {
          setFromClassId(list[0].id);
        } else {
          setFromClassId('');
          setStudents([]);
        }
      } catch (err) {
        console.error(err);
      }
    }
    loadFromClasses();
  }, [fromYearId]);

  // 3. Load Classes for toYearId
  useEffect(() => {
    if (!toYearId) return;
    async function loadToClasses() {
      try {
        const list = await fetchClasses(toYearId);
        setToClasses(list);
        if (list.length > 0) {
          setToClassId(list[0].id);
          setRepeatToClassId(list[0].id);
        } else {
          setToClassId('');
          setRepeatToClassId('');
        }
      } catch (err) {
        console.error(err);
      }
    }
    loadToClasses();
  }, [toYearId]);

  // Auto-match smart default target classes when fromClass or toClasses change
  useEffect(() => {
    const srcCls = fromClasses.find((c) => c.id === fromClassId);
    if (!srcCls || toClasses.length === 0) return;

    const suffix = srcCls.class_name.replace(/^[0-9]+/, '');
    const nextGradeMatch =
      toClasses.find((c) => c.grade_level === srcCls.grade_level + 1 && c.class_name.endsWith(suffix)) ||
      toClasses.find((c) => c.grade_level === srcCls.grade_level + 1);
    if (nextGradeMatch) setToClassId(nextGradeMatch.id);

    const sameGradeMatch =
      toClasses.find((c) => c.class_name === srcCls.class_name) ||
      toClasses.find((c) => c.grade_level === srcCls.grade_level);
    if (sameGradeMatch) setRepeatToClassId(sameGradeMatch.id);
  }, [fromClassId, fromClasses, toClasses]);

  // 4. Load Students + Annual Averages when fromClassId changes
  useEffect(() => {
    if (!fromClassId) {
      setStudents([]);
      setAnnualAvgMap({});
      setDecisions({});
      return;
    }
    let active = true;
    async function loadClassStudents() {
      setLoading(true);
      try {
        const srcCls = fromClasses.find((c) => c.id === fromClassId);
        const stuList = await fetchStudents(fromClassId);
        if (!active) return;
        setStudents(stuList);

        // Compute Annual Averages for students in this class
        const avgMap: Record<string, number | null> = {};
        if (stuList.length > 0 && fromYearId) {
          const [subjs, tms] = await Promise.all([fetchSubjects(), fetchTermMonths(fromYearId)]);
          const tmIds = tms.map((m) => m.id);
          const stuIds = stuList.map((s) => s.id);
          const scList = tmIds.length > 0 ? await fetchAllScoresForStudents(stuIds, tmIds) : [];
          const scoreMap = new Map<string, number>();
          scList.forEach((sc) => {
            if (sc.score_value !== null && sc.score_value !== undefined) {
              scoreMap.set(`${sc.student_id}_${sc.subject_id}_${sc.term_month_id}`, Number(sc.score_value));
            }
          });
          const gradeLevel = srcCls?.grade_level || 7;
          stuList.forEach((s) => {
            avgMap[s.id] = computeStudentPeriodAvg50({
              studentId: s.id,
              gradeLevel,
              subjects: subjs.filter((x) => x.active !== false),
              termMonths: tms,
              scoreMap,
              period: 'annual',
            });
          });
        }
        if (!active) return;
        setAnnualAvgMap(avgMap);

        // Smart default decision based on dropout status & score if available
        const initialDecisions: Record<string, 'promoted' | 'repeated' | 'graduated' | 'dropped'> = {};
        stuList.forEach((s) => {
          const isDropped =
            s.status === 'dropped' ||
            s.dropout_status === 'dropout_sem1' ||
            s.dropout_status === 'dropout_sem2' ||
            s.dropout_status === 'dropped' ||
            s.dropout_status === 'transferred_out';
          if (isDropped) {
            initialDecisions[s.id] = 'dropped';
          } else if (srcCls?.grade_level === 9 && (avgMap[s.id] === null || avgMap[s.id]! >= 25)) {
            initialDecisions[s.id] = 'graduated';
          } else if (avgMap[s.id] !== null && avgMap[s.id]! < 25) {
            initialDecisions[s.id] = 'repeated';
          } else {
            initialDecisions[s.id] = 'promoted';
          }
        });
        setDecisions(initialDecisions);
      } catch (err) {
        console.error(err);
      } finally {
        if (active) setLoading(false);
      }
    }
    loadClassStudents();
    return () => {
      active = false;
    };
  }, [fromClassId, fromYearId, fromClasses]);

  // Load History
  const loadHistory = async () => {
    try {
      const records = await fetchEnrollmentHistory();
      setHistoryRecords(records);
    } catch (e) {
      console.error(e);
    }
  };

  if (!open) return null;

  const fromYear = years.find((y) => y.id === fromYearId);
  const toYear = years.find((y) => y.id === toYearId);
  const fromClass = fromClasses.find((c) => c.id === fromClassId);
  const toClass = toClasses.find((c) => c.id === toClassId);
  const repeatToClass = toClasses.find((c) => c.id === repeatToClassId);

  const handleSetDecision = (studentId: string, decision: 'promoted' | 'repeated' | 'graduated' | 'dropped') => {
    setDecisions((prev) => ({ ...prev, [studentId]: decision }));
  };

  const handleSelectAllPromoted = () => {
    const updated: Record<string, 'promoted' | 'repeated' | 'graduated' | 'dropped'> = {};
    students.forEach((s) => {
      updated[s.id] = 'promoted';
    });
    setDecisions(updated);
  };

  const handleAutoDetectByScores = () => {
    const updated: Record<string, 'promoted' | 'repeated' | 'graduated' | 'dropped'> = {};
    students.forEach((s) => {
      const isDropped =
        s.status === 'dropped' ||
        s.dropout_status === 'dropout_sem1' ||
        s.dropout_status === 'dropout_sem2' ||
        s.dropout_status === 'dropped' ||
        s.dropout_status === 'transferred_out';
      const avg = annualAvgMap[s.id];
      if (isDropped) {
        updated[s.id] = 'dropped';
      } else if (avg !== null && avg !== undefined && avg < 25) {
        updated[s.id] = 'repeated';
      } else if (fromClass?.grade_level === 9) {
        updated[s.id] = 'graduated';
      } else {
        updated[s.id] = 'promoted';
      }
    });
    setDecisions(updated);
  };

  const handleExecutePromotion = async () => {
    if (!fromYear || !fromClass) {
      alert('សូមជ្រើសរើសឆ្នាំសិក្សា និងថ្នាក់ដើម');
      return;
    }
    const hasPromoted = Object.values(decisions).some((d) => d === 'promoted');
    const hasRepeated = Object.values(decisions).some((d) => d === 'repeated');
    if (hasPromoted && !toClass) {
      alert('សូមជ្រើសរើសថ្នាក់គោលដៅសម្រាប់សិស្សឡើងថ្នាក់');
      return;
    }
    if (hasRepeated && !repeatToClass) {
      alert('សូមជ្រើសរើសថ្នាក់គោលដៅសម្រាប់សិស្សត្រួតថ្នាក់');
      return;
    }

    const promotedCount = Object.values(decisions).filter((d) => d === 'promoted').length;
    const repeatedCount = Object.values(decisions).filter((d) => d === 'repeated').length;
    const graduatedCount = Object.values(decisions).filter((d) => d === 'graduated').length;
    const droppedCount = Object.values(decisions).filter((d) => d === 'dropped').length;

    const confirmMsg =
      `តើអ្នកប្រាកដជាចង់បញ្ជូនសិស្សពី ថ្នាក់ ${fromClass.class_name} (${fromYear.year_name}) ដូចខាងក្រោមមែនទេ?\n` +
      `• ឡើងថ្នាក់ (Promote): ${promotedCount} នាក់ ទៅថ្នាក់ ${toClass?.class_name || '-'}\n` +
      `• ត្រួតថ្នាក់ (Repeat): ${repeatedCount} នាក់ ទៅថ្នាក់ ${repeatToClass?.class_name || '-'}\n` +
      `• បញ្ចប់ការសិក្សា (Graduate): ${graduatedCount} នាក់\n` +
      `• ឈប់រៀន (Dropped): ${droppedCount} នាក់\n\n` +
      `ទិន្នន័យឆ្នាំចាស់ និងប្រភេទសិស្ស (ថ្មី/ត្រួតថ្នាក់) នឹងត្រូវបានធ្វើបច្ចុប្បន្នភាពដោយស្វ័យប្រវត្តិ។`;

    if (!confirm(confirmMsg)) return;

    setExecuting(true);
    try {
      const items: PromotionItem[] = students.map((s) => {
        const dec = decisions[s.id] || 'promoted';
        const chosenTarget = dec === 'repeated' ? repeatToClass : toClass;
        return {
          student: s,
          decision: dec,
          targetClassId: chosenTarget?.id,
          targetClassName: chosenTarget?.class_name,
          annualAvg50: annualAvgMap[s.id] ?? null,
        };
      });

      const res = await executePromotionBatch({
        fromYearId: fromYear.id,
        fromYearName: fromYear.year_name,
        fromClassId: fromClass.id,
        fromClassName: fromClass.class_name,
        toYearId: toYear?.id,
        toYearName: toYear?.year_name,
        defaultTargetClassId: toClass?.id,
        defaultTargetClassName: toClass?.class_name,
        defaultRepeatClassId: repeatToClass?.id,
        defaultRepeatClassName: repeatToClass?.class_name,
        items,
        promotedBy,
      });

      if (res.success) {
        alert(`បានបញ្ជូនសិស្សឡើងថ្នាក់ដោយជោគជ័យចំនួន ${res.count} នាក់!`);
        await loadHistory();
        onSuccess();
        onClose();
      } else {
        alert(res.error || 'មានបញ្ហាក្នុងការបញ្ជូនសិស្ស');
      }
    } catch (err: any) {
      console.error(err);
      alert('មានបញ្ហាក្នុងការបញ្ជូនសិស្ស');
    } finally {
      setExecuting(false);
    }
  };

  const filteredHistory = historyRecords.filter((rec) => {
    const q = historySearch.trim().toLowerCase();
    const matchSearch =
      !q ||
      rec.studentNameKh.toLowerCase().includes(q) ||
      rec.studentCode.toLowerCase().includes(q) ||
      rec.fromClassName.toLowerCase().includes(q);

    const matchDecision = historyFilterDecision === 'all' || rec.decision === historyFilterDecision;
    return matchSearch && matchDecision;
  });

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-2 sm:p-4 backdrop-blur-xs animate-in fade-in duration-150 overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="w-full max-w-5xl rounded-3xl bg-white shadow-2xl border border-slate-200 overflow-hidden my-auto flex flex-col max-h-[95vh] animate-in zoom-in-95 duration-150"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 px-4 sm:px-6 py-3.5 sm:py-4 bg-slate-50/70">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2.5 sm:gap-3">
              <div className="h-9 w-9 sm:h-10 sm:w-10 rounded-2xl bg-blue-700 text-white flex items-center justify-center shadow-md shadow-blue-500/20 shrink-0">
                <GraduationCap className="h-5 w-5" />
              </div>
              <div>
                <h3 className="font-bold text-slate-900 font-moul text-xs sm:text-base leading-snug">
                  បញ្ជូនសិស្សឡើងថ្នាក់ & ប្រវត្តិឆ្នាំចាស់
                </h3>
                <p className="text-[11px] sm:text-xs text-slate-500">
                  រៀបចំការឡើងថ្នាក់ទៅឆ្នាំសិក្សាថ្មី ដោយរក្សាទុកប្រវត្តិឆ្នាំចាស់ ១០០%
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="sm:hidden p-1.5 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 shrink-0"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <div className="flex items-center justify-between sm:justify-end gap-2">
            {/* Tabs */}
            <div className="grid grid-cols-2 sm:inline-flex w-full sm:w-auto rounded-xl bg-slate-200/70 p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setActiveTab('promote')}
                className={`px-3 py-1.5 rounded-lg font-semibold transition-all ${
                  activeTab === 'promote'
                    ? 'bg-white text-blue-700 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                បញ្ជូនឡើងថ្នាក់
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('history')}
                className={`px-3 py-1.5 rounded-lg font-semibold transition-all flex items-center justify-center gap-1.5 ${
                  activeTab === 'history'
                    ? 'bg-white text-blue-700 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <History className="h-3.5 w-3.5 shrink-0" />
                <span>ប្រវត្តិ ({toKhmerNum(historyRecords.length)})</span>
              </button>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="hidden sm:block p-1.5 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 shrink-0"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* TAB 1: PROMOTION WORKFLOW */}
        {activeTab === 'promote' && (
          <div className="flex-1 overflow-y-auto p-3.5 sm:p-6 space-y-4 sm:space-y-5">
            {/* Step 1 & 2: Source & Target Selectors */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 bg-slate-50 p-4 rounded-2xl border border-slate-200 text-xs">
              {/* From Source */}
              <div className="space-y-2">
                <span className="font-bold text-slate-900 flex items-center gap-1.5 text-xs">
                  <span className="h-5 w-5 rounded-full bg-slate-700 text-white flex items-center justify-center text-[10px]">
                    1
                  </span>
                  ថ្នាក់ និងឆ្នាំសិក្សាដើម (Source)
                </span>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="text-[10px] text-slate-500 font-semibold mb-0.5 block">ឆ្នាំសិក្សា</label>
                    <select
                      value={fromYearId}
                      onChange={(e) => setFromYearId(e.target.value)}
                      className="w-full border border-slate-200 rounded-xl px-2.5 py-1.5 bg-white font-mono text-xs focus:ring-2 focus:ring-blue-500"
                    >
                      {years.map((y) => (
                        <option key={y.id} value={y.id}>
                          {y.year_name} {y.is_current ? '(បច្ចុប្បន្ន)' : ''}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="text-[10px] text-slate-500 font-semibold mb-0.5 block">ថ្នាក់រៀន</label>
                    <select
                      value={fromClassId}
                      onChange={(e) => setFromClassId(e.target.value)}
                      className="w-full border border-slate-200 rounded-xl px-2.5 py-1.5 bg-white font-mono text-xs focus:ring-2 focus:ring-blue-500"
                    >
                      {fromClasses.map((c) => (
                        <option key={c.id} value={c.id}>
                          ថ្នាក់ {c.class_name} ({c.student_count} នាក់)
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              {/* To Target */}
              <div className="space-y-2 border-t md:border-t-0 md:border-l md:pl-4 border-slate-200">
                <span className="font-bold text-blue-900 flex items-center gap-1.5 text-xs">
                  <span className="h-5 w-5 rounded-full bg-blue-700 text-white flex items-center justify-center text-[10px]">
                    2
                  </span>
                  ថ្នាក់ និងឆ្នាំសិក្សាថ្មី (Target Classes)
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <div>
                    <label className="text-[10px] text-slate-500 font-semibold mb-0.5 block">ឆ្នាំសិក្សាថ្មី</label>
                    <select
                      value={toYearId}
                      onChange={(e) => setToYearId(e.target.value)}
                      className="w-full border border-blue-200 rounded-xl px-2 py-1.5 bg-white font-mono text-xs focus:ring-2 focus:ring-blue-500"
                    >
                      {years.map((y) => (
                        <option key={y.id} value={y.id}>
                          {y.year_name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="text-[10px] text-emerald-700 font-semibold mb-0.5 block">ថ្នាក់ឡើងថ្មី</label>
                    <select
                      value={toClassId}
                      onChange={(e) => setToClassId(e.target.value)}
                      className="w-full border border-emerald-200 rounded-xl px-2 py-1.5 bg-white font-mono text-xs focus:ring-2 focus:ring-emerald-500"
                    >
                      {toClasses.map((c) => (
                        <option key={c.id} value={c.id}>
                          ថ្នាក់ {c.class_name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="text-[10px] text-amber-700 font-semibold mb-0.5 block">ថ្នាក់ត្រួតថ្នាក់</label>
                    <select
                      value={repeatToClassId}
                      onChange={(e) => setRepeatToClassId(e.target.value)}
                      className="w-full border border-amber-200 rounded-xl px-2 py-1.5 bg-white font-mono text-xs focus:ring-2 focus:ring-amber-500"
                    >
                      {toClasses.map((c) => (
                        <option key={c.id} value={c.id}>
                          ថ្នាក់ {c.class_name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>
            </div>

            {/* Students Table with Decision Controls */}
            <div className="space-y-2">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                <div>
                  <h4 className="font-bold text-slate-800">
                    បញ្ជីសិស្សថ្នាក់ {fromClass?.class_name || ''} ({toKhmerNum(students.length)} នាក់)
                  </h4>
                  <p className="text-[11px] text-slate-500">
                    កំណត់ស្ថានភាពឡើងថ្នាក់សម្រាប់សិស្សម្នាក់ៗ ដោយផ្ទៀងផ្ទាត់ជាមួយមធ្យមភាគប្រចាំឆ្នាំ
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={handleAutoDetectByScores}
                    className="text-xs border-blue-300 text-blue-800 bg-blue-50/60 hover:bg-blue-100"
                  >
                    <Sparkles className="h-3.5 w-3.5 mr-1 text-blue-600" />
                    កំណត់ស្វ័យប្រវត្តិតាមពិន្ទុ (&gt;=២៥ ជាប់)
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={handleSelectAllPromoted}
                    className="text-xs border-emerald-300 text-emerald-800 bg-emerald-50/50 hover:bg-emerald-100"
                  >
                    <Check className="h-3.5 w-3.5 mr-1 text-emerald-600" />
                    ឡើងថ្នាក់ទាំងអស់
                  </Button>
                </div>
              </div>

              {/* Mobile Card View (No horizontal scroll needed on phones) */}
              <div className="md:hidden space-y-2.5 max-h-[380px] overflow-y-auto pr-0.5">
                {students.map((s, idx) => {
                  const dec = decisions[s.id] || 'promoted';
                  const avg = annualAvgMap[s.id];
                  return (
                    <div
                      key={s.id}
                      className="rounded-xl border border-slate-200 bg-white p-3 space-y-2.5 shadow-2xs"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="text-[11px] font-mono text-slate-400">
                              #{toKhmerNum(idx + 1)}
                            </span>
                            <span className="text-xs font-bold text-slate-900 truncate">
                              {s.name_kh}
                            </span>
                            <span className="text-[11px] text-slate-500">({s.gender})</span>
                          </div>
                          <p className="text-[11px] font-mono font-semibold text-blue-700 mt-0.5">
                            អត្តលេខ៖ {s.student_code}
                          </p>
                        </div>
                        <div className="shrink-0">
                          {avg !== null && avg !== undefined ? (
                            <span
                              className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold tabular-nums ${
                                avg >= 25
                                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                  : 'bg-rose-50 text-rose-700 border border-rose-200'
                              }`}
                            >
                              មធ្យម៖ {avg.toFixed(2)}
                            </span>
                          ) : (
                            <span className="text-slate-400 text-[11px]">គ្មានពិន្ទុ</span>
                          )}
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleSetDecision(s.id, 'promoted')}
                          className={`px-2.5 py-2 rounded-lg text-[11px] font-semibold transition-all text-center ${
                            dec === 'promoted'
                              ? 'bg-emerald-600 text-white shadow-xs'
                              : 'bg-slate-100 text-slate-600 hover:bg-emerald-50 hover:text-emerald-700'
                          }`}
                        >
                          🟢 ឡើងថ្នាក់
                        </button>
                        <button
                          type="button"
                          onClick={() => handleSetDecision(s.id, 'repeated')}
                          className={`px-2.5 py-2 rounded-lg text-[11px] font-semibold transition-all text-center ${
                            dec === 'repeated'
                              ? 'bg-amber-500 text-white shadow-xs'
                              : 'bg-slate-100 text-slate-600 hover:bg-amber-50 hover:text-amber-700'
                          }`}
                        >
                          🟡 ត្រួតថ្នាក់
                        </button>
                        <button
                          type="button"
                          onClick={() => handleSetDecision(s.id, 'graduated')}
                          className={`px-2.5 py-2 rounded-lg text-[11px] font-semibold transition-all text-center ${
                            dec === 'graduated'
                              ? 'bg-indigo-600 text-white shadow-xs'
                              : 'bg-slate-100 text-slate-600 hover:bg-indigo-50 hover:text-indigo-700'
                          }`}
                        >
                          🎓 បញ្ចប់
                        </button>
                        <button
                          type="button"
                          onClick={() => handleSetDecision(s.id, 'dropped')}
                          className={`px-2.5 py-2 rounded-lg text-[11px] font-semibold transition-all text-center ${
                            dec === 'dropped'
                              ? 'bg-rose-600 text-white shadow-xs'
                              : 'bg-slate-100 text-slate-600 hover:bg-rose-50 hover:text-rose-700'
                          }`}
                        >
                          🔴 ឈប់រៀន
                        </button>
                      </div>
                    </div>
                  );
                })}

                {students.length === 0 && (
                  <div className="py-8 text-center text-xs text-slate-400 border border-slate-200 rounded-xl">
                    {loading ? 'កំពុងទាញយកទិន្នន័យសិស្ស និងពិន្ទុ...' : 'មិនមានសិស្សក្នុងថ្នាក់នេះទេ'}
                  </div>
                )}
              </div>

              {/* Desktop Table (with horizontal + vertical scroll) */}
              <div className="hidden md:block border border-slate-200 rounded-2xl overflow-x-auto overflow-y-auto shadow-xs max-h-[380px]">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold sticky top-0 z-10">
                    <tr>
                      <th className="py-2.5 px-3">ល.រ</th>
                      <th className="py-2.5 px-3">អត្តលេខ</th>
                      <th className="py-2.5 px-3">គោត្តនាម-នាម</th>
                      <th className="py-2.5 px-3">ភេទ</th>
                      <th className="py-2.5 px-3 text-center">មធ្យមភាគឆ្នាំ</th>
                      <th className="py-2.5 px-3 text-center">ការសម្រេចឡើងថ្នាក់</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {students.map((s, idx) => {
                      const dec = decisions[s.id] || 'promoted';
                      const avg = annualAvgMap[s.id];
                      return (
                        <tr key={s.id} className="hover:bg-slate-50/80 transition-colors">
                          <td className="py-2.5 px-3 text-slate-500 font-mono text-[11px]">
                            {toKhmerNum(idx + 1)}
                          </td>
                          <td className="py-2.5 px-3 font-mono font-bold text-blue-700">
                            {s.student_code}
                          </td>
                          <td className="py-2.5 px-3 font-semibold text-slate-900">
                            {s.name_kh}
                          </td>
                          <td className="py-2.5 px-3 text-slate-600">
                            {s.gender}
                          </td>
                          <td className="py-2.5 px-3 text-center">
                            {avg !== null && avg !== undefined ? (
                              <span
                                className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold tabular-nums ${
                                  avg >= 25
                                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                    : 'bg-rose-50 text-rose-700 border border-rose-200'
                                }`}
                              >
                                {avg.toFixed(2)}
                              </span>
                            ) : (
                              <span className="text-slate-400 text-[11px]">-</span>
                            )}
                          </td>
                          <td className="py-2.5 px-3">
                            <div className="flex items-center justify-center gap-1.5">
                              {/* Promoted */}
                              <button
                                type="button"
                                onClick={() => handleSetDecision(s.id, 'promoted')}
                                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-all ${
                                  dec === 'promoted'
                                    ? 'bg-emerald-600 text-white shadow-xs'
                                    : 'bg-slate-100 text-slate-600 hover:bg-emerald-50 hover:text-emerald-700'
                                }`}
                              >
                                🟢 ឡើងថ្នាក់
                              </button>

                              {/* Repeat */}
                              <button
                                type="button"
                                onClick={() => handleSetDecision(s.id, 'repeated')}
                                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-all ${
                                  dec === 'repeated'
                                    ? 'bg-amber-500 text-white shadow-xs'
                                    : 'bg-slate-100 text-slate-600 hover:bg-amber-50 hover:text-amber-700'
                                }`}
                              >
                                🟡 ត្រួតថ្នាក់
                              </button>

                              {/* Graduated */}
                              <button
                                type="button"
                                onClick={() => handleSetDecision(s.id, 'graduated')}
                                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-all ${
                                  dec === 'graduated'
                                    ? 'bg-indigo-600 text-white shadow-xs'
                                    : 'bg-slate-100 text-slate-600 hover:bg-indigo-50 hover:text-indigo-700'
                                }`}
                              >
                                🎓 បញ្ចប់
                              </button>

                              {/* Dropped */}
                              <button
                                type="button"
                                onClick={() => handleSetDecision(s.id, 'dropped')}
                                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-all ${
                                  dec === 'dropped'
                                    ? 'bg-rose-600 text-white shadow-xs'
                                    : 'bg-slate-100 text-slate-600 hover:bg-rose-50 hover:text-rose-700'
                                }`}
                              >
                                🔴 ឈប់រៀន
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}

                    {students.length === 0 && (
                      <tr>
                        <td colSpan={6} className="py-8 text-center text-slate-400">
                          {loading ? 'កំពុងទាញយកទិន្នន័យសិស្ស និងពិន្ទុ...' : 'មិនមានសិស្សក្នុងថ្នាក់នេះទេ'}
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: ENROLLMENT HISTORY */}
        {activeTab === 'history' && (
          <div className="flex-1 overflow-y-auto p-6 space-y-4">
            <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
              <div className="relative w-full sm:w-72">
                <Search className="h-4 w-4 absolute left-3 top-2.5 text-slate-400" />
                <Input
                  value={historySearch}
                  onChange={(e) => setHistorySearch(e.target.value)}
                  placeholder="ស្វែងរកតាមឈ្មោះ, អត្តលេខ..."
                  className="pl-9 text-xs"
                />
              </div>

              <div className="flex items-center gap-2">
                <span className="text-xs text-slate-500 font-semibold">ប្រភេទ៖</span>
                <select
                  value={historyFilterDecision}
                  onChange={(e) => setHistoryFilterDecision(e.target.value)}
                  className="text-xs border border-slate-200 rounded-xl px-3 py-1.5 bg-slate-50"
                >
                  <option value="all">ទាំងអស់</option>
                  <option value="promoted">ឡើងថ្នាក់</option>
                  <option value="repeated">ត្រួតថ្នាក់</option>
                  <option value="graduated">បញ្ចប់ការសិក្សា</option>
                  <option value="dropped">ឈប់រៀន</option>
                </select>
              </div>
            </div>

            <div className="border border-slate-200 rounded-2xl overflow-hidden shadow-xs max-h-[440px] overflow-y-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold sticky top-0 z-10">
                  <tr>
                    <th className="py-2.5 px-3">អត្តលេខ</th>
                    <th className="py-2.5 px-3">ឈ្មោះសិស្ស</th>
                    <th className="py-2.5 px-3">ថ្នាក់ដើម & ឆ្នាំ</th>
                    <th className="py-2.5 px-3">ថ្នាក់ថ្មី & ឆ្នាំ</th>
                    <th className="py-2.5 px-3">ការសម្រេច</th>
                    <th className="py-2.5 px-3">កាលបរិច្ឆេទ</th>
                    <th className="py-2.5 px-3">អនុវត្តដោយ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredHistory.map((rec) => (
                    <tr key={rec.id} className="hover:bg-slate-50/80">
                      <td className="py-2.5 px-3 font-mono font-bold text-blue-700">
                        {rec.studentCode}
                      </td>
                      <td className="py-2.5 px-3 font-semibold text-slate-900">
                        {rec.studentNameKh}
                      </td>
                      <td className="py-2.5 px-3 text-slate-600">
                        ថ្នាក់ {rec.fromClassName} ({rec.fromYearName})
                      </td>
                      <td className="py-2.5 px-3 text-slate-600">
                        {rec.toClassName ? `ថ្នាក់ ${rec.toClassName} (${rec.toYearName || ''})` : '-'}
                      </td>
                      <td className="py-2.5 px-3">
                        <Badge
                          variant="outline"
                          className={`text-[10px] ${
                            rec.decision === 'promoted'
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : rec.decision === 'repeated'
                              ? 'bg-amber-50 text-amber-700 border-amber-200'
                              : rec.decision === 'graduated'
                              ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
                              : 'bg-rose-50 text-rose-700 border-rose-200'
                          }`}
                        >
                          {rec.decisionLabelKh}
                        </Badge>
                      </td>
                      <td className="py-2.5 px-3 text-slate-400 font-mono text-[10px]">
                        {new Date(rec.promotedAt).toLocaleDateString('km-KH')}
                      </td>
                      <td className="py-2.5 px-3 text-slate-600">
                        {rec.promotedBy}
                      </td>
                    </tr>
                  ))}

                  {filteredHistory.length === 0 && (
                    <tr>
                      <td colSpan={7} className="py-8 text-center text-slate-400">
                        មិនទាន់មានប្រវត្តិនៃការបញ្ជូនសិស្សឡើងថ្នាក់នៅឡើយទេ
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Modal Footer */}
        <div className="border-t border-slate-100 px-6 py-3 bg-white flex items-center justify-between text-xs text-slate-500">
          <span>
            {activeTab === 'promote' && (
              <>
                សិស្សសរុប៖ <strong>{toKhmerNum(students.length)}</strong> នាក់
              </>
            )}
          </span>

          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={onClose} className="text-xs">
              បិទ
            </Button>
            {activeTab === 'promote' && (
              <Button
                size="sm"
                onClick={handleExecutePromotion}
                disabled={executing || students.length === 0}
                className="bg-blue-700 hover:bg-blue-800 text-white font-semibold text-xs px-5 shadow-sm"
              >
                {executing ? 'កំពុងដំណើរការ...' : 'បញ្ជាក់ការបញ្ជូនឡើងថ្នាក់'}
              </Button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
