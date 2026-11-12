import { useState, useEffect, useMemo } from 'react';
import { km } from '@/locales/km';
import { toKhmerNum } from '@/lib/khmerNumerals';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Select } from '@/components/ui/select';
import { useAcademicYear } from '@/hooks/useAcademicYear';
import { fetchClasses, ClassItem } from '@/services/classesService';
import { fetchStudents, StudentWithClass } from '@/services/studentsService';
import { fetchSubjects, SubjectItem } from '@/services/subjectsService';
import { fetchTermMonths, fetchAllScoresForStudents, TermMonthItem, ScoreItem } from '@/services/scoresService';
import { supabase, isSupabaseConfigured } from '@/lib/supabase';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Legend,
  AreaChart,
  Area,
} from 'recharts';
import {
  Users,
  Award,
  TrendingUp,
  GraduationCap,
  PieChart as PieIcon,
  BarChart3,
  RefreshCw,
} from 'lucide-react';

interface AttendanceRow {
  student_id: string;
  date: string;
  status: 'present' | 'absent_permission' | 'absent_no_permission';
}

export function StatisticsPage() {
  const { activeYearId, allYears } = useAcademicYear();
  const [selectedYearId, setSelectedYearId] = useState<string>(activeYearId);
  const [selectedTerm, setSelectedTerm] = useState<'term1' | 'term2' | 'all'>('all');
  const [loading, setLoading] = useState(true);

  const [classes, setClasses] = useState<ClassItem[]>([]);
  const [students, setStudents] = useState<StudentWithClass[]>([]);
  const [subjects, setSubjects] = useState<SubjectItem[]>([]);
  const [termMonths, setTermMonths] = useState<TermMonthItem[]>([]);
  const [scores, setScores] = useState<ScoreItem[]>([]);
  const [attendanceRows, setAttendanceRows] = useState<AttendanceRow[]>([]);

  // Sync selectedYearId when global activeYearId changes
  useEffect(() => {
    if (activeYearId) {
      setSelectedYearId(activeYearId);
    }
  }, [activeYearId]);

  useEffect(() => {
    if (!selectedYearId) return;
    let cancelled = false;

    async function loadStatsData() {
      setLoading(true);
      try {
        const [clsList, stuList, subjList, tmList] = await Promise.all([
          fetchClasses(selectedYearId),
          fetchStudents(undefined, selectedYearId),
          fetchSubjects(),
          fetchTermMonths(selectedYearId),
        ]);

        if (cancelled) return;

        // Filter students belonging strictly to classes in this academic year
        const classIds = new Set(clsList.map((c) => c.id));
        const yearStudents = stuList.filter((s) => s.class_id && classIds.has(s.class_id));
        const studentIds = yearStudents.map((s) => s.id);
        const tmIds = tmList.map((tm) => tm.id);

        let allScores: ScoreItem[] = [];
        let allAtt: AttendanceRow[] = [];

        if (studentIds.length > 0) {
          const [scData, attRes] = await Promise.all([
            fetchAllScoresForStudents(studentIds, tmIds.length > 0 ? tmIds : undefined),
            isSupabaseConfigured
              ? supabase
                  .from('attendance')
                  .select('student_id, date, status')
                  .in('student_id', studentIds)
              : Promise.resolve({ data: [], error: null }),
          ]);
          allScores = scData;
          allAtt = (attRes.data as AttendanceRow[]) || [];
        }

        if (cancelled) return;
        setClasses(clsList);
        setStudents(yearStudents);
        setSubjects(subjList.filter((s) => s.active !== false));
        setTermMonths(tmList);
        setScores(allScores);
        setAttendanceRows(allAtt);
      } catch (err) {
        console.error('Error loading statistics data:', err);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    loadStatsData();
    return () => {
      cancelled = true;
    };
  }, [selectedYearId]);

  // Filter termMonths by selectedTerm
  const filteredTermMonths = useMemo(() => {
    if (selectedTerm === 'term1') {
      return termMonths.filter((tm) => tm.term_number === 1);
    }
    if (selectedTerm === 'term2') {
      return termMonths.filter((tm) => tm.term_number === 2);
    }
    return termMonths;
  }, [termMonths, selectedTerm]);

  const filteredTermMonthIds = useMemo(
    () => new Set(filteredTermMonths.map((tm) => tm.id)),
    [filteredTermMonths]
  );

  // Filter scores by selectedTerm
  const filteredScores = useMemo(
    () => scores.filter((sc) => filteredTermMonthIds.has(sc.term_month_id)),
    [scores, filteredTermMonthIds]
  );

  // Helper to get max score for a subject & grade level
  const getSubjectMaxScore = (subj: SubjectItem | undefined, gradeLevel: number): number => {
    if (!subj) return 100;
    if (gradeLevel === 8) return subj.maxG8 || 100;
    if (gradeLevel === 9) return subj.maxG9 || 100;
    return subj.maxG7 || 100;
  };

  const classMap = useMemo(() => {
    const map = new Map<string, ClassItem>();
    classes.forEach((c) => map.set(c.id, c));
    return map;
  }, [classes]);

  const subjectMap = useMemo(() => {
    const map = new Map<string, SubjectItem>();
    subjects.forEach((s) => {
      if (s.id) map.set(s.id, s);
    });
    return map;
  }, [subjects]);

  // 1. Gender Counts
  const totalStudents = students.length;
  const femaleStudents = students.filter((s) => s.gender === 'ស្រី' || s.gender === 'F' || s.gender === 'female').length;
  const maleStudents = totalStudents - femaleStudents;
  const femalePercent = totalStudents > 0 ? Math.round((femaleStudents / totalStudents) * 1000) / 10 : 0;

  const genderData = useMemo(
    () => [
      { name: 'សិស្សស្រី', value: femaleStudents, color: '#EC4899' },
      { name: 'សិស្សប្រុស', value: maleStudents, color: '#2563EB' },
    ],
    [femaleStudents, maleStudents]
  );

  // 2. Student Overall Percentages & Grade Distribution
  const { passRate, gradeDistributionData } = useMemo(() => {
    let countA = 0;
    let countBC = 0;
    let countDE = 0;
    let countF = 0;
    let evaluatedStudents = 0;
    let passedStudents = 0;

    students.forEach((stu) => {
      const stuScores = filteredScores.filter((sc) => sc.student_id === stu.id);
      if (stuScores.length === 0) return;

      const cls = stu.class_id ? classMap.get(stu.class_id) : undefined;
      const gradeLevel = cls?.grade_level || 7;

      let sumRaw = 0;
      let sumMax = 0;
      stuScores.forEach((sc) => {
        const subj = subjectMap.get(sc.subject_id);
        const max = getSubjectMaxScore(subj, gradeLevel);
        sumRaw += Number(sc.score_value) || 0;
        sumMax += max;
      });

      if (sumMax > 0) {
        evaluatedStudents++;
        const pct = (sumRaw / sumMax) * 100;
        if (pct >= 50) passedStudents++;

        if (pct >= 80) {
          countA++;
        } else if (pct >= 65) {
          countBC++;
        } else if (pct >= 50) {
          countDE++;
        } else {
          countF++;
        }
      }
    });

    const rate =
      evaluatedStudents > 0
        ? Math.round((passedStudents / evaluatedStudents) * 1000) / 10
        : 0;

    return {
      passRate: rate,
      gradeDistributionData: [
        { grade: 'និទ្ទេស ល្អ (A)', count: countA, color: '#10B981' },
        { grade: 'និទ្ទេស ល្អបង្គួរ (B/C)', count: countBC, color: '#3B82F6' },
        { grade: 'និទ្ទេស មធ្យម (D/E)', count: countDE, color: '#F59E0B' },
        { grade: 'ធ្លាក់ (F)', count: countF, color: '#EF4444' },
      ],
    };
  }, [students, filteredScores, classMap, subjectMap]);

  // 3. Enrollment Per Class
  const enrollmentPerClass = useMemo(() => {
    return classes.map((cls) => {
      const clsStudents = students.filter((s) => s.class_id === cls.id);
      const girls = clsStudents.filter((s) => s.gender === 'ស្រី' || s.gender === 'F' || s.gender === 'female').length;
      const boys = clsStudents.length - girls;
      return {
        name: cls.class_name,
        boys,
        girls,
        total: clsStudents.length,
      };
    });
  }, [classes, students]);

  // 4. Overall Attendance Rate & Monthly Attendance Trend
  const { overallAttendanceRate, monthlyAttendanceTrend } = useMemo(() => {
    const allowedMonths = new Set(filteredTermMonths.map((tm) => tm.month_number));
    const filteredAtt = attendanceRows.filter((r) => {
      const m = parseInt(r.date.split('-')[1], 10);
      return allowedMonths.size === 0 || allowedMonths.has(m);
    });

    const totalRec = filteredAtt.length;
    const presentRec = filteredAtt.filter((r) => r.status === 'present').length;
    const overallRate =
      totalRec > 0 ? Math.round((presentRec / totalRec) * 1000) / 10 : 0;

    // Group by unique month_number in filteredTermMonths (excluding duplicate exam month numbers)
    const uniqueMonths: { monthNumber: number; label: string }[] = [];
    const seenM = new Set<number>();
    filteredTermMonths.forEach((tm) => {
      if (!seenM.has(tm.month_number)) {
        seenM.add(tm.month_number);
        uniqueMonths.push({
          monthNumber: tm.month_number,
          label: tm.month_name_kh.replace(/^ខែ/, ''),
        });
      }
    });

    const trend = uniqueMonths.map((um) => {
      const mRows = attendanceRows.filter(
        (r) => parseInt(r.date.split('-')[1], 10) === um.monthNumber
      );
      const pCount = mRows.filter((r) => r.status === 'present').length;
      const rate = mRows.length > 0 ? Math.round((pCount / mRows.length) * 1000) / 10 : 0;
      return {
        month: um.label,
        rate,
      };
    });

    return {
      overallAttendanceRate: overallRate,
      monthlyAttendanceTrend: trend,
    };
  }, [attendanceRows, filteredTermMonths]);

  // 5. Subject Pass Rates
  const subjectPassRates = useMemo(() => {
    const studentGradeMap = new Map<string, number>();
    students.forEach((s) => {
      const cls = s.class_id ? classMap.get(s.class_id) : undefined;
      studentGradeMap.set(s.id, cls?.grade_level || 7);
    });

    return subjects
      .map((subj) => {
        if (!subj.id) return null;
        const subjScores = filteredScores.filter((sc) => sc.subject_id === subj.id);
        if (subjScores.length === 0) {
          return {
            subject: subj.name,
            passRate: 0,
            count: 0,
          };
        }
        let passed = 0;
        subjScores.forEach((sc) => {
          const gLevel = studentGradeMap.get(sc.student_id) || 7;
          const max = getSubjectMaxScore(subj, gLevel);
          if (sc.score_value >= max * 0.5) {
            passed++;
          }
        });
        return {
          subject: subj.name,
          passRate: Math.round((passed / subjScores.length) * 100),
          count: subjScores.length,
        };
      })
      .filter((item): item is { subject: string; passRate: number; count: number } => item !== null)
      .slice(0, 12);
  }, [subjects, filteredScores, students, classMap]);

  return (
    <div className="space-y-6">
      {/* Header & Filter */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight font-moul">
            {km.nav.statistics}
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            មជ្ឈមណ្ឌលស្ថិតិវិភាគទិន្នន័យសាលាផ្ទាល់ពីម៉ាស៊ីនមេ (អត្រាប្រឡងជាប់/ធ្លាក់ សមាមាត្រយេនឌ័រ និងវត្តមាន)
          </p>
        </div>

        <div className="flex items-center gap-2">
          {loading && <RefreshCw className="h-4 w-4 animate-spin text-blue-600 mr-1" />}
          <Select
            value={selectedYearId}
            onChange={(e) => setSelectedYearId(e.target.value)}
            className="text-xs font-sans h-9"
          >
            {allYears.map((y) => (
              <option key={y.id} value={y.id}>
                ឆ្នាំសិក្សា {y.year_name} {y.is_current ? '(សកម្ម)' : ''}
              </option>
            ))}
          </Select>

          <Select
            value={selectedTerm}
            onChange={(e) => setSelectedTerm(e.target.value as 'term1' | 'term2' | 'all')}
            className="text-xs h-9"
          >
            <option value="all">ពេញមួយឆ្នាំ</option>
            <option value="term1">ឆមាសទី ១</option>
            <option value="term2">ឆមាសទី ២</option>
          </Select>
        </div>
      </div>

      {/* Top 4 Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="border-slate-200 shadow-xs">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs text-slate-500 font-medium">សិស្សសរុប</p>
              <p className="text-2xl font-bold font-sans text-slate-900 mt-0.5">
                {toKhmerNum(totalStudents)}{' '}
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
              <p className="text-xs text-slate-500 font-medium">សិស្សស្រី</p>
              <p className="text-2xl font-bold font-sans text-pink-700 mt-0.5">
                {toKhmerNum(femaleStudents)}{' '}
                <span className="text-xs font-normal font-sans text-pink-500">
                  ({toKhmerNum(femalePercent)}%)
                </span>
              </p>
            </div>
            <div className="h-10 w-10 rounded-xl bg-pink-50 text-pink-600 flex items-center justify-center">
              <Users className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="border-slate-200 shadow-xs">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs text-slate-500 font-medium">អត្រាប្រឡងជាប់សរុប</p>
              <p className="text-2xl font-bold font-sans text-emerald-700 mt-0.5">
                {toKhmerNum(passRate)}%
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
              <p className="text-xs text-slate-500 font-medium">មធ្យមភាគវត្តមានទូទៅ</p>
              <p className="text-2xl font-bold font-sans text-indigo-700 mt-0.5">
                {toKhmerNum(overallAttendanceRate)}%
              </p>
            </div>
            <div className="h-10 w-10 rounded-xl bg-indigo-50 text-indigo-700 flex items-center justify-center">
              <TrendingUp className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Row 1 Charts: Gender & Grade Distribution */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Gender Distribution Pie */}
        <Card className="border-slate-200 shadow-xs">
          <CardHeader className="border-b border-slate-100 pb-3">
            <CardTitle className="text-sm font-bold flex items-center gap-2">
              <PieIcon className="h-4 w-4 text-pink-600" />
              សមាមាត្រយេនឌ័រសិស្សទូទាំងសាលា (សរុប {toKhmerNum(totalStudents)} នាក់)
            </CardTitle>
          </CardHeader>
          <CardContent className="h-64 p-4 flex items-center justify-center">
            {totalStudents === 0 ? (
              <p className="text-xs text-slate-400">មិនទាន់មានទិន្នន័យសិស្សក្នុងឆ្នាំសិក្សានេះទេ</p>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={genderData}
                    cx="50%"
                    cy="50%"
                    innerRadius={60}
                    outerRadius={85}
                    paddingAngle={5}
                    dataKey="value"
                    label={({ name, percent }) => `${name} ${(percent * 100).toFixed(1)}%`}
                  >
                    {genderData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip />
                  <Legend />
                </PieChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        {/* Grade Distribution Bar */}
        <Card className="border-slate-200 shadow-xs">
          <CardHeader className="border-b border-slate-100 pb-3">
            <CardTitle className="text-sm font-bold flex items-center gap-2">
              <BarChart3 className="h-4 w-4 text-blue-600" />
              ការបែងចែកនិទ្ទេសសិស្សទូទាំងសាលា (គណនាពីពិន្ទុជាក់ស្ដែង)
            </CardTitle>
          </CardHeader>
          <CardContent className="h-64 p-4">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={gradeDistributionData}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" />
                <XAxis dataKey="grade" tick={{ fontSize: 11 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="count" radius={[6, 6, 0, 0]} name="ចំនួនសិស្ស">
                  {gradeDistributionData.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={entry.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>

      {/* Row 2 Charts: Enrollment per Class & Monthly Attendance */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Class Enrollment Breakdown */}
        <Card className="border-slate-200 shadow-xs">
          <CardHeader className="border-b border-slate-100 pb-3">
            <CardTitle className="text-sm font-bold flex items-center gap-2">
              <GraduationCap className="h-4 w-4 text-indigo-600" />
              ចំនួនសិស្សប្រុស-ស្រីតាមថ្នាក់រៀននីមួយៗ ({toKhmerNum(classes.length)} ថ្នាក់)
            </CardTitle>
          </CardHeader>
          <CardContent className="h-64 p-4 flex items-center justify-center">
            {enrollmentPerClass.length === 0 ? (
              <p className="text-xs text-slate-400">មិនទាន់មានថ្នាក់រៀនក្នុងឆ្នាំសិក្សានេះទេ</p>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={enrollmentPerClass}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" />
                  <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Legend />
                  <Bar dataKey="boys" stackId="a" fill="#3B82F6" name="សិស្សប្រុស" />
                  <Bar dataKey="girls" stackId="a" fill="#EC4899" radius={[6, 6, 0, 0]} name="សិស្សស្រី" />
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        {/* Monthly Attendance Trend */}
        <Card className="border-slate-200 shadow-xs">
          <CardHeader className="border-b border-slate-100 pb-3">
            <CardTitle className="text-sm font-bold flex items-center gap-2">
              <TrendingUp className="h-4 w-4 text-emerald-600" />
              និន្នាការអត្រាវត្តមានសិស្សប្រចាំខែ (%)
            </CardTitle>
          </CardHeader>
          <CardContent className="h-64 p-4">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={monthlyAttendanceTrend}>
                <defs>
                  <linearGradient id="monthAttGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#10B981" stopOpacity={0.4} />
                    <stop offset="95%" stopColor="#10B981" stopOpacity={0.0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" />
                <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Area
                  type="monotone"
                  dataKey="rate"
                  stroke="#10B981"
                  strokeWidth={2.5}
                  fillOpacity={1}
                  fill="url(#monthAttGrad)"
                  name="អត្រាវត្តមាន %"
                />
              </AreaChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>

      {/* Row 3: Top Subjects Pass Rate */}
      <Card className="border-slate-200 shadow-xs">
        <CardHeader className="border-b border-slate-100 pb-3">
          <CardTitle className="text-sm font-bold flex items-center gap-2">
            <Award className="h-4 w-4 text-amber-600" />
            អត្រាប្រឡងជាប់តាមមុខវិជ្ជា (%)
          </CardTitle>
        </CardHeader>
        <CardContent className="h-72 p-4">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={subjectPassRates} layout="vertical">
              <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#E2E8F0" />
              <XAxis type="number" domain={[0, 100]} tick={{ fontSize: 11 }} />
              <YAxis dataKey="subject" type="category" tick={{ fontSize: 11 }} width={120} />
              <Tooltip />
              <Bar dataKey="passRate" fill="#4F46E5" radius={[0, 6, 6, 0]} name="អត្រាជាប់ %" />
            </BarChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>
    </div>
  );
}
