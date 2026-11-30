import { getSchoolSettings } from '@/services/schoolSettingsService';
import { useSchoolSettings } from '@/hooks/useSchoolSettings';
import React, { useState, useEffect, useMemo } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { supabase, isSupabaseConfigured } from '@/lib/supabase';
import { getActiveAcademicYearId } from '@/services/calendarService';
import { km } from '@/locales/km';
import { toKhmerNum, formatKhmerDate } from '@/lib/khmerNumerals';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { PublicStudentReport } from '@/types/database.types';
import {
  GalleryPhoto,
  getGalleryPhotos,
  getGalleryCategories,
  getGoogleDriveConfig,
  syncFromGoogleDrive,
} from '@/lib/googleDriveService';
import { DriveImage } from '@/components/common/DriveImage';
import {
  Search,
  Printer,
  GraduationCap,
  Sparkles,
  AlertCircle,
  CheckCircle2,
  Image as ImageIcon,
  FolderOpen,
  CalendarDays,
  X,
  ChevronRight,
  ChevronLeft,
  ArrowRight,
  Play,
  Pause,
  Eye,
} from 'lucide-react';

// Sample mock student for offline fallback only
const MOCK_PUBLIC_REPORT: PublicStudentReport = {
  found: true,
  student: {
    id: 'stu-1',
    student_code: 'STU20260001',
    name_kh: 'សុខ សម្បត្តិ',
    name_en: 'Sok Sambath',
    gender: 'ប្រុស',
    dob: '2012-05-14',
    status: 'active',
    father_name: 'សុខ វិបុល',
    mother_name: 'ជា សុខា',
    contact_number: '012 345 678',
    place_of_birth: 'រាជធានីភ្នំពេញ',
    current_address: 'ភូមិ១, សង្កាត់ទន្លេបាសាក់, ខណ្ឌចំការមន, រាជធានីភ្នំពេញ',
  },
  class: {
    id: 'cls-1',
    class_name: '7A',
    grade_level: 7,
    academic_year: '២០២៦~២០២៧',
    homeroom_teacher: 'ម៉ៅ វុទ្ធី',
  },
  school: {
    school_name_kh: getSchoolSettings().school_name_kh || '',
    school_code: 'SCH-1202-001',
    ministry_line_kh: getSchoolSettings().ministry_line_kh || '',
    department_line_kh: 'មន្ទីរអប់រំ យុវជន និងកីឡា',
    principal_name_kh: 'សួង វ៉ាន់ដេត',
    motto_kh: 'ជាតិ សាសនា ព្រះមហាក្សត្រ',
  },
  attendance: {
    total_recorded: 92,
    present_days: 90,
    absent_permission_days: 2,
    absent_no_permission_days: 0,
  },
  scores: [
    { subject_id: '1', subject_name: 'ភាសាខ្មែរ', subject_code: 'K', display_order: 1, max_score: 100, term_month_id: 'm1', month_name_kh: 'វិច្ឆិកា', month_number: 11, is_semester_exam: false, term_number: 1, term_name_kh: 'ឆមាសទី ១', score_value: 85 },
    { subject_id: '2', subject_name: 'គណិតវិទ្យា', subject_code: 'M', display_order: 2, max_score: 100, term_month_id: 'm1', month_name_kh: 'វិច្ឆិកា', month_number: 11, is_semester_exam: false, term_number: 1, term_name_kh: 'ឆមាសទី ១', score_value: 92 },
  ],
};

function getAcademicMonthOrder(monthNumber: number): number {
  if (!monthNumber || monthNumber < 1 || monthNumber > 12) return 99;
  return ((monthNumber + 2) % 12) + 1;
}

function getGradeBadge(pct: number) {
  if (pct >= 90) return { grade: 'A', gradeKh: 'ល្អប្រសើរ', badgeColor: 'bg-purple-100 text-purple-800' };
  if (pct >= 80) return { grade: 'B', gradeKh: 'ល្អណាស់', badgeColor: 'bg-blue-100 text-blue-800' };
  if (pct >= 70) return { grade: 'C', gradeKh: 'ល្អ', badgeColor: 'bg-emerald-100 text-emerald-800' };
  if (pct >= 60) return { grade: 'D', gradeKh: 'ល្អបង្គួរ', badgeColor: 'bg-teal-100 text-teal-800' };
  if (pct >= 50) return { grade: 'E', gradeKh: 'មធ្យម', badgeColor: 'bg-amber-100 text-amber-800' };
  return { grade: 'F', gradeKh: 'ខ្សោយ', badgeColor: 'bg-rose-100 text-rose-800' };
}

function formatMonthName(monthName?: string | null): string {
  if (!monthName) return '';
  const trimmed = monthName.trim();
  const stripped = trimmed.replace(/^(ខែ\s*)+/, '');
  return `ខែ${stripped}`;
}

export function PublicPortalPage() {
  const school = useSchoolSettings();
  const [searchParams] = useSearchParams();
  const urlStudentCode = searchParams.get('studentCode') || searchParams.get('code') || '';
  const urlDob = searchParams.get('dob') || '';

  // Student Report State
  const [studentCode, setStudentCode] = useState(urlStudentCode);
  const [dob, setDob] = useState(urlDob);
  const [loading, setLoading] = useState(false);
  const [scannedViaQr, setScannedViaQr] = useState(false);
  const [reportData, setReportData] = useState<PublicStudentReport | null>(null);
  const [selectedPeriodId, setSelectedPeriodId] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [searchModalOpen, setSearchModalOpen] = useState(false);

  // Real Portal Hero Stats & Sample Student
  const [portalStats, setPortalStats] = useState({ students: 0, teachers: 0, classes: 0 });
  const [sampleStudent, setSampleStudent] = useState<{ code: string; dob: string; name: string } | null>(null);

  useEffect(() => {
    if (!isSupabaseConfigured) return;
    let mounted = true;
    async function loadPortalMeta() {
      try {
        const activeYearId = await getActiveAcademicYearId();
        const { data: activeClasses } = await supabase
          .from('classes')
          .select('id')
          .eq('academic_year_id', activeYearId);

        const activeClassIds = (activeClasses || []).map((c: { id: string }) => c.id);

        const [{ count: stuCount }, { count: tchrCount }, { data: firstStu }] = await Promise.all([
          activeClassIds.length > 0
            ? supabase
                .from('students')
                .select('*', { count: 'exact', head: true })
                .eq('status', 'active')
                .in('class_id', activeClassIds)
            : Promise.resolve({ count: 0 }),
          supabase.from('profiles').select('*', { count: 'exact', head: true }).or('is_teacher.eq.true,role.eq.teacher'),
          activeClassIds.length > 0
            ? supabase
                .from('students')
                .select('student_code, dob, full_name_kh')
                .eq('status', 'active')
                .in('class_id', activeClassIds)
                .order('student_code', { ascending: true })
                .limit(1)
            : Promise.resolve({ data: [] }),
        ]);
        if (!mounted) return;
        setPortalStats({
          students: stuCount || 0,
          teachers: tchrCount || 0,
          classes: activeClassIds.length,
        });
        if (firstStu && firstStu.length > 0) {
          setSampleStudent({
            code: firstStu[0].student_code,
            dob: firstStu[0].dob,
            name: firstStu[0].full_name_kh,
          });
        }
      } catch (e) {
        console.error('Error loading public portal stats:', e);
      }
    }
    loadPortalMeta();
    return () => {
      mounted = false;
    };
  }, []);

  // Gallery State
  const [photos, setPhotos] = useState<GalleryPhoto[]>(getGalleryPhotos);

  // Auto Slide Carousel State
  const [activeSlide, setActiveSlide] = useState(0);
  const [isAutoPlay, setIsAutoPlay] = useState(true);
  const [visibleCount, setVisibleCount] = useState(3);

  useEffect(() => {
    const handleResize = () => {
      if (window.innerWidth >= 1024) {
        setVisibleCount(3);
      } else if (window.innerWidth >= 640) {
        setVisibleCount(2);
      } else {
        setVisibleCount(1);
      }
    };
    handleResize();
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const maxSlideIndex = Math.max(0, photos.length - visibleCount);
  const categories = getGalleryCategories(photos);

  useEffect(() => {
    if (!isAutoPlay || photos.length <= visibleCount) return;
    const interval = setInterval(() => {
      setActiveSlide((prev) => (prev >= maxSlideIndex ? 0 : prev + 1));
    }, 4000);
    return () => clearInterval(interval);
  }, [isAutoPlay, photos.length, visibleCount, maxSlideIndex]);

  const handleNextSlide = () => {
    setActiveSlide((prev) => (prev >= maxSlideIndex ? 0 : prev + 1));
  };

  const handlePrevSlide = () => {
    setActiveSlide((prev) => (prev <= 0 ? maxSlideIndex : prev - 1));
  };

  useEffect(() => {
    const cfg = getGoogleDriveConfig();
    if (!cfg.folderId || !cfg.apiKey) return;
    syncFromGoogleDrive(cfg.folderId, cfg.apiKey).then((r) => {
      if (r.success && r.photos) setPhotos(r.photos);
    });
  }, []);

  // Extract unique sorted months from reportData.scores
  const availableMonths = useMemo(() => {
    if (!reportData?.scores) return [];
    const map = new Map<string, {
      term_month_id: string;
      month_name_kh: string;
      month_number: number;
      is_semester_exam: boolean;
      term_number: number;
      term_name_kh: string;
      hasScores: boolean;
    }>();

    for (const s of reportData.scores) {
      if (!s.term_month_id) continue;
      const existing = map.get(s.term_month_id);
      const hasVal = s.score_value !== null && s.score_value !== undefined;
      if (!existing) {
        map.set(s.term_month_id, {
          term_month_id: s.term_month_id,
          month_name_kh: s.month_name_kh,
          month_number: s.month_number,
          is_semester_exam: s.is_semester_exam,
          term_number: s.term_number,
          term_name_kh: s.term_name_kh,
          hasScores: hasVal,
        });
      } else if (hasVal) {
        existing.hasScores = true;
      }
    }

    return Array.from(map.values()).sort((a, b) => {
      if (a.term_number !== b.term_number) return a.term_number - b.term_number;
      if (a.is_semester_exam !== b.is_semester_exam) return a.is_semester_exam ? 1 : -1;
      return getAcademicMonthOrder(a.month_number) - getAcademicMonthOrder(b.month_number);
    });
  }, [reportData]);

  // Set default selectedPeriodId when reportData changes
  useEffect(() => {
    if (availableMonths.length > 0) {
      const withScores = availableMonths.filter((m) => m.hasScores);
      if (withScores.length > 0) {
        setSelectedPeriodId(withScores[withScores.length - 1].term_month_id);
      } else {
        setSelectedPeriodId(availableMonths[0].term_month_id);
      }
    } else {
      setSelectedPeriodId('');
    }
  }, [availableMonths]);

  // Compute displayed subject rows for the selected month / semester
  const displayedScores = useMemo(() => {
    if (!reportData?.scores || reportData.scores.length === 0) return [];

    // Group unique subjects
    const subjMap = new Map<string, {
      subject_id: string;
      subject_name: string;
      subject_code: string;
      display_order: number;
      max_score: number;
    }>();

    for (const s of reportData.scores) {
      if (!subjMap.has(s.subject_id)) {
        subjMap.set(s.subject_id, {
          subject_id: s.subject_id,
          subject_name: s.subject_name,
          subject_code: s.subject_code,
          display_order: s.display_order || 99,
          max_score: s.max_score || 50,
        });
      }
    }

    const subjectsList = Array.from(subjMap.values()).sort((a, b) => a.display_order - b.display_order);

    if (selectedPeriodId === 'sem_1' || selectedPeriodId === 'sem_2') {
      const targetTerm = selectedPeriodId === 'sem_1' ? 1 : 2;
      return subjectsList.map((subj) => {
        const termRows = reportData.scores!.filter(
          (r) => r.subject_id === subj.subject_id && r.term_number === targetTerm && r.score_value !== null && r.score_value !== undefined
        );
        const monthlyRows = termRows.filter((r) => !r.is_semester_exam);
        const examRow = termRows.find((r) => r.is_semester_exam);

        let finalVal: number | null = null;
        if (monthlyRows.length > 0 && examRow && examRow.score_value !== null) {
          const mAvg = monthlyRows.reduce((acc, r) => acc + Number(r.score_value), 0) / monthlyRows.length;
          finalVal = Number(((mAvg + Number(examRow.score_value)) / 2).toFixed(2));
        } else if (monthlyRows.length > 0) {
          finalVal = Number((monthlyRows.reduce((acc, r) => acc + Number(r.score_value), 0) / monthlyRows.length).toFixed(2));
        } else if (examRow && examRow.score_value !== null) {
          finalVal = Number(examRow.score_value);
        }

        return {
          ...subj,
          score_value: finalVal,
        };
      });
    }

    // Specific term_month_id
    return subjectsList.map((subj) => {
      const match = reportData.scores!.find(
        (r) => r.subject_id === subj.subject_id && r.term_month_id === selectedPeriodId
      );
      return {
        ...subj,
        score_value: match?.score_value ?? null,
      };
    });
  }, [reportData, selectedPeriodId]);

  // Summary calculation for displayedScores
  const scoreSummary = useMemo(() => {
    const scoredRows = displayedScores.filter((s) => s.score_value !== null && s.score_value !== undefined);
    const totalMax = displayedScores.reduce((acc, s) => acc + (s.max_score || 0), 0);
    const scoredMax = scoredRows.reduce((acc, s) => acc + (s.max_score || 0), 0);
    const totalRaw = Number(scoredRows.reduce((acc, s) => acc + Number(s.score_value || 0), 0).toFixed(2));
    const avg50 = scoredMax > 0 ? Number(((totalRaw / scoredMax) * 50).toFixed(2)) : 0;
    const pct = scoredMax > 0 ? (totalRaw / scoredMax) * 100 : 0;
    const badge = getGradeBadge(pct);

    return {
      hasAnyScore: scoredRows.length > 0,
      totalRaw,
      totalMax,
      scoredMax,
      avg50,
      ...badge,
    };
  }, [displayedScores]);

  const selectedPeriodLabel = useMemo(() => {
    if (selectedPeriodId === 'sem_1') return 'សរុបឆមាសទី ១';
    if (selectedPeriodId === 'sem_2') return 'សរុបឆមាសទី ២';
    const m = availableMonths.find((x) => x.term_month_id === selectedPeriodId);
    if (!m) return '';
    return `${formatMonthName(m.month_name_kh)} (${m.term_name_kh})`;
  }, [selectedPeriodId, availableMonths]);

  const executeStudentSearch = async (targetCode: string, targetDob?: string) => {
    const cleanCode = targetCode.trim();
    if (!cleanCode) return;

    setLoading(true);
    setErrorMsg(null);

    try {
      let resolvedDob = (targetDob || '').trim();

      // If dob is missing, try looking up student's dob directly from database
      if (!resolvedDob && isSupabaseConfigured) {
        const { data: stu } = await supabase
          .from('students')
          .select('dob')
          .ilike('student_code', cleanCode)
          .maybeSingle();
        if (stu?.dob) {
          resolvedDob = stu.dob;
          setDob(stu.dob);
        }
      }

      if (isSupabaseConfigured) {
        const { data, error } = await supabase.rpc('get_public_student_report', {
          p_student_code: cleanCode,
          p_dob: resolvedDob || '2000-01-01',
        });

        if (error) throw error;

        if (data && data.found) {
          setReportData(data as PublicStudentReport);
          setStudentCode(cleanCode);
          if (resolvedDob) setDob(resolvedDob);
          setSearchModalOpen(false);
          setTimeout(() => {
            document.getElementById('report-view')?.scrollIntoView({ behavior: 'smooth' });
          }, 300);
        } else {
          setReportData(null);
          setErrorMsg(data?.message || km.publicPortal.notFound);
        }
      } else {
        setReportData(MOCK_PUBLIC_REPORT);
        setSearchModalOpen(false);
        setTimeout(() => {
          document.getElementById('report-view')?.scrollIntoView({ behavior: 'smooth' });
        }, 300);
      }
    } catch (err: any) {
      console.error('Error fetching student report:', err);
      setReportData(null);
      setErrorMsg('មានបញ្ហាក្នុងការស្វែងរកទិន្នន័យសិស្ស។ សូមពិនិត្យអត្តលេខ និងថ្ងៃខែឆ្នាំកំណើតម្តងទៀត។');
    } finally {
      setLoading(false);
    }
  };

  // Auto trigger search when student scans QR code containing studentCode / dob query params
  useEffect(() => {
    if (urlStudentCode) {
      setScannedViaQr(true);
      setStudentCode(urlStudentCode);
      if (urlDob) setDob(urlDob);
      executeStudentSearch(urlStudentCode, urlDob);
    }
  }, [urlStudentCode, urlDob]);

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!studentCode.trim() || !dob) {
      setErrorMsg('សូមបញ្ចូលអត្តលេខសិស្ស និងថ្ងៃខែឆ្នាំកំណើត!');
      return;
    }
    await executeStudentSearch(studentCode, dob);
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="space-y-12 max-w-6xl mx-auto px-4 py-4">
      {/* ── 1. HERO SECTION ────────────────────────────────────────────── */}
      <section id="hero" className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-blue-900 via-indigo-900 to-slate-900 text-white p-6 sm:p-12 shadow-xl no-print">
        <div className="absolute inset-0 opacity-10 bg-[radial-gradient(#fff_1px,transparent_1px)] [background-size:16px_16px] pointer-events-none" />

        <div className="relative z-10 max-w-3xl mx-auto text-center space-y-5">
          <div className="inline-flex items-center font-moul gap-2 px-3.5 py-1.5 rounded-full bg-white/10 backdrop-blur-md border border-white/15 text-xl text-amber-300 font-medium">
            <Sparkles className="h-4 w-4" />
            <span>ព្រះរាជាណាចក្រកម្ពុជា <br /> ជាតិ សាសនា ព្រះមហាក្សត្រ</span>
            <Sparkles className="h-4 w-4" />
          </div>

          <h1 className="text-2xl sm:text-4xl font-bold tracking-tight font-moul leading-snug sm:leading-tight text-white drop-shadow-sm">
            {school.school_name_kh || 'សាលារៀន'}
          </h1>

          <p className="text-xs sm:text-sm text-slate-200 leading-relaxed max-w-2xl mx-auto font-sans">
            សូមស្វាគមន៍មកកាន់គេហទំព័រព័ត៌មានផ្លូវការរបស់{school.school_name_kh || 'សាលារៀន'}។ មាតាបិតា អាណាព្យាបាល និងសិស្សានុសិស្ស អាចស្វែងរកលទ្ធផលសិក្សាតាមអនឡាញ និងទស្សនាសកម្មភាពនានា ព្រមទាំងសេចក្តីប្រកាសផ្លូវការរបស់សាលាបានយ៉ាងរហ័ស។
          </p>

          {/* 2 Primary CTA Buttons */}
          <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-3">
            <Button
              size="lg"
              onClick={() => setSearchModalOpen(true)}
              className="w-full sm:w-auto h-12 px-6 rounded-2xl bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold text-xs shadow-lg shadow-amber-500/20 transition-all hover:scale-102 flex items-center justify-center gap-2 cursor-pointer"
            >
              <GraduationCap className="h-5 w-5 text-slate-950" />
              <span>ស្វែងរកលទ្ធផលសិក្សាសិស្ស</span>
            </Button>

            <a
              href="#gallery"
              className="w-full sm:w-auto h-12 px-6 rounded-2xl bg-white/10 hover:bg-white/20 text-white font-semibold text-xs backdrop-blur-md border border-white/20 transition-all flex items-center justify-center gap-2 cursor-pointer"
            >
              <ImageIcon className="h-5 w-5 text-blue-300" />
              <span>ទស្សនាសកម្មភាព & សេចក្ដីប្រកាស</span>
            </a>
          </div>

          {/* Mini Stats Ribbon */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-6 border-t border-white/10 text-center">
            <div className="p-2">
              <span className="block text-lg sm:text-xl font-bold font-sans text-amber-300">
                {toKhmerNum(portalStats.students)}
              </span>
              <span className="text-[10px] text-slate-300">សិស្សានុសិស្ស</span>
            </div>
            <div className="p-2">
              <span className="block text-lg sm:text-xl font-bold font-sans text-blue-300">
                {toKhmerNum(portalStats.teachers)}
              </span>
              <span className="text-[10px] text-slate-300">លោកគ្រូ-អ្នកគ្រូ</span>
            </div>
            <div className="p-2">
              <span className="block text-lg sm:text-xl font-bold font-sans text-emerald-300">
                {toKhmerNum(portalStats.classes)}
              </span>
              <span className="text-[10px] text-slate-300">ថ្នាក់រៀនសរុប</span>
            </div>
            <div className="p-2">
              <span className="block text-lg sm:text-xl font-bold font-sans text-purple-300">MoEYS</span>
              <span className="text-[10px] text-slate-300">ក្រសួងអប់រំ យុវជន និងកីឡា</span>
            </div>
          </div>
        </div>
      </section>

      {/* QR Code Auto-Search State Indicator */}
      {loading && (
        <div className="p-8 rounded-3xl bg-blue-50 border border-blue-200 text-center space-y-3 no-print animate-pulse">
          <div className="h-10 w-10 mx-auto rounded-full bg-blue-600 text-white flex items-center justify-center animate-spin">
            <Sparkles className="h-5 w-5" />
          </div>
          <h3 className="font-bold text-slate-800 text-sm font-moul">កំពុងទាញយកលទ្ធផលប្រឡងពី QR Code...</h3>
          <p className="text-xs text-slate-500">
            អត្តលេខសិស្ស៖ <strong className="text-blue-700 font-sans">{studentCode}</strong>
          </p>
        </div>
      )}

      {errorMsg && !reportData && (
        <div className="p-6 rounded-3xl bg-rose-50 border border-rose-200 text-rose-800 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs font-medium no-print">
          <div className="flex items-center gap-2">
            <AlertCircle className="h-5 w-5 text-rose-600 shrink-0" />
            <span>{errorMsg}</span>
          </div>
          <Button
            size="sm"
            variant="outline"
            onClick={() => setSearchModalOpen(true)}
            className="border-rose-300 text-rose-800 hover:bg-rose-100"
          >
            <Search className="h-3.5 w-3.5 mr-1.5" />
            វាយបញ្ចូលស្វែងរកដោយដៃ
          </Button>
        </div>
      )}

      {/* ── 2. AUTO SLIDE SHOWCASE BY CATEGORY (MULTI-CARD CAROUSEL) ── */}
      <section id="gallery" className="space-y-6 no-print">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-200 pb-4">
          <div>
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-50 border border-blue-200 text-blue-700 text-xs font-semibold mb-1.5">
              <Sparkles className="h-3.5 w-3.5 text-blue-600" />
              <span>កម្រងរូបភាព & សេចក្តីប្រកាស</span>
            </div>
            <h2 className="text-xl sm:text-2xl font-bold text-slate-900 font-moul tracking-tight">
              សកម្មភាពសាលា និងសេចក្តីប្រកាសព័ត៌មាន
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              រូបភាព និងឯកសារផ្លូវការថ្មីៗ បង្ហាញជាកាតរូបភាពរត់បន្តគ្នា
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {photos.length > visibleCount && (
              <div className="flex items-center gap-1.5 bg-slate-100 p-1 rounded-2xl border border-slate-200">
                <button
                  type="button"
                  onClick={() => setIsAutoPlay(!isAutoPlay)}
                  className="h-8 w-8 rounded-xl bg-white text-slate-700 hover:text-blue-700 flex items-center justify-center shadow-2xs hover:shadow-xs transition-all"
                  title={isAutoPlay ? 'ផ្អាក Auto Slide' : 'ដំណើរការ Auto Slide'}
                >
                  {isAutoPlay ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                </button>
                <button
                  type="button"
                  onClick={handlePrevSlide}
                  className="h-8 w-8 rounded-xl bg-white text-slate-700 hover:text-blue-700 flex items-center justify-center shadow-2xs hover:shadow-xs transition-all"
                  title="ថយក្រោយ"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={handleNextSlide}
                  className="h-8 w-8 rounded-xl bg-white text-slate-700 hover:text-blue-700 flex items-center justify-center shadow-2xs hover:shadow-xs transition-all"
                  title="ទៅមុខ"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            )}

            <Link
              to="/public/gallery"
              className="text-xs font-semibold text-blue-700 hover:text-blue-900 bg-blue-50 hover:bg-blue-100 border border-blue-200 px-3.5 py-2 rounded-xl transition-colors flex items-center gap-1.5 shadow-2xs"
            >
              <span>មើលទាំងអស់ ({toKhmerNum(photos.length)})</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>

        {photos.length > 0 && (
          <div
            className="relative group no-print select-none space-y-4"
            onMouseEnter={() => setIsAutoPlay(false)}
            onMouseLeave={() => setIsAutoPlay(true)}
          >
            <div className="overflow-hidden py-1 -mx-2.5">
              <div
                className="flex transition-transform duration-600 ease-out"
                style={{
                  transform: `translateX(-${activeSlide * (100 / visibleCount)}%)`,
                  transitionTimingFunction: 'cubic-bezier(0.25, 1, 0.5, 1)',
                }}
              >
                {photos.map((photo) => (
                  <div
                    key={photo.id}
                    style={{ width: `${100 / visibleCount}%` }}
                    className="shrink-0 px-2.5"
                  >
                    <div className="group/card rounded-3xl bg-white border border-slate-200/90 shadow-2xs hover:shadow-xl transition-all duration-300 overflow-hidden flex flex-col h-full hover:-translate-y-1">
                      <div className="relative h-48 sm:h-52 w-full overflow-hidden bg-slate-100">
                        <DriveImage
                          src={photo.imageUrl}
                          driveFileId={photo.driveFileId}
                          fallbackTitle={photo.title}
                          alt={photo.title}
                          className="w-full h-full object-cover object-top group-hover/card:scale-105 transition-transform duration-500"
                          loading="lazy"
                        />
                        <div className="absolute inset-x-0 top-0 h-16 bg-gradient-to-b from-black/50 to-transparent pointer-events-none" />
                        <div className="absolute top-3 left-3 z-10">
                          <Link
                            to={`/public/gallery?category=${encodeURIComponent(photo.category)}`}
                            onClick={(e) => e.stopPropagation()}
                            className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl text-[10px] font-bold bg-slate-900/80 hover:bg-blue-600 text-white backdrop-blur-md shadow-sm transition-all"
                          >
                            <FolderOpen className="h-3 w-3" />
                            <span>{photo.category}</span>
                          </Link>
                        </div>
                        <Link
                          to={`/public/gallery?category=${encodeURIComponent(photo.category)}`}
                          className="absolute inset-0 bg-black/20 opacity-0 group-hover/card:opacity-100 transition-opacity flex items-center justify-center z-10"
                        >
                          <div className="h-10 w-10 rounded-full bg-white/95 text-slate-900 flex items-center justify-center shadow-lg transform group-hover/card:scale-110 transition-transform">
                            <Eye className="h-5 w-5" />
                          </div>
                        </Link>
                      </div>

                      <div className="p-4 sm:p-5 flex-1 flex flex-col justify-between space-y-3 bg-white">
                        <div className="space-y-1.5">
                          <div className="flex items-center gap-1.5 text-[11px] text-slate-400 font-medium">
                            <CalendarDays className="h-3.5 w-3.5 text-blue-600" />
                            <span>{photo.date}</span>
                          </div>
                          <h3 className="font-bold text-slate-900 text-sm sm:text-base line-clamp-2 leading-snug group-hover/card:text-blue-700 transition-colors">
                            {photo.title}
                          </h3>
                          {photo.description && (
                            <p className="text-xs text-slate-500 line-clamp-2 leading-relaxed">
                              {photo.description}
                            </p>
                          )}
                        </div>

                        <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs">
                          <Link
                            to={`/public/gallery?category=${encodeURIComponent(photo.category)}`}
                            className="font-semibold text-blue-700 hover:text-blue-800 inline-flex items-center gap-1 transition-colors"
                          >
                            <span>ទស្សនារូបភាព</span>
                            <ArrowRight className="h-3.5 w-3.5 group-hover/card:translate-x-1 transition-transform" />
                          </Link>
                          <span className="text-[10px] text-slate-400 font-sans bg-slate-50 px-2 py-0.5 rounded border border-slate-100">
                            {photo.category}
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {maxSlideIndex > 0 && (
              <div className="flex items-center justify-center gap-1.5 pt-1">
                {Array.from({ length: maxSlideIndex + 1 }).map((_, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setActiveSlide(idx)}
                    className={`h-2 rounded-full transition-all ${
                      activeSlide === idx
                        ? 'w-6 bg-blue-600 shadow-xs'
                        : 'w-2 bg-slate-300 hover:bg-slate-400'
                    }`}
                    title={`ទំព័រ ${idx + 1}`}
                  />
                ))}
              </div>
            )}
          </div>
        )}

        <div className="space-y-3 pt-4">
          <div className="flex items-center justify-between">
            <h3 className="font-bold text-slate-900 text-sm font-moul flex items-center gap-2">
              <FolderOpen className="h-4 w-4 text-blue-600" />
              ជ្រើសរើសទស្សនាតាមប្រភេទសកម្មភាព
            </h3>
            <span className="text-xs text-slate-500">
              សរុបមាន {toKhmerNum(categories.length)} Categories
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {categories.map((cat) => {
              const catPhotos = photos.filter((p) => p.category === cat);
              const coverPhoto = catPhotos[0];

              return (
                <Link
                  key={cat}
                  to={`/public/gallery?category=${encodeURIComponent(cat)}`}
                  className="group rounded-2xl overflow-hidden bg-white border border-slate-200/90 shadow-2xs hover:shadow-md transition-all flex flex-col justify-between"
                >
                  <div className="relative aspect-16/9 overflow-hidden bg-slate-100">
                    {coverPhoto && (
                      <DriveImage
                        src={coverPhoto.imageUrl}
                        driveFileId={coverPhoto.driveFileId}
                        fallbackTitle={cat}
                        alt={cat}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                        loading="lazy"
                      />
                    )}
                    <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-transparent" />
                    <div className="absolute top-2.5 right-2.5">
                      <span className="inline-block px-2.5 py-1 rounded-lg text-[10px] font-bold bg-white/90 backdrop-blur-sm text-slate-900 shadow-xs font-sans">
                        {toKhmerNum(catPhotos.length)} សន្លឹក
                      </span>
                    </div>
                    <div className="absolute bottom-2.5 left-3 right-3 text-white">
                      <h4 className="font-bold text-xs font-moul drop-shadow-sm leading-snug">
                        {cat}
                      </h4>
                    </div>
                  </div>

                  <div className="p-3 bg-slate-50/70 border-t border-slate-100 flex items-center justify-between text-xs text-blue-700 font-semibold group-hover:text-blue-900">
                    <span>ចូលមើលកម្រងរូបភាពលម្អិត</span>
                    <ArrowRight className="h-3.5 w-3.5 group-hover:translate-x-1 transition-transform" />
                  </div>
                </Link>
              );
            })}
          </div>
        </div>
      </section>

      {/* ── 3. STUDENT REPORT CARD RESULT VIEW (WHEN SEARCHED) ─────────── */}
      {reportData && reportData.student && (
        <section id="report-view" className="print-container space-y-4 pt-4">
          {scannedViaQr && (
            <div className="no-print bg-gradient-to-r from-emerald-500/10 via-teal-500/10 to-blue-500/10 border border-emerald-300 text-emerald-950 p-3 rounded-2xl flex items-center justify-between text-xs">
              <span className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                <span>បានស្កេនពិនិត្យលទ្ធផលដោយស្វ័យប្រវត្តិតាមរយៈ QR Code (អត្តលេខ៖ <strong>{reportData.student.student_code}</strong>)</span>
              </span>
              <span className="text-[11px] font-sans text-emerald-800 bg-emerald-100 px-2 py-0.5 rounded-full font-bold">
                QR Verified
              </span>
            </div>
          )}

          <div className="no-print flex flex-col sm:flex-row items-center justify-between gap-3 bg-white p-4 rounded-2xl border border-slate-200 shadow-xs">
            <div className="flex items-center space-x-2 text-emerald-700 text-xs sm:text-sm font-semibold">
              <CheckCircle2 className="h-5 w-5 shrink-0" />
              <span>បានរកឃើញលទ្ធផលសិក្សារបស់សិស្ស៖ <strong>{reportData.student.name_kh}</strong></span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {availableMonths.length > 0 && (
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold text-slate-600">ជ្រើសរើសខែ/ឆមាស៖</span>
                  <Select
                    value={selectedPeriodId}
                    onChange={(e) => setSelectedPeriodId(e.target.value)}
                    className="w-52 bg-blue-50/60 border-blue-300 text-xs font-semibold"
                  >
                    <optgroup label="ឆមាសទី ១">
                      {availableMonths
                        .filter((m) => m.term_number === 1)
                        .map((m) => (
                          <option key={m.term_month_id} value={m.term_month_id}>
                            {formatMonthName(m.month_name_kh)}
                            {m.hasScores ? ' ✓' : ''}
                          </option>
                        ))}
                      <option value="sem_1">មធ្យមភាគឆមាសទី ១ (រួម)</option>
                    </optgroup>
                    <optgroup label="ឆមាសទី ២">
                      {availableMonths
                        .filter((m) => m.term_number === 2)
                        .map((m) => (
                          <option key={m.term_month_id} value={m.term_month_id}>
                            {formatMonthName(m.month_name_kh)}
                            {m.hasScores ? ' ✓' : ''}
                          </option>
                        ))}
                      <option value="sem_2">មធ្យមភាគឆមាសទី ២ (រួម)</option>
                    </optgroup>
                  </Select>
                </div>
              )}

              <Button
                onClick={() => setSearchModalOpen(true)}
                variant="outline"
                size="sm"
                className="font-semibold text-xs border-slate-300"
              >
                <Search className="h-4 w-4 mr-1.5" />
                ស្វែងរកសិស្សផ្សេង
              </Button>
              <Button onClick={handlePrint} size="sm" className="font-semibold text-xs bg-blue-700 hover:bg-blue-800 text-white">
                <Printer className="h-4 w-4 mr-1.5" />
                {km.publicPortal.printReportCard}
              </Button>
            </div>
          </div>

          <div className="bg-white border border-slate-300 p-6 sm:p-10 rounded-2xl shadow-md text-slate-900 mx-auto max-w-3xl">
            <div className="flex justify-between items-start text-center mb-6 border-b pb-4 border-slate-200">
              <div className="text-left text-xs">
                <p className="font-semibold text-slate-700">{reportData.school?.department_line_kh || school.department_line_kh || 'មន្ទីរអប់រំ យុវជន និងកីឡា'}</p>
                <h3 className="font-moul text-sm text-blue-900 mt-1">{reportData.school?.school_name_kh || school.school_name_kh || 'សាលារៀន'}</h3>
              </div>
              <div className="text-center text-xs">
                <p className="font-moul text-sm text-slate-800">ព្រះរាជាណាចក្រកម្ពុជា</p>
                <p className="font-moul text-xs text-slate-700 mt-0.5">ជាតិ សាសនា ព្រះមហាក្សត្រ</p>
                <div className="flex justify-center mt-1">
                  <span className="inline-block w-16 border-b border-slate-400"></span>
                </div>
              </div>
            </div>

            <div className="text-center mb-6">
              <h2 className="text-base sm:text-lg font-bold font-moul text-slate-900">
                {km.publicPortal.reportCardTitle}
              </h2>
              <p className="text-xs text-slate-600 font-semibold mt-1">
                ឆ្នាំសិក្សា {reportData.class?.academic_year || '២០២៦~២០២៧'} {selectedPeriodLabel ? `• ${selectedPeriodLabel}` : ''}
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-4 bg-slate-50 rounded-xl border border-slate-200 text-xs mb-6">
              <div>
                <span className="text-slate-500">គោត្តនាម-នាមសិស្ស៖ </span>
                <strong className="text-slate-900 font-bold">{reportData.student.name_kh}</strong>
                {reportData.student.name_en && (
                  <span className="text-slate-400 font-sans ml-2">({reportData.student.name_en})</span>
                )}
              </div>
              <div>
                <span className="text-slate-500">{km.student.code}៖ </span>
                <strong className="font-sans text-blue-700 font-bold">{reportData.student.student_code}</strong>
              </div>
              <div>
                <span className="text-slate-500">{km.student.gender}៖ </span>
                <strong className="text-slate-800">{reportData.student.gender}</strong>
              </div>
              <div>
                <span className="text-slate-500">{km.student.dob}៖ </span>
                <strong className="font-sans text-slate-800">{reportData.student.dob ? formatKhmerDate(reportData.student.dob) : '-'}</strong>
              </div>
              <div>
                <span className="text-slate-500">{km.grading.selectClass}៖ </span>
                <strong className="font-bold text-slate-900">ថ្នាក់ {reportData.class?.class_name || '-'}</strong>
              </div>
              <div>
                <span className="text-slate-500">គ្រូបន្ទុកថ្នាក់៖ </span>
                <strong className="text-slate-800">{reportData.class?.homeroom_teacher || 'មិនទាន់កំណត់'}</strong>
              </div>
            </div>

            {reportData.attendance && (
              <div className="mb-6 p-3 rounded-lg border border-slate-200 bg-white flex flex-wrap items-center justify-around gap-2 text-xs">
                <div>
                  <span className="text-slate-500">កាលបរិច្ឆេទកត់ត្រា៖ </span>
                  <strong className="font-sans">{toKhmerNum(reportData.attendance.total_recorded)} វេន</strong>
                </div>
                <div className="text-emerald-700">
                  <span>វត្តមាន៖ </span>
                  <strong className="font-sans font-bold">{toKhmerNum(reportData.attendance.present_days)}</strong>
                </div>
                <div className="text-amber-700">
                  <span>ច្បាប់៖ </span>
                  <strong className="font-sans font-bold">{toKhmerNum(reportData.attendance.absent_permission_days)}</strong>
                </div>
                <div className="text-red-700">
                  <span>ឥតច្បាប់៖ </span>
                  <strong className="font-sans font-bold">{toKhmerNum(reportData.attendance.absent_no_permission_days)}</strong>
                </div>
              </div>
            )}

            <div className="border border-slate-300 rounded-lg overflow-hidden mb-6">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-100 text-slate-700 font-semibold border-b border-slate-300 text-center">
                  <tr>
                    <th className="p-2 border-r border-slate-300 w-10">ល.រ</th>
                    <th className="p-2 border-r border-slate-300 text-left">មុខវិជ្ជា</th>
                    <th className="p-2 border-r border-slate-300 w-24">ពិន្ទុអតិបរមា</th>
                    <th className="p-2 border-r border-slate-300 w-28">ពិន្ទុទទួលបាន</th>
                    <th className="p-2 w-28">និទ្ទេស</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {displayedScores.map((s, idx) => {
                    const hasScore = s.score_value !== null && s.score_value !== undefined;
                    const val = hasScore ? Number(s.score_value) : 0;
                    const pct = s.max_score > 0 ? (val / s.max_score) * 100 : 0;
                    const { grade, gradeKh, badgeColor } = getGradeBadge(pct);

                    return (
                      <tr key={s.subject_id} className="hover:bg-slate-50">
                        <td className="p-2 text-center border-r border-slate-200 font-sans text-slate-500">
                          {toKhmerNum(idx + 1)}
                        </td>
                        <td className="p-2 border-r border-slate-200 font-medium text-slate-900">
                          {s.subject_name}
                        </td>
                        <td className="p-2 text-center border-r border-slate-200 font-sans text-slate-600">
                          {toKhmerNum(s.max_score)}
                        </td>
                        <td className="p-2 text-center border-r border-slate-200 font-sans font-bold text-blue-900">
                          {hasScore ? toKhmerNum(val) : <span className="text-slate-300 font-normal">-</span>}
                        </td>
                        <td className="p-2 text-center">
                          {hasScore ? (
                            <span className={`inline-block px-2 py-0.5 rounded text-[11px] font-semibold ${badgeColor}`}>
                              {gradeKh} ({grade})
                            </span>
                          ) : (
                            <span className="text-slate-300">-</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot className="bg-blue-50/70 border-t-2 border-slate-300 font-bold text-slate-900">
                  <tr>
                    <td colSpan={2} className="p-2.5 border-r border-slate-300 text-right">
                      ពិន្ទុសរុប និងមធ្យមភាគ (គិតលើ ៥០)៖
                    </td>
                    <td className="p-2.5 text-center border-r border-slate-300 font-sans">
                      {toKhmerNum(scoreSummary.hasAnyScore ? scoreSummary.scoredMax : scoreSummary.totalMax)}
                    </td>
                    <td className="p-2.5 text-center border-r border-slate-300 font-sans text-blue-900">
                      {scoreSummary.hasAnyScore ? (
                        <div>
                          <span>{toKhmerNum(scoreSummary.totalRaw)}</span>
                          <span className="block text-[11px] text-indigo-700">
                            មធ្យមភាគ៖ {toKhmerNum(scoreSummary.avg50)} / ៥០
                          </span>
                        </div>
                      ) : (
                        '-'
                      )}
                    </td>
                    <td className="p-2.5 text-center">
                      {scoreSummary.hasAnyScore ? (
                        <span className={`inline-block px-2 py-0.5 rounded text-[11px] font-semibold ${scoreSummary.badgeColor}`}>
                          {scoreSummary.gradeKh} ({scoreSummary.grade})
                        </span>
                      ) : (
                        '-'
                      )}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>

            <div className="grid grid-cols-2 gap-4 text-xs mt-8 pt-6 border-t border-slate-200 text-center">
              <div>
                <div className="h-[2.4em]" aria-hidden="true" />
                <p className="font-semibold text-slate-700">បានឃើញ និងឯកភាព</p>
                <p className="font-bold text-slate-900 mt-1">នាយកសាលា</p>
                <div className="h-16 flex items-center justify-center">
                  <span className="text-[10px] text-slate-300 italic">(ហត្ថលេខា និងត្រា)</span>
                </div>
                <p className="font-moul text-xs text-slate-800">{reportData.school?.principal_name_kh || school.principal_name_kh || ''}</p>
              </div>

              <div>
                <p className="font-semibold text-slate-700 text-[11px]">
                  ថ្ងៃ........................ ខែ................ ឆ្នាំ........... .....ស័ក ព.ស.២៥.......
                </p>
                <p className="font-semibold text-slate-700 text-[11px]">
                  {reportData.school?.school_name_kh || school.school_name_kh || 'សាលារៀន'}, ថ្ងៃទី........ ខែ.......... ឆ្នាំ២០.......
                </p>
                <p className="font-bold text-slate-900 mt-1">គ្រូបន្ទុកថ្នាក់</p>
                <div className="h-16 flex items-center justify-center">
                  <span className="text-[10px] text-slate-300 italic">(ហត្ថលេខា)</span>
                </div>
                <p className="font-moul text-xs text-slate-800">{reportData.class?.homeroom_teacher || ''}</p>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* ── 4. STUDENT SEARCH MODAL DIALOG ─────────────────────────────── */}
      {searchModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 no-print backdrop-blur-xs animate-in fade-in duration-150"
          onClick={() => setSearchModalOpen(false)}
        >
          <div
            className="w-full max-w-lg rounded-3xl bg-white shadow-2xl border border-slate-200 p-6 animate-in zoom-in-95 duration-150"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3 mb-4">
              <div className="flex items-center gap-2">
                <div className="h-9 w-9 rounded-xl bg-blue-50 text-blue-700 flex items-center justify-center">
                  <GraduationCap className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="font-bold text-slate-900 font-moul text-sm">
                    ស្វែងរកលទ្ធផលសិក្សាសិស្សតាមអនឡាញ
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    បញ្ចូលអត្តលេខសិស្ស និងថ្ងៃខែឆ្នាំកំណើត ដើម្បីផ្ទៀងផ្ទាត់
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSearchModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSearch} className="space-y-4 text-xs">
              <div className="space-y-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    {km.student.code} <span className="text-rose-500">*</span>
                  </label>
                  <Input
                    placeholder="ឧ. STU20260001"
                    value={studentCode}
                    onChange={(e) => setStudentCode(e.target.value)}
                    className="font-sans text-xs"
                    required
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    {km.publicPortal.dobLabel} (ថ្ងៃខែឆ្នាំកំណើត) <span className="text-rose-500">*</span>
                  </label>
                  <Input
                    type="date"
                    value={dob}
                    onChange={(e) => setDob(e.target.value)}
                    className="font-sans text-xs"
                    required
                  />
                </div>
              </div>

              {errorMsg && (
                <div className="flex items-center space-x-2 text-xs text-rose-600 bg-rose-50 p-2.5 rounded-xl border border-rose-200">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>{errorMsg}</span>
                </div>
              )}

              {sampleStudent && (
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 flex items-center justify-between">
                  <span className="text-slate-500 text-[11px]">ទិន្នន័យសិស្សសម្រាប់សាកល្បង ({sampleStudent.name})៖</span>
                  <button
                    type="button"
                    onClick={() => {
                      setStudentCode(sampleStudent.code);
                      setDob(sampleStudent.dob);
                    }}
                    className="text-[11px] font-bold text-blue-700 hover:underline font-sans"
                  >
                    {sampleStudent.code} ({sampleStudent.dob})
                  </button>
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setSearchModalOpen(false)}
                  className="text-xs"
                >
                  បោះបង់
                </Button>
                <Button
                  type="submit"
                  disabled={loading}
                  size="sm"
                  className="text-xs font-semibold bg-blue-700 hover:bg-blue-800 text-white"
                >
                  <Search className="h-4 w-4 mr-1.5" />
                  {loading ? 'កំពុងស្វែងរក...' : 'ពិនិត្យលទ្ធផល'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
