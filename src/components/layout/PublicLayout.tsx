import { useState, useEffect } from 'react';
import { Outlet, Link } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { useSchoolLogo } from '@/hooks/useSchoolLogo';
import { useSchoolSettings } from '@/hooks/useSchoolSettings';
import { resolveAddressFromDb } from '@/services/addressService';
import {
  School,
  ShieldCheck,
  LogIn,
  LayoutDashboard,
  GraduationCap,
  Sparkles,
  Phone,
  Mail,
  MapPin,
} from 'lucide-react';

export function PublicLayout() {
  const { profile, isAuthenticated } = useAuth();
  const logoUrl = useSchoolLogo();
  const school = useSchoolSettings();
  const [resolvedAddress, setResolvedAddress] = useState<string>('');

  useEffect(() => {
    if (school.address_code) {
      resolveAddressFromDb(school.address_code).then(setResolvedAddress);
    }
  }, [school.address_code]);

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col font-sans">
      {/* Top Banner & Navigation */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-30 shadow-2xs no-print backdrop-blur-md bg-white/95">
        <div className="max-w-6xl mx-auto px-4 py-3 flex items-center justify-between gap-3">
          {/* School Brand */}
          <Link to="/public" className="flex items-center space-x-3 group">
            <div className="h-11 w-11 rounded-2xl bg-gradient-to-br from-blue-700 to-indigo-800 flex items-center justify-center text-white shadow-md shadow-blue-500/20 group-hover:scale-105 transition-transform shrink-0 overflow-hidden border border-blue-500">
              {logoUrl ? (
                <img src={logoUrl} alt="Logo" className="h-full w-full object-contain p-1 bg-white" />
              ) : (
                <School className="h-6 w-6" />
              )}
            </div>
            <div>
              <p className="text-[10px] sm:text-[11px] text-slate-500 font-medium">
                {school.ministry_line_kh}
              </p>
              <h1 className="text-sm sm:text-base font-bold text-slate-900 font-moul tracking-tight">
                {school.school_name_kh}
              </h1>
            </div>
          </Link>

          {/* Center Navigation Links (Desktop) */}
          <nav className="hidden md:flex items-center space-x-6 text-xs font-semibold text-slate-600">
            <Link to="/public" className="hover:text-blue-700 transition-colors">
              ទំព័រដើម
            </Link>
            <Link to="/public/gallery" className="hover:text-blue-700 transition-colors">
              សកម្មភាព & សេចក្ដីប្រកាស
            </Link>
            <Link to="/public" className="hover:text-blue-700 transition-colors">
              ស្វែងរកលទ្ធផលសិក្សា
            </Link>
            <a href="#contact" className="hover:text-blue-700 transition-colors">
              ទំនាក់ទំនង
            </a>
          </nav>

          {/* Right Action: Staff Login / Dashboard */}
          <div className="flex items-center space-x-2">
            {isAuthenticated && profile ? (
              <Link
                to="/dashboard"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-blue-50 text-blue-800 hover:bg-blue-100 border border-blue-200 transition-colors shadow-2xs"
              >
                <LayoutDashboard className="h-4 w-4 text-blue-700" />
                <span className="hidden sm:inline">ផ្ទាំងគ្រប់គ្រង ({profile.full_name_kh.split(' ')[0]})</span>
                <span className="sm:hidden">ផ្ទាំងគ្រប់គ្រង</span>
              </Link>
            ) : (
              <Link
                to="/login"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-gradient-to-r from-blue-700 to-indigo-700 hover:from-blue-800 hover:to-indigo-800 text-white shadow-xs transition-all hover:shadow-md"
              >
                <LogIn className="h-4 w-4" />
                <span>ចូលប្រព័ន្ធ (បុគ្គលិក)</span>
              </Link>
            )}
          </div>
        </div>
      </header>

      {/* Main Public Portal Content */}
      <main className="flex-1 w-full">
        <Outlet />
      </main>

      {/* Official MoEYS Footer */}
      <footer id="contact" className="bg-slate-900 text-slate-300 py-10 no-print border-t border-slate-800 text-xs">
        <div className="max-w-6xl mx-auto px-4 grid grid-cols-1 md:grid-cols-3 gap-8">
          <div>
            <div className="flex items-center space-x-2.5 mb-3">
              <div className="h-8 w-8 rounded-xl bg-blue-600 flex items-center justify-center text-white">
                <School className="h-4 w-4" />
              </div>
              <h3 className="font-moul text-white text-xs">{school.school_name_kh}</h3>
            </div>
            <p className="text-slate-400 text-[11px] leading-relaxed">
              {[school.department_line_kh, school.district_line_kh].filter(Boolean).join(' · ')}
            </p>
            <div className="mt-3 flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-emerald-400 shrink-0" />
              <span className="text-slate-400 text-[11px]">ប្រព័ន្ធគ្រប់គ្រងសាលារៀនស្ដង់ដារជាតិ MoEYS</span>
            </div>
          </div>

          <div>
            <h4 className="font-bold text-white text-xs uppercase tracking-wider mb-3">ទំនាក់ទំនងសាលា</h4>
            <div className="space-y-2 text-slate-400 text-[11px]">
              <p className="flex items-start gap-2">
                <MapPin className="h-3.5 w-3.5 text-rose-400 shrink-0 mt-0.5" />
                <span className="leading-relaxed">
                  {resolvedAddress || school.address_kh || 'ភូមិសង្កែដួច, ឃុំស្ដេចគង់ខាងត្បូង, ស្រុកបន្ទាយមាស, ខេត្តកំពត'}
                </span>
              </p>
              <p className="flex items-center gap-2">
                <Phone className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                {school.phone_contact}
              </p>
              <p className="flex items-center gap-2">
                <Mail className="h-3.5 w-3.5 text-blue-400 shrink-0" />
                {school.email_contact}
              </p>
            </div>
          </div>

          <div>
            <h4 className="font-bold text-white text-xs uppercase tracking-wider mb-3">តំណភ្ជាប់សំខាន់ៗ</h4>
            <div className="space-y-2 text-[11px]">
              <p>
                <a href="#results" className="text-blue-400 hover:text-blue-300 flex items-center gap-1">
                  <GraduationCap className="h-3.5 w-3.5" />
                  ស្វែងរកលទ្ធផលសិក្សាសិស្សតាមអនឡាញ
                </a>
              </p>
              <p>
                <a href="#gallery" className="text-blue-400 hover:text-blue-300 flex items-center gap-1">
                  <Sparkles className="h-3.5 w-3.5" />
                  សកម្មភាពសាលា និងសេចក្តីប្រកាស
                </a>
              </p>
              <p>
                <Link to="/login" className="text-slate-400 hover:text-white flex items-center gap-1">
                  <LogIn className="h-3.5 w-3.5" />
                  ច្រកចូលសម្រាប់លោកគ្រូអ្នកគ្រូ និងបុគ្គលិក
                </Link>
              </p>
            </div>
          </div>
        </div>

        <div className="max-w-6xl mx-auto px-4 mt-8 pt-6 border-t border-slate-800/80 flex flex-col sm:flex-row items-center justify-between gap-3 text-slate-500 text-[10px]">
          <p>© {new Date().getFullYear()} {school.school_name_kh} · រក្សាសិទ្ធិគ្រប់យ៉ាង</p>
          <p>{school.motto_kh}</p>
        </div>
      </footer>
    </div>
  );
}
