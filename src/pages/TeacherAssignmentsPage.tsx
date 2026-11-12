import { useState, useEffect, useMemo } from 'react';
import { toKhmerNum } from '@/lib/khmerNumerals';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Select } from '@/components/ui/select';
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
  Users,
  Trash2,
  CheckCircle2,
  RefreshCw,
  AlertCircle,
  Save,
  Check,
  LayoutGrid,
  List,
  RotateCcw,
} from 'lucide-react';
import {
  AssignmentItem,
  fetchAssignments,
  deleteAssignment,
  syncTeacherAssignmentsForTeacher,
} from '@/services/assignmentsService';
import { fetchTeachers, TeacherRecord } from '@/services/teachersService';
import { fetchClasses, ClassRecord } from '@/services/classesService';
import { fetchSubjects, SubjectItem } from '@/services/subjectsService';
import { useAcademicYear } from '@/hooks/useAcademicYear';

export function TeacherAssignmentsPage() {
  const { activeYearId } = useAcademicYear();
  const [assignments, setAssignments] = useState<AssignmentItem[]>([]);
  const [teachers, setTeachers] = useState<TeacherRecord[]>([]);
  const [classes, setClasses] = useState<ClassRecord[]>([]);
  const [subjects, setSubjects] = useState<SubjectItem[]>([]);
  const [loading, setLoading] = useState(true);

  const [viewMode, setViewMode] = useState<'matrix' | 'table'>('matrix');

  // Matrix (Checklist by Teacher) state
  const [selectedTeacherId, setSelectedTeacherId] = useState('');
  const [gradeFilter, setGradeFilter] = useState<string>('all');
  const [draftSelection, setDraftSelection] = useState<Set<string>>(new Set());
  const [saving, setSaving] = useState(false);

  // Table view filters
  const [filterClass, setFilterClass] = useState('all');
  const [filterTeacher, setFilterTeacher] = useState('all');

  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setStatusMsg(msg);
    setTimeout(() => setStatusMsg(null), 3500);
  };

  const loadData = async (yearId?: string) => {
    const targetYear = yearId || activeYearId;
    setLoading(true);
    const [assignData, teachersData, classesData, subjectsData] = await Promise.all([
      fetchAssignments(targetYear),
      fetchTeachers(),
      fetchClasses(targetYear),
      fetchSubjects(),
    ]);

    const activeSubjs = subjectsData
      .filter((s) => s.active !== false)
      .sort((a, b) => (a.display_order ?? 999) - (b.display_order ?? 999) || a.name.localeCompare(b.name, 'km'));

    const sortedClasses = [...classesData].sort(
      (a, b) => a.grade_level - b.grade_level || a.class_name.localeCompare(b.class_name)
    );

    const sortedTeachers = [...teachersData].sort((a, b) =>
      a.name_kh.localeCompare(b.name_kh, 'km')
    );

    setAssignments(assignData);
    setTeachers(sortedTeachers);
    setClasses(sortedClasses);
    setSubjects(activeSubjs);

    if (sortedTeachers.length > 0 && (!selectedTeacherId || !sortedTeachers.some((t) => t.id === selectedTeacherId))) {
      setSelectedTeacherId(sortedTeachers[0].id);
    }

    setLoading(false);
  };

  useEffect(() => {
    if (activeYearId) {
      loadData(activeYearId);
    }
  }, [activeYearId]);

  // Saved set of `${class_id}__${subject_id}` for currently selected teacher
  const savedKeysForTeacher = useMemo(() => {
    const set = new Set<string>();
    assignments
      .filter((a) => a.teacher_id === selectedTeacherId)
      .forEach((a) => set.add(`${a.class_id}__${a.subject_id}`));
    return set;
  }, [assignments, selectedTeacherId]);

  // Map of `${class_id}__${subject_id}` -> AssignmentItem for OTHER teachers
  const lockedByOtherTeacher = useMemo(() => {
    const map = new Map<string, AssignmentItem>();
    assignments
      .filter((a) => a.teacher_id !== selectedTeacherId)
      .forEach((a) => map.set(`${a.class_id}__${a.subject_id}`, a));
    return map;
  }, [assignments, selectedTeacherId]);

  // Sync draftSelection whenever selectedTeacherId or saved assignments change
  useEffect(() => {
    setDraftSelection(new Set(savedKeysForTeacher));
    setErrorMsg(null);
  }, [selectedTeacherId, savedKeysForTeacher]);

  const isDirty = useMemo(() => {
    if (draftSelection.size !== savedKeysForTeacher.size) return true;
    for (const k of draftSelection) {
      if (!savedKeysForTeacher.has(k)) return true;
    }
    return false;
  }, [draftSelection, savedKeysForTeacher]);

  const selectedTeacher = useMemo(
    () => teachers.find((t) => t.id === selectedTeacherId) || null,
    [teachers, selectedTeacherId]
  );

  const visibleClasses = useMemo(() => {
    if (gradeFilter === 'all') return classes;
    return classes.filter((c) => String(c.grade_level) === gradeFilter);
  }, [classes, gradeFilter]);

  const availableGrades = useMemo(() => {
    return Array.from(new Set(classes.map((c) => c.grade_level))).sort((a, b) => a - b);
  }, [classes]);

  const handleToggleSubject = (classId: string, subjectId: string) => {
    const key = `${classId}__${subjectId}`;
    if (lockedByOtherTeacher.has(key)) return;

    setDraftSelection((prev) => {
      const next = new Set(prev);
      if (next.has(key)) {
        next.delete(key);
      } else {
        next.add(key);
      }
      return next;
    });
  };

  const handleResetDraft = () => {
    setDraftSelection(new Set(savedKeysForTeacher));
    setErrorMsg(null);
  };

  const handleSaveMatrix = async () => {
    if (!selectedTeacherId) return;
    setSaving(true);
    setErrorMsg(null);

    try {
      const desiredPairs = Array.from(draftSelection).map((k) => {
        const [class_id, subject_id] = k.split('__');
        return { class_id, subject_id };
      });

      const res = await syncTeacherAssignmentsForTeacher({
        teacherId: selectedTeacherId,
        classIdsInYear: classes.map((c) => c.id),
        desiredPairs,
      });

      await loadData(activeYearId);
      showToast(
        `បានរក្សាទុកការចាត់តាំងសម្រាប់ ${selectedTeacher?.name_kh || 'គ្រូ'} ជោគជ័យ (បន្ថែម ${toKhmerNum(res.added)} | ដកចេញ ${toKhmerNum(res.removed)})`
      );
    } catch (err: any) {
      setErrorMsg(err?.message || 'មិនអាចរក្សាទុកការចាត់តាំងបានទេ');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteRow = async (id: string, label: string) => {
    if (!confirm(`តើអ្នកប្រាកដថាចង់ដកការចាត់តាំង "${label}" នេះចេញមែនទេ?`)) return;
    const ok = await deleteAssignment(id);
    if (ok) {
      setAssignments((prev) => prev.filter((a) => a.id !== id));
      showToast(`បានដកការចាត់តាំង "${label}" ចេញដោយជោគជ័យ`);
    }
  };

  const filteredTableAssignments = useMemo(() => {
    return assignments.filter((a) => {
      const matchClass = filterClass === 'all' || a.class_id === filterClass;
      const matchTeacher = filterTeacher === 'all' || a.teacher_id === filterTeacher;
      return matchClass && matchTeacher;
    });
  }, [assignments, filterClass, filterTeacher]);

  return (
    <div className="space-y-6 pb-20">
      {/* Toast Feedback */}
      {statusMsg && (
        <div className="fixed bottom-20 right-6 z-50 flex items-center gap-2 px-4 py-3 bg-slate-900 text-white rounded-xl shadow-xl border border-slate-700 animate-in slide-in-from-bottom-3 duration-200 text-xs">
          <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
          <span className="font-medium">{statusMsg}</span>
        </div>
      )}

      {/* Header + Mode Switcher */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 font-moul">
            ការបែងចែកភារកិច្ចបង្រៀន
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            បែងចែកមុខវិជ្ជាបង្រៀនតាមគ្រូបង្រៀនដោយធីកជ្រើសរើស — មុខវិជ្ជាដែលមានគ្រូផ្សេងបង្រៀនរួចនឹងត្រូវចាក់សោការពារកុំឱ្យជាន់គ្នា
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-xl bg-slate-100 p-1 border border-slate-200">
            <button
              type="button"
              onClick={() => setViewMode('matrix')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                viewMode === 'matrix'
                  ? 'bg-white text-blue-700 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5" />
              ចាត់តាំងរហ័ស (តាមគ្រូ)
            </button>
            <button
              type="button"
              onClick={() => setViewMode('table')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                viewMode === 'table'
                  ? 'bg-white text-blue-700 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <List className="h-3.5 w-3.5" />
              តារាងសង្ខេប ({toKhmerNum(assignments.length)})
            </button>
          </div>

          <Button
            variant="outline"
            size="sm"
            onClick={() => loadData(activeYearId)}
            className="text-xs"
            disabled={loading}
          >
            <RefreshCw className={`h-3.5 w-3.5 mr-1.5 ${loading ? 'animate-spin' : ''}`} />
            ផ្ទុកឡើងវិញ
          </Button>
        </div>
      </div>

      {/* VIEW 1: CHECKLIST MATRIX BY TEACHER (Matching requested UX) */}
      {viewMode === 'matrix' && (
        <div className="space-y-5">
          {/* Teacher Selector & Grade Filter Bar */}
          <Card className="border-slate-200 shadow-xs bg-white">
            <CardContent className="p-4 sm:p-5">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div>
                  <h2 className="text-xl font-bold text-slate-900 font-moul flex items-center gap-2 flex-wrap">
                    <span>ចាត់តាំងគ្រូ · {selectedTeacher?.name_kh || '...'}</span>
                    {selectedTeacher?.spec1 && (
                      <Badge variant="outline" className="text-[11px] font-sans font-semibold bg-blue-50 text-blue-700 border-blue-200">
                        ឯកទេស៖ {selectedTeacher.spec1}
                        {selectedTeacher.spec2 ? ` / ${selectedTeacher.spec2}` : ''}
                      </Badge>
                    )}
                  </h2>
                  <p className="text-xs text-slate-500 mt-1">
                    ធីកជ្រើសរើសមុខវិជ្ជាដែលគ្រូនេះបង្រៀន (ប្រអប់ពណ៌ប្រផេះគឺមានគ្រូផ្សេងបង្រៀនរួចហើយ)
                  </p>
                </div>

                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                  <div className="min-w-[230px]">
                    <Select
                      value={selectedTeacherId}
                      onChange={(e) => setSelectedTeacherId(e.target.value)}
                      className="text-xs font-semibold border-blue-200 focus:border-blue-500"
                    >
                      {teachers.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name_kh} {t.spec1 ? `(${t.spec1})` : ''}
                        </option>
                      ))}
                    </Select>
                  </div>

                  <div className="min-w-[140px]">
                    <Select
                      value={gradeFilter}
                      onChange={(e) => setGradeFilter(e.target.value)}
                      className="text-xs"
                    >
                      <option value="all">គ្រប់កម្រិតថ្នាក់</option>
                      {availableGrades.map((g) => (
                        <option key={g} value={String(g)}>
                          ថ្នាក់ទី {toKhmerNum(g)}
                        </option>
                      ))}
                    </Select>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>

          {errorMsg && (
            <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 font-medium">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-red-600" />
              <span>{errorMsg}</span>
            </div>
          )}

          {loading ? (
            <div className="p-12 text-center text-slate-400 text-xs bg-white rounded-2xl border border-slate-200">
              កំពុងទាញយកទិន្នន័យថ្នាក់ និងមុខវិជ្ជា...
            </div>
          ) : visibleClasses.length === 0 ? (
            <div className="p-12 text-center text-slate-400 text-xs bg-white rounded-2xl border border-slate-200">
              មិនមានថ្នាក់រៀនក្នុងឆ្នាំសិក្សានេះទេ
            </div>
          ) : (
            <div className="space-y-5">
              {visibleClasses.map((cls) => {
                const selectedInThisClass = subjects.filter(
                  (s) => s.id && draftSelection.has(`${cls.id}__${s.id}`)
                ).length;
                const isHomeroom = cls.homeroom_teacher_id === selectedTeacherId;

                return (
                  <Card
                    key={cls.id}
                    className="border-slate-200/90 shadow-xs rounded-2xl bg-white overflow-hidden"
                  >
                    <CardContent className="p-5 sm:p-6 space-y-4">
                      {/* Class Card Header */}
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <div className="flex items-center gap-2">
                            <h3 className="text-lg font-bold text-slate-900 font-moul">
                              ថ្នាក់ {cls.class_name}
                            </h3>
                            {isHomeroom && (
                              <Badge variant="success" className="text-[10px]">
                                គ្រូបន្ទុកថ្នាក់
                              </Badge>
                            )}
                          </div>
                          <p className="text-xs text-slate-500 mt-0.5">
                            កម្រិតថ្នាក់ទី {toKhmerNum(cls.grade_level)}
                          </p>
                        </div>

                        <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-semibold bg-blue-50 text-blue-700 border border-blue-200">
                          {toKhmerNum(selectedInThisClass)} មុខវិជ្ជា
                        </span>
                      </div>

                      {/* 3-Column Subject Checkbox Grid */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                        {subjects.map((subj) => {
                          if (!subj.id) return null;
                          const key = `${cls.id}__${subj.id}`;
                          const isChecked = draftSelection.has(key);
                          const lockedInfo = lockedByOtherTeacher.get(key);
                          const isLocked = Boolean(lockedInfo);

                          return (
                            <button
                              key={subj.id}
                              type="button"
                              disabled={isLocked}
                              onClick={() => handleToggleSubject(cls.id, subj.id!)}
                              className={`w-full text-left px-4 py-3 rounded-xl border transition-all flex items-center gap-3 ${
                                isLocked
                                  ? 'bg-slate-50 border-slate-200 text-slate-400 cursor-not-allowed opacity-75'
                                  : isChecked
                                  ? 'bg-blue-50/40 border-blue-500 ring-1 ring-blue-500/20 text-slate-900 cursor-pointer shadow-2xs'
                                  : 'bg-white border-slate-200 hover:border-blue-300 hover:bg-slate-50/60 text-slate-800 cursor-pointer'
                              }`}
                            >
                              {/* Custom Checkbox */}
                              <span
                                className={`h-5 w-5 rounded-md flex items-center justify-center shrink-0 border transition-colors ${
                                  isLocked
                                    ? 'bg-slate-100 border-slate-300'
                                    : isChecked
                                    ? 'bg-blue-600 border-blue-600 text-white'
                                    : 'bg-white border-slate-300'
                                }`}
                              >
                                {isChecked && !isLocked && <Check className="h-3.5 w-3.5 stroke-[3]" />}
                              </span>

                              {/* Subject Title & Teacher Lock Subtitle */}
                              <div className="min-w-0 flex-1">
                                <p
                                  className={`text-sm truncate ${
                                    isLocked
                                      ? 'font-medium text-slate-400'
                                      : isChecked
                                      ? 'font-bold text-slate-900'
                                      : 'font-semibold text-slate-800'
                                  }`}
                                >
                                  {subj.name}
                                </p>
                                {isLocked && lockedInfo && (
                                  <p className="text-[11px] text-slate-400 truncate mt-0.5">
                                    បង្រៀនដោយ {lockedInfo.teacher_name}
                                  </p>
                                )}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}

          {/* Sticky Bottom Save Bar */}
          <div className="sticky bottom-3 z-20 rounded-2xl bg-white/95 backdrop-blur-md border border-slate-200 shadow-lg px-5 py-3.5 flex flex-col sm:flex-row items-center justify-between gap-3">
            <div className="flex items-center gap-3 text-sm text-slate-700">
              <span>
                សរុប៖{' '}
                <strong className="text-blue-700 font-bold text-base">
                  {toKhmerNum(draftSelection.size)}
                </strong>{' '}
                ការចាត់តាំង
              </span>
              {isDirty && (
                <Badge variant="warning" className="text-[11px]">
                  មានការកែប្រែមិនទាន់រក្សាទុក
                </Badge>
              )}
            </div>

            <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
              {isDirty && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleResetDraft}
                  disabled={saving}
                  className="text-xs"
                >
                  <RotateCcw className="h-3.5 w-3.5 mr-1.5" />
                  ត្រឡប់ដើម
                </Button>
              )}
              <Button
                type="button"
                onClick={handleSaveMatrix}
                disabled={saving || !selectedTeacherId}
                className="bg-blue-600 hover:bg-blue-700 text-white font-semibold px-6 py-2.5 rounded-xl shadow-md shadow-blue-500/20 text-xs sm:text-sm"
              >
                <Save className="h-4 w-4 mr-2" />
                {saving ? 'កំពុងរក្សាទុក...' : 'រក្សាទុកការចាត់តាំង'}
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* VIEW 2: FULL SCHOOL SUMMARY TABLE */}
      {viewMode === 'table' && (
        <div className="space-y-4">
          <Card className="border-slate-200 shadow-xs">
            <CardContent className="p-4 flex flex-col sm:flex-row gap-3 items-center justify-between">
              <div className="flex flex-col sm:flex-row gap-3 w-full sm:w-auto">
                <div className="w-full sm:w-48">
                  <Select
                    value={filterClass}
                    onChange={(e) => setFilterClass(e.target.value)}
                    className="text-xs"
                  >
                    <option value="all">គ្រប់ថ្នាក់ទាំងអស់</option>
                    {classes.map((c) => (
                      <option key={c.id} value={c.id}>
                        ថ្នាក់ {c.class_name}
                      </option>
                    ))}
                  </Select>
                </div>

                <div className="w-full sm:w-64">
                  <Select
                    value={filterTeacher}
                    onChange={(e) => setFilterTeacher(e.target.value)}
                    className="text-xs"
                  >
                    <option value="all">គ្រប់គ្រូបង្រៀនទាំងអស់</option>
                    {teachers.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name_kh}
                      </option>
                    ))}
                  </Select>
                </div>
              </div>

              <div className="flex items-center space-x-2 text-xs text-slate-500">
                <Users className="h-4 w-4 text-blue-600" />
                <span>បង្ហាញ៖ {toKhmerNum(filteredTableAssignments.length)} មុខតំណែងបង្រៀន</span>
              </div>
            </CardContent>
          </Card>

          <Card className="border-slate-200 overflow-hidden shadow-xs">
            <Table>
              <TableHeader>
                <TableRow className="bg-slate-50/80">
                  <TableHead className="w-12 text-center text-xs">ល.រ</TableHead>
                  <TableHead className="text-xs">គ្រូបង្រៀន</TableHead>
                  <TableHead className="text-center text-xs">ថ្នាក់</TableHead>
                  <TableHead className="text-xs">មុខវិជ្ជាបង្រៀន</TableHead>
                  <TableHead className="text-center text-xs">ឋានៈបន្ថែម</TableHead>
                  <TableHead className="text-right text-xs">សកម្មភាព</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  <TableRow>
                    <TableCell colSpan={6} className="text-center py-8 text-slate-400 text-xs">
                      កំពុងទាញយកទិន្នន័យ...
                    </TableCell>
                  </TableRow>
                ) : filteredTableAssignments.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6} className="text-center py-8 text-slate-400 text-xs">
                      មិនទាន់មានទិន្នន័យចាត់តាំងគ្រូបង្រៀនទេ
                    </TableCell>
                  </TableRow>
                ) : (
                  filteredTableAssignments.map((a, idx) => (
                    <TableRow key={a.id} className="hover:bg-slate-50/70 transition-colors">
                      <TableCell className="text-center font-sans text-xs text-slate-400">
                        {toKhmerNum(idx + 1)}
                      </TableCell>
                      <TableCell className="text-xs font-bold text-slate-900">
                        {a.teacher_name}
                      </TableCell>
                      <TableCell className="text-center">
                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold bg-blue-50 text-blue-700 border border-blue-200 font-sans">
                          {a.class_name}
                        </span>
                      </TableCell>
                      <TableCell className="text-xs font-semibold text-slate-800">
                        <span className="mr-1.5 font-sans text-[10px] text-slate-400">[{a.subject_code}]</span>
                        {a.subject_name}
                      </TableCell>
                      <TableCell className="text-center">
                        {a.is_homeroom ? (
                          <Badge variant="success" className="text-[10px]">
                            គ្រូបន្ទុកថ្នាក់
                          </Badge>
                        ) : (
                          <span className="text-slate-400 text-xs">-</span>
                        )}
                      </TableCell>
                      <TableCell className="text-right">
                        <button
                          type="button"
                          onClick={() => handleDeleteRow(a.id, `${a.teacher_name} - ${a.subject_name} (${a.class_name})`)}
                          className="p-1.5 text-slate-400 hover:text-red-600 rounded hover:bg-red-50 transition-colors cursor-pointer"
                          title="ដកចេញ"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </Card>
        </div>
      )}
    </div>
  );
}
