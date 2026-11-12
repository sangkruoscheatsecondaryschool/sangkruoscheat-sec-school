-- ==============================================================================
-- 03_RLS_POLICIES.SQL
-- Row Level Security (RLS) Policies & Role Authorization Guards
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. SECURITY DEFINER HELPER FUNCTIONS (Avoid Infinite Recursion & Cache Results)
-- ------------------------------------------------------------------------------

-- Get role of currently authenticated user
CREATE OR REPLACE FUNCTION public.current_user_role()
RETURNS user_role AS $$
    SELECT role FROM public.profiles WHERE id = auth.uid() LIMIT 1;
$$ LANGUAGE sql STABLE SECURITY DEFINER;

-- Check if current user is Super Admin
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN AS $$
    SELECT EXISTS (
        SELECT 1 FROM public.profiles 
        WHERE id = auth.uid() AND role = 'admin'
    );
$$ LANGUAGE sql STABLE SECURITY DEFINER;

-- Check if current user is Super Admin, Principal, or Assistant
CREATE OR REPLACE FUNCTION public.is_admin_or_principal()
RETURNS BOOLEAN AS $$
    SELECT EXISTS (
        SELECT 1 FROM public.profiles 
        WHERE id = auth.uid() AND role IN ('admin', 'principal', 'assistant')
    );
$$ LANGUAGE sql STABLE SECURITY DEFINER;

-- Check if current user is active teacher or has teaching privileges
CREATE OR REPLACE FUNCTION public.is_teacher()
RETURNS BOOLEAN AS $$
    SELECT EXISTS (
        SELECT 1 FROM public.profiles 
        WHERE id = auth.uid() AND (role = 'teacher' OR is_teacher = true)
    );
$$ LANGUAGE sql STABLE SECURITY DEFINER;

-- Check if teacher is assigned to teach a specific subject in a specific class
CREATE OR REPLACE FUNCTION public.is_assigned_to_class_subject(p_class_id UUID, p_subject_id UUID)
RETURNS BOOLEAN AS $$
    SELECT EXISTS (
        SELECT 1 FROM public.teacher_assignments
        WHERE teacher_id = auth.uid()
          AND class_id = p_class_id
          AND subject_id = p_subject_id
    );
$$ LANGUAGE sql STABLE SECURITY DEFINER;

-- Check if teacher is homeroom teacher for a specific class
CREATE OR REPLACE FUNCTION public.is_homeroom_for_class(p_class_id UUID)
RETURNS BOOLEAN AS $$
    SELECT EXISTS (
        SELECT 1 FROM public.classes
        WHERE id = p_class_id AND homeroom_teacher_id = auth.uid()
    );
$$ LANGUAGE sql STABLE SECURITY DEFINER;

-- Check if teacher teaches any subject in a class
CREATE OR REPLACE FUNCTION public.is_assigned_to_class(p_class_id UUID)
RETURNS BOOLEAN AS $$
    SELECT EXISTS (
        SELECT 1 FROM public.teacher_assignments
        WHERE teacher_id = auth.uid() AND class_id = p_class_id
    ) OR public.is_homeroom_for_class(p_class_id);
$$ LANGUAGE sql STABLE SECURITY DEFINER;

-- ------------------------------------------------------------------------------
-- 2. TRIGGER TO PROTECT ROLE ESCALATION
-- Only Super Admins are allowed to change the `role` field on public.profiles
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.prevent_unauthorized_role_change()
RETURNS TRIGGER AS $$
BEGIN
    IF OLD.role IS DISTINCT FROM NEW.role THEN
        IF NOT public.is_admin() THEN
            RAISE EXCEPTION 'មានតែអ្នកគ្រប់គ្រងជាន់ខ្ពស់ (Super Admin) ប៉ុណ្ណោះដែលអាចប្តូរតួនាទីអ្នកប្រើប្រាស់បាន!'
                USING ERRCODE = '42501';
        END IF;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS trg_prevent_role_change ON public.profiles;
CREATE TRIGGER trg_prevent_role_change
    BEFORE UPDATE ON public.profiles
    FOR EACH ROW
    EXECUTE FUNCTION public.prevent_unauthorized_role_change();

-- ------------------------------------------------------------------------------
-- 3. ENABLE RLS ON ALL TABLES
-- ------------------------------------------------------------------------------
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.subjects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.subject_grade_configs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.academic_years ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.academic_terms ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.term_months ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.classes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.students ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.scores ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.attendance ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.teacher_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.periods ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.timetable_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.school_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.administrative_addresses ENABLE ROW LEVEL SECURITY;

-- ------------------------------------------------------------------------------
-- 4. POLICIES: ADMINISTRATIVE ADDRESSES
-- ------------------------------------------------------------------------------
CREATE POLICY "Public read on administrative addresses"
    ON public.administrative_addresses FOR SELECT
    USING (true);

CREATE POLICY "Admin write on administrative addresses"
    ON public.administrative_addresses FOR ALL
    TO authenticated
    USING (public.is_admin())
    WITH CHECK (public.is_admin());

-- ------------------------------------------------------------------------------
-- 5. POLICIES: PROFILES
-- ------------------------------------------------------------------------------
CREATE POLICY "Authenticated users can read all profiles"
    ON public.profiles FOR SELECT
    TO authenticated
    USING (true);

CREATE POLICY "Users can create their initial profile"
    ON public.profiles FOR INSERT
    TO authenticated
    WITH CHECK (auth.uid() = id OR public.is_admin());

CREATE POLICY "Admin and principal can update profiles"
    ON public.profiles FOR UPDATE
    TO authenticated
    USING (
        public.is_admin_or_principal() OR auth.uid() = id
    )
    WITH CHECK (
        public.is_admin_or_principal() OR auth.uid() = id
    );

CREATE POLICY "Only admin can delete profiles"
    ON public.profiles FOR DELETE
    TO authenticated
    USING (public.is_admin());

-- ------------------------------------------------------------------------------
-- 6. POLICIES: SCHOOL SETTINGS
-- ------------------------------------------------------------------------------
CREATE POLICY "Public read access to school settings"
    ON public.school_settings FOR SELECT
    USING (true);

CREATE POLICY "Admin & Principal manage school settings"
    ON public.school_settings FOR ALL
    TO authenticated
    USING (public.is_admin_or_principal())
    WITH CHECK (public.is_admin_or_principal());

-- ------------------------------------------------------------------------------
-- 7. POLICIES: ACADEMIC CALENDAR (Years, Terms, Months, Periods)
-- ------------------------------------------------------------------------------
-- Read access for all authenticated & anon (needed for lookup)
CREATE POLICY "Public read on academic years" ON public.academic_years FOR SELECT USING (true);
CREATE POLICY "Admin/Principal manage academic years" ON public.academic_years FOR ALL TO authenticated
    USING (public.is_admin_or_principal()) WITH CHECK (public.is_admin_or_principal());

CREATE POLICY "Public read on academic terms" ON public.academic_terms FOR SELECT USING (true);
CREATE POLICY "Admin/Principal manage academic terms" ON public.academic_terms FOR ALL TO authenticated
    USING (public.is_admin_or_principal()) WITH CHECK (public.is_admin_or_principal());

CREATE POLICY "Public read on term months" ON public.term_months FOR SELECT USING (true);
CREATE POLICY "Admin/Principal manage term months" ON public.term_months FOR ALL TO authenticated
    USING (public.is_admin_or_principal()) WITH CHECK (public.is_admin_or_principal());

CREATE POLICY "Public read on periods" ON public.periods FOR SELECT USING (true);
CREATE POLICY "Admin/Principal manage periods" ON public.periods FOR ALL TO authenticated
    USING (public.is_admin_or_principal()) WITH CHECK (public.is_admin_or_principal());

-- ------------------------------------------------------------------------------
-- 8. POLICIES: SUBJECTS & GRADE CONFIGS
-- ------------------------------------------------------------------------------
CREATE POLICY "Public read on subjects" ON public.subjects FOR SELECT USING (true);
CREATE POLICY "Admin/Principal manage subjects" ON public.subjects FOR ALL TO authenticated
    USING (public.is_admin_or_principal()) WITH CHECK (public.is_admin_or_principal());

CREATE POLICY "Public read on subject configs" ON public.subject_grade_configs FOR SELECT USING (true);
CREATE POLICY "Admin/Principal manage subject configs" ON public.subject_grade_configs FOR ALL TO authenticated
    USING (public.is_admin_or_principal()) WITH CHECK (public.is_admin_or_principal());

-- ------------------------------------------------------------------------------
-- 9. POLICIES: CLASSES
-- ------------------------------------------------------------------------------
CREATE POLICY "Public read on classes" ON public.classes FOR SELECT USING (true);
CREATE POLICY "Admin/Principal manage classes" ON public.classes FOR ALL TO authenticated
    USING (public.is_admin_or_principal()) WITH CHECK (public.is_admin_or_principal());

-- ------------------------------------------------------------------------------
-- 10. POLICIES: TEACHER ASSIGNMENTS
-- ------------------------------------------------------------------------------
CREATE POLICY "Authenticated read on teacher assignments"
    ON public.teacher_assignments FOR SELECT
    TO authenticated
    USING (true);

CREATE POLICY "Admin/Principal manage teacher assignments"
    ON public.teacher_assignments FOR ALL
    TO authenticated
    USING (public.is_admin_or_principal())
    WITH CHECK (public.is_admin_or_principal());

-- ------------------------------------------------------------------------------
-- 11. POLICIES: TIMETABLE ENTRIES
-- ------------------------------------------------------------------------------
CREATE POLICY "Authenticated read on timetables"
    ON public.timetable_entries FOR SELECT
    TO authenticated
    USING (true);

CREATE POLICY "Admin/Principal manage timetables"
    ON public.timetable_entries FOR ALL
    TO authenticated
    USING (public.is_admin_or_principal())
    WITH CHECK (public.is_admin_or_principal());

-- ------------------------------------------------------------------------------
-- 12. POLICIES: STUDENTS
-- ------------------------------------------------------------------------------
CREATE POLICY "View students policy"
    ON public.students FOR SELECT
    TO authenticated
    USING (
        public.is_admin_or_principal()
        OR public.current_user_role() = 'librarian'
        OR (public.is_teacher() AND class_id IS NOT NULL AND public.is_assigned_to_class(class_id))
    );

CREATE POLICY "Admin/Principal manage students"
    ON public.students FOR ALL
    TO authenticated
    USING (public.is_admin_or_principal())
    WITH CHECK (public.is_admin_or_principal());

-- ------------------------------------------------------------------------------
-- 13. POLICIES: SCORES
-- ------------------------------------------------------------------------------
CREATE POLICY "View scores policy"
    ON public.scores FOR SELECT
    TO authenticated
    USING (
        public.is_admin_or_principal()
        OR public.current_user_role() = 'librarian'
        OR EXISTS (
            SELECT 1 FROM public.students s
            WHERE s.id = scores.student_id
              AND (
                public.is_assigned_to_class_subject(s.class_id, scores.subject_id)
                OR public.is_homeroom_for_class(s.class_id)
              )
        )
    );

CREATE POLICY "Insert scores policy"
    ON public.scores FOR INSERT
    TO authenticated
    WITH CHECK (
        public.is_admin_or_principal()
        OR EXISTS (
            SELECT 1 FROM public.students s
            WHERE s.id = student_id
              AND public.is_assigned_to_class_subject(s.class_id, subject_id)
        )
    );

CREATE POLICY "Update scores policy"
    ON public.scores FOR UPDATE
    TO authenticated
    USING (
        public.is_admin_or_principal()
        OR EXISTS (
            SELECT 1 FROM public.students s
            WHERE s.id = scores.student_id
              AND public.is_assigned_to_class_subject(s.class_id, scores.subject_id)
        )
    )
    WITH CHECK (
        public.is_admin_or_principal()
        OR EXISTS (
            SELECT 1 FROM public.students s
            WHERE s.id = scores.student_id
              AND public.is_assigned_to_class_subject(s.class_id, scores.subject_id)
        )
    );

CREATE POLICY "Delete scores policy"
    ON public.scores FOR DELETE
    TO authenticated
    USING (public.is_admin_or_principal());

-- ------------------------------------------------------------------------------
-- 14. POLICIES: ATTENDANCE
-- ------------------------------------------------------------------------------
CREATE POLICY "View attendance policy"
    ON public.attendance FOR SELECT
    TO authenticated
    USING (
        public.is_admin_or_principal()
        OR public.current_user_role() = 'librarian'
        OR EXISTS (
            SELECT 1 FROM public.students s
            WHERE s.id = attendance.student_id
              AND public.is_assigned_to_class(s.class_id)
        )
    );

CREATE POLICY "Insert attendance policy"
    ON public.attendance FOR INSERT
    TO authenticated
    WITH CHECK (
        public.is_admin_or_principal()
        OR EXISTS (
            SELECT 1 FROM public.students s
            WHERE s.id = student_id
              AND (
                public.is_homeroom_for_class(s.class_id)
                OR public.is_assigned_to_class(s.class_id)
              )
        )
    );

CREATE POLICY "Update attendance policy"
    ON public.attendance FOR UPDATE
    TO authenticated
    USING (
        public.is_admin_or_principal()
        OR EXISTS (
            SELECT 1 FROM public.students s
            WHERE s.id = attendance.student_id
              AND (
                public.is_homeroom_for_class(s.class_id)
                OR public.is_assigned_to_class(s.class_id)
              )
        )
    )
    WITH CHECK (
        public.is_admin_or_principal()
        OR EXISTS (
            SELECT 1 FROM public.students s
            WHERE s.id = attendance.student_id
              AND (
                public.is_homeroom_for_class(s.class_id)
                OR public.is_assigned_to_class(s.class_id)
              )
        )
    );

CREATE POLICY "Delete attendance policy"
    ON public.attendance FOR DELETE
    TO authenticated
    USING (public.is_admin_or_principal());
