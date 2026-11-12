import { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import {
  StudentScoreRecord,
  computeScoreDetails,
  getKhmerGradeBadgeClass,
  getEnglishGradeBadgeClass,
} from '@/lib/gradingService';
import { toKhmerNum } from '@/lib/khmerNumerals';
import {
  X,
  ChevronLeft,
  ChevronRight,
  Delete,
  Check,
  GraduationCap,
} from 'lucide-react';

interface MobileNumericKeypadModalProps {
  open: boolean;
  onClose: () => void;
  students: StudentScoreRecord[];
  initialIndex?: number;
  maxScore: number;
  subjectName: string;
  className: string;
  onUpdateScore: (studentId: string, score: number | null) => void;
}

export function MobileNumericKeypadModal({
  open,
  onClose,
  students,
  initialIndex = 0,
  maxScore,
  subjectName,
  className,
  onUpdateScore,
}: MobileNumericKeypadModalProps) {
  const [currentIndex, setCurrentIndex] = useState(initialIndex);
  const [inputVal, setInputVal] = useState('');

  useEffect(() => {
    if (open) {
      setCurrentIndex(initialIndex);
    }
  }, [open, initialIndex]);

  const currentStudent = students[currentIndex];

  useEffect(() => {
    if (currentStudent) {
      setInputVal(
        currentStudent.score !== null && currentStudent.score !== undefined
          ? String(currentStudent.score)
          : ''
      );
    }
  }, [currentIndex, currentStudent]);

  if (!open || !currentStudent) return null;

  const currentNum = inputVal === '' ? null : parseFloat(inputVal);
  const isValidNumber = currentNum !== null && !isNaN(currentNum) && currentNum <= maxScore && currentNum >= 0;
  const isOverMax = currentNum !== null && currentNum > maxScore;
  const details = computeScoreDetails(isValidNumber ? currentNum : null, maxScore);

  const handleKeyPress = (char: string) => {
    if (char === '.') {
      if (!inputVal.includes('.')) {
        setInputVal((prev) => (prev === '' ? '0.' : prev + '.'));
      }
      return;
    }

    const nextVal = inputVal + char;
    const nextNum = parseFloat(nextVal);
    if (!isNaN(nextNum) && nextNum <= maxScore) {
      setInputVal(nextVal);
      onUpdateScore(currentStudent.id, nextNum);
    } else if (nextNum > maxScore) {
      // Keep nextVal so user sees it is over max
      setInputVal(nextVal);
    }
  };

  const handleBackspace = () => {
    const nextVal = inputVal.slice(0, -1);
    setInputVal(nextVal);
    const nextNum = nextVal === '' ? null : parseFloat(nextVal);
    onUpdateScore(currentStudent.id, nextNum && !isNaN(nextNum) && nextNum <= maxScore ? nextNum : null);
  };

  const handleClear = () => {
    setInputVal('');
    onUpdateScore(currentStudent.id, null);
  };

  const handleSetPreset = (val: number) => {
    const clamped = Math.min(val, maxScore);
    setInputVal(String(clamped));
    onUpdateScore(currentStudent.id, clamped);
  };

  const handlePrev = () => {
    if (currentIndex > 0) {
      setCurrentIndex((i) => i - 1);
    }
  };

  const handleNext = () => {
    if (currentIndex < students.length - 1) {
      setCurrentIndex((i) => i + 1);
    } else {
      onClose();
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 no-print backdrop-blur-xs animate-in fade-in duration-150"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-3xl bg-white shadow-2xl border border-slate-200 overflow-hidden flex flex-col animate-in zoom-in-95 duration-150"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3.5 bg-gradient-to-r from-blue-700 via-indigo-700 to-indigo-800 text-white">
          <div className="flex items-center gap-2">
            <div className="h-8 w-8 rounded-lg bg-white/20 flex items-center justify-center text-white">
              <GraduationCap className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-xs font-bold font-moul tracking-wide">
                បញ្ចូលពិន្ទុរហ័ស (ទូរស័ព្ទដៃ)
              </h3>
              <p className="text-[11px] text-white/80">
                ថ្នាក់ {className} • {subjectName} (ពិន្ទុពេញ {toKhmerNum(maxScore)})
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

        {/* Student Profile Card */}
        <div className="p-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="h-12 w-12 rounded-2xl bg-blue-100 text-blue-700 flex items-center justify-center font-bold text-lg font-moul shadow-inner">
              {currentStudent.nameKh.slice(0, 1)}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h4 className="text-sm font-bold text-slate-900 font-sans">
                  {currentStudent.nameKh}
                </h4>
                <span
                  className={`text-[10px] px-1.5 py-0.5 rounded font-semibold ${
                    currentStudent.gender === 'ស្រី'
                      ? 'bg-pink-100 text-pink-700'
                      : 'bg-blue-100 text-blue-700'
                  }`}
                >
                  {currentStudent.gender}
                </span>
              </div>
              <p className="text-[11px] font-mono text-slate-500 mt-0.5">
                {currentStudent.studentCode}
                {currentStudent.nameEn && ` • ${currentStudent.nameEn}`}
              </p>
            </div>
          </div>

          <div className="text-right">
            <span className="text-[11px] text-slate-400 block font-medium">សិស្សទី</span>
            <span className="text-sm font-bold font-mono text-slate-700">
              {toKhmerNum(currentIndex + 1)} / {toKhmerNum(students.length)}
            </span>
          </div>
        </div>

        {/* Score Display Area */}
        <div className="p-4 flex flex-col items-center justify-center bg-white">
          <div className="text-center w-full">
            <span className="text-[11px] text-slate-400 font-medium uppercase tracking-wider block mb-1">
              ពិន្ទុទទួលបាន (០ ដល់ {toKhmerNum(maxScore)})
            </span>
            <div
              className={`h-16 flex items-center justify-center font-mono font-bold text-4xl rounded-2xl border-2 transition-all ${
                isOverMax
                  ? 'border-red-400 bg-red-50 text-red-600'
                  : inputVal === ''
                  ? 'border-dashed border-slate-300 text-slate-300 bg-slate-50'
                  : 'border-blue-500 bg-blue-50/40 text-blue-800 shadow-inner'
              }`}
            >
              {inputVal || '0'}
              <span className="text-base text-slate-400 ml-1 font-normal font-sans">
                / {toKhmerNum(maxScore)}
              </span>
            </div>

            {isOverMax && (
              <p className="text-[11px] text-red-600 font-medium mt-1">
                ⚠️ ពិន្ទុមិនអាចលើសពីពិន្ទុពេញ {toKhmerNum(maxScore)} បានទេ!
              </p>
            )}

            {/* Badges for Percentage, Khmer Grade & English Grade */}
            <div className="flex items-center justify-center gap-2 mt-2">
              <span className="text-xs font-mono font-semibold text-slate-600">
                {details.percentage !== null ? `${details.percentage}%` : '-'}
              </span>
              <span className="text-slate-300">•</span>
              <span
                className={`text-[11px] px-2 py-0.5 rounded-full border ${getKhmerGradeBadgeClass(
                  details.khmerGrade
                )}`}
              >
                និទ្ទេស៖ {details.khmerGrade}
              </span>
              <span
                className={`text-[11px] px-2 py-0.5 rounded-md ${getEnglishGradeBadgeClass(
                  details.englishGrade
                )}`}
              >
                {details.englishGrade}
              </span>
            </div>
          </div>
        </div>

        {/* Quick Score Presets */}
        <div className="px-5 py-2 flex items-center justify-center gap-2 bg-slate-50 border-t border-b border-slate-100">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => handleSetPreset(maxScore)}
            className="text-[11px] h-8 px-3 font-semibold text-emerald-700 bg-emerald-50/70 border-emerald-200 hover:bg-emerald-100"
          >
            ពេញ ({toKhmerNum(maxScore)})
          </Button>
          {maxScore >= 50 && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => handleSetPreset(50)}
              className="text-[11px] h-8 px-3 font-semibold text-blue-700 bg-blue-50/70 border-blue-200 hover:bg-blue-100"
            >
              ៥០ ពិន្ទុ
            </Button>
          )}
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => handleSetPreset(0)}
            className="text-[11px] h-8 px-3 font-semibold text-rose-700 bg-rose-50/70 border-rose-200 hover:bg-rose-100"
          >
            ០ ពិន្ទុ
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={handleClear}
            className="text-[11px] h-8 px-3 text-slate-500 hover:text-slate-800"
          >
            សម្អាត
          </Button>
        </div>

        {/* Numeric Keypad (Touch friendly, >= 48px height) */}
        <div className="p-4 grid grid-cols-3 gap-2 bg-white">
          {[
            '7', '8', '9',
            '4', '5', '6',
            '1', '2', '3',
            '.', '0', 'backspace',
          ].map((key) => {
            if (key === 'backspace') {
              return (
                <button
                  key={key}
                  type="button"
                  onClick={handleBackspace}
                  className="h-13 rounded-2xl bg-slate-100 hover:bg-slate-200 active:scale-95 text-slate-700 flex items-center justify-center transition-all font-semibold"
                >
                  <Delete className="h-5 w-5" />
                </button>
              );
            }
            return (
              <button
                key={key}
                type="button"
                onClick={() => handleKeyPress(key)}
                className="h-13 rounded-2xl bg-slate-50 hover:bg-blue-50 hover:text-blue-700 active:scale-95 text-slate-800 border border-slate-200/80 flex items-center justify-center text-xl font-bold font-mono transition-all shadow-xs"
              >
                {key}
              </button>
            );
          })}
        </div>

        {/* Bottom Navigation Actions */}
        <div className="p-4 bg-slate-50 border-t border-slate-200 flex items-center justify-between gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={currentIndex === 0}
            onClick={handlePrev}
            className="text-xs h-10 px-4"
          >
            <ChevronLeft className="h-4 w-4 mr-1" />
            សិស្សមុន
          </Button>

          <Button
            type="button"
            size="sm"
            onClick={handleNext}
            className="text-xs h-10 px-5 bg-blue-700 hover:bg-blue-800 text-white font-semibold flex-1 justify-center shadow-xs"
          >
            {currentIndex === students.length - 1 ? (
              <>
                <Check className="h-4 w-4 mr-1.5" />
                រួចរាល់
              </>
            ) : (
              <>
                សិស្សបន្ទាប់
                <ChevronRight className="h-4 w-4 ml-1" />
              </>
            )}
          </Button>
        </div>
      </div>
    </div>
  );
}
