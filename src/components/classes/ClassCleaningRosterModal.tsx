import { useState, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { ClassItem } from '@/services/classesService';
import { fetchStudents, StudentWithClass } from '@/services/studentsService';
import {
  ClassCleaningRoster,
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
  fetchClassLeadership,
  getLeaderStudentIds,
} from '@/services/classMonitorService';
import { useAuth } from '@/contexts/AuthContext';
import { useSchoolSettings } from '@/hooks/useSchoolSettings';
import { toKhmerNum } from '@/lib/khmerNumerals';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Select } from '@/components/ui/select';
import {
  Sparkles,
  Printer,
  Save,
  CheckCircle2,
  X,
  Star,
  AlertTriangle,
} from 'lucide-react';

interface ClassCleaningRosterModalProps {
  open: boolean;
  onClose: () => void;
  classroom: ClassItem;
  academicYearName: string;
}

export function ClassCleaningRosterModal({
  open,
  onClose,
  classroom,
  academicYearName,
}: ClassCleaningRosterModalProps) {
  const { profile, isSuperAdmin, isPrincipalOrAssistant } = useAuth();
  const school = useSchoolSettings();

  const [students, setStudents] = useState<StudentWithClass[]>([]);
  const [, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [activeDayIndex, setActiveDayIndex] = useState(0); // 0 = Monday ... 5 = Saturday
  const [groups, setGroups] = useState<DailyDutyGroup[]>([]);
  const [excludedLeaderIds, setExcludedLeaderIds] = useState<string[]>([]);

  // Permission check: Homeroom teacher of this class, or Principal, or SuperAdmin
  const canEdit = Boolean(
    isSuperAdmin ||
      isPrincipalOrAssistant ||
      (profile && classroom.homeroom_teacher_id && profile.id === classroom.homeroom_teacher_id)
  );

  useEffect(() => {
    if (!open || !classroom.id) return;

    let active = true;
    setLoading(true);

    async function loadData() {
      try {
        const [stuList, existingRoster, leadership] = await Promise.all([
          fetchStudents(classroom.id),
          fetchCleaningRoster(classroom.id),
          fetchClassLeadership(classroom.id, classroom.class_name),
        ]);

        if (!active) return;
        setStudents(stuList);
        const excluded = leadership.excludeLeadersFromCleaning
          ? getLeaderStudentIds(leadership)
          : [];
        setExcludedLeaderIds(excluded);

        if (existingRoster && existingRoster.groups && existingRoster.groups.length === 6) {
          setGroups(existingRoster.groups);
        } else {
          setGroups(autoDistributeCleaningGroups(stuList, classroom.class_name, excluded));
        }
      } catch (err) {
        console.error('Failed to load cleaning roster:', err);
      } finally {
        if (active) setLoading(false);
      }
    }

    loadData();

    return () => {
      active = false;
    };
  }, [open, classroom.id, classroom.class_name]);

  const duplicateAnalysis = useMemo(() => analyzeCleaningRosterDuplicates(groups), [groups]);

  if (!open) return null;

  const currentGroup = groups[activeDayIndex] || {
    dayOfWeek: activeDayIndex + 1,
    dayNameKh: DEFAULT_DAYS[activeDayIndex].dayNameKh,
    groupNameKh: DEFAULT_DAYS[activeDayIndex].groupNameKh,
    leaderStudentId: null,
    deputyStudentId: null,
    memberStudentIds: [],
    duties: DEFAULT_DUTIES,
  };

  const handleUpdateCurrentGroup = (updates: Partial<DailyDutyGroup>) => {
    setGroups((prev) =>
      prev.map((g, idx) => (idx === activeDayIndex ? { ...g, ...updates } : g))
    );
  };

  const getOtherDayLabel = (studentId: string, currentDayOfWeek: number): string | null => {
    const entries = duplicateAnalysis.assignmentsByStudent[studentId] || [];
    const other = entries.filter((e) => e.dayOfWeek !== currentDayOfWeek);
    return other.length > 0 ? other.map((e) => e.dayNameKh).join(', ') : null;
  };

  const handleToggleMember = (studentId: string) => {
    if (!canEdit) return;
    const currentMembers = currentGroup.memberStudentIds || [];
    const isMember = currentMembers.includes(studentId);

    if (!isMember) {
      const otherDay = getOtherDayLabel(studentId, currentGroup.dayOfWeek);
      if (otherDay) {
        const stu = students.find((s) => s.id === studentId);
        alert(`សិស្ស "${stu?.name_kh || ''}" មានវេនសម្អាតរួចហើយនៅ ${otherDay}! សិស្សម្នាក់អាចមានវេនតែ ១ ថ្ងៃប៉ុណ្ណោះ។`);
        return;
      }
    }

    // If making member, remove from leader/deputy if matching
    let newLeader = currentGroup.leaderStudentId;
    let newDeputy = currentGroup.deputyStudentId;
    if (newLeader === studentId) newLeader = null;
    if (newDeputy === studentId) newDeputy = null;

    const newMembers = isMember
      ? currentMembers.filter((id) => id !== studentId)
      : [...currentMembers, studentId];

    handleUpdateCurrentGroup({
      leaderStudentId: newLeader,
      deputyStudentId: newDeputy,
      memberStudentIds: newMembers,
    });
  };

  const handleSetLeader = (studentId: string) => {
    if (!canEdit) return;
    if (studentId) {
      const otherDay = getOtherDayLabel(studentId, currentGroup.dayOfWeek);
      if (otherDay) {
        const stu = students.find((s) => s.id === studentId);
        alert(`សិស្ស "${stu?.name_kh || ''}" មានវេនសម្អាតរួចហើយនៅ ${otherDay}!`);
        return;
      }
    }
    const newLeader = studentId ? (studentId === currentGroup.leaderStudentId ? null : studentId) : null;
    const newMembers = (currentGroup.memberStudentIds || []).filter((id) => id !== studentId);
    let newDeputy = currentGroup.deputyStudentId;
    if (newDeputy === studentId) newDeputy = null;

    handleUpdateCurrentGroup({
      leaderStudentId: newLeader,
      deputyStudentId: newDeputy,
      memberStudentIds: newMembers,
    });
  };

  const handleSetDeputy = (studentId: string) => {
    if (!canEdit) return;
    if (studentId) {
      const otherDay = getOtherDayLabel(studentId, currentGroup.dayOfWeek);
      if (otherDay) {
        const stu = students.find((s) => s.id === studentId);
        alert(`សិស្ស "${stu?.name_kh || ''}" មានវេនសម្អាតរួចហើយនៅ ${otherDay}!`);
        return;
      }
    }
    const newDeputy = studentId ? (studentId === currentGroup.deputyStudentId ? null : studentId) : null;
    const newMembers = (currentGroup.memberStudentIds || []).filter((id) => id !== studentId);
    let newLeader = currentGroup.leaderStudentId;
    if (newLeader === studentId) newLeader = null;

    handleUpdateCurrentGroup({
      leaderStudentId: newLeader,
      deputyStudentId: newDeputy,
      memberStudentIds: newMembers,
    });
  };

  const handleAutoDistribute = () => {
    if (!canEdit) return;
    if (confirm('តើអ្នកពិតជាចង់បែងចែកក្រុមស្វ័យប្រវត្តិតាមសមាមាត្រសិស្សប្រុស/ស្រីស្មើៗគ្នាឬទេ?')) {
      const distributed = autoDistributeCleaningGroups(
        students,
        classroom.class_name,
        excludedLeaderIds
      );
      setGroups(distributed);
    }
  };

  const handleSave = async () => {
    if (duplicateAnalysis.duplicateStudentIds.length > 0) {
      alert('មានឈ្មោះសិស្សជាន់គ្នានៅច្រើនថ្ងៃ! សូមសម្អាតឈ្មោះស្ទួនជាមុនសិន។');
      return;
    }
    setSaving(true);
    try {
      const rosterData: ClassCleaningRoster = {
        classId: classroom.id,
        className: classroom.class_name,
        homeroomTeacherName: classroom.homeroom,
        groups,
        updatedBy: profile?.full_name_kh || 'គណៈគ្រប់គ្រង',
      };
      const ok = await saveCleaningRoster(rosterData);
      if (ok) {
        alert('បានរក្សាទុកកាលវិភាគវេនសម្អាតថ្នាក់ដោយជោគជ័យ!');
      } else {
        alert('បរាជ័យក្នុងការរក្សាទុក');
      }
    } catch (e) {
      console.error(e);
      alert('មានបញ្ហាក្នុងការរក្សាទុក');
    } finally {
      setSaving(false);
    }
  };

  const handlePrint = () => {
    window.print();
  };

  const getStudentName = (id?: string | null) => {
    if (!id) return '-';
    const s = students.find((st) => st.id === id);
    return s ? `${s.name_kh} (${s.gender})` : '-';
  };

  return (
    <>
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-2 sm:p-4 backdrop-blur-xs animate-in fade-in duration-150 overflow-y-auto no-print"
      onClick={onClose}
    >
      <div
        className="w-full max-w-5xl rounded-3xl bg-white shadow-2xl border border-slate-200 overflow-hidden my-auto flex flex-col max-h-[95vh] animate-in zoom-in-95 duration-150"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4 bg-slate-50/70 no-print">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-2xl bg-emerald-600 text-white flex items-center justify-center shadow-md shadow-emerald-500/20">
              <Sparkles className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="font-bold text-slate-900 font-moul text-sm sm:text-base">
                  រៀបចំវេនសម្អាតថ្នាក់ {classroom.class_name}
                </h3>
                <Badge variant="outline" className="text-emerald-700 bg-emerald-50 border-emerald-200 text-xs font-mono">
                  {toKhmerNum(students.length)} នាក់
                </Badge>
              </div>
              <p className="text-xs text-slate-500">
                គ្រូបន្ទុកថ្នាក់៖ <strong className="text-blue-700">{classroom.homeroom}</strong> • ឆ្នាំសិក្សា {academicYearName}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={handlePrint}
              className="text-xs font-semibold border-slate-300 hover:bg-slate-100 text-slate-700"
            >
              <Printer className="h-4 w-4 mr-1.5 text-blue-600" />
              បោះពុម្ពតារាង (Print)
            </Button>
            {canEdit && (
              <Button
                size="sm"
                onClick={handleSave}
                disabled={saving}
                className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shadow-sm"
              >
                <Save className="h-4 w-4 mr-1.5" />
                {saving ? 'កំពុងរក្សាទុក...' : 'រក្សាទុក'}
              </Button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-200/60"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Permission Notice */}
        {!canEdit && (
          <div className="bg-amber-50 border-b border-amber-200 px-6 py-2.5 flex items-center gap-2 text-xs text-amber-800 no-print">
            <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0" />
            <span>
              <strong>របៀបមើលប៉ុណ្ណោះ (View Only)៖</strong> ការរៀបចំវេនសម្អាតថ្នាក់ ត្រូវបានអនុញ្ញាតសម្រាប់តែ <strong>គ្រូបន្ទុកថ្នាក់ ({classroom.homeroom})</strong>, <strong>នាយកសាលា</strong>, ឬ <strong>SuperAdmin</strong> ប៉ុណ្ណោះ។
            </span>
          </div>
        )}

        {/* Main Content Area */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {/* Duplicate Warning Banner */}
          {duplicateAnalysis.duplicateStudentIds.length > 0 && (
            <div className="rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs no-print">
              <div className="text-rose-800">
                <strong className="flex items-center gap-1.5">
                  <AlertTriangle className="h-4 w-4 text-rose-600 shrink-0" />
                  រកឃើញសិស្សមានឈ្មោះជាន់គ្នានៅច្រើនថ្ងៃ ({toKhmerNum(duplicateAnalysis.duplicateStudentIds.length)} នាក់)៖
                </strong>
                <div className="flex flex-wrap gap-1 mt-1">
                  {duplicateAnalysis.duplicateStudentIds.map((sid) => {
                    const stu = students.find((s) => s.id === sid);
                    const days = duplicateAnalysis.assignmentsByStudent[sid]?.map((a) => a.dayNameKh).join(', ');
                    return (
                      <span key={sid} className="bg-white border border-rose-200 px-2 py-0.5 rounded text-[11px]">
                        {stu?.name_kh || sid} ({days})
                      </span>
                    );
                  })}
                </div>
              </div>
              {canEdit && (
                <Button
                  type="button"
                  size="sm"
                  onClick={() => setGroups((prev) => deduplicateCleaningGroups(prev))}
                  className="bg-rose-600 hover:bg-rose-700 text-white text-xs shrink-0"
                >
                  សម្អាតឈ្មោះស្ទួនចេញ
                </Button>
              )}
            </div>
          )}

          {/* Day Selector Tabs */}
          <div className="flex items-center justify-between gap-3 border-b border-slate-200 pb-3 no-print">
            <div className="flex items-center gap-1.5 overflow-x-auto py-1">
              {DEFAULT_DAYS.map((d, idx) => {
                const grp = groups[idx];
                const memberCount = (grp?.memberStudentIds?.length || 0) + (grp?.leaderStudentId ? 1 : 0) + (grp?.deputyStudentId ? 1 : 0);
                return (
                  <button
                    key={d.dayOfWeek}
                    type="button"
                    onClick={() => setActiveDayIndex(idx)}
                    className={`px-4 py-2 rounded-xl text-xs font-semibold transition-all flex items-center gap-1.5 shrink-0 ${
                      activeDayIndex === idx
                        ? 'bg-emerald-600 text-white shadow-md shadow-emerald-500/20'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    <span>{d.dayNameKh}</span>
                    <span className={`px-1.5 py-0.2 rounded-full text-[10px] ${
                      activeDayIndex === idx ? 'bg-white/25 text-white' : 'bg-slate-200 text-slate-700'
                    }`}>
                      {toKhmerNum(memberCount)}
                    </span>
                  </button>
                );
              })}
            </div>

            {canEdit && (
              <Button
                variant="outline"
                size="sm"
                onClick={handleAutoDistribute}
                className="text-xs border-blue-200 bg-blue-50/60 text-blue-700 hover:bg-blue-100 shrink-0"
              >
                <Sparkles className="h-3.5 w-3.5 mr-1.5 text-blue-600" />
                បែងចែកស្វ័យប្រវត្តិ
              </Button>
            )}
          </div>

          {/* Current Day Duty Group Editor (Screen View) */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 no-print">
            {/* Column 1: Leaders & Duties */}
            <div className="space-y-4">
              <div className="p-4 rounded-2xl border border-emerald-200 bg-emerald-50/50 space-y-3">
                <div className="flex items-center gap-2">
                  <Star className="h-4 w-4 text-amber-500 fill-amber-500" />
                  <h4 className="font-bold text-xs text-slate-900 font-moul">
                    {currentGroup.groupNameKh}
                  </h4>
                </div>

                {/* Group Leader Dropdown */}
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    👑 ប្រធានក្រុម (Group Leader)
                  </label>
                  <Select
                    disabled={!canEdit}
                    value={currentGroup.leaderStudentId || ''}
                    onChange={(e) => handleSetLeader(e.target.value)}
                    searchPlaceholder="ស្វែងរកប្រធានក្រុម..."
                    className="h-9 text-xs bg-white"
                  >
                    <option value="">-- ជ្រើសរើសប្រធានក្រុម --</option>
                    {students.map((s) => {
                      const otherDay = getOtherDayLabel(s.id, currentGroup.dayOfWeek);
                      return (
                        <option key={s.id} value={s.id}>
                          {s.name_kh} ({s.gender}) - {s.student_code}
                          {otherDay ? ` [មានវេន: ${otherDay}]` : ''}
                        </option>
                      );
                    })}
                  </Select>
                </div>

                {/* Deputy Leader Dropdown */}
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    🥈 អនុប្រធានក្រុម (Deputy Leader)
                  </label>
                  <Select
                    disabled={!canEdit}
                    value={currentGroup.deputyStudentId || ''}
                    onChange={(e) => handleSetDeputy(e.target.value)}
                    searchPlaceholder="ស្វែងរកអនុប្រធានក្រុម..."
                    className="h-9 text-xs bg-white"
                  >
                    <option value="">-- ជ្រើសរើសអនុប្រធានក្រុម --</option>
                    {students.map((s) => {
                      const otherDay = getOtherDayLabel(s.id, currentGroup.dayOfWeek);
                      return (
                        <option key={s.id} value={s.id}>
                          {s.name_kh} ({s.gender}) - {s.student_code}
                          {otherDay ? ` [មានវេន: ${otherDay}]` : ''}
                        </option>
                      );
                    })}
                  </Select>
                </div>
              </div>

              {/* Duties Checklist */}
              <div className="p-4 rounded-2xl border border-slate-200 bg-slate-50 space-y-2">
                <h5 className="font-bold text-xs text-slate-800">ភារកិច្ចសម្អាតប្រចាំវេន៖</h5>
                <ul className="text-xs text-slate-600 space-y-1.5">
                  {DEFAULT_DUTIES.map((duty, i) => (
                    <li key={i} className="flex items-center gap-2">
                      <span className="h-1.5 w-1.5 rounded-full bg-emerald-500"></span>
                      <span>{duty}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            {/* Column 2 & 3: Member Student Selection */}
            <div className="lg:col-span-2 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="font-bold text-xs text-slate-900">
                    សមាជិកក្រុម ({toKhmerNum(currentGroup.memberStudentIds?.length || 0)} នាក់)
                  </h4>
                  <p className="text-[11px] text-slate-500">
                    ចុចលើឈ្មោះសិស្សដើម្បីជ្រើសរើស ឬដកចេញពីវេន {currentGroup.dayNameKh}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2 max-h-[360px] overflow-y-auto p-1">
                {students.map((s) => {
                  const isLeader = s.id === currentGroup.leaderStudentId;
                  const isDeputy = s.id === currentGroup.deputyStudentId;
                  const isMember = currentGroup.memberStudentIds?.includes(s.id);
                  const isAssignedToOtherDay = groups.some(
                    (g, idx) =>
                      idx !== activeDayIndex &&
                      (g.leaderStudentId === s.id ||
                        g.deputyStudentId === s.id ||
                        g.memberStudentIds?.includes(s.id))
                  );

                  return (
                    <div
                      key={s.id}
                      onClick={() => !isLeader && !isDeputy && handleToggleMember(s.id)}
                      className={`p-2.5 rounded-xl border text-xs cursor-pointer transition-all select-none flex items-center justify-between ${
                        isLeader
                          ? 'bg-amber-50 border-amber-300 text-amber-900 font-semibold cursor-default'
                          : isDeputy
                          ? 'bg-blue-50 border-blue-300 text-blue-900 font-semibold cursor-default'
                          : isMember
                          ? 'bg-emerald-50 border-emerald-400 text-emerald-950 shadow-xs font-medium'
                          : isAssignedToOtherDay
                          ? 'bg-slate-50 border-slate-200 text-slate-400 opacity-60 hover:opacity-100'
                          : 'bg-white border-slate-200 text-slate-700 hover:border-slate-300'
                      }`}
                    >
                      <div className="min-w-0 pr-1">
                        <p className="truncate font-semibold">{s.name_kh}</p>
                        <p className="text-[10px] text-slate-400 font-mono">
                          {s.gender} • {s.student_code}
                        </p>
                      </div>

                      <div className="shrink-0 flex items-center gap-1">
                        {isLeader && (
                          <span className="px-1.5 py-0.5 rounded bg-amber-400 text-slate-950 font-bold text-[9px]">
                            ប្រធាន
                          </span>
                        )}
                        {isDeputy && (
                          <span className="px-1.5 py-0.5 rounded bg-blue-500 text-white font-bold text-[9px]">
                            អនុ
                          </span>
                        )}
                        {!isLeader && !isDeputy && isMember && (
                          <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

        </div>

        {/* Modal Footer */}
        <div className="border-t border-slate-100 px-6 py-3 bg-white flex items-center justify-between text-xs text-slate-500 no-print">
          <span>
            វេនសម្អាតបែងចែកតាម <strong>៦ ថ្ងៃនៃសប្តាហ៍</strong> (ច័ន្ទ ដល់ សៅរ៍)
          </span>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={onClose} className="text-xs">
              បិទ
            </Button>
            {canEdit && (
              <Button
                size="sm"
                onClick={handleSave}
                disabled={saving}
                className="bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs px-5 shadow-sm"
              >
                {saving ? 'កំពុងរក្សាទុក...' : 'រក្សាទុកកាលវិភាគ'}
              </Button>
            )}
          </div>
        </div>
      </div>
    </div>

    {/* ─────────────────────────────────────────────────────────────────────────────
        PRINT PORTAL (Renders cleanly outside #root during window.print)
        ───────────────────────────────────────────────────────────────────────────── */}
    {createPortal(
      <div id="cleaning-roster-portal-print" className="hidden print:block bg-white text-slate-900 space-y-3">
        <style>{`
          @media print {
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

        {/* Header */}
        <div className="text-center space-y-1 border-b border-slate-300 pb-2.5">
          <p className="text-xs font-semibold text-slate-600 font-sans">
            {school.ministry_line_kh || 'ព្រះរាជាណាចក្រកម្ពុជា • ជាតិ សាសនា ព្រះមហាក្សត្រ'}
          </p>
          <h2 className="text-base font-bold font-moul text-slate-900">
            {school.school_name_kh || 'វិទ្យាល័យ / អនុវិទ្យាល័យ'}
          </h2>
          <h3 className="text-sm font-bold font-moul text-blue-900">
            តារាងវេនសម្អាតបន្ទប់រៀន - ថ្នាក់ {classroom.class_name}
          </h3>
          <p className="text-xs text-slate-600 font-sans">
            គ្រូបន្ទុកថ្នាក់៖ <strong>{classroom.homeroom}</strong> • ឆ្នាំសិក្សា <strong>{academicYearName}</strong>
          </p>
        </div>

        {/* 6-Day Duty Tables Grid */}
        <div className="grid grid-cols-2 gap-3 text-xs">
          {DEFAULT_DAYS.map((d, idx) => {
            const grp = groups[idx];
            const leaderName = getStudentName(grp?.leaderStudentId);
            const deputyName = getStudentName(grp?.deputyStudentId);
            const members = grp?.memberStudentIds?.map((id) => getStudentName(id)) || [];

            return (
              <div key={d.dayOfWeek} className="border border-slate-300 rounded-xl overflow-hidden break-inside-avoid">
                <div className="bg-slate-100 px-3 py-1 border-b border-slate-300 flex items-center justify-between font-bold text-slate-900 font-moul text-[11px]">
                  <span>{d.dayNameKh}</span>
                  <span className="font-sans text-[10px] text-slate-500 font-normal">
                    ({toKhmerNum(members.length + (grp?.leaderStudentId ? 1 : 0) + (grp?.deputyStudentId ? 1 : 0))} នាក់)
                  </span>
                </div>

                <div className="p-2 space-y-1 text-[11px]">
                  <div className="flex items-center justify-between border-b border-slate-200 pb-0.5">
                    <span className="text-slate-500 font-medium">👑 ប្រធានក្រុម៖</span>
                    <strong className="text-blue-900">{leaderName}</strong>
                  </div>
                  <div className="flex items-center justify-between border-b border-slate-200 pb-0.5">
                    <span className="text-slate-500 font-medium">🥈 អនុប្រធាន៖</span>
                    <strong className="text-slate-800">{deputyName}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500 font-medium block mb-0.5">👥 សមាជិកក្រុម៖</span>
                    <div className="flex flex-wrap gap-1">
                      {members.length > 0 ? (
                        members.map((m, mIdx) => (
                          <span key={mIdx} className="bg-slate-100 px-1.5 py-0.5 rounded text-[10px] text-slate-700">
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

        {/* Footer Signatures */}
        <div className="pt-4 grid grid-cols-2 text-center text-xs break-inside-avoid">
          <div>
            <p className="font-semibold text-slate-600">បានឃើញ និងឯកភាព</p>
            <p className="font-moul text-slate-900 mt-1">នាយកសាលា</p>
          </div>
          <div>
            <p className="font-semibold text-slate-600">ថ្ងៃទី........ ខែ........ ឆ្នាំ ២០២...</p>
            <p className="font-moul text-slate-900 mt-1">គ្រូបន្ទុកថ្នាក់</p>
            <p className="font-bold text-slate-800 mt-8">{classroom.homeroom}</p>
          </div>
        </div>
      </div>,
      document.body
    )}
    </>
  );
}
