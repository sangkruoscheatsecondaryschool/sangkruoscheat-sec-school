import React, { createContext, useContext, useEffect, useState, useCallback, useMemo } from 'react';
import { supabase, isSupabaseConfigured } from '@/lib/supabase';
import { UserRole, Profile } from '@/types/database.types';
import { findMonitorByCredentials } from '@/services/classMonitorService';
import { fetchClasses, ClassItem } from '@/services/classesService';

interface AuthContextType {
  profile: Profile | null;
  role: UserRole;
  isAuthenticated: boolean;
  isTeacher: boolean;
  isHomeroomTeacher: boolean;
  homeroomClasses: ClassItem[];
  homeroomClassIds: string[];
  refreshHomeroomClasses: () => Promise<void>;
  isLoading: boolean;
  signIn: (usernameOrEmail: string, pass: string) => Promise<{ error: Error | null }>;
  signOut: () => Promise<void>;
  sendPasswordRecoveryCode: (email: string) => Promise<{ success: boolean; error?: string }>;
  verifyRecoveryCodeAndResetPassword: (email: string, code: string, newPass: string) => Promise<{ success: boolean; error?: string }>;
  updatePassword: (newPass: string) => Promise<{ success: boolean; error?: string }>;
  updateProfile: (updates: Partial<Profile>) => Promise<{ success: boolean; error?: string }>;
  isSuperAdmin: boolean;
  isPrincipalOrAssistant: boolean;
  canManageUsers: boolean;
  canManageAcademics: boolean;
  canEnterScores: boolean;
  isClassMonitor: boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const NOT_CONFIGURED_MSG = 'ប្រព័ន្ធមិនទាន់ត្រូវបានកំណត់រចនាសម្ព័ន្ធ! សូមទាក់ទងអ្នកគ្រប់គ្រង';

const normalizeStudentGender = (g?: string | null): string | undefined => {
  const val = (g || '').trim();
  if (!val) return undefined;
  if (val === 'ស្រី' || val.toUpperCase() === 'F' || val.toLowerCase() === 'female') return 'ស្រី';
  if (val === 'ប្រុស' || val.toUpperCase() === 'M' || val.toLowerCase() === 'male') return 'ប្រុស';
  return val;
};

async function enrichMonitorProfile(base: Profile): Promise<Profile> {
  if (!base.student_id || !isSupabaseConfigured) return base;
  try {
    const { data } = await supabase
      .from('students')
      .select('name_kh, name_en, gender, contact_number')
      .eq('id', base.student_id)
      .maybeSingle();
    if (!data) return base;
    return {
      ...base,
      full_name_kh: data.name_kh || base.full_name_kh,
      full_name_en: base.full_name_en || data.name_en || '',
      gender: normalizeStudentGender(data.gender) || base.gender,
      phone: base.phone || data.contact_number || '',
    };
  } catch {
    return base;
  }
}

/**
 * Real authentication powered by Supabase Auth.
 * The session itself is persisted by the Supabase SDK, so a page refresh keeps the user signed in.
 * The staff `profiles` row (role, name...) is always loaded from the database.
 */
export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [homeroomClasses, setHomeroomClasses] = useState<ClassItem[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(isSupabaseConfigured);

  const refreshHomeroomClasses = useCallback(async (targetProfile?: Profile | null) => {
    const activeProfile = targetProfile !== undefined ? targetProfile : profile;
    if (!activeProfile || activeProfile.role === 'class_monitor') {
      setHomeroomClasses([]);
      return;
    }
    try {
      const allClasses = await fetchClasses();
      const fullName = (activeProfile.full_name_kh || '').trim();
      const matched = allClasses.filter(
        (c) =>
          c.homeroom_teacher_id === activeProfile.id ||
          (fullName && c.homeroom && c.homeroom.trim() === fullName)
      );
      setHomeroomClasses(matched);
    } catch {
      setHomeroomClasses([]);
    }
  }, [profile]);

  useEffect(() => {
    if (profile && profile.role !== 'class_monitor') {
      refreshHomeroomClasses(profile);
    } else {
      setHomeroomClasses([]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile?.id, profile?.role, profile?.full_name_kh]);

  const loadProfile = useCallback(async (userId: string): Promise<Profile | null> => {
    const { data, error } = await supabase.from('profiles').select('*').eq('id', userId).maybeSingle();
    if (error) {
      console.error('Failed to load profile:', error.message);
      return null;
    }
    return (data as Profile) ?? null;
  }, []);

  useEffect(() => {
    // Restore monitor session if present
    const savedMonitorSession = localStorage.getItem('school_monitor_session');
    if (savedMonitorSession) {
      try {
        const parsed = JSON.parse(savedMonitorSession);
        if (parsed && parsed.role === 'class_monitor') {
          setProfile(parsed);
          setIsLoading(false);
          // Refresh student fields (e.g., gender, English name, phone) in background
          enrichMonitorProfile(parsed).then((enriched) => {
            localStorage.setItem('school_monitor_session', JSON.stringify(enriched));
            setProfile(enriched);
          });
          return;
        }
      } catch (_) {}
    }

    if (!isSupabaseConfigured) return;
    let active = true;

    (async () => {
      try {
        const { data: { session } } = await supabase.auth.getSession();
        if (session?.user) {
          const p = await loadProfile(session.user.id);
          if (active) setProfile(p);
        }
      } finally {
        if (active) setIsLoading(false);
      }
    })();

    const { data: authListener } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_OUT') {
        setProfile(null);
      } else if (event === 'TOKEN_REFRESHED' || event === 'USER_UPDATED') {
        if (session?.user) {
          // Deferred: never await Supabase calls inside this callback
          setTimeout(() => {
            loadProfile(session.user.id).then((p) => active && p && setProfile(p));
          }, 0);
        }
      }
    });

    return () => {
      active = false;
      authListener?.subscription.unsubscribe();
    };
  }, [loadProfile]);

  // Login with username or email + password
  const signIn = async (usernameOrEmail: string, pass: string) => {
    // 1. Check if user is a class monitor
    try {
      const monitor = await findMonitorByCredentials(usernameOrEmail, pass);
      if (monitor) {
        const baseMonitorProfile: Profile = {
          id: `monitor-${monitor.classId}`,
          full_name_kh: monitor.studentNameKh,
          username: monitor.username,
          email: `${monitor.username}@school.local`,
          role: 'class_monitor' as UserRole,
          is_teacher: false,
          class_id: monitor.classId,
          student_id: monitor.studentId,
          created_at: monitor.createdAt,
          updated_at: monitor.updatedAt,
        };
        const monitorProfile = await enrichMonitorProfile(baseMonitorProfile);
        localStorage.setItem('school_monitor_session', JSON.stringify(monitorProfile));
        setProfile(monitorProfile);

        // Try background Supabase signin if matching auth account exists
        try {
          await supabase.auth.signInWithPassword({
            email: `${monitor.username}@school.local`,
            password: pass,
          });
        } catch (_) {}

        return { error: null };
      }
    } catch (e) {
      console.warn('Monitor credential check error:', e);
    }

    if (!isSupabaseConfigured) return { error: new Error(NOT_CONFIGURED_MSG) };

    const identifier = usernameOrEmail.trim();
    let email = identifier.toLowerCase();

    if (!identifier.includes('@')) {
      const { data: resolved } = await supabase.rpc('get_login_email', { p_username: identifier });
      if (!resolved) {
        return { error: new Error('ឈ្មោះប្រើប្រាស់ ឬពាក្យសម្ងាត់មិនត្រឹមត្រូវ! សូមព្យាយាមម្តងទៀត។') };
      }
      email = String(resolved).toLowerCase();
    }

    const { data, error } = await supabase.auth.signInWithPassword({ email, password: pass });
    if (error || !data.user) {
      return { error: new Error('ឈ្មោះប្រើប្រាស់ ឬពាក្យសម្ងាត់មិនត្រឹមត្រូវ! សូមព្យាយាមម្តងទៀត។') };
    }

    const p = await loadProfile(data.user.id);
    if (!p) {
      await supabase.auth.signOut();
      return { error: new Error('គណនីនេះមិនទាន់មានសិទ្ធិប្រើប្រាស់ប្រព័ន្ធ! សូមទាក់ទង Super Admin។') };
    }
    setProfile(p);
    return { error: null };
  };

  const signOut = async () => {
    localStorage.removeItem('school_monitor_session');
    if (isSupabaseConfigured) {
      try {
        await supabase.auth.signOut();
      } catch (_) {}
    }
    setProfile(null);
  };

  // Forgot password: Supabase emails a recovery code/link
  const sendPasswordRecoveryCode = async (email: string) => {
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail) {
      return { success: false, error: 'សូមបញ្ចូលអាសយដ្ឋានអ៊ីមែលរបស់អ្នក!' };
    }
    if (!isSupabaseConfigured) return { success: false, error: NOT_CONFIGURED_MSG };

    const redirectTo = `${window.location.origin}/login`;
    const { error } = await supabase.auth.resetPasswordForEmail(cleanEmail, { redirectTo });
    return error ? { success: false, error: error.message } : { success: true };
  };

  // Verify emailed code and set a new password
  const verifyRecoveryCodeAndResetPassword = async (email: string, code: string, newPass: string) => {
    if (!code || !newPass) {
      return { success: false, error: 'សូមបញ្ចូលកូដផ្ទៀងផ្ទាត់ និងពាក្យសម្ងាត់ថ្មី!' };
    }
    if (!isSupabaseConfigured) return { success: false, error: NOT_CONFIGURED_MSG };

    const { error: verifyError } = await supabase.auth.verifyOtp({
      email: email.trim().toLowerCase(),
      token: code.trim(),
      type: 'recovery',
    });
    if (verifyError) {
      return { success: false, error: 'កូដផ្ទៀងផ្ទាត់មិនត្រឹមត្រូវ ឬហួសសុពលភាព!' };
    }

    const { error: updateError } = await supabase.auth.updateUser({ password: newPass });
    if (updateError) return { success: false, error: updateError.message };

    await supabase.auth.signOut();
    return { success: true };
  };

  // Change password while logged in
  const updatePassword = async (newPass: string) => {
    if (!newPass || newPass.length < 6) {
      return { success: false, error: 'ពាក្យសម្ងាត់ថ្មីត្រូវមានយ៉ាងតិច ៦ តួអក្សរ!' };
    }
    const { error } = await supabase.auth.updateUser({ password: newPass });
    return error ? { success: false, error: error.message } : { success: true };
  };

  // Update own profile information
  const updateProfile = async (updates: Partial<Profile>) => {
    if (!profile) return { success: false, error: 'រកមិនឃើញគណនី!' };

    if (profile.role === 'class_monitor' && profile.id.startsWith('monitor-')) {
      const nextProfile: Profile = {
        ...profile,
        ...updates,
        updated_at: new Date().toISOString(),
      };
      if (profile.student_id && isSupabaseConfigured) {
        try {
          await supabase
            .from('students')
            .update({
              name_kh: updates.full_name_kh ?? profile.full_name_kh,
              name_en: updates.full_name_en ?? profile.full_name_en ?? null,
              gender: updates.gender ?? profile.gender,
              contact_number: updates.phone ?? profile.phone ?? null,
            })
            .eq('id', profile.student_id);
        } catch (_) {}
      }
      localStorage.setItem('school_monitor_session', JSON.stringify(nextProfile));
      setProfile(nextProfile);
      return { success: true };
    }

    const { error } = await supabase.from('profiles').update(updates).eq('id', profile.id);
    if (error) return { success: false, error: error.message };

    setProfile({ ...profile, ...updates, updated_at: new Date().toISOString() });
    return { success: true };
  };

  const isAuthenticated = Boolean(profile);
  const role: UserRole = profile?.role || 'teacher';
  const isTeacher = Boolean(profile?.is_teacher || role === 'teacher');
  const isClassMonitor = role === 'class_monitor';
  const homeroomClassIds = useMemo(() => homeroomClasses.map((c) => c.id), [homeroomClasses]);
  const isHomeroomTeacher = !isClassMonitor && homeroomClasses.length > 0;
  const isSuperAdmin = role === 'admin';
  const isPrincipalOrAssistant = role === 'principal' || role === 'secretary' || role === 'assistant';
  const canManageUsers = isSuperAdmin;
  const canManageAcademics = isSuperAdmin || isPrincipalOrAssistant;
  const canEnterScores = isSuperAdmin || isPrincipalOrAssistant || isTeacher;

  return (
    <AuthContext.Provider
      value={{
        profile,
        role,
        isAuthenticated,
        isTeacher,
        isHomeroomTeacher,
        homeroomClasses,
        homeroomClassIds,
        refreshHomeroomClasses: () => refreshHomeroomClasses(),
        isLoading,
        signIn,
        signOut,
        sendPasswordRecoveryCode,
        verifyRecoveryCodeAndResetPassword,
        updatePassword,
        updateProfile,
        isSuperAdmin,
        isPrincipalOrAssistant,
        canManageUsers,
        canManageAcademics,
        canEnterScores,
        isClassMonitor,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
