import { getSchoolSettings } from '@/services/schoolSettingsService';
import { useState, useMemo, useEffect } from 'react';
import { km } from '@/locales/km';
import { toKhmerNum, formatKhmerDate } from '@/lib/khmerNumerals';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Select } from '@/components/ui/select';
import { Input } from '@/components/ui/input';
import {
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
} from '@/components/ui/table';
import { AttendanceStatus } from '@/types/database.types';
import {
  DailyAttendanceRecord,
  computeAttendanceKPIs,
  exportMonthlyAttendanceToExcel,
} from '@/lib/attendanceService';
import {
  saveBatchAttendance,
  fetchAttendanceByDate,
  fetchMonthlyAttendance,
  AttendanceEntry,
} from '@/services/attendanceService';
import { fetchClasses, ClassItem } from '@/services/classesService';
import { fetchStudents, StudentWithClass } from '@/services/studentsService';
import { useAcademicYear } from '@/hooks/useAcademicYear';
import { useAuth } from '@/contexts/AuthContext';
import {
  Check,
  UserCheck,
  ShieldAlert,
  XCircle,
  Save,
  Printer,
  Download,
  List,
  LayoutGrid,
  Search,
  CheckCircle2,
  X,
  Users,
} from 'lucide-react';

const MONTHS_LIST = [
  { id: '10', nameKh: 'ខែតុលា', monthNumber: 10, year: 2026 },
  { id: '11', nameKh: 'ខែវិច្ឆិកា', monthNumber: 11, year: 2026 },
  { id: '12', nameKh: 'ខែធ្នូ', monthNumber: 12, year: 2026 },
  { id: '01', nameKh: 'ខែមករា', monthNumber: 1, year: 2027 },
  { id: '02', nameKh: 'ខែកុម្ភៈ', monthNumber: 2, year: 2027 },
  { id: '03', nameKh: 'ខែមីនា', monthNumber: 3, year: 2027 },
  { id: '04', nameKh: 'ខែមេសា', monthNumber: 4, year: 2027 },
  { id: '05', nameKh: 'ខែឧសភា', monthNumber: 5, year: 2027 },
  { id: '06', nameKh: 'ខែមិថុនា', monthNumber: 6, year: 2027 },
  { id: '07', nameKh: 'ខែកក្កដា', monthNumber: 7, year: 2027 },
];

export function AttendancePage() {
  const { profile, isClassMonitor, isTeacher, isSuperAdmin, isPrincipalOrAssistant } = useAuth();
  const { activeYear, activeYearId } = useAcademicYear();
  const [activeTab, setActiveTab] = useState<'daily' | 'monthly'>('daily');
  const [classes, setClasses] = useState<ClassItem[]>([]);
  const [selectedClassId, setSelectedClassId] = useState<string>('');
  const [students, setStudents] = useState<StudentWithClass[]>([]);
  const [selectedDate, setSelectedDate] = useState(new Date().toISOString().split('T')[0]);
  const [selectedMonthId, setSelectedMonthId] = useState('11');
  const [searchTerm, setSearchTerm] = useState('');
  const [viewMode, setViewMode] = useState<'table' | 'cards'>(() =>
    typeof window !== 'undefined' && window.innerWidth < 768 ? 'cards' : 'table'
  );

  const isManager = isSuperAdmin || isPrincipalOrAssistant;
  const isTeacherOnly = isTeacher && !isManager && !isClassMonitor;

  // Find all homeroom classes for this teacher (if teacher role)
  const myHomeroomClasses = useMemo(() => {
    if (!profile) return [];
    const myTeacherId = profile.id;
    const myNameKh = profile.full_name_kh?.trim();
    return classes.filter(
      (c) =>
        (myTeacherId && c.homeroom_teacher_id === myTeacherId) ||
        (myNameKh && c.homeroom?.trim() === myNameKh)
    );
  }, [classes, profile]);

  const isHomeroomTeacher = myHomeroomClasses.length > 0;

  // Classes accessible to the current user
  const allowedClasses = useMemo(() => {
    if (isManager) return classes;
    if (isClassMonitor) {
      return classes.filter((c) => c.id === profile?.class_id);
    }
    if (isTeacherOnly) {
      return myHomeroomClasses;
    }
    return classes;
  }, [classes, isManager, isClassMonitor, isTeacherOnly, myHomeroomClasses, profile?.class_id]);

  // Permission check: Can current user record attendance?
  // 1. Manager: always yes
  // 2. Class monitor: only for their own class
  // 3. Teacher: ONLY if homeroom teacher and selected class is their homeroom class
  const canRecordAttendance = useMemo(() => {
    if (isManager) return true;
    if (isClassMonitor) {
      return Boolean(profile?.class_id && selectedClassId === profile.class_id);
    }
    if (isTeacherOnly) {
      return isHomeroomTeacher && myHomeroomClasses.some((c) => c.id === selectedClassId);
    }
    return false;
  }, [isManager, isClassMonitor, isTeacherOnly, isHomeroomTeacher, myHomeroomClasses, profile?.class_id, selectedClassId]);

  const startYearNum = useMemo(
    () => parseInt(activeYear.start_date?.slice(0, 4) || '2026', 10) || 2026,
    [activeYear.start_date]
  );

  const dynamicMonthsList = useMemo(
    () =>
      MONTHS_LIST.map((m) => ({
        ...m,
        year: m.monthNumber >= 10 ? startYearNum : startYearNum + 1,
      })),
    [startYearNum]
  );

  // Daily attendance state: key = studentId -> status
  const [attendanceDb, setAttendanceDb] = useState<Record<string, AttendanceStatus>>({});
  const [notesDb, setNotesDb] = useState<Record<string, string>>({});

  // Monthly attendance state: studentId -> { [day]: status }
  const [monthlyRecords, setMonthlyRecords] = useState<Record<string, Record<number, AttendanceStatus>>>({});

  // State notifications
  const [savedSuccess, setSavedSuccess] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 3500);
  };

  // 1. Load classes when activeYearId changes
  useEffect(() => {
    async function loadInitialClasses() {
      try {
        let cList = await fetchClasses(activeYearId);
        if (isClassMonitor && profile?.class_id) {
          let matching = cList.filter((c) => c.id === profile.class_id);
          if (matching.length === 0) {
            const allClasses = await fetchClasses();
            matching = allClasses.filter((c) => c.id === profile.class_id);
          }
          if (matching.length > 0) {
            cList = matching;
          }
          setSelectedClassId(profile.class_id);
        } else {
          setSelectedClassId((prev) => (cList.some((c) => c.id === prev) ? prev : cList[0]?.id || ''));
        }
        setClasses(cList);
        if (cList.length === 0 && !profile?.class_id) {
          setStudents([]);
        }
      } catch (err) {
        console.error('Failed to load classes:', err);
      }
    }
    loadInitialClasses();
  }, [activeYearId, isClassMonitor, profile?.class_id]);

  // Ensure selectedClassId stays synchronized with allowedClasses
  useEffect(() => {
    if (allowedClasses.length > 0 && !allowedClasses.some((c) => c.id === selectedClassId)) {
      setSelectedClassId(allowedClasses[0].id);
    } else if (allowedClasses.length === 0 && (isClassMonitor || isTeacherOnly)) {
      setSelectedClassId('');
    }
  }, [allowedClasses, selectedClassId, isClassMonitor, isTeacherOnly]);

  // 2. Load students when selectedClassId changes
  useEffect(() => {
    if (!selectedClassId) {
      setStudents([]);
      return;
    }
    async function loadClassStudents() {
      try {
        const stuList = await fetchStudents(selectedClassId);
        setStudents(stuList);
      } catch (err) {
        console.error('Failed to load students:', err);
      }
    }
    loadClassStudents();
  }, [selectedClassId]);

  // 3. Load daily attendance when selectedDate or students change
  useEffect(() => {
    if (students.length === 0 || !selectedDate) {
      setAttendanceDb({});
      return;
    }
    async function loadDaily() {
      try {
        const studentIds = students.map((s) => s.id);
        const existing = await fetchAttendanceByDate(selectedDate, studentIds);
        // Default to 'present' if not marked yet
        const initial: Record<string, AttendanceStatus> = {};
        studentIds.forEach((id) => {
          initial[id] = existing[id] || 'present';
        });
        setAttendanceDb(initial);
      } catch (err) {
        console.error('Failed to load daily attendance:', err);
      }
    }
    loadDaily();
  }, [selectedDate, students]);

  // 4. Load monthly attendance when month, class, or activeTab changes
  useEffect(() => {
    if (activeTab !== 'monthly' || students.length === 0) return;
    const currentMonth = dynamicMonthsList.find((m) => m.id === selectedMonthId) || dynamicMonthsList[0];
    async function loadMonthly() {
      try {
        const studentIds = students.map((s) => s.id);
        const records = await fetchMonthlyAttendance(
          currentMonth.year,
          currentMonth.monthNumber,
          studentIds
        );
        setMonthlyRecords(records);
      } catch (err) {
        console.error('Failed to load monthly attendance:', err);
      }
    }
    loadMonthly();
  }, [activeTab, selectedMonthId, students, dynamicMonthsList]);

  const currentClass = useMemo(
    () => allowedClasses.find((c) => c.id === selectedClassId) || allowedClasses[0] || classes[0],
    [allowedClasses, classes, selectedClassId]
  );

  // Current day records
  const dailyRecords: DailyAttendanceRecord[] = useMemo(() => {
    return students.map((s) => {
      const status = attendanceDb[s.id] || 'present';
      const note = notesDb[s.id] || '';
      return {
        studentId: s.id,
        studentCode: s.student_code,
        nameKh: s.name_kh,
        gender: s.gender as 'ប្រុស' | 'ស្រី',
        status,
        note,
      };
    });
  }, [students, attendanceDb, notesDb]);

  // Filtered by search
  const filteredDaily = useMemo(() => {
    if (!searchTerm.trim()) return dailyRecords;
    const q = searchTerm.trim().toLowerCase();
    return dailyRecords.filter(
      (r) => r.nameKh.toLowerCase().includes(q) || r.studentCode.toLowerCase().includes(q)
    );
  }, [dailyRecords, searchTerm]);

  // KPIs
  const kpis = useMemo(() => computeAttendanceKPIs(dailyRecords), [dailyRecords]);

  // Handlers
  const handleSetStatus = (studentId: string, status: AttendanceStatus) => {
    if (!canRecordAttendance) {
      showToast('លោកគ្រូ-អ្នកគ្រូមិនមានសិទ្ធិកត់ត្រាវត្តមានសម្រាប់ថ្នាក់នេះទេ');
      return;
    }
    setAttendanceDb((prev) => ({ ...prev, [studentId]: status }));
    setSavedSuccess(false);
  };

  const handleSetNote = (studentId: string, note: string) => {
    if (!canRecordAttendance) return;
    setNotesDb((prev) => ({ ...prev, [studentId]: note }));
    setSavedSuccess(false);
  };

  const handleMarkAll = (status: AttendanceStatus) => {
    if (!canRecordAttendance) {
      showToast('លោកគ្រូ-អ្នកគ្រូមិនមានសិទ្ធិកត់ត្រាវត្តមានសម្រាប់ថ្នាក់នេះទេ');
      return;
    }
    const updated: Record<string, AttendanceStatus> = {};
    students.forEach((s) => {
      updated[s.id] = status;
    });
    setAttendanceDb(updated);
    setSavedSuccess(false);
    showToast(status === 'present' ? 'បានកំណត់វត្តមានគ្រប់គ្នា' : 'បានកំណត់អវត្តមានគ្រប់គ្នា');
  };

  const handleSave = async () => {
    if (!canRecordAttendance) {
      showToast('លោកគ្រូ-អ្នកគ្រូមិនមានសិទ្ធិរក្សាទុកវត្តមានឡើយ');
      return;
    }
    if (students.length === 0) return;

    const payload: AttendanceEntry[] = students.map((s) => ({
      student_id: s.id,
      date: selectedDate,
      status: attendanceDb[s.id] || 'present',
    }));

    const ok = await saveBatchAttendance(payload);
    if (ok) {
      setSavedSuccess(true);
      showToast('រក្សាទុកទិន្នន័យក្នុងម៉ាស៊ីនមេដោយជោគជ័យ');
      setTimeout(() => setSavedSuccess(false), 3000);
    } else {
      showToast('មានបញ្ហាក្នុងការរក្សាទុកទិន្នន័យ');
    }
  };

  // Month data
  const currentMonthObj = useMemo(
    () => dynamicMonthsList.find((m) => m.id === selectedMonthId) || dynamicMonthsList[0],
    [selectedMonthId, dynamicMonthsList]
  );
  const daysInSelectedMonth = new Date(
    currentMonthObj.year,
    currentMonthObj.monthNumber,
    0
  ).getDate();

  // Export Monthly Attendance to Excel
  const handleExportMonthlyExcel = async () => {
    try {
      const monthStudents = students.map((s) => {
        const studentDays = monthlyRecords[s.id] || {};
        const dailyStatus: Record<number, AttendanceStatus | null> = {};
        for (let d = 1; d <= daysInSelectedMonth; d++) {
          dailyStatus[d] = studentDays[d] || null;
        }
        return {
          studentCode: s.student_code,
          nameKh: s.name_kh,
          gender: s.gender as 'ប្រុស' | 'ស្រី',
          dailyStatus,
        };
      });

      await exportMonthlyAttendanceToExcel({
        className: currentClass?.class_name || 'ថ្នាក់រៀន',
        monthNameKh: currentMonthObj.nameKh,
        year: currentMonthObj.year,
        monthNumber: currentMonthObj.monthNumber,
        homeroomTeacherName: currentClass?.homeroom || 'គ្រូបន្ទុកថ្នាក់',
        students: monthStudents,
      });
      showToast('បានទាញយកតារាងវត្តមានប្រចាំខែ Excel ដោយជោគជ័យ');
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

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 print:hidden no-print">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight font-moul">
            {km.attendance.title}
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            កត់ត្រាវត្តមានប្រចាំថ្ងៃ និងតាមដានរបាយការណ៍វត្តមានប្រចាំខែផ្លូវការ
          </p>
        </div>

        {/* Tab switchers */}
        <div className="flex items-center gap-1.5 bg-slate-100 p-1 rounded-xl text-xs">
          <button
            type="button"
            onClick={() => setActiveTab('daily')}
            className={`px-4 py-2 rounded-lg font-semibold transition-all ${
              activeTab === 'daily'
                ? 'bg-white text-blue-700 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            កត់ត្រាប្រចាំថ្ងៃ (Daily)
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('monthly')}
            className={`px-4 py-2 rounded-lg font-semibold transition-all ${
              activeTab === 'monthly'
                ? 'bg-white text-blue-700 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            តារាងប្រចាំខែ (Monthly Sheet)
          </button>
        </div>
      </div>

      {/* Class Monitor Banner */}
      {isClassMonitor && (
        <div className="bg-gradient-to-r from-blue-600 to-indigo-600 text-white rounded-2xl p-4 shadow-md flex flex-col sm:flex-row sm:items-center justify-between gap-3 no-print">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-white/20 backdrop-blur-xs rounded-xl shrink-0">
              <UserCheck className="h-6 w-6 text-white" />
            </div>
            <div>
              <h3 className="font-bold text-sm font-moul">គណនីប្រធានថ្នាក់៖ {profile?.full_name_kh}</h3>
              <p className="text-xs text-blue-100 mt-0.5">សូមជួយកត់ត្រាវត្តមានមិត្តរួមថ្នាក់របស់អ្នកឱ្យបានទៀងទាត់ និងត្រឹមត្រូវ!</p>
            </div>
          </div>
          <span className="px-3 py-1.5 bg-white/20 rounded-xl text-xs font-semibold backdrop-blur-xs w-fit">
            ថ្នាក់រៀន: {currentClass?.class_name || 'ថ្នាក់របស់អ្នក'}
          </span>
        </div>
      )}

      {/* Homeroom Teacher Banner */}
      {isTeacherOnly && isHomeroomTeacher && (
        <div className="bg-gradient-to-r from-emerald-600 to-teal-600 text-white rounded-2xl p-4 shadow-md flex flex-col sm:flex-row sm:items-center justify-between gap-3 no-print">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-white/20 backdrop-blur-xs rounded-xl shrink-0">
              <UserCheck className="h-6 w-6 text-white" />
            </div>
            <div>
              <h3 className="font-bold text-sm font-moul">គ្រូបន្ទុកថ្នាក់៖ {profile?.full_name_kh}</h3>
              <p className="text-xs text-emerald-100 mt-0.5">
                លោកគ្រូ-អ្នកគ្រូមានសិទ្ធិកត់ត្រាវត្តមានសិស្សសម្រាប់ថ្នាក់បន្ទុករបស់ខ្លួន!
              </p>
            </div>
          </div>
          <span className="px-3 py-1.5 bg-white/20 rounded-xl text-xs font-semibold backdrop-blur-xs w-fit">
            ថ្នាក់បន្ទុក: {currentClass?.class_name || 'ថ្នាក់របស់អ្នក'}
          </span>
        </div>
      )}

      {/* Non-homeroom Teacher Notice */}
      {isTeacherOnly && !isHomeroomTeacher && (
        <Card className="border-amber-200 bg-amber-50/80 p-8 text-center rounded-2xl shadow-xs no-print">
          <div className="flex flex-col items-center max-w-lg mx-auto space-y-3">
            <div className="h-14 w-14 rounded-2xl bg-amber-100 text-amber-700 flex items-center justify-center">
              <ShieldAlert className="h-7 w-7" />
            </div>
            <h3 className="text-base font-bold text-amber-900 font-moul">
              មិនមានសិទ្ធិកត់ត្រាវត្តមានសិស្សឡើយ
            </h3>
            <p className="text-xs text-amber-800 leading-relaxed">
              លោកគ្រូ-អ្នកគ្រូ <span className="font-semibold">{profile?.full_name_kh}</span> មិនមែនជាគ្រូបន្ទុកថ្នាក់ (Homeroom Teacher) ឡើយ។
            </p>
            <p className="text-xs text-slate-600 leading-relaxed">
              ផ្អែកតាមគោលការណ៍គ្រប់គ្រងសាលា មានតែ<strong>គ្រូបន្ទុកថ្នាក់</strong> (សម្រាប់ថ្នាក់បន្ទុករបស់ខ្លួន), <strong>ប្រធានថ្នាក់</strong> និង<strong>គណៈគ្រប់គ្រង</strong>ប៉ុណ្ណោះ ដែលមានសិទ្ធិកត់ត្រាវត្តមានសិស្ស។
            </p>
          </div>
        </Card>
      )}

      {/* TAB 1: DAILY ATTENDANCE */}
      {activeTab === 'daily' && (!isTeacherOnly || isHomeroomTeacher) && (
        <div className="space-y-6">
          {/* Controls Bar */}
          <Card className="border-slate-200 shadow-xs no-print">
            <CardContent className="p-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {/* Class */}
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {km.grading.selectClass}
                  </label>
                  <Select
                    value={selectedClassId}
                    disabled={isClassMonitor || (isTeacherOnly && allowedClasses.length <= 1)}
                    onChange={(e) => setSelectedClassId(e.target.value)}
                    className="text-xs"
                  >
                    {allowedClasses.map((cls) => (
                      <option key={cls.id} value={cls.id}>
                        ថ្នាក់ {cls.class_name} ({cls.homeroom})
                      </option>
                    ))}
                  </Select>
                </div>

                {/* Date */}
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {km.attendance.date}
                  </label>
                  <Input
                    type="date"
                    value={selectedDate}
                    onChange={(e) => setSelectedDate(e.target.value)}
                    className="text-xs"
                  />
                </div>

                {/* Search */}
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

                {/* Action Buttons */}
                <div className="flex items-end gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={!canRecordAttendance || students.length === 0}
                    onClick={() => handleMarkAll('present')}
                    className="text-xs font-semibold text-blue-700 border-blue-200 hover:bg-blue-50 flex-1 disabled:opacity-50"
                  >
                    <UserCheck className="h-4 w-4 mr-1 text-blue-600" />
                    វត្តមានទាំងអស់
                  </Button>

                  <Button
                    size="sm"
                    disabled={!canRecordAttendance || students.length === 0}
                    onClick={handleSave}
                    className={`text-xs font-semibold text-white shadow-xs flex-1 disabled:opacity-50 ${
                      savedSuccess ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-blue-700 hover:bg-blue-800'
                    }`}
                  >
                    {savedSuccess ? (
                      <>
                        <Check className="h-4 w-4 mr-1 text-emerald-200" />
                        បានរក្សាទុក
                      </>
                    ) : (
                      <>
                        <Save className="h-4 w-4 mr-1" />
                        {km.common.save}
                      </>
                    )}
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Daily Attendance KPIs */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 no-print">
            <Card className="border-slate-200 shadow-xs">
              <CardContent className="p-4 flex items-center justify-between">
                <div>
                  <p className="text-xs text-slate-500 font-medium">សិស្សសរុប</p>
                  <p className="text-2xl font-bold font-sans text-slate-900 mt-0.5">
                    {toKhmerNum(kpis.total)} <span className="text-xs font-normal font-sans text-slate-500">នាក់</span>
                  </p>
                </div>
                <div className="h-10 w-10 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center">
                  <Users className="h-5 w-5" />
                </div>
              </CardContent>
            </Card>

            <Card className="border-slate-200 shadow-xs">
              <CardContent className="p-4 flex items-center justify-between">
                <div>
                  <p className="text-xs text-slate-500 font-medium">វត្តមាន (មកផ្ទាល់)</p>
                  <p className="text-2xl font-bold font-sans text-emerald-700 mt-0.5">
                    {toKhmerNum(kpis.present)}{' '}
                    <span className="text-xs font-normal font-sans text-emerald-600">
                      ({toKhmerNum(kpis.presentRate)}%)
                    </span>
                  </p>
                </div>
                <div className="h-10 w-10 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center">
                  <Check className="h-5 w-5" />
                </div>
              </CardContent>
            </Card>

            <Card className="border-slate-200 shadow-xs">
              <CardContent className="p-4 flex items-center justify-between">
                <div>
                  <p className="text-xs text-slate-500 font-medium">អវត្តមានមានច្បាប់</p>
                  <p className="text-2xl font-bold font-sans text-amber-700 mt-0.5">
                    {toKhmerNum(kpis.absentPermission)}{' '}
                    <span className="text-xs font-normal font-sans text-slate-500">នាក់</span>
                  </p>
                </div>
                <div className="h-10 w-10 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center">
                  <ShieldAlert className="h-5 w-5" />
                </div>
              </CardContent>
            </Card>

            <Card className="border-slate-200 shadow-xs">
              <CardContent className="p-4 flex items-center justify-between">
                <div>
                  <p className="text-xs text-slate-500 font-medium">អវត្តមានឥតច្បាប់</p>
                  <p className="text-2xl font-bold font-sans text-rose-700 mt-0.5">
                    {toKhmerNum(kpis.absentNoPermission)}{' '}
                    <span className="text-xs font-normal font-sans text-slate-500">នាក់</span>
                  </p>
                </div>
                <div className="h-10 w-10 rounded-xl bg-rose-50 text-rose-700 flex items-center justify-center">
                  <XCircle className="h-5 w-5" />
                </div>
              </CardContent>
            </Card>
          </div>

          {/* View toggle */}
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5 bg-slate-100 p-1 rounded-xl text-xs">
              <button
                type="button"
                onClick={() => setViewMode('table')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-medium transition-colors ${
                  viewMode === 'table'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <List className="h-4 w-4" />
                តារាងបញ្ជី (Table View)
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
                កាតទូរស័ព្ទ (Touch Cards)
              </button>
            </div>

            <span className="text-xs text-slate-500">
              កាលបរិច្ឆេទ៖ <span className="font-semibold text-slate-800">{formatKhmerDate(selectedDate)}</span>
            </span>
          </div>

          {/* Sub-view: Table */}
          {viewMode === 'table' && (
            <Card className="border-slate-200 overflow-hidden shadow-xs">
              <Table>
                <TableHeader>
                  <TableRow className="bg-slate-50/80">
                    <TableHead className="w-12 text-center text-xs">ល.រ</TableHead>
                    <TableHead className="text-xs">អត្តលេខ</TableHead>
                    <TableHead className="text-xs">គោត្តនាម និងនាម</TableHead>
                    <TableHead className="text-center text-xs">ភេទ</TableHead>
                    <TableHead className="text-center text-xs w-64">ស្ថានភាពវត្តមាន</TableHead>
                    <TableHead className="text-xs">កំណត់សម្គាល់ / មូលហេតុ</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredDaily.map((r, idx) => (
                    <TableRow key={r.studentId} className="hover:bg-slate-50/60 transition-colors">
                      <TableCell className="text-center font-sans text-xs text-slate-400">
                        {toKhmerNum(idx + 1)}
                      </TableCell>
                      <TableCell className="font-sans text-xs font-medium text-blue-700">
                        {r.studentCode}
                      </TableCell>
                      <TableCell className="text-xs font-semibold text-slate-900">
                        {r.nameKh}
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

                      {/* 3 Status Buttons */}
                      <TableCell className="text-center">
                        <div className="inline-flex items-center gap-1 bg-slate-100 p-1 rounded-xl">
                          <button
                            type="button"
                            disabled={!canRecordAttendance}
                            onClick={() => handleSetStatus(r.studentId, 'present')}
                            className={`px-3 py-1 rounded-lg text-xs font-semibold transition-all ${
                              !canRecordAttendance ? 'cursor-not-allowed opacity-60 ' : ''
                            }${
                              r.status === 'present'
                                ? 'bg-emerald-600 text-white shadow-xs'
                                : 'text-slate-600 hover:text-slate-900'
                            }`}
                          >
                            វត្តមាន
                          </button>
                          <button
                            type="button"
                            disabled={!canRecordAttendance}
                            onClick={() => handleSetStatus(r.studentId, 'absent_permission')}
                            className={`px-3 py-1 rounded-lg text-xs font-semibold transition-all ${
                              !canRecordAttendance ? 'cursor-not-allowed opacity-60 ' : ''
                            }${
                              r.status === 'absent_permission'
                                ? 'bg-amber-600 text-white shadow-xs'
                                : 'text-slate-600 hover:text-slate-900'
                            }`}
                          >
                            ច្បាប់
                          </button>
                          <button
                            type="button"
                            disabled={!canRecordAttendance}
                            onClick={() => handleSetStatus(r.studentId, 'absent_no_permission')}
                            className={`px-3 py-1 rounded-lg text-xs font-semibold transition-all ${
                              !canRecordAttendance ? 'cursor-not-allowed opacity-60 ' : ''
                            }${
                              r.status === 'absent_no_permission'
                                ? 'bg-rose-600 text-white shadow-xs'
                                : 'text-slate-600 hover:text-slate-900'
                            }`}
                          >
                            អវត្តមាន
                          </button>
                        </div>
                      </TableCell>

                      <TableCell>
                        <Input
                          placeholder="មូលហេតុ (បើមាន)..."
                          disabled={!canRecordAttendance}
                          value={r.note || ''}
                          onChange={(e) => handleSetNote(r.studentId, e.target.value)}
                          className="h-8 text-xs max-w-sm disabled:bg-slate-100 disabled:cursor-not-allowed"
                        />
                      </TableCell>
                    </TableRow>
                  ))}

                  {filteredDaily.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={6} className="text-center py-12 text-slate-400 text-xs">
                        មិនមានសិស្សតាមលក្ខខណ្ឌស្វែងរកនេះឡើយ
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </Card>
          )}

          {/* Sub-view: Mobile Cards */}
          {viewMode === 'cards' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {filteredDaily.map((r, idx) => (
                <Card
                  key={r.studentId}
                  className={`border transition-all ${
                    r.status === 'absent_no_permission'
                      ? 'border-rose-300 bg-rose-50/20'
                      : r.status === 'absent_permission'
                      ? 'border-amber-300 bg-amber-50/20'
                      : 'border-slate-200 bg-white'
                  }`}
                >
                  <CardContent className="p-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-sans text-slate-400">#{toKhmerNum(idx + 1)}</span>
                      <span className="text-xs font-sans text-blue-700 font-medium">
                        {r.studentCode}
                      </span>
                    </div>

                    <div className="flex items-center justify-between">
                      <h4 className="font-bold text-sm text-slate-900">{r.nameKh}</h4>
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

                    {/* Touch Buttons */}
                    <div className="grid grid-cols-3 gap-1 pt-1">
                      <button
                        type="button"
                        disabled={!canRecordAttendance}
                        onClick={() => handleSetStatus(r.studentId, 'present')}
                        className={`py-2 px-1 text-xs rounded-xl font-medium flex flex-col items-center justify-center transition-all ${
                          !canRecordAttendance ? 'cursor-not-allowed opacity-60 ' : ''
                        }${
                          r.status === 'present'
                            ? 'bg-emerald-600 text-white shadow-xs'
                            : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                        }`}
                      >
                        <Check className="h-4 w-4 mb-0.5" />
                        <span className="text-[10px]">វត្តមាន</span>
                      </button>

                      <button
                        type="button"
                        disabled={!canRecordAttendance}
                        onClick={() => handleSetStatus(r.studentId, 'absent_permission')}
                        className={`py-2 px-1 text-xs rounded-xl font-medium flex flex-col items-center justify-center transition-all ${
                          !canRecordAttendance ? 'cursor-not-allowed opacity-60 ' : ''
                        }${
                          r.status === 'absent_permission'
                            ? 'bg-amber-600 text-white shadow-xs'
                            : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                        }`}
                      >
                        <ShieldAlert className="h-4 w-4 mb-0.5" />
                        <span className="text-[10px]">ច្បាប់</span>
                      </button>

                      <button
                        type="button"
                        disabled={!canRecordAttendance}
                        onClick={() => handleSetStatus(r.studentId, 'absent_no_permission')}
                        className={`py-2 px-1 text-xs rounded-xl font-medium flex flex-col items-center justify-center transition-all ${
                          !canRecordAttendance ? 'cursor-not-allowed opacity-60 ' : ''
                        }${
                          r.status === 'absent_no_permission'
                            ? 'bg-rose-600 text-white shadow-xs'
                            : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                        }`}
                      >
                        <XCircle className="h-4 w-4 mb-0.5" />
                        <span className="text-[10px]">អវត្តមាន</span>
                      </button>
                    </div>

                    <Input
                      placeholder="មូលហេតុ (បើមាន)..."
                      disabled={!canRecordAttendance}
                      value={r.note || ''}
                      onChange={(e) => handleSetNote(r.studentId, e.target.value)}
                      className="h-8 text-xs disabled:bg-slate-100 disabled:cursor-not-allowed"
                    />
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: MONTHLY ATTENDANCE GRID */}
      {activeTab === 'monthly' && (!isTeacherOnly || isHomeroomTeacher) && (
        <div className="space-y-6">
          {/* Controls */}
          <Card className="border-slate-200 shadow-xs no-print">
            <CardContent className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3 flex-wrap">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {km.grading.selectClass}
                  </label>
                  <Select
                    value={selectedClassId}
                    disabled={isClassMonitor || (isTeacherOnly && allowedClasses.length <= 1)}
                    onChange={(e) => setSelectedClassId(e.target.value)}
                    className="text-xs"
                  >
                    {allowedClasses.map((cls) => (
                      <option key={cls.id} value={cls.id}>
                        ថ្នាក់ {cls.class_name} ({cls.homeroom})
                      </option>
                    ))}
                  </Select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    ជ្រើសរើសខែ
                  </label>
                  <Select
                    value={selectedMonthId}
                    onChange={(e) => setSelectedMonthId(e.target.value)}
                    className="text-xs"
                  >
                    {MONTHS_LIST.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.nameKh} ({m.year})
                      </option>
                    ))}
                  </Select>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleExportMonthlyExcel}
                  className="text-xs font-semibold border-slate-300 text-slate-700 hover:bg-slate-50"
                >
                  <Download className="h-4 w-4 mr-1.5 text-blue-600" />
                  ទាញយក Excel
                </Button>

                <Button
                  size="sm"
                  onClick={() => window.print()}
                  className="text-xs font-semibold bg-blue-700 hover:bg-blue-800 text-white"
                >
                  <Printer className="h-4 w-4 mr-1.5" />
                  បោះពុម្ព (Print)
                </Button>
              </div>
            </CardContent>
          </Card>

          {/* Landscape Print Stylesheet for Monthly Attendance */}
          <style dangerouslySetInnerHTML={{ __html: `
            @media print {
              @page {
                size: landscape;
                margin: 1cm;
              }
            }
          `}} />

          {/* Printable Monthly Attendance Sheet */}
          <Card className="border-slate-200 p-6 overflow-hidden bg-white shadow-xs print:border-none print:shadow-none print:p-0">
            {/* School Header Lines */}
            <div className="flex justify-between items-start text-xs border-b border-slate-200 pb-4 mb-4">
              <div><br />
                <p className="font-moul">{getSchoolSettings().district_line_kh}</p>
                <p className="font-bold mt-0.5">{getSchoolSettings().school_name_kh}</p>
              </div>
              <div className="text-center">
                <p className="font-moul">ព្រះរាជាណាចក្រកម្ពុជា</p>
                <p className="font-moul mt-0.5">ជាតិ សាសនា ព្រះមហាក្សត្រ</p>
              </div>
            </div>

            <div className="text-center mb-4">
              <h2 className="text-base font-bold font-moul text-slate-900">
                បញ្ជីវត្តមានសិស្សប្រចាំខែ
              </h2>
              <p className="text-xs text-slate-600 mt-1">
                ថ្នាក់ {currentClass?.class_name} • {currentMonthObj.nameKh} ឆ្នាំ {toKhmerNum(currentMonthObj.year)} • គ្រូបន្ទុកថ្នាក់៖{' '}
                <span className="font-semibold text-slate-800">
                  {currentClass?.homeroom || 'មិនទាន់ចាត់តាំង'}
                </span>
              </p>
            </div>

            {/* Attendance Matrix Table */}
            <div className="overflow-x-auto border border-slate-300 rounded-lg">
              <table className="w-full text-[11px] text-center border-collapse">
                <thead className="bg-slate-100 text-slate-700 font-semibold border-b border-slate-300">
                  <tr>
                    <th className="p-1 border-r border-slate-300 w-8">ល.រ</th>
                    <th className="p-1 border-r border-slate-300 w-20">អត្តលេខ</th>
                    <th className="p-1 border-r border-slate-300 text-left px-2 w-36">គោត្តនាម-នាម</th>
                    <th className="p-1 border-r border-slate-300 w-10">ភេទ</th>
                    {Array.from({ length: daysInSelectedMonth }, (_, i) => {
                      const day = i + 1;
                      const dayOfWeek = new Date(currentMonthObj.year, currentMonthObj.monthNumber - 1, day).getDay();
                      const isSunday = dayOfWeek === 0;
                      return (
                        <th
                          key={day}
                          className={`p-1 border-r border-slate-300 font-sans text-[10px] w-5 ${
                            isSunday ? 'bg-red-100 text-red-700' : ''
                          }`}
                        >
                          {day}
                        </th>
                      );
                    })}
                    <th className="p-1 border-r border-slate-300 w-12 bg-emerald-50 text-emerald-800 font-bold">
                      P
                    </th>
                    <th className="p-1 border-r border-slate-300 w-12 bg-amber-50 text-amber-800 font-bold">
                      A
                    </th>
                    <th className="p-1 w-12 bg-rose-50 text-rose-800 font-bold">
                      O
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {students.map((s, idx) => {
                    const studentDays = monthlyRecords[s.id] || {};
                    let pCount = 0;
                    let aCount = 0;
                    let oCount = 0;

                    return (
                      <tr key={s.id} className="hover:bg-slate-50">
                        <td className="p-1 border-r border-slate-200 font-sans text-slate-400">
                          {toKhmerNum(idx + 1)}
                        </td>
                        <td className="p-1 border-r border-slate-200 font-sans text-blue-700">
                          {s.student_code}
                        </td>
                        <td className="p-1 border-r border-slate-200 text-left font-semibold text-slate-800 px-2 truncate max-w-[130px]">
                          {s.name_kh}
                        </td>
                        <td className="p-1 border-r border-slate-200">{s.gender}</td>

                        {/* Days of month */}
                        {Array.from({ length: daysInSelectedMonth }, (_, i) => {
                          const day = i + 1;
                          const dayOfWeek = new Date(currentMonthObj.year, currentMonthObj.monthNumber - 1, day).getDay();
                          const isSunday = dayOfWeek === 0;

                          if (isSunday) {
                            return (
                              <td key={day} className="p-0.5 border-r border-slate-200 bg-red-50 text-red-400 font-sans text-[9px]">
                                -
                              </td>
                            );
                          }

                          const st = studentDays[day];
                          let code = '-';
                          if (st === 'present') {
                            code = 'P';
                            pCount++;
                          } else if (st === 'absent_permission') {
                            code = 'A';
                            aCount++;
                          } else if (st === 'absent_no_permission') {
                            code = 'O';
                            oCount++;
                          }

                          return (
                            <td
                              key={day}
                              className={`p-0.5 border-r border-slate-200 font-sans text-[10px] ${
                                code === 'O'
                                  ? 'text-rose-600 font-bold bg-rose-50/50'
                                  : code === 'A'
                                  ? 'text-amber-600 font-bold bg-amber-50/50'
                                  : code === 'P'
                                  ? 'text-slate-700'
                                  : 'text-slate-300'
                              }`}
                            >
                              {code}
                            </td>
                          );
                        })}

                        {/* Summary totals */}
                        <td className="p-1 border-r border-slate-200 font-sans font-bold text-emerald-700 bg-emerald-50/30">
                          {toKhmerNum(pCount)}
                        </td>
                        <td className="p-1 border-r border-slate-200 font-sans font-bold text-amber-700 bg-amber-50/30">
                          {toKhmerNum(aCount)}
                        </td>
                        <td className="p-1 font-sans font-bold text-rose-700 bg-rose-50/30">
                          {toKhmerNum(oCount)}
                        </td>
                      </tr>
                    );
                  })}

                  {students.length === 0 && (
                    <tr>
                      <td colSpan={daysInSelectedMonth + 7} className="py-8 text-center text-slate-400">
                        មិនមានសិស្សក្នុងថ្នាក់នេះឡើយ
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {/* Note legend */}
            <div className="flex items-center gap-4 text-[11px] text-slate-500 mt-3">
              <span>សម្គាល់ ៖</span>
              <span className="flex items-center gap-1 font-medium text-emerald-700">
                <span className="font-sans font-bold">P</span> = វត្តមាន
              </span>
              <span className="flex items-center gap-1 font-medium text-amber-700">
                <span className="font-sans font-bold">A</span> = អវត្តមានមានច្បាប់
              </span>
              <span className="flex items-center gap-1 font-medium text-rose-700">
                <span className="font-sans font-bold">O</span> = អវត្តមានឥតច្បាប់
              </span>
            </div>

            {/* Signatures */}
            <div className="grid grid-cols-2 gap-8 text-xs text-center mt-8 pt-4 border-t border-slate-200">
              <div>
                <div className="h-[2.8em]" aria-hidden="true" />
                <p className="font-bold text-slate-800">បានឃើញ និងឯកភាព</p>
                <p className="font-semibold text-slate-700 mt-0.5">នាយកសាលា</p>
                <div className="h-14"></div>
                <p className="font-moul text-slate-900 text-sm indent-14">{getSchoolSettings().principal_name_kh}</p>
              </div>
              <div>
                <p className="text-slate-600 text-[11px] print:text-[7.5pt] mb-0.5">
                  ថ្ងៃ.................................... ខែ.................. ឆ្នាំ.............. ......ស័ក ព.ស.២៥......
                </p>
                <p className="text-slate-600 text-[11px] print:text-[7.5pt] mb-0.5">
                  {getSchoolSettings().school_name_kh || ''}, ថ្ងៃទី....... ខែ........ ឆ្នាំ២០......
                </p>
                <p className="font-bold text-slate-900">
                  គ្រូបន្ទុកថ្នាក់
                </p>
                <div className="h-14"></div>
                <p className="font-moul text-slate-900 text-sm indent-20">
                  {currentClass?.homeroom || 'គ្រូបន្ទុកថ្នាក់'}
                </p>
              </div>
            </div>
          </Card>
        </div>
      )}

      {/* Sticky Mobile Save Bar for Daily Attendance */}
      {activeTab === 'daily' && (
        <div className="md:hidden fixed bottom-[68px] left-3 right-3 z-30 bg-white/95 backdrop-blur-md border border-slate-200 rounded-2xl shadow-xl px-3 py-2 flex items-center justify-between gap-2 no-print">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={!canRecordAttendance || students.length === 0}
            onClick={() => handleMarkAll('present')}
            className="h-9 text-xs font-semibold text-blue-700 border-blue-200 hover:bg-blue-50 flex-1"
          >
            <UserCheck className="h-4 w-4 mr-1 text-blue-600" />
            វត្តមានទាំងអស់
          </Button>
          <Button
            type="button"
            size="sm"
            disabled={!canRecordAttendance || students.length === 0}
            onClick={handleSave}
            className={`h-9 text-xs font-bold text-white shadow-sm flex-1 ${
              savedSuccess ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-blue-700 hover:bg-blue-800'
            }`}
          >
            {savedSuccess ? (
              <>
                <Check className="h-4 w-4 mr-1" />
                បានរក្សាទុក
              </>
            ) : (
              <>
                <Save className="h-4 w-4 mr-1" />
                រក្សាទុកវត្តមាន
              </>
            )}
          </Button>
        </div>
      )}
    </div>
  );
}
