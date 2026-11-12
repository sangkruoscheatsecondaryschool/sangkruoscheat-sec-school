import { useMemo } from 'react';
import { getSchoolSettings } from '@/services/schoolSettingsService';
import { useSchoolSettings } from '@/hooks/useSchoolSettings';
import { toKhmerNum } from '@/lib/khmerNumerals';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { TeacherRecord } from '@/services/teachersService';
import { TimetableEntryItem } from '@/services/timetableService';
import {
  computeStaffDemographics,
  exportStaffDemographicsToExcel,
} from '@/lib/moeysReportsService';
import { Printer, FileSpreadsheet, Briefcase } from 'lucide-react';

interface StaffTeacherDemographicsReportProps {
  teachers: TeacherRecord[];
  timetableEntries: TimetableEntryItem[];
  academicYearName: string;
}

export function StaffTeacherDemographicsReport({
  teachers,
  timetableEntries,
  academicYearName,
}: StaffTeacherDemographicsReportProps) {
  const school = useSchoolSettings();

  const data = useMemo(
    () => computeStaffDemographics(teachers, timetableEntries),
    [teachers, timetableEntries]
  );

  const handleExportExcel = async () => {
    await exportStaffDemographicsToExcel({
      ministryLineKh: school.ministry_line_kh || 'ក្រសួងអប់រំ យុវជន និងកីឡា',
      departmentLineKh: school.department_line_kh || 'មន្ទីរអប់រំ យុវជន និងកីឡា',
      schoolNameKh: school.school_name_kh || 'អនុវិទ្យាល័យ',
      academicYearName,
      data,
    });
  };

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-4 rounded-2xl border border-slate-200 shadow-xs no-print">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-xl bg-indigo-100 text-indigo-800 flex items-center justify-center shrink-0">
            <Briefcase className="h-5 w-5" />
          </div>
          <div>
            <h3 className="font-bold text-slate-900 text-sm font-moul">
              ស្ថិតិ និងស្ថានភាពបុគ្គលិក-គ្រូបង្រៀន (ដើមឆ្នាំសិក្សា)
            </h3>
            <p className="text-xs text-slate-500">
              បូកសរុបតាមក្របខណ្ឌ កាំប្រាក់ មុខវិជ្ជាឯកទេស និងបន្ទុកម៉ោងបង្រៀនប្រចាំសប្ដាហ៍ពីកាលវិភាគ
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
            onClick={() => window.print()}
            className="text-xs font-semibold bg-blue-700 hover:bg-blue-800 text-white"
          >
            <Printer className="h-4 w-4 mr-1.5" />
            បោះពុម្ព (Print Landscape)
          </Button>
        </div>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 no-print">
        <Card className="border-slate-200 shadow-xs">
          <CardContent className="p-3.5">
            <span className="text-[11px] text-slate-500 font-medium block">គ្រូបង្រៀនសរុប</span>
            <span className="text-xl font-bold text-slate-900 mt-0.5 block">
              {toKhmerNum(data.totalTeachers)}{' '}
              <span className="text-xs font-normal text-slate-500">(ស្រី {toKhmerNum(data.totalFemale)})</span>
            </span>
          </CardContent>
        </Card>
        <Card className="border-slate-200 shadow-xs">
          <CardContent className="p-3.5">
            <span className="text-[11px] text-slate-500 font-medium block">គ្រូបន្ទុកថ្នាក់</span>
            <span className="text-xl font-bold text-blue-700 mt-0.5 block">
              {toKhmerNum(data.homeroomCount)} នាក់
            </span>
          </CardContent>
        </Card>
        <Card className="border-slate-200 shadow-xs">
          <CardContent className="p-3.5">
            <span className="text-[11px] text-slate-500 font-medium block">ឯកទេសសរុប</span>
            <span className="text-xl font-bold text-emerald-700 mt-0.5 block">
              {toKhmerNum(data.specialistStats.length)} មុខវិជ្ជា
            </span>
          </CardContent>
        </Card>
        <Card className="border-slate-200 shadow-xs">
          <CardContent className="p-3.5">
            <span className="text-[11px] text-slate-500 font-medium block">ម៉ោងបង្រៀនសរុប/សប្ដាហ៍</span>
            <span className="text-xl font-bold text-indigo-700 mt-0.5 block">
              {toKhmerNum(data.totalWeeklyPeriods)} ម៉ោង
            </span>
          </CardContent>
        </Card>
      </div>

      {/* Printable Sheet */}
      <div className="bg-white p-6 sm:p-8 rounded-2xl border border-slate-200 shadow-sm print-card space-y-6 overflow-x-auto">
        <div className="min-w-[820px] print:min-w-0 text-slate-900">
          {/* Header */}
          <div className="text-center space-y-0.5 mb-2">
            <h2 className="font-moul text-sm sm:text-base">ព្រះរាជាណាចក្រកម្ពុជា</h2>
            <h3 className="font-moul text-xs sm:text-sm">ជាតិ សាសនា ព្រះមហាក្សត្រ</h3>
          </div>
          <div className="text-left text-xs font-bold space-y-0.5 mb-3">
            <p>{school.ministry_line_kh || 'ក្រសួងអប់រំ យុវជន និងកីឡា'}</p>
            <p>{school.department_line_kh || 'មន្ទីរអប់រំ យុវជន និងកីឡា'}</p>
            <p>{school.school_name_kh || 'អនុវិទ្យាល័យ'}</p>
          </div>
          <div className="text-center mb-4">
            <h4 className="font-moul text-xs sm:text-sm">
              តារាងស្ថិតិ និងស្ថានភាពបុគ្គលិក-គ្រូបង្រៀន ឆ្នាំសិក្សា {toKhmerNum(academicYearName)}
            </h4>
          </div>

          {/* Two Summary Tables side-by-side */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-5">
            {/* By Framework */}
            <div>
              <h5 className="font-bold text-xs mb-1.5 text-slate-800">១. ស្ថិតិតាមក្របខណ្ឌ</h5>
              <table className="w-full border-collapse border border-slate-800 text-[11px] text-center">
                <thead>
                  <tr className="bg-amber-50 font-bold">
                    <th className="border border-slate-800 px-2 py-1 text-left">ក្របខណ្ឌ</th>
                    <th className="border border-slate-800 px-2 py-1">សរុប</th>
                    <th className="border border-slate-800 px-2 py-1">ស្រី</th>
                    <th className="border border-slate-800 px-2 py-1">ម៉ោង/សប្ដាហ៍</th>
                  </tr>
                </thead>
                <tbody>
                  {data.frameworkStats.map((f) => (
                    <tr key={f.framework}>
                      <td className="border border-slate-800 px-2 py-1 text-left">{f.framework}</td>
                      <td className="border border-slate-800 px-2 py-1 font-semibold tabular-nums">{f.total}</td>
                      <td className="border border-slate-800 px-2 py-1 tabular-nums">{f.female}</td>
                      <td className="border border-slate-800 px-2 py-1 tabular-nums">{f.totalWeeklyHours}</td>
                    </tr>
                  ))}
                  <tr className="bg-slate-100 font-bold">
                    <td className="border border-slate-800 px-2 py-1 text-left">សរុបរួម</td>
                    <td className="border border-slate-800 px-2 py-1 tabular-nums">{data.totalTeachers}</td>
                    <td className="border border-slate-800 px-2 py-1 tabular-nums">{data.totalFemale}</td>
                    <td className="border border-slate-800 px-2 py-1 tabular-nums">{data.totalWeeklyPeriods}</td>
                  </tr>
                </tbody>
              </table>
            </div>

            {/* By Specialist */}
            <div>
              <h5 className="font-bold text-xs mb-1.5 text-slate-800">២. ស្ថិតិតាមមុខវិជ្ជាឯកទេស</h5>
              <table className="w-full border-collapse border border-slate-800 text-[11px] text-center">
                <thead>
                  <tr className="bg-amber-50 font-bold">
                    <th className="border border-slate-800 px-2 py-1 text-left">ឯកទេសទី ១</th>
                    <th className="border border-slate-800 px-2 py-1">សរុប</th>
                    <th className="border border-slate-800 px-2 py-1">ស្រី</th>
                    <th className="border border-slate-800 px-2 py-1">ប្រុស</th>
                  </tr>
                </thead>
                <tbody>
                  {data.specialistStats.map((sp) => (
                    <tr key={sp.specialist}>
                      <td className="border border-slate-800 px-2 py-1 text-left">{sp.specialist}</td>
                      <td className="border border-slate-800 px-2 py-1 font-semibold tabular-nums">{sp.total}</td>
                      <td className="border border-slate-800 px-2 py-1 tabular-nums">{sp.female}</td>
                      <td className="border border-slate-800 px-2 py-1 tabular-nums">{sp.male}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Full Roster */}
          <h5 className="font-bold text-xs mb-1.5 text-slate-800">
            ៣. បញ្ជីរាយនាមគ្រូបង្រៀន និងបន្ទុកម៉ោងបង្រៀនជាក់ស្ដែង
          </h5>
          <table className="w-full border-collapse border border-slate-800 text-[11px] text-center">
            <thead>
              <tr className="bg-amber-50 font-bold">
                <th className="border border-slate-800 px-1.5 py-1.5">ល.រ</th>
                <th className="border border-slate-800 px-2 py-1.5">អត្តលេខបុគ្គលិក</th>
                <th className="border border-slate-800 px-2 py-1.5 text-left">គោត្តនាម និងនាម</th>
                <th className="border border-slate-800 px-1.5 py-1.5">ភេទ</th>
                <th className="border border-slate-800 px-1.5 py-1.5">ថ្ងៃកំណើត</th>
                <th className="border border-slate-800 px-2 py-1.5 text-left">ក្របខណ្ឌ</th>
                <th className="border border-slate-800 px-1.5 py-1.5">កាំប្រាក់</th>
                <th className="border border-slate-800 px-2 py-1.5 text-left">ឯកទេស (១/២)</th>
                <th className="border border-slate-800 px-2 py-1.5">បន្ទុកថ្នាក់</th>
                <th className="border border-slate-800 px-1.5 py-1.5">ម៉ោង/សប្ដាហ៍</th>
                <th className="border border-slate-800 px-2 py-1.5">ទូរស័ព្ទ</th>
              </tr>
            </thead>
            <tbody>
              {data.teacherRows.length === 0 ? (
                <tr>
                  <td colSpan={11} className="border border-slate-800 py-6 text-slate-400">
                    មិនទាន់មានទិន្នន័យគ្រូបង្រៀននៅឡើយទេ
                  </td>
                </tr>
              ) : (
                data.teacherRows.map((row, idx) => {
                  const t = row.teacher;
                  const rankStr = t.rank_level && t.salary_grade ? `${t.rank_level}-${t.salary_grade}` : t.salary_grade || '-';
                  return (
                    <tr key={t.id} className="hover:bg-slate-50/70">
                      <td className="border border-slate-800 px-1.5 py-1 tabular-nums">{idx + 1}</td>
                      <td className="border border-slate-800 px-2 py-1 font-mono text-[10px]">
                        {t.civil_servant_id || '-'}
                      </td>
                      <td className="border border-slate-800 px-2 py-1 text-left font-medium">{t.name_kh}</td>
                      <td className="border border-slate-800 px-1.5 py-1">{t.gender}</td>
                      <td className="border border-slate-800 px-1.5 py-1 tabular-nums">{t.dob || '-'}</td>
                      <td className="border border-slate-800 px-2 py-1 text-left">{t.framework || '-'}</td>
                      <td className="border border-slate-800 px-1.5 py-1">{rankStr}</td>
                      <td className="border border-slate-800 px-2 py-1 text-left">
                        {t.spec2 ? `${t.spec1} / ${t.spec2}` : t.spec1 || '-'}
                      </td>
                      <td className="border border-slate-800 px-2 py-1">
                        {t.homeroom ? <span className="font-semibold text-blue-700">បន្ទុក {t.homeroom}</span> : row.assignedClassesLabel}
                      </td>
                      <td className="border border-slate-800 px-1.5 py-1 font-bold text-indigo-700 tabular-nums">
                        {row.weeklyPeriods}
                      </td>
                      <td className="border border-slate-800 px-2 py-1 tabular-nums">{t.phone || '-'}</td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>

          {/* Signature */}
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
