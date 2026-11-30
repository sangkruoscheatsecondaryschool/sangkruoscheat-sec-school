import React, { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { resolveAddressFromDb } from '@/services/addressService';
import {
  fetchSalaryPositions,
  fetchTeacherSalaryHistory,
  addTeacherSalaryPromotion,
  deleteTeacherSalaryPromotion,
  SalaryPosition,
  TeacherSalaryHistoryItem,
  FALLBACK_SALARY_POSITIONS,
  getRanksForFramework,
  filterSalaryPositions,
  hasRankAndSalary,
} from '@/services/salaryService';
import { TeacherRecord } from './TeacherFormModal';
import { formatDobDDMMYYYY } from '@/lib/khmerNumerals';
import {
  X,
  Phone,
  Mail,
  Calendar,
  GraduationCap,
  Award,
  MapPin,
  Edit,
  TrendingUp,
  Plus,
  Trash2,
  FileText,
  CheckCircle2,
  Loader2,
} from 'lucide-react';

interface TeacherDetailModalProps {
  open: boolean;
  onClose: () => void;
  teacher: TeacherRecord | null;
  onEdit?: (teacher: TeacherRecord) => void;
  onRefreshTeacher?: () => void;
}

const PROMOTION_TYPES = [
  'ឡើងតាមវេន (២ ឆ្នាំម្តង)',
  'ឡើងតាមគុណសម្បត្តិ (ពិសេស)',
  'តាំងស៊ប់ក្នុងក្របខណ្ឌ',
  'ផ្ទេរក្របខណ្ឌរដ្ឋ',
  'ផ្លាស់ប្តូរតួនាទី / ឋានន្តរស័ក្ដិ',
];

export function TeacherDetailModal({
  open,
  onClose,
  teacher,
  onEdit,
  onRefreshTeacher,
}: TeacherDetailModalProps) {
  const [activeTab, setActiveTab] = useState<'info' | 'history'>('info');
  const [resolvedAddr, setResolvedAddr] = useState('');

  // Salary history state
  const [salaryHistory, setSalaryHistory] = useState<TeacherSalaryHistoryItem[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [showAddPromotion, setShowAddPromotion] = useState(false);
  const [submittingPromotion, setSubmittingPromotion] = useState(false);
  const [notificationMsg, setNotificationMsg] = useState('');

  // Salary positions for promotion form
  const [salaryPositions, setSalaryPositions] = useState<SalaryPosition[]>(FALLBACK_SALARY_POSITIONS);

  // Promotion form inputs
  const [promoRankLevel, setPromoRankLevel] = useState('');
  const [promoSalaryGrade, setPromoSalaryGrade] = useState('');
  const [promoEffectiveDate, setPromoEffectiveDate] = useState(new Date().toISOString().slice(0, 10));
  const [promoType, setPromoType] = useState(PROMOTION_TYPES[0]);
  const [promoReferenceDoc, setPromoReferenceDoc] = useState('');
  const [promoNotes, setPromoNotes] = useState('');

  // Load address and salary data when modal opens
  useEffect(() => {
    if (!open || !teacher) return;

    setActiveTab('info');
    setShowAddPromotion(false);
    setNotificationMsg('');

    // Load full address from DB
    resolveAddressFromDb(teacher.address_code).then(setResolvedAddr);

    const ranksForFw = getRanksForFramework(teacher.framework);
    const initialRank =
      teacher.rank_level && ranksForFw.some((r) => r.value === teacher.rank_level)
        ? teacher.rank_level
        : ranksForFw[0]?.value || '';
    setPromoRankLevel(initialRank);

    // Load salary positions
    fetchSalaryPositions().then((positions) => {
      setSalaryPositions(positions);
      const filtered = filterSalaryPositions(positions, teacher.framework, initialRank);
      if (filtered.length > 0) {
        const matchCurrent = filtered.some((p) => p.display_label === teacher.salary_grade);
        setPromoSalaryGrade(matchCurrent ? teacher.salary_grade! : filtered[0].display_label);
      } else if (positions.length > 0) {
        setPromoSalaryGrade(teacher.salary_grade || positions[0].display_label);
      }
    });

    // Load teacher's salary history
    loadHistory(teacher.id);
  }, [open, teacher]);

  const loadHistory = async (teacherId: string) => {
    setLoadingHistory(true);
    const hist = await fetchTeacherSalaryHistory(teacherId);
    setSalaryHistory(hist);
    setLoadingHistory(false);
  };

  const handleAddPromotion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!teacher) return;
    if (!promoSalaryGrade) {
      alert('សូមជ្រើសរើសថ្នាក់/កាំប្រាក់');
      return;
    }

    setSubmittingPromotion(true);
    const matchingPos = salaryPositions.find((p) => p.display_label === promoSalaryGrade);

    const res = await addTeacherSalaryPromotion({
      teacher_id: teacher.id,
      salary_position_id: matchingPos?.id || null,
      salary_grade: promoSalaryGrade,
      rank_level: promoRankLevel,
      effective_date: promoEffectiveDate,
      promotion_type: promoType,
      reference_document: promoReferenceDoc.trim() || undefined,
      notes: promoNotes.trim() || undefined,
    });

    setSubmittingPromotion(false);

    if (res.success) {
      setNotificationMsg('រក្សាទុកទិន្នន័យក្នុងម៉ាស៊ីនមេដោយជោគជ័យ');
      setShowAddPromotion(false);
      // Reload history & notify parent to refresh teacher list
      await loadHistory(teacher.id);
      if (onRefreshTeacher) onRefreshTeacher();
      setTimeout(() => setNotificationMsg(''), 4000);
    } else {
      alert('មិនអាចរក្សាទុកបានទេ៖ ' + (res.error || ''));
    }
  };

  const handleDeleteHistory = async (historyId: string) => {
    if (!window.confirm('តើអ្នកពិតជាចង់លុបកំណត់ត្រាប្រវត្តិនេះមែនទេ?')) return;
    const ok = await deleteTeacherSalaryPromotion(historyId);
    if (ok && teacher) {
      loadHistory(teacher.id);
      setNotificationMsg('រក្សាទុកទិន្នន័យក្នុងម៉ាស៊ីនមេដោយជោគជ័យ');
      setTimeout(() => setNotificationMsg(''), 4000);
    }
  };

  if (!open || !teacher) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 no-print backdrop-blur-xs animate-in fade-in duration-150"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl rounded-3xl bg-white shadow-2xl border border-slate-200 overflow-hidden animate-in zoom-in-95 duration-150 flex flex-col max-h-[90vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="relative bg-gradient-to-r from-blue-700 via-indigo-700 to-indigo-800 p-6 text-white shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="absolute top-4 right-4 p-1 rounded-lg text-white/70 hover:text-white hover:bg-white/10"
          >
            <X className="h-5 w-5" />
          </button>

          <div className="flex items-center gap-4">
            <div className="h-16 w-16 rounded-2xl bg-white/20 backdrop-blur-xs border border-white/30 flex items-center justify-center text-2xl font-bold font-moul shrink-0 shadow-inner">
              {teacher.name_kh.slice(0, 1)}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-lg font-moul tracking-wide">{teacher.name_kh}</h3>
                <span className="text-[11px] bg-white/20 px-2 py-0.5 rounded-full text-white">
                  {teacher.gender}
                </span>
              </div>
              <p className="text-xs text-white/80 font-mono mt-0.5">
                {teacher.name_en || 'Teacher Profile'}
              </p>
              <div className="flex items-center gap-2 mt-2 flex-wrap">
                <span className="text-[11px] bg-emerald-500/80 px-2.5 py-0.5 rounded-full font-semibold">
                  {teacher.spec1}
                </span>
                {teacher.spec2 && (
                  <span className="text-[11px] bg-blue-500/80 px-2.5 py-0.5 rounded-full font-semibold">
                    {teacher.spec2}
                  </span>
                )}
                {teacher.homeroom && (
                  <span className="text-[11px] bg-amber-400 text-amber-950 px-2.5 py-0.5 rounded-full font-bold">
                    បន្ទុកថ្នាក់ {teacher.homeroom}
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Navigation Tabs */}
          <div className="flex items-center gap-2 mt-4 pt-3 border-t border-white/15">
            <button
              type="button"
              onClick={() => setActiveTab('info')}
              className={`text-xs px-3 py-1.5 rounded-xl font-medium transition-all ${
                activeTab === 'info'
                  ? 'bg-white text-blue-900 font-bold shadow-sm'
                  : 'text-white/80 hover:text-white hover:bg-white/10'
              }`}
            >
              ព័ត៌មានទូទៅ
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('history')}
              className={`text-xs px-3 py-1.5 rounded-xl font-medium flex items-center gap-1.5 transition-all ${
                activeTab === 'history'
                  ? 'bg-white text-blue-900 font-bold shadow-sm'
                  : 'text-white/80 hover:text-white hover:bg-white/10'
              }`}
            >
              <TrendingUp className="h-3.5 w-3.5" />
              ប្រវត្តិថ្នាក់ និងកាំប្រាក់
              {salaryHistory.length > 0 && (
                <span className="ml-1 px-1.5 py-0.2 rounded-full text-[10px] bg-blue-100 text-blue-800 font-bold">
                  {salaryHistory.length}
                </span>
              )}
            </button>
          </div>
        </div>

        {/* Success Alert */}
        {notificationMsg && (
          <div className="bg-emerald-50 border-b border-emerald-200 px-6 py-2.5 text-xs text-emerald-800 font-medium flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
            {notificationMsg}
          </div>
        )}

        {/* Content Body */}
        <div className="p-6 space-y-5 overflow-y-auto flex-1">
          {activeTab === 'info' ? (
            <>
              {/* Civil Servant Framework (ក្របខណ្ឌរដ្ឋបាល) */}
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
                <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                  <Award className="h-4 w-4 text-amber-600" />
                  ព័ត៌មានក្របខណ្ឌរដ្ឋ និងឋានន្តរស័ក្ដិ
                </h4>

                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div>
                    <span className="text-slate-400 block">អត្តលេខបុគ្គលិក (មុខងារសាធារណៈ)</span>
                    {hasRankAndSalary(teacher.framework) ? (
                      <span className="font-mono font-bold text-blue-700 mt-0.5 block">
                        {teacher.civil_servant_id || 'មិនទាន់បញ្ចូល'}
                      </span>
                    ) : (
                      <span className="text-slate-500 mt-0.5 block">
                        មិនមាន (គ្រូមិនមានក្របខណ្ឌ)
                      </span>
                    )}
                  </div>
                  <div>
                    <span className="text-slate-400 block">ប្រភេទក្របខណ្ឌ</span>
                    <span className="font-semibold text-slate-800 mt-0.5 block">{teacher.framework}</span>
                  </div>
                  <div>
                    <span className="text-slate-400 block">ឋានន្តរស័ក្ដិបច្ចុប្បន្ន</span>
                    <span className="font-semibold text-slate-800 mt-0.5 block">{teacher.rank_level || '-'}</span>
                  </div>
                  <div>
                    <span className="text-slate-400 block">កាំប្រាក់ / ថ្នាក់បច្ចុប្បន្ន</span>
                    <span className="font-semibold text-blue-700 mt-0.5 block">{teacher.salary_grade || '-'}</span>
                  </div>
                  <div className="col-span-2">
                    <span className="text-slate-400 block">ថ្ងៃចូលបម្រើការងារ</span>
                    <span className="font-mono text-slate-700 mt-0.5 block">{teacher.joined_date || '-'}</span>
                  </div>
                </div>
              </div>

              {/* Contact Details */}
              <div className="space-y-3">
                <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                  <Phone className="h-4 w-4 text-blue-600" />
                  ទំនាក់ទំនង & ព័ត៌មានទូទៅ
                </h4>

                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div className="flex items-center gap-2 p-2.5 rounded-xl bg-slate-50 border border-slate-100">
                    <Phone className="h-4 w-4 text-slate-400" />
                    <div>
                      <span className="text-[10px] text-slate-400 block">លេខទូរស័ព្ទ</span>
                      <span className="font-mono font-semibold text-slate-800">{teacher.phone}</span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 p-2.5 rounded-xl bg-slate-50 border border-slate-100">
                    <Mail className="h-4 w-4 text-slate-400" />
                    <div>
                      <span className="text-[10px] text-slate-400 block">អ៊ីមែល</span>
                      <span className="font-mono font-medium text-slate-800 truncate block max-w-[140px]">
                        {teacher.email || 'មិនមាន'}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 p-2.5 rounded-xl bg-slate-50 border border-slate-100">
                    <Calendar className="h-4 w-4 text-slate-400" />
                    <div>
                      <span className="text-[10px] text-slate-400 block">ថ្ងៃខែកំណើត</span>
                      <span className="font-mono text-slate-800">{formatDobDDMMYYYY(teacher.dob)}</span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 p-2.5 rounded-xl bg-slate-50 border border-slate-100">
                    <GraduationCap className="h-4 w-4 text-slate-400" />
                    <div>
                      <span className="text-[10px] text-slate-400 block">គ្រូបន្ទុកថ្នាក់</span>
                      <span className="font-bold text-slate-800">
                        {teacher.homeroom ? `ថ្នាក់ ${teacher.homeroom}` : 'គ្មាន'}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Address (Resolved dynamically from DB) */}
              <div className="space-y-1.5">
                <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                  <MapPin className="h-4 w-4 text-rose-600" />
                  អាសយដ្ឋានបច្ចុប្បន្ន (ទាញពីប្រព័ន្ធរដ្ឋបាលជាតិ)
                </h4>
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-700 leading-relaxed font-medium">
                  {resolvedAddr || 'កំពុងទាញទិន្នន័យ...'}
                </div>
              </div>
            </>
          ) : (
            /* Salary & Promotion History Tab */
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="text-sm font-bold text-slate-800 flex items-center gap-1.5">
                    <Award className="h-4 w-4 text-blue-600" />
                    ប្រវត្តិដំឡើងថ្នាក់ និងកាំប្រាក់
                  </h4>
                  <p className="text-xs text-slate-500">
                    កំណត់ត្រាផ្លូវការនៃការដំឡើងកាំប្រាក់ និងឋានន្តរស័ក្ដិរបស់គ្រូបង្រៀន
                  </p>
                </div>

                {!showAddPromotion && (
                  <Button
                    size="sm"
                    onClick={() => setShowAddPromotion(true)}
                    className="text-xs bg-blue-700 hover:bg-blue-800 text-white"
                  >
                    <Plus className="h-3.5 w-3.5 mr-1" />
                    កត់ត្រាការដំឡើងថ្មី
                  </Button>
                )}
              </div>

              {/* Promotion Form */}
              {showAddPromotion && (
                <form
                  onSubmit={handleAddPromotion}
                  className="p-4 rounded-2xl bg-blue-50/70 border border-blue-200 space-y-3"
                >
                  <h5 className="text-xs font-bold text-blue-900 flex items-center justify-between border-b border-blue-200 pb-2">
                    <span>បញ្ចូលប្រវត្តិដំឡើងកាំប្រាក់ថ្មី</span>
                    <button
                      type="button"
                      onClick={() => setShowAddPromotion(false)}
                      className="text-slate-400 hover:text-slate-600"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </h5>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        ឋានន្តរស័ក្ដិ
                      </label>
                      <Select
                        value={promoRankLevel}
                        onChange={(e) => {
                          const newRank = e.target.value;
                          setPromoRankLevel(newRank);
                          const nextPositions = filterSalaryPositions(
                            salaryPositions,
                            teacher.framework,
                            newRank
                          );
                          if (nextPositions.length > 0) {
                            setPromoSalaryGrade(nextPositions[0].display_label);
                          }
                        }}
                        className="text-xs bg-white"
                      >
                        {getRanksForFramework(teacher.framework).map((r) => (
                          <option key={r.value} value={r.value}>
                            {r.label}
                          </option>
                        ))}
                      </Select>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        ថ្នាក់ / កាំប្រាក់ថ្មី (*)
                      </label>
                      <Select
                        value={promoSalaryGrade}
                        onChange={(e) => setPromoSalaryGrade(e.target.value)}
                        className="text-xs bg-white"
                        required
                      >
                        {filterSalaryPositions(
                          salaryPositions,
                          teacher.framework,
                          promoRankLevel
                        ).map((pos) => (
                          <option key={pos.id} value={pos.display_label}>
                            {pos.display_label}
                          </option>
                        ))}
                      </Select>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        កាលបរិច្ឆេទឡើងជាធរមាន (*)
                      </label>
                      <Input
                        type="date"
                        value={promoEffectiveDate}
                        onChange={(e) => setPromoEffectiveDate(e.target.value)}
                        className="text-xs bg-white"
                        required
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        ប្រភេទនៃការដំឡើង
                      </label>
                      <Select
                        value={promoType}
                        onChange={(e) => setPromoType(e.target.value)}
                        className="text-xs bg-white"
                      >
                        {PROMOTION_TYPES.map((t) => (
                          <option key={t} value={t}>
                            {t}
                          </option>
                        ))}
                      </Select>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        លិខិតយោង / ប្រកាសលេខ
                      </label>
                      <Input
                        type="text"
                        placeholder="ឧ. ប្រកាសលេខ ១២៣ អយក.ប្រក"
                        value={promoReferenceDoc}
                        onChange={(e) => setPromoReferenceDoc(e.target.value)}
                        className="text-xs bg-white"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        ចំណាំផ្សេងៗ
                      </label>
                      <Input
                        type="text"
                        placeholder="កំណត់សម្គាល់បន្ថែម..."
                        value={promoNotes}
                        onChange={(e) => setPromoNotes(e.target.value)}
                        className="text-xs bg-white"
                      />
                    </div>
                  </div>

                  <div className="flex items-center justify-end gap-2 pt-2 border-t border-blue-200">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setShowAddPromotion(false)}
                      className="text-xs"
                    >
                      បោះបង់
                    </Button>
                    <Button
                      type="submit"
                      size="sm"
                      disabled={submittingPromotion}
                      className="text-xs bg-blue-700 hover:bg-blue-800 text-white font-medium"
                    >
                      {submittingPromotion ? (
                        <>
                          <Loader2 className="h-3.5 w-3.5 animate-spin mr-1" />
                          កំពុងរក្សាទុក...
                        </>
                      ) : (
                        'រក្សាទុកការដំឡើង'
                      )}
                    </Button>
                  </div>
                </form>
              )}

              {/* History Timeline List */}
              {loadingHistory ? (
                <div className="py-8 text-center text-xs text-slate-500 flex items-center justify-center gap-2">
                  <Loader2 className="h-4 w-4 animate-spin text-blue-600" />
                  កំពុងទាញយកប្រវត្តិថ្នាក់/កាំប្រាក់...
                </div>
              ) : salaryHistory.length === 0 ? (
                <div className="py-8 text-center text-xs text-slate-400 bg-slate-50 rounded-2xl border border-dashed border-slate-200 p-6">
                  <Award className="h-8 w-8 text-slate-300 mx-auto mb-2" />
                  <p className="font-semibold text-slate-600">មិនទាន់មានប្រវត្តិដំឡើងកាំប្រាក់នៅឡើយទេ</p>
                  <p className="text-[11px] text-slate-400 mt-1">
                    ចុចប៊ូតុង &ldquo;កត់ត្រាការដំឡើងថ្មី&rdquo; ខាងលើដើម្បីចាប់ផ្តើមកត់ត្រា
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {salaryHistory.map((item, index) => (
                    <div
                      key={item.id}
                      className="p-3.5 rounded-2xl border border-slate-200 bg-white hover:border-blue-200 transition-all flex items-start justify-between gap-3 shadow-xs"
                    >
                      <div className="flex items-start gap-3">
                        <div
                          className={`h-8 w-8 rounded-xl flex items-center justify-center shrink-0 ${
                            index === 0
                              ? 'bg-blue-100 text-blue-700 font-bold'
                              : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          <TrendingUp className="h-4 w-4" />
                        </div>
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-bold text-slate-900">
                              {item.salary_grade}
                            </span>
                            {item.rank_level && (
                              <span className="text-[10px] bg-slate-100 text-slate-700 px-2 py-0.5 rounded font-medium">
                                {item.rank_level}
                              </span>
                            )}
                            {index === 0 && (
                              <span className="text-[10px] bg-emerald-100 text-emerald-800 px-2 py-0.2 rounded-full font-bold">
                                បច្ចុប្បន្ន
                              </span>
                            )}
                          </div>

                          <div className="flex items-center gap-3 text-[11px] text-slate-500 flex-wrap">
                            <span className="flex items-center gap-1 font-mono">
                              <Calendar className="h-3 w-3" />
                              {item.effective_date}
                            </span>
                            <span className="text-slate-400">•</span>
                            <span className="text-blue-700 font-medium">{item.promotion_type}</span>
                            {item.reference_document && (
                              <>
                                <span className="text-slate-400">•</span>
                                <span className="flex items-center gap-1 text-slate-600">
                                  <FileText className="h-3 w-3" />
                                  {item.reference_document}
                                </span>
                              </>
                            )}
                          </div>

                          {item.notes && (
                            <p className="text-[11px] text-slate-600 bg-slate-50 px-2.5 py-1 rounded border border-slate-100 mt-1">
                              {item.notes}
                            </p>
                          )}
                        </div>
                      </div>

                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => handleDeleteHistory(item.id)}
                        className="text-slate-400 hover:text-red-600 hover:bg-red-50 h-8 w-8 p-0"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-slate-200 px-6 py-3.5 bg-slate-50 shrink-0">
          <Button variant="outline" size="sm" onClick={onClose} className="text-xs">
            បិទ
          </Button>

          {onEdit && (
            <Button
              size="sm"
              onClick={() => {
                onClose();
                onEdit(teacher);
              }}
              className="text-xs font-semibold bg-blue-700 hover:bg-blue-800 text-white"
            >
              <Edit className="h-4 w-4 mr-1.5" />
              កែប្រែព័ត៌មាន
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
