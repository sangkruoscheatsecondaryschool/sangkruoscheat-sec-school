import { useState, useEffect } from 'react';
import { ClassItem } from '@/services/classesService';
import { fetchStudents, StudentWithClass } from '@/services/studentsService';
import { supabase, supabaseAdmin } from '@/lib/supabase';
import {
  fetchClassMonitor,
  saveClassMonitor,
  deleteClassMonitor,
  ClassMonitorRecord,
} from '@/services/classMonitorService';
import {
  UserCheck,
  Shield,
  KeyRound,
  CheckCircle2,
  X,
  AlertTriangle,
  Trash2,
} from 'lucide-react';

interface ClassMonitorModalProps {
  open: boolean;
  onClose: () => void;
  classroom: ClassItem;
}

export function ClassMonitorModal({ open, onClose, classroom }: ClassMonitorModalProps) {
  const [students, setStudents] = useState<StudentWithClass[]>([]);
  const [selectedStudentId, setSelectedStudentId] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('123456');
  const [existingMonitor, setExistingMonitor] = useState<ClassMonitorRecord | null>(null);
  const [, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const defaultUsername = `monitor_${classroom.class_name.toLowerCase().replace(/[^a-z0-9]/g, '')}`;

  useEffect(() => {
    if (!open || !classroom.id) return;

    let active = true;
    setLoading(true);
    setMsg(null);

    async function loadData() {
      try {
        const [stuList, monitorRecord] = await Promise.all([
          fetchStudents(classroom.id),
          fetchClassMonitor(classroom.id),
        ]);

        if (!active) return;
        setStudents(stuList);

        if (monitorRecord) {
          setExistingMonitor(monitorRecord);
          setUsername(monitorRecord.username || defaultUsername);
          setPassword(monitorRecord.password || '123456');
          setSelectedStudentId(monitorRecord.studentId || stuList[0]?.id || '');
        } else {
          setExistingMonitor(null);
          setUsername(defaultUsername);
          setPassword('123456');
          setSelectedStudentId(stuList[0]?.id || '');
        }
      } catch (err) {
        console.error('Failed to load monitor data:', err);
      } finally {
        if (active) setLoading(false);
      }
    }

    loadData();

    return () => {
      active = false;
    };
  }, [open, classroom.id, classroom.class_name, defaultUsername]);

  if (!open) return null;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedStudentId) {
      alert('សូមជ្រើសរើសសិស្សដែលជាប្រធានថ្នាក់');
      return;
    }
    if (!username.trim() || password.length < 6) {
      alert('ឈ្មោះគណនី និងពាក្យសម្ងាត់ត្រូវមានយ៉ាងតិច ៦ តួអក្សរ');
      return;
    }

    const selectedStudent = students.find((s) => s.id === selectedStudentId);
    const fullName = selectedStudent?.name_kh || `ប្រធានថ្នាក់ ${classroom.class_name}`;
    const cleanUsername = username.trim().toLowerCase();
    const email = `${cleanUsername}@school.local`;

    setSaving(true);
    setMsg(null);

    try {
      const record: ClassMonitorRecord = {
        classId: classroom.id,
        className: classroom.class_name,
        studentId: selectedStudentId,
        studentNameKh: fullName,
        username: cleanUsername,
        password: password,
        createdAt: existingMonitor?.createdAt || new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      const ok = await saveClassMonitor(record);
      if (!ok) {
        throw new Error('មិនអាចរក្សាទុកក្នុងប្រព័ន្ធ cloud config បានទេ');
      }

      setExistingMonitor(record);

      // Background optional sync to Supabase Auth / profiles (failsafe)
      try {
        if (supabaseAdmin) {
          await supabaseAdmin.auth.admin.createUser({
            email,
            password,
            email_confirm: true,
            user_metadata: { role: 'class_monitor', class_id: classroom.id },
          });
        } else {
          // Try storing native 'class_monitor' role; fallback to 'teacher' if DB enum hasn't been migrated yet
          const { error: rpcErr } = await supabase.rpc('admin_create_user', {
            p_email: email,
            p_password: password,
            p_username: cleanUsername,
            p_full_name_kh: fullName,
            p_role: 'class_monitor',
            p_is_teacher: false,
          });
          if (rpcErr) {
            await supabase.rpc('admin_create_user', {
              p_email: email,
              p_password: password,
              p_username: cleanUsername,
              p_full_name_kh: fullName,
              p_role: 'teacher',
              p_is_teacher: false,
            });
          }
        }
      } catch (syncErr) {
        // Ignored: app_kv is the authoritative source for monitors
        console.info('Supabase auth sync notice (safe to ignore):', syncErr);
      }

      setMsg({
        type: 'success',
        text: `បានរក្សាទុកគណនីប្រធានថ្នាក់ "${fullName}" ជោគជ័យ! (គណនី៖ ${cleanUsername} | លេខសម្ងាត់៖ ${password})`,
      });
    } catch (err: any) {
      console.error(err);
      setMsg({ type: 'error', text: err?.message || 'មានបញ្ហាក្នុងការរក្សាទុកគណនី' });
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!existingMonitor) return;
    if (!confirm('តើអ្នកពិតជាចង់លុបគណនីប្រធានថ្នាក់នេះមែនទេ?')) return;

    setSaving(true);
    try {
      await deleteClassMonitor(classroom.id);
      setExistingMonitor(null);
      setUsername(defaultUsername);
      setPassword('123456');
      setMsg({ type: 'success', text: 'បានលុបគណនីប្រធានថ្នាក់រួចរាល់' });
    } catch (e: any) {
      setMsg({ type: 'error', text: e?.message || 'លុបមិនបាន' });
    } finally {
      setSaving(false);
    }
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
            <div className="h-10 w-10 rounded-2xl bg-indigo-600 text-white flex items-center justify-center shadow-md shadow-indigo-500/20">
              <UserCheck className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="font-bold text-slate-900 font-moul text-sm">
                  គណនីប្រធានថ្នាក់ {classroom.class_name}
                </h3>
              </div>
              <p className="text-xs text-slate-500">
                អនុញ្ញាតឱ្យប្រធានថ្នាក់ស្រង់វត្តមានសិស្សប្រចាំថ្ងៃ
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

        {/* Form Body */}
        <form onSubmit={handleSave} className="p-6 space-y-4 text-xs">
          {msg && (
            <div
              className={`p-3 rounded-xl border flex items-start gap-2 ${
                msg.type === 'success'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-rose-50 border-rose-200 text-rose-800'
              }`}
            >
              {msg.type === 'success' ? (
                <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
              ) : (
                <AlertTriangle className="h-4 w-4 text-rose-600 shrink-0 mt-0.5" />
              )}
              <p className="text-xs font-medium leading-relaxed">{msg.text}</p>
            </div>
          )}

          {/* Select Student */}
          <div>
            <label className="block font-semibold text-slate-700 mb-1">
              ជ្រើសរើសសិស្សជាប្រធានថ្នាក់ (*)
            </label>
            <select
              value={selectedStudentId}
              onChange={(e) => setSelectedStudentId(e.target.value)}
              className="w-full text-xs border border-slate-200 rounded-xl px-3 py-2 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
            >
              <option value="">-- ជ្រើសរើសសិស្សក្នុងថ្នាក់ {classroom.class_name} --</option>
              {students.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.student_code} - {s.name_kh} ({s.gender})
                </option>
              ))}
            </select>
          </div>

          {/* Username */}
          <div>
            <label className="block font-semibold text-slate-700 mb-1">
              ឈ្មោះគណនី (Username) (*)
            </label>
            <input
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="monitor_7a"
              className="w-full text-xs font-mono border border-slate-200 rounded-xl px-3 py-2 bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
            <p className="text-[10px] text-slate-400 mt-1">
              សិស្សអាចប្រើ Username នេះដើម្បីចូលប្រព័ន្ធ Login លើទូរស័ព្ទដៃ
            </p>
          </div>

          {/* Password */}
          <div>
            <label className="block font-semibold text-slate-700 mb-1">
              {existingMonitor ? 'ពាក្យសម្ងាត់ថ្មី (កំណត់ឡើងវិញ)' : 'ពាក្យសម្ងាត់ (Password) (*)'}
            </label>
            <input
              type="text"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••"
              className="w-full text-xs font-mono border border-slate-200 rounded-xl px-3 py-2 bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
            <p className="text-[10px] text-slate-400 mt-1">
              យ៉ាងតិច ៦ តួអក្សរ (ឧ. 123456)
            </p>
          </div>

          {/* Scope security warning */}
          <div className="bg-indigo-50 border border-indigo-200 text-indigo-900 p-3 rounded-xl flex items-start gap-2 text-[11px]">
            <Shield className="h-4 w-4 text-indigo-600 shrink-0 mt-0.5" />
            <p>
              គណនីប្រធានថ្នាក់ <strong>អាចកត់ត្រាវត្តមានបានសម្រាប់តែថ្នាក់ {classroom.class_name} ប៉ុណ្ណោះ</strong>។ មិនអាចមើល ឬកែប្រែពិន្ទុ ឬចូលថ្នាក់ផ្សេងបានឡើយ។
            </p>
          </div>

          {/* Actions */}
          <div className="pt-2 flex items-center justify-between border-t border-slate-100">
            {existingMonitor ? (
              <button
                type="button"
                onClick={handleDelete}
                className="text-xs text-rose-600 hover:text-rose-700 flex items-center gap-1 font-semibold"
              >
                <Trash2 className="h-3.5 w-3.5" />
                លុបគណនីនេះ
              </button>
            ) : (
              <div></div>
            )}

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-3 py-1.5 rounded-xl border border-slate-200 text-slate-600 text-xs hover:bg-slate-50"
              >
                បិទ
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-xs shadow-sm flex items-center gap-1.5"
              >
                <KeyRound className="h-3.5 w-3.5" />
                {saving ? 'កំពុងរក្សាទុក...' : existingMonitor ? 'កែប្រែគណនី' : 'បង្កើតគណនី'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
