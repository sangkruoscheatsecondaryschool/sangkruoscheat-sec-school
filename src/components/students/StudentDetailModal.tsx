import { getSchoolSettings } from '@/services/schoolSettingsService';
import { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Student,
  STUDENT_CONDITION_LABELS,
  calculateStudentAge,
  deriveStudentCondition,
} from '@/types/database.types';
import { useAcademicYear } from '@/hooks/useAcademicYear';
import { resolveAddress } from '@/data/cambodianAddresses';
import { resolveAddressFromDb } from '@/services/addressService';
import { toKhmerNum, formatDobDDMMYYYY } from '@/lib/khmerNumerals';
import {
  X,
  MapPin,
  GraduationCap,
  Users,
  Edit,
} from 'lucide-react';

interface StudentDetailModalProps {
  open: boolean;
  onClose: () => void;
  student: Student | null;
  onEdit?: (student: Student) => void;
}

export function StudentDetailModal({ open, onClose, student, onEdit }: StudentDetailModalProps) {
  const { activeYear } = useAcademicYear();
  const [resolvedPob, setResolvedPob] = useState('');
  const [resolvedCurrentAddr, setResolvedCurrentAddr] = useState('');

  useEffect(() => {
    if (!student) return;
    setResolvedPob(resolveAddress(student.place_of_birth_code));
    setResolvedCurrentAddr(resolveAddress(student.current_address_code));

    if (student.place_of_birth_code) {
      resolveAddressFromDb(student.place_of_birth_code).then(setResolvedPob);
    }
    if (student.current_address_code) {
      resolveAddressFromDb(student.current_address_code).then(setResolvedCurrentAddr);
    }
  }, [student]);

  if (!open || !student) return null;

  const academicStartDate = activeYear?.start_date || '2026-11-01';
  const className = (student as any).class_name || student.class?.class_name || '7A';
  const condition = deriveStudentCondition({
    student_condition: student.student_condition,
    enrollment_type: student.enrollment_type,
    dropout_status: student.dropout_status,
    status: student.status,
  });
  const age = calculateStudentAge(student.dob, academicStartDate);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 no-print backdrop-blur-xs animate-in fade-in duration-150"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl rounded-2xl bg-white shadow-2xl border border-slate-200 overflow-hidden animate-in zoom-in-95 duration-150"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="relative bg-gradient-to-r from-blue-700 to-indigo-800 p-6 text-white">
          <button
            type="button"
            onClick={onClose}
            className="absolute top-4 right-4 p-1 rounded-lg text-white/70 hover:text-white hover:bg-white/10 transition-colors"
          >
            <X className="h-5 w-5" />
          </button>

          <div className="flex items-center gap-4">
            <div className="h-16 w-16 rounded-2xl bg-white/20 backdrop-blur-xs border border-white/30 flex items-center justify-center text-2xl font-bold font-moul shrink-0 shadow-inner">
              {student.name_kh.slice(0, 1)}
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-lg font-moul tracking-wide">{student.name_kh}</h2>
                <Badge
                  className={`text-[10px] ${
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
                      ? 'bg-amber-100 text-amber-800 border-amber-300'
                      : condition === 'graduated'
                      ? 'bg-indigo-100 text-indigo-800 border-indigo-300'
                      : 'bg-emerald-100 text-emerald-800 border-emerald-300'
                  }`}
                >
                  {STUDENT_CONDITION_LABELS[condition]}
                </Badge>
              </div>
              <p className="text-xs text-blue-200 mt-0.5">
                {student.name_en || 'គ្មានឈ្មោះឡាតាំង'} •{' '}
                <span className="font-mono font-semibold text-white">{student.student_code}</span>
              </p>
              <p className="text-xs text-blue-100 font-bold mt-1 inline-flex items-center gap-1">
                <GraduationCap className="h-3.5 w-3.5" /> ថ្នាក់ {className} • {getSchoolSettings().school_name_kh}
              </p>
            </div>
          </div>
        </div>

        {/* Content Body */}
        <div className="p-6 space-y-4 max-h-[70vh] overflow-y-auto text-xs">
          {/* 1. Demographics Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-3.5 rounded-xl bg-slate-50 border border-slate-200">
            <div>
              <span className="text-slate-500 block">ភេទ</span>
              <span className="font-bold text-slate-800 text-sm">{student.gender}</span>
            </div>
            <div>
              <span className="text-slate-500 block">ថ្ងៃខែឆ្នាំកំណើត {age !== null ? `(អាយុ ${toKhmerNum(age)} ឆ្នាំ)` : ''}</span>
              <span className="font-mono font-semibold text-slate-800 text-sm">
                {formatDobDDMMYYYY(student.dob, '—')}
              </span>
            </div>
            <div>
              <span className="text-slate-500 block">លក្ខខណ្ឌសិស្ស</span>
              <span className="font-bold text-slate-800 text-xs mt-1 block">
                <span className="text-blue-700 bg-blue-100 px-2 py-0.5 rounded">
                  {STUDENT_CONDITION_LABELS[condition]}
                </span>
              </span>
            </div>
            <div>
              <span className="text-slate-500 block">លេខទូរស័ព្ទ</span>
              <span className="font-mono font-semibold text-blue-700 text-sm">
                {student.contact_number || '—'}
              </span>
            </div>
          </div>

          {/* 1b. Origin School Info */}
          {(student.previous_grade || student.previous_school) && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 rounded-xl bg-blue-50/50 border border-blue-200">
              <div>
                <span className="text-slate-500 block text-[11px]">មកពីថ្នាក់ទី៖</span>
                <span className="font-bold text-slate-800 text-xs">
                  {student.previous_grade ? `ថ្នាក់ទី ${toKhmerNum(student.previous_grade)}` : '—'}
                </span>
              </div>
              <div>
                <span className="text-slate-500 block text-[11px]">មកពីសាលា៖</span>
                <span className="font-bold text-slate-800 text-xs">
                  {student.previous_school || '—'}
                </span>
              </div>
            </div>
          )}

          {student.dropout_reason && (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-800">
              <span className="font-bold block">មូលហេតុនៃការបោះបង់ការសិក្សា៖</span>
              <p className="mt-0.5">{student.dropout_reason}</p>
            </div>
          )}

          {/* 2. Family Information */}
          <div className="p-3.5 rounded-xl border border-slate-200 space-y-2">
            <h3 className="font-bold text-slate-900 flex items-center gap-1.5 text-xs text-blue-800">
              <Users className="h-4 w-4" /> ព័ត៌មានអាណាព្យាបាល
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <div>
                <span className="text-slate-500 block text-[11px]">ឈ្មោះឪពុក៖</span>
                <span className="font-semibold text-slate-800">{student.father_name || '—'}</span>
              </div>
              <div>
                <span className="text-slate-500 block text-[11px]">ឈ្មោះម្តាយ៖</span>
                <span className="font-semibold text-slate-800">{student.mother_name || '—'}</span>
              </div>
            </div>
          </div>

          {/* 3. Address Hierarchy */}
          <div className="p-3.5 rounded-xl border border-slate-200 space-y-2.5">
            <h3 className="font-bold text-slate-900 flex items-center gap-1.5 text-xs text-blue-800">
              <MapPin className="h-4 w-4" /> ទីកន្លែងកំណើត និងអាសយដ្ឋានបច្ចុប្បន្ន
            </h3>

            <div className="space-y-2 pt-1 text-[11px]">
              <div>
                <span className="text-slate-500 block">ទីកន្លែងកំណើត៖</span>
                <p className="font-medium text-slate-800 bg-slate-50 p-2 rounded border border-slate-100">
                  {resolvedPob || student.place_of_birth_code || 'មិនទាន់កំណត់'}
                </p>
              </div>

              <div>
                <span className="text-slate-500 block">អាសយដ្ឋានបច្ចុប្បន្ន៖</span>
                <p className="font-medium text-blue-900 bg-blue-50/60 p-2 rounded border border-blue-100">
                  {resolvedCurrentAddr || student.current_address_code || 'មិនទាន់កំណត់'}
                </p>
              </div>
            </div>
          </div>

          {student.note && (
            <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 text-[11px]">
              <strong>កំណត់សម្គាល់៖ </strong> {student.note}
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="flex items-center justify-between p-4 border-t border-slate-200 bg-slate-50">
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              onClose();
              if (onEdit) onEdit(student);
            }}
            className="text-xs"
          >
            <Edit className="h-3.5 w-3.5 mr-1 text-amber-600" />
            កែប្រែព័ត៌មាន
          </Button>

          <Button size="sm" onClick={onClose} className="text-xs px-4">
            បិទ
          </Button>
        </div>
      </div>
    </div>
  );
}
