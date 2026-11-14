import React, { useMemo, useState } from 'react';
import { getSchoolSettings } from '@/services/schoolSettingsService';
import { useSchoolSettings } from '@/hooks/useSchoolSettings';
import { toKhmerNum } from '@/lib/khmerNumerals';
import { Button } from '@/components/ui/button';
import { Select } from '@/components/ui/select';
import { StudentWithClass } from '@/services/studentsService';
import { ClassItem } from '@/services/classesService';
import { SubjectItem } from '@/services/subjectsService';
import { TermMonthItem, ScoreItem } from '@/services/scoresService';
import {
  computeYearEndSubjectResults,
  exportYearEndSubjectResultsToExcel,
  formatYearEndStatValue,
  getRowScoredTotals,
  SubjectYearEndStats,
  YearEndDisplayMode,
  YearEndPeriodType,
} from '@/lib/yearEndReportService';
import {
  Printer,
  FileSpreadsheet,
  BarChart3,
  Info,
} from 'lucide-react';

interface YearEndSubjectResultsReportProps {
  students: StudentWithClass[];
  classes: ClassItem[];
  subjects: SubjectItem[];
  termMonths: TermMonthItem[];
  scores: ScoreItem[];
  academicYearName: string;
  homeroomOnly?: boolean;
}

export function YearEndSubjectResultsReport({
  students,
  classes,
  subjects,
  termMonths,
  scores,
  academicYearName,
  homeroomOnly = false,
}: YearEndSubjectResultsReportProps) {
  const school = useSchoolSettings();

  const [scope, setScope] = useState<string>(
    homeroomOnly && classes[0]?.id ? `class:${classes[0].id}` : 'all'
  );
  const [period, setPeriod] = useState<YearEndPeriodType>('annual');
  const [displayMode, setDisplayMode] = useState<YearEndDisplayMode>('count');
  const [onlyScoredSubjects, setOnlyScoredSubjects] = useState<boolean>(false);

  const reportData = useMemo(() => {
    return computeYearEndSubjectResults({
      students,
      classes,
      subjects,
      termMonths,
      scores,
      scope,
      period,
      onlySubjectsWithScores: onlyScoredSubjects,
    });
  }, [students, classes, subjects, termMonths, scores, scope, period, onlyScoredSubjects]);

  const scopeLabel = useMemo(() => {
    if (scope === 'grade_7') return 'កម្រិតថ្នាក់ទី ៧';
    if (scope === 'grade_8') return 'កម្រិតថ្នាក់ទី ៨';
    if (scope === 'grade_9') return 'កម្រិតថ្នាក់ទី ៩';
    if (scope.startsWith('class:')) {
      const cls = classes.find((c) => c.id === scope.slice(6));
      return cls ? `ថ្នាក់ទី ${cls.class_name}` : '';
    }
    return '';
  }, [scope, classes]);

  const periodTitlePrefix = useMemo(() => {
    if (period === 'sem1') return 'របាយការណ៍លទ្ធផលឆមាសទី ១ តាមមុខវិជ្ជា';
    if (period === 'sem2') return 'របាយការណ៍លទ្ធផលឆមាសទី ២ តាមមុខវិជ្ជា';
    return 'របាយការណ៍លទ្ធផលចុងឆ្នាំតាមមុខវិជ្ជា';
  }, [period]);

  const fullReportTitle = useMemo(() => {
    const yearKh = toKhmerNum(academicYearName);
    return `${periodTitlePrefix}${scopeLabel ? ` (${scopeLabel})` : ''} ឆ្នាំសិក្សា${yearKh}`;
  }, [periodTitlePrefix, scopeLabel, academicYearName]);

  const handleExportExcel = async () => {
    await exportYearEndSubjectResultsToExcel({
      ministryLineKh: school.ministry_line_kh || 'ក្រសួងអប់រំ យុវជន និងកីឡា',
      departmentLineKh: school.department_line_kh || 'មន្ទីរអប់រំ យុវជន និងកីឡា',
      schoolNameKh: school.school_name_kh || 'អនុវិទ្យាល័យ',
      reportTitle: fullReportTitle,
      academicYearName,
      data: reportData,
      displayMode,
    });
  };

  const renderGradeRow = (row: SubjectYearEndStats, isOverall = false) => {
    const { totalScored, femaleScored } = getRowScoredTotals(row);
    const fmtT = (val: number) => formatYearEndStatValue(val, totalScored, displayMode);
    const fmtF = (val: number) => formatYearEndStatValue(val, femaleScored, displayMode);

    return (
      <tr
        key={row.id}
        className={
          isOverall
            ? 'bg-slate-50/90 font-bold border-t-2 border-slate-900'
            : 'hover:bg-slate-50/60 transition-colors'
        }
      >
        <td
          className={`border border-slate-800 px-2.5 py-1.5 text-left whitespace-nowrap bg-amber-50/80 ${
            isOverall ? 'font-bold text-slate-950' : 'font-medium text-slate-900'
          }`}
        >
          {row.nameKh}
        </td>

        {/* A, B, C (Blue) */}
        <td className="border border-slate-800 px-1 py-1 text-blue-700 tabular-nums">{fmtT(row.A.total)}</td>
        <td className="border border-slate-800 px-1 py-1 text-blue-700 tabular-nums">{fmtF(row.A.female)}</td>
        <td className="border border-slate-800 px-1 py-1 text-blue-700 tabular-nums">{fmtT(row.B.total)}</td>
        <td className="border border-slate-800 px-1 py-1 text-blue-700 tabular-nums">{fmtF(row.B.female)}</td>
        <td className="border border-slate-800 px-1 py-1 text-blue-700 tabular-nums">{fmtT(row.C.total)}</td>
        <td className="border border-slate-800 px-1 py-1 text-blue-700 tabular-nums">{fmtF(row.C.female)}</td>

        {/* D, E, F (Red) */}
        <td className="border border-slate-800 px-1 py-1 text-red-600 tabular-nums">{fmtT(row.D.total)}</td>
        <td className="border border-slate-800 px-1 py-1 text-red-600 tabular-nums">{fmtF(row.D.female)}</td>
        <td className="border border-slate-800 px-1 py-1 text-red-600 tabular-nums">{fmtT(row.E.total)}</td>
        <td className="border border-slate-800 px-1 py-1 text-red-600 tabular-nums">{fmtF(row.E.female)}</td>
        <td className="border border-slate-800 px-1 py-1 text-red-600 tabular-nums">{fmtT(row.F.total)}</td>
        <td className="border border-slate-800 px-1 py-1 text-red-600 tabular-nums">{fmtF(row.F.female)}</td>

        {/* បេក្ខជនប្រឡងជាប់ (Blue) */}
        <td className="border border-slate-800 px-1 py-1 text-blue-700 font-semibold tabular-nums">
          {fmtT(row.passed.total)}
        </td>
        <td className="border border-slate-800 px-1 py-1 text-blue-700 font-semibold tabular-nums">
          {fmtF(row.passed.female)}
        </td>

        {/* ABC (Blue) */}
        <td className="border border-slate-800 px-1 py-1 text-blue-700 font-semibold tabular-nums">
          {fmtT(row.abc.total)}
        </td>
        <td className="border border-slate-800 px-1 py-1 text-blue-700 font-semibold tabular-nums">
          {fmtF(row.abc.female)}
        </td>

        {/* DEF (Red) */}
        <td className="border border-slate-800 px-1 py-1 text-red-600 font-semibold tabular-nums">
          {fmtT(row.def.total)}
        </td>
        <td className="border border-slate-800 px-1 py-1 text-red-600 font-semibold tabular-nums">
          {fmtF(row.def.female)}
        </td>
      </tr>
    );
  };

  return (
    <div className="space-y-5">
      {/* Action & Filter Toolbar (Hidden on Print) */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 bg-white p-4 rounded-2xl border border-slate-200 shadow-xs no-print">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-xl bg-amber-100 text-amber-800 flex items-center justify-center shrink-0">
            <BarChart3 className="h-5 w-5" />
          </div>
          <div>
            <h3 className="font-bold text-slate-900 text-sm font-moul">
              របាយការណ៍លទ្ធផលចុងឆ្នាំតាមមុខវិជ្ជា
            </h3>
            <p className="text-xs text-slate-500">
              សង្ខេបចំនួនសិស្សតាមនិទ្ទេស A ដល់ F, ចំនួនសិស្សជាប់, ក្រុម ABC និង DEF តាមមុខវិជ្ជានីមួយៗ
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Scope Selector */}
          <Select
            value={scope}
            onChange={(e) => setScope(e.target.value)}
            className="w-44 text-xs h-9"
          >
            {!homeroomOnly && (
              <>
                <option value="all">គ្រប់កម្រិតថ្នាក់ (ទូទាំងសាលា)</option>
                <option value="grade_7">កម្រិតថ្នាក់ទី ៧</option>
                <option value="grade_8">កម្រិតថ្នាក់ទី ៨</option>
                <option value="grade_9">កម្រិតថ្នាក់ទី ៩</option>
              </>
            )}
            {classes.length > 0 && (
              homeroomOnly ? (
                classes.map((c) => (
                  <option key={c.id} value={`class:${c.id}`}>
                    ថ្នាក់ទី {c.class_name}
                  </option>
                ))
              ) : (
                <optgroup label="តាមថ្នាក់រៀននីមួយៗ">
                  {classes.map((c) => (
                    <option key={c.id} value={`class:${c.id}`}>
                      ថ្នាក់ទី {c.class_name}
                    </option>
                  ))}
                </optgroup>
              )
            )}
          </Select>

          {/* Period Selector */}
          <Select
            value={period}
            onChange={(e) => setPeriod(e.target.value as YearEndPeriodType)}
            className="w-40 text-xs h-9"
          >
            <option value="annual">ប្រចាំឆ្នាំ (ចុងឆ្នាំ)</option>
            <option value="sem1">ឆមាសទី ១</option>
            <option value="sem2">ឆមាសទី ២</option>
          </Select>

          {/* Count vs Percentage Mode Toggle */}
          <div className="inline-flex rounded-lg border border-slate-300 bg-slate-100 p-0.5 h-9">
            <button
              type="button"
              onClick={() => setDisplayMode('count')}
              className={`px-2.5 text-xs font-semibold rounded-md transition-all ${
                displayMode === 'count'
                  ? 'bg-white text-blue-700 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              ជាចំនួន
            </button>
            <button
              type="button"
              onClick={() => setDisplayMode('percentage')}
              className={`px-2.5 text-xs font-semibold rounded-md transition-all ${
                displayMode === 'percentage'
                  ? 'bg-white text-blue-700 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              ជាភាគរយ (%)
            </button>
          </div>

          {/* Toggle empty subjects */}
          <label className="flex items-center gap-1.5 text-xs text-slate-600 cursor-pointer select-none px-2">
            <input
              type="checkbox"
              checked={onlyScoredSubjects}
              onChange={(e) => setOnlyScoredSubjects(e.target.checked)}
              className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
            />
            <span>តែមុខវិជ្ជាមានពិន្ទុ</span>
          </label>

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

      {/* Note about excluded dropouts */}
      {reportData.excludedDropoutsCount > 0 && (
        <div className="flex items-center gap-2 text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-3.5 py-2 no-print">
          <Info className="h-4 w-4 shrink-0 text-amber-600" />
          <span>
            សិស្សបោះបង់ការសិក្សា ឬផ្លាស់ចេញចំនួន <strong>{toKhmerNum(reportData.excludedDropoutsCount)} នាក់</strong> ត្រូវបានដកចេញពីតារាងបេក្ខជនប្រឡងដោយស្វ័យប្រវត្តិ។
          </span>
        </div>
      )}

      {/* Printable Official Document */}
      <div className="bg-white p-6 sm:p-8 rounded-2xl border border-slate-200 shadow-sm print-card overflow-x-auto">
        <div className="min-w-[880px] print:min-w-0 text-slate-900">
          {/* Top Kingdom Header */}
          <div className="text-center space-y-0.5 mb-2">
            <h2 className="font-moul text-sm sm:text-base text-slate-900">
              ព្រះរាជាណាចក្រកម្ពុជា
            </h2>
            <h3 className="font-moul text-xs sm:text-sm text-slate-800">
              ជាតិ សាសនា ព្រះមហាក្សត្រ
            </h3>
          </div>

          {/* Left Ministry / Department / School Header */}
          <div className="text-left text-xs sm:text-[13px] font-bold text-slate-800 space-y-0.5 mb-3">
            <p>{school.ministry_line_kh || 'ក្រសួងអប់រំ យុវជន និងកីឡា'}</p>
            <p>{school.department_line_kh || 'មន្ទីរអប់រំ យុវជន និងកីឡា'}</p>
            <p>{school.school_name_kh || 'អនុវិទ្យាល័យ'}</p>
          </div>

          {/* Main Report Title */}
          <div className="text-center mb-3">
            <h4 className="font-moul text-xs sm:text-sm text-slate-950">
              {fullReportTitle}
            </h4>
          </div>

          {/* Official Matrix Table */}
          <table className="w-full border-collapse border-2 border-slate-950 text-[11px] sm:text-xs text-center">
            <thead>
              {/* Row 1: Grade Letters & Grouped Summary Columns */}
              <tr className="bg-amber-50 font-bold">
                <th className="border border-slate-900 px-2.5 py-1.5 text-slate-900 min-w-[125px]">
                  {displayMode === 'percentage' ? 'ជាភាគរយ (%)' : 'ជាចំនួន'}
                </th>
                <th colSpan={2} className="border border-slate-900 px-2 py-1 text-blue-700 text-sm">
                  A
                </th>
                <th colSpan={2} className="border border-slate-900 px-2 py-1 text-blue-700 text-sm">
                  B
                </th>
                <th colSpan={2} className="border border-slate-900 px-2 py-1 text-blue-700 text-sm">
                  C
                </th>
                <th colSpan={2} className="border border-slate-900 px-2 py-1 text-red-600 text-sm">
                  D
                </th>
                <th colSpan={2} className="border border-slate-900 px-2 py-1 text-red-600 text-sm">
                  E
                </th>
                <th colSpan={2} className="border border-slate-900 px-2 py-1 text-red-600 text-sm">
                  F
                </th>
                <th colSpan={2} className="border border-slate-900 px-2 py-1 text-blue-700 whitespace-nowrap">
                  បេក្ខជនប្រឡងជាប់
                </th>
                <th colSpan={2} className="border border-slate-900 px-2 py-1 text-blue-700 text-sm">
                  ABC
                </th>
                <th colSpan={2} className="border border-slate-900 px-2 py-1 text-red-600 text-sm">
                  DEF
                </th>
              </tr>

              {/* Row 2: Subject label + សរុប / ស្រី pairs */}
              <tr className="bg-white font-bold text-slate-900 text-[11px]">
                <th className="border border-slate-900 px-2.5 py-1 bg-amber-50">
                  មុខវិជ្ជា
                </th>
                {Array.from({ length: 9 }).map((_, idx) => (
                  <React.Fragment key={idx}>
                    <th className="border border-slate-900 px-1.5 py-1 w-10">សរុប</th>
                    <th className="border border-slate-900 px-1.5 py-1 w-9">ស្រី</th>
                  </React.Fragment>
                ))}
              </tr>
            </thead>

            <tbody>
              {reportData.subjectRows.length === 0 ? (
                <tr>
                  <td colSpan={19} className="border border-slate-900 py-8 text-slate-400">
                    មិនទាន់មានទិន្នន័យមុខវិជ្ជា ឬពិន្ទុសម្រាប់កម្រិតនេះនៅឡើយទេ
                  </td>
                </tr>
              ) : (
                <>
                  {reportData.subjectRows.map((row) => renderGradeRow(row, false))}
                  {renderGradeRow(reportData.overallRow, true)}
                </>
              )}
            </tbody>
          </table>

          {/* Summary Line directly below table */}
          <div className="mt-2.5 text-xs sm:text-[13px] font-medium text-slate-900">
            ចំនួនបេក្ខជនសរុប{' '}
            <span className="font-bold tabular-nums">{reportData.totalCandidates}</span> នាក់ ស្រី{' '}
            <span className="font-bold tabular-nums">{reportData.totalFemaleCandidates}</span> នាក់
            {' '}ចំនួនបេក្ខជនប្រឡងជាប់សរុប{' '}
            <span className="font-bold tabular-nums text-blue-800">{reportData.overallPassedTotal}</span> នាក់
            {displayMode === 'percentage' && reportData.totalCandidates > 0 && (
              <span className="font-bold text-blue-700 ml-1">
                ({Number(((reportData.overallPassedTotal / reportData.totalCandidates) * 100).toFixed(1))}%)
              </span>
            )}{' '}
            ស្រី{' '}
            <span className="font-bold tabular-nums text-blue-800">{reportData.overallPassedFemale}</span> នាក់
            {displayMode === 'percentage' && reportData.totalFemaleCandidates > 0 && (
              <span className="font-bold text-blue-700 ml-1">
                ({Number(((reportData.overallPassedFemale / reportData.totalFemaleCandidates) * 100).toFixed(1))}%)
              </span>
            )}
          </div>

          {/* Signature Block matching MoEYS Official Layout */}
          <div className="grid grid-cols-2 mt-6 text-xs sm:text-[13px] text-slate-900 page-break-avoid">
            {/* Left: Principal */}
            <div className="text-center pr-12">
              <div className="h-[2.8em]" aria-hidden="true" />
              <p className="mb-0.5">បានឃើញ និងឯកភាព</p>
              <p className="font-moul text-xs sm:text-[13px]">នាយកសាលា</p>
              <div className="h-14 flex items-end justify-center">
                <span className="font-moul indent-14 text-slate-800">{school.principal_name_kh || ''}</span>
              </div>
            </div>

            {/* Right: Preparer */}
            <div className="text-center pl-12">
              <p className="mb-0.5">ថ្ងៃ........................ ខែ.................. ឆ្នាំ.......... ....ស័ក ព.ស.២៥......</p>
              <p className="mb-0.5">{getSchoolSettings().school_name_kh}, ថ្ងៃទី....... ខែ........ ឆ្នាំ២០......</p>
              <p className="font-moul text-xs sm:text-[13px]">អ្នកធ្វើតារាង</p>
              <div className="h-14" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
