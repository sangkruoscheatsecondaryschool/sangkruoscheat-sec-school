import React, { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { CambodianAddressPicker } from './CambodianAddressPicker';
import {
  Student,
  StudentCondition,
  calculateStudentAge,
  deriveStudentCondition,
  syncFieldsFromCondition,
} from '@/types/database.types';
import { useAcademicYear } from '@/hooks/useAcademicYear';
import { getSchoolSettings } from '@/services/schoolSettingsService';
import { toKhmerNum } from '@/lib/khmerNumerals';
import { X, UserPlus, Save, AlertCircle } from 'lucide-react';

interface StudentFormModalProps {
  open: boolean;
  onClose: () => void;
  onSave: (student: Partial<Student> & { class_name?: string }) => void;
  student?: Student | null; // If editing
}

const AVAILABLE_CLASSES = ['7A', '7B', '8A', '8B', '9A', '9B'];

export function StudentFormModal({ open, onClose, onSave, student }: StudentFormModalProps) {
  const isEditing = Boolean(student);
  const { activeYear } = useAcademicYear();
  const academicStartDate = activeYear?.start_date || '2026-11-01';

  const [studentCode, setStudentCode] = useState('');
  const [nameKh, setNameKh] = useState('');
  const [nameEn, setNameEn] = useState('');
  const [gender, setGender] = useState('ប្រុស');
  const [dob, setDob] = useState('2011-05-15');
  const calculatedAge = calculateStudentAge(dob, academicStartDate);
  const [className, setClassName] = useState('7A');
  const [studentCondition, setStudentCondition] = useState<StudentCondition>('new');
  const [previousGrade, setPreviousGrade] = useState('');
  const [previousSchool, setPreviousSchool] = useState('');
  const [dropoutReason, setDropoutReason] = useState('');
  const [contactNumber, setContactNumber] = useState('');
  const [fatherName, setFatherName] = useState('');
  const [motherName, setMotherName] = useState('');
  const [guardianName, setGuardianName] = useState('');
  const [placeOfBirthCode, setPlaceOfBirthCode] = useState('12'); // Default Phnom Penh
  const [currentAddressCode, setCurrentAddressCode] = useState('12020901'); // Default Wat Phnom
  const [note, setNote] = useState('');

  const [error, setError] = useState('');

  useEffect(() => {
    if (student) {
      setStudentCode(student.student_code);
      setNameKh(student.name_kh);
      setNameEn(student.name_en || '');
      setGender(student.gender || 'ប្រុស');
      setDob(student.dob || '2011-05-15');
      setClassName((student as any).class_name || student.class?.class_name || '7A');
      const derivedCond = deriveStudentCondition({
        student_condition: student.student_condition,
        enrollment_type: student.enrollment_type,
        dropout_status: student.dropout_status,
        status: student.status,
      });
      setStudentCondition(derivedCond);
      setPreviousGrade(student.previous_grade || '');
      setPreviousSchool(student.previous_school || '');
      setDropoutReason(student.dropout_reason || '');

      setContactNumber(student.contact_number || '');
      setFatherName(student.father_name || '');
      setMotherName(student.mother_name || '');
      setGuardianName(student.guardian_name || '');
      setPlaceOfBirthCode(student.place_of_birth_code || '');
      setCurrentAddressCode(student.current_address_code || '');
      setNote(student.note || '');
    } else {
      // Auto-generate fresh student code (4-digit format "0000", e.g. 0123)
      const rand = Math.floor(100 + Math.random() * 900);
      setStudentCode(`0${rand}`);
      setNameKh('');
      setNameEn('');
      setGender('ប្រុស');
      setDob('2011-01-01');
      setClassName('7A');
      setStudentCondition('new');
      setPreviousGrade('6');
      setPreviousSchool('');
      setDropoutReason('');
      setContactNumber('');
      setFatherName('');
      setMotherName('');
      setGuardianName('');
      setPlaceOfBirthCode('12');
      setCurrentAddressCode('12020901');
      setNote('');
    }
    setError('');
  }, [student, open]);

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!nameKh.trim()) {
      setError('សូមបញ្ចូលគោត្តនាម និងនាមសិស្សជាភាសាខ្មែរ');
      return;
    }
    if (!studentCode.trim()) {
      setError('សូមបញ្ចូលអត្តលេខសិស្ស');
      return;
    }

    const synced = syncFieldsFromCondition(studentCondition);

    onSave({
      id: student?.id,
      student_code: studentCode.trim(),
      name_kh: nameKh.trim(),
      name_en: nameEn.trim() || undefined,
      gender,
      dob,
      status: synced.status,
      student_condition: synced.student_condition,
      enrollment_type: synced.enrollment_type,
      dropout_status: synced.dropout_status,
      dropout_semester: synced.dropout_semester,
      dropout_reason: dropoutReason.trim() || undefined,
      previous_grade: previousGrade.trim() || undefined,
      previous_school: previousSchool.trim() || undefined,
      contact_number: contactNumber.trim() || undefined,
      father_name: fatherName.trim() || undefined,
      mother_name: motherName.trim() || undefined,
      guardian_name: guardianName.trim() || undefined,
      place_of_birth_code: placeOfBirthCode || undefined,
      current_address_code: currentAddressCode || undefined,
      note: note.trim() || undefined,
      class_name: className,
    });

    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 no-print backdrop-blur-xs animate-in fade-in duration-150 overflow-y-auto">
      <div
        className="w-full max-w-2xl rounded-2xl bg-white shadow-2xl border border-slate-200 overflow-hidden my-8 animate-in zoom-in-95 duration-150"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 bg-slate-50/80">
          <div className="flex items-center gap-2">
            <div className="p-2 rounded-lg bg-blue-100 text-blue-700">
              <UserPlus className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-moul text-base text-blue-900">
                {isEditing ? 'កែប្រែព័ត៌មានសិស្ស' : 'ចុះឈ្មោះសិស្សថ្មី'}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {isEditing ? `កែប្រែទិន្នន័យ៖ ${student?.name_kh} (${student?.student_code})` : 'បំពេញព័ត៌មានអត្តសញ្ញាណ និងអាសយដ្ឋានសិស្ស'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 transition-colors"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Modal Form */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4 max-h-[75vh] overflow-y-auto">
          {error && (
            <div className="flex items-center gap-2 p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Section 1: Demographics */}
          <div>
            <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider mb-2 text-blue-800">
              ១. ព័ត៌មានផ្ទាល់ខ្លួន
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  អត្តលេខសិស្ស <span className="text-red-500">*</span>
                </label>
                <Input
                  value={studentCode}
                  onChange={(e) => setStudentCode(e.target.value)}
                  placeholder="0123 ឬ ts001"
                  className="font-mono text-xs"
                  required
                />
                <span className="block text-[10px] text-slate-400 mt-1">
                  ទម្រង់ទូទៅ "0000" (ឧ. 0123) ឬសិស្សផ្ទេរចូល "ts000" (ឧ. ts001)
                </span>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  គោត្តនាម-នាម (ខ្មែរ) <span className="text-red-500">*</span>
                </label>
                <Input
                  value={nameKh}
                  onChange={(e) => setNameKh(e.target.value)}
                  placeholder="ឧ. សុខ សម្បត្តិ"
                  className="text-xs font-medium"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  ឈ្មោះឡាតាំង (អង់គ្លេស)
                </label>
                <Input
                  value={nameEn}
                  onChange={(e) => setNameEn(e.target.value)}
                  placeholder="e.g. Sok Sambath"
                  className="text-xs"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  ភេទ <span className="text-red-500">*</span>
                </label>
                <Select value={gender} onChange={(e) => setGender(e.target.value)} className="text-xs">
                  <option value="ប្រុស">ប្រុស</option>
                  <option value="ស្រី">ស្រី</option>
                </Select>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-semibold text-slate-700">
                    ថ្ងៃខែឆ្នាំកំណើត <span className="text-red-500">*</span>
                  </label>
                  {calculatedAge !== null && (
                    <span
                      className="text-[11px] font-semibold text-blue-700 bg-blue-50 px-1.5 py-0.5 rounded"
                      title={`គណនាអាយុគិតត្រឹមថ្ងៃចាប់ផ្ដើមឆ្នាំសិក្សា (${academicStartDate})`}
                    >
                      អាយុ {toKhmerNum(calculatedAge)} ឆ្នាំ
                    </span>
                  )}
                </div>
                <Input
                  type="date"
                  value={dob}
                  onChange={(e) => setDob(e.target.value)}
                  className="text-xs font-mono"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  ថ្នាក់រៀន <span className="text-red-500">*</span>
                </label>
                <Select value={className} onChange={(e) => setClassName(e.target.value)} className="text-xs">
                  {AVAILABLE_CLASSES.map((c) => (
                    <option key={c} value={c}>
                      ថ្នាក់ {c}
                    </option>
                  ))}
                </Select>
              </div>
            </div>
          </div>

          {/* Section 2: Contact & Parents */}
          <div className="pt-2 border-t border-slate-200">
            <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider mb-2 text-blue-800">
              ២. ព័ត៌មានទំនាក់ទំនង & អាណាព្យាបាល
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  លេខទូរស័ព្ទទំនាក់ទំនង
                </label>
                <Input
                  value={contactNumber}
                  onChange={(e) => setContactNumber(e.target.value)}
                  placeholder="012 345 678"
                  className="text-xs font-mono"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  ឈ្មោះឪពុក
                </label>
                <Input
                  value={fatherName}
                  onChange={(e) => setFatherName(e.target.value)}
                  placeholder="ឈ្មោះឪពុក"
                  className="text-xs"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  ឈ្មោះម្តាយ
                </label>
                <Input
                  value={motherName}
                  onChange={(e) => setMotherName(e.target.value)}
                  placeholder="ឈ្មោះម្តាយ"
                  className="text-xs"
                />
              </div>
            </div>
          </div>

          {/* Section 3: Cascading Cambodian Address Pickers */}
          <div className="pt-2 border-t border-slate-200 space-y-3">
            <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider text-blue-800">
              ៣. ទីកន្លែងកំណើត និងអាសយដ្ឋានបច្ចុប្បន្ន
            </h3>

            {/* Place of Birth */}
            <CambodianAddressPicker
              label="ទីកន្លែងកំណើត (Place of Birth)"
              value={placeOfBirthCode}
              onChange={(code) => setPlaceOfBirthCode(code)}
            />

            {/* Current Address */}
            <CambodianAddressPicker
              label="អាសយដ្ឋានបច្ចុប្បន្ន (Current Address)"
              value={currentAddressCode}
              onChange={(code) => setCurrentAddressCode(code)}
            />
          </div>

          {/* Section 4: Student Condition, Origin & Notes */}
          <div className="pt-2 border-t border-slate-200 space-y-3">
            <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider text-blue-800">
              ៤. លក្ខខណ្ឌសិស្ស & ព័ត៌មានអំពីការចូលរៀន (EMIS / MoEYS)
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  លក្ខខណ្ឌសិស្ស <span className="text-red-500">*</span>
                </label>
                <Select
                  value={studentCondition}
                  onChange={(e) => setStudentCondition(e.target.value as StudentCondition)}
                  className={`text-xs font-medium ${
                    studentCondition === 'dropout_sem1' || studentCondition === 'dropped'
                      ? 'border-rose-400 bg-rose-50/50 text-rose-800'
                      : studentCondition === 'dropout_sem2'
                      ? 'border-amber-400 bg-amber-50/50 text-amber-800'
                      : studentCondition === 'repeating'
                      ? 'border-amber-300 bg-amber-50/30 text-amber-900'
                      : studentCondition === 'transferred_out'
                      ? 'border-purple-300 bg-purple-50/40 text-purple-900'
                      : ''
                  }`}
                >
                  <option value="new">ថ្មី (ថ្មី / ឡើងថ្នាក់)</option>
                  <option value="repeating">ត្រួត (សិស្សត្រួតថ្នាក់)</option>
                  <option value="re_enrolled">ចូលរៀនវិញ</option>
                  <option value="transferred_in">ផ្ទេរចូល</option>
                  <option value="transferred_out">ផ្ទេរចេញ</option>
                  <option value="dropout_sem1">បោះបង់ — ឆមាសទី ១</option>
                  <option value="dropout_sem2">បោះបង់ — ឆមាសទី ២</option>
                  <option value="graduated">បញ្ចប់ការសិក្សា</option>
                </Select>
                <p className="text-[11px] text-slate-400 mt-1">
                  ប្រើសម្រាប់តារាង ២.ក និងរបាយការណ៍ដើម/ចុងឆ្នាំ
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  មកពីថ្នាក់ទី <span className="text-[10px] font-normal text-slate-400">(ឧ. 7A, 8B, 9A)</span>
                </label>
                {(() => {
                  const match = previousGrade.match(/^(\d{1,2})(.*)$/);
                  const baseGrade = match ? match[1] : '';
                  const sectionSuffix = match ? match[2] : '';
                  return (
                    <div className="flex gap-1.5">
                      <Select
                        value={baseGrade}
                        onChange={(e) => {
                          const g = e.target.value;
                          setPreviousGrade(g ? `${g}${sectionSuffix}` : '');
                        }}
                        className="text-xs font-medium flex-1"
                      >
                        <option value="">-- មិនកំណត់ --</option>
                        <option value="6">ថ្នាក់ទី ៦ (បឋម)</option>
                        <option value="7">ថ្នាក់ទី ៧</option>
                        <option value="8">ថ្នាក់ទី ៨</option>
                        <option value="9">ថ្នាក់ទី ៩</option>
                        {baseGrade && !['6', '7', '8', '9'].includes(baseGrade) && (
                          <option value={baseGrade}>ថ្នាក់ទី {baseGrade}</option>
                        )}
                      </Select>
                      <Input
                        list="previous-grade-sections"
                        value={sectionSuffix}
                        disabled={!baseGrade}
                        onChange={(e) => {
                          const sec = e.target.value.toUpperCase().replace(/\s+/g, '').slice(0, 4);
                          setPreviousGrade(baseGrade ? `${baseGrade}${sec}` : '');
                        }}
                        placeholder="A, B..."
                        title="បន្ថែមក្រុម/បន្ទប់ (ឧ. A, B, C...)"
                        className="w-20 text-xs font-bold text-center uppercase"
                      />
                      <datalist id="previous-grade-sections">
                        <option value="A" />
                        <option value="B" />
                        <option value="C" />
                        <option value="D" />
                        <option value="E" />
                        <option value="F" />
                      </datalist>
                    </div>
                  );
                })()}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  មកពីសាលា
                </label>
                <Input
                  value={previousSchool}
                  onChange={(e) => setPreviousSchool(e.target.value)}
                  placeholder={`ឧ. បឋម${(getSchoolSettings().school_name_kh || 'សង្គ្រោះជាតិ').replace(/^អនុវិទ្យាល័យ\s*/, '')}`}
                  className="text-xs"
                />
              </div>
            </div>

            {/* Dropout / Transfer reason field */}
            {(studentCondition === 'dropout_sem1' ||
              studentCondition === 'dropout_sem2' ||
              studentCondition === 'dropped' ||
              studentCondition === 'transferred_out') && (
              <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl space-y-1.5 animate-in fade-in duration-150">
                <label className="block text-xs font-bold text-rose-900">
                  {studentCondition === 'transferred_out'
                    ? 'មូលហេតុ ឬឈ្មោះសាលាដែលផ្ទេរទៅ (Transfer Out Info)'
                    : 'មូលហេតុនៃការបោះបង់ការសិក្សា (Dropout Reason)'}
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <Select
                    value={dropoutReason}
                    onChange={(e) => setDropoutReason(e.target.value)}
                    className="text-xs bg-white"
                  >
                    <option value="">-- ជ្រើសរើសមូលហេតុចម្បង --</option>
                    <option value="ជីវភាពខ្វះខ្វាត">ជីវភាពខ្វះខ្វាត</option>
                    <option value="ធ្វើចំណាកស្រុក / ផ្លាស់ទីលំនៅ">ធ្វើចំណាកស្រុក / ផ្លាស់ទីលំនៅ</option>
                    <option value="ជួយរកចំណូលគ្រួសារ">ជួយរកចំណូលគ្រួសារ</option>
                    <option value="រៀបអាពាហ៍ពិពាហ៍">រៀបអាពាហ៍ពិពាហ៍</option>
                    <option value="មានជំងឺ ឬបញ្ហាសុខភាព">មានជំងឺ ឬបញ្ហាសុខភាព</option>
                    <option value="ផ្លូវឆ្ងាយ / ខ្វះមធ្យោបាយធ្វើដំណើរ">ផ្លូវឆ្ងាយ / ខ្វះមធ្យោបាយធ្វើដំណើរ</option>
                    <option value="ផ្សេងៗ">ផ្សេងៗ</option>
                  </Select>
                  <Input
                    placeholder="បញ្ជាក់លម្អិតបន្ថែម..."
                    value={dropoutReason}
                    onChange={(e) => setDropoutReason(e.target.value)}
                    className="text-xs bg-white"
                  />
                </div>
                {(studentCondition === 'dropout_sem1' || studentCondition === 'dropout_sem2') && (
                  <p className="text-[11px] text-rose-700">
                    {studentCondition === 'dropout_sem1'
                      ? '⚠️ សិស្សនេះនឹងមិនបង្ហាញក្នុងផ្ទាំងបញ្ចូលពិន្ទុទាំងឆមាសទី ១ និងទី ២ ឡើយ។'
                      : '⚠️ សិស្សនេះនឹងនៅតែបង្ហាញក្នុងឆមាសទី ១ តែនឹងត្រូវលាក់ចេញពីការបញ្ចូលពិន្ទុឆមាសទី ២។'}
                  </p>
                )}
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                កំណត់សម្គាល់បន្ថែម
              </label>
              <Input
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="ចំណាំបន្ថែម..."
                className="text-xs"
              />
            </div>
          </div>

          {/* Modal Actions */}
          <div className="flex items-center justify-end gap-2 pt-4 border-t border-slate-200">
            <Button type="button" variant="outline" size="sm" onClick={onClose} className="text-xs">
              បោះបង់
            </Button>
            <Button type="submit" size="sm" className="text-xs font-semibold bg-blue-600 hover:bg-blue-700">
              <Save className="h-4 w-4 mr-1.5" />
              {isEditing ? 'រក្សាទុកការកែប្រែ' : 'ចុះឈ្មោះសិស្ស'}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
