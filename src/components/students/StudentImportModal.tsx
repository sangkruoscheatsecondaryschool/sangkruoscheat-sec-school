import React, { useState, useRef } from 'react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  parseAndValidateStudentExcel,
  downloadStudentTemplateExcel,
  ExcelImportReport,
  ParsedStudentRow,
} from '@/lib/excelStudentService';
import { toKhmerNum, formatDobDDMMYYYY } from '@/lib/khmerNumerals';
import { STUDENT_CONDITION_LABELS } from '@/types/database.types';
import {
  X,
  FileSpreadsheet,
  Upload,
  Download,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Loader2,
  FileCheck2,
  AlertCircle,
  RefreshCw,
} from 'lucide-react';

interface StudentImportModalProps {
  open: boolean;
  onClose: () => void;
  onImportSuccess: (validRows: ParsedStudentRow[]) => Promise<void> | void;
}

export function StudentImportModal({ open, onClose, onImportSuccess }: StudentImportModalProps) {
  const [, setFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [report, setReport] = useState<ExcelImportReport | null>(null);
  const [filterView, setFilterView] = useState<'all' | 'valid' | 'errors'>('all');
  const fileInputRef = useRef<HTMLInputElement>(null);

  if (!open) return null;

  const handleFileChange = async (selectedFile: File) => {
    if (!selectedFile) return;
    setFile(selectedFile);
    setError(null);
    setLoading(true);

    try {
      const parsedReport = await parseAndValidateStudentExcel(selectedFile);
      setReport(parsedReport);
      if (parsedReport.rows.length === 0) {
        setError('មិនមានទិន្នន័យសិស្សណាមួយត្រូវបានរកឃើញក្នុងឯកសារនេះឡើយ។');
      }
    } catch (err: any) {
      console.error('Failed to parse Excel file:', err);
      setError(err?.message || 'មានបញ្ហាក្នុងការអានឯកសារ Excel។ សូមពិនិត្យទម្រង់ឯកសារឡើងវិញ។');
      setReport(null);
    } finally {
      setLoading(false);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      const droppedFile = e.dataTransfer.files[0];
      if (droppedFile.name.endsWith('.xlsx') || droppedFile.name.endsWith('.xls')) {
        handleFileChange(droppedFile);
      } else {
        setError('សូមជ្រើសរើសឯកសារ Excel (.xlsx ឬ .xls) តែប៉ុណ្ណោះ');
      }
    }
  };

  const handleReset = () => {
    setFile(null);
    setReport(null);
    setError(null);
    setFilterView('all');
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleConfirmImport = async () => {
    if (!report || report.validCount === 0 || isImporting) return;
    const validRows = report.rows.filter((r) => r.isValid);
    setIsImporting(true);
    try {
      await onImportSuccess(validRows);
      onClose();
      handleReset();
    } catch (err: any) {
      console.error('Student import failed in modal:', err);
      setError(err?.message || 'មានបញ្ហាក្នុងការរក្សាទុកទិន្នន័យ');
    } finally {
      setIsImporting(false);
    }
  };

  const filteredRows = report
    ? report.rows.filter((row) => {
        if (filterView === 'valid') return row.isValid;
        if (filterView === 'errors') return !row.isValid;
        return true;
      })
    : [];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 no-print backdrop-blur-xs animate-in fade-in duration-150"
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl max-h-[90vh] flex flex-col rounded-2xl bg-white shadow-2xl border border-slate-200 overflow-hidden animate-in zoom-in-95 duration-150"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4 bg-gradient-to-r from-emerald-50 via-teal-50 to-white">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center shadow-md shadow-emerald-500/20">
              <FileSpreadsheet className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900 font-moul tracking-wide">
                នាំចូលបញ្ជីសិស្សពី Excel
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                ផ្ទុកឡើងឯកសារ Excel ដើម្បីបញ្ចូលសិស្សច្រើននាក់ក្នុងពេលតែមួយដោយស្វ័យប្រវត្តិ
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

        {/* Content Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {/* Step 1: Upload or Download Template */}
          {!report && (
            <div className="space-y-4">
              <div
                onDragOver={(e) => e.preventDefault()}
                onDrop={handleDrop}
                onClick={() => fileInputRef.current?.click()}
                className="border-2 border-dashed border-emerald-300 hover:border-emerald-500 rounded-2xl p-8 bg-emerald-50/40 hover:bg-emerald-50/70 transition-all cursor-pointer text-center group flex flex-col items-center justify-center min-h-[220px]"
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".xlsx, .xls"
                  className="hidden"
                  onChange={(e) => {
                    if (e.target.files && e.target.files[0]) {
                      handleFileChange(e.target.files[0]);
                    }
                  }}
                />
                <div className="h-16 w-16 rounded-2xl bg-emerald-100 text-emerald-700 flex items-center justify-center mb-3 group-hover:scale-105 transition-transform shadow-xs">
                  {loading ? (
                    <Loader2 className="h-8 w-8 animate-spin" />
                  ) : (
                    <Upload className="h-8 w-8" />
                  )}
                </div>
                <h3 className="text-sm font-bold text-slate-800">
                  {loading ? 'កំពុងអាន និងផ្ទៀងផ្ទាត់ឯកសារ Excel...' : 'ចុចទីនេះ ឬទម្លាក់ឯកសារ Excel នៅទីនេះ'}
                </h3>
                <p className="text-xs text-slate-500 mt-1 max-w-sm">
                  គាំទ្រទម្រង់ឯកសារ <span className="font-semibold text-emerald-700">.xlsx</span> ឬ{' '}
                  <span className="font-semibold text-emerald-700">.xls</span> ដោយអនុលោមតាមទម្រង់គំរូផ្លូវការ
                </p>
              </div>

              {/* Template Download Card */}
              <div className="flex items-center justify-between p-4 rounded-xl bg-slate-50 border border-slate-200">
                <div className="flex items-center gap-3">
                  <div className="h-9 w-9 rounded-lg bg-blue-100 text-blue-700 flex items-center justify-center">
                    <Download className="h-4 w-4" />
                  </div>
                  <div>
                    <h4 className="text-xs font-bold text-slate-800">មិនទាន់មានទម្រង់គំរូនាំចូលមែនទេ?</h4>
                    <p className="text-[11px] text-slate-500">
                      ទាញយកឯកសារគំរូ Excel ដែលមានក្បាលតារាង និងទិន្នន័យគំរូត្រឹមត្រូវជាមុនសិន
                    </p>
                  </div>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={(e) => {
                    e.stopPropagation();
                    downloadStudentTemplateExcel();
                  }}
                  className="text-xs font-semibold text-blue-700 border-blue-200 hover:bg-blue-50"
                >
                  <Download className="h-3.5 w-3.5 mr-1" />
                  ទាញយកគំរូ
                </Button>
              </div>
            </div>
          )}

          {/* Error Message */}
          {error && (
            <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs">
              <AlertCircle className="h-5 w-5 shrink-0 text-red-600 mt-0.5" />
              <div>
                <p className="font-semibold">មានបញ្ហាក្នុងដំណើរការ</p>
                <p className="mt-0.5">{error}</p>
              </div>
            </div>
          )}

          {/* Step 2: Verification Report Preview */}
          {report && (
            <div className="space-y-4">
              {/* Summary Metrics */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between">
                  <div>
                    <p className="text-[11px] text-slate-500 font-medium">ចំនួនជួរដេកសរុប</p>
                    <p className="text-xl font-bold font-mono text-slate-800 mt-0.5">
                      {toKhmerNum(report.totalCount)} <span className="text-xs font-normal font-sans">នាក់</span>
                    </p>
                  </div>
                  <FileCheck2 className="h-7 w-7 text-slate-400" />
                </div>

                <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-between">
                  <div>
                    <p className="text-[11px] text-emerald-700 font-medium">ទិន្នន័យត្រឹមត្រូវ (អាចនាំចូល)</p>
                    <p className="text-xl font-bold font-mono text-emerald-800 mt-0.5">
                      {toKhmerNum(report.validCount)} <span className="text-xs font-normal font-sans">នាក់</span>
                    </p>
                  </div>
                  <CheckCircle2 className="h-7 w-7 text-emerald-600" />
                </div>

                <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 flex items-center justify-between">
                  <div>
                    <p className="text-[11px] text-rose-700 font-medium">ទិន្នន័យមានកំហុស (មិននាំចូល)</p>
                    <p className="text-xl font-bold font-mono text-rose-800 mt-0.5">
                      {toKhmerNum(report.errorCount)} <span className="text-xs font-normal font-sans">នាក់</span>
                    </p>
                  </div>
                  <XCircle className="h-7 w-7 text-rose-600" />
                </div>
              </div>

              {/* Filter Tabs & Re-upload button */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-2 border-t border-slate-100">
                <div className="flex items-center gap-1.5 bg-slate-100 p-1 rounded-lg text-xs">
                  <button
                    type="button"
                    onClick={() => setFilterView('all')}
                    className={`px-3 py-1 rounded-md font-medium transition-colors ${
                      filterView === 'all'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    ទាំងអស់ ({toKhmerNum(report.totalCount)})
                  </button>
                  <button
                    type="button"
                    onClick={() => setFilterView('valid')}
                    className={`px-3 py-1 rounded-md font-medium transition-colors ${
                      filterView === 'valid'
                        ? 'bg-emerald-600 text-white shadow-xs'
                        : 'text-emerald-700 hover:text-emerald-900'
                    }`}
                  >
                    ត្រឹមត្រូវ ({toKhmerNum(report.validCount)})
                  </button>
                  <button
                    type="button"
                    onClick={() => setFilterView('errors')}
                    className={`px-3 py-1 rounded-md font-medium transition-colors ${
                      filterView === 'errors'
                        ? 'bg-rose-600 text-white shadow-xs'
                        : 'text-rose-700 hover:text-rose-900'
                    }`}
                  >
                    មានកំហុស ({toKhmerNum(report.errorCount)})
                  </button>
                </div>

                <Button
                  variant="ghost"
                  size="sm"
                  onClick={handleReset}
                  className="text-xs text-slate-600 hover:text-slate-900 self-start sm:self-auto"
                >
                  <RefreshCw className="h-3.5 w-3.5 mr-1" />
                  ជ្រើសរើសឯកសារផ្សេង
                </Button>
              </div>

              {/* Preview Table */}
              <div className="border border-slate-200 rounded-xl overflow-hidden max-h-[340px] overflow-y-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-100 text-slate-600 sticky top-0 z-10 border-b border-slate-200 font-semibold">
                    <tr>
                      <th className="px-3 py-2 text-center w-12">ជួរទី</th>
                      <th className="px-3 py-2">អត្តលេខ</th>
                      <th className="px-3 py-2">គោត្តនាម-នាម</th>
                      <th className="px-3 py-2 text-center">ភេទ</th>
                      <th className="px-3 py-2 text-center">ថ្ងៃខែកំណើត</th>
                      <th className="px-3 py-2 text-center">ថ្នាក់</th>
                      <th className="px-3 py-2 text-center">លក្ខខណ្ឌសិស្ស</th>
                      <th className="px-3 py-2">មកពីថ្នាក់ / សាលា</th>
                      <th className="px-3 py-2 text-center">ស្ថានភាពផ្ទៀងផ្ទាត់</th>
                      <th className="px-3 py-2">កំណត់សម្គាល់ / កំហុស</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredRows.map((row) => (
                      <tr
                        key={row.rowNumber}
                        className={row.isValid ? 'hover:bg-slate-50' : 'bg-red-50/40 hover:bg-red-50/70'}
                      >
                        <td className="px-3 py-2 text-center font-mono font-medium text-slate-500">
                          {toKhmerNum(row.rowNumber)}
                        </td>
                        <td className="px-3 py-2 font-mono font-bold text-blue-700">
                          {row.studentCode}
                        </td>
                        <td className="px-3 py-2 font-semibold text-slate-800">
                          {row.nameKh}
                          {row.nameEn && (
                            <span className="block text-[11px] font-normal text-slate-400 font-sans">
                              {row.nameEn}
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-2 text-center">
                          <span
                            className={`px-1.5 py-0.5 rounded text-[10px] font-medium ${
                              row.gender === 'ស្រី'
                                ? 'bg-pink-100 text-pink-700'
                                : 'bg-blue-100 text-blue-700'
                            }`}
                          >
                            {row.gender}
                          </span>
                        </td>
                        <td className="px-3 py-2 text-center font-mono text-slate-600">
                          {formatDobDDMMYYYY(row.dob)}
                        </td>
                        <td className="px-3 py-2 text-center font-bold text-slate-700">
                          {row.className}
                        </td>
                        <td className="px-3 py-2 text-center">
                          <Badge variant="outline" className="text-[10px]">
                            {STUDENT_CONDITION_LABELS[row.studentCondition]}
                          </Badge>
                        </td>
                        <td className="px-3 py-2 text-[11px] text-slate-600">
                          {row.previousGrade || row.previousSchool
                            ? `${row.previousGrade ? `ទី ${row.previousGrade}` : ''}${row.previousGrade && row.previousSchool ? ' • ' : ''}${row.previousSchool || ''}`
                            : '—'}
                        </td>
                        <td className="px-3 py-2 text-center">
                          {row.isValid ? (
                            <Badge variant="success" className="text-[10px] inline-flex items-center gap-1">
                              <CheckCircle2 className="h-3 w-3" />
                              ត្រឹមត្រូវ
                            </Badge>
                          ) : (
                            <Badge variant="destructive" className="text-[10px] inline-flex items-center gap-1">
                              <XCircle className="h-3 w-3" />
                              កំហុស
                            </Badge>
                          )}
                        </td>
                        <td className="px-3 py-2 space-y-1">
                          {row.errors.map((err, i) => (
                            <div
                              key={i}
                              className="text-[10px] text-red-600 flex items-center gap-1 font-medium"
                            >
                              <XCircle className="h-3 w-3 shrink-0" />
                              <span>{err}</span>
                            </div>
                          ))}
                          {row.warnings.map((warn, i) => (
                            <div
                              key={i}
                              className="text-[10px] text-amber-600 flex items-center gap-1"
                            >
                              <AlertTriangle className="h-3 w-3 shrink-0" />
                              <span>{warn}</span>
                            </div>
                          ))}
                          {row.errors.length === 0 && row.warnings.length === 0 && (
                            <span className="text-[10px] text-slate-400">-</span>
                          )}
                        </td>
                      </tr>
                    ))}
                    {filteredRows.length === 0 && (
                      <tr>
                        <td colSpan={8} className="text-center py-8 text-slate-400 text-xs">
                          មិនមានទិន្នន័យក្នុងផ្នែកនេះឡើយ
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="flex items-center justify-between border-t border-slate-200 px-6 py-3.5 bg-slate-50">
          <Button variant="outline" size="sm" onClick={onClose} className="text-xs">
            បោះបង់
          </Button>

          <div className="flex items-center gap-2">
            {report && (
              <Button
                size="sm"
                onClick={handleConfirmImport}
                disabled={report.validCount === 0 || isImporting}
                className="text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm"
              >
                {isImporting ? (
                  <>
                    <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />
                    កំពុងរក្សាទុកក្នុងម៉ាស៊ីនមេ...
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="h-4 w-4 mr-1.5" />
                    បញ្ជាក់ការនាំចូល ({toKhmerNum(report.validCount)} នាក់)
                  </>
                )}
              </Button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
