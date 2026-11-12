import { useState, useMemo, useEffect } from 'react';
import { km } from '@/locales/km';
import { toKhmerNum } from '@/lib/khmerNumerals';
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
  TeacherRecord,
  TeacherFormModal,
} from '@/components/teachers/TeacherFormModal';
import { TeacherDetailModal } from '@/components/teachers/TeacherDetailModal';
import { TeacherImportModal } from '@/components/teachers/TeacherImportModal';
import { exportTeachersToExcel, ParsedTeacherRow } from '@/lib/excelTeacherService';
import { batchResolveAddresses } from '@/services/addressService';
import { Link } from 'react-router-dom';
import {
  Plus,
  Edit,
  Trash2,
  Eye,
  Search,
  Users,
  GraduationCap,
  Award,
  CalendarDays,
  CheckCircle2,
  X,
  AlertTriangle,
  RotateCcw,
  FileSpreadsheet,
  Download,
  Loader2,
} from 'lucide-react';
import {
  fetchTeachers,
  createTeacher,
  updateTeacher,
  deleteTeacher,
} from '@/services/teachersService';

export function TeachersPage() {
  const [teachers, setTeachers] = useState<TeacherRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedSpec, setSelectedSpec] = useState('all');
  const [selectedFramework, setSelectedFramework] = useState('all');

  const loadData = async () => {
    setLoading(true);
    const data = await fetchTeachers();
    setTeachers(data);
    const codes = data.map((t) => t.address_code).filter(Boolean);
    if (codes.length > 0) {
      await batchResolveAddresses(codes);
    }
    setLoading(false);
  };

  useEffect(() => {
    loadData();
  }, []);

  // Modals
  const [formOpen, setFormOpen] = useState(false);
  const [detailOpen, setDetailOpen] = useState(false);
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [selectedTeacher, setSelectedTeacher] = useState<TeacherRecord | null>(null);
  const [teacherToDelete, setTeacherToDelete] = useState<TeacherRecord | null>(null);

  // Toast
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 3500);
  };

  // Filtered teachers
  const filteredTeachers = useMemo(() => {
    return teachers.filter((t) => {
      const q = searchTerm.trim().toLowerCase();
      const matchSearch =
        !q ||
        t.name_kh.toLowerCase().includes(q) ||
        (t.name_en && t.name_en.toLowerCase().includes(q)) ||
        (t.civil_servant_id && t.civil_servant_id.toLowerCase().includes(q)) ||
        t.phone.includes(q);

      const matchSpec =
        selectedSpec === 'all' || t.spec1 === selectedSpec || t.spec2 === selectedSpec;

      const matchFramework =
        selectedFramework === 'all' || t.framework.includes(selectedFramework);

      return matchSearch && matchSpec && matchFramework;
    });
  }, [teachers, searchTerm, selectedSpec, selectedFramework]);

  // KPIs
  const totalCount = teachers.length;
  const femaleCount = teachers.filter((t) => t.gender === 'ស្រី').length;
  const femalePct = totalCount > 0 ? Math.round((femaleCount / totalCount) * 100) : 0;
  const homeroomCount = teachers.filter((t) => t.homeroom).length;
  const seniorCount = teachers.filter((t) => t.framework.includes('កម្រិតឧត្តម')).length;

  // Handlers
  const handleOpenAdd = () => {
    setSelectedTeacher(null);
    setFormOpen(true);
  };

  const handleOpenEdit = (t: TeacherRecord) => {
    setSelectedTeacher(t);
    setFormOpen(true);
  };

  const handleOpenDetail = (t: TeacherRecord) => {
    setSelectedTeacher(t);
    setDetailOpen(true);
  };

  const handleSaveTeacher = async (teacherData: TeacherRecord) => {
    if (selectedTeacher) {
      await updateTeacher(teacherData.id, teacherData);
      showToast('រក្សាទុកទិន្នន័យក្នុងម៉ាស៊ីនមេដោយជោគជ័យ');
    } else {
      await createTeacher(teacherData);
      showToast('រក្សាទុកទិន្នន័យក្នុងម៉ាស៊ីនមេដោយជោគជ័យ');
    }
    await loadData();
  };

  const handleConfirmDelete = async () => {
    if (!teacherToDelete) return;
    await deleteTeacher(teacherToDelete.id);
    showToast('រក្សាទុកទិន្នន័យក្នុងម៉ាស៊ីនមេដោយជោគជ័យ');
    setTeacherToDelete(null);
    await loadData();
  };

  const handleExportExcel = async () => {
    try {
      await exportTeachersToExcel(filteredTeachers);
      showToast('បានទាញយកឯកសារបញ្ជីគ្រូបង្រៀន Excel ដោយជោគជ័យ');
    } catch (e) {
      console.error('Export failed:', e);
      alert('មានបញ្ហាក្នុងការទាញយក Excel');
    }
  };

  const handleImportSuccess = async (validRows: ParsedTeacherRow[]) => {
    setLoading(true);
    let successCount = 0;
    const errors: string[] = [];

    for (const r of validRows) {
      try {
        await createTeacher({
          id: `teacher-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          civil_servant_id: r.civilServantId || null,
          name_kh: r.nameKh,
          name_en: r.nameEn,
          gender: r.gender,
          dob: r.dob,
          phone: r.phone,
          email: r.email,
          spec1: r.spec1,
          spec2: r.spec2,
          framework: r.framework,
          rank_level: r.rankLevel,
          salary_grade: r.salaryGrade,
          joined_date: r.joinedDate,
          homeroom: r.homeroom,
          address_code: r.addressCode,
        });
        successCount++;
      } catch (err: any) {
        console.error(`Import failed for ${r.nameKh}:`, err);
        errors.push(`${r.nameKh}: ${err?.message || 'បរាជ័យក្នុងការបញ្ចូល'}`);
      }
    }

    await loadData();
    setLoading(false);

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

  const handleResetFilters = () => {
    setSearchTerm('');
    setSelectedSpec('all');
    setSelectedFramework('all');
  };

  const isFiltered = searchTerm !== '' || selectedSpec !== 'all' || selectedFramework !== 'all';

  return (
    <div className="space-y-6">
      {/* Toast Notification */}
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
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight font-moul">
            {km.nav.teachers}
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            គ្រប់គ្រងបញ្ជីឈ្មោះគ្រូបង្រៀន ឯកទេស ក្របខណ្ឌរដ្ឋ ឋានន្តរស័ក្ដិ និងបន្ទុកថ្នាក់
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <Button
            variant="outline"
            size="sm"
            onClick={handleExportExcel}
            className="text-xs font-semibold border-slate-300 text-slate-700 hover:bg-slate-50"
          >
            <Download className="h-4 w-4 mr-1.5 text-blue-600" />
            ទាញយក Excel
          </Button>

          <Button
            variant="outline"
            size="sm"
            onClick={() => setImportModalOpen(true)}
            className="text-xs font-semibold border-emerald-300 text-emerald-700 hover:bg-emerald-50"
          >
            <FileSpreadsheet className="h-4 w-4 mr-1.5 text-emerald-600" />
            នាំចូល Excel
          </Button>

          <Link to="/assignments">
            <Button variant="outline" size="sm" className="text-xs font-semibold border-indigo-200 text-indigo-700 hover:bg-indigo-50">
              <CalendarDays className="h-4 w-4 mr-1.5 text-indigo-600" />
              ចាត់តាំងមុខវិជ្ជាបង្រៀន
            </Button>
          </Link>

          <Button
            size="sm"
            onClick={handleOpenAdd}
            className="text-xs font-semibold bg-blue-700 hover:bg-blue-800 text-white shadow-xs"
          >
            <Plus className="h-4 w-4 mr-1.5" />
            {km.teacher.addTeacher}
          </Button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <Card className="border-slate-200 shadow-xs">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs text-slate-500 font-medium">គ្រូបង្រៀនសរុប</p>
              <p className="text-2xl font-bold font-sans text-slate-900 mt-1">
                {toKhmerNum(totalCount)} <span className="text-xs font-normal font-sans text-slate-500">នាក់</span>
              </p>
            </div>
            <div className="h-11 w-11 rounded-xl bg-blue-50 text-blue-700 flex items-center justify-center">
              <Users className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="border-slate-200 shadow-xs">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs text-slate-500 font-medium">គ្រូស្រី</p>
              <p className="text-2xl font-bold font-sans text-pink-700 mt-1">
                {toKhmerNum(femaleCount)}{' '}
                <span className="text-xs font-normal font-sans text-pink-500">
                  ({toKhmerNum(femalePct)}%)
                </span>
              </p>
            </div>
            <div className="h-11 w-11 rounded-xl bg-pink-50 text-pink-600 flex items-center justify-center">
              <Users className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="border-slate-200 shadow-xs">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs text-slate-500 font-medium">គ្រូបន្ទុកថ្នាក់</p>
              <p className="text-2xl font-bold font-sans text-amber-700 mt-1">
                {toKhmerNum(homeroomCount)} <span className="text-xs font-normal font-sans text-slate-500">ថ្នាក់</span>
              </p>
            </div>
            <div className="h-11 w-11 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center">
              <GraduationCap className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="border-slate-200 shadow-xs">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs text-slate-500 font-medium">ក្របខណ្ឌឧត្តម</p>
              <p className="text-2xl font-bold font-sans text-emerald-700 mt-1">
                {toKhmerNum(seniorCount)} <span className="text-xs font-normal font-sans text-slate-500">នាក់</span>
              </p>
            </div>
            <div className="h-11 w-11 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center">
              <Award className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Filter Bar */}
      <Card className="border-slate-200 shadow-xs">
        <CardContent className="p-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="relative lg:col-span-2">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <Input
                placeholder="ស្វែងរកតាមឈ្មោះ អត្តលេខបុគ្គលិក ឬលេខទូរស័ព្ទ..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pl-9 text-xs"
              />
            </div>

            <div>
              <Select
                value={selectedSpec}
                onChange={(e) => setSelectedSpec(e.target.value)}
                className="text-xs"
              >
                <option value="all">ឯកទេសទាំងអស់</option>
                <option value="គណិតវិទ្យា">គណិតវិទ្យា</option>
                <option value="ភាសាខ្មែរ">ភាសាខ្មែរ</option>
                <option value="រូបវិទ្យា">រូបវិទ្យា</option>
                <option value="គីមីវិទ្យា">គីមីវិទ្យា</option>
                <option value="ជីវវិទ្យា">ជីវវិទ្យា</option>
                <option value="ភាសាអង់គ្លេស">ភាសាអង់គ្លេស</option>
                <option value="ព័ត៌មានវិទ្យា">ព័ត៌មានវិទ្យា</option>
              </Select>
            </div>

            <div className="flex items-center gap-2">
              <Select
                value={selectedFramework}
                onChange={(e) => setSelectedFramework(e.target.value)}
                className="text-xs flex-1"
              >
                <option value="all">ក្របខណ្ឌទាំងអស់</option>
                <option value="ឧត្តម">កម្រិតឧត្តម</option>
                <option value="មូលដ្ឋាន">កម្រិតមូលដ្ឋាន</option>
                <option value="បឋម">កម្រិតបឋម</option>
                <option value="កិច្ចសន្យា">គ្រូកិច្ចសន្យា</option>
                <option value="កិច្ចព្រមព្រៀង">គ្រូកិច្ចព្រមព្រៀង</option>
                <option value="សហគមន៍">គ្រូសហគមន៍</option>
              </Select>

              {isFiltered && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={handleResetFilters}
                  title="សម្អាតតម្រង"
                  className="h-9 px-2 text-slate-500 hover:text-slate-800"
                >
                  <RotateCcw className="h-4 w-4" />
                </Button>
              )}
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Teachers Table */}
      <Card className="border-slate-200 overflow-hidden shadow-xs">
        <Table>
          <TableHeader>
            <TableRow className="bg-slate-50/80">
              <TableHead className="w-12 text-center text-xs">ល.រ</TableHead>
              <TableHead className="text-xs">អត្តលេខបុគ្គលិក</TableHead>
              <TableHead className="text-xs">{km.teacher.fullNameKh}</TableHead>
              <TableHead className="text-center text-xs">ភេទ</TableHead>
              <TableHead className="text-xs">{km.teacher.phone}</TableHead>
              <TableHead className="text-xs">{km.teacher.specialist1}</TableHead>
              <TableHead className="text-xs">{km.teacher.specialist2}</TableHead>
              <TableHead className="text-xs">{km.teacher.framework}</TableHead>
              <TableHead className="text-center text-xs">{km.teacher.homeroomFor}</TableHead>
              <TableHead className="text-right text-xs">{km.student.actions}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filteredTeachers.map((t, idx) => (
              <TableRow key={t.id} className="hover:bg-slate-50/60 transition-colors">
                <TableCell className="text-center font-sans text-xs text-slate-400">
                  {toKhmerNum(idx + 1)}
                </TableCell>
                <TableCell className="font-sans text-xs">
                  {t.civil_servant_id ? (
                    <span className="font-semibold text-blue-700">{t.civil_servant_id}</span>
                  ) : (
                    <span className="text-slate-300">—</span>
                  )}
                </TableCell>
                <TableCell className="text-xs">
                  <span className="font-bold text-slate-900 block">{t.name_kh}</span>
                  {t.name_en && (
                    <span className="text-[11px] text-slate-400 font-sans block">{t.name_en}</span>
                  )}
                </TableCell>
                <TableCell className="text-center text-xs">
                  <span
                    className={`inline-block px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                      t.gender === 'ស្រី'
                        ? 'bg-pink-100 text-pink-700'
                        : 'bg-blue-100 text-blue-700'
                    }`}
                  >
                    {t.gender}
                  </span>
                </TableCell>
                <TableCell className="font-sans text-xs text-slate-600">
                  {t.phone}
                </TableCell>
                <TableCell>
                  <Badge variant="outline" className="text-blue-700 border-blue-200 bg-blue-50/50 text-xs">
                    {t.spec1}
                  </Badge>
                </TableCell>
                <TableCell className="text-xs text-slate-600">
                  {t.spec2 || '-'}
                </TableCell>
                <TableCell className="text-xs text-slate-600">
                  <span className="truncate block max-w-[180px]" title={t.framework}>
                    {t.framework}
                  </span>
                </TableCell>
                <TableCell className="text-center text-xs">
                  {t.homeroom ? (
                    <Badge variant="secondary" className="font-bold text-xs bg-amber-50 text-amber-800 border-amber-200">
                      ថ្នាក់ {t.homeroom}
                    </Badge>
                  ) : (
                    <span className="text-slate-400">-</span>
                  )}
                </TableCell>
                <TableCell className="text-right text-xs">
                  <div className="flex items-center justify-end space-x-1">
                    <button
                      type="button"
                      onClick={() => handleOpenDetail(t)}
                      title="មើលព័ត៌មានលម្អិត"
                      className="p-1.5 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
                    >
                      <Eye className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleOpenEdit(t)}
                      title="កែប្រែព័ត៌មាន"
                      className="p-1.5 text-slate-400 hover:text-amber-600 hover:bg-amber-50 rounded-lg transition-colors"
                    >
                      <Edit className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setTeacherToDelete(t)}
                      title="លុបគ្រូបង្រៀន"
                      className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </TableCell>
              </TableRow>
            ))}

            {loading && (
              <TableRow>
                <TableCell colSpan={10} className="text-center py-12 text-slate-500 text-xs">
                  <Loader2 className="h-6 w-6 animate-spin mx-auto text-blue-600 mb-2" />
                  កំពុងទាញយកទិន្នន័យ...
                </TableCell>
              </TableRow>
            )}

            {!loading && filteredTeachers.length === 0 && (
              <TableRow>
                <TableCell colSpan={10} className="text-center py-12 text-slate-400 text-xs">
                  មិនមានគ្រូបង្រៀនត្រូវតាមលក្ខខណ្ឌស្វែងរកនេះឡើយ
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </Card>

      {/* Teacher Form Modal */}
      <TeacherFormModal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        onSave={handleSaveTeacher}
        teacher={selectedTeacher}
      />

      {/* Teacher Detail Modal */}
      <TeacherDetailModal
        open={detailOpen}
        onClose={() => setDetailOpen(false)}
        teacher={selectedTeacher}
        onEdit={(t) => handleOpenEdit(t)}
        onRefreshTeacher={loadData}
      />

      {/* Teacher Import Modal */}
      <TeacherImportModal
        open={importModalOpen}
        onClose={() => setImportModalOpen(false)}
        onImportSuccess={handleImportSuccess}
      />

      {/* Delete Confirmation Dialog */}
      {teacherToDelete && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 no-print backdrop-blur-xs animate-in fade-in duration-150"
          onClick={() => setTeacherToDelete(null)}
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
                <h3 className="font-bold text-slate-900 text-sm">បញ្ជាក់ការលុបគ្រូបង្រៀន</h3>
                <p className="text-xs text-slate-500">សកម្មភាពនេះមិនអាចត្រឡប់វិញបានទេ</p>
              </div>
            </div>

            <p className="text-xs text-slate-600 mb-6 leading-relaxed">
              តើអ្នកប្រាកដជាចង់លុបលោកគ្រូ/អ្នកគ្រូឈ្មោះ{' '}
              <span className="font-bold text-slate-900">{teacherToDelete.name_kh}</span> ចេញពីប្រព័ន្ធមែនទេ?
            </p>

            <div className="flex items-center justify-end gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setTeacherToDelete(null)}
                className="text-xs"
              >
                បោះបង់
              </Button>
              <Button
                size="sm"
                onClick={handleConfirmDelete}
                className="text-xs bg-red-600 hover:bg-red-700 text-white"
              >
                លុបគ្រូនេះ
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
