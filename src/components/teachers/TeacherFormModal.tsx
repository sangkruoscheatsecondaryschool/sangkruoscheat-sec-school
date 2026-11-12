import React, { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { CambodianAddressPicker } from '@/components/students/CambodianAddressPicker';
import { fetchClasses, ClassItem } from '@/services/classesService';
import { fetchSubjects, SubjectItem } from '@/services/subjectsService';
import {
  fetchSalaryPositions,
  SalaryPosition,
  FALLBACK_SALARY_POSITIONS,
  TEACHER_FRAMEWORKS,
  getRanksForFramework,
  filterSalaryPositions,
  hasRankAndSalary,
  validateCivilServantId,
} from '@/services/salaryService';
import { X, Save, AlertCircle, Briefcase, GraduationCap, MapPin } from 'lucide-react';

export interface TeacherRecord {
  id: string;
  civil_servant_id?: string | null; // អត្តលេខមន្ត្រីរាជការ ១០ ខ្ទង់ (សម្រាប់តែគ្រូក្របខណ្ឌ)
  name_kh: string;
  name_en?: string;
  gender: 'ប្រុស' | 'ស្រី';
  dob?: string;
  phone: string;
  email?: string;
  spec1: string;
  spec2?: string;
  framework: string;
  rank_level?: string;
  salary_grade?: string;
  joined_date?: string;
  homeroom?: string | null;
  address_code?: string;
}

interface TeacherFormModalProps {
  open: boolean;
  onClose: () => void;
  onSave: (teacher: TeacherRecord) => void;
  teacher?: TeacherRecord | null;
}

export function TeacherFormModal({ open, onClose, onSave, teacher }: TeacherFormModalProps) {
  const isEditing = Boolean(teacher);

  const [availableClasses, setAvailableClasses] = useState<ClassItem[]>([]);
  const [availableSubjects, setAvailableSubjects] = useState<SubjectItem[]>([]);
  const [salaryPositions, setSalaryPositions] = useState<SalaryPosition[]>(FALLBACK_SALARY_POSITIONS);

  const [nameKh, setNameKh] = useState('');
  const [nameEn, setNameEn] = useState('');
  const [gender, setGender] = useState<'ប្រុស' | 'ស្រី'>('ប្រុស');
  const [dob, setDob] = useState('1985-05-10');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [spec1, setSpec1] = useState('គណិតវិទ្យា');
  const [spec2, setSpec2] = useState('');
  const [framework, setFramework] = useState<string>(TEACHER_FRAMEWORKS[0]);
  const [civilServantId, setCivilServantId] = useState('');
  const [rankLevel, setRankLevel] = useState<string>(getRanksForFramework(TEACHER_FRAMEWORKS[0])[0].value);
  const [salaryGrade, setSalaryGrade] = useState<string>('ក.១.១ (ថ្នាក់លេខ ១)');
  const [joinedDate, setJoinedDate] = useState('2012-10-01');
  const [homeroom, setHomeroom] = useState('គ្មាន');
  const [addressCode, setAddressCode] = useState('07020801');

  const [error, setError] = useState('');

  // Load real classes, subjects, and salary positions when opened
  useEffect(() => {
    if (open) {
      fetchClasses().then((cls) => setAvailableClasses(cls)).catch(console.warn);
      fetchSubjects().then((subs) => setAvailableSubjects(subs)).catch(console.warn);
      fetchSalaryPositions().then((positions) => setSalaryPositions(positions)).catch(console.warn);
    }
  }, [open]);

  useEffect(() => {
    if (teacher) {
      const fw = teacher.framework || TEACHER_FRAMEWORKS[0];
      const ranksForFw = getRanksForFramework(fw);
      const validRank = !hasRankAndSalary(fw)
        ? 'គ្មាន'
        : ranksForFw.some((r) => r.value === teacher.rank_level)
        ? teacher.rank_level!
        : ranksForFw[0].value;
      const validPositions = filterSalaryPositions(salaryPositions, fw, validRank);
      const validSalary = !hasRankAndSalary(fw)
        ? 'គ្មាន'
        : teacher.salary_grade && validPositions.some((p) => p.display_label === teacher.salary_grade)
        ? teacher.salary_grade
        : validPositions[0]?.display_label || teacher.salary_grade || 'ក.១.១ (ថ្នាក់លេខ ១)';

      setNameKh(teacher.name_kh || '');
      setNameEn(teacher.name_en || '');
      setGender(teacher.gender || 'ប្រុស');
      setDob(teacher.dob || '1985-05-10');
      setPhone(teacher.phone || '');
      setEmail(teacher.email || '');
      setSpec1(teacher.spec1 || 'គណិតវិទ្យា');
      setSpec2(teacher.spec2 || '');
      setFramework(fw);
      setCivilServantId(hasRankAndSalary(fw) ? teacher.civil_servant_id || '' : '');
      setRankLevel(validRank);
      setSalaryGrade(validSalary);
      setJoinedDate(teacher.joined_date || '2012-10-01');
      setHomeroom(teacher.homeroom || 'គ្មាន');
      setAddressCode(teacher.address_code || '07020801');
    } else {
      const defaultFw = TEACHER_FRAMEWORKS[0];
      const defaultRank = getRanksForFramework(defaultFw)[0].value;
      const defaultSalary =
        filterSalaryPositions(salaryPositions, defaultFw, defaultRank)[0]?.display_label ||
        'ក.១.១ (ថ្នាក់លេខ ១)';

      setNameKh('');
      setNameEn('');
      setGender('ប្រុស');
      setDob('1985-05-10');
      setPhone('');
      setEmail('');
      setSpec1('គណិតវិទ្យា');
      setSpec2('');
      setFramework(defaultFw);
      setCivilServantId('');
      setRankLevel(defaultRank);
      setSalaryGrade(defaultSalary);
      setJoinedDate('2015-10-01');
      setHomeroom('គ្មាន');
      setAddressCode('07020801');
    }
    setError('');
  }, [teacher, open, salaryPositions]);

  const currentRankOptions = getRanksForFramework(framework);
  const currentSalaryOptions = filterSalaryPositions(salaryPositions, framework, rankLevel);

  const handleFrameworkChange = (newFramework: string) => {
    setFramework(newFramework);
    if (!hasRankAndSalary(newFramework)) {
      setCivilServantId('');
    }
    const nextRanks = getRanksForFramework(newFramework);
    const nextRank = nextRanks[0]?.value || '';
    setRankLevel(nextRank);
    const nextSalaries = filterSalaryPositions(salaryPositions, newFramework, nextRank);
    setSalaryGrade(nextSalaries[0]?.display_label || 'គ្មាន');
  };

  const handleRankChange = (newRank: string) => {
    setRankLevel(newRank);
    const nextSalaries = filterSalaryPositions(salaryPositions, framework, newRank);
    setSalaryGrade(nextSalaries[0]?.display_label || 'គ្មាន');
  };

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!nameKh.trim()) {
      setError('សូមបញ្ចូលគោត្តនាម និងនាមគ្រូបង្រៀន');
      return;
    }
    if (!phone.trim()) {
      setError('សូមបញ្ចូលលេខទូរស័ព្ទទំនាក់ទំនង');
      return;
    }

    const isCivilServant = hasRankAndSalary(framework);
    const cleanCivilId = isCivilServant ? civilServantId.trim() : '';
    if (cleanCivilId) {
      const idCheck = validateCivilServantId(cleanCivilId, gender, dob);
      if (!idCheck.isValidFormat) {
        setError(idCheck.error || 'អត្តលេខបុគ្គលិកក្របខណ្ឌមិនត្រឹមត្រូវ');
        return;
      }
    }

    onSave({
      id: teacher?.id || `teacher-${Date.now()}`,
      civil_servant_id: cleanCivilId || null,
      name_kh: nameKh.trim(),
      name_en: nameEn.trim() || undefined,
      gender,
      dob,
      phone: phone.trim(),
      email: email.trim() || undefined,
      spec1,
      spec2: spec2 || undefined,
      framework,
      rank_level: rankLevel,
      salary_grade: salaryGrade,
      joined_date: joinedDate,
      homeroom: homeroom === 'គ្មាន' ? null : homeroom,
      address_code: addressCode,
    });

    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 no-print backdrop-blur-xs animate-in fade-in duration-150 overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl rounded-3xl bg-white shadow-2xl border border-slate-200 overflow-hidden my-8 animate-in zoom-in-95 duration-150"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4 bg-gradient-to-r from-blue-700 to-indigo-800 text-white">
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-xl bg-white/20 flex items-center justify-center">
              <Briefcase className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-bold font-moul tracking-wide">
                {isEditing ? 'កែប្រែព័ត៌មានគ្រូបង្រៀន' : 'បន្ថែមគ្រូបង្រៀនថ្មី'}
              </h3>
              <p className="text-xs text-white/80 mt-0.5">
                បំពេញព័ត៌មានផ្ទាល់ខ្លួន ឯកទេសបង្រៀន និងក្របខណ្ឌរដ្ឋបាល
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg text-white/70 hover:text-white hover:bg-white/10"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-6 space-y-5 max-h-[80vh] overflow-y-auto">
          {error && (
            <div className="flex items-center gap-2 p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-medium">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Section 1: Basic Information */}
          <div className="space-y-3">
            <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5 border-b border-slate-100 pb-1.5">
              <GraduationCap className="h-4 w-4 text-blue-600" />
              ១. ព័ត៌មានផ្ទាល់ខ្លួន
            </h4>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  គោត្តនាម និងនាម (*)
                </label>
                <Input
                  value={nameKh}
                  onChange={(e) => setNameKh(e.target.value)}
                  placeholder="ឧ. ម៉ៅ វុទ្ធី"
                  className="text-xs"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  ឈ្មោះឡាតាំង
                </label>
                <Input
                  value={nameEn}
                  onChange={(e) => setNameEn(e.target.value)}
                  placeholder="ឧ. Mao Vuthy"
                  className="text-xs font-mono"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  ភេទ (*)
                </label>
                <Select
                  value={gender}
                  onChange={(e) => setGender(e.target.value as 'ប្រុស' | 'ស្រី')}
                  className="text-xs"
                >
                  <option value="ប្រុស">ប្រុស</option>
                  <option value="ស្រី">ស្រី</option>
                </Select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  ថ្ងៃខែឆ្នាំកំណើត
                </label>
                <Input
                  type="date"
                  value={dob}
                  onChange={(e) => setDob(e.target.value)}
                  className="text-xs"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  លេខទូរស័ព្ទ (*)
                </label>
                <Input
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="012 345 678"
                  className="text-xs font-mono"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  អ៊ីមែល
                </label>
                <Input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="teacher@school.edu.kh"
                  className="text-xs font-mono"
                />
              </div>
            </div>
          </div>

          {/* Section 2: Teaching Specialist & Homeroom */}
          <div className="space-y-3">
            <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5 border-b border-slate-100 pb-1.5">
              <Briefcase className="h-4 w-4 text-indigo-600" />
              ២. ឯកទេសបង្រៀន & បន្ទុកថ្នាក់
            </h4>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  ឯកទេសទី ១ (*)
                </label>
                <Select
                  value={spec1}
                  onChange={(e) => setSpec1(e.target.value)}
                  className="text-xs"
                >
                  {(availableSubjects.length > 0 ? availableSubjects : [
                    { id: '1', code: 'MATH', name: 'គណិតវិទ្យា' },
                    { id: '2', code: 'KHM', name: 'ភាសាខ្មែរ' },
                    { id: '3', code: 'PHYS', name: 'រូបវិទ្យា' },
                    { id: '4', code: 'CHEM', name: 'គីមីវិទ្យា' },
                    { id: '5', code: 'BIO', name: 'ជីវវិទ្យា' },
                    { id: '6', code: 'HIST', name: 'ប្រវត្តិវិទ្យា' },
                    { id: '7', code: 'GEO', name: 'ភូមិវិទ្យា' },
                    { id: '8', code: 'ENG', name: 'ភាសាអង់គ្លេស' },
                    { id: '9', code: 'ICT', name: 'ព័ត៌មានវិទ្យា (ICT)' },
                    { id: '10', code: 'CIVIC', name: 'សីលធម៌-ពលរដ្ឋ' },
                    { id: '11', code: 'EARTH', name: 'ផែនដីវិទ្យា' },
                    { id: '12', code: 'PE', name: 'អប់រំកាយ និងកីឡា' },
                  ]).map((s) => (
                    <option key={s.code} value={s.name}>
                      {s.name}
                    </option>
                  ))}
                </Select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  ឯកទេសទី ២
                </label>
                <Select
                  value={spec2}
                  onChange={(e) => setSpec2(e.target.value)}
                  className="text-xs"
                >
                  <option value="">-- គ្មាន --</option>
                  {(availableSubjects.length > 0 ? availableSubjects : [
                    { id: '1', code: 'MATH', name: 'គណិតវិទ្យា' },
                    { id: '2', code: 'KHM', name: 'ភាសាខ្មែរ' },
                    { id: '3', code: 'PHYS', name: 'រូបវិទ្យា' },
                    { id: '4', code: 'CHEM', name: 'គីមីវិទ្យា' },
                    { id: '5', code: 'BIO', name: 'ជីវវិទ្យា' },
                    { id: '6', code: 'HIST', name: 'ប្រវត្តិវិទ្យា' },
                    { id: '7', code: 'GEO', name: 'ភូមិវិទ្យា' },
                    { id: '8', code: 'ENG', name: 'ភាសាអង់គ្លេស' },
                    { id: '9', code: 'ICT', name: 'ព័ត៌មានវិទ្យា (ICT)' },
                    { id: '10', code: 'CIVIC', name: 'សីលធម៌-ពលរដ្ឋ' },
                    { id: '11', code: 'EARTH', name: 'ផែនដីវិទ្យា' },
                    { id: '12', code: 'PE', name: 'អប់រំកាយ និងកីឡា' },
                  ]).map((s) => (
                    <option key={s.code} value={s.name}>
                      {s.name}
                    </option>
                  ))}
                </Select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  គ្រូបន្ទុកថ្នាក់ (Homeroom)
                </label>
                <Select
                  value={homeroom}
                  onChange={(e) => setHomeroom(e.target.value)}
                  className="text-xs"
                >
                  <option value="គ្មាន">គ្មានបន្ទុកថ្នាក់</option>
                  {(availableClasses.length > 0
                    ? availableClasses.map((c) => c.class_name)
                    : ['7A', '7B', '8A', '8B', '9A', '9B']
                  ).map((className) => (
                    <option key={className} value={className}>
                      ថ្នាក់ {className}
                    </option>
                  ))}
                </Select>
              </div>
            </div>
          </div>

          {/* Section 3: Civil Servant Framework (ក្របខណ្ឌរដ្ឋបាល) */}
          <div className="space-y-3">
            <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5 border-b border-slate-100 pb-1.5">
              <Briefcase className="h-4 w-4 text-emerald-600" />
              ៣. ក្របខណ្ឌរដ្ឋ & ប្រវត្តិការងារ
            </h4>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  ប្រភេទក្របខណ្ឌរដ្ឋ
                </label>
                <Select
                  value={framework}
                  onChange={(e) => handleFrameworkChange(e.target.value)}
                  className="text-xs"
                >
                  {TEACHER_FRAMEWORKS.map((f) => (
                    <option key={f} value={f}>
                      {f}
                    </option>
                  ))}
                </Select>
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  អត្តលេខបុគ្គលិក / មន្ត្រីរាជការ (ក្រសួងមុខងារសាធារណៈ)
                </label>
                {hasRankAndSalary(framework) ? (
                  <>
                    <Input
                      value={civilServantId}
                      onChange={(e) => setCivilServantId(e.target.value.replace(/\D/g, '').slice(0, 10))}
                      placeholder="វាយបញ្ចូលដោយដៃ ១០ ខ្ទង់ (ឧ. 1020700003)"
                      maxLength={10}
                      className="text-xs font-mono tracking-wider"
                    />
                    {(() => {
                      const check = validateCivilServantId(civilServantId, gender, dob);
                      if (!civilServantId.trim()) {
                        return (
                          <p className="text-[11px] text-slate-400 mt-1">
                            ទម្រង់ ១០ ខ្ទង់៖ ខ្ទង់ទី១ (១=ប្រុស/២=ស្រី) + ២ខ្ទង់ឆ្នាំកំណើត (02) + កូដខេត្ត (07) + លេខរៀង (00003) • វាយបញ្ចូលដោយដៃ
                          </p>
                        );
                      }
                      if (!check.isValidFormat) {
                        return <p className="text-[11px] text-red-600 mt-1 font-medium">{check.error}</p>;
                      }
                      return (
                        <div className="mt-1 space-y-0.5 text-[11px]">
                          <p className="text-emerald-700 font-medium">
                            ភេទ៖ {check.genderLabel} • ឆ្នាំកំណើត &apos;{check.birthYear2Digits} • កូដភូមិសាស្ត្រ {check.provinceCode} • លេខរៀង {check.serialNumber}
                          </p>
                          {check.warnings.map((w, idx) => (
                            <p key={idx} className="text-amber-600">⚠️ {w}</p>
                          ))}
                        </div>
                      );
                    })()}
                  </>
                ) : (
                  <div className="px-3 py-2 rounded-lg border border-slate-200 bg-slate-100 text-xs text-slate-500">
                    មិនមានអត្តលេខ (សម្រាប់តែគ្រូក្របខណ្ឌរដ្ឋប៉ុណ្ណោះ)
                  </div>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  ឋានន្តរស័ក្ដិ (តាមកម្រិតក្របខណ្ឌ)
                </label>
                <Select
                  value={rankLevel}
                  onChange={(e) => handleRankChange(e.target.value)}
                  disabled={!hasRankAndSalary(framework)}
                  className="text-xs disabled:bg-slate-100 disabled:text-slate-500"
                >
                  {currentRankOptions.map((r) => (
                    <option key={r.value} value={r.value}>
                      {r.label}
                    </option>
                  ))}
                </Select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  ថ្នាក់ / កាំប្រាក់
                </label>
                <Select
                  value={salaryGrade}
                  onChange={(e) => setSalaryGrade(e.target.value)}
                  disabled={!hasRankAndSalary(framework)}
                  className="text-xs disabled:bg-slate-100 disabled:text-slate-500"
                >
                  {currentSalaryOptions.length > 0 ? (
                    currentSalaryOptions.map((p) => (
                      <option key={p.id} value={p.display_label}>
                        {p.display_label}
                      </option>
                    ))
                  ) : (
                    <option value="គ្មាន">គ្មាន (មិនមានថ្នាក់/កាំប្រាក់)</option>
                  )}
                </Select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  ថ្ងៃខែចូលបម្រើការងារ
                </label>
                <Input
                  type="date"
                  value={joinedDate}
                  onChange={(e) => setJoinedDate(e.target.value)}
                  className="text-xs"
                />
              </div>
            </div>
          </div>

          {/* Section 4: Address */}
          <div className="space-y-3">
            <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5 border-b border-slate-100 pb-1.5">
              <MapPin className="h-4 w-4 text-rose-600" />
              ៤. អាសយដ្ឋានបច្ចុប្បន្ន (រដ្ឋបាលកម្ពុជា ៤ កម្រិត)
            </h4>
            <CambodianAddressPicker
              value={addressCode}
              onChange={(code) => setAddressCode(code)}
            />
          </div>

          {/* Actions */}
          <div className="flex items-center justify-end gap-2 pt-4 border-t border-slate-200">
            <Button type="button" variant="outline" size="sm" onClick={onClose} className="text-xs">
              បោះបង់
            </Button>
            <Button
              type="submit"
              size="sm"
              className="text-xs font-semibold bg-blue-700 hover:bg-blue-800 text-white"
            >
              <Save className="h-4 w-4 mr-1.5" />
              {isEditing ? 'រក្សាទុកការកែប្រែ' : 'បញ្ចូលគ្រូបង្រៀន'}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
