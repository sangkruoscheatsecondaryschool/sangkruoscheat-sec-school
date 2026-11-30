import { toKhmerNum } from '@/lib/khmerNumerals';
import { DailyDutyGroup, DEFAULT_DAYS } from '@/services/cleaningRosterService';

interface CleaningRosterPrintSheetProps {
  schoolNameKh?: string | null;
  principalNameKh?: string | null;
  className: string;
  homeroomTeacher?: string | null;
  academicYearName: string;
  totalStudents: number;
  femaleStudents: number;
  groups: DailyDutyGroup[];
  getStudentName: (id?: string | null) => string;
}

const SHORT_DAY_LABELS = [
  'ថ្ងៃចន្ទ',
  'ថ្ងៃអង្គារ',
  'ថ្ងៃពុធ',
  'ថ្ងៃព្រហស្បតិ៍',
  'ថ្ងៃសុក្រ',
  'ថ្ងៃសៅរ៍',
];

export function CleaningRosterPrintSheet({
  schoolNameKh,
  principalNameKh,
  className,
  homeroomTeacher,
  academicYearName,
  totalStudents,
  femaleStudents,
  groups,
  getStudentName,
}: CleaningRosterPrintSheetProps) {
  const maxAssignedInAnyGroup = groups.reduce((max, g) => {
    const count =
      (g?.leaderStudentId ? 1 : 0) +
      (g?.deputyStudentId ? 1 : 0) +
      (g?.memberStudentIds?.length || 0);
    return Math.max(max, count);
  }, 0);
  const totalRowsPerTable = Math.max(10, maxAssignedInAnyGroup);

  return (
    <div className="bg-white text-slate-900 w-full space-y-2.5">
      {/* Top Kingdom Header */}
      <div className="text-center leading-snug">
        <p className="font-moul text-[13px] text-blue-900">ព្រះរាជាណាចក្រកម្ពុជា</p>
        <p className="font-moul text-[12px] text-blue-900">ជាតិ សាសនា ព្រះមហាក្សត្រ</p>
        <p className="text-[11px] text-slate-700 tracking-widest mt-0.5">❦ ❧ ❦</p>
      </div>

      {/* Left School Info + Center Title */}
      <div className="grid grid-cols-3 items-start gap-2 pt-0.5">
        <div className="text-left space-y-0.5">
          <p className="font-moul text-[11px] text-slate-900 leading-snug">
            {schoolNameKh || 'អនុវិទ្យាល័យ'}
          </p>
          <p className="text-[10.5px] font-semibold text-blue-800">
            សិស្សសរុប ៖ {toKhmerNum(totalStudents)} នាក់ / ស្រី ៖ {toKhmerNum(femaleStudents)} នាក់
          </p>
        </div>

        <div className="text-center space-y-0.5">
          <h2 className="font-moul text-[13px] text-blue-700 leading-snug">
            វេនសម្អាតប្រចាំសប្តាហ៍ ថ្នាក់ទី{className}
          </h2>
          <p className="text-[11px] font-bold text-blue-700">
            ឆ្នាំសិក្សា {toKhmerNum(academicYearName)}
          </p>
        </div>

        <div />
      </div>

      {/* 3x2 Grid of 6 Cleaning Groups */}
      <div className="grid grid-cols-1 sm:grid-cols-3 print:grid-cols-3 gap-2.5 pt-1">
        {DEFAULT_DAYS.map((d, idx) => {
          const grp = groups[idx];
          const leaderName = grp?.leaderStudentId ? getStudentName(grp.leaderStudentId) : '';
          const deputyName = grp?.deputyStudentId ? getStudentName(grp.deputyStudentId) : '';
          const members = (grp?.memberStudentIds || []).map((id) => getStudentName(id)).filter(Boolean);

          const rows: { num: string; name: string; role: string }[] = [];
          rows.push({
            num: leaderName ? toKhmerNum(1) : '',
            name: leaderName,
            role: 'ប្រធានក្រុម',
          });
          rows.push({
            num: deputyName ? toKhmerNum(leaderName ? 2 : 1) : '',
            name: deputyName,
            role: 'អនុប្រធានក្រុម',
          });

          let runningNum = (leaderName ? 1 : 0) + (deputyName ? 1 : 0);
          members.forEach((mName) => {
            runningNum += 1;
            rows.push({
              num: toKhmerNum(runningNum),
              name: mName,
              role: 'សមាជិក',
            });
          });

          // Pad up to 7 labeled rows, then blank rows up to totalRowsPerTable
          while (rows.length < totalRowsPerTable) {
            rows.push({
              num: '',
              name: '',
              role: rows.length < 7 ? 'សមាជិក' : '',
            });
          }

          return (
            <table
              key={d.dayOfWeek}
              className="w-full border-collapse border border-slate-800 text-[10.5px] break-inside-avoid"
            >
              <thead>
                <tr>
                  <th
                    colSpan={3}
                    className="border border-slate-800 bg-[#FEF3C7] print:bg-[#FEF3C7] py-1 px-1.5 text-center font-moul text-[11px] text-blue-800"
                  >
                    ក្រុមទី{toKhmerNum(idx + 1)} ({SHORT_DAY_LABELS[idx] || d.dayNameKh})
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r, rIdx) => (
                  <tr key={rIdx} className="h-[21px]">
                    <td className="border border-slate-800 w-6 text-center font-sans text-slate-700 px-0.5">
                      {r.num}
                    </td>
                    <td className="border border-slate-800 px-1.5 text-left font-medium text-slate-900 truncate max-w-[110px]">
                      {r.name}
                    </td>
                    <td className="border border-slate-800 w-[78px] px-1 text-left text-[10px] text-slate-700 whitespace-nowrap">
                      {r.role}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          );
        })}
      </div>

      {/* Official 2-Column Footer */}
      <div className="grid grid-cols-2 gap-6 pt-3 text-center text-[11px] break-inside-avoid">
        <div>
          <div className="h-[2.4em]" aria-hidden="true" />
          <p className="font-bold text-slate-900">បានឃើញ និងឯកភាព</p>
          <p className="font-moul text-blue-800 mt-0.5">នាយកសាលា</p>
          <div className="h-12 flex items-end justify-center font-moul text-xs text-blue-900">
            {principalNameKh || ''}
          </div>
        </div>

        <div>
          <p className="text-[10.5px] text-slate-800">
            ថ្ងៃ........................ ខែ................ ឆ្នាំ........... .....ស័ក ព.ស.២៥.......
          </p>
          <p className="text-[10.5px] text-slate-800">
            {schoolNameKh || 'អនុវិទ្យាល័យ'}, ថ្ងៃទី........ ខែ.......... ឆ្នាំ២០.......
          </p>
          <p className="font-moul text-slate-900 mt-0.5">គ្រូប្រចាំថ្នាក់</p>
          <div className="h-12 flex items-end justify-center font-moul text-xs text-blue-900">
            {homeroomTeacher || ''}
          </div>
        </div>
      </div>
    </div>
  );
}
