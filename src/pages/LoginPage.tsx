import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { useSchoolLogo } from '@/hooks/useSchoolLogo';
import { useSchoolSettings } from '@/hooks/useSchoolSettings';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { supabase } from '@/lib/supabase';
import {
  Eye,
  EyeOff,
  LogIn,
  KeyRound,
  ArrowLeft,
  CheckCircle2,
  AlertCircle,
  Mail,
  ShieldCheck,
} from 'lucide-react';

type LoginStep = 'login' | 'forgot-email' | 'forgot-verify' | 'reset-password';

export function LoginPage() {
  const navigate = useNavigate();
  const logoUrl = useSchoolLogo();
  const school = useSchoolSettings();
  const { signIn, sendPasswordRecoveryCode, verifyRecoveryCodeAndResetPassword } =
    useAuth();

  const [step, setStep] = useState<LoginStep>('login');

  // ── Login form state ──────────────────────────────────────────────
  const [usernameOrEmail, setUsernameOrEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);
  const [loginLoading, setLoginLoading] = useState(false);

  // ── Forgot password state ─────────────────────────────────────────
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotLoading, setForgotLoading] = useState(false);
  const [forgotError, setForgotError] = useState<string | null>(null);

  // ── Verify code + new password state ─────────────────────────────
  const [verifyCode, setVerifyCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [verifyError, setVerifyError] = useState<string | null>(null);
  const [verifySuccess, setVerifySuccess] = useState(false);
  const [verifyLoading, setVerifyLoading] = useState(false);

  // Detect Supabase recovery token in URL hash/query
  useEffect(() => {
    const hash = window.location.hash || '';
    const search = window.location.search || '';
    if (hash.includes('type=recovery') || search.includes('type=recovery')) {
      setStep('reset-password');
    }
  }, []);

  // ─────────────────────────────────────────────────────────────────
  // Handlers
  // ─────────────────────────────────────────────────────────────────

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError(null);

    if (!usernameOrEmail.trim()) {
      setLoginError('សូមបញ្ចូលឈ្មោះប្រើប្រាស់ ឬអ៊ីម៉ែល!');
      return;
    }
    if (!password) {
      setLoginError('សូមបញ្ចូលពាក្យសម្ងាត់!');
      return;
    }

    setLoginLoading(true);
    const { error } = await signIn(usernameOrEmail.trim(), password);
    setLoginLoading(false);

    if (error) {
      setLoginError(error.message || 'ឈ្មោះប្រើប្រាស់ ឬពាក្យសម្ងាត់មិនត្រឹមត្រូវ! សូមព្យាយាមម្តងទៀត។');
    } else {
      navigate('/dashboard', { replace: true });
    }
  };

  const handleForgotSendCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setForgotError(null);

    if (!forgotEmail.trim()) {
      setForgotError('សូមបញ្ចូលអ៊ីម៉ែលរបស់អ្នក!');
      return;
    }

    setForgotLoading(true);
    const result = await sendPasswordRecoveryCode(forgotEmail.trim());
    setForgotLoading(false);

    if (!result.success) {
      setForgotError(result.error || 'មិនអាចផ្ញើកូដបានទេ! សូមព្យាយាមម្តងទៀត។');
    } else {
      setStep('forgot-verify');
    }
  };

  const handleVerifyAndReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setVerifyError(null);

    if (!verifyCode.trim()) {
      setVerifyError('សូមបញ្ចូលកូដផ្ទៀងផ្ទាត់!');
      return;
    }
    if (newPassword.length < 6) {
      setVerifyError('ពាក្យសម្ងាត់ថ្មីត្រូវមានយ៉ាងតិច ៦ តួអក្សរ!');
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setVerifyError('ពាក្យសម្ងាត់ថ្មី និងការបញ្ជាក់មិនដូចគ្នាទេ!');
      return;
    }

    setVerifyLoading(true);
    const result = await verifyRecoveryCodeAndResetPassword(forgotEmail, verifyCode, newPassword);
    setVerifyLoading(false);

    if (!result.success) {
      setVerifyError(result.error || 'កូដមិនត្រឹមត្រូវ ឬហួសសុពលភាព!');
    } else {
      setVerifySuccess(true);
      setTimeout(() => {
        setStep('login');
        setVerifyCode('');
        setNewPassword('');
        setConfirmNewPassword('');
        setVerifySuccess(false);
      }, 2500);
    }
  };

  const handleDirectPasswordReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setVerifyError(null);

    if (newPassword.length < 6) {
      setVerifyError('ពាក្យសម្ងាត់ថ្មីត្រូវមានយ៉ាងតិច ៦ តួអក្សរ!');
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setVerifyError('ពាក្យសម្ងាត់ថ្មី និងការបញ្ជាក់មិនដូចគ្នាទេ!');
      return;
    }

    setVerifyLoading(true);
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    setVerifyLoading(false);

    if (error) {
      setVerifyError(error.message || 'មិនអាចផ្លាស់ប្តូរពាក្យសម្ងាត់បានទេ!');
    } else {
      setVerifySuccess(true);
      await supabase.auth.signOut();
      // Clean hash from URL
      if (window.history.replaceState) {
        window.history.replaceState(null, '', window.location.pathname);
      }
      setTimeout(() => {
        setStep('login');
        setNewPassword('');
        setConfirmNewPassword('');
        setVerifySuccess(false);
      }, 2500);
    }
  };

  // ─────────────────────────────────────────────────────────────────
  // Render
  // ─────────────────────────────────────────────────────────────────

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-100 via-blue-50 to-slate-200 flex items-center justify-center p-4">
      <div className="w-full max-w-sm">

        {/* ── School Header ── */}
        <div className="text-center mb-6">
          {/* School Logo / Seal */}
          <div className="inline-flex items-center justify-center w-20 h-20 rounded-2xl bg-white shadow-md border border-slate-200 mb-3 overflow-hidden p-1.5">
            {logoUrl ? (
              <img src={logoUrl} alt="School Logo" className="h-full w-full object-contain" />
            ) : (
              <div className="w-full h-full rounded-xl bg-blue-600 flex items-center justify-center text-white">
                <ShieldCheck className="h-9 w-9 text-white" />
              </div>
            )}
          </div>
          <p className="text-[11px] text-slate-500 font-medium tracking-wide mb-0.5">
            {school.ministry_line_kh}
          </p>
          <h1 className="text-lg font-bold text-slate-900 font-moul leading-tight">
            {school.school_name_kh}
          </h1>
          <p className="text-xs text-slate-400 mt-0.5">ប្រព័ន្ធគ្រប់គ្រងសាលារៀន</p>
        </div>

        {/* ── Card ── */}
        <div className="bg-white rounded-2xl shadow-xl border border-slate-200 overflow-hidden">

          {/* ══════════════════════════════════════════
              STEP 1 — Login Form
          ══════════════════════════════════════════ */}
          {step === 'login' && (
            <form onSubmit={handleLogin} className="p-6 space-y-4">
              <div>
                <h2 className="text-base font-bold text-slate-900">ចូលប្រើប្រាស់គណនី</h2>
                <p className="text-xs text-slate-400 mt-0.5">បញ្ចូលព័ត៌មានសម្ងាត់របស់អ្នក</p>
              </div>

              {/* Username / Email */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  ឈ្មោះប្រើប្រាស់ ឬអ៊ីម៉ែល
                </label>
                <Input
                  type="text"
                  value={usernameOrEmail}
                  onChange={(e) => setUsernameOrEmail(e.target.value)}
                  placeholder="user@school.edu.kh ឬ username"
                  autoComplete="username"
                  autoFocus
                />
              </div>

              {/* Password */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  ពាក្យសម្ងាត់
                </label>
                <div className="relative">
                  <Input
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    autoComplete="current-password"
                    className="pr-10"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                    tabIndex={-1}
                    aria-label="បង្ហាញ/លាក់ពាក្យសម្ងាត់"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              {/* Forgot password link */}
              <div className="flex justify-end -mt-1">
                <button
                  type="button"
                  onClick={() => { setStep('forgot-email'); setLoginError(null); }}
                  className="text-xs text-blue-600 hover:text-blue-800 hover:underline font-medium"
                >
                  ភ្លេចពាក្យសម្ងាត់?
                </button>
              </div>

              {/* Error */}
              {loginError && (
                <div className="flex items-start space-x-2 p-2.5 rounded-lg bg-red-50 text-red-700 border border-red-200 text-xs">
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>{loginError}</span>
                </div>
              )}

              {/* Submit */}
              <Button
                type="submit"
                disabled={loginLoading}
                className="w-full h-11 font-semibold text-sm"
              >
                <LogIn className="h-4 w-4 mr-2" />
                {loginLoading ? 'កំពុងចូល...' : 'ចូលប្រើប្រាស់'}
              </Button>

              {/* Link back to Public Portal */}
              <div className="pt-2 text-center border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => navigate('/public')}
                  className="text-xs text-slate-500 hover:text-blue-700 font-medium inline-flex items-center gap-1"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  ត្រឡប់ទៅគេហទំព័រសាធារណៈ
                </button>
              </div>
            </form>
          )}

          {/* ══════════════════════════════════════════
              STEP 2 — Forgot: Enter Email
          ══════════════════════════════════════════ */}
          {step === 'forgot-email' && (
            <form onSubmit={handleForgotSendCode} className="p-6 space-y-4">
              <button
                type="button"
                onClick={() => { setStep('login'); setForgotError(null); }}
                className="flex items-center space-x-1.5 text-xs text-slate-500 hover:text-blue-600 mb-1 -ml-0.5"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>ត្រឡប់ទៅ​ការចូល</span>
              </button>

              <div>
                <h2 className="text-base font-bold text-slate-900">ស្តារពាក្យសម្ងាត់</h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  វាយបញ្ចូលអ៊ីម៉ែលដែលចុះឈ្មោះ — យើងនឹងផ្ញើកូដផ្ទៀងផ្ទាត់ទៅកាន់អ្នក
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  អ៊ីម៉ែលគណនី
                </label>
                <div className="relative">
                  <Input
                    type="email"
                    value={forgotEmail}
                    onChange={(e) => setForgotEmail(e.target.value)}
                    placeholder="user@school.edu.kh"
                    autoComplete="email"
                    autoFocus
                    className="pr-10"
                  />
                  <Mail className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400 pointer-events-none" />
                </div>
              </div>

              {forgotError && (
                <div className="flex items-start space-x-2 p-2.5 rounded-lg bg-red-50 text-red-700 border border-red-200 text-xs">
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>{forgotError}</span>
                </div>
              )}

              <Button
                type="submit"
                disabled={forgotLoading}
                className="w-full h-11 font-semibold text-sm"
              >
                <Mail className="h-4 w-4 mr-2" />
                {forgotLoading ? 'កំពុងផ្ញើ...' : 'ផ្ញើកូដផ្ទៀងផ្ទាត់'}
              </Button>
            </form>
          )}

          {/* ══════════════════════════════════════════
              STEP 3 — Forgot: Verify Code + New Password
          ══════════════════════════════════════════ */}
          {step === 'forgot-verify' && (
            <form onSubmit={handleVerifyAndReset} className="p-6 space-y-4">
              <button
                type="button"
                onClick={() => { setStep('forgot-email'); setVerifyError(null); }}
                className="flex items-center space-x-1.5 text-xs text-slate-500 hover:text-blue-600 mb-1 -ml-0.5"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>ផ្លាស់ប្ដូរអ៊ីម៉ែល</span>
              </button>

              <div>
                <h2 className="text-base font-bold text-slate-900">បញ្ចូលកូដ និងពាក្យសម្ងាត់ថ្មី</h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  កូដ ៦ ខ្ទង់ត្រូវបានផ្ញើទៅ:{' '}
                  <span className="text-blue-600 font-medium">{forgotEmail}</span>
                </p>
              </div>

              {/* OTP Code */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  កូដផ្ទៀងផ្ទាត់ (OTP)
                </label>
                <Input
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  maxLength={6}
                  value={verifyCode}
                  onChange={(e) => setVerifyCode(e.target.value.replace(/\D/g, ''))}
                  placeholder="123456"
                  autoFocus
                  className="font-sans text-center tracking-widest text-lg"
                />
              </div>

              {/* New Password */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  ពាក្យសម្ងាត់ថ្មី (យ៉ាងតិច ៦ តួអក្សរ)
                </label>
                <div className="relative">
                  <Input
                    type={showNewPassword ? 'text' : 'password'}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="បញ្ចូលពាក្យសម្ងាត់ថ្មី"
                    className="pr-10"
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewPassword(!showNewPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                    tabIndex={-1}
                  >
                    {showNewPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              {/* Confirm New Password */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  បញ្ជាក់ពាក្យសម្ងាត់ថ្មី
                </label>
                <Input
                  type={showNewPassword ? 'text' : 'password'}
                  value={confirmNewPassword}
                  onChange={(e) => setConfirmNewPassword(e.target.value)}
                  placeholder="វាយបញ្ចូលម្តងទៀត"
                />
              </div>

              {/* Error */}
              {verifyError && (
                <div className="flex items-start space-x-2 p-2.5 rounded-lg bg-red-50 text-red-700 border border-red-200 text-xs">
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>{verifyError}</span>
                </div>
              )}

              {/* Success */}
              {verifySuccess && (
                <div className="flex items-center space-x-2 p-2.5 rounded-lg bg-emerald-50 text-emerald-800 border border-emerald-200 text-xs">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                  <span>បានប្ដូរពាក្យសម្ងាត់ដោយជោគជ័យ! កំពុងត្រឡប់ទៅទំព័រចូល...</span>
                </div>
              )}

              {!verifySuccess && (
                <Button
                  type="submit"
                  disabled={verifyLoading}
                  className="w-full h-11 font-semibold text-sm"
                >
                  <KeyRound className="h-4 w-4 mr-2" />
                  {verifyLoading ? 'កំពុងប្ដូរ...' : 'បញ្ជាក់ការប្ដូរពាក្យសម្ងាត់'}
                </Button>
              )}
            </form>
          )}

          {/* ══════════════════════════════════════════
              STEP 4 — Direct Password Reset (from Email Link)
          ══════════════════════════════════════════ */}
          {step === 'reset-password' && (
            <form onSubmit={handleDirectPasswordReset} className="p-6 space-y-4">
              <div>
                <h2 className="text-base font-bold text-slate-900">កំណត់ពាក្យសម្ងាត់ថ្មី</h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  សូមបញ្ចូលពាក្យសម្ងាត់ថ្មីសម្រាប់គណនីរបស់អ្នក
                </p>
              </div>

              {/* New Password */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  ពាក្យសម្ងាត់ថ្មី (យ៉ាងតិច ៦ តួអក្សរ)
                </label>
                <div className="relative">
                  <Input
                    type={showNewPassword ? 'text' : 'password'}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="បញ្ចូលពាក្យសម្ងាត់ថ្មី"
                    autoFocus
                    required
                    className="pr-10"
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewPassword(!showNewPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                    tabIndex={-1}
                  >
                    {showNewPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              {/* Confirm New Password */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  បញ្ជាក់ពាក្យសម្ងាត់ថ្មី
                </label>
                <Input
                  type={showNewPassword ? 'text' : 'password'}
                  value={confirmNewPassword}
                  onChange={(e) => setConfirmNewPassword(e.target.value)}
                  placeholder="វាយបញ្ចូលពាក្យសម្ងាត់ថ្មីម្តងទៀត"
                  required
                />
              </div>

              {/* Error */}
              {verifyError && (
                <div className="flex items-start space-x-2 p-2.5 rounded-lg bg-red-50 text-red-700 border border-red-200 text-xs">
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>{verifyError}</span>
                </div>
              )}

              {/* Success */}
              {verifySuccess && (
                <div className="flex items-center space-x-2 p-2.5 rounded-lg bg-emerald-50 text-emerald-800 border border-emerald-200 text-xs">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                  <span>បានកំណត់ពាក្យសម្ងាត់ថ្មីដោយជោគជ័យ! កំពុងត្រឡប់ទៅទំព័រចូល...</span>
                </div>
              )}

              {!verifySuccess && (
                <Button
                  type="submit"
                  disabled={verifyLoading}
                  className="w-full h-11 font-semibold text-sm"
                >
                  <KeyRound className="h-4 w-4 mr-2" />
                  {verifyLoading ? 'កំពុងរក្សាទុក...' : 'រក្សាទុកពាក្យសម្ងាត់ថ្មី'}
                </Button>
              )}
            </form>
          )}
        </div>

        {/* Footer */}
        <p className="text-center text-[11px] text-slate-400 mt-5">
          © {new Date().getFullYear()} {school.school_name_kh}
        </p>
      </div>
    </div>
  );
}
