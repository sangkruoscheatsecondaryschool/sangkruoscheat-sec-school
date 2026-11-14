import { useEffect, useMemo, useState } from 'react';
import { getSchoolSettings } from '@/services/schoolSettingsService';
import { useSchoolSettings } from '@/hooks/useSchoolSettings';
import { toKhmerNum } from '@/lib/khmerNumerals';
import { Button } from '@/components/ui/button';
import { Select } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { ClassItem } from '@/services/classesService';
import { StudentWithClass } from '@/services/studentsService';
import { SubjectItem } from '@/services/subjectsService';
import { TermMonthItem, ScoreItem } from '@/services/scoresService';
import { resolveAddress } from '@/data/cambodianAddresses';
import { batchResolveAddresses } from '@/services/addressService';
import {
  computeGrade9DiplomaCandidates,
  exportGrade9DiplomaCandidatesToExcel,
} from '@/lib/moeysReportsService';
import { Printer, FileSpreadsheet, GraduationCap } from 'lucide-react';

interface Grade9DiplomaCandidatesReportProps {
  classes: ClassItem[];
  students: StudentWithClass[];
  subjects: SubjectItem[];
  termMonths: TermMonthItem[];
  scores: ScoreItem[];
  attendanceRows: { student_id: string; date: string; status: string }[];
  academicYearName: string;
  homeroomOnly?: boolean;
}

export function Grade9DiplomaCandidatesReport({
  classes,
  students,
  subjects,
  termMonths,
  scores,
  attendanceRows,
  academicYearName,
  homeroomOnly = false,
}: Grade9DiplomaCandidatesReportProps) {
  const school = useSchoolSettings();
  const [classIdFilter, setClassIdFilter] = useState<string>('all');
  const [addressMap, setAddressMap] = useState<Record<string, string>>({});

  const grade9Classes = useMemo(
    () => classes.filter((c) => c.grade_level === 9).sort((a, b) => a.class_name.localeCompare(b.class_name)),
    [classes]
  );

  useEffect(() => {
    const g9Ids = new Set(grade9Classes.map((c) => c.id));
    const codes = students
      .filter((s) => s.class_id && g9Ids.has(s.class_id))
      .map((s) => s.place_of_birth_code)
      .filter((c): c is string => Boolean(c));
    if (codes.length > 0) {
      batchResolveAddresses(codes).then(setAddressMap).catch(() => {});
    }
  }, [students, grade9Classes]);

  const candidates = useMemo(() => {
    return computeGrade9DiplomaCandidates({
      classes,
      students,
      subjects,
      termMonths,
      scores,
      attendanceRows,
      classIdFilter,
    });
  }, [classes, students, subjects, termMonths, scores, attendanceRows, classIdFilter]);

  const stats = useMemo(() => {
    const total = candidates.length;
    const female = candidates.filter((c) => c.student.gender === 'ស្រី').length;
    const eligible = candidates.filter((c) => c.isEligible).length;
    const eligibleFemale = candidates.filter((c) => c.isEligible && c.student.gender === 'ស្រី').length;
    return { total, female, eligible, eligibleFemale };
  }, [candidates]);

  const handleExportExcel = async () => {
    await exportGrade9DiplomaCandidatesToExcel({
      ministryLineKh: school.ministry_line_kh || 'ក្រសួងអប់រំ យុវជន និងកីឡា',
      departmentLineKh: school.department_line_kh || 'មន្ទីរអប់រំ យុវជន និងកីឡា',
      schoolNameKh: school.school_name_kh || 'អនុវិទ្យាល័យ',
      academicYearName,
      rows: candidates,
      addressMap,
    });
  };

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-4 rounded-2xl border border-slate-200 shadow-xs no-print">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-xl bg-purple-100 text-purple-800 flex items-center justify-center shrink-0">
            <GraduationCap className="h-5 w-5" />
          </div>
          <div>
            <h3 className="font-bold text-slate-900 text-sm font-moul">
              បញ្ជីរាយនាមបេក្ខជនប្រឡងឌីប្លូម (ថ្នាក់ទី ៩ - ចុងឆ្នាំសិក្សា)
            </h3>
            <p className="text-xs text-slate-500">
              ផ្ទៀងផ្ទាត់មធ្យមភាគប្រចាំឆ្នាំ និងអវត្តមានសិស្សថ្នាក់ទី ៩ មុនបញ្ជូនទៅការិយាល័យប្រឡង
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Select value={classIdFilter} onChange={(e) => setClassIdFilter(e.target.value)} className="w-40 text-xs h-9">
            {!homeroomOnly && <option value="all">គ្រប់ថ្នាក់ទី ៩</option>}
            {grade9Classes.length === 0 ? (
              <option value="all">គ្មានថ្នាក់ទី ៩</option>
            ) : (
              grade9Classes.map((c) => (
                <option key={c.id} value={c.id}>
                  ថ្នាក់ទី {c.class_name}
                </option>
              ))
            )}
          </Select>

          <Button
            variant="outline"
            size="sm"
            onClick={handleExportExcel}
            className="text-xs font-semibold border-emerald-300 text-emerald-700 hover:bg-emerald-50 h-9"
          >
            <FileSpreadsheet className="h-4 w-4 mr-1.5 text-emerald-600" />
            ទាញយក Excel
          </Button>
          <Button
            size="sm"
            onClick={() => window.print()}
            className="text-xs font-semibold bg-blue-700 hover:bg-blue-800 text-white h-9"
          >
            <Printer className="h-4 w-4 mr-1.5" />
            បោះពុម្ព (Print Landscape)
          </Button>
        </div>
      </div>

      {/* Printable Document */}
      <div className="bg-white p-6 sm:p-8 rounded-2xl border border-slate-200 shadow-sm print-card overflow-x-auto">
        <div className="min-w-[920px] print:min-w-0 text-slate-900">
          <div className="text-center space-y-0.5 mb-2">
            <h2 className="font-moul text-sm sm:text-base">ព្រះរាជាណាចក្រកម្ពុជា</h2>
            <h3 className="font-moul text-xs sm:text-sm">ជាតិ សាសនា ព្រះមហាក្សត្រ</h3>
          </div>
          <div className="text-left text-xs font-bold space-y-0.5 mb-3">
            <p>{school.ministry_line_kh || 'ក្រសួងអប់រំ យុវជន និងកីឡា'}</p>
            <p>{school.department_line_kh || 'មន្ទីរអប់រំ យុវជន និងកីឡា'}</p>
            <p>{school.school_name_kh || 'អនុវិទ្យាល័យ'}</p>
          </div>
          <div className="text-center mb-3">
            <h4 className="font-moul text-xs sm:text-sm">
              បញ្ជីរាយនាមបេក្ខជនប្រឡងសញ្ញាបត្រមធ្យមសិក្សាបឋមភូមិ (ឌីប្លូម) ឆ្នាំសិក្សា {toKhmerNum(academicYearName)}
            </h4>
          </div>

          <table className="w-full border-collapse border border-slate-800 text-[11px] text-center">
            <thead>
              <tr className="bg-amber-50 font-bold text-slate-900">
                <th className="border border-slate-800 px-1.5 py-1.5 w-9">ល.រ</th>
                <th className="border border-slate-800 px-2 py-1.5">អត្តលេខ</th>
                <th className="border border-slate-800 px-2 py-1.5 text-left">គោត្តនាម និងនាម</th>
                <th className="border border-slate-800 px-2 py-1.5 text-left">អក្សរឡាតាំង</th>
                <th className="border border-slate-800 px-1.5 py-1.5">ភេទ</th>
                <th className="border border-slate-800 px-2 py-1.5">ថ្ងៃខែឆ្នាំកំណើត</th>
                <th className="border border-slate-800 px-1.5 py-1.5">ថ្នាក់</th>
                <th className="border border-slate-800 px-2 py-1.5 text-left">ទីកន្លែងកំណើត</th>
                <th className="border border-slate-800 px-2 py-1.5 text-left">ឈ្មោះឪពុក / ម្ដាយ</th>
                <th className="border border-slate-800 px-2 py-1.5">មធ្យមភាគ</th>
                <th className="border border-slate-800 px-1.5 py-1.5">អវត្តមាន (អ.ច្បាប់)</th>
                <th className="border border-slate-800 px-2 py-1.5">សិទ្ធិប្រឡង</th>
              </tr>
            </thead>
            <tbody>
              {candidates.length === 0 ? (
                <tr>
                  <td colSpan={12} className="border border-slate-800 py-8 text-slate-400">
                    មិនទាន់មានទិន្នន័យសិស្សថ្នាក់ទី ៩ នៅឡើយទេ
                  </td>
                </tr>
              ) : (
                candidates.map((item, idx) => {
                  const s = item.student;
                  const pob =
                    (s.place_of_birth_code && addressMap[s.place_of_birth_code]) ||
                    resolveAddress(s.place_of_birth_code) ||
                    '-';
                  const parents = [s.father_name, s.mother_name].filter(Boolean).join(' / ') || '-';
                  return (
                    <tr key={s.id} className="hover:bg-slate-50/70">
                      <td className="border border-slate-800 px-1.5 py-1 tabular-nums">{idx + 1}</td>
                      <td className="border border-slate-800 px-2 py-1 font-mono text-[10px]">{s.student_code}</td>
                      <td className="border border-slate-800 px-2 py-1 text-left font-medium whitespace-nowrap">{s.name_kh}</td>
                      <td className="border border-slate-800 px-2 py-1 text-left text-slate-600">{s.name_en || '-'}</td>
                      <td className="border border-slate-800 px-1.5 py-1">{s.gender}</td>
                      <td className="border border-slate-800 px-2 py-1 tabular-nums">{s.dob || '-'}</td>
                      <td className="border border-slate-800 px-1.5 py-1 font-semibold">{s.class_name || '-'}</td>
                      <td className="border border-slate-800 px-2 py-1 text-left text-[10px]">{pob}</td>
                      <td className="border border-slate-800 px-2 py-1 text-left">{parents}</td>
                      <td className="border border-slate-800 px-2 py-1 font-bold text-blue-700 tabular-nums">
                        {item.annualAvg50 !== null ? `${item.annualAvg50.toFixed(2)} (${item.gradeEn})` : '-'}
                      </td>
                      <td
                        className={`border border-slate-800 px-1.5 py-1 tabular-nums ${
                          item.unexcusedAbsences >= 15 ? 'text-rose-700 font-bold' : 'text-slate-700'
                        }`}
                      >
                        {item.unexcusedAbsences}
                      </td>
                      <td className="border border-slate-800 px-2 py-1">
                        {item.isEligible ? (
                          <Badge variant="outline" className="text-[10px] bg-emerald-50 text-emerald-700 border-emerald-300">
                            {item.eligibilityLabel}
                          </Badge>
                        ) : (
                          <Badge variant="outline" className="text-[10px] bg-amber-50 text-amber-800 border-amber-300">
                            {item.eligibilityLabel}
                          </Badge>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>

          <div className="mt-3 text-xs font-medium text-slate-800">
            សរុបបេក្ខជនថ្នាក់ទី ៩៖ <strong>{toKhmerNum(stats.total)}</strong> នាក់ (ស្រី{' '}
            <strong>{toKhmerNum(stats.female)}</strong> នាក់) • គ្រប់លក្ខខណ្ឌប្រឡង៖{' '}
            <strong className="text-emerald-700">{toKhmerNum(stats.eligible)}</strong> នាក់ (ស្រី{' '}
            <strong className="text-emerald-700">{toKhmerNum(stats.eligibleFemale)}</strong> នាក់)
          </div>

          <div className="grid grid-cols-2 mt-6 text-xs text-center page-break-avoid">
            <div>
              <div className="h-[2.4em]" aria-hidden="true" />
              <p>បានឃើញ និងឯកភាព</p>
              <p className="font-moul mt-0.5">នាយកសាលា</p>
              <div className="h-12 flex items-end justify-center font-moul indent-14">{school.principal_name_kh || ''}</div>
            </div>
            <div>
              <p>ថ្ងៃ........................ ខែ.................. ឆ្នាំ.......... ....ស័ក ព.ស.២៥......</p>
              <p>{getSchoolSettings().school_name_kh}, ថ្ងៃទី....... ខែ........ ឆ្នាំ២០......</p>
              <p className="font-moul mt-0.5">អ្នកធ្វើតារាង</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
