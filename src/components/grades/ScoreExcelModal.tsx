import { useState, useRef } from 'react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  StudentScoreRecord,
  downloadScoreEntryTemplateExcel,
  parseScoreSheetExcel,
} from '@/lib/gradingService';
import { toKhmerNum } from '@/lib/khmerNumerals';
import {
  X,
  FileSpreadsheet,
  Upload,
  Download,
  CheckCircle2,
  AlertCircle,
  Loader2,
  RefreshCw,
} from 'lucide-react';

interface ScoreExcelModalProps {
  open: boolean;
  onClose: () => void;
  className: string;
  subjectName: string;
  maxScore: number;
  periodName: string;
  students: StudentScoreRecord[];
  onApplyScores: (importedScores: { id: string; score: number }[]) => void;
}

export function ScoreExcelModal({
  open,
  onClose,
  className,
  subjectName,
  maxScore,
  periodName,
  students,
  onApplyScores,
}: ScoreExcelModalProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [previewData, setPreviewData] = useState<{
    matched: { id: string; nameKh: string; studentCode: string; score: number }[];
    unmatched: { codeOrName: string; score: number; reason: string }[];
  } | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  if (!open) return null;

  const handleDownloadTemplate = async () => {
    try {
      await downloadScoreEntryTemplateExcel({
        className,
        subjectName,
        maxScore,
        periodName,
        students,
      });
    } catch (err: any) {
      console.error('Failed to export score template:', err);
      alert('មានបញ្ហាក្នុងការទាញយកគំរូ Excel');
    }
  };

  const handleFileUpload = async (file: File) => {
    if (!file) return;
    setLoading(true);
    setError(null);

    try {
      const parsed = await parseScoreSheetExcel(file, maxScore);
      if (parsed.length === 0) {
        setError('មិនមានជួរដេកពិន្ទុណាមួយត្រូវបានរកឃើញក្នុងឯកសារនេះឡើយ');
        setLoading(false);
        return;
      }

      const matched: { id: string; nameKh: string; studentCode: string; score: number }[] = [];
      const unmatched: { codeOrName: string; score: number; reason: string }[] = [];

      parsed.forEach((row) => {
        if (!row.isValid) {
          unmatched.push({
            codeOrName: row.studentCode || row.nameKh || 'មិនស្គាល់',
            score: row.score,
            reason: row.error || 'ពិន្ទុមិនត្រឹមត្រូវ',
          });
          return;
        }

        // Match student by code or nameKh
        const found = students.find(
          (s) =>
            (row.studentCode && s.studentCode.toLowerCase() === row.studentCode.toLowerCase()) ||
            (row.nameKh && s.nameKh.trim() === row.nameKh.trim())
        );

        if (found) {
          matched.push({
            id: found.id,
            nameKh: found.nameKh,
            studentCode: found.studentCode,
            score: row.score,
          });
        } else {
          unmatched.push({
            codeOrName: row.studentCode || row.nameKh || 'មិនស្គាល់',
            score: row.score,
            reason: 'រកមិនឃើញសិស្សក្នុងថ្នាក់នេះ',
          });
        }
      });

      setPreviewData({ matched, unmatched });
    } catch (err: any) {
      console.error('Failed to parse Excel:', err);
      setError(err?.message || 'មានបញ្ហាក្នុងការអានឯកសារ Excel');
    } finally {
      setLoading(false);
    }
  };

  const handleConfirmApply = () => {
    if (!previewData || previewData.matched.length === 0) return;
    onApplyScores(previewData.matched.map((m) => ({ id: m.id, score: m.score })));
    onClose();
    setPreviewData(null);
  };

  const handleReset = () => {
    setPreviewData(null);
    setError(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 no-print backdrop-blur-xs animate-in fade-in duration-150"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl max-h-[90vh] flex flex-col rounded-3xl bg-white shadow-2xl border border-slate-200 overflow-hidden animate-in zoom-in-95 duration-150"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4 bg-gradient-to-r from-emerald-50 via-teal-50 to-white">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center shadow-md shadow-emerald-500/20">
              <FileSpreadsheet className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900 font-moul tracking-wide">
                នាំចូល & ទាញយកពិន្ទុតាម Excel
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                ថ្នាក់ {className} • {subjectName} (ពិន្ទុពេញ {toKhmerNum(maxScore)}) • {periodName}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {!previewData && (
            <div className="space-y-4">
              {/* Download Current Sheet */}
              <div className="flex items-center justify-between p-4 rounded-2xl bg-blue-50/60 border border-blue-200">
                <div className="flex items-center gap-3">
                  <div className="h-10 w-10 rounded-xl bg-blue-100 text-blue-700 flex items-center justify-center">
                    <Download className="h-5 w-5" />
                  </div>
                  <div>
                    <h4 className="text-xs font-bold text-slate-900">
                      ទាញយកតារាងពិន្ទុគំរូសម្រាប់បំពេញ
                    </h4>
                    <p className="text-[11px] text-slate-600">
                      មានបញ្ចូលបញ្ជីឈ្មោះសិស្សក្នុងថ្នាក់ {className} ស្រាប់ ដើម្បីងាយស្រួលបំពេញពិន្ទុ
                    </p>
                  </div>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={handleDownloadTemplate}
                  className="text-xs font-semibold text-blue-700 border-blue-300 hover:bg-blue-100/60"
                >
                  <Download className="h-3.5 w-3.5 mr-1" />
                  ទាញយក Excel
                </Button>
              </div>

              {/* Upload Drop Zone */}
              <div
                onClick={() => fileInputRef.current?.click()}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  if (e.dataTransfer.files?.[0]) {
                    handleFileUpload(e.dataTransfer.files[0]);
                  }
                }}
                className="border-2 border-dashed border-emerald-300 hover:border-emerald-500 rounded-2xl p-8 bg-emerald-50/40 hover:bg-emerald-50/70 transition-all cursor-pointer text-center group flex flex-col items-center justify-center min-h-[180px]"
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".xlsx, .xls"
                  className="hidden"
                  onChange={(e) => {
                    if (e.target.files?.[0]) handleFileUpload(e.target.files[0]);
                  }}
                />
                <div className="h-14 w-14 rounded-2xl bg-emerald-100 text-emerald-700 flex items-center justify-center mb-3 group-hover:scale-105 transition-transform">
                  {loading ? (
                    <Loader2 className="h-7 w-7 animate-spin" />
                  ) : (
                    <Upload className="h-7 w-7" />
                  )}
                </div>
                <h4 className="text-sm font-bold text-slate-800">
                  {loading ? 'កំពុងអាន និងផ្ទៀងផ្ទាត់ពិន្ទុ...' : 'ចុចទីនេះ ឬទម្លាក់ឯកសារ Excel ដែលបានបំពេញពិន្ទុ'}
                </h4>
                <p className="text-xs text-slate-500 mt-1">
                  គាំទ្រទម្រង់ឯកសារ <span className="font-semibold text-emerald-700">.xlsx</span>
                </p>
              </div>
            </div>
          )}

          {/* Error Message */}
          {error && (
            <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs">
              <AlertCircle className="h-5 w-5 shrink-0 text-red-600 mt-0.5" />
              <div>
                <p className="font-semibold">មានបញ្ហាក្នុងការអានពិន្ទុ</p>
                <p className="mt-0.5">{error}</p>
              </div>
            </div>
          )}

          {/* Verification Preview */}
          {previewData && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-between">
                  <div>
                    <p className="text-[11px] text-emerald-700 font-medium">ពិន្ទុត្រូវគ្នា (ត្រៀមបញ្ចូល)</p>
                    <p className="text-xl font-bold font-mono text-emerald-800 mt-0.5">
                      {toKhmerNum(previewData.matched.length)}{' '}
                      <span className="text-xs font-normal font-sans">នាក់</span>
                    </p>
                  </div>
                  <CheckCircle2 className="h-6 w-6 text-emerald-600" />
                </div>

                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between">
                  <div>
                    <p className="text-[11px] text-slate-500 font-medium">មិនត្រូវគ្នា / កំហុស</p>
                    <p className="text-xl font-bold font-mono text-slate-800 mt-0.5">
                      {toKhmerNum(previewData.unmatched.length)}{' '}
                      <span className="text-xs font-normal font-sans">នាក់</span>
                    </p>
                  </div>
                  <AlertCircle className="h-6 w-6 text-slate-400" />
                </div>
              </div>

              {/* Matched Scores Table */}
              <div className="border border-slate-200 rounded-xl overflow-hidden max-h-[260px] overflow-y-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-100 text-slate-600 sticky top-0 border-b border-slate-200 font-semibold">
                    <tr>
                      <th className="px-3 py-2 text-center w-12">ល.រ</th>
                      <th className="px-3 py-2">អត្តលេខ</th>
                      <th className="px-3 py-2">គោត្តនាម-នាម</th>
                      <th className="px-3 py-2 text-center">ពិន្ទុនាំចូល</th>
                      <th className="px-3 py-2 text-center">ស្ថានភាព</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {previewData.matched.map((m, idx) => (
                      <tr key={m.id} className="hover:bg-slate-50">
                        <td className="px-3 py-2 text-center font-mono text-slate-400">
                          {toKhmerNum(idx + 1)}
                        </td>
                        <td className="px-3 py-2 font-mono text-blue-700 font-medium">
                          {m.studentCode}
                        </td>
                        <td className="px-3 py-2 font-semibold text-slate-800">{m.nameKh}</td>
                        <td className="px-3 py-2 text-center font-mono font-bold text-slate-900">
                          {toKhmerNum(m.score)}
                        </td>
                        <td className="px-3 py-2 text-center">
                          <Badge variant="success" className="text-[10px]">
                            ត្រឹមត្រូវ
                          </Badge>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <Button
                variant="ghost"
                size="sm"
                onClick={handleReset}
                className="text-xs text-slate-500 hover:text-slate-800"
              >
                <RefreshCw className="h-3.5 w-3.5 mr-1" />
                ជ្រើសរើសឯកសារផ្សេង
              </Button>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-slate-200 px-6 py-3.5 bg-slate-50">
          <Button variant="outline" size="sm" onClick={onClose} className="text-xs">
            បោះបង់
          </Button>

          {previewData && (
            <Button
              size="sm"
              disabled={previewData.matched.length === 0}
              onClick={handleConfirmApply}
              className="text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white"
            >
              <CheckCircle2 className="h-4 w-4 mr-1.5" />
              បញ្ចូលពិន្ទុ ({toKhmerNum(previewData.matched.length)} នាក់)
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
