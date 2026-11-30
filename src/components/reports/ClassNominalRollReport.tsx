import { useEffect, useMemo, useState } from 'react';
import { useSchoolSettings } from '@/hooks/useSchoolSettings';
import { toKhmerNum } from '@/lib/khmerNumerals';
import { Button } from '@/components/ui/button';
import { Select } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { StudentWithClass } from '@/services/studentsService';
import { ClassItem } from '@/services/classesService';
import {
  STUDENT_CONDITION_LABELS,
  deriveStudentCondition,
} from '@/types/database.types';
import { resolveAddress } from '@/data/cambodianAddresses';
import { batchResolveAddresses } from '@/services/addressService';
import { exportClassNominalRollToExcel } from '@/lib/moeysReportsService';
import { Printer, FileSpreadsheet, ClipboardList } from 'lucide-react';

interface ClassNominalRollReportProps {
  students: StudentWithClass[];
  classes: ClassItem[];
  academicYearName: string;
  homeroomOnly?: boolean;
}

export function ClassNominalRollReport({
  students,
  classes,
  academicYearName,
  homeroomOnly = false,
}: ClassNominalRollReportProps) {
  const school = useSchoolSettings();

  const [scope, setScope] = useState<string>(classes[0]?.id ? `class:${classes[0].id}` : 'all');
  const [conditionFilter, setConditionFilter] = useState<string>('all');
  const [includeDropped, setIncludeDropped] = useState<boolean>(false);
  const [addressMap, setAddressMap] = useState<Record<string, string>>({});

  useEffect(() => {
    const codes = students
      .flatMap((s) => [s.current_address_code, s.place_of_birth_code])
      .filter((c): c is string => Boolean(c));
    if (codes.length > 0) {
      batchResolveAddresses(codes).then(setAddressMap).catch(() => {});
    }
  }, [students]);

  const filteredStudents = useMemo(() => {
    const classById = new Map<string, ClassItem>();
    classes.forEach((c) => classById.set(c.id, c));

    return students
      .filter((s) => {
        const cls = s.class_id ? classById.get(s.class_id) : undefined;
        if (scope === 'grade_7' && cls?.grade_level !== 7) return false;
        if (scope === 'grade_8' && cls?.grade_level !== 8) return false;
        if (scope === 'grade_9' && cls?.grade_level !== 9) return false;
        if (scope.startsWith('class:') && s.class_id !== scope.slice(6)) return false;

        const cond = deriveStudentCondition({
          student_condition: s.student_condition,
          enrollment_type: s.enrollment_type,
          dropout_status: s.dropout_status,
          status: s.status,
        });

        if (!includeDropped) {
          if (
            s.status === 'dropped' ||
            s.dropout_status === 'dropout_sem1' ||
            s.dropout_status === 'dropout_sem2' ||
            s.dropout_status === 'transferred_out' ||
            cond === 'transferred_out'
          ) {
            return false;
          }
        }

        if (conditionFilter !== 'all' && cond !== conditionFilter) return false;
        return true;
      })
      .sort((a, b) => {
        const cCmp = (a.class_name || '').localeCompare(b.class_name || '');
        if (cCmp !== 0) return cCmp;
        return a.name_kh.localeCompare(b.name_kh);
      });
  }, [students, classes, scope, conditionFilter, includeDropped]);

  const scopeTitle = useMemo(() => {
    if (scope === 'all') return 'ទូទាំងសាលា';
    if (scope === 'grade_7') return 'កម្រិតថ្នាក់ទី ៧';
    if (scope === 'grade_8') return 'កម្រិតថ្នាក់ទី ៨';
    if (scope === 'grade_9') return 'កម្រិតថ្នាក់ទី ៩';
    if (scope.startsWith('class:')) {
      const cls = classes.find((c) => c.id === scope.slice(6));
      return cls ? `ថ្នាក់ទី ${cls.class_name}` : '';
    }
    return '';
  }, [scope, classes]);

  const stats = useMemo(() => {
    const total = filteredStudents.length;
    const female = filteredStudents.filter((s) => s.gender === 'ស្រី').length;
    const repeating = filteredStudents.filter((s) => s.enrollment_type === 'repeating').length;
    const newOrProm = total - repeating;
    return { total, female, repeating, newOrProm };
  }, [filteredStudents]);

  const selectedHomeroom = useMemo(() => {
    if (!scope.startsWith('class:')) return '';
    const cls = classes.find((c) => c.id === scope.slice(6));
    return cls?.homeroom || '';
  }, [scope, classes]);

  const handleExportExcel = async () => {
    await exportClassNominalRollToExcel({
      ministryLineKh: school.ministry_line_kh || 'ក្រសួងអប់រំ យុវជន និងកីឡា',
      departmentLineKh: school.department_line_kh || 'មន្ទីរអប់រំ យុវជន និងកីឡា',
      schoolNameKh: school.school_name_kh || 'អនុវិទ្យាល័យ',
      academicYearName,
      scopeTitle,
      students: filteredStudents,
      addressMap,
    });
  };

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 bg-white p-4 rounded-2xl border border-slate-200 shadow-xs no-print">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-xl bg-teal-100 text-teal-800 flex items-center justify-center shrink-0">
            <ClipboardList className="h-5 w-5" />
          </div>
          <div>
            <h3 className="font-bold text-slate-900 text-sm font-moul">
              បញ្ជីរាយនាមសិស្សផ្លូវការតាមថ្នាក់ (ដើមឆ្នាំសិក្សា)
            </h3>
            <p className="text-xs text-slate-500">
              បញ្ជីហៅឈ្មោះផ្លូវការសម្រាប់រក្សាទុកក្នុងថ្នាក់ ឬផ្ញើជូនការិយាល័យអប់រំ
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Select value={scope} onChange={(e) => setScope(e.target.value)} className="w-44 text-xs h-9">
            {!homeroomOnly && (
              <>
                <option value="all">គ្រប់ថ្នាក់ទូទាំងសាលា</option>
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
                <optgroup label="តាមថ្នាក់នីមួយៗ">
                  {classes.map((c) => (
                    <option key={c.id} value={`class:${c.id}`}>
                      ថ្នាក់ទី {c.class_name}
                    </option>
                  ))}
                </optgroup>
              )
            )}
          </Select>

          <Select
            value={conditionFilter}
            onChange={(e) => setConditionFilter(e.target.value)}
            className="w-44 text-xs h-9"
          >
            <option value="all">គ្រប់លក្ខខណ្ឌសិស្ស</option>
            <option value="new">ថ្មី (ថ្មី / ឡើងថ្នាក់)</option>
            <option value="repeating">ត្រួត</option>
            <option value="re_enrolled">ចូលរៀនវិញ</option>
            <option value="transferred_in">ផ្ទេរចូល</option>
            <option value="transferred_out">ផ្ទេរចេញ</option>
            <option value="dropout_sem1">បោះបង់ - ឆមាសទី ១</option>
            <option value="dropout_sem2">បោះបង់ - ឆមាសទី ២</option>
          </Select>

          <label className="flex items-center gap-1.5 text-xs text-slate-600 cursor-pointer px-2">
            <input
              type="checkbox"
              checked={includeDropped}
              onChange={(e) => setIncludeDropped(e.target.checked)}
              className="rounded border-slate-300 text-blue-600"
            />
            <span>រួមទាំងសិស្សបោះបង់</span>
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
              បញ្ជីរាយនាមសិស្សផ្លូវការ {scopeTitle} • ឆ្នាំសិក្សា {toKhmerNum(academicYearName)}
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
                <th className="border border-slate-800 px-2 py-1.5">លក្ខខណ្ឌសិស្ស</th>
                <th className="border border-slate-800 px-1.5 py-1.5">មកពីថ្នាក់</th>
                <th className="border border-slate-800 px-2 py-1.5 text-left">មកពីសាលា</th>
                <th className="border border-slate-800 px-2 py-1.5 text-left">ឈ្មោះឪពុក / ម្ដាយ</th>
                <th className="border border-slate-800 px-2 py-1.5 text-left">ទីលំនៅបច្ចុប្បន្ន</th>
                <th className="border border-slate-800 px-2 py-1.5">ទូរស័ព្ទ</th>
              </tr>
            </thead>
            <tbody>
              {filteredStudents.length === 0 ? (
                <tr>
                  <td colSpan={13} className="border border-slate-800 py-8 text-slate-400">
                    មិនមានទិន្នន័យសិស្សតាមតម្រងដែលបានជ្រើសរើសទេ
                  </td>
                </tr>
              ) : (
                filteredStudents.map((s, idx) => {
                  const cond = deriveStudentCondition({
                    student_condition: s.student_condition,
                    enrollment_type: s.enrollment_type,
                    dropout_status: s.dropout_status,
                    status: s.status,
                  });
                  const parents = [s.father_name, s.mother_name].filter(Boolean).join(' / ') || s.guardian_name || '-';
                  const addr =
                    (s.current_address_code && addressMap[s.current_address_code]) ||
                    resolveAddress(s.current_address_code) ||
                    '-';
                  return (
                    <tr key={s.id} className="hover:bg-slate-50/70">
                      <td className="border border-slate-800 px-1.5 py-1 tabular-nums">{idx + 1}</td>
                      <td className="border border-slate-800 px-2 py-1 font-mono text-[10px]">{s.student_code}</td>
                      <td className="border border-slate-800 px-2 py-1 text-left font-medium whitespace-nowrap">{s.name_kh}</td>
                      <td className="border border-slate-800 px-2 py-1 text-left text-slate-600">{s.name_en || '-'}</td>
                      <td className="border border-slate-800 px-1.5 py-1">{s.gender}</td>
                      <td className="border border-slate-800 px-2 py-1 tabular-nums">{s.dob || '-'}</td>
                      <td className="border border-slate-800 px-1.5 py-1 font-semibold">{s.class_name || '-'}</td>
                      <td className="border border-slate-800 px-2 py-1">
                        {cond === 'repeating' ? (
                          <Badge variant="outline" className="text-[10px] bg-amber-50 text-amber-800 border-amber-300">
                            {STUDENT_CONDITION_LABELS[cond]}
                          </Badge>
                        ) : (
                          <span className="text-slate-700">{STUDENT_CONDITION_LABELS[cond]}</span>
                        )}
                      </td>
                      <td className="border border-slate-800 px-1.5 py-1">{s.previous_grade || '-'}</td>
                      <td className="border border-slate-800 px-2 py-1 text-left">{s.previous_school || '-'}</td>
                      <td className="border border-slate-800 px-2 py-1 text-left">{parents}</td>
                      <td className="border border-slate-800 px-2 py-1 text-left text-[10px]">{addr}</td>
                      <td className="border border-slate-800 px-2 py-1 tabular-nums">{s.contact_number || '-'}</td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>

          <div className="mt-3 text-xs font-medium text-slate-800">
            សរុបសិស្សទាំងអស់៖ <strong>{toKhmerNum(stats.total)}</strong> នាក់ (ស្រី{' '}
            <strong>{toKhmerNum(stats.female)}</strong> នាក់) • សិស្សថ្មី/ឡើងថ្នាក់៖{' '}
            <strong>{toKhmerNum(stats.newOrProm)}</strong> នាក់ • សិស្សត្រួតថ្នាក់៖{' '}
            <strong>{toKhmerNum(stats.repeating)}</strong> នាក់
          </div>

          <div className="grid grid-cols-2 mt-6 text-xs text-center page-break-avoid">
            <div>
              <div className="h-[2.4em]" aria-hidden="true" />
              <p>បានឃើញ និងឯកភាព</p>
              <p className="font-moul font-bold mt-0.5">នាយកសាលា</p>
              <div className="h-12 flex items-end justify-center font-bold">{school.principal_name_kh || ''}</div>
            </div>
            <div>
              <p>ថ្ងៃ........................ ខែ................ ឆ្នាំ........... .....ស័ក ព.ស.២៥.......</p>
              <p>{school.school_name_kh || 'សាលារៀន'}, ថ្ងៃទី........ ខែ.......... ឆ្នាំ២០.......</p>
              <p className="font-moul font-bold mt-0.5">គ្រូបន្ទុកថ្នាក់ / អ្នកធ្វើតារាង</p>
              <div className="h-12 flex items-end justify-center font-bold">{selectedHomeroom}</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
