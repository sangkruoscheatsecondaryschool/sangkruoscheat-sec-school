import { useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { useSchoolLogo } from '@/hooks/useSchoolLogo';
import { useSchoolSettings } from '@/hooks/useSchoolSettings';
import { useAcademicYear } from '@/hooks/useAcademicYear';
import { km } from '@/locales/km';
import { Badge } from '@/components/ui/badge';
import { ProfileModal } from '@/components/profile/ProfileModal';
import { UserRole } from '@/types/database.types';
import { useNavigate } from 'react-router-dom';
import {
  Menu,
  LogOut,
  Calendar,
} from 'lucide-react';

interface HeaderProps {
  onOpenMobileMenu?: () => void;
}

export function Header({ onOpenMobileMenu }: HeaderProps) {
  const { profile, role, isTeacher, signOut } = useAuth();
  const logoUrl = useSchoolLogo();
  const school = useSchoolSettings();
  const { activeYear, allYears, switchActiveYear } = useAcademicYear();
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const navigate = useNavigate();
  const canSwitchYear = role === 'admin' || role === 'principal' || role === 'secretary' || role === 'assistant';

  const roleLabels: Record<UserRole, string> = {
    admin: 'Admin',
    principal: 'នាយក',
    secretary: 'លេខាធិការ',
    assistant: 'លេខាធិការ',
    teacher: 'គ្រូ',
    librarian: 'បណ្ណារក្ស',
    class_monitor: 'ប្រធានថ្នាក់',
  };

  const handleSignOut = async () => {
    await signOut();
    navigate('/public');
  };

  return (
    <header className="h-16 bg-white border-b border-slate-200 px-3 md:px-6 flex items-center justify-between sticky top-0 z-20">
      {/* Left: Mobile hamburger & School Context */}
      <div className="flex items-center space-x-2 sm:space-x-3">
        <button
          onClick={onOpenMobileMenu}
          className="md:hidden p-1.5 rounded-lg text-slate-600 hover:bg-slate-100 touch-target flex items-center justify-center shrink-0"
          aria-label="Open menu"
        >
          <Menu className="h-5 w-5 sm:h-6 sm:w-6" />
        </button>

        <div className="flex items-center space-x-2.5">
          <div className="h-8 w-8 sm:h-9 sm:w-9 rounded-xl bg-blue-700 flex items-center justify-center text-white overflow-hidden shadow-xs border border-blue-400 shrink-0">
            {logoUrl ? (
              <img src={logoUrl} alt="Logo" className="h-full w-full object-contain p-0.5 bg-white" />
            ) : (
              <span className="font-moul text-xs">ស</span>
            )}
          </div>
          <div>
            <p className="text-[10px] text-slate-400 font-medium hidden sm:block">{school.ministry_line_kh}</p>
            <h2 className="text-xs sm:text-sm font-bold text-slate-800 font-sans truncate max-w-[170px] sm:max-w-none">
              {school.school_name_kh}
            </h2>
          </div>
        </div>
      </div>

      {/* Right: Academic Year Switcher & User Info */}
      <div className="flex items-center space-x-2 sm:space-x-3">
        {/* Global Active Academic Year Indicator / Switcher */}
        <div className="flex items-center gap-1.5 bg-blue-50/80 border border-blue-200 px-2.5 py-1 rounded-xl">
          <Calendar className="h-3.5 w-3.5 text-blue-600 shrink-0" />
          <span className="text-[11px] text-slate-500 hidden sm:inline">ឆ្នាំសិក្សា៖</span>
          {canSwitchYear && allYears.length > 1 ? (
            <select
              value={activeYear.id}
              onChange={(e) => switchActiveYear(e.target.value)}
              className="bg-transparent text-xs font-bold text-blue-800 font-sans focus:outline-none cursor-pointer"
              title="ផ្លាស់ប្តូរឆ្នាំសិក្សាសកម្មទូទាំងប្រព័ន្ធ"
            >
              {allYears.map((y) => (
                <option key={y.id} value={y.id}>
                  {y.year_name}
                </option>
              ))}
            </select>
          ) : (
            <span className="text-xs font-bold text-blue-800 font-sans">{activeYear.year_name}</span>
          )}
        </div>

        {/* User Profile Card */}
        <div className="flex items-center space-x-2 pl-2 border-l border-slate-200">
          {/* Clickable Avatar → opens ProfileModal */}
          <button
            onClick={() => setProfileModalOpen(true)}
            className="h-9 w-9 rounded-full bg-blue-100 text-blue-700 font-bold flex items-center justify-center text-xs border border-blue-200 hover:ring-2 hover:ring-blue-400 transition-all cursor-pointer touch-target"
            title="គណនីផ្ទាល់ខ្លួន"
          >
            {profile?.full_name_kh ? profile.full_name_kh.slice(0, 2) : 'គ'}
          </button>

          <div className="hidden xl:block text-left">
            <p className="text-xs font-semibold text-slate-800 leading-tight">
              {profile?.full_name_kh || 'អ្នកប្រើប្រាស់'}
            </p>
            <div className="flex items-center space-x-1 mt-0.5">
              <Badge variant="secondary" className="text-[10px] px-1.5 py-0 font-normal">
                {roleLabels[role]}
              </Badge>
              {isTeacher && (
                <Badge variant="outline" className="text-[10px] px-1.5 py-0 border-blue-300 text-blue-700">
                  គ្រូបង្រៀន
                </Badge>
              )}
            </div>
          </div>

          <button
            onClick={handleSignOut}
            className="p-1.5 text-slate-400 hover:text-red-600 rounded-md hover:bg-slate-100"
            title={km.nav.logout}
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Profile Modal */}
      <ProfileModal open={profileModalOpen} onClose={() => setProfileModalOpen(false)} />
    </header>
  );
}
