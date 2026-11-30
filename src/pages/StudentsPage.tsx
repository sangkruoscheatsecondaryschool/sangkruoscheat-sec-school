import { useState, useMemo, useEffect } from 'react';
import { km } from '@/locales/km';
import { toKhmerNum, formatDobDDMMYYYY } from '@/lib/khmerNumerals';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import {
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
} from '@/components/ui/table';
import {
  Plus,
  FileSpreadsheet,
  Download,
  Search,
  Eye,
  Edit,
  Trash2,
  Users,
  GraduationCap,
  UserCheck,
  CheckCircle2,
  X,
  AlertTriangle,
  RotateCcw,
  QrCode,
} from 'lucide-react';
import {
  Student,
  StudentCondition,
  STUDENT_CONDITION_LABELS,
  deriveStudentCondition,
} from '@/types/database.types';
import { StudentFormModal } from '@/components/students/StudentFormModal';
import { StudentDetailModal } from '@/components/students/StudentDetailModal';
import { StudentImportModal } from '@/components/students/StudentImportModal';
import { StudentIdCardModal } from '@/components/students/StudentIdCardModal';
import { StudentPromotionModal } from '@/components/students/StudentPromotionModal';
import { exportStudentsToExcel, ParsedStudentRow } from '@/lib/excelStudentService';
import { resolveAddress } from '@/data/cambodianAddresses';
import { batchResolveAddresses } from '@/services/addressService';
import {
  StudentWithClass,
  fetchStudents,
  createStudent,
  updateStudent,
  deleteStudent,
} from '@/services/studentsService';
import { fetchClasses, ClassItem } from '@/services/classesService';
import { useAcademicYear } from '@/hooks/useAcademicYear';
import { useAuth } from '@/contexts/AuthContext';

// (Using centralized data from @/services/studentsService)
export function StudentsPage() {
  const { profile, canManageAcademics, isHomeroomTeacher, homeroomClasses, homeroomClassIds } = useAuth();
  const { activeYear, activeYearId } = useAcademicYear();
  const [students, setStudents] = useState<StudentWithClass[]>([]);
  const [classes, setClasses] = useState<ClassItem[]>([]);
  const [expandedActionRowId, setExpandedActionRowId] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedClass, setSelectedClass] = useState('all');
  const [selectedGender, setSelectedGender] = useState('all');
  const [selectedCondition, setSelectedCondition] = useState<string>('all');
  const [addressMap, setAddressMap] = useState<Record<string, string>>({});

  // Modals state
  const [idCardModalOpen, setIdCardModalOpen] = useState(false);
  const [idCardStudent, setIdCardStudent] = useState<StudentWithClass | null>(null);
  const [promotionModalOpen, setPromotionModalOpen] = useState(false);

  const isScopedToHomeroom = isHomeroomTeacher && !canManageAcademics;

  const loadStudents = async (yearId?: string) => {
    const targetYearId = yearId || activeYearId;
    const [data, clsList] = await Promise.all([
      fetchStudents(undefined, targetYearId),
      fetchClasses(targetYearId),
    ]);
    const scopedClasses = isScopedToHomeroom
      ? clsList.filter((c) => homeroomClassIds.includes(c.id))
      : clsList;
    setClasses(scopedClasses);

    const scopedData = isScopedToHomeroom
      ? data.filter((s) => s.class_id && homeroomClassIds.includes(s.class_id))
      : data;
    setStudents(scopedData);
    const codes = scopedData.flatMap((s) => [s.current_address_code, s.place_of_birth_code]).filter(Boolean);
    if (codes.length > 0) {
      const resolved = await batchResolveAddresses(codes);
      setAddressMap(resolved);
    }
  };

  useEffect(() => {
    if (activeYearId) {
      loadStudents(activeYearId);
    }
  }, [activeYearId, isScopedToHomeroom, homeroomClassIds.join(',')]);

  // Modals state
  const [formModalOpen, setFormModalOpen] = useState(false);
  const [detailModalOpen, setDetailModalOpen] = useState(false);
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [selectedStudent, setSelectedStudent] = useState<StudentWithClass | null>(null);

  // Deletion confirmation state
  const [studentToDelete, setStudentToDelete] = useState<StudentWithClass | null>(null);

  // Notification Toast
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage(null);
    }, 4000);
  };

  // Filtered students
  const filteredStudents = useMemo(() => {
    return students.filter((s) => {
      const q = searchTerm.trim().toLowerCase();
      const matchSearch =
        !q ||
        s.name_kh.toLowerCase().includes(q) ||
        (s.name_en && s.name_en.toLowerCase().includes(q)) ||
        s.student_code.toLowerCase().includes(q) ||
        (s.contact_number && s.contact_number.includes(q));

      const matchClass = selectedClass === 'all' || s.class_name === selectedClass;
      const matchGender = selectedGender === 'all' || s.gender === selectedGender;

      const cond = deriveStudentCondition({
        student_condition: s.student_condition,
        enrollment_type: s.enrollment_type,
        dropout_status: s.dropout_status,
        status: s.status,
      });

      const matchCondition =
        selectedCondition === 'all' ||
        (selectedCondition === 'active_only' &&
          (cond === 'new' || cond === 'repeating' || cond === 're_enrolled' || cond === 'transferred_in')) ||
        cond === selectedCondition;

      return matchSearch && matchClass && matchGender && matchCondition;
    });
  }, [students, searchTerm, selectedClass, selectedGender, selectedCondition]);

  // Key KPI Metrics (dynamically scoped to selectedClass filter)
  const classScopedStudents = useMemo(
    () => (selectedClass === 'all' ? students : students.filter((s) => s.class_name === selectedClass)),
    [students, selectedClass]
  );
  const totalCount = classScopedStudents.length;
  const femaleCount = classScopedStudents.filter((s) => s.gender === 'ស្រី').length;
  const femalePercentage = totalCount > 0 ? Math.round((femaleCount / totalCount) * 100) : 0;
  const repeatingCount = classScopedStudents.filter((s) => s.enrollment_type === 'repeating').length;
  const dropoutCount = classScopedStudents.filter(
    (s) => s.dropout_status === 'dropout_sem1' || s.dropout_status === 'dropout_sem2' || s.status === 'dropped'
  ).length;
  const filteredFemaleCount = filteredStudents.filter((s) => s.gender === 'ស្រី').length;

  // Handlers
  const handleOpenAdd = () => {
    setSelectedStudent(null);
    setFormModalOpen(true);
  };

  const handleOpenEdit = (student: StudentWithClass) => {
    setSelectedStudent(student);
    setFormModalOpen(true);
  };

  const handleOpenDetail = (student: StudentWithClass) => {
    setSelectedStudent(student);
    setDetailModalOpen(true);
  };

  const handleSaveStudent = async (savedData: Partial<Student> & { class_name?: string }) => {
    if (selectedStudent) {
      // Edit existing
      await updateStudent(selectedStudent.id, savedData);
      setStudents((prev) =>
        prev.map((s) =>
          s.id === selectedStudent.id
            ? ({
                ...s,
                ...savedData,
                updated_at: new Date().toISOString(),
              } as StudentWithClass)
            : s
        )
      );
      showToast(`បានកែប្រែព័ត៌មានសិស្ស "${savedData.name_kh}" ដោយជោគជ័យ`);
    } else {
      // Add new
      const created = await createStudent(savedData);
      setStudents((prev) => [created, ...prev]);
      showToast(`បានបញ្ចូលសិស្សថ្មី "${created.name_kh}" ដោយជោគជ័យ`);
    }
  };

  const handleConfirmDelete = async () => {
    if (!studentToDelete) return;
    await deleteStudent(studentToDelete.id);
    setStudents((prev) => prev.filter((s) => s.id !== studentToDelete.id));
    showToast(`បានលុបសិស្ស "${studentToDelete.name_kh}" ចេញពីប្រព័ន្ធរួចរាល់`);
    setStudentToDelete(null);
  };

  const handleImportSuccess = async (validRows: ParsedStudentRow[]) => {
    let successCount = 0;
    const errors: string[] = [];

    for (const row of validRows) {
      try {
        await createStudent({
          student_code: row.studentCode,
          name_kh: row.nameKh,
          name_en: row.nameEn || null,
          gender: row.gender,
          dob: row.dob,
          class_name: row.className,
          status: row.status,
          student_condition: row.studentCondition,
          enrollment_type: row.enrollmentType,
          dropout_status: row.dropoutStatus,
          previous_grade: row.previousGrade || null,
          previous_school: row.previousSchool || null,
          contact_number: row.contactNumber || null,
          father_name: row.fatherName || null,
          mother_name: row.motherName || null,
          place_of_birth_code: row.placeOfBirthCode || null,
          current_address_code: row.currentAddressCode || null,
        });
        successCount++;
      } catch (err: any) {
        console.error(`Failed to import student ${row.nameKh}:`, err);
        errors.push(`${row.nameKh}: ${err?.message || 'បរាជ័យក្នុងការបញ្ចូល'}`);
      }
    }

    await loadStudents();

    if (successCount > 0) {
      showToast('រក្សាទុកទិន្នន័យក្នុងម៉ាស៊ីនមេដោយជោគជ័យ');
    }

    if (errors.length > 0) {
      alert(
        `បានរក្សាទុក ${toKhmerNum(successCount)} នាក់។ មិនអាចរក្សាទុក ${toKhmerNum(errors.length)} នាក់:\n\n` +
        errors.slice(0, 5).join('\n') +
        (errors.length > 5 ? `\n...និង ${toKhmerNum(errors.length - 5)} នាក់ផ្សេងទៀត` : '')
      );
    }
  };

  const handleExportExcel = async () => {
    try {
      await exportStudentsToExcel(filteredStudents, selectedClass, activeYear?.start_date || '2026-11-01');
      showToast('បានទាញយកឯកសារបញ្ជីសិស្ស Excel ដោយជោគជ័យ');
    } catch (e) {
      console.error('Export failed:', e);
      alert('មានបញ្ហាក្នុងការទាញយក Excel');
    }
  };

  const handleResetFilters = () => {
    setSearchTerm('');
    setSelectedClass('all');
    setSelectedGender('all');
    setSelectedCondition('all');
  };

  const isFiltered =
    searchTerm !== '' ||
    selectedClass !== 'all' ||
    selectedGender !== 'all' ||
    selectedCondition !== 'all';

  return (
    <div className="space-y-6">
      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-50 flex items-center gap-2 px-4 py-3 bg-slate-900 text-white rounded-xl shadow-xl border border-slate-700 animate-in slide-in-from-bottom-3 duration-200 text-xs">
          <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
          <span className="font-medium">{toastMessage}</span>
          <button
            onClick={() => setToastMessage(null)}
            className="ml-2 text-slate-400 hover:text-white"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Page Header & Top Action Buttons */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight font-moul">
            {km.nav.students}
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            គ្រប់គ្រងបញ្ជីឈ្មោះសិស្ស អាសយដ្ឋានកម្ពុជា ៤ កម្រិត នាំចូល និងទាញយកជាឯកសារ Excel
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              setIdCardStudent(null);
              setIdCardModalOpen(true);
            }}
            className="font-medium text-xs border-indigo-200 text-indigo-700 bg-indigo-50/50 hover:bg-indigo-100"
          >
            <QrCode className="h-4 w-4 mr-1.5 text-indigo-600" />
            បោះពុម្ពកាតសិស្ស
          </Button>

          <Button
            variant="outline"
            size="sm"
            onClick={() => setPromotionModalOpen(true)}
            className="font-medium text-xs border-blue-200 text-blue-700 bg-blue-50/50 hover:bg-blue-100"
          >
            <GraduationCap className="h-4 w-4 mr-1.5 text-blue-600" />
            បញ្ជូនឡើងថ្នាក់
          </Button>

          <Button
            variant="outline"
            size="sm"
            onClick={handleExportExcel}
            className="font-medium text-xs border-slate-300 hover:bg-slate-50"
          >
            <Download className="h-4 w-4 mr-1.5 text-blue-600" />
            {km.student.exportExcel}
          </Button>

          <Button
            variant="outline"
            size="sm"
            onClick={() => setImportModalOpen(true)}
            className="font-medium text-xs border-emerald-300 text-emerald-700 hover:bg-emerald-50"
          >
            <FileSpreadsheet className="h-4 w-4 mr-1.5 text-emerald-600" />
            {km.student.importExcel}
          </Button>

          <Button
            size="sm"
            onClick={handleOpenAdd}
            className="font-medium text-xs bg-blue-700 hover:bg-blue-800 text-white shadow-xs"
          >
            <Plus className="h-4 w-4 mr-1.5" />
            {km.student.addStudent}
          </Button>
        </div>
      </div>

      {/* KPI Cards Row */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <Card className="border-slate-200 shadow-xs hover:border-slate-300 transition-colors">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs text-slate-500 font-medium">
                សិស្សសរុប{' '}
                {selectedClass !== 'all' && (
                  <span className="text-blue-700 font-semibold">(ថ្នាក់ {selectedClass})</span>
                )}
              </p>
              <p className="text-2xl font-bold font-sans text-slate-900 mt-1">
                {toKhmerNum(totalCount)} <span className="text-xs font-normal font-sans text-slate-500">នាក់</span>
              </p>
            </div>
            <div className="h-11 w-11 rounded-xl bg-blue-50 text-blue-700 flex items-center justify-center">
              <Users className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="border-slate-200 shadow-xs hover:border-slate-300 transition-colors">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs text-slate-500 font-medium">
                សិស្សស្រី{' '}
                {selectedClass !== 'all' && (
                  <span className="text-pink-700 font-semibold">(ថ្នាក់ {selectedClass})</span>
                )}
              </p>
              <p className="text-2xl font-bold font-sans text-pink-700 mt-1">
                {toKhmerNum(femaleCount)}{' '}
                <span className="text-xs font-normal font-sans text-pink-500">
                  ({toKhmerNum(femalePercentage)}%)
                </span>
              </p>
            </div>
            <div className="h-11 w-11 rounded-xl bg-pink-50 text-pink-600 flex items-center justify-center">
              <UserCheck className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="border-slate-200 shadow-xs hover:border-slate-300 transition-colors">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs text-slate-500 font-medium">សិស្សត្រួតថ្នាក់</p>
              <p className="text-2xl font-bold font-sans text-amber-700 mt-1">
                {toKhmerNum(repeatingCount)} <span className="text-xs font-normal font-sans text-slate-500">នាក់</span>
              </p>
            </div>
            <div className="h-11 w-11 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center">
              <RotateCcw className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="border-slate-200 shadow-xs hover:border-slate-300 transition-colors">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs text-slate-500 font-medium">សិស្សបោះបង់ការសិក្សា</p>
              <p className="text-2xl font-bold font-sans text-rose-700 mt-1">
                {toKhmerNum(dropoutCount)} <span className="text-xs font-normal font-sans text-slate-500">នាក់</span>
              </p>
            </div>
            <div className="h-11 w-11 rounded-xl bg-rose-50 text-rose-700 flex items-center justify-center">
              <AlertTriangle className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Advanced Filter Bar */}
      <Card className="border-slate-200 shadow-xs">
        <CardContent className="p-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            {/* Search Input */}
            <div className="relative lg:col-span-2">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <Input
                placeholder="ស្វែងរកតាមឈ្មោះ អត្តលេខ ឬលេខទូរស័ព្ទ..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pl-9 text-xs"
              />
            </div>

            {/* Class Filter */}
            <div>
              <Select
                value={selectedClass}
                onChange={(e) => setSelectedClass(e.target.value)}
                disabled={isScopedToHomeroom && homeroomClasses.length <= 1}
                className="text-xs"
              >
                {isScopedToHomeroom ? (
                  <>
                    {homeroomClasses.length > 1 && <option value="all">ថ្នាក់បន្ទុកទាំងអស់</option>}
                    {homeroomClasses.map((c) => (
                      <option key={c.id} value={c.class_name}>
                        ថ្នាក់បន្ទុក {c.class_name}
                      </option>
                    ))}
                  </>
                ) : (
                  <>
                    <option value="all">{km.student.allClasses}</option>
                    {classes.map((cls) => (
                      <option key={cls.id} value={cls.class_name}>
                        ថ្នាក់ {cls.class_name}
                      </option>
                    ))}
                  </>
                )}
              </Select>
            </div>

            {/* Gender Filter */}
            <div>
              <Select
                value={selectedGender}
                onChange={(e) => setSelectedGender(e.target.value)}
                className="text-xs"
              >
                <option value="all">ភេទទាំងអស់</option>
                <option value="ប្រុស">ភេទ ប្រុស</option>
                <option value="ស្រី">ភេទ ស្រី</option>
              </Select>
            </div>

            {/* Student Condition & Status Filter (លក្ខខណ្ឌសិស្ស) + Reset */}
            <div className="flex items-center gap-2">
              <Select
                value={selectedCondition}
                onChange={(e) => setSelectedCondition(e.target.value)}
                className="text-xs flex-1"
              >
                <option value="all">លក្ខខណ្ឌសិស្សទាំងអស់</option>
                <option value="active_only">កំពុងសិក្សា (ទាំងអស់)</option>
                <option value="new">ថ្មី (ថ្មី / ឡើងថ្នាក់)</option>
                <option value="repeating">ត្រួត (សិស្សត្រួតថ្នាក់)</option>
                <option value="re_enrolled">ចូលរៀនវិញ</option>
                <option value="transferred_in">ផ្ទេរចូល</option>
                <option value="transferred_out">ផ្ទេរចេញ</option>
                <option value="dropout_sem1">បោះបង់ - ឆមាសទី ១</option>
                <option value="dropout_sem2">បោះបង់ - ឆមាសទី ២</option>
                <option value="graduated">បញ្ចប់ការសិក្សា</option>
              </Select>

              {isFiltered && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={handleResetFilters}
                  title="សម្អាតតម្រង"
                  className="h-9 px-2 text-slate-500 hover:text-slate-800 hover:bg-slate-100 shrink-0"
                >
                  <RotateCcw className="h-4 w-4" />
                </Button>
              )}
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Student List Table */}
      <Card className="border-slate-200 overflow-hidden shadow-xs">
        <div className="p-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
          <div className="flex items-center gap-2 flex-wrap">
            <span>
              បង្ហាញលទ្ធផលសរុប{' '}
              <span className="font-bold text-slate-900">{toKhmerNum(filteredStudents.length)}</span> នាក់
            </span>
            <span className="text-slate-300">•</span>
            <span>
              ស្រី <span className="font-bold text-pink-700">{toKhmerNum(filteredFemaleCount)}</span> នាក់
            </span>
          </div>
        </div>

        <Table>
          <TableHeader>
            <TableRow className="bg-slate-50/80">
              <TableHead className="w-12 text-center text-xs">ល.រ</TableHead>
              <TableHead className="text-xs">{km.student.code}</TableHead>
              <TableHead className="text-xs">{km.student.nameKh}</TableHead>
              <TableHead className="text-center text-xs">{km.student.gender}</TableHead>
              <TableHead className="text-center text-xs">{km.student.class}</TableHead>
              <TableHead className="text-center text-xs">លក្ខខណ្ឌសិស្ស</TableHead>
              <TableHead className="text-xs">មកពីថ្នាក់ / សាលា</TableHead>
              <TableHead className="text-xs">{km.student.dob}</TableHead>
              <TableHead className="text-xs">{km.student.contactNumber}</TableHead>
              <TableHead className="text-xs">អាសយដ្ឋានបច្ចុប្បន្ន</TableHead>
              <TableHead className="sticky right-0 z-20 bg-slate-50 text-right text-xs whitespace-nowrap shadow-[-6px_0_10px_-6px_rgba(15,23,42,0.12)] border-l border-slate-200">
                {km.student.actions}
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filteredStudents.map((s, idx) => {
              const currentAddressText =
                (s.current_address_code && addressMap[s.current_address_code]) ||
                resolveAddress(s.current_address_code);
              const condition: StudentCondition = deriveStudentCondition({
                student_condition: s.student_condition,
                enrollment_type: s.enrollment_type,
                dropout_status: s.dropout_status,
                status: s.status,
              });
              const conditionBadgeClass =
                condition === 'dropout_sem1' || condition === 'dropped'
                  ? 'bg-rose-100 text-rose-800 border-rose-300'
                  : condition === 'dropout_sem2'
                  ? 'bg-amber-100 text-amber-800 border-amber-300'
                  : condition === 'transferred_out'
                  ? 'bg-purple-100 text-purple-800 border-purple-300'
                  : condition === 'transferred_in'
                  ? 'bg-cyan-100 text-cyan-800 border-cyan-300'
                  : condition === 're_enrolled'
                  ? 'bg-teal-100 text-teal-800 border-teal-300'
                  : condition === 'repeating'
                  ? 'bg-amber-100 text-amber-900 border-amber-300'
                  : condition === 'graduated'
                  ? 'bg-indigo-100 text-indigo-800 border-indigo-300'
                  : 'bg-emerald-50 text-emerald-700 border-emerald-200';
              return (
                <TableRow key={s.id} className="group hover:bg-slate-50/60 transition-colors">
                  <TableCell className="text-center font-medium text-slate-500 text-xs">
                    {toKhmerNum(idx + 1)}
                  </TableCell>
                  <TableCell className="font-sans font-medium text-blue-700 text-xs">
                    {s.student_code}
                  </TableCell>
                  <TableCell className="text-xs">
                    <span className="font-bold text-slate-900 block">{s.name_kh}</span>
                    {s.name_en && (
                      <span className="text-[11px] text-slate-400 font-sans block">{s.name_en}</span>
                    )}
                  </TableCell>
                  <TableCell className="text-center text-xs">
                    <span
                      className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                        s.gender === 'ស្រី'
                          ? 'bg-pink-100 text-pink-700'
                          : 'bg-blue-100 text-blue-700'
                      }`}
                    >
                      {s.gender}
                    </span>
                  </TableCell>
                  <TableCell className="text-center font-bold text-slate-700 text-xs">
                    <Badge variant="outline" className="font-sans text-xs">
                      {s.class_name || (s.class as any)?.class_name || '7A'}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-center text-xs">
                    <Badge
                      variant="outline"
                      className={`${conditionBadgeClass} text-[10px] whitespace-nowrap`}
                      title={s.dropout_reason || STUDENT_CONDITION_LABELS[condition]}
                    >
                      {condition === 'new'
                        ? (s.grade_level || parseInt((s.class_name || '').replace(/\D/g, ''), 10) || 7) === 7
                          ? 'ថ្មី'
                          : 'ឡើងថ្នាក់'
                        : condition === 'dropout_sem1'
                        ? 'បោះបង់ (ឆ.១)'
                        : condition === 'dropout_sem2'
                        ? 'បោះបង់ (ឆ.២)'
                        : STUDENT_CONDITION_LABELS[condition]}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-xs text-slate-600 max-w-[160px]">
                    {s.previous_grade || s.previous_school ? (
                      <div className="leading-tight">
                        {s.previous_grade && (
                          <span className="font-semibold text-slate-700 block text-[11px]">
                            ថ្នាក់ទី {toKhmerNum(s.previous_grade)}
                          </span>
                        )}
                        {s.previous_school && (
                          <span className="text-[11px] text-slate-500 truncate block" title={s.previous_school}>
                            {s.previous_school}
                          </span>
                        )}
                      </div>
                    ) : (
                      <span className="text-slate-300">—</span>
                    )}
                  </TableCell>
                  <TableCell className="text-xs font-sans text-slate-600">
                    {formatDobDDMMYYYY(s.dob)}
                  </TableCell>
                  <TableCell className="text-xs font-sans text-slate-600">
                    {s.contact_number || '-'}
                  </TableCell>
                  <TableCell className="text-xs text-slate-600 max-w-xs truncate" title={currentAddressText || ''}>
                    {currentAddressText ? (
                      <span className="truncate block">{currentAddressText}</span>
                    ) : (
                      <span className="text-slate-400 italic">មិនបានបញ្ជាក់</span>
                    )}
                  </TableCell>
                  <TableCell className="sticky right-0 z-10 bg-white group-hover:bg-slate-50 text-right text-xs whitespace-nowrap shadow-[-6px_0_10px_-6px_rgba(15,23,42,0.08)] border-l border-slate-100 transition-colors">
                    {/* Desktop: Always show all action buttons cleanly */}
                    <div className="hidden md:flex items-center justify-end space-x-1">
                      <button
                        type="button"
                        onClick={() => {
                          setIdCardStudent(s);
                          setIdCardModalOpen(true);
                        }}
                        title="បោះពុម្ពប័ណ្ណសម្គាល់ខ្លួន (ID Card)"
                        className="p-1.5 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition-colors"
                      >
                        <QrCode className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleOpenDetail(s)}
                        title="មើលព័ត៌មានលម្អិត"
                        className="p-1.5 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
                      >
                        <Eye className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleOpenEdit(s)}
                        title="កែប្រែព័ត៌មាន"
                        className="p-1.5 text-slate-400 hover:text-amber-600 hover:bg-amber-50 rounded-lg transition-colors"
                      >
                        <Edit className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setStudentToDelete(s)}
                        title="លុបសិស្ស"
                        className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>

                    {/* Mobile: Compact '+' toggle button to expand/hide actions */}
                    <div className="flex md:hidden items-center justify-end gap-1">
                      {expandedActionRowId === s.id && (
                        <div className="flex items-center gap-0.5 bg-slate-100 border border-slate-200 rounded-xl p-0.5 animate-in fade-in slide-in-from-right-2 duration-150">
                          <button
                            type="button"
                            onClick={() => {
                              setIdCardStudent(s);
                              setIdCardModalOpen(true);
                              setExpandedActionRowId(null);
                            }}
                            title="បោះពុម្ពប័ណ្ណសម្គាល់ខ្លួន (ID Card)"
                            className="p-1.5 text-indigo-600 hover:bg-indigo-100 rounded-lg"
                          >
                            <QrCode className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              handleOpenDetail(s);
                              setExpandedActionRowId(null);
                            }}
                            title="មើលព័ត៌មានលម្អិត"
                            className="p-1.5 text-blue-600 hover:bg-blue-100 rounded-lg"
                          >
                            <Eye className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              handleOpenEdit(s);
                              setExpandedActionRowId(null);
                            }}
                            title="កែប្រែព័ត៌មាន"
                            className="p-1.5 text-amber-600 hover:bg-amber-100 rounded-lg"
                          >
                            <Edit className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setStudentToDelete(s);
                              setExpandedActionRowId(null);
                            }}
                            title="លុបសិស្ស"
                            className="p-1.5 text-rose-600 hover:bg-rose-100 rounded-lg"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedActionRowId((prev) => (prev === s.id ? null : s.id))
                        }
                        title={expandedActionRowId === s.id ? 'បិទប៊ូតុងសកម្មភាព' : 'បង្ហាញប៊ូតុងសកម្មភាព'}
                        className={`h-8 w-8 rounded-xl border flex items-center justify-center transition-all ${
                          expandedActionRowId === s.id
                            ? 'bg-blue-600 border-blue-600 text-white shadow-xs'
                            : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                        }`}
                      >
                        <Plus
                          className={`h-4 w-4 transition-transform duration-150 ${
                            expandedActionRowId === s.id ? 'rotate-45' : ''
                          }`}
                        />
                      </button>
                    </div>
                  </TableCell>
                </TableRow>
              );
            })}

            {filteredStudents.length === 0 && (
              <TableRow>
                <TableCell colSpan={11} className="text-center py-12 text-slate-400 text-xs">
                  មិនមានសិស្សត្រូវតាមលក្ខខណ្ឌស្វែងរកនេះឡើយ
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </Card>

      {/* Add / Edit Student Modal */}
      <StudentFormModal
        open={formModalOpen}
        onClose={() => setFormModalOpen(false)}
        onSave={handleSaveStudent}
        student={selectedStudent}
      />

      {/* Student Detail Modal */}
      <StudentDetailModal
        open={detailModalOpen}
        onClose={() => setDetailModalOpen(false)}
        student={selectedStudent}
        onEdit={(stu) => {
          setDetailModalOpen(false);
          handleOpenEdit(stu as StudentWithClass);
        }}
      />

      {/* Excel Import Modal */}
      <StudentImportModal
        open={importModalOpen}
        onClose={() => setImportModalOpen(false)}
        onImportSuccess={handleImportSuccess}
      />

      {/* Delete Confirmation Dialog */}
      {studentToDelete && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 no-print backdrop-blur-xs animate-in fade-in duration-150"
          onClick={() => setStudentToDelete(null)}
        >
          <div
            className="w-full max-w-sm rounded-2xl bg-white shadow-2xl border border-slate-200 p-6 animate-in zoom-in-95 duration-150"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-3 text-red-600 mb-4">
              <div className="h-10 w-10 rounded-xl bg-red-100 flex items-center justify-center">
                <AlertTriangle className="h-5 w-5 text-red-600" />
              </div>
              <div>
                <h3 className="font-bold text-slate-900 text-sm">បញ្ជាក់ការលុបសិស្ស</h3>
                <p className="text-xs text-slate-500">សកម្មភាពនេះមិនអាចត្រឡប់វិញបានទេ</p>
              </div>
            </div>

            <p className="text-xs text-slate-600 mb-6 leading-relaxed">
              តើអ្នកប្រាកដជាចង់លុបសិស្សឈ្មោះ{' '}
              <span className="font-bold text-slate-900">{studentToDelete.name_kh}</span> (អត្តលេខ៖{' '}
              <span className="font-sans font-semibold">{studentToDelete.student_code}</span>)
              ចេញពីប្រព័ន្ធមែនទេ?
            </p>

            <div className="flex items-center justify-end gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setStudentToDelete(null)}
                className="text-xs"
              >
                បោះបង់
              </Button>
              <Button
                size="sm"
                onClick={handleConfirmDelete}
                className="text-xs bg-red-600 hover:bg-red-700 text-white"
              >
                លុបសិស្សនេះ
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Student ID Card Generator Modal */}
      {idCardModalOpen && (
        <StudentIdCardModal
          open={idCardModalOpen}
          onClose={() => {
            setIdCardModalOpen(false);
            setIdCardStudent(null);
          }}
          students={filteredStudents}
          initialStudent={idCardStudent}
          academicYearName={activeYear.year_name}
        />
      )}

      {/* Student Promotion & Academic History Modal */}
      {promotionModalOpen && (
        <StudentPromotionModal
          open={promotionModalOpen}
          onClose={() => setPromotionModalOpen(false)}
          onSuccess={() => {
            if (activeYearId) loadStudents(activeYearId);
            showToast('បានបញ្ជូនសិស្សឡើងថ្នាក់ដោយជោគជ័យ!');
          }}
          promotedBy={profile?.full_name_kh || 'គណៈគ្រប់គ្រង'}
        />
      )}
    </div>
  );
}
