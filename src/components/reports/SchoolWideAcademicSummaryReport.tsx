import { useMemo, useState } from 'react';
import { getSchoolSettings } from '@/services/schoolSettingsService';
import { useSchoolSettings } from '@/hooks/useSchoolSettings';
import { toKhmerNum } from '@/lib/khmerNumerals';
import { Button } from '@/components/ui/button';
import { Select } from '@/components/ui/select';
import { ClassItem } from '@/services/classesService';
import { StudentWithClass } from '@/services/studentsService';
import { SubjectItem } from '@/services/subjectsService';
import { TermMonthItem, ScoreItem } from '@/services/scoresService';
import {
  AcademicSummaryPeriod,
  computeSchoolWideAcademicSummary,
  exportSchoolWideAcademicSummaryToExcel,
} from '@/lib/moeysReportsService';
import { Printer, FileSpreadsheet, Layers } from 'lucide-react';

interface SchoolWideAcademicSummaryReportProps {
  classes: ClassItem[];
  students: StudentWithClass[];
  subjects: SubjectItem[];
  termMonths: TermMonthItem[];
  scores: ScoreItem[];
  academicYearName: string;
}

export function SchoolWideAcademicSummaryReport({
  classes,
  students,
  subjects,
  termMonths,
  scores,
  academicYearName,
}: SchoolWideAcademicSummaryReportProps) {
  const school = useSchoolSettings();
  const [period, setPeriod] = useState<AcademicSummaryPeriod>('annual');

  const rows = useMemo(() => {
    return computeSchoolWideAcademicSummary({
      classes,
      students,
      subjects,
      termMonths,
      scores,
      period,
    });
  }, [classes, students, subjects, termMonths, scores, period]);

  const periodLabel = useMemo(() => {
    if (period === 'sem1') return 'ប្រចាំឆមាសទី ១';
    if (period === 'sem2') return 'ប្រចាំឆមាសទី ២';
    return 'ប្រចាំឆ្នាំសិក្សា (សិស្សឡើងថ្នាក់ / ត្រួតថ្នាក់)';
  }, [period]);

  const handleExportExcel = async () => {
    await exportSchoolWideAcademicSummaryToExcel({
      ministryLineKh: school.ministry_line_kh || 'ក្រសួងអប់រំ យុវជន និងកីឡា',
      departmentLineKh: school.department_line_kh || 'មន្ទីរអប់រំ យុវជន និងកីឡា',
      schoolNameKh: school.school_name_kh || 'អនុវិទ្យាល័យ',
      academicYearName,
      period,
      rows,
    });
  };

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-4 rounded-2xl border border-slate-200 shadow-xs no-print">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-xl bg-blue-100 text-blue-800 flex items-center justify-center shrink-0">
            <Layers className="h-5 w-5" />
          </div>
          <div>
            <h3 className="font-bold text-slate-900 text-sm font-moul">
              របាយការណ៍បូកសរុបលទ្ធផលសិក្សាតាមថ្នាក់ និងកម្រិតថ្នាក់
            </h3>
            <p className="text-xs text-slate-500">
              សង្ខេបសិស្សដើមគ្រា បោះបង់ ប្រឡងជាប់ ធ្លាក់/ត្រួតថ្នាក់ និងនិទ្ទេស A-F គ្រប់ថ្នាក់ក្នុងសាលា
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Select
            value={period}
            onChange={(e) => setPeriod(e.target.value as AcademicSummaryPeriod)}
            className="w-48 text-xs h-9"
          >
            <option value="sem1">ឆមាសទី ១ (ពាក់កណ្ដាលឆ្នាំ)</option>
            <option value="sem2">ឆមាសទី ២</option>
            <option value="annual">ប្រចាំឆ្នាំ (ឡើងថ្នាក់/ត្រួតថ្នាក់)</option>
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

      {/* Printable Sheet */}
      <div className="bg-white p-6 sm:p-8 rounded-2xl border border-slate-200 shadow-sm print-card overflow-x-auto">
        <div className="min-w-[900px] print:min-w-0 text-slate-900">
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
              របាយការណ៍បូកសរុបលទ្ធផលសិក្សាតាមថ្នាក់ {periodLabel} • ឆ្នាំសិក្សា {toKhmerNum(academicYearName)}
            </h4>
          </div>

          <table className="w-full border-collapse border-2 border-slate-900 text-[11px] text-center">
            <thead>
              <tr className="bg-amber-50 font-bold text-slate-900">
                <th rowSpan={2} className="border border-slate-800 px-2.5 py-1.5 text-left min-w-[130px]">
                  ថ្នាក់រៀន / កម្រិត
                </th>
                <th colSpan={2} className="border border-slate-800 px-2 py-1">សិស្សដើមគ្រា</th>
                <th colSpan={2} className="border border-slate-800 px-2 py-1 text-rose-700">បោះបង់</th>
                <th colSpan={2} className="border border-slate-800 px-2 py-1">សិស្សនៅរៀន</th>
                <th colSpan={3} className="border border-slate-800 px-2 py-1 text-blue-700">
                  {period === 'annual' ? 'ឡើងថ្នាក់ (>=២៥)' : 'ប្រឡងជាប់ (>=២៥)'}
                </th>
                <th colSpan={3} className="border border-slate-800 px-2 py-1 text-red-600">
                  {period === 'annual' ? 'ត្រួតថ្នាក់ (<២៥)' : 'ធ្លាក់ (<២៥)'}
                </th>
                <th colSpan={6} className="border border-slate-800 px-2 py-1">និទ្ទេសរួម</th>
              </tr>
              <tr className="bg-white font-bold text-[10px]">
                <th className="border border-slate-800 px-1.5 py-1">សរុប</th>
                <th className="border border-slate-800 px-1.5 py-1">ស្រី</th>
                <th className="border border-slate-800 px-1.5 py-1">សរុប</th>
                <th className="border border-slate-800 px-1.5 py-1">ស្រី</th>
                <th className="border border-slate-800 px-1.5 py-1">សរុប</th>
                <th className="border border-slate-800 px-1.5 py-1">ស្រី</th>
                <th className="border border-slate-800 px-1.5 py-1 text-blue-700">សរុប</th>
                <th className="border border-slate-800 px-1.5 py-1 text-blue-700">ស្រី</th>
                <th className="border border-slate-800 px-1.5 py-1 text-blue-700">%</th>
                <th className="border border-slate-800 px-1.5 py-1 text-red-600">សរុប</th>
                <th className="border border-slate-800 px-1.5 py-1 text-red-600">ស្រី</th>
                <th className="border border-slate-800 px-1.5 py-1 text-red-600">%</th>
                <th className="border border-slate-800 px-1.5 py-1 text-blue-700">A</th>
                <th className="border border-slate-800 px-1.5 py-1 text-blue-700">B</th>
                <th className="border border-slate-800 px-1.5 py-1 text-blue-700">C</th>
                <th className="border border-slate-800 px-1.5 py-1 text-red-600">D</th>
                <th className="border border-slate-800 px-1.5 py-1 text-red-600">E</th>
                <th className="border border-slate-800 px-1.5 py-1 text-red-600">F</th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={19} className="border border-slate-800 py-8 text-slate-400">
                    មិនទាន់មានទិន្នន័យថ្នាក់រៀន ឬពិន្ទុនៅឡើយទេ
                  </td>
                </tr>
              ) : (
                rows.map((r) => {
                  const passPct = r.activeTotal > 0 ? `${((r.passedTotal / r.activeTotal) * 100).toFixed(1)}%` : '0%';
                  const failPct = r.activeTotal > 0 ? `${((r.failedTotal / r.activeTotal) * 100).toFixed(1)}%` : '0%';
                  const rowCls = r.isGrandTotal
                    ? 'bg-blue-50 font-bold border-t-2 border-slate-900'
                    : r.isSubtotal
                    ? 'bg-slate-100 font-bold'
                    : 'hover:bg-slate-50/70';

                  return (
                    <tr key={r.key} className={rowCls}>
                      <td className="border border-slate-800 px-2.5 py-1.5 text-left whitespace-nowrap">
                        {r.label}
                      </td>
                      <td className="border border-slate-800 px-1.5 py-1 tabular-nums">{r.initialTotal}</td>
                      <td className="border border-slate-800 px-1.5 py-1 tabular-nums">{r.initialFemale}</td>
                      <td className="border border-slate-800 px-1.5 py-1 text-rose-700 tabular-nums">{r.dropoutTotal}</td>
                      <td className="border border-slate-800 px-1.5 py-1 text-rose-700 tabular-nums">{r.dropoutFemale}</td>
                      <td className="border border-slate-800 px-1.5 py-1 font-semibold tabular-nums">{r.activeTotal}</td>
                      <td className="border border-slate-800 px-1.5 py-1 tabular-nums">{r.activeFemale}</td>
                      <td className="border border-slate-800 px-1.5 py-1 text-blue-700 font-semibold tabular-nums">{r.passedTotal}</td>
                      <td className="border border-slate-800 px-1.5 py-1 text-blue-700 tabular-nums">{r.passedFemale}</td>
                      <td className="border border-slate-800 px-1.5 py-1 text-blue-700 font-semibold tabular-nums">{passPct}</td>
                      <td className="border border-slate-800 px-1.5 py-1 text-red-600 tabular-nums">{r.failedTotal}</td>
                      <td className="border border-slate-800 px-1.5 py-1 text-red-600 tabular-nums">{r.failedFemale}</td>
                      <td className="border border-slate-800 px-1.5 py-1 text-red-600 tabular-nums">{failPct}</td>
                      <td className="border border-slate-800 px-1.5 py-1 text-blue-700 tabular-nums">{r.gradeA}</td>
                      <td className="border border-slate-800 px-1.5 py-1 text-blue-700 tabular-nums">{r.gradeB}</td>
                      <td className="border border-slate-800 px-1.5 py-1 text-blue-700 tabular-nums">{r.gradeC}</td>
                      <td className="border border-slate-800 px-1.5 py-1 text-red-600 tabular-nums">{r.gradeD}</td>
                      <td className="border border-slate-800 px-1.5 py-1 text-red-600 tabular-nums">{r.gradeE}</td>
                      <td className="border border-slate-800 px-1.5 py-1 text-red-600 tabular-nums">{r.gradeF}</td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>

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
