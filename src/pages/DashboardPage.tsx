import { getSchoolSettings } from '@/services/schoolSettingsService';
import { useState, useEffect, useMemo } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { useAcademicYear } from '@/hooks/useAcademicYear';
import { km } from '@/locales/km';
import { toKhmerNum } from '@/lib/khmerNumerals';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { fetchClasses, ClassItem } from '@/services/classesService';
import { fetchStudents, StudentWithClass } from '@/services/studentsService';
import { fetchTeachers, TeacherRecord } from '@/services/teachersService';
import { fetchSubjects, SubjectItem } from '@/services/subjectsService';
import { fetchTermMonths, fetchAllScoresForStudents, ScoreItem, TermMonthItem } from '@/services/scoresService';
import { DashboardAutomationWidgets } from '@/components/dashboard/DashboardAutomationWidgets';
import { runAutoBackupIfDue } from '@/services/googleSheetsBackupService';
import { supabase, isSupabaseConfigured } from '@/lib/supabase';
import {
  GraduationCap,
  Users,
  School,
  UserCheck,
  ArrowRight,
  TrendingUp,
  Award,
  BookOpen,
  Calendar,
  FileText,
  Sparkles,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  AreaChart,
  Area,
} from 'recharts';

export function DashboardPage() {
  const { profile, canManageAcademics, isHomeroomTeacher, homeroomClassIds } = useAuth();
  const { activeYear, activeYearId } = useAcademicYear();

  const [classes, setClasses] = useState<ClassItem[]>([]);
  const [students, setStudents] = useState<StudentWithClass[]>([]);
  const [teachers, setTeachers] = useState<TeacherRecord[]>([]);
  const [subjects, setSubjects] = useState<SubjectItem[]>([]);
  const [termMonths, setTermMonths] = useState<TermMonthItem[]>([]);
  const [scores, setScores] = useState<ScoreItem[]>([]);
  const [attendanceRows, setAttendanceRows] = useState<{ student_id: string; date: string; status: string }[]>([]);

  useEffect(() => {
    if (canManageAcademics) {
      void runAutoBackupIfDue();
    }
  }, [canManageAcademics]);

  useEffect(() => {
    let mounted = true;
    async function loadDashboardData() {
      try {
        const [clsList, stuList, tchrList, subjList, tmList] = await Promise.all([
          fetchClasses(activeYearId || undefined),
          fetchStudents(undefined, activeYearId || undefined),
          fetchTeachers(),
          fetchSubjects(),
          fetchTermMonths(activeYearId || undefined),
        ]);
        if (!mounted) return;
        const classIds = new Set(clsList.map((c) => c.id));
        const yearStudents = stuList.filter((s) => s.class_id && classIds.has(s.class_id));

        setClasses(clsList);
        setStudents(yearStudents);
        setTeachers(tchrList);
        setSubjects(subjList.filter((s) => s.active !== false));
        setTermMonths(tmList);

        const stuIds = yearStudents.map((s) => s.id);
        const tmIds = tmList.map((m) => m.id);

        if (stuIds.length > 0 && tmIds.length > 0) {
          const scoreRows = await fetchAllScoresForStudents(stuIds, tmIds);
          if (mounted) setScores(scoreRows);
        } else {
          if (mounted) setScores([]);
        }

        if (isSupabaseConfigured && stuIds.length > 0) {
          const { data: attData } = await supabase
            .from('attendance')
            .select('student_id, date, status')
            .in('student_id', stuIds);
          if (mounted) setAttendanceRows(attData || []);
        } else {
          if (mounted) setAttendanceRows([]);
        }
      } catch (err) {
        console.error('Error loading dashboard data:', err);
      }
    }
    loadDashboardData();
    return () => {
      mounted = false;
    };
  }, [activeYearId]);

  const activeStudents = useMemo(
    () => students.filter((s) => s.status === 'active'),
    [students]
  );
  const femaleStudents = useMemo(
    () => activeStudents.filter((s) => s.gender === 'ស្រី').length,
    [activeStudents]
  );
  const femaleStudentPct = activeStudents.length > 0
    ? Math.round((femaleStudents / activeStudents.length) * 100)
    : 0;

  const femaleTeachers = useMemo(
    () => teachers.filter((t) => t.gender === 'ស្រី').length,
    [teachers]
  );
  const femaleTeacherPct = teachers.length > 0
    ? Math.round((femaleTeachers / teachers.length) * 100)
    : 0;

  // Attendance KPI & Trend by weekday
  const { attendanceRate, totalAbsent, attendanceTrend } = useMemo(() => {
    const dayLabels = ['ច័ន្ទ', 'អង្គារ', 'ពុធ', 'ព្រហ', 'សុក្រ', 'សៅរ៍'];
    if (attendanceRows.length === 0) {
      return {
        attendanceRate: 100,
        totalAbsent: 0,
        attendanceTrend: dayLabels.map((day) => ({ day, rate: 100 })),
      };
    }

    const presentCount = attendanceRows.filter((a) => a.status === 'present').length;
    const absentCount = attendanceRows.filter((a) => a.status !== 'present').length;
    const overallRate = Number(((presentCount / attendanceRows.length) * 100).toFixed(1));

    const byDay: Record<number, { total: number; present: number }> = {
      1: { total: 0, present: 0 },
      2: { total: 0, present: 0 },
      3: { total: 0, present: 0 },
      4: { total: 0, present: 0 },
      5: { total: 0, present: 0 },
      6: { total: 0, present: 0 },
    };

    for (const row of attendanceRows) {
      if (!row.date) continue;
      const d = new Date(row.date).getDay();
      if (byDay[d]) {
        byDay[d].total += 1;
        if (row.status === 'present') byDay[d].present += 1;
      }
    }

    const trend = dayLabels.map((day, idx) => {
      const bucket = byDay[idx + 1];
      const rate = bucket && bucket.total > 0
        ? Number(((bucket.present / bucket.total) * 100).toFixed(1))
        : overallRate;
      return { day, rate };
    });

    return {
      attendanceRate: overallRate,
      totalAbsent: absentCount,
      attendanceTrend: trend,
    };
  }, [attendanceRows]);

  // Subject Performance Chart
  const subjectPerformance = useMemo(() => {
    const classGradeMap = new Map<string, number>();
    classes.forEach((c) => classGradeMap.set(c.id, c.grade_level));
    const studentGradeMap = new Map<string, number>();
    students.forEach((s) => studentGradeMap.set(s.id, (s.class_id && classGradeMap.get(s.class_id)) || 7));

    return subjects.slice(0, 8).map((subj) => {
      const subjScores = scores.filter((sc) => sc.subject_id === subj.id);
      if (subjScores.length === 0) {
        return { subject: subj.name, avg: 0 };
      }
      let sumPct = 0;
      for (const sc of subjScores) {
        const g = studentGradeMap.get(sc.student_id) || 7;
        const max = g === 7 ? subj.maxG7 : g === 8 ? subj.maxG8 : subj.maxG9;
        const pct = max > 0 ? (Number(sc.score_value) / max) * 100 : 0;
        sumPct += pct;
      }
      return {
        subject: subj.name,
        avg: Number((sumPct / subjScores.length).toFixed(1)),
      };
    });
  }, [subjects, scores, classes, students]);

  const stats = [
    {
      title: 'សិស្សកំពុងរៀន',
      value: toKhmerNum(activeStudents.length),
      subtext: `សិស្សស្រី ${toKhmerNum(femaleStudents)} នាក់ (${toKhmerNum(femaleStudentPct)}%)`,
      icon: GraduationCap,
      color: 'text-blue-600 bg-blue-50',
    },
    {
      title: 'គ្រូបង្រៀនសរុប',
      value: toKhmerNum(teachers.length),
      subtext: `គ្រូស្រី ${toKhmerNum(femaleTeachers)} នាក់ (${toKhmerNum(femaleTeacherPct)}%)`,
      icon: Users,
      color: 'text-emerald-600 bg-emerald-50',
    },
    {
      title: 'ថ្នាក់រៀនសកម្ម',
      value: toKhmerNum(classes.length),
      subtext: 'កម្រិតទី ៧ ដល់ ទី ៩',
      icon: School,
      color: 'text-indigo-600 bg-indigo-50',
    },
    {
      title: 'អត្រាវត្តមានសរុប',
      value: `${toKhmerNum(attendanceRate)}%`,
      subtext: `អវត្តមានសរុប ${toKhmerNum(totalAbsent)} កំណត់ត្រា`,
      icon: UserCheck,
      color: 'text-amber-600 bg-amber-50',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Welcome Hero Banner */}
      <div className="bg-gradient-to-r from-blue-700 via-indigo-700 to-indigo-800 rounded-3xl p-6 sm:p-8 text-white shadow-lg relative overflow-hidden">
        <div className="absolute right-0 top-0 translate-x-10 -translate-y-10 w-64 h-64 bg-white/5 rounded-full blur-2xl pointer-events-none" />
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 relative z-10">
          <div>
            <div className="flex items-center space-x-2 mb-2">
              <span className="text-xs bg-white/20 backdrop-blur-xs px-3 py-0.5 rounded-full font-medium">
                ឆ្នាំសិក្សា {activeYear?.year_name || '២០២៦~២០២៧'}
              </span>
              <span className="text-xs bg-amber-400 text-amber-950 px-2.5 py-0.5 rounded-full font-bold">
                ឆមាសទី ១
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight font-moul">
              សូមស្វាគមន៍, {profile?.full_name_kh || 'អ្នកប្រើប្រាស់'}!
            </h1>
            <p className="text-blue-100 text-xs sm:text-sm mt-1 max-w-xl leading-relaxed">
              ប្រព័ន្ធគ្រប់គ្រងសាលារៀនកម្រិត{getSchoolSettings().school_name_kh} • ទម្ងន់ស្រាល រហ័ស និងគាំទ្រទូរស័ព្ទដៃ ១០០%
            </p>
          </div>

          <div className="flex items-center gap-2">
            <Link
              to="/public"
              target="_blank"
              className="inline-flex items-center justify-center text-xs font-semibold bg-white text-blue-700 hover:bg-blue-50 px-4 py-2.5 rounded-xl shadow-xs transition-colors"
            >
              <span>{km.nav.publicPortal}</span>
              <ArrowRight className="h-3.5 w-3.5 ml-1.5" />
            </Link>
          </div>
        </div>
      </div>

      {/* KPI Stats Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {stats.map((s, idx) => {
          const Icon = s.icon;
          return (
            <Card key={idx} className="border-slate-200 shadow-xs hover:border-blue-300 transition-all">
              <CardContent className="p-4 sm:p-5 flex items-center space-x-3 sm:space-x-4">
                <div className={`p-3 rounded-2xl shrink-0 ${s.color}`}>
                  <Icon className="h-6 w-6" />
                </div>
                <div className="overflow-hidden">
                  <p className="text-xs text-slate-500 font-medium truncate">{s.title}</p>
                  <p className="text-2xl font-bold text-slate-900 leading-tight font-sans mt-0.5">
                    {s.value}
                  </p>
                  <p className="text-[11px] text-slate-400 truncate mt-0.5">{s.subtext}</p>
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* Quick Action Navigation Pills */}
      <Card className="border-slate-200 shadow-xs">
        <CardContent className="p-4">
          <span className="text-xs font-bold text-slate-700 uppercase tracking-wider block mb-3">
            ផ្លូវកាត់ការងារញឹកញាប់
          </span>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 text-xs">
            <Link
              to="/scores"
              className="p-3 rounded-xl bg-blue-50/60 hover:bg-blue-100/70 border border-blue-200 text-blue-800 flex items-center gap-2 font-semibold transition-colors"
            >
              <Award className="h-4 w-4 text-blue-600" />
              <span>បញ្ចូលពិន្ទុ</span>
            </Link>
            <Link
              to="/attendance"
              className="p-3 rounded-xl bg-emerald-50/60 hover:bg-emerald-100/70 border border-emerald-200 text-emerald-800 flex items-center gap-2 font-semibold transition-colors"
            >
              <UserCheck className="h-4 w-4 text-emerald-600" />
              <span>កត់ត្រាវត្តមាន</span>
            </Link>
            {(canManageAcademics || isHomeroomTeacher) && (
              <Link
                to="/students"
                className="p-3 rounded-xl bg-indigo-50/60 hover:bg-indigo-100/70 border border-indigo-200 text-indigo-800 flex items-center gap-2 font-semibold transition-colors"
              >
                <GraduationCap className="h-4 w-4 text-indigo-600" />
                <span>បញ្ជីឈ្មោះសិស្ស</span>
              </Link>
            )}
            {(canManageAcademics || isHomeroomTeacher) && (
              <Link
                to="/cleaning-roster"
                className="p-3 rounded-xl bg-cyan-50/60 hover:bg-cyan-100/70 border border-cyan-200 text-cyan-800 flex items-center gap-2 font-semibold transition-colors"
              >
                <Sparkles className="h-4 w-4 text-cyan-600" />
                <span>វេនសម្អាតថ្នាក់</span>
              </Link>
            )}
            <Link
              to="/timetable"
              className="p-3 rounded-xl bg-amber-50/60 hover:bg-amber-100/70 border border-amber-200 text-amber-900 flex items-center gap-2 font-semibold transition-colors"
            >
              <Calendar className="h-4 w-4 text-amber-600" />
              <span>កាលវិភាគ</span>
            </Link>
            {(canManageAcademics || isHomeroomTeacher) && (
              <Link
                to="/reports"
                className="p-3 rounded-xl bg-purple-50/60 hover:bg-purple-100/70 border border-purple-200 text-purple-800 flex items-center gap-2 font-semibold transition-colors"
              >
                <FileText className="h-4 w-4 text-purple-600" />
                <span>របាយការណ៍</span>
              </Link>
            )}
            {canManageAcademics && (
              <Link
                to="/teachers"
                className="p-3 rounded-xl bg-teal-50/60 hover:bg-teal-100/70 border border-teal-200 text-teal-800 flex items-center gap-2 font-semibold transition-colors"
              >
                <Users className="h-4 w-4 text-teal-600" />
                <span>គ្រូបង្រៀន</span>
              </Link>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Automation Widgets: Score Completion Tracker & Early Warning System */}
      <DashboardAutomationWidgets
        classes={classes}
        students={students}
        subjects={subjects}
        termMonths={termMonths}
        scores={scores}
        attendanceRows={attendanceRows}
        canManageAcademics={canManageAcademics}
        isHomeroomTeacher={isHomeroomTeacher}
        homeroomClassIds={homeroomClassIds}
      />

      {/* Visual Analytics Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Attendance Trend Chart */}
        <Card className="border-slate-200 shadow-xs">
          <CardHeader className="border-b border-slate-100 pb-3">
            <CardTitle className="text-sm font-bold flex items-center justify-between">
              <span className="flex items-center gap-2">
                <TrendingUp className="h-4 w-4 text-emerald-600" />
                និន្នាការវត្តមានសិស្សប្រចាំសប្តាហ៍ (%)
              </span>
              <Badge variant="success" className="text-[10px]">
                មធ្យម {toKhmerNum(attendanceRate)}%
              </Badge>
            </CardTitle>
          </CardHeader>
          <CardContent className="h-64 p-4">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={attendanceTrend}>
                <defs>
                  <linearGradient id="attGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#10B981" stopOpacity={0.4} />
                    <stop offset="95%" stopColor="#10B981" stopOpacity={0.0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" />
                <XAxis dataKey="day" tick={{ fontSize: 11 }} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Area
                  type="monotone"
                  dataKey="rate"
                  stroke="#10B981"
                  strokeWidth={2.5}
                  fillOpacity={1}
                  fill="url(#attGrad)"
                  name="អត្រាវត្តមាន %"
                />
              </AreaChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        {/* Subject Performance Bar Chart */}
        <Card className="border-slate-200 shadow-xs">
          <CardHeader className="border-b border-slate-100 pb-3">
            <CardTitle className="text-sm font-bold flex items-center justify-between">
              <span className="flex items-center gap-2">
                <BookOpen className="h-4 w-4 text-blue-600" />
                មធ្យមភាគពិន្ទុតាមមុខវិជ្ជា ({activeYear?.year_name || ''})
              </span>
              <Badge variant="outline" className="text-[10px] text-blue-700 border-blue-200">
                ពិន្ទុគិតជា %
              </Badge>
            </CardTitle>
          </CardHeader>
          <CardContent className="h-64 p-4">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={subjectPerformance}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" />
                <XAxis dataKey="subject" tick={{ fontSize: 11 }} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar
                  dataKey="avg"
                  fill="#2563EB"
                  radius={[6, 6, 0, 0]}
                  name="មធ្យមភាគ %"
                />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
