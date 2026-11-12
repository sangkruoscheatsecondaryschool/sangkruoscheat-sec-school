import { useState, useEffect } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import {
  TEACHER_FRAMEWORKS,
  getRanksForFramework,
  filterSalaryPositions,
  FALLBACK_SALARY_POSITIONS,
  hasRankAndSalary,
} from '@/services/salaryService';
import { Dialog, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import {
  User,
  KeyRound,
  CheckCircle2,
  AlertCircle,
  Eye,
  EyeOff,
  Save,
  BookOpen,
} from 'lucide-react';

interface ProfileModalProps {
  open: boolean;
  onClose: () => void;
}

const normalizeGender = (g?: string | null) => {
  const val = (g || '').trim();
  if (val === 'ស្រី' || val.toUpperCase() === 'F' || val.toLowerCase() === 'female') return 'ស្រី';
  return 'ប្រុស';
};

export function ProfileModal({ open, onClose }: ProfileModalProps) {
  const { profile, role, isTeacher, updatePassword, updateProfile } = useAuth();
  const isClassMonitor = role === 'class_monitor';

  const [activeTab, setActiveTab] = useState<'info' | 'password'>('info');

  // Profile form state
  const [fullNameKh, setFullNameKh] = useState(profile?.full_name_kh || '');
  const [fullNameEn, setFullNameEn] = useState(profile?.full_name_en || '');
  const [phone, setPhone] = useState(profile?.phone || '');
  const [gender, setGender] = useState(normalizeGender(profile?.gender));
  const [framework, setFramework] = useState<string>(profile?.framework_code || TEACHER_FRAMEWORKS[0]);
  const [rankLevel, setRankLevel] = useState<string>(
    profile?.rank_level || getRanksForFramework(TEACHER_FRAMEWORKS[0])[0].value
  );
  const [salaryGrade, setSalaryGrade] = useState<string>(
    profile?.salary_grade || 'ក.១.១ (ថ្នាក់លេខ ១)'
  );
  const [profileSuccess, setProfileSuccess] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);

  // Password form state
  const [currentPass, setCurrentPass] = useState('');
  const [newPass, setNewPass] = useState('');
  const [confirmPass, setConfirmPass] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [passwordSuccess, setPasswordSuccess] = useState(false);
  const [passwordLoading, setPasswordLoading] = useState(false);

  // Sync state if profile changes
  useEffect(() => {
    if (profile) {
      const fw = profile.framework_code || TEACHER_FRAMEWORKS[0];
      const ranksForFw = getRanksForFramework(fw);
      const validRank =
        profile.rank_level && ranksForFw.some((r) => r.value === profile.rank_level)
          ? profile.rank_level
          : ranksForFw[0].value;
      const validPositions = filterSalaryPositions(FALLBACK_SALARY_POSITIONS, fw, validRank);
      const validSalary =
        profile.salary_grade && validPositions.some((p) => p.display_label === profile.salary_grade)
          ? profile.salary_grade
          : validPositions[0]?.display_label || 'ក.១.១ (ថ្នាក់លេខ ១)';

      setFullNameKh(profile.full_name_kh || '');
      setFullNameEn(profile.full_name_en || '');
      setPhone(profile.phone || '');
      setGender(normalizeGender(profile.gender));
      setFramework(fw);
      setRankLevel(validRank);
      setSalaryGrade(validSalary);
    }
  }, [profile]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileError(null);
    setProfileSuccess(false);

    const payload = isClassMonitor
      ? {
          full_name_kh: fullNameKh,
          full_name_en: fullNameEn,
          phone,
          gender,
        }
      : {
          full_name_kh: fullNameKh,
          full_name_en: fullNameEn,
          phone,
          gender,
          framework_code: framework,
          rank_level: rankLevel,
          salary_grade: salaryGrade,
        };

    const res = await updateProfile(payload);

    if (res.success) {
      setProfileSuccess(true);
      setTimeout(() => setProfileSuccess(false), 3000);
    } else {
      setProfileError(res.error || 'មិនអាចរក្សាទុកព័ត៌មានគណនីបានទេ!');
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordError(null);
    setPasswordSuccess(false);

    if (newPass.length < 6) {
      setPasswordError('ពាក្យសម្ងាត់ថ្មីត្រូវមានយ៉ាងតិច ៦ តួអក្សរ!');
      return;
    }

    if (newPass !== confirmPass) {
      setPasswordError('ពាក្យសម្ងាត់ថ្មី និងការផ្ទៀងផ្ទាត់មិនដូចគ្នាទេ!');
      return;
    }

    setPasswordLoading(true);
    const res = await updatePassword(newPass);
    setPasswordLoading(false);

    if (res.success) {
      setPasswordSuccess(true);
      setCurrentPass('');
      setNewPass('');
      setConfirmPass('');
      setTimeout(() => setPasswordSuccess(false), 4000);
    } else {
      setPasswordError(res.error || 'មានបញ្ហាក្នុងការប្តូរពាក្យសម្ងាត់!');
    }
  };

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <div className="flex items-center justify-between border-b pb-3 mb-4">
        <DialogTitle className="flex items-center gap-2">
          <div className="h-8 w-8 rounded-full bg-blue-100 text-blue-700 font-bold flex items-center justify-center text-xs">
            {profile?.full_name_kh ? profile.full_name_kh.slice(0, 2) : 'គ'}
          </div>
          <span>គណនីផ្ទាល់ខ្លួន (User Profile)</span>
        </DialogTitle>
        <button
          onClick={onClose}
          className="text-slate-400 hover:text-slate-600 text-lg font-bold px-2 py-1"
        >
          ✕
        </button>
      </div>

      {/* Tabs */}
      <div className="flex border-b border-slate-200 mb-4 space-x-2">
        <button
          onClick={() => setActiveTab('info')}
          className={`pb-2.5 px-3 text-xs font-semibold border-b-2 transition-colors flex items-center gap-1.5 ${
            activeTab === 'info'
              ? 'border-blue-600 text-blue-600'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <User className="h-4 w-4" />
          <span>ព័ត៌មានគណនី</span>
        </button>

        <button
          onClick={() => setActiveTab('password')}
          className={`pb-2.5 px-3 text-xs font-semibold border-b-2 transition-colors flex items-center gap-1.5 ${
            activeTab === 'password'
              ? 'border-blue-600 text-blue-600'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <KeyRound className="h-4 w-4" />
          <span>ប្តូរពាក្យសម្ងាត់</span>
        </button>
      </div>

      {/* Tab 1: Profile Information */}
      {activeTab === 'info' && (
        <form onSubmit={handleSaveProfile} className="space-y-3.5 text-xs">
          {/* Role & Teaching Badge Info */}
          <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 flex items-center justify-between">
            <div>
              <p className="text-[11px] text-slate-500">តួនាទីបច្ចុប្បន្ន</p>
              <p className="font-bold text-slate-900 text-sm mt-0.5">
                {role === 'admin'
                  ? 'Super Admin (គ្រប់គ្រងជាន់ខ្ពស់)'
                  : role === 'principal'
                  ? 'នាយកសាលា (Principal)'
                  : role === 'secretary' || role === 'assistant'
                  ? 'លេខាធិការ (Secretary)'
                  : role === 'teacher'
                  ? 'គ្រូបង្រៀន (Teacher)'
                  : role === 'class_monitor'
                  ? 'ប្រធានថ្នាក់ (Class Monitor)'
                  : 'បណ្ណារក្ស (Librarian)'}
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              <Badge variant="default" className="text-[10px]">
                {role.toUpperCase()}
              </Badge>
              {isTeacher && (
                <Badge variant="outline" className="text-[10px] text-blue-700 bg-blue-50 border-blue-200 flex items-center gap-1">
                  <BookOpen className="h-3 w-3" />
                  បង្រៀន
                </Badge>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                គោត្តនាម និងនាម (ខ្មែរ)
              </label>
              <Input
                value={fullNameKh}
                onChange={(e) => setFullNameKh(e.target.value)}
                required
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                ឈ្មោះជាឡាតាំង (English)
              </label>
              <Input
                value={fullNameEn}
                onChange={(e) => setFullNameEn(e.target.value)}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                លេខទូរស័ព្ទ
              </label>
              <Input
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="012 345 678"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                ភេទ
              </label>
              <select
                value={gender}
                onChange={(e) => setGender(e.target.value)}
                className="flex h-11 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
              >
                <option value="ប្រុស">ប្រុស</option>
                <option value="ស្រី">ស្រី</option>
              </select>
            </div>
          </div>

          {/* Civil Servant Framework (only for staff/teachers, not class monitors) */}
          {!isClassMonitor && (
            <div className="p-3 bg-slate-50/70 rounded-xl border border-slate-200 space-y-2.5">
            <p className="font-semibold text-slate-800 text-[11px]">
              ព័ត៌មានក្របខណ្ឌរដ្ឋ និងឋានន្តរស័ក្ដិ (Civil Servant Framework)
            </p>
            <div className="grid grid-cols-1 gap-2">
              <div>
                <label className="block text-[10px] text-slate-500 mb-0.5">ប្រភេទក្របខណ្ឌ</label>
                <select
                  value={framework}
                  onChange={(e) => {
                    const nextFw = e.target.value;
                    setFramework(nextFw);
                    const nextRank = getRanksForFramework(nextFw)[0]?.value || '';
                    setRankLevel(nextRank);
                    const nextSalaries = filterSalaryPositions(FALLBACK_SALARY_POSITIONS, nextFw, nextRank);
                    setSalaryGrade(nextSalaries[0]?.display_label || 'គ្មាន');
                  }}
                  className="flex h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs text-slate-900"
                >
                  {TEACHER_FRAMEWORKS.map((f) => (
                    <option key={f} value={f}>
                      {f}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div>
                  <label className="block text-[10px] text-slate-500 mb-0.5">ឋានន្តរស័ក្ដិ</label>
                  <select
                    value={rankLevel}
                    disabled={!hasRankAndSalary(framework)}
                    onChange={(e) => {
                      const nextRank = e.target.value;
                      setRankLevel(nextRank);
                      const nextSalaries = filterSalaryPositions(FALLBACK_SALARY_POSITIONS, framework, nextRank);
                      setSalaryGrade(nextSalaries[0]?.display_label || 'គ្មាន');
                    }}
                    className="flex h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs text-slate-900 disabled:bg-slate-100 disabled:text-slate-500"
                  >
                    {getRanksForFramework(framework).map((r) => (
                      <option key={r.value} value={r.value}>
                        {r.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] text-slate-500 mb-0.5">ថ្នាក់ / កាំប្រាក់</label>
                  <select
                    value={salaryGrade}
                    disabled={!hasRankAndSalary(framework)}
                    onChange={(e) => setSalaryGrade(e.target.value)}
                    className="flex h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs text-slate-900 disabled:bg-slate-100 disabled:text-slate-500"
                  >
                    {filterSalaryPositions(FALLBACK_SALARY_POSITIONS, framework, rankLevel).length > 0 ? (
                      filterSalaryPositions(FALLBACK_SALARY_POSITIONS, framework, rankLevel).map((p) => (
                        <option key={p.id} value={p.display_label}>
                          {p.display_label}
                        </option>
                      ))
                    ) : (
                      <option value="គ្មាន">គ្មាន (មិនមានថ្នាក់/កាំប្រាក់)</option>
                    )}
                  </select>
                </div>
              </div>
            </div>
            </div>
          )}

          {profileError && (
            <div className="flex items-center space-x-2 p-2.5 rounded-lg bg-red-50 text-red-700 border border-red-200 text-xs">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{profileError}</span>
            </div>
          )}

          {profileSuccess && (
            <div className="flex items-center space-x-2 p-2.5 rounded-lg bg-emerald-50 text-emerald-800 border border-emerald-200 text-xs">
              <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
              <span>បានរក្សាទុកព័ត៌មានគណនីដោយជោគជ័យ!</span>
            </div>
          )}

          <div className="flex justify-end pt-2">
            <Button type="submit" size="sm" className="font-semibold text-xs">
              <Save className="h-4 w-4 mr-1.5" />
              រក្សាទុកព័ត៌មាន
            </Button>
          </div>
        </form>
      )}

      {/* Tab 2: Change Password */}
      {activeTab === 'password' && (
        <form onSubmit={handleChangePassword} className="space-y-3.5 text-xs">
          <div>
            <label className="block font-semibold text-slate-700 mb-1">
              ពាក្យសម្ងាត់បច្ចុប្បន្ន
            </label>
            <div className="relative">
              <Input
                type={showPassword ? 'text' : 'password'}
                value={currentPass}
                onChange={(e) => setCurrentPass(e.target.value)}
                placeholder="បញ្ចូលពាក្យសម្ងាត់ចាស់"
                required
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">
              ពាក្យសម្ងាត់ថ្មី (យ៉ាងតិច ៦ តួអក្សរ)
            </label>
            <Input
              type={showPassword ? 'text' : 'password'}
              value={newPass}
              onChange={(e) => setNewPass(e.target.value)}
              placeholder="បញ្ចូលពាក្យសម្ងាត់ថ្មី"
              required
            />
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">
              បញ្ជាក់ពាក្យសម្ងាត់ថ្មី
            </label>
            <Input
              type={showPassword ? 'text' : 'password'}
              value={confirmPass}
              onChange={(e) => setConfirmPass(e.target.value)}
              placeholder="វាយបញ្ចូលពាក្យសម្ងាត់ថ្មីម្តងទៀត"
              required
            />
          </div>

          {passwordError && (
            <div className="flex items-center space-x-2 p-2.5 rounded-lg bg-red-50 text-red-700 border border-red-200 text-xs">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{passwordError}</span>
            </div>
          )}

          {passwordSuccess && (
            <div className="flex items-center space-x-2 p-2.5 rounded-lg bg-emerald-50 text-emerald-800 border border-emerald-200 text-xs">
              <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
              <span>បានប្តូរពាក្យសម្ងាត់ថ្មីដោយជោគជ័យ!</span>
            </div>
          )}

          <div className="flex justify-end pt-2">
            <Button type="submit" disabled={passwordLoading} size="sm" className="font-semibold text-xs">
              <KeyRound className="h-4 w-4 mr-1.5" />
              {passwordLoading ? 'កំពុងប្តូរ...' : 'បញ្ជាក់ការប្តូរពាក្យសម្ងាត់'}
            </Button>
          </div>
        </form>
      )}
    </Dialog>
  );
}
