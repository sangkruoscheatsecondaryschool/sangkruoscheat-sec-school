import { NavLink } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { useSchoolLogo } from '@/hooks/useSchoolLogo';
import { useSchoolSettings } from '@/hooks/useSchoolSettings';
import { km } from '@/locales/km';
import { cn } from '@/lib/utils';
import {
  LayoutDashboard,
  GraduationCap,
  ClipboardList,
  UserCheck,
  Menu,
  X,
  Users,
  School,
  Calendar,
  BookOpen,
  CalendarDays,
  FileBarChart,
  BarChart3,
  Shield,
  Settings,
  ExternalLink,
  Sparkles,
} from 'lucide-react';

interface MobileNavProps {
  drawerOpen: boolean;
  onCloseDrawer: () => void;
  onOpenDrawer: () => void;
}

export function MobileNav({ drawerOpen, onCloseDrawer, onOpenDrawer }: MobileNavProps) {
  const { isTeacher, isHomeroomTeacher, canManageUsers, canManageAcademics, isClassMonitor } = useAuth();
  const logoUrl = useSchoolLogo();
  const school = useSchoolSettings();

  // Bottom tabs
  const bottomTabs = isClassMonitor
    ? [
        { to: '/attendance', label: 'វត្តមាន', icon: UserCheck },
        { to: '/timetable', label: 'កាលវិភាគ', icon: CalendarDays },
      ]
    : [
        { to: '/dashboard', label: 'ផ្ទាំងគ្រប់គ្រង', icon: LayoutDashboard },
        { to: '/students', label: 'សិស្ស', icon: GraduationCap, visible: canManageAcademics || isHomeroomTeacher },
        { to: '/scores', label: 'ពិន្ទុ', icon: ClipboardList, visible: isTeacher || canManageAcademics },
        { to: '/attendance', label: 'វត្តមាន', icon: UserCheck, visible: isTeacher || canManageAcademics },
        { to: '/timetable', label: 'កាលវិភាគ', icon: CalendarDays, visible: !canManageAcademics && !isHomeroomTeacher },
      ].filter((t) => t.visible !== false);

  const drawerNavItems = isClassMonitor
    ? [
        { to: '/attendance', label: 'កត់ត្រាវត្តមាន (ប្រធានថ្នាក់)', icon: UserCheck, visible: true },
        { to: '/timetable', label: km.nav.timetable, icon: CalendarDays, visible: true },
      ]
    : [
        { to: '/dashboard', label: km.nav.dashboard, icon: LayoutDashboard, visible: true },
        { to: '/students', label: km.nav.students, icon: GraduationCap, visible: canManageAcademics || isHomeroomTeacher },
        { to: '/cleaning-roster', label: km.nav.cleaningRoster, icon: Sparkles, visible: canManageAcademics || isHomeroomTeacher },
        { to: '/teachers', label: km.nav.teachers, icon: Users, visible: canManageAcademics },
        { to: '/assignments', label: km.nav.teacherAssignments, icon: UserCheck, visible: canManageAcademics },
        { to: '/classes', label: km.nav.classes, icon: School, visible: canManageAcademics },
        { to: '/calendar', label: km.nav.academicCalendar, icon: Calendar, visible: canManageAcademics },
        { to: '/subjects', label: km.nav.subjects, icon: BookOpen, visible: canManageAcademics },
        { to: '/scores', label: km.nav.scoreEntry, icon: ClipboardList, visible: isTeacher || canManageAcademics },
        { to: '/attendance', label: km.nav.attendance, icon: UserCheck, visible: isTeacher || canManageAcademics },
        { to: '/timetable', label: km.nav.timetable, icon: CalendarDays, visible: true },
        { to: '/reports', label: km.nav.reports, icon: FileBarChart, visible: canManageAcademics || isHomeroomTeacher },
        { to: '/statistics', label: km.nav.statistics, icon: BarChart3, visible: canManageAcademics || isHomeroomTeacher },
        { to: '/users', label: km.nav.userManagement, icon: Shield, visible: canManageUsers },
        { to: '/settings', label: km.nav.settings, icon: Settings, visible: canManageAcademics },
      ];

  return (
    <>
      {/* 1. Mobile Bottom Tab Navigation */}
      <div className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white border-t border-slate-200 px-2 py-1 shadow-lg no-print">
        <div className="grid grid-cols-5 items-center justify-around">
          {bottomTabs.slice(0, 4).map((tab) => {
            const Icon = tab.icon;
            return (
              <NavLink
                key={tab.to}
                to={tab.to}
                className={({ isActive }) =>
                  cn(
                    'flex flex-col items-center justify-center py-1 rounded-lg touch-target min-h-[44px]',
                    isActive ? 'text-blue-600 font-semibold' : 'text-slate-500 hover:text-slate-800'
                  )
                }
              >
                <Icon className="h-5 w-5 mb-0.5" />
                <span className="text-[10px] truncate max-w-[60px]">{tab.label}</span>
              </NavLink>
            );
          })}

          {/* 5th button is Drawer trigger */}
          <button
            onClick={onOpenDrawer}
            className="flex flex-col items-center justify-center py-1 rounded-lg text-slate-500 hover:text-slate-800 touch-target min-h-[44px]"
          >
            <Menu className="h-5 w-5 mb-0.5" />
            <span className="text-[10px]">ម៉ឺនុយ</span>
          </button>
        </div>
      </div>

      {/* 2. Hamburger Drawer (Sliding Left Menu) */}
      {drawerOpen && (
        <div className="md:hidden fixed inset-0 z-50 flex">
          {/* Backdrop */}
          <div
            className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs animate-in fade-in"
            onClick={onCloseDrawer}
          />

          {/* Drawer Menu */}
          <div className="relative w-4/5 max-w-xs bg-white h-full shadow-2xl flex flex-col z-50 animate-in slide-in-from-left duration-200">
            {/* Drawer Header */}
            <div className="p-4 border-b border-slate-200 flex items-center justify-between">
              <div className="flex items-center space-x-2.5">
                <div className="h-9 w-9 rounded-xl bg-blue-700 flex items-center justify-center text-white overflow-hidden shadow-xs border border-blue-400 shrink-0">
                  {logoUrl ? (
                    <img src={logoUrl} alt="Logo" className="h-full w-full object-contain p-0.5 bg-white" />
                  ) : (
                    <School className="h-4 w-4" />
                  )}
                </div>
                <div>
                  <h3 className="font-semibold text-slate-800 text-sm font-sans">{km.appName}</h3>
                  <p className="text-[10px] text-slate-400 font-medium">{school.school_name_kh}</p>
                </div>
              </div>
              <button
                onClick={onCloseDrawer}
                className="p-2 text-slate-400 hover:text-slate-600 touch-target"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Drawer Links */}
            <nav className="flex-1 overflow-y-auto p-3 space-y-1">
              {drawerNavItems
                .filter((i) => i.visible)
                .map((item) => {
                  const Icon = item.icon;
                  return (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      onClick={onCloseDrawer}
                      className={({ isActive }) =>
                        cn(
                          'flex items-center space-x-3 px-3 py-3 rounded-lg text-sm font-medium touch-target min-h-[44px]',
                          isActive
                            ? 'bg-blue-50 text-blue-700 font-semibold'
                            : 'text-slate-700 hover:bg-slate-50'
                        )
                      }
                    >
                      <Icon className="h-5 w-5 shrink-0" />
                      <span>{item.label}</span>
                    </NavLink>
                  );
                })}

              <div className="pt-3 mt-3 border-t border-slate-100">
                <NavLink
                  to="/public"
                  onClick={onCloseDrawer}
                  target="_blank"
                  className="flex items-center space-x-3 px-3 py-3 rounded-lg text-sm font-medium text-blue-600 hover:bg-blue-50 touch-target min-h-[44px]"
                >
                  <ExternalLink className="h-5 w-5" />
                  <span>{km.nav.publicPortal}</span>
                </NavLink>
              </div>
            </nav>
          </div>
        </div>
      )}
    </>
  );
}
