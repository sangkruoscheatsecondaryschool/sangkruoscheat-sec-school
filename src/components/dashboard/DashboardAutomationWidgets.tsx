import { useMemo, useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { ClassItem } from '@/services/classesService';
import { StudentWithClass } from '@/services/studentsService';
import { SubjectItem } from '@/services/subjectsService';
import { ScoreItem, TermMonthItem } from '@/services/scoresService';
import { toKhmerNum } from '@/lib/khmerNumerals';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Select } from '@/components/ui/select';
import {
  CheckCircle2,
  AlertTriangle,
  ClipboardCheck,
  ArrowRight,
  Phone,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';

interface DashboardAutomationWidgetsProps {
  classes: ClassItem[];
  students: StudentWithClass[];
  subjects: SubjectItem[];
  termMonths: TermMonthItem[];
  scores: ScoreItem[];
  attendanceRows: { student_id: string; date: string; status: string }[];
  canManageAcademics: boolean;
  isHomeroomTeacher: boolean;
  homeroomClassIds: string[];
}

interface ClassScoreProgress {
  classItem: ClassItem;
  studentCount: number;
  completedCells: number;
  totalCells: number;
  pct: number;
  incompleteSubjects: { name: string; scored: number; total: number }[];
}

interface EarlyWarningStudent {
  student: StudentWithClass;
  className: string;
  unexcusedCount: number;
  excusedCount: number;
  avg50: number | null;
  reasons: string[];
  severity: 'high' | 'medium';
}

export function DashboardAutomationWidgets({
  classes,
  students,
  subjects,
  termMonths,
  scores,
  attendanceRows,
  canManageAcademics,
  isHomeroomTeacher,
  homeroomClassIds,
}: DashboardAutomationWidgetsProps) {
  const isScopedToHomeroom = isHomeroomTeacher && !canManageAcademics;

  // Scope classes & students to homeroom for homeroom teachers
  const visibleClasses = useMemo(() => {
    if (canManageAcademics) return classes;
    if (isHomeroomTeacher) {
      const set = new Set(homeroomClassIds);
      return classes.filter((c) => set.has(c.id));
    }
    return [];
  }, [classes, canManageAcademics, isHomeroomTeacher, homeroomClassIds]);

  const visibleStudents = useMemo(() => {
    const classIds = new Set(visibleClasses.map((c) => c.id));
    return students.filter((s) => s.status === 'active' && s.class_id && classIds.has(s.class_id));
  }, [students, visibleClasses]);

  // Pick default month: latest termMonth that has any score, otherwise first termMonth
  const [selectedMonthId, setSelectedMonthId] = useState<string>('');
  const [expandedClassId, setExpandedClassId] = useState<string | null>(null);
  const [warningClassFilter, setWarningClassFilter] = useState<string>('all');

  useEffect(() => {
    if (termMonths.length === 0) {
      setSelectedMonthId('');
      return;
    }
    if (selectedMonthId && termMonths.some((m) => m.id === selectedMonthId)) return;

    const monthsWithScores = new Set(scores.map((sc) => sc.term_month_id));
    const latestScored = [...termMonths].reverse().find((m) => monthsWithScores.has(m.id));
    setSelectedMonthId(latestScored?.id || termMonths[0].id);
  }, [termMonths, scores, selectedMonthId]);

  // 1. Score Completion Tracker per Class
  const scoreProgressList = useMemo<ClassScoreProgress[]>(() => {
    if (!selectedMonthId || visibleClasses.length === 0 || subjects.length === 0) return [];

    const monthScores = scores.filter(
      (sc) => sc.term_month_id === selectedMonthId && sc.score_value !== null && sc.score_value !== undefined
    );
    const scoredPairs = new Set(monthScores.map((sc) => `${sc.student_id}::${sc.subject_id}`));

    return visibleClasses.map((cls) => {
      const clsStudents = visibleStudents.filter((s) => s.class_id === cls.id);
      const stuCount = clsStudents.length;
      const totalCells = stuCount * subjects.length;

      if (totalCells === 0) {
        return {
          classItem: cls,
          studentCount: stuCount,
          completedCells: 0,
          totalCells: 0,
          pct: 0,
          incompleteSubjects: [],
        };
      }

      let completedCells = 0;
      const incompleteSubjects: { name: string; scored: number; total: number }[] = [];

      for (const subj of subjects) {
        let subjScored = 0;
        for (const stu of clsStudents) {
          if (scoredPairs.has(`${stu.id}::${subj.id}`)) {
            subjScored += 1;
          }
        }
        completedCells += subjScored;
        if (subjScored < stuCount) {
          incompleteSubjects.push({
            name: subj.name,
            scored: subjScored,
            total: stuCount,
          });
        }
      }

      const pct = Math.round((completedCells / totalCells) * 100);
      return {
        classItem: cls,
        studentCount: stuCount,
        completedCells,
        totalCells,
        pct,
        incompleteSubjects,
      };
    });
  }, [selectedMonthId, visibleClasses, visibleStudents, subjects, scores]);

  // 2. Early Warning System (Attendance + Score Risk)
  const earlyWarnings = useMemo<EarlyWarningStudent[]>(() => {
    if (visibleStudents.length === 0) return [];

    const classMap = new Map<string, ClassItem>();
    visibleClasses.forEach((c) => classMap.set(c.id, c));

    const subjectMap = new Map<string, SubjectItem>();
    subjects.forEach((s) => {
      if (s.id) subjectMap.set(s.id, s);
    });

    // Group attendance by student
    const attByStudent = new Map<string, { unexcused: number; excused: number }>();
    for (const row of attendanceRows) {
      if (row.status === 'present') continue;
      const cur = attByStudent.get(row.student_id) || { unexcused: 0, excused: 0 };
      if (row.status === 'absent_excused' || row.status === 'excused') {
        cur.excused += 1;
      } else {
        cur.unexcused += 1;
      }
      attByStudent.set(row.student_id, cur);
    }

    // Compute student average on scale of 50 for the selected month (or all scores if none)
    const targetScores = selectedMonthId
      ? scores.filter((sc) => sc.term_month_id === selectedMonthId)
      : scores;

    const scoresByStudent = new Map<string, ScoreItem[]>();
    for (const sc of targetScores) {
      if (sc.score_value === null || sc.score_value === undefined) continue;
      const arr = scoresByStudent.get(sc.student_id) || [];
      arr.push(sc);
      scoresByStudent.set(sc.student_id, arr);
    }

    const list: EarlyWarningStudent[] = [];

    for (const stu of visibleStudents) {
      const cls = stu.class_id ? classMap.get(stu.class_id) : undefined;
      const gradeLevel = cls?.grade_level || 7;
      const att = attByStudent.get(stu.id) || { unexcused: 0, excused: 0 };
      const stuScores = scoresByStudent.get(stu.id) || [];

      let avg50: number | null = null;
      if (stuScores.length > 0) {
        let totalEarned = 0;
        let totalMax = 0;
        for (const sc of stuScores) {
          const subj = subjectMap.get(sc.subject_id);
          const maxScore = subj
            ? gradeLevel === 7
              ? subj.maxG7
              : gradeLevel === 8
              ? subj.maxG8
              : subj.maxG9
            : 100;
          totalEarned += Number(sc.score_value) || 0;
          totalMax += maxScore || 100;
        }
        if (totalMax > 0) {
          avg50 = Number(((totalEarned / totalMax) * 50).toFixed(2));
        }
      }

      const reasons: string[] = [];
      const hasAttRisk = att.unexcused >= 3 || att.unexcused + att.excused >= 6;
      const hasScoreRisk = avg50 !== null && avg50 < 25;

      if (att.unexcused >= 3) {
        reasons.push(`អវត្តមានឥតច្បាប់ ${toKhmerNum(att.unexcused)} ដង`);
      } else if (att.unexcused + att.excused >= 6) {
        reasons.push(`អវត្តមានសរុប ${toKhmerNum(att.unexcused + att.excused)} ដង`);
      }

      if (hasScoreRisk && avg50 !== null) {
        reasons.push(`មធ្យមភាគ ${avg50.toFixed(1)}/៥០ (< ២៥)`);
      }

      if (reasons.length > 0) {
        const severity: 'high' | 'medium' =
          (hasAttRisk && hasScoreRisk) || att.unexcused >= 5 || (avg50 !== null && avg50 < 20)
            ? 'high'
            : 'medium';

        list.push({
          student: stu,
          className: cls?.class_name || stu.class_name || '',
          unexcusedCount: att.unexcused,
          excusedCount: att.excused,
          avg50,
          reasons,
          severity,
        });
      }
    }

    return list.sort((a, b) => {
      if (a.severity !== b.severity) return a.severity === 'high' ? -1 : 1;
      return b.unexcusedCount - a.unexcusedCount;
    });
  }, [visibleStudents, visibleClasses, subjects, attendanceRows, scores, selectedMonthId]);

  const filteredWarnings = useMemo(() => {
    if (warningClassFilter === 'all') return earlyWarnings;
    return earlyWarnings.filter((w) => w.student.class_id === warningClassFilter);
  }, [earlyWarnings, warningClassFilter]);

  if (!canManageAcademics && !isHomeroomTeacher) {
    return null;
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      {/* 1. Score Completion Tracker */}
      <Card className="border-slate-200 shadow-xs flex flex-col">
        <CardHeader className="border-b border-slate-100 pb-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <CardTitle className="text-sm font-bold flex items-center gap-2">
              <ClipboardCheck className="h-4 w-4 text-blue-600 shrink-0" />
              <span>តាមដានវឌ្ឍនភាពបញ្ចូលពិន្ទុ</span>
            </CardTitle>
            {termMonths.length > 0 && (
              <div className="w-full sm:w-44">
                <Select
                  value={selectedMonthId}
                  onChange={(e) => setSelectedMonthId(e.target.value)}
                  className="h-8 text-xs"
                  searchPlaceholder="ស្វែងរកខែ..."
                >
                  {termMonths.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.month_name_kh}
                    </option>
                  ))}
                </Select>
              </div>
            )}
          </div>
        </CardHeader>

        <CardContent className="p-4 space-y-3 flex-1">
          {scoreProgressList.length === 0 ? (
            <p className="text-xs text-slate-400 text-center py-6">
              មិនទាន់មានទិន្នន័យថ្នាក់រៀន ឬខែសិក្សាសម្រាប់តាមដានទេ
            </p>
          ) : (
            <div className="space-y-2.5 max-h-80 overflow-y-auto pr-1">
              {scoreProgressList.map((item) => {
                const isComplete = item.pct >= 100 && item.totalCells > 0;
                const isExpanded = expandedClassId === item.classItem.id;

                return (
                  <div
                    key={item.classItem.id}
                    className="rounded-xl border border-slate-200 p-3 bg-slate-50/50 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="text-xs font-bold text-slate-900">
                          ថ្នាក់ {item.classItem.class_name}
                        </span>
                        <span className="text-[11px] text-slate-500 truncate">
                          ({toKhmerNum(item.studentCount)} នាក់)
                        </span>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <Badge
                          className={`text-[10px] font-bold ${
                            isComplete
                              ? 'bg-emerald-100 text-emerald-800 border-emerald-200'
                              : item.pct >= 60
                              ? 'bg-blue-100 text-blue-800 border-blue-200'
                              : 'bg-amber-100 text-amber-800 border-amber-200'
                          }`}
                        >
                          {toKhmerNum(item.pct)}%
                        </Badge>
                        {item.incompleteSubjects.length > 0 && (
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedClassId(isExpanded ? null : item.classItem.id)
                            }
                            className="text-[11px] text-blue-700 hover:underline flex items-center gap-0.5 cursor-pointer"
                          >
                            <span>ខ្វះ {toKhmerNum(item.incompleteSubjects.length)}</span>
                            {isExpanded ? (
                              <ChevronUp className="h-3.5 w-3.5" />
                            ) : (
                              <ChevronDown className="h-3.5 w-3.5" />
                            )}
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Progress bar */}
                    <div className="w-full h-2 rounded-full bg-slate-200 overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all ${
                          isComplete
                            ? 'bg-emerald-500'
                            : item.pct >= 60
                            ? 'bg-blue-600'
                            : 'bg-amber-500'
                        }`}
                        style={{ width: `${Math.min(100, item.pct)}%` }}
                      />
                    </div>

                    {/* Incomplete subjects detail */}
                    {isExpanded && item.incompleteSubjects.length > 0 && (
                      <div className="pt-1.5 border-t border-slate-200/80 space-y-1.5">
                        <p className="text-[11px] font-semibold text-slate-600">
                          មុខវិជ្ជាដែលមិនទាន់បញ្ចូលគ្រប់៖
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                          {item.incompleteSubjects.map((sub) => (
                            <span
                              key={sub.name}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white border border-amber-200 text-[11px] text-amber-900"
                            >
                              {sub.name}: {toKhmerNum(sub.scored)}/{toKhmerNum(sub.total)}
                            </span>
                          ))}
                        </div>
                        <Link
                          to="/scores"
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-700 hover:underline pt-0.5"
                        >
                          <span>ទៅបញ្ចូលពិន្ទុឥឡូវ</span>
                          <ArrowRight className="h-3 w-3" />
                        </Link>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* 2. Early Warning System */}
      <Card className="border-slate-200 shadow-xs flex flex-col">
        <CardHeader className="border-b border-slate-100 pb-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <CardTitle className="text-sm font-bold flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-rose-600 shrink-0" />
              <span>ព្រមានជាមុន៖ សិស្សត្រូវតាមដាន</span>
              <Badge
                className={`text-[10px] ${
                  filteredWarnings.length > 0
                    ? 'bg-rose-100 text-rose-800 border-rose-200'
                    : 'bg-emerald-100 text-emerald-800 border-emerald-200'
                }`}
              >
                {toKhmerNum(filteredWarnings.length)} នាក់
              </Badge>
            </CardTitle>

            {!isScopedToHomeroom && visibleClasses.length > 1 && (
              <div className="w-full sm:w-40">
                <Select
                  value={warningClassFilter}
                  onChange={(e) => setWarningClassFilter(e.target.value)}
                  className="h-8 text-xs"
                  searchPlaceholder="ស្វែងរកថ្នាក់..."
                >
                  <option value="all">គ្រប់ថ្នាក់ទាំងអស់</option>
                  {visibleClasses.map((c) => (
                    <option key={c.id} value={c.id}>
                      ថ្នាក់ {c.class_name}
                    </option>
                  ))}
                </Select>
              </div>
            )}
          </div>
        </CardHeader>

        <CardContent className="p-4 flex-1">
          {filteredWarnings.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-8 text-center space-y-1.5">
              <CheckCircle2 className="h-8 w-8 text-emerald-500" />
              <p className="text-xs font-semibold text-slate-700">
                មិនមានសិស្សស្ថិតក្នុងកម្រិតព្រមានទេ!
              </p>
              <p className="text-[11px] text-slate-400">
                (លក្ខខណ្ឌព្រមាន៖ អវត្តមានឥតច្បាប់ ≥ ៣ ដង ឬមធ្យមភាគ &lt; ២៥/៥០)
              </p>
            </div>
          ) : (
            <div className="space-y-2.5 max-h-80 overflow-y-auto pr-1">
              {filteredWarnings.map((w) => (
                <div
                  key={w.student.id}
                  className={`rounded-xl border p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${
                    w.severity === 'high'
                      ? 'border-rose-200 bg-rose-50/50'
                      : 'border-amber-200 bg-amber-50/40'
                  }`}
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-bold text-slate-900">
                        {w.student.name_kh}
                      </span>
                      <Badge variant="outline" className="bg-white text-[10px]">
                        ថ្នាក់ {w.className}
                      </Badge>
                      <Badge
                        className={`text-[10px] ${
                          w.severity === 'high'
                            ? 'bg-rose-600 text-white'
                            : 'bg-amber-500 text-white'
                        }`}
                      >
                        {w.severity === 'high' ? 'ហានិភ័យខ្ពស់' : 'ត្រូវតាមដាន'}
                      </Badge>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {w.reasons.map((r, idx) => (
                        <span
                          key={idx}
                          className="text-[11px] font-medium text-slate-700 bg-white/90 border border-slate-200 px-2 py-0.5 rounded-md"
                        >
                          {r}
                        </span>
                      ))}
                    </div>
                  </div>

                  {w.student.contact_number && (
                    <a
                      href={`tel:${w.student.contact_number}`}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 text-[11px] font-semibold text-blue-700 hover:bg-blue-50 shrink-0 self-start sm:self-center"
                    >
                      <Phone className="h-3.5 w-3.5" />
                      <span>{w.student.contact_number}</span>
                    </a>
                  )}
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
