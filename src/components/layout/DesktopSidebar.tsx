import { useState } from 'react';
import { NavLink } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { useSchoolLogo } from '@/hooks/useSchoolLogo';
import { useSchoolSettings } from '@/hooks/useSchoolSettings';
import { km } from '@/locales/km';
import { cn } from '@/lib/utils';
import {
  LayoutDashboard,
  Users,
  GraduationCap,
  Calendar,
  BookOpen,
  ClipboardList,
  UserCheck,
  CalendarDays,
  FileBarChart,
  BarChart3,
  Settings,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Shield,
  School,
  Sparkles,
} from 'lucide-react';

export function DesktopSidebar() {
  const [collapsed, setCollapsed] = useState(false);
  const { isTeacher, isHomeroomTeacher, canManageUsers, canManageAcademics, isClassMonitor } = useAuth();
  const logoUrl = useSchoolLogo();
  const school = useSchoolSettings();

  const navItems = isClassMonitor
    ? [
        {
          to: '/attendance',
          label: 'កត់ត្រាវត្តមាន (ប្រធានថ្នាក់)',
          icon: UserCheck,
          visible: true,
        },
        {
          to: '/timetable',
          label: km.nav.timetable,
          icon: CalendarDays,
          visible: true,
        },
      ]
    : [
        {
          to: '/dashboard',
          label: km.nav.dashboard,
          icon: LayoutDashboard,
          visible: true,
        },
        {
          to: '/students',
          label: km.nav.students,
          icon: GraduationCap,
          visible: canManageAcademics || isHomeroomTeacher,
        },
        {
          to: '/cleaning-roster',
          label: km.nav.cleaningRoster,
          icon: Sparkles,
          visible: canManageAcademics || isHomeroomTeacher,
        },
        {
          to: '/teachers',
          label: km.nav.teachers,
          icon: Users,
          visible: canManageAcademics,
        },
        {
          to: '/assignments',
          label: km.nav.teacherAssignments,
          icon: UserCheck,
          visible: canManageAcademics,
        },
        {
          to: '/classes',
          label: km.nav.classes,
          icon: School,
          visible: canManageAcademics,
        },
        {
          to: '/calendar',
          label: km.nav.academicCalendar,
          icon: Calendar,
          visible: canManageAcademics,
        },
        {
          to: '/subjects',
          label: km.nav.subjects,
          icon: BookOpen,
          visible: canManageAcademics,
        },
        {
          to: '/scores',
          label: km.nav.scoreEntry,
          icon: ClipboardList,
          visible: isTeacher || canManageAcademics,
        },
        {
          to: '/attendance',
          label: km.nav.attendance,
          icon: UserCheck,
          visible: isTeacher || canManageAcademics,
        },
        {
          to: '/timetable',
          label: km.nav.timetable,
          icon: CalendarDays,
          visible: true,
        },
        {
          to: '/reports',
          label: km.nav.reports,
          icon: FileBarChart,
          visible: canManageAcademics || isHomeroomTeacher,
        },
        {
          to: '/statistics',
          label: km.nav.statistics,
          icon: BarChart3,
          visible: canManageAcademics || isHomeroomTeacher,
        },
        {
          to: '/users',
          label: km.nav.userManagement,
          icon: Shield,
          visible: canManageUsers,
        },
        {
          to: '/settings',
          label: km.nav.settings,
          icon: Settings,
          visible: canManageAcademics,
        },
      ];

  return (
    <aside
      className={cn(
        'hidden md:flex flex-col bg-white border-r border-slate-200 transition-all duration-300 select-none z-30 h-screen sticky top-0',
        collapsed ? 'w-20' : 'w-64'
      )}
    >
      {/* School Brand Header */}
      <div className="h-16 flex items-center justify-between px-4 border-b border-slate-100">
        {!collapsed && (
          <div className="flex items-center space-x-3 overflow-hidden">
            <div className="h-10 w-10 rounded-xl bg-blue-600 flex items-center justify-center text-white font-bold shrink-0 shadow-sm overflow-hidden border border-blue-500">
              {logoUrl ? (
                <img src={logoUrl} alt="Logo" className="h-full w-full object-contain p-0.5 bg-white" />
              ) : (
                <School className="h-5 w-5" />
              )}
            </div>
            <div className="overflow-hidden">
              <h1 className="text-sm font-semibold text-slate-900 truncate font-sans">
                {school.school_name_kh || km.appName}
              </h1>
              <p className="text-[11px] text-slate-500 truncate">
                {school.school_name_en || km.appSubtitle}
              </p>
            </div>
          </div>
        )}

        {collapsed && (
          <div className="mx-auto h-10 w-10 rounded-xl bg-blue-600 flex items-center justify-center text-white shrink-0 overflow-hidden border border-blue-500">
            {logoUrl ? (
              <img src={logoUrl} alt="Logo" className="h-full w-full object-contain p-0.5 bg-white" />
            ) : (
              <School className="h-5 w-5" />
            )}
          </div>
        )}

        <button
          onClick={() => setCollapsed(!collapsed)}
          className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-400 hover:text-slate-600 ml-auto"
          title={collapsed ? 'ពង្រីក' : 'បង្រួម'}
        >
          {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
        </button>
      </div>

      {/* Navigation Items */}
      <nav className="flex-1 overflow-y-auto p-3 space-y-1">
        {navItems
          .filter((item) => item.visible)
          .map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  cn(
                    'flex items-center space-x-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-all group',
                    isActive
                      ? 'bg-blue-50 text-blue-700 font-semibold shadow-xs'
                      : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                  )
                }
                title={collapsed ? item.label : undefined}
              >
                <Icon className={cn('h-5 w-5 shrink-0 transition-transform group-hover:scale-105')} />
                {!collapsed && <span className="truncate">{item.label}</span>}
              </NavLink>
            );
          })}
      </nav>

      {/* Public Portal Link */}
      <div className="p-3 border-t border-slate-100 bg-slate-50/50">
        <NavLink
          to="/public"
          target="_blank"
          className={cn(
            'flex items-center space-x-3 px-3 py-2 rounded-lg text-xs font-medium text-slate-600 hover:bg-white hover:text-blue-600 transition-colors border border-transparent hover:border-slate-200'
          )}
          title={km.nav.publicPortal}
        >
          <ExternalLink className="h-4 w-4 shrink-0 text-slate-400" />
          {!collapsed && (
            <div className="truncate">
              <span className="font-semibold block">{km.nav.publicPortal}</span>
              <span className="text-[10px] text-slate-400">ស្វែងរកពិន្ទុ</span>
            </div>
          )}
        </NavLink>
      </div>
    </aside>
  );
}
