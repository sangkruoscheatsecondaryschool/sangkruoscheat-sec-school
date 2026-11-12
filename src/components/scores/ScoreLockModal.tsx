import React, { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { MonthLockItem, saveScoreLock } from '@/services/scoreLockService';
import { Lock, Unlock, Clock, AlertTriangle, X } from 'lucide-react';

interface ScoreLockModalProps {
  open: boolean;
  onClose: () => void;
  monthId: string;
  monthName: string;
  currentLock?: MonthLockItem | null;
  onSaved: (locks: Record<string, MonthLockItem>) => void;
  userName: string;
}

export function ScoreLockModal({
  open,
  onClose,
  monthId,
  monthName,
  currentLock,
  onSaved,
  userName,
}: ScoreLockModalProps) {
  const [isLocked, setIsLocked] = useState(false);
  const [deadline, setDeadline] = useState('');
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      setIsLocked(Boolean(currentLock?.isLocked));
      setDeadline(currentLock?.deadline ? currentLock.deadline.slice(0, 16) : '');
      setReason(currentLock?.reason || '');
    }
  }, [open, currentLock]);

  if (!open) return null;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const updatedLocks = await saveScoreLock(monthId, {
        isLocked,
        deadline: deadline || null,
        reason: reason.trim() || (isLocked ? 'ចាក់សោរដោយគណៈគ្រប់គ្រង' : null),
        lockedBy: isLocked ? userName : currentLock?.lockedBy,
        lockedAt: isLocked ? new Date().toISOString() : currentLock?.lockedAt,
        unlockedBy: !isLocked ? userName : undefined,
        unlockedAt: !isLocked ? new Date().toISOString() : undefined,
      });
      onSaved(updatedLocks);
      onClose();
    } catch (err) {
      console.error(err);
      alert('មានបញ្ហាក្នុងការរក្សាទុកការកំណត់ចាក់សោរពិន្ទុ');
    } finally {
      setSaving(false);
    }
  };

  const handleClearDeadline = () => {
    setDeadline('');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs animate-in fade-in duration-150"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-3xl bg-white shadow-2xl border border-slate-200 overflow-hidden animate-in zoom-in-95 duration-150"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4 bg-slate-50/70">
          <div className="flex items-center gap-3">
            <div className={`h-10 w-10 rounded-2xl flex items-center justify-center shadow-md ${
              isLocked ? 'bg-rose-600 text-white shadow-rose-500/20' : 'bg-blue-600 text-white shadow-blue-500/20'
            }`}>
              {isLocked ? <Lock className="h-5 w-5" /> : <Unlock className="h-5 w-5" />}
            </div>
            <div>
              <h3 className="font-bold text-slate-900 font-moul text-sm">
                កំណត់កាលបរិច្ឆេទចាក់សោរពិន្ទុ
              </h3>
              <p className="text-xs text-slate-500">
                សម្រាប់ {monthName}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-200/60"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSave} className="p-6 space-y-4 text-xs">
          {/* Quick Lock/Unlock toggle */}
          <div className="p-4 rounded-2xl border border-slate-200 bg-slate-50 flex items-center justify-between">
            <div>
              <p className="font-bold text-slate-800 text-sm">ស្ថានភាពចាក់សោរ (Manual Lock)</p>
              <p className="text-[11px] text-slate-500 mt-0.5">
                {isLocked
                  ? '🔒 បិទមិនឱ្យគ្រូបង្រៀនបញ្ចូល ឬកែប្រែពិន្ទុភ្លាមៗ'
                  : '🔓 បើកឱ្យគ្រូបង្រៀនអាចបញ្ចូល ឬកែប្រែពិន្ទុបានជាធម្មតា'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setIsLocked(!isLocked)}
              className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                isLocked ? 'bg-rose-600' : 'bg-slate-300'
              }`}
            >
              <span
                className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-lg ring-0 transition duration-200 ease-in-out ${
                  isLocked ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>

          {/* Deadline Date & Time Picker */}
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="font-semibold text-slate-700 flex items-center gap-1.5">
                <Clock className="h-3.5 w-3.5 text-blue-600" />
                កាលបរិច្ឆេទផុតកំណត់ (Score Entry Deadline)
              </label>
              {deadline && (
                <button
                  type="button"
                  onClick={handleClearDeadline}
                  className="text-[10px] text-rose-600 hover:underline"
                >
                  សម្អាតថ្ងៃកំណត់
                </button>
              )}
            </div>
            <Input
              type="datetime-local"
              value={deadline}
              onChange={(e) => setDeadline(e.target.value)}
              className="text-xs font-mono"
            />
            <p className="text-[11px] text-slate-500 mt-1">
              * នៅពេលដល់ម៉ោងកំណត់នេះ ប្រព័ន្ធនឹងចាក់សោរការបញ្ចូលពិន្ទុដោយស្វ័យប្រវត្តិ។
            </p>
          </div>

          {/* Reason / Instruction */}
          <div>
            <label className="block font-semibold text-slate-700 mb-1">
              មូលហេតុ ឬសេចក្តីណែនាំជូនលោកគ្រូ-អ្នកគ្រូ (ស្រេចចិត្ត)
            </label>
            <Input
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="ឧ. បិទការបញ្ចូលពិន្ទុដើម្បីបោះពុម្ពសៀវភៅតាមដាន"
              className="text-xs"
            />
          </div>

          {/* Info notice */}
          <div className="bg-amber-50 border border-amber-200 text-amber-800 p-3 rounded-xl flex items-start gap-2 text-[11px]">
            <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
            <p>
              គណនី <strong>នាយកសាលា (Principal)</strong> និង <strong>SuperAdmin</strong> អាចកែប្រែពិន្ទុ ឬដោះសោរបានគ្រប់ពេលវេលា បើទោះបីជាបានចាក់សោរក៏ដោយ។
            </p>
          </div>

          {/* Actions */}
          <div className="pt-2 flex items-center justify-end gap-2 border-t border-slate-100">
            <Button type="button" variant="outline" size="sm" onClick={onClose} className="text-xs">
              បោះបង់
            </Button>
            <Button
              type="submit"
              disabled={saving}
              size="sm"
              className="bg-blue-700 hover:bg-blue-800 text-white font-semibold text-xs px-5 shadow-sm"
            >
              {saving ? 'កំពុងរក្សាទុក...' : 'រក្សាទុកការកំណត់'}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
