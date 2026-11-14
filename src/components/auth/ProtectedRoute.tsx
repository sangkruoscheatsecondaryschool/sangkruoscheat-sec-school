import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { UserRole } from '@/types/database.types';

interface ProtectedRouteProps {
  children: React.ReactNode;
  allowedRoles?: UserRole[];
  requireTeacher?: boolean;
  requireHomeroomOrAdmin?: boolean;
}

export function ProtectedRoute({
  children,
  allowedRoles,
  requireTeacher,
  requireHomeroomOrAdmin,
}: ProtectedRouteProps) {
  const { profile, role, isTeacher, isHomeroomTeacher, canManageAcademics, isLoading } = useAuth();
  const location = useLocation();

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
      </div>
    );
  }

  // Not logged in -> redirect to login
  if (!profile) {
    return <Navigate to="/login" replace />;
  }

  // Class monitor restricted view: only attendance & timetable
  if (role === 'class_monitor') {
    if (location.pathname !== '/attendance' && location.pathname !== '/timetable') {
      return <Navigate to="/attendance" replace />;
    }
  }

  // Check role restriction
  if (allowedRoles && !allowedRoles.includes(role)) {
    return <Navigate to={role === 'class_monitor' ? '/attendance' : '/dashboard'} replace />;
  }

  // Check teaching privilege restriction (class monitors are allowed for attendance)
  if (
    requireTeacher &&
    !isTeacher &&
    role !== 'admin' &&
    role !== 'principal' &&
    role !== 'secretary' &&
    role !== 'assistant' &&
    role !== 'class_monitor'
  ) {
    return <Navigate to="/dashboard" replace />;
  }

  // Check homeroom teacher or academic management privilege
  if (requireHomeroomOrAdmin && !canManageAcademics && !isHomeroomTeacher) {
    return <Navigate to="/dashboard" replace />;
  }

  return <>{children}</>;
}
