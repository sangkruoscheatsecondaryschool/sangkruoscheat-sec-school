import { AlertTriangle, Save, Trash2, ArrowLeft, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { toKhmerNum } from '@/lib/khmerNumerals';

interface UnsavedChangesDialogProps {
  open: boolean;
  dirtyCount?: number;
  saving?: boolean;
  contextLabel?: string;
  onSaveAndContinue: () => void;
  onDiscardAndContinue: () => void;
  onCancel: () => void;
}

/**
 * MS Office-style confirmation dialog when user tries to leave or switch context
 * without saving edited scores.
 */
export function UnsavedChangesDialog({
  open,
  dirtyCount = 0,
  saving = false,
  contextLabel,
  onSaveAndContinue,
  onDiscardAndContinue,
  onCancel,
}: UnsavedChangesDialogProps) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 animate-in fade-in duration-150">
      <div
        className="w-full max-w-md rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden animate-in zoom-in-95 duration-150"
        role="dialog"
        aria-modal="true"
        aria-labelledby="unsaved-dialog-title"
      >
        {/* Amber Warning Top Strip */}
        <div className="bg-amber-50 border-b border-amber-200/80 px-5 py-4 flex items-start gap-3">
          <div className="h-10 w-10 rounded-xl bg-amber-100 border border-amber-300 text-amber-700 flex items-center justify-center shrink-0">
            <AlertTriangle className="h-5 w-5" />
          </div>
          <div>
            <h3
              id="unsaved-dialog-title"
              className="font-moul text-sm text-slate-900 leading-snug"
            >
              តើអ្នកចង់រក្សាទុកពិន្ទុមុនពេលចាកចេញដែរឬទេ?
            </h3>
            <p className="text-xs text-slate-600 mt-1">
              {dirtyCount > 0
                ? `អ្នកបានកែប្រែពិន្ទុសិស្សចំនួន ${toKhmerNum(dirtyCount)} នាក់ ប៉ុន្តែមិនទាន់បានចុច «រក្សាទុក» នៅឡើយទេ។`
                : 'អ្នកមានទិន្នន័យដែលបានកែប្រែ តែមិនទាន់បានរក្សាទុកនៅឡើយទេ។'}
            </p>
            {contextLabel && (
              <p className="text-[11px] font-semibold text-amber-900 bg-amber-100/80 inline-block px-2 py-0.5 rounded-md mt-1.5">
                {contextLabel}
              </p>
            )}
          </div>
        </div>

        {/* Body Explanation */}
        <div className="px-5 py-3.5 text-xs text-slate-600 leading-relaxed">
          ប្រសិនបើអ្នកចាកចេញ ឬប្តូរទៅមុខងារផ្សេងដោយមិនបានរក្សាទុក ពិន្ទុដែលទើបបញ្ចូលទាំងអស់នឹងត្រូវបាត់បង់។
        </div>

        {/* MS Office 3-Button Footer */}
        <div className="bg-slate-50 border-t border-slate-200 px-5 py-3.5 flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={saving}
            onClick={onCancel}
            className="text-xs font-semibold border-slate-300 text-slate-700 hover:bg-slate-100"
          >
            <ArrowLeft className="h-3.5 w-3.5 mr-1.5" />
            បោះបង់ (នៅកែបន្ត)
          </Button>

          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={saving}
            onClick={onDiscardAndContinue}
            className="text-xs font-semibold border-rose-300 text-rose-700 bg-rose-50/70 hover:bg-rose-100"
          >
            <Trash2 className="h-3.5 w-3.5 mr-1.5" />
            មិនរក្សាទុក
          </Button>

          <Button
            type="button"
            size="sm"
            disabled={saving}
            onClick={onSaveAndContinue}
            className="text-xs font-bold bg-blue-700 hover:bg-blue-800 text-white shadow-xs"
          >
            {saving ? (
              <>
                <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
                កំពុងរក្សាទុក...
              </>
            ) : (
              <>
                <Save className="h-3.5 w-3.5 mr-1.5" />
                រក្សាទុក
              </>
            )}
          </Button>
        </div>
      </div>
    </div>
  );
}
