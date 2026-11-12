import React, { useMemo, useState } from 'react';
import { useSchoolSettings } from '@/hooks/useSchoolSettings';
import { toKhmerNum } from '@/lib/khmerNumerals';
import { Button } from '@/components/ui/button';
import { StudentWithClass } from '@/services/studentsService';
import { ClassItem } from '@/services/classesService';
import { SubjectItem } from '@/services/subjectsService';
import { TermMonthItem, ScoreItem } from '@/services/scoresService';
import {
  EMIS_SCORE_BINS,
  computeEmisSubjectDistribution,
  exportEmisSubjectDistributionToExcel,
  isEmisBinDisabled,
  EmisGradeDistributionData,
} from '@/lib/emisSubjectDistributionService';
import { Printer, FileSpreadsheet, Info, Table2 } from 'lucide-react';

interface EmisSubjectScoreDistributionReportProps {
  students: StudentWithClass[];
  classes: ClassItem[];
  subjects: SubjectItem[];
  termMonths: TermMonthItem[];
  scores: ScoreItem[];
  academicYearName: string;
}

const GRADE_SECTION_NUMS: Record<number, string> = {
  7: '១',
  8: '២',
  9: '៣',
};

export function EmisSubjectScoreDistributionReport({
  students,
  classes,
  subjects,
  termMonths,
  scores,
  academicYearName,
}: EmisSubjectScoreDistributionReportProps) {
  const school = useSchoolSettings();

  const availableGrades = useMemo(() => {
    const set = new Set<number>();
    classes.forEach((c) => {
      if (c.grade_level) set.add(c.grade_level);
    });
    const list = Array.from(set).sort((a, b) => a - b);
    return list.length > 0 ? list : [7, 8, 9];
  }, [classes]);

  const [selectedGrade, setSelectedGrade] = useState<number | 'all'>(() => availableGrades[0] ?? 7);

  const gradeDatasets = useMemo(() => {
    return availableGrades.map((g) =>
      computeEmisSubjectDistribution({
        students,
        classes,
        subjects,
        termMonths,
        scores,
        gradeLevel: g,
      })
    );
  }, [availableGrades, students, classes, subjects, termMonths, scores]);

  const visibleDatasets = useMemo(() => {
    if (selectedGrade === 'all') return gradeDatasets;
    const match = gradeDatasets.filter((d) => d.gradeLevel === selectedGrade);
    return match.length > 0 ? match : gradeDatasets.slice(0, 1);
  }, [gradeDatasets, selectedGrade]);

  const handleExportExcel = async () => {
    await exportEmisSubjectDistributionToExcel({
      ministryLineKh: school.ministry_line_kh || 'ក្រសួងអប់រំ យុវជន និងកីឡា',
      departmentLineKh: school.department_line_kh || 'មន្ទីរអប់រំ យុវជន និងកីឡា',
      schoolNameKh: school.school_name_kh || 'អនុវិទ្យាល័យ',
      schoolNameEn: school.school_name_en || undefined,
      schoolCode: school.school_code || undefined,
      principalNameKh: school.principal_name_kh || undefined,
      academicYearName,
      gradeDatasets,
    });
  };

  const renderGradeTable = (data: EmisGradeDistributionData, idx: number) => {
    const gradeKh = toKhmerNum(data.gradeLevel);
    const secNum = GRADE_SECTION_NUMS[data.gradeLevel] || toKhmerNum(idx + 1);

    return (
      <div key={data.gradeLevel} className="space-y-2 page-break-avoid">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-slate-900">
            {secNum}. ថ្នាក់ទី {gradeKh}
          </h3>
          {data.excludedDropoutsCount > 0 && (
            <span className="text-[11px] text-slate-500 no-print">
              (ដកសិស្សបោះបង់/ផ្ទេរចេញ {toKhmerNum(data.excludedDropoutsCount)} នាក់)
            </span>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse border border-slate-800 text-[11px] text-center bg-white">
            <thead>
              <tr className="bg-slate-100 text-slate-900 font-bold">
                <th rowSpan={2} className="border border-slate-800 px-2.5 py-2 text-left min-w-[140px]">
                  មុខវិជ្ជា
                </th>
                <th rowSpan={2} className="border border-slate-800 px-2 py-2 w-12">
                  ភេទ
                </th>
                <th colSpan={EMIS_SCORE_BINS.length} className="border border-slate-800 px-2 py-1.5">
                  ពិន្ទុមធ្យម (ប្រឡងឆមាសទី ១ + ប្រឡងឆមាសទី ២) ចែក ២
                </th>
                <th rowSpan={2} className="border border-slate-800 px-2 py-2 w-14 bg-slate-200/80">
                  សរុប
                </th>
                <th rowSpan={2} className="border border-slate-800 px-2 py-2 w-16 leading-tight">
                  សរុបសិស្សជាប់
                </th>
              </tr>
              <tr className="bg-slate-100 text-slate-800 font-semibold">
                {EMIS_SCORE_BINS.map((bin) => (
                  <th key={bin.key} className="border border-slate-800 px-1.5 py-1 min-w-[40px] font-mono text-[11px]">
                    {bin.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {data.rows.length === 0 ? (
                <tr>
                  <td colSpan={15} className="border border-slate-800 p-6 text-slate-400">
                    មិនមានមុខវិជ្ជា ឬទិន្នន័យពិន្ទុប្រឡងឆមាសសម្រាប់ថ្នាក់ទី {gradeKh} ទេ
                  </td>
                </tr>
              ) : (
                data.rows.map((row) => (
                  <React.Fragment key={row.subjectId}>
                    {/* Female Row */}
                    <tr className="hover:bg-slate-50/70">
                      <td
                        rowSpan={2}
                        className="border border-slate-800 px-2.5 py-1.5 text-left font-medium text-slate-900 align-middle bg-white"
                      >
                        <div>{row.subjectNameKh}</div>
                        <div className="text-[10px] text-slate-400 font-normal no-print">
                          អតិបរមា {toKhmerNum(row.maxScore)} ពិន្ទុ
                        </div>
                      </td>
                      <td className="border border-slate-800 px-1.5 py-1 text-slate-700">ស្រី</td>
                      {EMIS_SCORE_BINS.map((bin, bIdx) => {
                        const disabled = isEmisBinDisabled(bIdx, row.maxScore);
                        const val = row.female.bins[bIdx];
                        return (
                          <td
                            key={bin.key}
                            className={`border border-slate-800 px-1 py-1 tabular-nums ${
                              disabled ? 'bg-slate-300/80' : 'text-slate-800'
                            }`}
                          >
                            {disabled ? '' : val > 0 ? val : ''}
                          </td>
                        );
                      })}
                      <td className="border border-slate-800 px-1.5 py-1 font-semibold bg-slate-200/70 text-slate-900 tabular-nums">
                        {row.female.total}
                      </td>
                      <td className="border border-slate-800 px-1.5 py-1 font-semibold text-slate-900 tabular-nums">
                        {row.female.passed}
                      </td>
                    </tr>

                    {/* Male Row */}
                    <tr className="hover:bg-slate-50/70">
                      <td className="border border-slate-800 px-1.5 py-1 text-slate-700">ប្រុស</td>
                      {EMIS_SCORE_BINS.map((bin, bIdx) => {
                        const disabled = isEmisBinDisabled(bIdx, row.maxScore);
                        const val = row.male.bins[bIdx];
                        return (
                          <td
                            key={bin.key}
                            className={`border border-slate-800 px-1 py-1 tabular-nums ${
                              disabled ? 'bg-slate-300/80' : 'text-slate-800'
                            }`}
                          >
                            {disabled ? '' : val > 0 ? val : ''}
                          </td>
                        );
                      })}
                      <td className="border border-slate-800 px-1.5 py-1 font-semibold bg-slate-200/70 text-slate-900 tabular-nums">
                        {row.male.total}
                      </td>
                      <td className="border border-slate-800 px-1.5 py-1 font-semibold text-slate-900 tabular-nums">
                        {row.male.passed}
                      </td>
                    </tr>
                  </React.Fragment>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    );
  };

  const firstDataset = visibleDatasets[0];
  const missingOneSemester =
    firstDataset && (!firstDataset.hasSem1Exam || !firstDataset.hasSem2Exam);

  return (
    <div className="space-y-4">
      {/* Controls Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-3.5 rounded-xl border border-slate-200 shadow-xs no-print">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 mr-1">
            <Table2 className="h-4 w-4 text-blue-600" />
            <span>កម្រិតថ្នាក់៖</span>
          </div>
          {availableGrades.map((g) => (
            <button
              key={g}
              type="button"
              onClick={() => setSelectedGrade(g)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                selectedGrade === g
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              ថ្នាក់ទី {toKhmerNum(g)}
            </button>
          ))}
          <button
            type="button"
            onClick={() => setSelectedGrade('all')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
              selectedGrade === 'all'
                ? 'bg-indigo-600 text-white shadow-xs'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            គ្រប់កម្រិតថ្នាក់
          </button>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={handleExportExcel}
            className="gap-1.5 text-emerald-700 border-emerald-200 hover:bg-emerald-50"
          >
            <FileSpreadsheet className="h-4 w-4" />
            ទាញយក Excel (EMIS)
          </Button>
          <Button size="sm" onClick={() => window.print()} className="gap-1.5 bg-blue-600 hover:bg-blue-700">
            <Printer className="h-4 w-4" />
            បោះពុម្ព (A4 Landscape)
          </Button>
        </div>
      </div>

      {/* Info banner if semester exam scores are incomplete */}
      {missingOneSemester && (
        <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50/90 p-3 text-xs text-amber-900 no-print">
          <Info className="h-4 w-4 shrink-0 mt-0.5 text-amber-600" />
          <div>
            <span className="font-semibold">កំណត់សម្គាល់៖ </span>
            {!firstDataset.hasSem1Exam && !firstDataset.hasSem2Exam
              ? 'មិនទាន់មានទិន្នន័យពិន្ទុប្រឡងឆមាសទី ១ និងឆមាសទី ២ នៅឡើយទេ។ សូមបញ្ចូលពិន្ទុប្រឡងឆមាសជាមុនសិន។'
              : !firstDataset.hasSem2Exam
              ? 'បច្ចុប្បន្នមានតែពិន្ទុប្រឡងឆមាសទី ១ ប៉ុណ្ណោះ ដូច្នេះប្រព័ន្ធកំពុងបង្ហាញផ្អែកលើពិន្ទុប្រឡងឆមាសទី ១ បណ្ដោះអាសន្ន។ នៅពេលមានឆមាសទី ២ ប្រព័ន្ធនឹងគណនា (ប្រឡងឆមាសទី ១ + ប្រឡងឆមាសទី ២) ÷ ២ ដោយស្វ័យប្រវត្តិ។'
              : 'បច្ចុប្បន្នមានតែពិន្ទុប្រឡងឆមាសទី ២ ប៉ុណ្ណោះ ដូច្នេះប្រព័ន្ធកំពុងបង្ហាញផ្អែកលើពិន្ទុប្រឡងឆមាសទី ២ បណ្ដោះអាសន្ន។'}
          </div>
        </div>
      )}

      {/* Printable Official Sheet */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-6 print:p-0 print:border-0 print:shadow-none space-y-5">
        {/* Official MoEYS Top Header */}
        <div className="text-center space-y-0.5">
          <p className="font-moul text-sm text-slate-900">ព្រះរាជាណាចក្រកម្ពុជា</p>
          <p className="text-xs font-semibold text-slate-800">ជាតិ សាសនា ព្រះមហាក្សត្រ</p>
        </div>

        <div className="flex flex-col sm:flex-row justify-between items-start gap-2 text-xs text-slate-800 -mt-2">
          <div className="space-y-0.5 font-semibold">
            <p>{school.ministry_line_kh || 'ក្រសួងអប់រំ យុវជន និងកីឡា'}</p>
            <p>{school.department_line_kh || 'មន្ទីរអប់រំ យុវជន និងកីឡា'}</p>
            <p>{school.school_name_kh || 'អនុវិទ្យាល័យ'}</p>
          </div>
          <div className="text-right text-[11px] text-slate-600 space-y-0.5">
            {school.school_code && (
              <p>
                លេខកូដសាលា៖ <span className="font-mono font-semibold text-slate-900">{school.school_code}</span>
              </p>
            )}
            {school.school_name_en && (
              <p>
                School Name: <span className="font-semibold text-slate-900">{school.school_name_en}</span>
              </p>
            )}
            {school.phone_contact && (
              <p>
                ទូរស័ព្ទ៖ <span className="font-mono text-slate-900">{school.phone_contact}</span>
              </p>
            )}
          </div>
        </div>

        <div className="text-center">
          <h2 className="font-moul text-base text-slate-900">
            តារាងពិន្ទុតាមមុខវិជ្ជាសម្រាប់មធ្យមសិក្សា
          </h2>
          <p className="text-xs text-slate-600 mt-1">
            ឆ្នាំសិក្សា {toKhmerNum(academicYearName)} • របាយការណ៍ចុងឆ្នាំ (EMIS)
          </p>
        </div>

        {/* Grade Tables */}
        <div className="space-y-8">
          {visibleDatasets.map((dataset, idx) => renderGradeTable(dataset, idx))}
        </div>

        {/* Signatures */}
        <div className="grid grid-cols-2 text-center text-xs pt-4 border-t border-slate-200 page-break-avoid">
          <div>
            <div className="h-[2.4em]" aria-hidden="true" />
            <p className="text-slate-500 mb-0.5">បានឃើញ និងឯកភាព</p>
            <p className="font-bold text-slate-900">នាយកសាលា</p>
            <div className="h-10 flex items-end justify-center">
              <span className="text-slate-700 font-medium">{school.principal_name_kh || ''}</span>
            </div>
          </div>
          <div>
            <p className="text-slate-500 text-[11px] mb-0.5">
              ថ្ងៃ........................ ខែ.................. ឆ្នាំ.......... ....ស័ក ព.ស.២៥......
            </p>
            <p className="text-slate-500 text-[11px] mb-0.5">
              {school.school_name_kh || 'សាលារៀន'}, ថ្ងៃទី....... ខែ........ ឆ្នាំ២០......
            </p>
            <p className="font-bold text-slate-900">អ្នកធ្វើតារាង</p>
            <div className="h-10" />
          </div>
        </div>
      </div>
    </div>
  );
}
