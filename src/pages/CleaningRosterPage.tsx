import { useState, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { useAuth } from '@/contexts/AuthContext';
import { useAcademicYear } from '@/hooks/useAcademicYear';
import { useSchoolSettings } from '@/hooks/useSchoolSettings';
import { fetchClasses, ClassItem } from '@/services/classesService';
import { fetchStudents, StudentWithClass } from '@/services/studentsService';
import {
  DailyDutyGroup,
  DEFAULT_DAYS,
  DEFAULT_DUTIES,
  fetchCleaningRoster,
  saveCleaningRoster,
  autoDistributeCleaningGroups,
  analyzeCleaningRosterDuplicates,
  deduplicateCleaningGroups,
} from '@/services/cleaningRosterService';
import {
  ClassLeadershipRecord,
  fetchClassLeadership,
  saveClassLeadership,
  getLeaderStudentIds,
} from '@/services/classMonitorService';
import { toKhmerNum } from '@/lib/khmerNumerals';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Select } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import {
  Sparkles,
  Wand2,
  Printer,
  Save,
  Users,
  Crown,
  Shield,
  AlertTriangle,
  CheckCircle2,
  UserMinus,
  Search,
  Trash2,
  Eye,
  Edit3,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';

export function CleaningRosterPage() {
  const { profile, canManageAcademics, isHomeroomTeacher, homeroomClasses } = useAuth();
  const { activeYear, activeYearId } = useAcademicYear();
  const school = useSchoolSettings();

  const [allClasses, setAllClasses] = useState<ClassItem[]>([]);
  const [selectedClassId, setSelectedClassId] = useState<string>('');
  const [students, setStudents] = useState<StudentWithClass[]>([]);
  const [groups, setGroups] = useState<DailyDutyGroup[]>([]);
  const [leadership, setLeadership] = useState<ClassLeadershipRecord>({
    classId: '',
    className: '',
    monitorStudentId: null,
    viceMonitorStudentIds: [],
    excludeLeadersFromCleaning: true,
  });

  const [loadingClasses, setLoadingClasses] = useState(true);
  const [loadingRoster, setLoadingRoster] = useState(false);
  const [savingRoster, setSavingRoster] = useState(false);
  const [savingLeadership, setSavingLeadership] = useState(false);
  const [viewMode, setViewMode] = useState<'edit' | 'preview'>('edit');
  const [activeDayIndex, setActiveDayIndex] = useState(0);
  const [leadershipExpanded, setLeadershipExpanded] = useState(true);
  const [memberSearchByDay, setMemberSearchByDay] = useState<Record<number, string>>({});
  const [toast, setToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const showToast = (message: string, type: 'success' | 'error' = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 4000);
  };

  // Determine available classes based on role
  const availableClasses = useMemo(() => {
    if (canManageAcademics) return allClasses;
    if (isHomeroomTeacher) {
      const homeroomIds = new Set(homeroomClasses.map((c) => c.id));
      const matched = allClasses.filter((c) => homeroomIds.has(c.id));
      return matched.length > 0 ? matched : homeroomClasses;
    }
    return [];
  }, [allClasses, canManageAcademics, isHomeroomTeacher, homeroomClasses]);

  const selectedClass = useMemo(
    () => availableClasses.find((c) => c.id === selectedClassId) || null,
    [availableClasses, selectedClassId]
  );

  const canEdit = canManageAcademics || (isHomeroomTeacher && Boolean(selectedClass));

  // Load classes for active academic year
  useEffect(() => {
    let active = true;
    setLoadingClasses(true);
    fetchClasses(activeYearId || undefined)
      .then((list) => {
        if (!active) return;
        setAllClasses(list);
      })
      .finally(() => {
        if (active) setLoadingClasses(false);
      });
    return () => {
      active = false;
    };
  }, [activeYearId]);

  // Auto-select first available class
  useEffect(() => {
    if (availableClasses.length > 0 && !availableClasses.some((c) => c.id === selectedClassId)) {
      setSelectedClassId(availableClasses[0].id);
    }
  }, [availableClasses, selectedClassId]);

  // Load students, cleaning roster, and class leadership when selected class changes
  useEffect(() => {
    if (!selectedClass) return;
    let active = true;
    setLoadingRoster(true);

    Promise.all([
      fetchStudents(selectedClass.id, activeYearId || undefined),
      fetchCleaningRoster(selectedClass.id),
      fetchClassLeadership(selectedClass.id, selectedClass.class_name),
    ])
      .then(([stuList, savedRoster, savedLeadership]) => {
        if (!active) return;
        const activeStus = stuList.filter(
          (s) =>
            s.status === 'active' &&
            s.dropout_status !== 'dropped' &&
            s.dropout_status !== 'dropout_sem1' &&
            s.dropout_status !== 'dropout_sem2' &&
            s.student_condition !== 'transferred_out'
        );
        setStudents(activeStus);
        setLeadership(savedLeadership);

        if (savedRoster && savedRoster.groups && savedRoster.groups.length === 6) {
          setGroups(savedRoster.groups);
        } else {
          const excluded = savedLeadership.excludeLeadersFromCleaning
            ? getLeaderStudentIds(savedLeadership)
            : [];
          setGroups(
            autoDistributeCleaningGroups(activeStus, selectedClass.class_name, excluded)
          );
        }
      })
      .finally(() => {
        if (active) setLoadingRoster(false);
      });

    return () => {
      active = false;
    };
  }, [selectedClass?.id, activeYearId]);

  // Duplicate analysis across all 6 days
  const duplicateAnalysis = useMemo(() => analyzeCleaningRosterDuplicates(groups), [groups]);

  const leaderIdsSet = useMemo(() => {
    return new Set(getLeaderStudentIds(leadership));
  }, [leadership]);

  const excludedLeaderIds = useMemo(() => {
    return leadership.excludeLeadersFromCleaning ? getLeaderStudentIds(leadership) : [];
  }, [leadership]);

  const getStudentById = (id?: string | null) => students.find((s) => s.id === id);

  const getStudentName = (id?: string | null) => {
    if (!id) return 'មិនទាន់ជ្រើសរើស';
    const stu = getStudentById(id);
    return stu ? `${stu.name_kh} (${stu.gender})` : 'មិនស្គាល់';
  };

  const getLeadershipTag = (studentId: string): string | null => {
    if (leadership.monitorStudentId === studentId) return 'ប្រធានថ្នាក់';
    if (leadership.viceMonitorStudentIds.includes(studentId)) return 'អនុប្រធានថ្នាក់';
    return null;
  };

  // Find if a student is assigned on any day other than `currentDayOfWeek` (or even in another role)
  const getExistingAssignmentLabel = (studentId: string, currentDayOfWeek?: number): string | null => {
    const entries = duplicateAnalysis.assignmentsByStudent[studentId] || [];
    const other = entries.filter((e) => e.dayOfWeek !== currentDayOfWeek);
    if (other.length === 0) return null;
    return other.map((e) => e.dayNameKh).join(', ');
  };

  const handleLeaderChange = (dayIndex: number, field: 'leaderStudentId' | 'deputyStudentId', newStudentId: string) => {
    const currentDay = groups[dayIndex]?.dayOfWeek;
    if (newStudentId) {
      // Check if student is already assigned on another day
      const otherDay = getExistingAssignmentLabel(newStudentId, currentDay);
      if (otherDay) {
        const stu = getStudentById(newStudentId);
        showToast(
          `សិស្ស "${stu?.name_kh || ''}" មានវេនសម្អាតរួចហើយនៅ ${otherDay}! សិស្សម្នាក់អាចមានវេនតែ ១ ថ្ងៃប៉ុណ្ណោះ។`,
          'error'
        );
        return;
      }
    }

    setGroups((prev) =>
      prev.map((g, idx) => {
        if (idx !== dayIndex) return g;
        const next: DailyDutyGroup = { ...g, [field]: newStudentId || null };
        if (newStudentId) {
          // Avoid same student in two roles on the same day
          if (field === 'leaderStudentId' && next.deputyStudentId === newStudentId) {
            next.deputyStudentId = null;
          }
          if (field === 'deputyStudentId' && next.leaderStudentId === newStudentId) {
            next.leaderStudentId = null;
          }
          next.memberStudentIds = next.memberStudentIds.filter((id) => id !== newStudentId);
        }
        return next;
      })
    );
  };

  const handleToggleMember = (dayIndex: number, studentId: string) => {
    const grp = groups[dayIndex];
    if (!grp) return;
    const isAlreadyMember = grp.memberStudentIds.includes(studentId);

    if (isAlreadyMember) {
      setGroups((prev) =>
        prev.map((g, idx) =>
          idx === dayIndex
            ? { ...g, memberStudentIds: g.memberStudentIds.filter((id) => id !== studentId) }
            : g
        )
      );
      return;
    }

    // Prevent adding if already assigned to another day or as leader/deputy on same day
    if (grp.leaderStudentId === studentId || grp.deputyStudentId === studentId) {
      showToast('សិស្សនេះជាប្រធាន ឬអនុប្រធានក្រុមក្នុងថ្ងៃនេះរួចហើយ!', 'error');
      return;
    }

    const otherDay = getExistingAssignmentLabel(studentId, grp.dayOfWeek);
    if (otherDay) {
      const stu = getStudentById(studentId);
      showToast(
        `សិស្ស "${stu?.name_kh || ''}" មានវេនសម្អាតរួចហើយនៅ ${otherDay}! មិនអាចដាក់ ២ ថ្ងៃបានទេ។`,
        'error'
      );
      return;
    }

    setGroups((prev) =>
      prev.map((g, idx) =>
        idx === dayIndex ? { ...g, memberStudentIds: [...g.memberStudentIds, studentId] } : g
      )
    );
  };

  const handleAutoDistribute = () => {
    if (!selectedClass) return;
    const distributed = autoDistributeCleaningGroups(
      students,
      selectedClass.class_name,
      excludedLeaderIds
    );
    setGroups(distributed);
    showToast(
      excludedLeaderIds.length > 0
        ? `បានបែងចែកសិស្សដោយស្វ័យប្រវត្តិ (បានដកគណៈកម្មការថ្នាក់ ${toKhmerNum(excludedLeaderIds.length)} នាក់ចេញ)!`
        : 'បានបែងចែកសិស្សដោយស្វ័យប្រវត្តិជោគជ័យ!'
    );
  };

  const handleDeduplicate = () => {
    setGroups((prev) => deduplicateCleaningGroups(prev));
    showToast('បានសម្អាតឈ្មោះសិស្សស្ទួនចេញរួចរាល់!');
  };

  const handleSaveLeadership = async () => {
    if (!selectedClass) return;
    setSavingLeadership(true);
    try {
      const ok = await saveClassLeadership({
        ...leadership,
        classId: selectedClass.id,
        className: selectedClass.class_name,
        updatedBy: profile?.full_name_kh || '',
      });
      if (ok) {
        showToast('បានរក្សាទុកគណៈកម្មការថ្នាក់ (ប្រធាន និងអនុប្រធានថ្នាក់) ដោយជោគជ័យ!');
      } else {
        showToast('មានបញ្ហាក្នុងការរក្សាទុកគណៈកម្មការថ្នាក់!', 'error');
      }
    } finally {
      setSavingLeadership(false);
    }
  };

  const handleRemoveLeadersFromCurrentRoster = () => {
    if (excludedLeaderIds.length === 0) return;
    const excl = new Set(excludedLeaderIds);
    setGroups((prev) =>
      prev.map((g) => ({
        ...g,
        leaderStudentId: g.leaderStudentId && excl.has(g.leaderStudentId) ? null : g.leaderStudentId,
        deputyStudentId: g.deputyStudentId && excl.has(g.deputyStudentId) ? null : g.deputyStudentId,
        memberStudentIds: g.memberStudentIds.filter((id) => !excl.has(id)),
      }))
    );
    showToast('បានដកប្រធានថ្នាក់ និងអនុប្រធានថ្នាក់ចេញពីតារាងវេនបច្ចុប្បន្នរួចរាល់!');
  };

  const handleSaveRoster = async () => {
    if (!selectedClass) return;
    if (duplicateAnalysis.duplicateStudentIds.length > 0) {
      showToast(
        'មានឈ្មោះសិស្សជាន់គ្នានៅច្រើនថ្ងៃ! សូមសម្អាតឈ្មោះស្ទួនជាមុនសិនមុននឹងរក្សាទុក។',
        'error'
      );
      return;
    }

    setSavingRoster(true);
    try {
      const ok = await saveCleaningRoster({
        classId: selectedClass.id,
        className: selectedClass.class_name,
        homeroomTeacherName: selectedClass.homeroom,
        groups,
        updatedBy: profile?.full_name_kh || '',
      });
      if (ok) {
        showToast(`បានរក្សាទុកតារាងវេនសម្អាតថ្នាក់ ${selectedClass.class_name} ដោយជោគជ័យ!`);
      } else {
        showToast('មានបញ្ហាក្នុងការរក្សាទុកតារាងវេនសម្អាត!', 'error');
      }
    } finally {
      setSavingRoster(false);
    }
  };

  const handlePrint = () => {
    window.print();
  };

  const academicYearName = activeYear?.year_name || '២០២៥-២០២៦';
  const vice1 = leadership.viceMonitorStudentIds[0] || '';
  const vice2 = leadership.viceMonitorStudentIds[1] || '';

  const updateViceMonitor = (slot: 0 | 1, studentId: string) => {
    const next = [...leadership.viceMonitorStudentIds];
    next[slot] = studentId;
    const cleaned = Array.from(
      new Set(next.filter((id) => id && id !== leadership.monitorStudentId))
    ).slice(0, 2);
    setLeadership((prev) => ({ ...prev, viceMonitorStudentIds: cleaned }));
  };

  const unassignedStudentsCount = useMemo(() => {
    const excludedSet = new Set(excludedLeaderIds);
    return students.filter(
      (s) => !excludedSet.has(s.id) && !duplicateAnalysis.assignmentsByStudent[s.id]?.length
    ).length;
  }, [students, excludedLeaderIds, duplicateAnalysis.assignmentsByStudent]);

  if (!loadingClasses && availableClasses.length === 0) {
    return (
      <div className="max-w-2xl mx-auto py-12">
        <Card className="border-amber-200 bg-amber-50/60">
          <CardContent className="p-8 text-center space-y-3">
            <AlertTriangle className="h-10 w-10 text-amber-600 mx-auto" />
            <h2 className="text-lg font-bold font-moul text-slate-900">
              មិនមានថ្នាក់បន្ទុកសម្រាប់គ្រប់គ្រងវេនសម្អាតទេ
            </h2>
            <p className="text-sm text-slate-600">
              មុខងារបង្កើត និងគ្រប់គ្រងវេនសម្អាតត្រូវបានបើកសម្រាប់តែ គ្រូបន្ទុកថ្នាក់ និងអ្នកគ្រប់គ្រងសាលាប៉ុណ្ណោះ។
            </p>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-5 pb-24 md:pb-10">
      {/* Toast Notification */}
      {toast && (
        <div
          className={`fixed top-5 right-5 z-50 flex items-center gap-2.5 px-4 py-3 rounded-xl shadow-lg border text-xs font-semibold animate-in fade-in slide-in-from-top-3 ${
            toast.type === 'error'
              ? 'bg-rose-50 border-rose-200 text-rose-800'
              : 'bg-emerald-50 border-emerald-200 text-emerald-800'
          }`}
        >
          {toast.type === 'error' ? (
            <AlertTriangle className="h-4 w-4 text-rose-600 shrink-0" />
          ) : (
            <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
          )}
          <span>{toast.message}</span>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold font-moul text-slate-900 flex items-center gap-2.5">
            <span className="h-9 w-9 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center">
              <Sparkles className="h-5 w-5" />
            </span>
            តារាងវេនសម្អាតបន្ទប់រៀន
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-1">
            កំណត់គណៈកម្មការថ្នាក់ បែងចែកវេនសម្អាតតាមថ្ងៃ (សិស្សម្នាក់មានវេនតែ ១ ថ្ងៃ) និងព្រីនតារាងផ្លូវការ
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Class Selector ComboBox */}
          <div className="w-52">
            <Select
              value={selectedClassId}
              onChange={(e) => setSelectedClassId(e.target.value)}
              disabled={loadingClasses || availableClasses.length <= 1}
              searchPlaceholder="ស្វែងរកថ្នាក់..."
              className="h-10 text-xs font-semibold bg-white"
            >
              {availableClasses.map((c) => (
                <option key={c.id} value={c.id}>
                  ថ្នាក់ {c.class_name} ({toKhmerNum(c.student_count)} នាក់)
                </option>
              ))}
            </Select>
          </div>

          {canEdit && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleAutoDistribute}
              disabled={loadingRoster || students.length === 0}
              className="text-xs font-semibold text-blue-700 border-blue-200 hover:bg-blue-50 h-10"
            >
              <Wand2 className="h-4 w-4 mr-1.5" />
              បែងចែកស្វ័យប្រវត្តិ
            </Button>
          )}

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handlePrint}
            disabled={!selectedClass || loadingRoster}
            className="text-xs font-semibold h-10"
          >
            <Printer className="h-4 w-4 mr-1.5" />
            ព្រីនតារាងវេន
          </Button>

          {canEdit && (
            <Button
              type="button"
              size="sm"
              onClick={handleSaveRoster}
              disabled={savingRoster || loadingRoster || !selectedClass}
              className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold h-10 px-4 shadow-sm"
            >
              <Save className="h-4 w-4 mr-1.5" />
              {savingRoster ? 'កំពុងរក្សាទុក...' : 'រក្សាទុកតារាងវេន'}
            </Button>
          )}
        </div>
      </div>

      {/* Summary Stats */}
      {selectedClass && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <Card className="border-slate-200 shadow-xs">
            <CardContent className="p-3.5 flex items-center justify-between">
              <div>
                <p className="text-[11px] text-slate-500">សិស្សសកម្មក្នុងថ្នាក់ {selectedClass.class_name}</p>
                <p className="text-xl font-bold text-slate-900 mt-0.5">
                  {toKhmerNum(students.length)} <span className="text-xs font-normal text-slate-500">នាក់</span>
                </p>
              </div>
              <Users className="h-5 w-5 text-blue-600" />
            </CardContent>
          </Card>

          <Card className="border-slate-200 shadow-xs">
            <CardContent className="p-3.5 flex items-center justify-between">
              <div>
                <p className="text-[11px] text-slate-500">គណៈកម្មការថ្នាក់ (លើកលែង)</p>
                <p className="text-xl font-bold text-amber-700 mt-0.5">
                  {toKhmerNum(excludedLeaderIds.length)} <span className="text-xs font-normal text-slate-500">នាក់</span>
                </p>
              </div>
              <Crown className="h-5 w-5 text-amber-500" />
            </CardContent>
          </Card>

          <Card className="border-slate-200 shadow-xs">
            <CardContent className="p-3.5 flex items-center justify-between">
              <div>
                <p className="text-[11px] text-slate-500">សិស្សមិនទាន់មានវេន</p>
                <p className="text-xl font-bold text-slate-800 mt-0.5">
                  {toKhmerNum(unassignedStudentsCount)} <span className="text-xs font-normal text-slate-500">នាក់</span>
                </p>
              </div>
              <CheckCircle2 className="h-5 w-5 text-emerald-600" />
            </CardContent>
          </Card>

          <Card className={`shadow-xs ${duplicateAnalysis.duplicateStudentIds.length > 0 ? 'border-rose-300 bg-rose-50/50' : 'border-slate-200'}`}>
            <CardContent className="p-3.5 flex items-center justify-between">
              <div>
                <p className="text-[11px] text-slate-500">ឈ្មោះសិស្សជាន់គ្នា</p>
                <p className={`text-xl font-bold mt-0.5 ${duplicateAnalysis.duplicateStudentIds.length > 0 ? 'text-rose-700' : 'text-emerald-700'}`}>
                  {toKhmerNum(duplicateAnalysis.duplicateStudentIds.length)} <span className="text-xs font-normal text-slate-500">នាក់</span>
                </p>
              </div>
              <AlertTriangle className={`h-5 w-5 ${duplicateAnalysis.duplicateStudentIds.length > 0 ? 'text-rose-600' : 'text-slate-300'}`} />
            </CardContent>
          </Card>
        </div>
      )}

      {/* Class Leadership Designation Card (Collapsible for Mobile Ergonomics) */}
      {selectedClass && (
        <Card className="border-amber-200/80 bg-gradient-to-br from-amber-50/50 via-white to-white shadow-xs">
          <CardHeader className="pb-3">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <button
                type="button"
                onClick={() => setLeadershipExpanded((prev) => !prev)}
                className="flex items-center justify-between sm:justify-start gap-2 text-left cursor-pointer"
              >
                <CardTitle className="text-sm font-bold font-moul text-slate-900 flex items-center gap-2">
                  <Crown className="h-4 w-4 text-amber-600 shrink-0" />
                  <span>គណៈកម្មការថ្នាក់ {selectedClass.class_name} (ប្រធាន & អនុប្រធាន)</span>
                </CardTitle>
                <span className="text-slate-500 sm:ml-1">
                  {leadershipExpanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                </span>
              </button>
              <div className="flex flex-wrap items-center gap-2">
                {excludedLeaderIds.length > 0 && canEdit && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleRemoveLeadersFromCurrentRoster}
                    className="h-8 text-[11px] border-amber-300 text-amber-800 hover:bg-amber-50"
                  >
                    <UserMinus className="h-3.5 w-3.5 mr-1" />
                    ដកគណៈកម្មការចេញពីតារាងបច្ចុប្បន្ន
                  </Button>
                )}
                {canEdit && (
                  <Button
                    type="button"
                    size="sm"
                    onClick={handleSaveLeadership}
                    disabled={savingLeadership}
                    className="h-8 text-[11px] bg-amber-600 hover:bg-amber-700 text-white"
                  >
                    <Save className="h-3.5 w-3.5 mr-1" />
                    {savingLeadership ? 'កំពុងរក្សាទុក...' : 'រក្សាទុកគណៈកម្មការ'}
                  </Button>
                )}
              </div>
            </div>
          </CardHeader>
          {leadershipExpanded && (
            <CardContent className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {/* Class Monitor */}
              <div>
                <label className="text-xs font-semibold text-slate-700 flex items-center gap-1.5 mb-1.5">
                  <Crown className="h-3.5 w-3.5 text-amber-600" />
                  ប្រធានថ្នាក់ (១ នាក់)
                </label>
                <Select
                  value={leadership.monitorStudentId || ''}
                  onChange={(e) => {
                    const val = e.target.value || null;
                    setLeadership((prev) => ({
                      ...prev,
                      monitorStudentId: val,
                      viceMonitorStudentIds: prev.viceMonitorStudentIds.filter((id) => id !== val),
                    }));
                  }}
                  disabled={!canEdit}
                  searchPlaceholder="ស្វែងរកឈ្មោះសិស្ស..."
                  className="h-10 text-xs bg-white"
                >
                  <option value="">-- មិនទាន់ជ្រើសរើស --</option>
                  {students.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name_kh} ({s.gender})
                    </option>
                  ))}
                </Select>
              </div>

              {/* Vice Monitor 1 */}
              <div>
                <label className="text-xs font-semibold text-slate-700 flex items-center gap-1.5 mb-1.5">
                  <Shield className="h-3.5 w-3.5 text-blue-600" />
                  អនុប្រធានថ្នាក់ ទី ១
                </label>
                <Select
                  value={vice1}
                  onChange={(e) => updateViceMonitor(0, e.target.value)}
                  disabled={!canEdit}
                  searchPlaceholder="ស្វែងរកឈ្មោះសិស្ស..."
                  className="h-10 text-xs bg-white"
                >
                  <option value="">-- មិនទាន់ជ្រើសរើស --</option>
                  {students
                    .filter((s) => s.id !== leadership.monitorStudentId && s.id !== vice2)
                    .map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name_kh} ({s.gender})
                      </option>
                    ))}
                </Select>
              </div>

              {/* Vice Monitor 2 */}
              <div>
                <label className="text-xs font-semibold text-slate-700 flex items-center gap-1.5 mb-1.5">
                  <Shield className="h-3.5 w-3.5 text-indigo-600" />
                  អនុប្រធានថ្នាក់ ទី ២
                </label>
                <Select
                  value={vice2}
                  onChange={(e) => updateViceMonitor(1, e.target.value)}
                  disabled={!canEdit}
                  searchPlaceholder="ស្វែងរកឈ្មោះសិស្ស..."
                  className="h-10 text-xs bg-white"
                >
                  <option value="">-- មិនទាន់ជ្រើសរើស --</option>
                  {students
                    .filter((s) => s.id !== leadership.monitorStudentId && s.id !== vice1)
                    .map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name_kh} ({s.gender})
                      </option>
                    ))}
                </Select>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-amber-100">
              <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={leadership.excludeLeadersFromCleaning}
                  onChange={(e) =>
                    setLeadership((prev) => ({
                      ...prev,
                      excludeLeadersFromCleaning: e.target.checked,
                    }))
                  }
                  disabled={!canEdit}
                  className="h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                />
                <span className="font-medium">
                  ដកប្រធានថ្នាក់ និងអនុប្រធានថ្នាក់ចេញពីវេនសម្អាត (ពេលបែងចែកដោយស្វ័យប្រវត្តិ)
                </span>
              </label>

              {leaderIdsSet.size > 0 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  {leadership.monitorStudentId && (
                    <Badge className="bg-amber-100 text-amber-800 border-amber-200 text-[11px]">
                      ប្រធានថ្នាក់: {getStudentById(leadership.monitorStudentId)?.name_kh || '...'}
                    </Badge>
                  )}
                  {leadership.viceMonitorStudentIds.map((vid, idx) => (
                    <Badge key={vid} className="bg-blue-100 text-blue-800 border-blue-200 text-[11px]">
                      អនុប្រធាន {toKhmerNum(idx + 1)}: {getStudentById(vid)?.name_kh || '...'}
                    </Badge>
                  ))}
                </div>
              )}
            </div>
          </CardContent>
          )}
        </Card>
      )}

      {/* Duplicate Warning Banner */}
      {duplicateAnalysis.duplicateStudentIds.length > 0 && (
        <div className="rounded-xl border border-rose-300 bg-rose-50 p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="space-y-1">
            <p className="text-xs sm:text-sm font-bold text-rose-800 flex items-center gap-1.5">
              <AlertTriangle className="h-4 w-4 text-rose-600 shrink-0" />
              រកឃើញសិស្សមានឈ្មោះជាន់គ្នាលើសពី ១ ថ្ងៃ ({toKhmerNum(duplicateAnalysis.duplicateStudentIds.length)} នាក់)
            </p>
            <div className="flex flex-wrap gap-1.5 pt-1">
              {duplicateAnalysis.duplicateStudentIds.map((sid) => {
                const stu = getStudentById(sid);
                const days = duplicateAnalysis.assignmentsByStudent[sid]
                  ?.map((a) => a.dayNameKh)
                  .join(' • ');
                return (
                  <span
                    key={sid}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white border border-rose-200 text-[11px] text-rose-800 font-medium"
                  >
                    <strong>{stu?.name_kh || sid}:</strong> {days}
                  </span>
                );
              })}
            </div>
          </div>

          {canEdit && (
            <Button
              type="button"
              size="sm"
              onClick={handleDeduplicate}
              className="bg-rose-600 hover:bg-rose-700 text-white text-xs shrink-0"
            >
              <Trash2 className="h-3.5 w-3.5 mr-1.5" />
              សម្អាតឈ្មោះស្ទួនចេញ
            </Button>
          )}
        </div>
      )}

      {/* View Mode Switcher: Edit by Day Tabs vs Full Preview (Mobile & Desktop friendly) */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 bg-white border border-slate-200 rounded-2xl p-2 shadow-xs">
        <div className="grid grid-cols-2 sm:inline-flex gap-1.5 w-full sm:w-auto">
          <button
            type="button"
            onClick={() => setViewMode('edit')}
            className={`flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              viewMode === 'edit'
                ? 'bg-emerald-600 text-white shadow-sm'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <Edit3 className="h-4 w-4" />
            <span>រៀបចំវេន (តាមថ្ងៃ)</span>
          </button>
          <button
            type="button"
            onClick={() => setViewMode('preview')}
            className={`flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              viewMode === 'preview'
                ? 'bg-blue-700 text-white shadow-sm'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <Eye className="h-4 w-4" />
            <span>មើលជាមុន / Preview</span>
          </button>
        </div>

        <p className="text-[11px] text-slate-500 px-2">
          {viewMode === 'edit'
            ? 'ជ្រើសរើសថ្ងៃនីមួយៗខាងក្រោមដើម្បីកែសម្រួលសមាជិកក្រុម'
            : 'ទម្រង់មើលជាមុនសម្រាប់ទូរស័ព្ទ និងកុំព្យូទ័រ មុនពេលព្រីន'}
        </p>
      </div>

      {/* Main Content */}
      {loadingRoster ? (
        <div className="flex items-center justify-center py-16">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-emerald-600" />
        </div>
      ) : viewMode === 'edit' ? (
        (() => {
          const day = DEFAULT_DAYS[activeDayIndex] || DEFAULT_DAYS[0];
          const grp = groups[activeDayIndex] || {
            ...day,
            leaderStudentId: null,
            deputyStudentId: null,
            memberStudentIds: [],
            duties: DEFAULT_DUTIES,
          };

          const memberQuery = (memberSearchByDay[activeDayIndex] || '').trim().toLowerCase();
          const filteredMemberCandidates = students.filter((s) => {
            if (!memberQuery) return true;
            return (
              s.name_kh.toLowerCase().includes(memberQuery) ||
              (s.name_en && s.name_en.toLowerCase().includes(memberQuery)) ||
              s.student_code.toLowerCase().includes(memberQuery)
            );
          });

          return (
            <div className="space-y-4">
              {/* Day Tabs (Horizontal Scrollable on Mobile) */}
              <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
                {DEFAULT_DAYS.map((d, idx) => {
                  const g = groups[idx];
                  const count =
                    (g?.memberStudentIds?.length || 0) +
                    (g?.leaderStudentId ? 1 : 0) +
                    (g?.deputyStudentId ? 1 : 0);
                  const isActive = activeDayIndex === idx;
                  return (
                    <button
                      key={d.dayOfWeek}
                      type="button"
                      onClick={() => setActiveDayIndex(idx)}
                      className={`px-4 py-2.5 rounded-xl text-xs font-bold transition-all flex items-center gap-2 shrink-0 cursor-pointer border ${
                        isActive
                          ? 'bg-emerald-600 border-emerald-600 text-white shadow-md shadow-emerald-500/20'
                          : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <span>{d.dayNameKh}</span>
                      <span
                        className={`px-1.5 py-0.5 rounded-md text-[10px] ${
                          isActive ? 'bg-emerald-700 text-emerald-50' : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {toKhmerNum(count)}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Active Day Editor Card */}
              <Card className="border-slate-200 shadow-xs overflow-hidden">
                <CardHeader className="py-3.5 px-4 sm:px-6 bg-slate-50/90 border-b border-slate-200">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-900 font-moul text-sm">
                      {day.groupNameKh}
                    </span>
                    <Badge variant="outline" className="bg-white text-slate-700 text-xs">
                      សរុប{' '}
                      {toKhmerNum(
                        (grp.leaderStudentId ? 1 : 0) +
                          (grp.deputyStudentId ? 1 : 0) +
                          grp.memberStudentIds.length
                      )}{' '}
                      នាក់
                    </Badge>
                  </div>
                </CardHeader>

                <CardContent className="p-4 sm:p-6">
                  <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                    {/* Left Column: Leader, Deputy & Duties */}
                    <div className="space-y-4">
                      <div>
                        <label className="text-xs font-semibold text-slate-700 block mb-1.5">
                          ប្រធានក្រុម
                        </label>
                        <Select
                          value={grp.leaderStudentId || ''}
                          onChange={(e) =>
                            handleLeaderChange(activeDayIndex, 'leaderStudentId', e.target.value)
                          }
                          disabled={!canEdit}
                          searchPlaceholder="ស្វែងរកប្រធានក្រុម..."
                          className="h-10 text-xs"
                        >
                          <option value="">-- មិនទាន់ជ្រើស --</option>
                          {students.map((s) => {
                            const otherDay = getExistingAssignmentLabel(s.id, day.dayOfWeek);
                            const leaderTag = getLeadershipTag(s.id);
                            const suffix = [
                              leaderTag ? leaderTag : null,
                              otherDay ? `មានវេន: ${otherDay}` : null,
                            ]
                              .filter(Boolean)
                              .join(' • ');
                            return (
                              <option key={s.id} value={s.id}>
                                {s.name_kh} ({s.gender}){suffix ? ` [${suffix}]` : ''}
                              </option>
                            );
                          })}
                        </Select>
                      </div>

                      <div>
                        <label className="text-xs font-semibold text-slate-700 block mb-1.5">
                          អនុប្រធានក្រុម
                        </label>
                        <Select
                          value={grp.deputyStudentId || ''}
                          onChange={(e) =>
                            handleLeaderChange(activeDayIndex, 'deputyStudentId', e.target.value)
                          }
                          disabled={!canEdit}
                          searchPlaceholder="ស្វែងរកអនុប្រធានក្រុម..."
                          className="h-10 text-xs"
                        >
                          <option value="">-- មិនទាន់ជ្រើស --</option>
                          {students.map((s) => {
                            const otherDay = getExistingAssignmentLabel(s.id, day.dayOfWeek);
                            const leaderTag = getLeadershipTag(s.id);
                            const suffix = [
                              leaderTag ? leaderTag : null,
                              otherDay ? `មានវេន: ${otherDay}` : null,
                            ]
                              .filter(Boolean)
                              .join(' • ');
                            return (
                              <option key={s.id} value={s.id}>
                                {s.name_kh} ({s.gender}){suffix ? ` [${suffix}]` : ''}
                              </option>
                            );
                          })}
                        </Select>
                      </div>

                      <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/80 space-y-1.5">
                        <p className="text-xs font-bold text-slate-800">ភារកិច្ចប្រចាំថ្ងៃ៖</p>
                        <ul className="text-xs text-slate-600 space-y-1">
                          {DEFAULT_DUTIES.map((duty, i) => (
                            <li key={i} className="flex items-center gap-2">
                              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 shrink-0" />
                              <span>{duty}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    </div>

                    {/* Right 2 Columns: Members Chips & Picker */}
                    <div className="lg:col-span-2 space-y-3">
                      <div className="flex items-center justify-between">
                        <label className="text-xs font-semibold text-slate-700">
                          សមាជិកក្រុម ({toKhmerNum(grp.memberStudentIds.length)} នាក់)
                        </label>
                      </div>

                      {/* Selected members chips */}
                      <div className="flex flex-wrap gap-1.5 min-h-[32px] p-2.5 rounded-xl border border-slate-200 bg-slate-50/40">
                        {grp.memberStudentIds.length === 0 ? (
                          <span className="text-xs text-slate-400 italic">មិនទាន់មានសមាជិក</span>
                        ) : (
                          grp.memberStudentIds.map((mId) => {
                            const stu = getStudentById(mId);
                            const isDup = duplicateAnalysis.duplicateStudentIds.includes(mId);
                            return (
                              <span
                                key={mId}
                                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs border ${
                                  isDup
                                    ? 'bg-rose-50 border-rose-300 text-rose-800 font-semibold'
                                    : 'bg-white border-slate-200 text-slate-800 shadow-2xs'
                                }`}
                              >
                                <span>{stu?.name_kh || '...'}</span>
                                {canEdit && (
                                  <button
                                    type="button"
                                    onClick={() => handleToggleMember(activeDayIndex, mId)}
                                    className="text-slate-400 hover:text-rose-600 font-bold cursor-pointer"
                                    title="ដកចេញ"
                                  >
                                    ×
                                  </button>
                                )}
                              </span>
                            );
                          })
                        )}
                      </div>

                      {/* Member search + toggle grid */}
                      {canEdit && (
                        <div className="border border-slate-200 rounded-xl overflow-hidden bg-white">
                          <div className="relative border-b border-slate-200 bg-slate-50/50">
                            <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                            <input
                              type="text"
                              value={memberSearchByDay[activeDayIndex] || ''}
                              onChange={(e) =>
                                setMemberSearchByDay((prev) => ({
                                  ...prev,
                                  [activeDayIndex]: e.target.value,
                                }))
                              }
                              placeholder="ស្វែងរកឈ្មោះសិស្សដើម្បីបន្ថែម ឬដកចេញ..."
                              className="w-full pl-9 pr-3 py-2.5 text-xs bg-transparent focus:outline-none"
                            />
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 max-h-72 overflow-y-auto divide-y sm:divide-y-0 sm:gap-1.5 sm:p-2">
                            {filteredMemberCandidates.map((s) => {
                              const isMember = grp.memberStudentIds.includes(s.id);
                              const isLeaderThisDay =
                                grp.leaderStudentId === s.id || grp.deputyStudentId === s.id;
                              const otherDay = getExistingAssignmentLabel(s.id, day.dayOfWeek);
                              const leaderTag = getLeadershipTag(s.id);
                              const disabled = isLeaderThisDay || Boolean(otherDay && !isMember);

                              return (
                                <button
                                  key={s.id}
                                  type="button"
                                  disabled={disabled}
                                  onClick={() => handleToggleMember(activeDayIndex, s.id)}
                                  className={`w-full flex items-center justify-between px-3 py-2.5 sm:rounded-lg sm:border text-left text-xs transition-colors min-h-[42px] ${
                                    isMember
                                      ? 'bg-emerald-50 sm:border-emerald-300 text-emerald-900 font-semibold'
                                      : disabled
                                      ? 'opacity-50 bg-slate-50 sm:border-slate-200 text-slate-400 cursor-not-allowed'
                                      : 'hover:bg-slate-50 sm:border-slate-200 text-slate-700 cursor-pointer'
                                  }`}
                                >
                                  <span className="truncate">
                                    {s.name_kh} ({s.gender})
                                  </span>
                                  <span className="shrink-0 ml-2 text-[10px]">
                                    {isMember ? (
                                      <span className="text-emerald-700 font-bold">✓ ក្នុងក្រុម</span>
                                    ) : isLeaderThisDay ? (
                                      <span className="text-blue-600">ប្រធាន/អនុក្រុម</span>
                                    ) : otherDay ? (
                                      <span className="text-amber-700">មានវេន: {otherDay}</span>
                                    ) : leaderTag ? (
                                      <span className="text-amber-600">{leaderTag}</span>
                                    ) : (
                                      <span className="text-slate-400">+ បន្ថែម</span>
                                    )}
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                </CardContent>
              </Card>
            </div>
          );
        })()
      ) : (
        /* PREVIEW MODE: Responsive Sheet for both Mobile Screenshot & Desktop Pre-Print */
        selectedClass && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 bg-blue-50/70 border border-blue-200 rounded-xl px-4 py-2.5 text-xs text-blue-900">
              <span>
                <strong>ទម្រង់មើលជាមុន (Preview)៖</strong> គ្រូអាចពិនិត្យមើល ឬថតអេក្រង់ (Screenshot) លើទូរស័ព្ទ ឬចុចប៊ូតុងព្រីន។
              </span>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setViewMode('edit')}
                  className="h-8 text-xs bg-white"
                >
                  <Edit3 className="h-3.5 w-3.5 mr-1" />
                  ត្រឡប់ទៅកែសម្រួល
                </Button>
                <Button
                  type="button"
                  size="sm"
                  onClick={handlePrint}
                  className="h-8 text-xs bg-blue-700 hover:bg-blue-800 text-white"
                >
                  <Printer className="h-3.5 w-3.5 mr-1" />
                  ព្រីន / រក្សាទុក PDF
                </Button>
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-2xl shadow-sm p-4 sm:p-8 space-y-4">
              {/* Official Header */}
              <div className="text-center space-y-1 border-b border-slate-200 pb-3">
                <p className="text-[11px] sm:text-xs font-semibold text-slate-600">
                  {school.ministry_line_kh || 'ព្រះរាជាណាចក្រកម្ពុជា • ជាតិ សាសនា ព្រះមហាក្សត្រ'}
                </p>
                <h2 className="text-sm sm:text-base font-bold font-moul text-slate-900">
                  {school.school_name_kh || 'វិទ្យាល័យ / អនុវិទ្យាល័យ'}
                </h2>
                <h3 className="text-xs sm:text-sm font-bold font-moul text-blue-900">
                  តារាងវេនសម្អាតបន្ទប់រៀន - ថ្នាក់ {selectedClass.class_name}
                </h3>
                <p className="text-xs text-slate-600">
                  គ្រូបន្ទុកថ្នាក់៖ <strong>{selectedClass.homeroom}</strong> • ឆ្នាំសិក្សា{' '}
                  <strong>{academicYearName}</strong>
                </p>
                {(leadership.monitorStudentId || leadership.viceMonitorStudentIds.length > 0) && (
                  <p className="text-[11px] text-slate-700 pt-1">
                    {leadership.monitorStudentId && (
                      <span>
                        ប្រធានថ្នាក់៖ <strong>{getStudentById(leadership.monitorStudentId)?.name_kh}</strong>
                      </span>
                    )}
                    {leadership.viceMonitorStudentIds.length > 0 && (
                      <span className="ml-3">
                        អនុប្រធានថ្នាក់៖{' '}
                        <strong>
                          {leadership.viceMonitorStudentIds
                            .map((id) => getStudentById(id)?.name_kh)
                            .filter(Boolean)
                            .join(', ')}
                        </strong>
                      </span>
                    )}
                  </p>
                )}
              </div>

              {/* Responsive 6-Day Grid (1 col mobile, 2 cols tablet/desktop) */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {DEFAULT_DAYS.map((d, idx) => {
                  const grp = groups[idx];
                  const leaderName = getStudentName(grp?.leaderStudentId);
                  const deputyName = getStudentName(grp?.deputyStudentId);
                  const members = grp?.memberStudentIds?.map((id) => getStudentName(id)) || [];

                  return (
                    <div
                      key={d.dayOfWeek}
                      className="border border-slate-200 rounded-xl overflow-hidden"
                    >
                      <div className="bg-slate-100/90 px-3.5 py-2 border-b border-slate-200 flex items-center justify-between font-bold text-slate-900 font-moul text-xs">
                        <span>{d.dayNameKh}</span>
                        <span className="font-sans text-[11px] text-slate-500 font-normal">
                          (
                          {toKhmerNum(
                            members.length +
                              (grp?.leaderStudentId ? 1 : 0) +
                              (grp?.deputyStudentId ? 1 : 0)
                          )}{' '}
                          នាក់)
                        </span>
                      </div>

                      <div className="p-3 space-y-2 text-xs">
                        <div className="flex items-center justify-between border-b border-slate-100 pb-1">
                          <span className="text-slate-500 font-medium">ប្រធានក្រុម៖</span>
                          <strong className="text-blue-900">{leaderName}</strong>
                        </div>
                        <div className="flex items-center justify-between border-b border-slate-100 pb-1">
                          <span className="text-slate-500 font-medium">អនុប្រធាន៖</span>
                          <strong className="text-slate-800">{deputyName}</strong>
                        </div>
                        <div>
                          <span className="text-slate-500 font-medium block mb-1">សមាជិកក្រុម៖</span>
                          <div className="flex flex-wrap gap-1">
                            {members.length > 0 ? (
                              members.map((m, mIdx) => (
                                <span
                                  key={mIdx}
                                  className="bg-slate-100 px-2 py-0.5 rounded text-[11px] text-slate-700"
                                >
                                  {m}
                                </span>
                              ))
                            ) : (
                              <span className="text-slate-400 italic text-[11px]">គ្មានសមាជិក</span>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )
      )}

      {/* Clean A4 Landscape Print Portal */}
      {selectedClass &&
        createPortal(
          <div id="cleaning-roster-portal-print" className="hidden print:block bg-white text-slate-900 space-y-3">
            <style>{`
              @media print {
                @page {
                  size: A4 landscape;
                  margin: 10mm;
                }
                #root {
                  display: none !important;
                }
                #cleaning-roster-portal-print {
                  display: block !important;
                  width: 100% !important;
                  background: white !important;
                }
              }
            `}</style>

            <div className="text-center space-y-1 border-b border-slate-300 pb-2.5">
              <p className="text-xs font-semibold text-slate-600 font-sans">
                {school.ministry_line_kh || 'ព្រះរាជាណាចក្រកម្ពុជា • ជាតិ សាសនា ព្រះមហាក្សត្រ'}
              </p>
              <h2 className="text-base font-bold font-moul text-slate-900">
                {school.school_name_kh || 'វិទ្យាល័យ / អនុវិទ្យាល័យ'}
              </h2>
              <h3 className="text-sm font-bold font-moul text-blue-900">
                តារាងវេនសម្អាតបន្ទប់រៀន - ថ្នាក់ {selectedClass.class_name}
              </h3>
              <p className="text-xs text-slate-600 font-sans">
                គ្រូបន្ទុកថ្នាក់៖ <strong>{selectedClass.homeroom}</strong> • ឆ្នាំសិក្សា{' '}
                <strong>{academicYearName}</strong>
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              {DEFAULT_DAYS.map((d, idx) => {
                const grp = groups[idx];
                const leaderName = getStudentName(grp?.leaderStudentId);
                const deputyName = getStudentName(grp?.deputyStudentId);
                const members = grp?.memberStudentIds?.map((id) => getStudentName(id)) || [];

                return (
                  <div
                    key={d.dayOfWeek}
                    className="border border-slate-300 rounded-xl overflow-hidden break-inside-avoid"
                  >
                    <div className="bg-slate-100 px-3 py-1 border-b border-slate-300 flex items-center justify-between font-bold text-slate-900 font-moul text-[11px]">
                      <span>{d.dayNameKh}</span>
                      <span className="font-sans text-[10px] text-slate-500 font-normal">
                        (
                        {toKhmerNum(
                          members.length +
                            (grp?.leaderStudentId ? 1 : 0) +
                            (grp?.deputyStudentId ? 1 : 0)
                        )}{' '}
                        នាក់)
                      </span>
                    </div>

                    <div className="p-2 space-y-1 text-[11px]">
                      <div className="flex items-center justify-between border-b border-slate-200 pb-0.5">
                        <span className="text-slate-500 font-medium">ប្រធានក្រុម៖</span>
                        <strong className="text-blue-900">{leaderName}</strong>
                      </div>
                      <div className="flex items-center justify-between border-b border-slate-200 pb-0.5">
                        <span className="text-slate-500 font-medium">អនុប្រធាន៖</span>
                        <strong className="text-slate-800">{deputyName}</strong>
                      </div>
                      <div>
                        <span className="text-slate-500 font-medium block mb-0.5">សមាជិកក្រុម៖</span>
                        <div className="flex flex-wrap gap-1">
                          {members.length > 0 ? (
                            members.map((m, mIdx) => (
                              <span
                                key={mIdx}
                                className="bg-slate-100 px-1.5 py-0.5 rounded text-[10px] text-slate-700"
                              >
                                {m}
                              </span>
                            ))
                          ) : (
                            <span className="text-slate-400 italic text-[10px]">គ្មានសមាជិក</span>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>,
          document.body
        )}

      {/* Sticky Mobile Save Bar */}
      {selectedClass && canEdit && viewMode === 'edit' && (
        <div className="md:hidden fixed bottom-[68px] left-3 right-3 z-30 bg-white/95 backdrop-blur-md border border-slate-200 rounded-2xl shadow-xl px-3 py-2 flex items-center justify-between gap-2 no-print">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setViewMode('preview')}
            className="h-9 text-xs font-semibold text-blue-700 border-blue-200 flex-1"
          >
            <Eye className="h-4 w-4 mr-1" />
            Preview
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={handleSaveRoster}
            disabled={savingRoster || loadingRoster}
            className="h-9 text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm flex-1"
          >
            <Save className="h-4 w-4 mr-1" />
            {savingRoster ? 'កំពុងរក្សាទុក...' : 'រក្សាទុកតារាងវេន'}
          </Button>
        </div>
      )}
    </div>
  );
}
