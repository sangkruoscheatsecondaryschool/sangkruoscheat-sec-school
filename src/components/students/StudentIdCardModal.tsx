import { useState, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import QRCode from 'qrcode';
import { StudentWithClass } from '@/services/studentsService';
import { useSchoolSettings } from '@/hooks/useSchoolSettings';
import { useSchoolLogo } from '@/hooks/useSchoolLogo';
import { toKhmerNum, formatDobDDMMYYYY } from '@/lib/khmerNumerals';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  X,
  Printer,
  QrCode,
  Users,
  Sparkles,
  Shield,
} from 'lucide-react';

interface StudentIdCardModalProps {
  open: boolean;
  onClose: () => void;
  students: StudentWithClass[];
  initialStudent?: StudentWithClass | null;
  academicYearName: string;
}

export function StudentIdCardModal({
  open,
  onClose,
  students,
  initialStudent,
  academicYearName,
}: StudentIdCardModalProps) {
  const school = useSchoolSettings();
  const schoolLogo = useSchoolLogo();

  const [selectedStudentId, setSelectedStudentId] = useState<string>(
    initialStudent?.id || students[0]?.id || ''
  );
  const [printMode, setPrintMode] = useState<'single' | 'all'>('single');
  const [cardSide, setCardSide] = useState<'front' | 'back' | 'both'>('both');
  const [qrCodes, setQrCodes] = useState<Record<string, string>>({});
  const [, setIsGenerating] = useState(false);

  useEffect(() => {
    if (initialStudent) {
      setSelectedStudentId(initialStudent.id);
      setPrintMode('single');
    } else if (students.length > 0 && !selectedStudentId) {
      setSelectedStudentId(students[0].id);
    }
  }, [initialStudent, students]);

  // Generate QR Codes for students
  useEffect(() => {
    if (!open || students.length === 0) return;

    let active = true;
    setIsGenerating(true);

    async function generateAllQrs() {
      const targetStudents = printMode === 'single'
        ? students.filter((s) => s.id === selectedStudentId)
        : students;

      const results: Record<string, string> = {};
      for (const s of targetStudents) {
        try {
          const dobParam = s.dob ? `&dob=${encodeURIComponent(s.dob)}` : '';
          const publicUrl = `${window.location.origin}/public?studentCode=${encodeURIComponent(s.student_code)}${dobParam}`;
          const qr = await QRCode.toDataURL(publicUrl, {
            width: 160,
            margin: 1,
            color: {
              dark: '#1e3a8a',
              light: '#ffffff',
            },
          });
          results[s.id] = qr;
        } catch (err) {
          console.warn('QR generation error for student', s.id, err);
        }
      }

      if (active) {
        setQrCodes((prev) => ({ ...prev, ...results }));
        setIsGenerating(false);
      }
    }

    generateAllQrs();

    return () => {
      active = false;
    };
  }, [open, students, selectedStudentId, printMode]);

  const currentStudent = students.find((s) => s.id === selectedStudentId) || students[0];
  const studentsToPrint = printMode === 'single'
    ? (currentStudent ? [currentStudent] : [])
    : students;

  // Flatten cards for batch printing so each card is an individual grid cell without horizontal overflow
  const printableBatchCards = useMemo(() => {
    const list: { key: string; student: StudentWithClass; side: 'front' | 'back' }[] = [];
    studentsToPrint.forEach((s) => {
      if (cardSide === 'front' || cardSide === 'both') {
        list.push({ key: `${s.id}-front`, student: s, side: 'front' });
      }
      if (cardSide === 'back' || cardSide === 'both') {
        list.push({ key: `${s.id}-back`, student: s, side: 'back' });
      }
    });
    return list;
  }, [studentsToPrint, cardSide]);

  if (!open) return null;

  const handleTriggerPrint = () => {
    window.print();
  };

  return (
    <>
      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-2 sm:p-4 backdrop-blur-xs animate-in fade-in duration-150 overflow-y-auto no-print"
        onClick={onClose}
      >
      <div
        className="w-full max-w-5xl rounded-3xl bg-white shadow-2xl border border-slate-200 overflow-hidden my-auto flex flex-col max-h-[95vh] animate-in zoom-in-95 duration-150"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4 bg-slate-50/70 no-print">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-2xl bg-blue-700 text-white flex items-center justify-center shadow-md shadow-blue-500/20">
              <QrCode className="h-5 w-5" />
            </div>
            <div>
              <h3 className="font-bold text-slate-900 font-moul text-sm sm:text-base">
                បោះពុម្ពប័ណ្ណសម្គាល់ខ្លួនសិស្ស (Student ID Card)
              </h3>
              <p className="text-xs text-slate-500">
                កាតស្តង់ដារ CR80 (54mm × 85.6mm) បំពាក់ QR Code ស្កេនមើលលទ្ធផលសិក្សា
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Button
              size="sm"
              onClick={handleTriggerPrint}
              className="bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold px-4 shadow-sm"
            >
              <Printer className="h-4 w-4 mr-1.5" />
              បោះពុម្ព (Print)
            </Button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 transition-colors"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Toolbar / Options */}
        <div className="border-b border-slate-100 bg-white px-6 py-3 flex flex-wrap items-center justify-between gap-3 text-xs no-print">
          {/* Print Scope */}
          <div className="flex items-center gap-2">
            <span className="font-semibold text-slate-700">របៀបបោះពុម្ព៖</span>
            <div className="inline-flex rounded-xl bg-slate-100 p-0.5">
              <button
                type="button"
                onClick={() => setPrintMode('single')}
                className={`px-3 py-1.5 rounded-lg font-medium transition-all ${
                  printMode === 'single'
                    ? 'bg-white text-blue-700 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                សិស្សម្នាក់
              </button>
              <button
                type="button"
                onClick={() => setPrintMode('all')}
                className={`px-3 py-1.5 rounded-lg font-medium transition-all ${
                  printMode === 'all'
                    ? 'bg-white text-blue-700 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                សិស្សទាំង {toKhmerNum(students.length)} នាក់ (Batch A4)
              </button>
            </div>
          </div>

          {/* Student Picker (when single) */}
          {printMode === 'single' && (
            <div className="flex items-center gap-2">
              <span className="font-semibold text-slate-700">ជ្រើសរើសសិស្ស៖</span>
              <select
                value={selectedStudentId}
                onChange={(e) => setSelectedStudentId(e.target.value)}
                className="text-xs border border-slate-200 rounded-xl px-3 py-1.5 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                {students.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.student_code} - {s.name_kh} ({s.gender})
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Card Side Toggle */}
          <div className="flex items-center gap-2">
            <span className="font-semibold text-slate-700">ផ្ទៃប័ណ្ណ៖</span>
            <div className="inline-flex rounded-xl bg-slate-100 p-0.5">
              <button
                type="button"
                onClick={() => setCardSide('front')}
                className={`px-2.5 py-1 rounded-lg ${
                  cardSide === 'front' ? 'bg-white text-blue-700 shadow-xs font-semibold' : 'text-slate-600'
                }`}
              >
                ខាងមុខ
              </button>
              <button
                type="button"
                onClick={() => setCardSide('back')}
                className={`px-2.5 py-1 rounded-lg ${
                  cardSide === 'back' ? 'bg-white text-blue-700 shadow-xs font-semibold' : 'text-slate-600'
                }`}
              >
                ខាងក្រោយ
              </button>
              <button
                type="button"
                onClick={() => setCardSide('both')}
                className={`px-2.5 py-1 rounded-lg ${
                  cardSide === 'both' ? 'bg-white text-blue-700 shadow-xs font-semibold' : 'text-slate-600'
                }`}
              >
                មុខ & ក្រោយ
              </button>
            </div>
          </div>
        </div>

        {/* Card Preview & Print Area */}
        <div id="id-card-print-area" className="p-4 sm:p-6 overflow-y-auto flex-1 bg-slate-100/60 print:bg-white print:p-0">
          <style>{`
            @media print {
              @page {
                size: A4 portrait;
                margin: 1cm;
              }
              body {
                background: white !important;
                -webkit-print-color-adjust: exact !important;
                print-color-adjust: exact !important;
              }
              .no-print {
                display: none !important;
              }
              #id-card-print-area {
                position: static !important;
                overflow: visible !important;
                background: white !important;
                padding: 0 !important;
                margin: 0 !important;
              }
              .id-card-print-grid {
                display: grid !important;
                grid-template-columns: repeat(2, 340px) !important;
                justify-content: center !important;
                gap: 6mm 6mm !important;
                margin: 0 auto !important;
                padding: 0 !important;
              }
              .id-card-wrapper {
                break-inside: avoid !important;
                page-break-inside: avoid !important;
                margin-bottom: 2mm !important;
              }
            }
          `}</style>

          {printMode === 'single' && currentStudent ? (
            <div className="flex flex-col md:flex-row items-center justify-center gap-8 py-4">
              {(cardSide === 'front' || cardSide === 'both') && (
                <div>
                  <p className="text-center text-xs font-semibold text-slate-500 mb-2 no-print">ផ្ទៃខាងមុខ (Front)</p>
                  <StudentCardFront
                    student={currentStudent}
                    school={school}
                    schoolLogo={schoolLogo}
                    qrDataUrl={qrCodes[currentStudent.id]}
                    academicYearName={academicYearName}
                  />
                </div>
              )}
              {(cardSide === 'back' || cardSide === 'both') && (
                <div>
                  <p className="text-center text-xs font-semibold text-slate-500 mb-2 no-print">ផ្ទៃខាងក្រោយ (Back)</p>
                  <StudentCardBack
                    student={currentStudent}
                    school={school}
                    schoolLogo={schoolLogo}
                    academicYearName={academicYearName}
                  />
                </div>
              )}
            </div>
          ) : (
            // Batch Mode: Grid of cards aligned for A4 printing (No overlapping)
            <div className="space-y-6">
              <div className="bg-blue-50 border border-blue-200 rounded-2xl p-3 text-xs text-blue-800 flex items-center justify-between no-print">
                <span className="flex items-center gap-2">
                  <Sparkles className="h-4 w-4 text-blue-600 shrink-0" />
                  <span>
                    តម្រៀបជាទម្រង់ A4 ស្តង់ដារ (៨ ប័ណ្ណក្នុងមួយសន្លឹក) បែងចែកជួរដេក និងជួរឈរត្រឹមត្រូវ គ្មានការជាន់គ្នាឡើយ។
                  </span>
                </span>
                <Badge variant="outline" className="bg-white border-blue-300 text-blue-700 font-mono">
                  {toKhmerNum(printableBatchCards.length)} ផ្ទៃប័ណ្ណ ({toKhmerNum(studentsToPrint.length)} នាក់)
                </Badge>
              </div>

              <div className="id-card-print-grid grid grid-cols-1 md:grid-cols-2 gap-6 justify-items-center print:grid-cols-2 print:gap-4 print:p-0">
                {printableBatchCards.map((item) => (
                  <div key={item.key} className="id-card-wrapper break-inside-avoid page-break-inside-avoid flex flex-col items-center">
                    <div className="text-[10px] text-slate-400 mb-1 no-print font-sans flex items-center gap-1.5">
                      <span className="font-semibold text-slate-600">{item.student.name_kh}</span>
                      <span>({item.side === 'front' ? 'ផ្ទៃខាងមុខ' : 'ផ្ទៃខាងក្រោយ'})</span>
                    </div>
                    {item.side === 'front' ? (
                      <StudentCardFront
                        student={item.student}
                        school={school}
                        schoolLogo={schoolLogo}
                        qrDataUrl={qrCodes[item.student.id]}
                        academicYearName={academicYearName}
                      />
                    ) : (
                      <StudentCardBack
                        student={item.student}
                        school={school}
                        schoolLogo={schoolLogo}
                        academicYearName={academicYearName}
                      />
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="border-t border-slate-100 px-6 py-3 bg-white flex items-center justify-between text-xs text-slate-500 no-print">
          <span>
            ទំហំកាត៖ <strong className="text-slate-800 font-mono">54mm × 85.6mm</strong> (CR80 Standard ID)
          </span>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={onClose} className="text-xs">
              បិទ
            </Button>
            <Button
              size="sm"
              onClick={handleTriggerPrint}
              className="bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold"
            >
              <Printer className="h-4 w-4 mr-1.5" />
              បោះពុម្ពឥឡូវនេះ
            </Button>
          </div>
        </div>
      </div>
    </div>

    {typeof document !== 'undefined' &&
      createPortal(
        <div id="id-card-portal-print" className="hidden print:block bg-white">
          <style>{`
            @media print {
              @page {
                size: A4 portrait;
                margin: 1cm;
              }
              html, body {
                background: white !important;
                margin: 0 !important;
                padding: 0 !important;
                -webkit-print-color-adjust: exact !important;
                print-color-adjust: exact !important;
              }
              #root {
                display: none !important;
              }
              #id-card-portal-print {
                display: block !important;
                width: 100% !important;
                background: white !important;
              }
              .id-card-print-grid {
                display: grid !important;
                grid-template-columns: repeat(2, 340px) !important;
                justify-content: center !important;
                gap: 6mm 6mm !important;
                margin: 0 auto !important;
                padding: 0 !important;
              }
              .id-card-single-row {
                display: flex !important;
                flex-direction: row !important;
                justify-content: center !important;
                align-items: flex-start !important;
                gap: 8mm !important;
                padding-top: 6mm !important;
              }
              .id-card-wrapper {
                break-inside: avoid !important;
                page-break-inside: avoid !important;
              }
            }
          `}</style>

          {printMode === 'single' && currentStudent ? (
            <div className="id-card-single-row">
              {(cardSide === 'front' || cardSide === 'both') && (
                <div className="id-card-wrapper">
                  <StudentCardFront
                    student={currentStudent}
                    school={school}
                    schoolLogo={schoolLogo}
                    qrDataUrl={qrCodes[currentStudent.id]}
                    academicYearName={academicYearName}
                  />
                </div>
              )}
              {(cardSide === 'back' || cardSide === 'both') && (
                <div className="id-card-wrapper">
                  <StudentCardBack
                    student={currentStudent}
                    school={school}
                    schoolLogo={schoolLogo}
                    academicYearName={academicYearName}
                  />
                </div>
              )}
            </div>
          ) : (
            <div className="id-card-print-grid">
              {printableBatchCards.map((item) => (
                <div key={item.key} className="id-card-wrapper flex flex-col items-center">
                  {item.side === 'front' ? (
                    <StudentCardFront
                      student={item.student}
                      school={school}
                      schoolLogo={schoolLogo}
                      qrDataUrl={qrCodes[item.student.id]}
                      academicYearName={academicYearName}
                    />
                  ) : (
                    <StudentCardBack
                      student={item.student}
                      school={school}
                      schoolLogo={schoolLogo}
                      academicYearName={academicYearName}
                    />
                  )}
                </div>
              ))}
            </div>
          )}
        </div>,
        document.body
      )}
    </>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// CARD FRONT COMPONENT (54mm x 85.6mm equivalent)
// ─────────────────────────────────────────────────────────────────────────────
interface CardFrontProps {
  student: StudentWithClass;
  school: any;
  schoolLogo: string | null;
  qrDataUrl?: string;
  academicYearName: string;
}

function StudentCardFront({
  student,
  school,
  schoolLogo,
  qrDataUrl,
  academicYearName,
}: CardFrontProps) {
  return (
    <div
      className="relative w-[340px] h-[216px] rounded-2xl bg-white text-slate-900 shadow-lg border border-slate-300 overflow-hidden flex flex-col justify-between print:shadow-none print:border-slate-400 select-none"
      style={{
        boxSizing: 'border-box',
        background: 'linear-gradient(135deg, #ffffff 0%, #f8fafc 100%)',
      }}
    >
      {/* Top Header Banner */}
      <div className="bg-gradient-to-r from-blue-900 via-blue-800 to-indigo-900 text-white px-3 py-1.5 flex items-center justify-between border-b-2 border-amber-400">
        <div className="flex items-center gap-2">
          {schoolLogo ? (
            <img src={schoolLogo} alt="Logo" className="h-8 w-8 object-contain rounded-full bg-white p-0.5" />
          ) : (
            <div className="h-8 w-8 rounded-full bg-white/20 flex items-center justify-center font-bold text-xs">
              SKC
            </div>
          )}
          <div className="leading-tight">
            <p className="text-[8px] tracking-wide text-blue-200 uppercase font-sans">
              {school.department_line_kh || 'មន្ទីរអប់រំ យុវជន និងកីឡា'}
            </p>
            <h4 className="text-[10px] font-bold font-moul text-amber-300 truncate max-w-[210px]">
              {school.school_name_kh || 'វិទ្យាល័យ / អនុវិទ្យាល័យ'}
            </h4>
          </div>
        </div>

        <div className="text-right">
          <span className="text-[8px] bg-amber-400 text-slate-950 px-1.5 py-0.5 rounded font-extrabold font-mono tracking-wider">
            ID CARD
          </span>
        </div>
      </div>

      {/* Main Body */}
      <div className="flex-1 px-3 py-2 flex items-center gap-3">
        {/* Student Photo */}
        <div className="flex flex-col items-center shrink-0">
          <div className="w-[68px] h-[82px] rounded-lg border-2 border-blue-800 overflow-hidden bg-slate-100 shadow-xs flex items-center justify-center">
            {student.photo_url ? (
              <img src={student.photo_url} alt={student.name_kh} className="w-full h-full object-cover" />
            ) : (
              <div className="w-full h-full flex flex-col items-center justify-center bg-blue-50 text-blue-700">
                <Users className="h-7 w-7 text-blue-400" />
                <span className="text-[7px] text-blue-600 font-sans mt-0.5">រូបថតសិស្ស</span>
              </div>
            )}
          </div>
          <div className="mt-1 px-1.5 py-0.5 rounded bg-blue-100 text-blue-900 text-[9px] font-mono font-bold tracking-wider">
            {student.student_code}
          </div>
        </div>

        {/* Student Info Details */}
        <div className="flex-1 min-w-0 space-y-1">
          <div>
            <span className="text-[8px] text-slate-400 font-sans">ឈ្មោះសិស្ស / Name</span>
            <h3 className="text-xs font-bold font-moul text-blue-950 truncate leading-tight">
              {student.name_kh}
            </h3>
            <p className="text-[9px] font-semibold text-slate-600 font-mono tracking-wide truncate uppercase">
              {student.name_en || transliterateKhmerToLatin(student.name_kh)}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-x-2 gap-y-0.5 text-[9px] pt-0.5 border-t border-slate-100">
            <div>
              <span className="text-slate-400 text-[8px]">ភេទ៖ </span>
              <strong className="text-slate-800">{student.gender}</strong>
            </div>
            <div>
              <span className="text-slate-400 text-[8px]">ថ្នាក់៖ </span>
              <strong className="text-blue-700 font-mono">{student.class_name || '-'}</strong>
            </div>
            <div className="col-span-2 truncate">
              <span className="text-slate-400 text-[8px]">ថ្ងៃកំណើត៖ </span>
              <strong className="text-slate-800 font-mono text-[8.5px]">
                {formatDobDDMMYYYY(student.dob, '--/--/----')}
              </strong>
            </div>
          </div>
        </div>

        {/* QR Code */}
        <div className="shrink-0 flex flex-col items-center justify-center pl-1 border-l border-slate-100">
          {qrDataUrl ? (
            <img src={qrDataUrl} alt="QR Code" className="w-[58px] h-[58px] object-contain rounded" />
          ) : (
            <div className="w-[58px] h-[58px] bg-slate-100 rounded flex items-center justify-center text-[7px] text-slate-400">
              QR
            </div>
          )}
          <span className="text-[6.5px] text-blue-800 font-medium tracking-tight mt-0.5">ស្កេនពិនិត្យ</span>
        </div>
      </div>

      {/* Card Footer Bar */}
      <div className="bg-gradient-to-r from-slate-100 to-blue-50 border-t border-slate-200 px-3 py-1 flex items-center justify-between text-[8px] text-slate-600">
        <span className="font-sans font-medium text-blue-900">
          ប័ណ្ណសម្គាល់ខ្លួនសិស្ស
        </span>
        <span className="font-mono text-slate-500 font-semibold">
          ឆ្នាំសិក្សា {academicYearName}
        </span>
      </div>

      {/* Hologram or watermarked seal decorative badge */}
      <div className="absolute right-12 bottom-1.5 opacity-15 pointer-events-none">
        <Shield className="h-16 w-16 text-blue-900" />
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// CARD BACK COMPONENT
// ─────────────────────────────────────────────────────────────────────────────
interface CardBackProps {
  student: StudentWithClass;
  school: any;
  schoolLogo?: string | null;
  academicYearName: string;
}

function StudentCardBack({ student, school, academicYearName }: CardBackProps) {
  return (
    <div
      className="relative w-[340px] h-[216px] rounded-2xl bg-white text-slate-900 shadow-lg border border-slate-300 overflow-hidden flex flex-col justify-between print:shadow-none print:border-slate-400 select-none p-3"
      style={{
        boxSizing: 'border-box',
        background: 'linear-gradient(135deg, #f8fafc 0%, #ffffff 100%)',
      }}
    >
      {/* Back Header */}
      <div className="border-b border-blue-900/20 pb-1 flex items-center justify-between">
        <div className="flex items-center gap-1.5">
          <Shield className="h-3.5 w-3.5 text-blue-800" />
          <h5 className="text-[9px] font-bold text-blue-950 font-moul">
            បទបញ្ជាផ្ទៃក្នុង & ការប្រើប្រាស់ប័ណ្ណ
          </h5>
        </div>
        <span className="text-[7.5px] font-mono text-slate-500 font-semibold">
          {student.student_code}
        </span>
      </div>

      {/* Rules & Guidelines */}
      <div className="flex-1 py-1 space-y-0.5 text-[7.5px] text-slate-700 leading-snug">
        <p className="flex items-start gap-1">
          <span className="text-blue-700 font-bold">•</span>
          <span>ប័ណ្ណនេះជាកម្មសិទ្ធិរបស់ <strong>{school.school_name_kh || 'គ្រឹះស្ថានសិក្សា'}</strong> មិនអាចផ្ទេរឱ្យអ្នកដទៃបានឡើយ។</span>
        </p>
        <p className="flex items-start gap-1">
          <span className="text-blue-700 font-bold">•</span>
          <span>សិស្សត្រូវពាក់ប័ណ្ណនេះជាប់ខ្លួនរាល់ពេលចូលរៀន និងចូលរួមសកម្មភាពនានារបស់សាលា។</span>
        </p>
        <p className="flex items-start gap-1">
          <span className="text-blue-700 font-bold">•</span>
          <span>ករណីបាត់បង់ ឬខូចខាត សិស្សត្រូវរាយការណ៍ជូនគ្រូបន្ទុកថ្នាក់ ឬការិយាល័យរដ្ឋបាលជាបន្ទាន់។</span>
        </p>
        <p className="flex items-start gap-1">
          <span className="text-blue-700 font-bold">•</span>
          <span>ប្រសិនរើសបានប័ណ្ណនេះ សូមមេត្តាទាក់ទងតាមទូរស័ព្ទ៖ <strong>{school.phone_contact || '012 345 678'}</strong>។</span>
        </p>
      </div>

      {/* Signature & Seal */}
      <div className="pt-1 border-t border-slate-200 flex items-center justify-between">
        <div>
          <p className="text-[7px] text-slate-400">សុពលភាពប័ណ្ណ</p>
          <p className="text-[8px] font-bold text-blue-900 font-mono">
            ដល់ដំណាច់ឆ្នាំ {academicYearName}
          </p>
        </div>

        <div className="text-center">
          <p className="text-[7.5px] text-slate-500 font-sans font-semibold">
            នាយកសាលា / Director
          </p>
          <div className="h-6 flex items-center justify-center">
            <span className="text-[8px] font-moul text-blue-900 italic">
              {school.principal_name_kh || 'គណៈគ្រប់គ្រង'}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * Fallback transliterator if student doesn't have an English name
 */
function transliterateKhmerToLatin(khmer: string): string {
  if (!khmer) return '';
  return khmer;
}
