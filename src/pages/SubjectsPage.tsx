import React, { useState, useEffect } from 'react';
import { km } from '@/locales/km';
import { toKhmerNum } from '@/lib/khmerNumerals';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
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
  Edit,
  Trash2,
  CheckCircle2,
  X,
  RefreshCw,
} from 'lucide-react';
import {
  fetchSubjects,
  saveSubject,
  deleteSubject,
  SubjectItem,
} from '@/services/subjectsService';

export function SubjectsPage() {
  const [subjects, setSubjects] = useState<SubjectItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingSubj, setEditingSubj] = useState<SubjectItem | null>(null);

  // Form states
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [maxG7, setMaxG7] = useState(75);
  const [maxG8, setMaxG8] = useState(75);
  const [maxG9, setMaxG9] = useState(75);
  const [active, setActive] = useState(true);
  const [saving, setSaving] = useState(false);

  // Toast
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 3500);
  };

  const loadData = async () => {
    setLoading(true);
    const data = await fetchSubjects();
    setSubjects(data);
    setLoading(false);
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleOpenAdd = () => {
    setEditingSubj(null);
    setCode('');
    setName('');
    setMaxG7(75);
    setMaxG8(75);
    setMaxG9(75);
    setActive(true);
    setModalOpen(true);
  };

  const handleOpenEdit = (s: SubjectItem) => {
    setEditingSubj(s);
    setCode(s.code);
    setName(s.name);
    setMaxG7(s.maxG7);
    setMaxG8(s.maxG8);
    setMaxG9(s.maxG9);
    setActive(s.active);
    setModalOpen(true);
  };

  const handleToggleActive = async (s: SubjectItem) => {
    const nextActive = !s.active;
    setSubjects((prev) =>
      prev.map((item) => (item.code === s.code ? { ...item, active: nextActive } : item))
    );
    try {
      await saveSubject({ ...s, active: nextActive });
      showToast('រក្សាទុកទិន្នន័យក្នុងម៉ាស៊ីនមេដោយជោគជ័យ');
    } catch (err: any) {
      alert(`មិនអាចរក្សាទុកស្ថានភាពមុខវិជ្ជាបានទេ: ${err?.message || err}`);
      await loadData();
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!code.trim() || !name.trim()) {
      alert('សូមបញ្ចូលកូដ និងឈ្មោះមុខវិជ្ជា');
      return;
    }

    setSaving(true);
    try {
      await saveSubject({
        id: editingSubj?.id,
        code: code.trim().toUpperCase(),
        name: name.trim(),
        maxG7,
        maxG8,
        maxG9,
        active,
      });

      showToast('រក្សាទុកទិន្នន័យក្នុងម៉ាស៊ីនមេដោយជោគជ័យ');
      setModalOpen(false);
      await loadData();
    } catch (err: any) {
      alert(`មិនអាចរក្សាទុកមុខវិជ្ជាបានទេ: ${err?.message || err}`);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (s: SubjectItem) => {
    if (!s.id) return;
    if (window.confirm(`តើលោកអ្នកពិតជាចង់លុបមុខវិជ្ជា "${s.name}" (${s.code}) មែនទេ?`)) {
      const ok = await deleteSubject(s.id);
      if (ok) {
        showToast('រក្សាទុកទិន្នន័យក្នុងម៉ាស៊ីនមេដោយជោគជ័យ');
        await loadData();
      } else {
        alert('មិនអាចលុបមុខវិជ្ជានេះបានទេ ព្រោះមុខវិជ្ជានេះកំពុងត្រូវបានប្រើប្រាស់ក្នុងកាលវិភាគ ឬពិន្ទុ។');
      }
    }
  };

  return (
    <div className="space-y-6">
      {/* Toast Notification */}
      {toastMsg && (
        <div className="fixed bottom-6 right-6 z-50 flex items-center gap-2 px-4 py-3 bg-slate-900 text-white rounded-xl shadow-xl border border-slate-700 animate-in slide-in-from-bottom-3 duration-200 text-xs">
          <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
          <span className="font-medium">{toastMsg}</span>
          <button
            onClick={() => setToastMsg(null)}
            className="ml-2 text-slate-400 hover:text-white"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight font-moul">
            {km.nav.subjects}
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            បញ្ជីមុខវិជ្ជាផ្លូវការ និងការកំណត់ពិន្ទុពេញតាមកម្រិតថ្នាក់ (ភ្ជាប់ទិន្នន័យផ្ទាល់ជាមួយម៉ាស៊ីនមេ)
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            size="sm"
            variant="outline"
            onClick={loadData}
            disabled={loading}
            className="text-xs font-semibold"
          >
            <RefreshCw className={`h-3.5 w-3.5 mr-1 ${loading ? 'animate-spin' : ''}`} />
            ផ្ទុកឡើងវិញ
          </Button>
          <Button
            size="sm"
            onClick={handleOpenAdd}
            className="text-xs font-semibold bg-blue-700 hover:bg-blue-800 text-white shadow-xs"
          >
            <Plus className="h-4 w-4 mr-1.5" />
            បន្ថែមមុខវិជ្ជាថ្មី
          </Button>
        </div>
      </div>

      {/* Table */}
      <Card className="border-slate-200 overflow-hidden shadow-xs">
        <Table>
          <TableHeader>
            <TableRow className="bg-slate-50/80">
              <TableHead className="w-20">កូដ</TableHead>
              <TableHead>ឈ្មោះមុខវិជ្ជា</TableHead>
              <TableHead className="text-center">ពិន្ទុពេញ (ថ្នាក់ទី ៧)</TableHead>
              <TableHead className="text-center">ពិន្ទុពេញ (ថ្នាក់ទី ៨)</TableHead>
              <TableHead className="text-center">ពិន្ទុពេញ (ថ្នាក់ទី ៩)</TableHead>
              <TableHead className="text-center">ស្ថានភាព</TableHead>
              <TableHead className="text-right">សកម្មភាព</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableRow>
                <TableCell colSpan={7} className="h-32 text-center text-xs text-slate-400">
                  <div className="flex items-center justify-center gap-2">
                    <RefreshCw className="h-4 w-4 animate-spin text-blue-600" />
                    <span>កំពុងទាញទិន្នន័យមុខវិជ្ជាពីម៉ាស៊ីនមេ...</span>
                  </div>
                </TableCell>
              </TableRow>
            ) : subjects.length === 0 ? (
              <TableRow>
                <TableCell colSpan={7} className="h-32 text-center text-xs text-slate-400">
                  មិនទាន់មានមុខវិជ្ជាណាមួយឡើយ។ សូមចុច «បន្ថែមមុខវិជ្ជាថ្មី»
                </TableCell>
              </TableRow>
            ) : (
              subjects.map((s) => (
                <TableRow key={s.id || s.code} className="hover:bg-slate-50/60 transition-colors">
                  <TableCell className="font-sans font-bold text-blue-700 text-xs">
                    {s.code}
                  </TableCell>
                  <TableCell className="font-bold text-slate-900 text-xs">
                    {s.name}
                  </TableCell>
                  <TableCell className="text-center font-sans font-bold text-slate-700 text-xs">
                    {toKhmerNum(s.maxG7)}
                  </TableCell>
                  <TableCell className="text-center font-sans font-bold text-slate-700 text-xs">
                    {toKhmerNum(s.maxG8)}
                  </TableCell>
                  <TableCell className="text-center font-sans font-bold text-slate-700 text-xs">
                    {toKhmerNum(s.maxG9)}
                  </TableCell>
                  <TableCell className="text-center">
                    <button
                      type="button"
                      onClick={() => handleToggleActive(s)}
                      className="inline-flex items-center gap-1 cursor-pointer"
                    >
                      {s.active ? (
                        <Badge variant="success" className="text-[10px]">
                          សកម្ម
                        </Badge>
                      ) : (
                        <Badge variant="secondary" className="text-[10px]">
                          អសកម្ម
                        </Badge>
                      )}
                    </button>
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="flex items-center justify-end gap-1">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => handleOpenEdit(s)}
                        className="h-8 w-8 p-0 text-slate-400 hover:text-amber-600 hover:bg-amber-50"
                        title="កែប្រែមុខវិជ្ជា"
                      >
                        <Edit className="h-4 w-4" />
                      </Button>
                      {s.id && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => handleDelete(s)}
                          className="h-8 w-8 p-0 text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                          title="លុបមុខវិជ្ជា"
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </Card>

      {/* Add / Edit Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 no-print backdrop-blur-xs animate-in fade-in duration-150"
          onClick={() => setModalOpen(false)}
        >
          <div
            className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-md p-6 animate-in zoom-in-95 duration-150"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 mb-4">
              <h3 className="font-bold text-slate-900 font-moul text-sm">
                {editingSubj ? 'កែប្រែមុខវិជ្ជា' : 'បន្ថែមមុខវិជ្ជាថ្មី'}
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
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    កូដមុខវិជ្ជា (*)
                  </label>
                  <Input
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                    placeholder="ឧ. MATH"
                    className="font-sans text-xs uppercase"
                    autoFocus
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    ឈ្មោះមុខវិជ្ជា (*)
                  </label>
                  <Input
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="ឧ. គណិតវិទ្យា"
                    className="text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    ពិន្ទុពេញ (ទី ៧)
                  </label>
                  <Input
                    type="number"
                    value={maxG7}
                    onChange={(e) => setMaxG7(Number(e.target.value))}
                    className="font-sans text-xs"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    ពិន្ទុពេញ (ទី ៨)
                  </label>
                  <Input
                    type="number"
                    value={maxG8}
                    onChange={(e) => setMaxG8(Number(e.target.value))}
                    className="font-sans text-xs"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    ពិន្ទុពេញ (ទី ៩)
                  </label>
                  <Input
                    type="number"
                    value={maxG9}
                    onChange={(e) => setMaxG9(Number(e.target.value))}
                    className="font-sans text-xs"
                  />
                </div>
              </div>

              <div className="pt-3 flex justify-end gap-2 border-t border-slate-100">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setModalOpen(false)}
                  disabled={saving}
                  className="text-xs"
                >
                  បោះបង់
                </Button>
                <Button
                  type="submit"
                  disabled={saving}
                  className="text-xs font-semibold bg-blue-700 hover:bg-blue-800 text-white shadow-xs"
                >
                  {saving ? 'កំពុងរក្សាទុក...' : editingSubj ? 'កែប្រែ' : 'បន្ថែម'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
