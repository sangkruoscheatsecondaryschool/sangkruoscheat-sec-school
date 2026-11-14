import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider, useAuth } from '@/contexts/AuthContext';
import { AppLayout } from '@/components/layout/AppLayout';
import { PublicLayout } from '@/components/layout/PublicLayout';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';

// Pages
import { LoginPage } from '@/pages/LoginPage';
import { DashboardPage } from '@/pages/DashboardPage';
import { PublicPortalPage } from '@/pages/PublicPortalPage';
import { PublicGalleryPage } from '@/pages/PublicGalleryPage';
import { StudentsPage } from '@/pages/StudentsPage';
import { TeachersPage } from '@/pages/TeachersPage';
import { TeacherAssignmentsPage } from '@/pages/TeacherAssignmentsPage';
import { ClassesPage } from '@/pages/ClassesPage';
import { CalendarPage } from '@/pages/CalendarPage';
import { SubjectsPage } from '@/pages/SubjectsPage';
import { ScoreEntryPage } from '@/pages/ScoreEntryPage';
import { AttendancePage } from '@/pages/AttendancePage';
import { TimetablePage } from '@/pages/TimetablePage';
import { CleaningRosterPage } from '@/pages/CleaningRosterPage';
import { ReportsPage } from '@/pages/ReportsPage';
import { StatisticsPage } from '@/pages/StatisticsPage';
import { UsersPage } from '@/pages/UsersPage';
import { SettingsPage } from '@/pages/SettingsPage';
import { PwaInstallPrompt } from '@/components/common/PwaInstallPrompt';

// Configure TanStack Query Client for high-speed SPA caching
const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 1000 * 60 * 5, // 5 minutes cache
      refetchOnWindowFocus: false,
    },
  },
});

/**
 * Root Index Redirect:
 * - If user is already authenticated (logged-in staff): sends directly to /dashboard
 * - If guest/visitor/student: sends to /public landing page
 */
function RootIndexRedirect() {
  const { profile, isLoading } = useAuth();

  // If Supabase redirected back with a recovery hash or query, go straight to /login
  const hash = typeof window !== 'undefined' ? window.location.hash || '' : '';
  const search = typeof window !== 'undefined' ? window.location.search || '' : '';
  if (hash.includes('type=recovery') || search.includes('type=recovery')) {
    return <Navigate to={`/login${hash || search}`} replace />;
  }

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
      </div>
    );
  }

  if (profile) {
    return <Navigate to="/dashboard" replace />;
  }

  return <Navigate to="/public" replace />;
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            {/* 0. Default Root Redirect: Authenticated -> /dashboard, Guest -> /public */}
            <Route path="/" element={<RootIndexRedirect />} />

            {/* 1. Login Page (standalone, no layout) */}
            <Route path="/login" element={<LoginPage />} />

            {/* 2. Public Portal (No login required, gallery + student search) */}
            <Route path="/public" element={<PublicLayout />}>
              <Route index element={<PublicPortalPage />} />
              <Route path="gallery" element={<PublicGalleryPage />} />
              <Route path="gallery/:category" element={<PublicGalleryPage />} />
            </Route>

            {/* 3. Authenticated Staff & Admin Portal (Requires login) */}
            <Route
              element={
                <ProtectedRoute>
                  <AppLayout />
                </ProtectedRoute>
              }
            >
              <Route path="/dashboard" element={<DashboardPage />} />
              <Route
                path="/students"
                element={
                  <ProtectedRoute requireHomeroomOrAdmin>
                    <StudentsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/cleaning-roster"
                element={
                  <ProtectedRoute requireHomeroomOrAdmin>
                    <CleaningRosterPage />
                  </ProtectedRoute>
                }
              />
              <Route path="/timetable" element={<TimetablePage />} />
              <Route
                path="/reports"
                element={
                  <ProtectedRoute requireHomeroomOrAdmin>
                    <ReportsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/statistics"
                element={
                  <ProtectedRoute requireHomeroomOrAdmin>
                    <StatisticsPage />
                  </ProtectedRoute>
                }
              />

              {/* Teaching privilege protected routes */}
              <Route
                path="/scores"
                element={
                  <ProtectedRoute requireTeacher>
                    <ScoreEntryPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/attendance"
                element={
                  <ProtectedRoute requireTeacher>
                    <AttendancePage />
                  </ProtectedRoute>
                }
              />

              {/* Admin / Principal management routes */}
              <Route
                path="/teachers"
                element={
                  <ProtectedRoute allowedRoles={['admin', 'principal', 'secretary', 'assistant']}>
                    <TeachersPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/assignments"
                element={
                  <ProtectedRoute allowedRoles={['admin', 'principal', 'secretary', 'assistant']}>
                    <TeacherAssignmentsPage />
                  </ProtectedRoute>
                }
              />
              <Route path="/teacher-assignments" element={<Navigate to="/assignments" replace />} />
              <Route
                path="/classes"
                element={
                  <ProtectedRoute allowedRoles={['admin', 'principal', 'secretary', 'assistant']}>
                    <ClassesPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/calendar"
                element={
                  <ProtectedRoute allowedRoles={['admin', 'principal', 'secretary', 'assistant']}>
                    <CalendarPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/subjects"
                element={
                  <ProtectedRoute allowedRoles={['admin', 'principal', 'secretary', 'assistant']}>
                    <SubjectsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/settings"
                element={
                  <ProtectedRoute allowedRoles={['admin', 'principal', 'secretary', 'assistant']}>
                    <SettingsPage />
                  </ProtectedRoute>
                }
              />

              {/* Super Admin ONLY route */}
              <Route
                path="/users"
                element={
                  <ProtectedRoute allowedRoles={['admin']}>
                    <UsersPage />
                  </ProtectedRoute>
                }
              />
            </Route>

            {/* Fallback */}
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
          <PwaInstallPrompt />
        </BrowserRouter>
      </AuthProvider>
    </QueryClientProvider>
  );
}
