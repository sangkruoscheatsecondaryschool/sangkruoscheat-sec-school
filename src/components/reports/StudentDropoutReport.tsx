import { useMemo } from 'react';
import { useSchoolSettings } from '@/hooks/useSchoolSettings';
import { toKhmerNum } from '@/lib/khmerNumerals';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { StudentWithClass } from '@/services/studentsService';
import {
  Printer,
  FileSpreadsheet,
  UserX,
} from 'lucide-react';
import ExcelJS from 'exceljs';

interface StudentDropoutReportProps {
  students: StudentWithClass[];
  academicYearName: string;
}

export function StudentDropoutReport({
  students,
  academicYearName,
}: StudentDropoutReportProps) {
  const school = useSchoolSettings();

  // Filter dropouts
  const dropouts = useMemo(() => {
    return students.filter(
      (s) =>
        s.dropout_status === 'dropout_sem1' ||
        s.dropout_status === 'dropout_sem2' ||
        s.status === 'dropped'
    );
  }, [students]);

  const sem1Dropouts = useMemo(
    () => dropouts.filter((s) => s.dropout_status === 'dropout_sem1' || s.dropout_semester === 1),
    [dropouts]
  );

  const sem2Dropouts = useMemo(
    () => dropouts.filter((s) => s.dropout_status === 'dropout_sem2' || s.dropout_semester === 2),
    [dropouts]
  );

  const totalStudents = students.length || 1;
  const dropoutRate = ((dropouts.length / totalStudents) * 100).toFixed(1);

  // Group by grade
  const gradeDropouts = useMemo(() => {
    const map: Record<number, { total: number; female: number; sem1: number; sem2: number }> = {
      7: { total: 0, female: 0, sem1: 0, sem2: 0 },
      8: { total: 0, female: 0, sem1: 0, sem2: 0 },
      9: { total: 0, female: 0, sem1: 0, sem2: 0 },
    };

    dropouts.forEach((s) => {
      let g = s.grade_level;
      if (!g && s.class_name) {
        const m = s.class_name.match(/\d+/);
        if (m) g = parseInt(m[0], 10);
      }
      if (!g || g < 7 || g > 9) g = 7;

      map[g].total++;
      if (s.gender === 'ស្រី') map[g].female++;
      if (s.dropout_status === 'dropout_sem1' || s.dropout_semester === 1) map[g].sem1++;
      if (s.dropout_status === 'dropout_sem2' || s.dropout_semester === 2) map[g].sem2++;
    });

    return map;
  }, [dropouts]);

  const handleExportExcel = async () => {
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet('ស្ថិតិសិស្សបោះបង់');

    sheet.addRow([school.school_name_kh || 'សាលារៀន']);
    sheet.addRow([`របាយការណ៍សិស្សបោះបង់ការសិក្សា ឆ្នាំសិក្សា ${academicYearName}`]);
    sheet.addRow([]);

    sheet.addRow(['ល.រ', 'អត្តលេខ', 'គោត្តនាម និងនាម', 'ភេទ', 'ថ្នាក់', 'ឆមាសបោះបង់', 'មូលហេតុ', 'លេខទូរស័ព្ទ']);

    dropouts.forEach((s, idx) => {
      sheet.addRow([
        idx + 1,
        s.student_code,
        s.name_kh,
        s.gender,
        s.class_name || 'ថ្នាក់',
        s.dropout_status === 'dropout_sem1' ? 'ឆមាសទី ១' : s.dropout_status === 'dropout_sem2' ? 'ឆមាសទី ២' : 'បោះបង់',
        s.dropout_reason || 'មិនបានបញ្ជាក់',
        s.contact_number || '',
      ]);
    });

    const buffer = await workbook.xlsx.writeBuffer();
    const blob = new Blob([buffer as any], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `របាយការណ៍សិស្សបោះបង់_${academicYearName}.xlsx`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-4 rounded-2xl border border-slate-200 shadow-xs no-print">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-xl bg-rose-100 text-rose-800 flex items-center justify-center font-bold">
            <UserX className="h-5 w-5" />
          </div>
          <div>
            <h3 className="font-bold text-slate-900 text-sm font-moul">
              របាយការណ៍សិស្សបោះបង់ការសិក្សា (Dropout Report)
            </h3>
            <p className="text-xs text-slate-500">
              តាមដានស្ថានភាពសិស្សបោះបង់តាមឆមាសទី ១ ឆមាសទី ២ និងមូលហេតុ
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
            បោះពុម្ព (Print)
          </Button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 no-print">
        <Card className="border-slate-200 shadow-xs">
          <CardContent className="p-3.5">
            <span className="text-[11px] text-slate-500 font-medium block">សិស្សបោះបង់សរុប</span>
            <span className="text-xl font-bold font-mono text-rose-700 mt-0.5 block">
              {toKhmerNum(dropouts.length)}{' '}
              <span className="text-xs font-sans text-rose-500 font-normal">
                ({toKhmerNum(dropoutRate)}%)
              </span>
            </span>
          </CardContent>
        </Card>

        <Card className="border-slate-200 shadow-xs">
          <CardContent className="p-3.5">
            <span className="text-[11px] text-slate-500 font-medium block">បោះបង់ឆមាសទី ១</span>
            <span className="text-xl font-bold font-mono text-rose-800 mt-0.5 block">
              {toKhmerNum(sem1Dropouts.length)} <span className="text-xs font-sans text-slate-500 font-normal">នាក់</span>
            </span>
          </CardContent>
        </Card>

        <Card className="border-slate-200 shadow-xs">
          <CardContent className="p-3.5">
            <span className="text-[11px] text-slate-500 font-medium block">បោះបង់ឆមាសទី ២</span>
            <span className="text-xl font-bold font-mono text-amber-700 mt-0.5 block">
              {toKhmerNum(sem2Dropouts.length)} <span className="text-xs font-sans text-slate-500 font-normal">នាក់</span>
            </span>
          </CardContent>
        </Card>

        <Card className="border-slate-200 shadow-xs">
          <CardContent className="p-3.5">
            <span className="text-[11px] text-slate-500 font-medium block">សិស្សស្រីបោះបង់</span>
            <span className="text-xl font-bold font-mono text-pink-700 mt-0.5 block">
              {toKhmerNum(dropouts.filter((s) => s.gender === 'ស្រី').length)}{' '}
              <span className="text-xs font-sans text-slate-500 font-normal">នាក់</span>
            </span>
          </CardContent>
        </Card>
      </div>

      {/* Printable Sheet */}
      <div className="bg-white p-6 sm:p-8 rounded-2xl border border-slate-200 shadow-sm print:p-0 print:border-none print:shadow-none space-y-6">
        {/* Ministry Header */}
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
              <p>ក្រសួងអប់រំ យុវជន និងកីឡា</p>
              <p className="font-moul text-slate-900">{school.school_name_kh || 'អនុវិទ្យាល័យ'}</p>
            </div>
            <div className="text-right space-y-0.5 pt-2 sm:pt-0">
              <p>ឆ្នាំសិក្សា៖ <span className="font-bold text-slate-900">{academicYearName}</span></p>
            </div>
          </div>
        </div>

        <div className="text-center">
          <h3 className="font-moul text-base text-slate-900">
            របាយការណ៍បូកសរុបសិស្សបោះបង់ការសិក្សា
          </h3>
        </div>

        {/* 1. Summary by Grade Table */}
        <div className="space-y-2">
          <h4 className="font-bold text-xs text-slate-800 font-moul">
            ក. តារាងស្ថិតិសិស្សបោះបង់តាមកម្រិតថ្នាក់
          </h4>
          <table className="w-full border-collapse border border-slate-800 text-xs text-center">
            <thead>
              <tr className="bg-slate-100 font-bold">
                <th className="border border-slate-700 py-1.5 px-2">កម្រិតថ្នាក់</th>
                <th className="border border-slate-700 py-1.5 px-2">សរុបបោះបង់</th>
                <th className="border border-slate-700 py-1.5 px-2 text-pink-700">ស្រី</th>
                <th className="border border-slate-700 py-1.5 px-2">ឆមាសទី ១</th>
                <th className="border border-slate-700 py-1.5 px-2">ឆមាសទី ២</th>
              </tr>
            </thead>
            <tbody>
              {[7, 8, 9].map((g) => (
                <tr key={g} className="font-mono">
                  <td className="border border-slate-700 py-1.5 font-sans font-bold text-slate-900">
                    ថ្នាក់ទី {toKhmerNum(g)}
                  </td>
                  <td className="border border-slate-700 py-1.5">
                    {toKhmerNum(gradeDropouts[g].total)}
                  </td>
                  <td className="border border-slate-700 py-1.5 text-pink-700">
                    {toKhmerNum(gradeDropouts[g].female)}
                  </td>
                  <td className="border border-slate-700 py-1.5">
                    {toKhmerNum(gradeDropouts[g].sem1)}
                  </td>
                  <td className="border border-slate-700 py-1.5">
                    {toKhmerNum(gradeDropouts[g].sem2)}
                  </td>
                </tr>
              ))}
              <tr className="bg-slate-200/80 font-bold font-mono">
                <td className="border border-slate-700 py-1.5 font-moul font-normal text-slate-950">
                  សរុប
                </td>
                <td className="border border-slate-700 py-1.5">{toKhmerNum(dropouts.length)}</td>
                <td className="border border-slate-700 py-1.5 text-pink-800">
                  {toKhmerNum(dropouts.filter((s) => s.gender === 'ស្រី').length)}
                </td>
                <td className="border border-slate-700 py-1.5">{toKhmerNum(sem1Dropouts.length)}</td>
                <td className="border border-slate-700 py-1.5">{toKhmerNum(sem2Dropouts.length)}</td>
              </tr>
            </tbody>
          </table>
        </div>

        {/* 2. Detailed Roster of Dropouts */}
        <div className="space-y-2 pt-2">
          <h4 className="font-bold text-xs text-slate-800 font-moul">
            ខ. បញ្ជីរាយនាមសិស្សបោះបង់ការសិក្សាជាក់ស្តែង
          </h4>
          <table className="w-full border-collapse border border-slate-800 text-xs">
            <thead>
              <tr className="bg-slate-100 font-bold text-center">
                <th className="border border-slate-700 py-1.5 px-2 w-12">ល.រ</th>
                <th className="border border-slate-700 py-1.5 px-2">អត្តលេខ</th>
                <th className="border border-slate-700 py-1.5 px-2 text-left">គោត្តនាម និងនាម</th>
                <th className="border border-slate-700 py-1.5 px-2 w-14">ភេទ</th>
                <th className="border border-slate-700 py-1.5 px-2 w-16">ថ្នាក់</th>
                <th className="border border-slate-700 py-1.5 px-2">ឆមាសបោះបង់</th>
                <th className="border border-slate-700 py-1.5 px-2 text-left">មូលហេតុបោះបង់</th>
              </tr>
            </thead>
            <tbody>
              {dropouts.map((s, idx) => (
                <tr key={s.id} className="hover:bg-slate-50">
                  <td className="border border-slate-700 py-1.5 text-center font-mono text-slate-500">
                    {toKhmerNum(idx + 1)}
                  </td>
                  <td className="border border-slate-700 py-1.5 text-center font-mono text-blue-700 font-medium">
                    {s.student_code}
                  </td>
                  <td className="border border-slate-700 py-1.5 px-2 font-semibold text-slate-900">
                    {s.name_kh}
                  </td>
                  <td className="border border-slate-700 py-1.5 text-center">
                    <span className={s.gender === 'ស្រី' ? 'text-pink-700 font-semibold' : ''}>
                      {s.gender}
                    </span>
                  </td>
                  <td className="border border-slate-700 py-1.5 text-center font-bold">
                    {s.class_name || '7A'}
                  </td>
                  <td className="border border-slate-700 py-1.5 text-center">
                    {s.dropout_status === 'dropout_sem1' ? (
                      <Badge className="bg-rose-100 text-rose-800 border-rose-300 text-[10px]">
                        ឆមាសទី ១
                      </Badge>
                    ) : s.dropout_status === 'dropout_sem2' ? (
                      <Badge className="bg-amber-100 text-amber-800 border-amber-300 text-[10px]">
                        ឆមាសទី ២
                      </Badge>
                    ) : (
                      <Badge variant="outline" className="text-[10px]">
                        បោះបង់
                      </Badge>
                    )}
                  </td>
                  <td className="border border-slate-700 py-1.5 px-2 text-slate-700 text-[11px]">
                    {s.dropout_reason || 'មិនបានបញ្ជាក់'}
                  </td>
                </tr>
              ))}
              {dropouts.length === 0 && (
                <tr>
                  <td colSpan={7} className="border border-slate-700 py-8 text-center text-slate-400 italic">
                    ពុំមានសិស្សបោះបង់ការសិក្សាឡើយក្នុងឆ្នាំសិក្សានេះ
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Signatures */}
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
            <p className="font-moul pt-1 text-slate-900">អ្នករៀបចំរបាយការណ៍</p>
            <div className="h-16" />
            <p className="font-moul text-slate-900">........................................</p>
          </div>
        </div>
      </div>
    </div>
  );
}
