import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { km } from '@/locales/km';
import { toKhmerNum } from '@/lib/khmerNumerals';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import {
  CalendarPreset,
  getCalendarPresets,
} from '@/lib/calendarPresets';
import {
  fetchAcademicYears,
  createAcademicYear,
  setActiveAcademicYear,
  fetchAcademicTerms,
  fetchAllTermMonths,
  saveSemesterMonthsConfig,
  sortTermMonthsChronologically,
  AcademicYearRow,
  AcademicTermRow,
  TermMonthRow,
} from '@/services/calendarService';
import {
  Calendar,
  Plus,
  CheckCircle2,
  X,
  CalendarDays,
  Settings2,
} from 'lucide-react';

export interface MonthItem {
  id: string;
  nameKh: string;
  shortName: string;
  monthNumber: number; // 1 to 12
  order: number; // Academic order: 1 = Oct, 2 = Nov, ..., 12 = Sep
}

export const ALL_MONTHS: MonthItem[] = [
  { id: 'oct', nameKh: 'ខែតុលា', shortName: 'តុលា', monthNumber: 10, order: 1 },
  { id: 'nov', nameKh: 'ខែវិច្ឆិកា', shortName: 'វិច្ឆិកា', monthNumber: 11, order: 2 },
  { id: 'dec', nameKh: 'ខែធ្នូ', shortName: 'ធ្នូ', monthNumber: 12, order: 3 },
  { id: 'jan', nameKh: 'ខែមករា', shortName: 'មករា', monthNumber: 1, order: 4 },
  { id: 'feb', nameKh: 'ខែកុម្ភៈ', shortName: 'កុម្ភៈ', monthNumber: 2, order: 5 },
  { id: 'mar', nameKh: 'ខែមីនា', shortName: 'មីនា', monthNumber: 3, order: 6 },
  { id: 'apr', nameKh: 'ខែមេសា', shortName: 'មេសា', monthNumber: 4, order: 7 },
  { id: 'may', nameKh: 'ខែឧសភា', shortName: 'ឧសភា', monthNumber: 5, order: 8 },
  { id: 'jun', nameKh: 'ខែមិថុនា', shortName: 'មិថុនា', monthNumber: 6, order: 9 },
  { id: 'jul', nameKh: 'ខែកក្កដា', shortName: 'កក្កដា', monthNumber: 7, order: 10 },
  { id: 'aug', nameKh: 'ខែសីហា', shortName: 'សីហា', monthNumber: 8, order: 11 },
  { id: 'sep', nameKh: 'ខែកញ្ញា', shortName: 'កញ្ញា', monthNumber: 9, order: 12 },
];

export interface SemesterConfig {
  term: 1 | 2;
  title: string;
  startMonth: string;
  endMonth: string;
  examMonth: string;
  months: string[];
}

function getMonthsRange(startId: string, endId: string): string[] {
  const startIdx = ALL_MONTHS.findIndex((m) => m.id === startId);
  const endIdx = ALL_MONTHS.findIndex((m) => m.id === endId);
  if (startIdx === -1 || endIdx === -1) return [];

  if (startIdx <= endIdx) {
    return ALL_MONTHS.slice(startIdx, endIdx + 1).map((m) => m.id);
  } else {
    return [...ALL_MONTHS.slice(startIdx), ...ALL_MONTHS.slice(0, endIdx + 1)].map((m) => m.id);
  }
}

export function CalendarPage() {
  const [years, setYears] = useState<AcademicYearRow[]>([]);
  const [selectedYearId, setSelectedYearId] = useState<string>('');
  const [terms, setTerms] = useState<AcademicTermRow[]>([]);
  const [termMonths, setTermMonths] = useState<TermMonthRow[]>([]);

  // Modal for Semester Month Config
  const [configModalTerm, setConfigModalTerm] = useState<1 | 2 | null>(null);
  const [editStartMonth, setEditStartMonth] = useState('oct');
  const [editEndMonth, setEditEndMonth] = useState('jan');
  const [editExamMonth, setEditExamMonth] = useState('jan');
  const [editMonths, setEditMonths] = useState<string[]>(['oct', 'nov', 'dec', 'jan']);

  // Modal for New Academic Year
  const [newYearModalOpen, setNewYearModalOpen] = useState(false);
  const [newYearName, setNewYearName] = useState('២០២៧-២០២៨');
  const [newStartDate, setNewStartDate] = useState('2027-10-01');
  const [newEndDate, setNewEndDate] = useState('2028-07-31');

  // Presets from Settings
  const [presets, setPresets] = useState<CalendarPreset[]>(getCalendarPresets);

  // Toast
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 3500);
  };

  // 1. Initial Load of Academic Years
  const reloadYears = async () => {
    const list = await fetchAcademicYears();
    setYears(list);
    if (list.length > 0 && !selectedYearId) {
      const current = list.find((y) => y.is_current) || list[0];
      setSelectedYearId(current.id);
    }
  };

  useEffect(() => {
    reloadYears();
  }, []);

  // 2. Load Terms & Term Months for selectedYearId
  const reloadTermsAndMonths = async (yearId: string) => {
    if (!yearId) return;
    try {
      const termsList = await fetchAcademicTerms(yearId);
      setTerms(termsList);
      if (termsList.length > 0) {
        const mList = await fetchAllTermMonths(termsList.map((t) => t.id));
        setTermMonths(mList);
      } else {
        setTermMonths([]);
      }
    } catch (err) {
      console.error('Failed to load terms & months:', err);
    }
  };

  useEffect(() => {
    if (selectedYearId) {
      reloadTermsAndMonths(selectedYearId);
    }
  }, [selectedYearId]);

  const currentYear = years.find((y) => y.id === selectedYearId) || years[0] || {
    id: '',
    year_name: '2026-2027',
    is_current: true,
    start_date: '2026-10-01',
    end_date: '2027-08-31',
  };

  // Compute semester configs dynamically from term_months
  const semesterConfigs: Record<1 | 2, SemesterConfig> = {
    1: {
      term: 1,
      title: 'ឆមាសទី ១',
      startMonth: 'oct',
      endMonth: 'jan',
      examMonth: 'jan',
      months: ['oct', 'nov', 'dec', 'jan'],
    },
    2: {
      term: 2,
      title: 'ឆមាសទី ២',
      startMonth: 'mar',
      endMonth: 'jul',
      examMonth: 'jul',
      months: ['mar', 'apr', 'may', 'jun', 'jul'],
    },
  };

  // Populate from DB rows
  terms.forEach((t) => {
    const termNum = t.term_number as 1 | 2;
    if (termNum === 1 || termNum === 2) {
      const monthsOfTerm = sortTermMonthsChronologically(
        termMonths.filter((m) => m.academic_term_id === t.id)
      );
      if (monthsOfTerm.length > 0) {
        const monthIds = monthsOfTerm
          .map((m) => {
            const found = ALL_MONTHS.find((all) => all.monthNumber === m.month_number);
            return found?.id || 'oct';
          })
          .filter(Boolean);

        const examMonthRow = monthsOfTerm.find((m) => m.is_semester_exam);
        const examMonthId =
          ALL_MONTHS.find((all) => all.monthNumber === examMonthRow?.month_number)?.id ||
          monthIds[monthIds.length - 1];

        semesterConfigs[termNum] = {
          term: termNum,
          title: t.term_name_kh || (termNum === 1 ? 'ឆមាសទី ១' : 'ឆមាសទី ២'),
          startMonth: monthIds[0] || (termNum === 1 ? 'oct' : 'mar'),
          endMonth: monthIds[monthIds.length - 1] || (termNum === 1 ? 'jan' : 'jul'),
          examMonth: examMonthId || monthIds[monthIds.length - 1],
          months: monthIds,
        };
      }
    }
  });

  const handleSetActiveYear = async (id: string) => {
    const ok = await setActiveAcademicYear(id);
    if (ok) {
      await reloadYears();
      showToast('រក្សាទុកទិន្នន័យក្នុងម៉ាស៊ីនមេដោយជោគជ័យ');
    }
  };

  const handleAddYear = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newYearName.trim()) return;

    const res = await createAcademicYear({
      year_name: newYearName.trim(),
      start_date: newStartDate,
      end_date: newEndDate,
    });

    if (res) {
      await reloadYears();
      setSelectedYearId(res.id);
      setNewYearModalOpen(false);
      showToast('រក្សាទុកទិន្នន័យក្នុងម៉ាស៊ីនមេដោយជោគជ័យ');
    } else {
      alert('មានបញ្ហាក្នុងការបង្កើតឆ្នាំសិក្សា');
    }
  };

  // Open Semester Config Modal
  const openSemesterConfig = (term: 1 | 2) => {
    setPresets(getCalendarPresets());
    const cfg = semesterConfigs[term];
    setConfigModalTerm(term);
    setEditStartMonth(cfg.startMonth);
    setEditEndMonth(cfg.endMonth);
    setEditExamMonth(cfg.examMonth);
    setEditMonths([...cfg.months]);
  };

  const handleRangeChange = (newStart: string, newEnd: string) => {
    setEditStartMonth(newStart);
    setEditEndMonth(newEnd);
    const range = getMonthsRange(newStart, newEnd);
    setEditMonths(range);
    if (!range.includes(editExamMonth)) {
      setEditExamMonth(range[range.length - 1] || newEnd);
    }
  };

  const handleToggleMonth = (mId: string) => {
    let nextList: string[];
    if (editMonths.includes(mId)) {
      if (editMonths.length <= 1) {
        alert('ឆមាសត្រូវមានយ៉ាងហោចណាស់ ១ ខែសិក្សា!');
        return;
      }
      nextList = editMonths.filter((id) => id !== mId);
    } else {
      nextList = [...editMonths, mId].sort((a, b) => {
        const orderA = ALL_MONTHS.find((m) => m.id === a)?.order || 0;
        const orderB = ALL_MONTHS.find((m) => m.id === b)?.order || 0;
        return orderA - orderB;
      });
    }
    setEditMonths(nextList);
    if (nextList.length > 0) {
      setEditStartMonth(nextList[0]);
      setEditEndMonth(nextList[nextList.length - 1]);
      if (!nextList.includes(editExamMonth)) {
        setEditExamMonth(nextList[nextList.length - 1]);
      }
    }
  };

  const applyPreset = (preset: CalendarPreset) => {
    if (!configModalTerm) return;
    const details = configModalTerm === 1 ? preset.term1 : preset.term2;
    handleRangeChange(details.startMonth, details.endMonth);
    setEditExamMonth(details.examMonth);
  };

  const handleSaveSemesterConfig = async () => {
    if (!configModalTerm) return;
    const termObj = terms.find((t) => t.term_number === configModalTerm);
    if (!termObj) {
      alert('មិនទាន់មានទិន្នន័យឆមាសនេះក្នុងម៉ាស៊ីនមេនៅឡើយ');
      return;
    }

    const payload = editMonths.map((mId) => {
      const mObj = ALL_MONTHS.find((m) => m.id === mId)!;
      return {
        month_number: mObj.monthNumber,
        month_name_kh: mObj.nameKh,
        is_semester_exam: mId === editExamMonth,
      };
    });

    const ok = await saveSemesterMonthsConfig(termObj.id, payload);
    if (ok) {
      await reloadTermsAndMonths(selectedYearId);
      setConfigModalTerm(null);
      showToast('រក្សាទុកទិន្នន័យក្នុងម៉ាស៊ីនមេដោយជោគជ័យ');
    } else {
      alert('មានបញ្ហាក្នុងការរក្សាទុក');
    }
  };

  const getMonthName = (id: string) => ALL_MONTHS.find((m) => m.id === id)?.nameKh || id;
  const getShortMonthName = (id: string) => ALL_MONTHS.find((m) => m.id === id)?.shortName || id;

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
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight font-moul">
            {km.nav.academicCalendar}
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            កំណត់ឆ្នាំសិក្សា បែងចែកចន្លោះខែឆមាសទី ១ & ២ និងខែប្រឡងឆមាស (Semester Exam) ផ្ទាល់ក្នុងម៉ាស៊ីនមេ
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            size="sm"
            onClick={() => setNewYearModalOpen(true)}
            className="text-xs font-semibold bg-blue-700 hover:bg-blue-800 text-white shadow-xs"
          >
            <Plus className="h-4 w-4 mr-1.5" />
            បន្ថែមឆ្នាំសិក្សាថ្មី
          </Button>
        </div>
      </div>

      {/* Academic Year Selector Bar */}
      <Card className="border-slate-200 shadow-xs">
        <CardContent className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-blue-50 text-blue-700 flex items-center justify-center">
              <Calendar className="h-5 w-5" />
            </div>
            <div>
              <span className="text-xs text-slate-500 font-medium">ឆ្នាំសិក្សាដែលបានជ្រើសរើស</span>
              <div className="flex items-center gap-2 mt-0.5">
                <Select
                  value={selectedYearId}
                  onChange={(e) => setSelectedYearId(e.target.value)}
                  className="text-xs font-bold font-sans h-8"
                >
                  {years.map((y) => (
                    <option key={y.id} value={y.id}>
                      ឆ្នាំសិក្សា {y.year_name} {y.is_current ? '(សកម្ម)' : ''}
                    </option>
                  ))}
                </Select>
                {currentYear.is_current ? (
                  <Badge variant="success" className="text-[10px]">
                    កំពុងដំណើរការ
                  </Badge>
                ) : (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => handleSetActiveYear(currentYear.id)}
                    className="text-[11px] h-8 text-blue-700 border-blue-200"
                  >
                    កំណត់ជាឆ្នាំសកម្ម
                  </Button>
                )}
              </div>
            </div>
          </div>

          <div className="text-xs text-slate-500 font-sans">
            ចាប់ផ្តើម៖ <span className="font-semibold text-slate-700">{currentYear.start_date}</span> • បញ្ចប់៖{' '}
            <span className="font-semibold text-slate-700">{currentYear.end_date}</span>
          </div>
        </CardContent>
      </Card>

      {/* 2 Semesters Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {([1, 2] as const).map((term) => {
          const cfg = semesterConfigs[term];
          const isTerm1 = term === 1;

          return (
            <Card key={term} className="border-slate-200 shadow-xs overflow-hidden flex flex-col justify-between">
              <div>
                <CardHeader
                  className={`border-b border-slate-100 ${
                    isTerm1
                      ? 'bg-gradient-to-r from-blue-50/80 via-slate-50 to-white'
                      : 'bg-gradient-to-r from-indigo-50/80 via-slate-50 to-white'
                  } pb-3`}
                >
                  <div className="flex items-center justify-between">
                    <Badge variant={isTerm1 ? 'default' : 'secondary'} className="text-xs font-bold">
                      {cfg.title}
                    </Badge>
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold text-slate-600 bg-white/80 px-2 py-0.5 rounded-md border border-slate-200 shadow-2xs">
                        {getShortMonthName(cfg.startMonth)} - {getShortMonthName(cfg.endMonth)}
                      </span>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => openSemesterConfig(term)}
                        className="text-[11px] h-7 px-2 border-slate-300 text-blue-700 hover:bg-blue-50"
                      >
                        <Settings2 className="h-3.5 w-3.5 mr-1" />
                        ផ្លាស់ប្ដូរខែ
                      </Button>
                    </div>
                  </div>
                  <CardTitle className="text-base font-bold text-slate-900 mt-2 font-moul">
                    បញ្ជីខែសិក្សា & ប្រឡង{cfg.title}
                  </CardTitle>
                  <p className="text-[11px] text-slate-500">
                    មានចំនួន {toKhmerNum(cfg.months.length)} ខែសិក្សា (ពី {getMonthName(cfg.startMonth)} ដល់{' '}
                    {getMonthName(cfg.endMonth)})
                  </p>
                </CardHeader>

                <CardContent className="p-4 space-y-2.5 text-xs">
                  {cfg.months.map((mId) => {
                    const isExam = cfg.examMonth === mId;
                    const mInfo = ALL_MONTHS.find((m) => m.id === mId);

                    return (
                      <div
                        key={mId}
                        className={`p-3 rounded-xl border flex items-center justify-between transition-all ${
                          isExam
                            ? 'bg-amber-50/80 border-amber-300/80'
                            : 'bg-slate-50 border-slate-200/80 hover:bg-slate-100/50'
                        }`}
                      >
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-slate-800 text-xs">{mInfo?.nameKh || mId}</span>
                            {isExam && (
                              <Badge className="bg-amber-500 text-white text-[9px] px-1.5 py-0">
                                ខែប្រឡងឆមាស
                              </Badge>
                            )}
                          </div>
                          <span className="text-[10px] text-slate-500">
                            {isExam
                              ? 'រួមទាំងការប្រឡងឆមាសបញ្ចប់ និងគណនាមធ្យមភាគ (ទម្ងន់ ៥០%)'
                              : 'ពិន្ទុប្រចាំខែ (ទម្ងន់ ៥០%)'}
                          </span>
                        </div>
                        <Badge variant="outline" className="text-[11px] font-sans">
                          {isExam ? 'EXAM' : 'ប្រចាំខែ'}
                        </Badge>
                      </div>
                    );
                  })}

                  {/* Semester Exam Summary Card */}
                  <div className="p-3.5 rounded-xl bg-gradient-to-r from-amber-50 to-orange-50 border border-amber-300 flex items-center justify-between text-amber-900 shadow-xs mt-3">
                    <div>
                      <span className="font-bold text-sm block">ប្រឡង{cfg.title}</span>
                      <span className="text-[10px] text-amber-800">
                        ប្រព្រឹត្តទៅក្នុង {getMonthName(cfg.examMonth)} (គណនាមធ្យមភាគ{cfg.title}
                        {term === 2 ? ' និងប្រចាំឆ្នាំ' : ''})
                      </span>
                    </div>
                    <Badge className="bg-amber-600 text-white text-[10px] font-sans">
                      SEMESTER EXAM
                    </Badge>
                  </div>
                </CardContent>
              </div>

              <div className="p-4 border-t border-slate-100 bg-slate-50/50 flex items-center justify-between text-xs">
                <span className="text-slate-500">
                  ខែចាប់ផ្តើម៖ <strong className="text-slate-700">{getMonthName(cfg.startMonth)}</strong>
                </span>
                <span className="text-slate-500">
                  ខែបញ្ចប់៖ <strong className="text-slate-700">{getMonthName(cfg.endMonth)}</strong>
                </span>
              </div>
            </Card>
          );
        })}
      </div>

      {/* Modal: Configure Semester Months Range & Exam */}
      {configModalTerm !== null && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 no-print backdrop-blur-xs animate-in fade-in duration-150"
          onClick={() => setConfigModalTerm(null)}
        >
          <div
            className="w-full max-w-lg rounded-3xl bg-white shadow-2xl border border-slate-200 p-6 animate-in zoom-in-95 duration-150"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3 mb-4">
              <div className="flex items-center gap-2">
                <div className="h-8 w-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
                  <CalendarDays className="h-4 w-4" />
                </div>
                <div>
                  <h3 className="font-bold text-slate-900 font-moul text-sm">
                    កំណត់ចន្លោះខែ {configModalTerm === 1 ? 'ឆមាសទី ១' : 'ឆមាសទី ២'}
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    ជ្រើសរើសខែចាប់ផ្តើម ដល់ខែបញ្ចប់ និងខែសម្រាប់រៀបចំការប្រឡងឆមាស
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setConfigModalTerm(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-4 text-xs">
              {/* Presets */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-[11px] font-semibold text-slate-600">
                    គំរូកាលវិភាគកំណត់ស្រាប់ (Presets)៖
                  </label>
                  <Link
                    to="/settings#calendar-presets"
                    className="text-[10px] text-indigo-600 hover:text-indigo-800 font-medium flex items-center gap-1"
                    title="ចូលទៅកំណត់ ឬកែប្រែគំរូបវេសនកាល"
                  >
                    <Settings2 className="h-3 w-3" />
                    កំណត់គំរូក្នុង Settings
                  </Link>
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  {presets.map((p) => {
                    const details = configModalTerm === 1 ? p.term1 : p.term2;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => applyPreset(p)}
                        className="px-2.5 py-1 rounded-lg bg-indigo-50 text-indigo-700 hover:bg-indigo-100 border border-indigo-200 font-medium text-[11px] transition-colors"
                        title={p.description}
                      >
                        {p.name} ({getShortMonthName(details.startMonth)} - {getShortMonthName(details.endMonth)})
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Month Range Selectors */}
              <div className="p-3.5 bg-slate-50 rounded-2xl border border-slate-200/80 space-y-3">
                <span className="font-semibold text-slate-800 block text-xs">
                  ជ្រើសរើសចន្លោះខែ (From Month - To Month)
                </span>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-medium text-slate-600 mb-1">ពីខែ (ចាប់ផ្តើម)</label>
                    <Select
                      value={editStartMonth}
                      onChange={(e) => handleRangeChange(e.target.value, editEndMonth)}
                      className="text-xs"
                    >
                      {ALL_MONTHS.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.nameKh} ({m.shortName})
                        </option>
                      ))}
                    </Select>
                  </div>
                  <div>
                    <label className="block font-medium text-slate-600 mb-1">ដល់ខែ (បញ្ចប់)</label>
                    <Select
                      value={editEndMonth}
                      onChange={(e) => handleRangeChange(editStartMonth, e.target.value)}
                      className="text-xs"
                    >
                      {ALL_MONTHS.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.nameKh} ({m.shortName})
                        </option>
                      ))}
                    </Select>
                  </div>
                </div>

                {/* Exam Month Selector */}
                <div className="pt-2 border-t border-slate-200">
                  <label className="block font-semibold text-amber-900 mb-1">
                    ខែរៀបចំការប្រឡងឆមាស (Semester Exam Month) (*)
                  </label>
                  <Select
                    value={editExamMonth}
                    onChange={(e) => setEditExamMonth(e.target.value)}
                    className="text-xs bg-amber-50/50 border-amber-300 font-semibold"
                  >
                    {editMonths.map((mId) => (
                      <option key={mId} value={mId}>
                        {getMonthName(mId)} (ជាខែប្រឡងឆមាស)
                      </option>
                    ))}
                  </Select>
                </div>
              </div>

              {/* Individual Month Checkboxes / Chips */}
              <div>
                <label className="block font-semibold text-slate-700 mb-1.5">
                  ខែដែលបានជ្រើសរើសក្នុងឆមាសនេះ ({toKhmerNum(editMonths.length)} ខែ)៖
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {ALL_MONTHS.map((m) => {
                    const isSelected = editMonths.includes(m.id);
                    const isExam = editExamMonth === m.id;

                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => handleToggleMonth(m.id)}
                        className={`px-3 py-1.5 rounded-xl border text-xs font-medium transition-all flex items-center gap-1.5 ${
                          isSelected
                            ? isExam
                              ? 'bg-amber-500 text-white border-amber-600 shadow-xs'
                              : 'bg-blue-600 text-white border-blue-700 shadow-xs'
                            : 'bg-white text-slate-600 border-slate-200 hover:border-slate-300'
                        }`}
                      >
                        <span>{m.shortName}</span>
                        {isExam && <span className="text-[9px] bg-white/20 px-1 rounded-sm">Exam</span>}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex items-center justify-end gap-2 pt-4 border-t border-slate-100">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setConfigModalTerm(null)}
                  className="text-xs"
                >
                  បោះបង់
                </Button>
                <Button
                  type="button"
                  size="sm"
                  onClick={handleSaveSemesterConfig}
                  className="text-xs font-semibold bg-blue-700 hover:bg-blue-800 text-white"
                >
                  <CheckCircle2 className="h-4 w-4 mr-1.5" />
                  រក្សាទុកការកំណត់
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Add Academic Year Modal */}
      {newYearModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 no-print backdrop-blur-xs animate-in fade-in duration-150"
          onClick={() => setNewYearModalOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-3xl bg-white shadow-2xl border border-slate-200 p-6 animate-in zoom-in-95 duration-150"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3 mb-4">
              <h3 className="font-bold text-slate-900 font-moul text-sm">
                បន្ថែមឆ្នាំសិក្សាថ្មី
              </h3>
              <button
                type="button"
                onClick={() => setNewYearModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleAddYear} className="space-y-4 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  ឈ្មោះឆ្នាំសិក្សា (*)
                </label>
                <Input
                  value={newYearName}
                  onChange={(e) => setNewYearName(e.target.value)}
                  placeholder="ឧ. ២០២៧-២០២៨"
                  className="font-sans text-xs"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    កាលបរិច្ឆេទចាប់ផ្តើម
                  </label>
                  <Input
                    type="date"
                    value={newStartDate}
                    onChange={(e) => setNewStartDate(e.target.value)}
                    className="text-xs font-sans"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    កាលបរិច្ឆេទបញ្ចប់
                  </label>
                  <Input
                    type="date"
                    value={newEndDate}
                    onChange={(e) => setNewEndDate(e.target.value)}
                    className="text-xs font-sans"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setNewYearModalOpen(false)}
                  className="text-xs"
                >
                  បោះបង់
                </Button>
                <Button
                  type="submit"
                  size="sm"
                  className="text-xs font-semibold bg-blue-700 hover:bg-blue-800 text-white"
                >
                  បង្កើតឆ្នាំសិក្សា
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
