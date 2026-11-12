import React, { useState, useEffect } from 'react';
import { km } from '@/locales/km';
import { toKhmerNum } from '@/lib/khmerNumerals';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import {
  Plus,
  Users,
  School,
  Edit,
  Trash2,
  CheckCircle2,
  X,
  AlertTriangle,
  GraduationCap,
  DoorOpen,
  Sparkles,
  UserCheck,
} from 'lucide-react';
import {
  ClassItem,
  fetchClasses,
  createClass,
  updateClass,
  deleteClass,
} from '@/services/classesService';
import { fetchTeachers, TeacherItem } from '@/services/teachersService';
import { useAcademicYear } from '@/hooks/useAcademicYear';
import { ClassCleaningRosterModal } from '@/components/classes/ClassCleaningRosterModal';
import { ClassMonitorModal } from '@/components/classes/ClassMonitorModal';

export function ClassesPage() {
  const { activeYear, activeYearId } = useAcademicYear();
  const [classes, setClasses] = useState<ClassItem[]>([]);
  const [teachers, setTeachers] = useState<TeacherItem[]>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingClass, setEditingClass] = useState<ClassItem | null>(null);

  // New Modals for Cleaning Roster & Class Monitor
  const [cleaningModalClass, setCleaningModalClass] = useState<ClassItem | null>(null);
  const [monitorModalClass, setMonitorModalClass] = useState<ClassItem | null>(null);

  const loadData = async (yearId: string) => {
    const [clsList, tList] = await Promise.all([
      fetchClasses(yearId),
      fetchTeachers(),
    ]);
    setClasses(clsList);
    setTeachers(tList);
  };

  useEffect(() => {
    if (activeYearId) {
      loadData(activeYearId);
    }
  }, [activeYearId]);

  // Form states
  const [className, setClassName] = useState('');
  const [gradeLevel, setGradeLevel] = useState(7);
  const [homeroom, setHomeroom] = useState('មិនទាន់ចាត់តាំង');
  const [room, setRoom] = useState('B201');
  const [classToDelete, setClassToDelete] = useState<ClassItem | null>(null);

  // Toast
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 3500);
  };

  const handleOpenAdd = () => {
    setEditingClass(null);
    setClassName('');
    setGradeLevel(7);
    setHomeroom(teachers[0]?.name_kh || 'មិនទាន់ចាត់តាំង');
    setRoom('B203');
    setModalOpen(true);
  };

  const handleOpenEdit = (c: ClassItem) => {
    setEditingClass(c);
    setClassName(c.class_name);
    setGradeLevel(c.grade_level);
    setHomeroom(c.homeroom || 'មិនទាន់ចាត់តាំង');
    setRoom(c.room);
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!className.trim()) {
      alert('សូមបញ្ចូលឈ្មោះថ្នាក់រៀន (ឧ. 7C)');
      return;
    }

    try {
      const matchedTeacher = teachers.find((t) => t.name_kh === homeroom);
      if (editingClass) {
        await updateClass(editingClass.id, {
          class_name: className.trim(),
          grade_level: gradeLevel,
          homeroom,
          homeroom_teacher_id: matchedTeacher?.id || null,
          room: room.trim(),
        });
      } else {
        await createClass(
          {
            class_name: className.trim(),
            grade_level: gradeLevel,
            homeroom,
            homeroom_teacher_id: matchedTeacher?.id || null,
            room: room.trim(),
          },
          activeYearId
        );
      }
      await loadData(activeYearId);
      showToast('រក្សាទុកទិន្នន័យក្នុងម៉ាស៊ីនមេដោយជោគជ័យ');
      setModalOpen(false);
    } catch (err: any) {
      alert(`មិនអាចរក្សាទុកថ្នាក់រៀនបានទេ: ${err?.message || err}`);
    }
  };

  const handleDelete = async () => {
    if (!classToDelete) return;
    try {
      await deleteClass(classToDelete.id);
      await loadData(activeYearId);
      showToast('រក្សាទុកទិន្នន័យក្នុងម៉ាស៊ីនមេដោយជោគជ័យ');
      setClassToDelete(null);
    } catch (err: any) {
      alert(`មិនអាចលុបថ្នាក់រៀនបានទេ: ${err?.message || err}`);
    }
  };

  const totalStudents = classes.reduce((acc, c) => acc + c.student_count, 0);

  return (
    <div className="space-y-6">
      {/* Toast */}
      {toastMsg && (
        <div className="fixed bottom-6 right-6 z-50 flex items-center gap-2 px-4 py-3 bg-slate-900 text-white rounded-xl shadow-xl border border-slate-700 animate-in slide-in-from-bottom-3 duration-200 text-xs">
          <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
          <span className="font-medium">{toastMsg}</span>
          <button onClick={() => setToastMsg(null)} className="ml-2 text-slate-400 hover:text-white">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold text-slate-900 tracking-tight font-moul">
              {km.nav.classes}
            </h1>
            <Badge variant="outline" className="text-blue-700 bg-blue-50 border-blue-200 font-sans text-xs">
              ឆ្នាំសិក្សា {activeYear.year_name}
            </Badge>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            កំណត់ថ្នាក់រៀន កម្រិតថ្នាក់ (៧, ៨, ៩) បន្ទប់រៀន និងគ្រូបន្ទុកថ្នាក់ សម្រាប់ឆ្នាំសិក្សា {activeYear.year_name}
          </p>
        </div>

        <Button
          size="sm"
          onClick={handleOpenAdd}
          className="text-xs font-semibold bg-blue-700 hover:bg-blue-800 text-white shadow-xs"
        >
          <Plus className="h-4 w-4 mr-1.5" />
          បង្កើតថ្នាក់ថ្មី
        </Button>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <Card className="border-slate-200 shadow-xs">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs text-slate-500 font-medium">ចំនួនថ្នាក់សរុប</p>
              <p className="text-2xl font-bold font-sans text-slate-900 mt-1">
                {toKhmerNum(classes.length)} <span className="text-xs font-normal font-sans text-slate-500">ថ្នាក់</span>
              </p>
            </div>
            <div className="h-10 w-10 rounded-xl bg-blue-50 text-blue-700 flex items-center justify-center">
              <School className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="border-slate-200 shadow-xs">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs text-slate-500 font-medium">សិស្សសរុបគ្រប់ថ្នាក់</p>
              <p className="text-2xl font-bold font-sans text-emerald-700 mt-1">
                {toKhmerNum(totalStudents)} <span className="text-xs font-normal font-sans text-slate-500">នាក់</span>
              </p>
            </div>
            <div className="h-10 w-10 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center">
              <Users className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="border-slate-200 shadow-xs">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs text-slate-500 font-medium">ថ្នាក់ទី ៧</p>
              <p className="text-2xl font-bold font-sans text-indigo-700 mt-1">
                {toKhmerNum(classes.filter((c) => c.grade_level === 7).length)}{' '}
                <span className="text-xs font-normal font-sans text-slate-500">ថ្នាក់</span>
              </p>
            </div>
            <div className="h-10 w-10 rounded-xl bg-indigo-50 text-indigo-700 flex items-center justify-center font-bold text-xs font-sans">
              G7
            </div>
          </CardContent>
        </Card>

        <Card className="border-slate-200 shadow-xs">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs text-slate-500 font-medium">ថ្នាក់ទី ៨ & ៩</p>
              <p className="text-2xl font-bold font-sans text-purple-700 mt-1">
                {toKhmerNum(classes.filter((c) => c.grade_level >= 8).length)}{' '}
                <span className="text-xs font-normal font-sans text-slate-500">ថ្នាក់</span>
              </p>
            </div>
            <div className="h-10 w-10 rounded-xl bg-purple-50 text-purple-700 flex items-center justify-center font-bold text-xs font-sans">
              G8-9
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Classes Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {classes.map((c) => (
          <Card key={c.id} className="border-slate-200 hover:border-blue-400 hover:shadow-md transition-all group">
            <CardHeader className="pb-3 border-b border-slate-100 bg-slate-50/50">
              <div className="flex items-center justify-between">
                <Badge variant="outline" className="text-blue-700 bg-blue-50 border-blue-200 font-semibold text-xs">
                  កម្រិតទី {toKhmerNum(c.grade_level)}
                </Badge>
                <div className="flex items-center gap-1 opacity-80 group-hover:opacity-100 transition-opacity">
                  <button
                    type="button"
                    onClick={() => handleOpenEdit(c)}
                    className="p-1 rounded text-slate-400 hover:text-amber-600 hover:bg-slate-100"
                    title="កែប្រែ"
                  >
                    <Edit className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setClassToDelete(c)}
                    className="p-1 rounded text-slate-400 hover:text-red-600 hover:bg-slate-100"
                    title="លុបថ្នាក់"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between mt-2">
                <CardTitle className="text-2xl font-bold text-slate-900 font-sans tracking-wide">
                  ថ្នាក់ {c.class_name}
                </CardTitle>
                <span className="text-xs font-sans text-slate-500 flex items-center gap-1 bg-white px-2 py-0.5 rounded border border-slate-200">
                  <DoorOpen className="h-3 w-3 text-slate-400" />
                  បន្ទប់ {c.room}
                </span>
              </div>
            </CardHeader>

            <CardContent className="pt-3 text-xs space-y-2.5">
              <div className="flex items-center justify-between text-slate-600">
                <span className="flex items-center gap-1.5">
                  <Users className="h-3.5 w-3.5 text-slate-400" />
                  ចំនួនសិស្សក្នុងថ្នាក់៖
                </span>
                <span className="font-bold font-sans text-slate-900 text-sm">
                  {toKhmerNum(c.student_count)} នាក់
                </span>
              </div>

              <div className="flex items-center justify-between text-slate-600 pt-1 border-t border-slate-100">
                <span className="flex items-center gap-1.5">
                  <GraduationCap className="h-3.5 w-3.5 text-blue-600" />
                  គ្រូបន្ទុកថ្នាក់៖
                </span>
                <span className="font-semibold text-blue-700">{c.homeroom}</span>
              </div>

              {/* Duty Roster & Class Monitor buttons */}
              <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setCleaningModalClass(c)}
                  className="w-1/2 text-[11px] font-semibold border-emerald-200 text-emerald-800 bg-emerald-50/50 hover:bg-emerald-100 h-8 px-2"
                >
                  <Sparkles className="h-3.5 w-3.5 mr-1 text-emerald-600 shrink-0" />
                  <span className="truncate">វេនសម្អាត</span>
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setMonitorModalClass(c)}
                  className="w-1/2 text-[11px] font-semibold border-indigo-200 text-indigo-800 bg-indigo-50/50 hover:bg-indigo-100 h-8 px-2"
                >
                  <UserCheck className="h-3.5 w-3.5 mr-1 text-indigo-600 shrink-0" />
                  <span className="truncate">ប្រធានថ្នាក់</span>
                </Button>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Add / Edit Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 no-print backdrop-blur-xs animate-in fade-in duration-150"
          onClick={() => setModalOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-3xl bg-white shadow-2xl border border-slate-200 p-6 animate-in zoom-in-95 duration-150"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3 mb-4">
              <h3 className="font-bold text-slate-900 font-moul text-sm">
                {editingClass ? 'កែប្រែថ្នាក់រៀន' : 'បង្កើតថ្នាក់ថ្មី'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-4 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  ឈ្មោះថ្នាក់ (*)
                </label>
                <Input
                  value={className}
                  onChange={(e) => setClassName(e.target.value)}
                  placeholder="ឧ. 7C ឬ 8C"
                  className="font-sans text-xs uppercase"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    កម្រិតថ្នាក់ (*)
                  </label>
                  <Select
                    value={String(gradeLevel)}
                    onChange={(e) => setGradeLevel(parseInt(e.target.value, 10))}
                    className="text-xs"
                  >
                    <option value="7">ថ្នាក់ទី ៧</option>
                    <option value="8">ថ្នាក់ទី ៨</option>
                    <option value="9">ថ្នាក់ទី ៩</option>
                  </Select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    បន្ទប់រៀន
                  </label>
                  <Input
                    value={room}
                    onChange={(e) => setRoom(e.target.value)}
                    placeholder="B203"
                    className="font-sans text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  គ្រូបន្ទុកថ្នាក់
                </label>
                <Select
                  value={homeroom}
                  onChange={(e) => setHomeroom(e.target.value)}
                  className="text-xs"
                >
                  <option value="មិនទាន់ចាត់តាំង">-- មិនទាន់ចាត់តាំង --</option>
                  {teachers.map((t) => (
                    <option key={t.id} value={t.name_kh}>
                      {t.name_kh}
                    </option>
                  ))}
                </Select>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setModalOpen(false)}
                  className="text-xs"
                >
                  បោះបង់
                </Button>
                <Button
                  type="submit"
                  size="sm"
                  className="text-xs font-semibold bg-blue-700 hover:bg-blue-800 text-white"
                >
                  {editingClass ? 'រក្សាទុក' : 'បង្កើតថ្នាក់'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation */}
      {classToDelete && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 no-print backdrop-blur-xs animate-in fade-in duration-150"
          onClick={() => setClassToDelete(null)}
        >
          <div
            className="w-full max-w-sm rounded-3xl bg-white shadow-2xl border border-slate-200 p-6 animate-in zoom-in-95 duration-150"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-3 text-red-600 mb-3">
              <div className="h-10 w-10 rounded-xl bg-red-100 flex items-center justify-center">
                <AlertTriangle className="h-5 w-5" />
              </div>
              <div>
                <h3 className="font-bold text-slate-900 text-sm">បញ្ជាក់ការលុបថ្នាក់</h3>
                <p className="text-xs text-slate-500">សកម្មភាពនេះមិនអាចត្រឡប់វិញបានទេ</p>
              </div>
            </div>

            <p className="text-xs text-slate-600 mb-5 leading-relaxed">
              តើអ្នកប្រាកដជាចង់លុប <span className="font-bold text-slate-900">ថ្នាក់ {classToDelete.class_name}</span> (បន្ទប់ {classToDelete.room}) ចេញពីប្រព័ន្ធមែនទេ?
            </p>

            <div className="flex items-center justify-end gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setClassToDelete(null)}
                className="text-xs"
              >
                បោះបង់
              </Button>
              <Button
                size="sm"
                onClick={handleDelete}
                className="text-xs bg-red-600 hover:bg-red-700 text-white font-semibold"
              >
                លុបថ្នាក់នេះ
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Cleaning Duty Roster Modal */}
      {cleaningModalClass && (
        <ClassCleaningRosterModal
          open={Boolean(cleaningModalClass)}
          onClose={() => setCleaningModalClass(null)}
          classroom={cleaningModalClass}
          academicYearName={activeYear.year_name}
        />
      )}

      {/* Class Monitor Account Modal */}
      {monitorModalClass && (
        <ClassMonitorModal
          open={Boolean(monitorModalClass)}
          onClose={() => setMonitorModalClass(null)}
          classroom={monitorModalClass}
        />
      )}
    </div>
  );
}
