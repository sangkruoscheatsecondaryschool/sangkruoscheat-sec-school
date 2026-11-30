import { useMemo } from 'react';
import { useSchoolSettings } from '@/hooks/useSchoolSettings';
import { toKhmerNum } from '@/lib/khmerNumerals';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { StudentWithClass } from '@/services/studentsService';
import {
  computeAgeDemographics,
  exportStudentAgeDemographicsToExcel,
  isCellBlocked,
} from '@/lib/planningReportService';
import {
  Printer,
  FileSpreadsheet,
} from 'lucide-react';

interface StudentAgeDemographicsReportProps {
  students: StudentWithClass[];
  academicYearName: string;
  startDate?: string;
  startYear?: number;
}

export function StudentAgeDemographicsReport({
  students,
  academicYearName,
  startDate,
  startYear = 2026,
}: StudentAgeDemographicsReportProps) {
  const school = useSchoolSettings();
  const effectiveStartDate = startDate || `${startYear}-11-01`;

  const reportData = useMemo(() => {
    return computeAgeDemographics(students, effectiveStartDate);
  }, [students, effectiveStartDate]);

  const handleExportExcel = async () => {
    await exportStudentAgeDemographicsToExcel({
      schoolNameKh: school.school_name_kh || 'អនុវិទ្យាល័យ',
      academicYearName,
      data: reportData,
    });
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="space-y-6">
      {/* Action Toolbar (Hidden on Print) */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-4 rounded-2xl border border-slate-200 shadow-xs no-print">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-xl bg-blue-100 text-blue-800 flex items-center justify-center font-bold">
            ២.ក
          </div>
          <div>
            <h3 className="font-bold text-slate-900 text-sm font-moul">
              ស្ថិតិសិស្សតាមក្រុមអាយុ (តារាង ២.ក ផ្នែកផែនការ)
            </h3>
            <p className="text-xs text-slate-500">
              សិស្សថ្មី សិស្សឡើងថ្នាក់ និងសិស្សត្រួតថ្នាក់ ដើមឆ្នាំសិក្សា {academicYearName} (គិតអាយុត្រឹមថ្ងៃ {toKhmerNum(effectiveStartDate)})
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={handleExportExcel}
            className="text-xs font-semibold border-emerald-300 text-emerald-700 hover:bg-emerald-50"
          >
            <FileSpreadsheet className="h-4 w-4 mr-1.5 text-emerald-600" />
            ទាញយក Excel
          </Button>

          <Button
            size="sm"
            onClick={handlePrint}
            className="text-xs font-semibold bg-blue-700 hover:bg-blue-800 text-white"
          >
            <Printer className="h-4 w-4 mr-1.5" />
            បោះពុម្ព (Print Landscape)
          </Button>
        </div>
      </div>

      {/* Summary Stat Pills (Hidden on Print) */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 no-print">
        <Card className="border-slate-200 shadow-xs">
          <CardContent className="p-3.5">
            <span className="text-[11px] text-slate-500 font-medium block">សិស្សសរុប (មធ្យមសិក្សា)</span>
            <span className="text-xl font-bold font-mono text-slate-900 mt-0.5 block">
              {toKhmerNum(reportData.grandTotal)}{' '}
              <span className="text-xs font-sans text-slate-500 font-normal">
                (ស្រី {toKhmerNum(reportData.grandFemaleTotal)})
              </span>
            </span>
          </CardContent>
        </Card>

        <Card className="border-slate-200 shadow-xs">
          <CardContent className="p-3.5">
            <span className="text-[11px] text-slate-500 font-medium block">សិស្សថ្មី (ថ្នាក់ទី ៧)</span>
            <span className="text-xl font-bold font-mono text-blue-700 mt-0.5 block">
              {toKhmerNum(reportData.totals.g7_new_total)}{' '}
              <span className="text-xs font-sans text-blue-500 font-normal">
                (ស្រី {toKhmerNum(reportData.totals.g7_new_female)})
              </span>
            </span>
          </CardContent>
        </Card>

        <Card className="border-slate-200 shadow-xs">
          <CardContent className="p-3.5">
            <span className="text-[11px] text-slate-500 font-medium block">សិស្សឡើងថ្នាក់ (ទី ៨-៩)</span>
            <span className="text-xl font-bold font-mono text-emerald-700 mt-0.5 block">
              {toKhmerNum(reportData.totals.g8_prom_total + reportData.totals.g9_prom_total)}{' '}
              <span className="text-xs font-sans text-emerald-500 font-normal">
                (ស្រី {toKhmerNum(reportData.totals.g8_prom_female + reportData.totals.g9_prom_female)})
              </span>
            </span>
          </CardContent>
        </Card>

        <Card className="border-slate-200 shadow-xs">
          <CardContent className="p-3.5">
            <span className="text-[11px] text-slate-500 font-medium block">សិស្សត្រួតថ្នាក់សរុប</span>
            <span className="text-xl font-bold font-mono text-amber-700 mt-0.5 block">
              {toKhmerNum(reportData.totals.tot_rep_total)}{' '}
              <span className="text-xs font-sans text-amber-500 font-normal">
                (ស្រី {toKhmerNum(reportData.totals.tot_rep_female)})
              </span>
            </span>
          </CardContent>
        </Card>
      </div>

      {/* Official Print & Display Sheet (Landscape) */}
      <div className="bg-white p-6 sm:p-8 rounded-2xl border border-slate-200 shadow-sm print:p-0 print:border-none print:shadow-none overflow-x-auto">
        <style dangerouslySetInnerHTML={{ __html: `
          @media print {
            @page {
              size: A4 landscape;
              margin: 1cm;
            }
            body {
              -webkit-print-color-adjust: exact !important;
              print-color-adjust: exact !important;
            }
            .no-print {
              display: none !important;
            }
          }
        `}} />

        {/* Ministry Official Header */}
        <div className="text-center space-y-1 mb-5">
          <h2 className="font-moul text-sm sm:text-base text-slate-900 tracking-wide">
            ព្រះរាជាណាចក្រកម្ពុជា
          </h2>
          <h3 className="font-moul text-xs sm:text-sm text-slate-800">
            ជាតិ សាសនា ព្រះមហាក្សត្រ
          </h3>
          <div className="flex justify-center items-center py-1">
            <span className="w-24 border-b-2 border-slate-700" />
          </div>
          <div className="flex flex-col sm:flex-row justify-between items-start text-xs pt-1 text-slate-700 font-semibold">
            <div className="text-left space-y-0.5">
              <p>{school.ministry_line_kh || 'ក្រសួងអប់រំ យុវជន និងកីឡា'}</p>
              <p>{school.department_line_kh || 'មន្ទីរអប់រំ យុវជន និងកីឡា រាជធានីភ្នំពេញ'}</p>
              <p className="font-moul text-slate-900">{school.school_name_kh || 'អនុវិទ្យាល័យ'}</p>
            </div>
            <div className="text-right space-y-0.5 pt-2 sm:pt-0">
              <p>កាលបរិច្ឆេទរបាយការណ៍៖ ដើមឆ្នាំសិក្សា</p>
              <p>ឆ្នាំសិក្សា៖ <span className="font-bold text-slate-900">{academicYearName}</span></p>
            </div>
          </div>
        </div>

        {/* Table Title (Matching MoEYS Document) */}
        <div className="mb-3">
          <h4 className="font-moul text-xs sm:text-sm text-slate-900">
            ២. សិស្ស
          </h4>
          <h5 className="font-moul text-xs sm:text-sm text-blue-900 mt-0.5">
            ២.(ក) សិស្សថ្មី សិស្សឡើងថ្នាក់ និងសិស្សត្រួតថ្នាក់ ក្នុងឆ្នាំសិក្សា {academicYearName}
          </h5>
        </div>

        {/* The Exact Official Table Structure */}
        <div className="overflow-x-auto">
          <table className="w-full border-collapse border border-slate-800 text-[11px] text-center select-none">
            <thead>
              {/* Level 1 Header */}
              <tr className="bg-slate-100 font-bold text-slate-900">
                <th
                  rowSpan={3}
                  className="border border-slate-700 px-2 py-1.5 w-16 align-middle font-moul text-[11px]"
                >
                  អាយុ
                </th>
                <th colSpan={4} className="border border-slate-700 px-2 py-1 font-moul">
                  ថ្នាក់ទី ៧
                </th>
                <th colSpan={4} className="border border-slate-700 px-2 py-1 font-moul">
                  ថ្នាក់ទី ៨
                </th>
                <th colSpan={4} className="border border-slate-700 px-2 py-1 font-moul">
                  ថ្នាក់ទី ៩
                </th>
                <th colSpan={4} className="border border-slate-700 px-2 py-1 font-moul bg-blue-50/60">
                  សរុបសិស្សមធ្យមសិក្សាបឋមភូមិ
                </th>
              </tr>

              {/* Level 2 Header */}
              <tr className="bg-slate-50 font-bold text-slate-800 text-[10px]">
                {/* Grade 7 */}
                <th colSpan={2} className="border border-slate-700 py-1">
                  សិស្សថ្មី
                </th>
                <th colSpan={2} className="border border-slate-700 py-1">
                  សិស្សត្រួតថ្នាក់
                </th>

                {/* Grade 8 */}
                <th colSpan={2} className="border border-slate-700 py-1">
                  សិស្សឡើងថ្នាក់
                </th>
                <th colSpan={2} className="border border-slate-700 py-1">
                  សិស្សត្រួតថ្នាក់
                </th>

                {/* Grade 9 */}
                <th colSpan={2} className="border border-slate-700 py-1">
                  សិស្សឡើងថ្នាក់
                </th>
                <th colSpan={2} className="border border-slate-700 py-1">
                  សិស្សត្រួតថ្នាក់
                </th>

                {/* Total */}
                <th colSpan={2} className="border border-slate-700 py-1 bg-blue-50/60">
                  សិស្សឡើងថ្នាក់
                </th>
                <th colSpan={2} className="border border-slate-700 py-1 bg-blue-50/60">
                  សិស្សត្រួតថ្នាក់
                </th>
              </tr>

              {/* Level 3 Header: សរុប / ស្រី */}
              <tr className="bg-slate-100 font-bold text-slate-800 text-[10px]">
                {/* G7 New */}
                <th className="border border-slate-700 px-1 py-1 w-11">សរុប</th>
                <th className="border border-slate-700 px-1 py-1 w-11 text-pink-700">ស្រី</th>
                {/* G7 Repeating */}
                <th className="border border-slate-700 px-1 py-1 w-11">សរុប</th>
                <th className="border border-slate-700 px-1 py-1 w-11 text-pink-700">ស្រី</th>

                {/* G8 Promoted */}
                <th className="border border-slate-700 px-1 py-1 w-11">សរុប</th>
                <th className="border border-slate-700 px-1 py-1 w-11 text-pink-700">ស្រី</th>
                {/* G8 Repeating */}
                <th className="border border-slate-700 px-1 py-1 w-11">សរុប</th>
                <th className="border border-slate-700 px-1 py-1 w-11 text-pink-700">ស្រី</th>

                {/* G9 Promoted */}
                <th className="border border-slate-700 px-1 py-1 w-11">សរុប</th>
                <th className="border border-slate-700 px-1 py-1 w-11 text-pink-700">ស្រី</th>
                {/* G9 Repeating */}
                <th className="border border-slate-700 px-1 py-1 w-11">សរុប</th>
                <th className="border border-slate-700 px-1 py-1 w-11 text-pink-700">ស្រី</th>

                {/* Total Promoted */}
                <th className="border border-slate-700 px-1 py-1 w-12 bg-blue-100/50">សរុប</th>
                <th className="border border-slate-700 px-1 py-1 w-12 bg-blue-100/50 text-pink-700">ស្រី</th>
                {/* Total Repeating */}
                <th className="border border-slate-700 px-1 py-1 w-12 bg-blue-100/50">សរុប</th>
                <th className="border border-slate-700 px-1 py-1 w-12 bg-blue-100/50 text-pink-700">ស្រី</th>
              </tr>
            </thead>

            <tbody>
              {reportData.rows.map((row) => (
                <tr key={row.ageKey} className="hover:bg-slate-50 font-mono text-[11px]">
                  {/* Age Column */}
                  <td className="border border-slate-700 font-bold font-sans text-slate-900 bg-slate-50 py-1.5 px-2">
                    {row.ageLabelKh}
                  </td>

                  {/* Grade 7 New */}
                  <td className="border border-slate-700 py-1">
                    {row.g7_new_total > 0 ? toKhmerNum(row.g7_new_total) : ''}
                  </td>
                  <td className="border border-slate-700 py-1 text-pink-700">
                    {row.g7_new_female > 0 ? toKhmerNum(row.g7_new_female) : ''}
                  </td>

                  {/* Grade 7 Repeating (Blocked on age 12) */}
                  {isCellBlocked(row.ageKey, 'g7_rep') ? (
                    <>
                      <td className="border border-slate-700 bg-slate-600 print:bg-slate-600" />
                      <td className="border border-slate-700 bg-slate-600 print:bg-slate-600" />
                    </>
                  ) : (
                    <>
                      <td className="border border-slate-700 py-1">
                        {row.g7_rep_total > 0 ? toKhmerNum(row.g7_rep_total) : ''}
                      </td>
                      <td className="border border-slate-700 py-1 text-pink-700">
                        {row.g7_rep_female > 0 ? toKhmerNum(row.g7_rep_female) : ''}
                      </td>
                    </>
                  )}

                  {/* Grade 8 Promoted (Blocked on age 12) */}
                  {isCellBlocked(row.ageKey, 'g8_prom') ? (
                    <>
                      <td className="border border-slate-700 bg-slate-600 print:bg-slate-600" />
                      <td className="border border-slate-700 bg-slate-600 print:bg-slate-600" />
                    </>
                  ) : (
                    <>
                      <td className="border border-slate-700 py-1">
                        {row.g8_prom_total > 0 ? toKhmerNum(row.g8_prom_total) : ''}
                      </td>
                      <td className="border border-slate-700 py-1 text-pink-700">
                        {row.g8_prom_female > 0 ? toKhmerNum(row.g8_prom_female) : ''}
                      </td>
                    </>
                  )}

                  {/* Grade 8 Repeating (Blocked on age 12, 13) */}
                  {isCellBlocked(row.ageKey, 'g8_rep') ? (
                    <>
                      <td className="border border-slate-700 bg-slate-600 print:bg-slate-600" />
                      <td className="border border-slate-700 bg-slate-600 print:bg-slate-600" />
                    </>
                  ) : (
                    <>
                      <td className="border border-slate-700 py-1">
                        {row.g8_rep_total > 0 ? toKhmerNum(row.g8_rep_total) : ''}
                      </td>
                      <td className="border border-slate-700 py-1 text-pink-700">
                        {row.g8_rep_female > 0 ? toKhmerNum(row.g8_rep_female) : ''}
                      </td>
                    </>
                  )}

                  {/* Grade 9 Promoted (Blocked on age 12, 13) */}
                  {isCellBlocked(row.ageKey, 'g9_prom') ? (
                    <>
                      <td className="border border-slate-700 bg-slate-600 print:bg-slate-600" />
                      <td className="border border-slate-700 bg-slate-600 print:bg-slate-600" />
                    </>
                  ) : (
                    <>
                      <td className="border border-slate-700 py-1">
                        {row.g9_prom_total > 0 ? toKhmerNum(row.g9_prom_total) : ''}
                      </td>
                      <td className="border border-slate-700 py-1 text-pink-700">
                        {row.g9_prom_female > 0 ? toKhmerNum(row.g9_prom_female) : ''}
                      </td>
                    </>
                  )}

                  {/* Grade 9 Repeating (Blocked on age 12, 13, 14) */}
                  {isCellBlocked(row.ageKey, 'g9_rep') ? (
                    <>
                      <td className="border border-slate-700 bg-slate-600 print:bg-slate-600" />
                      <td className="border border-slate-700 bg-slate-600 print:bg-slate-600" />
                    </>
                  ) : (
                    <>
                      <td className="border border-slate-700 py-1">
                        {row.g9_rep_total > 0 ? toKhmerNum(row.g9_rep_total) : ''}
                      </td>
                      <td className="border border-slate-700 py-1 text-pink-700">
                        {row.g9_rep_female > 0 ? toKhmerNum(row.g9_rep_female) : ''}
                      </td>
                    </>
                  )}

                  {/* Total Lower Secondary Promoted */}
                  <td className="border border-slate-700 py-1 font-semibold bg-blue-50/20">
                    {row.tot_prom_total > 0 ? toKhmerNum(row.tot_prom_total) : ''}
                  </td>
                  <td className="border border-slate-700 py-1 font-semibold bg-blue-50/20 text-pink-700">
                    {row.tot_prom_female > 0 ? toKhmerNum(row.tot_prom_female) : ''}
                  </td>

                  {/* Total Lower Secondary Repeating (Blocked on age 12) */}
                  {isCellBlocked(row.ageKey, 'tot_rep') ? (
                    <>
                      <td className="border border-slate-700 bg-slate-600 print:bg-slate-600" />
                      <td className="border border-slate-700 bg-slate-600 print:bg-slate-600" />
                    </>
                  ) : (
                    <>
                      <td className="border border-slate-700 py-1 font-semibold bg-blue-50/20">
                        {row.tot_rep_total > 0 ? toKhmerNum(row.tot_rep_total) : ''}
                      </td>
                      <td className="border border-slate-700 py-1 font-semibold bg-blue-50/20 text-pink-700">
                        {row.tot_rep_female > 0 ? toKhmerNum(row.tot_rep_female) : ''}
                      </td>
                    </>
                  )}
                </tr>
              ))}

              {/* Total Row (សរុប) */}
              <tr className="bg-slate-200/80 font-bold text-slate-900 font-mono text-[11px]">
                <td className="border border-slate-700 py-2 font-moul font-normal text-xs text-slate-950">
                  សរុប
                </td>

                {/* G7 Totals */}
                <td className="border border-slate-700 py-1">
                  {toKhmerNum(reportData.totals.g7_new_total)}
                </td>
                <td className="border border-slate-700 py-1 text-pink-800">
                  {toKhmerNum(reportData.totals.g7_new_female)}
                </td>
                <td className="border border-slate-700 py-1">
                  {toKhmerNum(reportData.totals.g7_rep_total)}
                </td>
                <td className="border border-slate-700 py-1 text-pink-800">
                  {toKhmerNum(reportData.totals.g7_rep_female)}
                </td>

                {/* G8 Totals */}
                <td className="border border-slate-700 py-1">
                  {toKhmerNum(reportData.totals.g8_prom_total)}
                </td>
                <td className="border border-slate-700 py-1 text-pink-800">
                  {toKhmerNum(reportData.totals.g8_prom_female)}
                </td>
                <td className="border border-slate-700 py-1">
                  {toKhmerNum(reportData.totals.g8_rep_total)}
                </td>
                <td className="border border-slate-700 py-1 text-pink-800">
                  {toKhmerNum(reportData.totals.g8_rep_female)}
                </td>

                {/* G9 Totals */}
                <td className="border border-slate-700 py-1">
                  {toKhmerNum(reportData.totals.g9_prom_total)}
                </td>
                <td className="border border-slate-700 py-1 text-pink-800">
                  {toKhmerNum(reportData.totals.g9_prom_female)}
                </td>
                <td className="border border-slate-700 py-1">
                  {toKhmerNum(reportData.totals.g9_rep_total)}
                </td>
                <td className="border border-slate-700 py-1 text-pink-800">
                  {toKhmerNum(reportData.totals.g9_rep_female)}
                </td>

                {/* Grand Totals */}
                <td className="border border-slate-700 py-1 bg-blue-100 font-bold text-blue-900">
                  {toKhmerNum(reportData.totals.tot_prom_total)}
                </td>
                <td className="border border-slate-700 py-1 bg-blue-100 font-bold text-pink-800">
                  {toKhmerNum(reportData.totals.tot_prom_female)}
                </td>
                <td className="border border-slate-700 py-1 bg-blue-100 font-bold text-blue-900">
                  {toKhmerNum(reportData.totals.tot_rep_total)}
                </td>
                <td className="border border-slate-700 py-1 bg-blue-100 font-bold text-pink-800">
                  {toKhmerNum(reportData.totals.tot_rep_female)}
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        {/* Note about shaded cells */}
        <div className="flex items-center gap-2 mt-3 text-[11px] text-slate-500 font-sans no-print">
          <span className="inline-block w-4 h-4 bg-slate-600 rounded-xs shrink-0" />
          <span>
            ប្រអប់ពណ៌ប្រផេះចាស់ (Dark Cells) គឺជាក្រឡាដែលត្រូវបិទមិនឱ្យមានទិន្នន័យ ផ្អែកតាមបទដ្ឋានអាយុ និងកម្រិតថ្នាក់កំណត់ដោយក្រសួងអប់រំ យុវជន និងកីឡា។
          </span>
        </div>

        {/* Official Signatures Section */}
        <div className="grid grid-cols-2 gap-8 pt-8 text-center text-xs text-slate-800 font-semibold print:pt-10">
          <div>
            <div className="h-[2.4em]" aria-hidden="true" />
            <p>បានឃើញ និងឯកភាព</p>
            <p className="font-moul pt-1 text-slate-900">នាយកសាលា</p>
            <div className="h-16" />
            <p className="font-moul text-slate-900">{school.principal_name_kh || '........................................'}</p>
          </div>

          <div>
            <p>ថ្ងៃ........................ ខែ................ ឆ្នាំ........... .....ស័ក ព.ស.២៥.......</p>
            <p>{school.school_name_kh || 'សាលារៀន'}, ថ្ងៃទី........ ខែ.......... ឆ្នាំ២០.......</p>
            <p className="font-moul pt-1 text-slate-900">អ្នករៀបចំរបាយការណ៍ / ផ្នែកផែនការ</p>
            <div className="h-16" />
            <p className="font-moul text-slate-900">........................................</p>
          </div>
        </div>
      </div>
    </div>
  );
}
