-- ==============================================================================
-- CAMBODIAN SCHOOL MANAGEMENT SYSTEM - FULL DATABASE SCHEMA & RPCS
-- Target: PostgreSQL 14+ / Supabase
-- Modules:
--   1. Extensions, Types, Enums & Tables
--   2. Address Hierarchy & resolve_address() Logic
--   3. Row Level Security (RLS) & Role Checks
--   4. Scoring Formulas, Ranking RPCs & Public Lookup
--   5. Seed Data (Provinces, Subjects, Academic Calendar)
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- EXTENSIONS
-- ------------------------------------------------------------------------------
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ------------------------------------------------------------------------------
-- ENUMS
-- ------------------------------------------------------------------------------
DO $$ BEGIN
    CREATE TYPE user_role AS ENUM ('admin', 'principal', 'assistant', 'teacher', 'librarian');
EXCEPTION
    WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    CREATE TYPE student_status AS ENUM ('active', 'dropped', 'graduated');
EXCEPTION
    WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    CREATE TYPE score_type_enum AS ENUM ('monthly', 'semester_exam');
EXCEPTION
    WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    CREATE TYPE attendance_status AS ENUM ('present', 'absent_permission', 'absent_no_permission');
EXCEPTION
    WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    CREATE TYPE session_type_enum AS ENUM ('morning', 'afternoon');
EXCEPTION
    WHEN duplicate_object THEN NULL;
END $$;

-- ------------------------------------------------------------------------------
-- 1. SUBJECTS TABLE
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.subjects (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    subject_name TEXT NOT NULL,
    code TEXT NOT NULL UNIQUE,
    display_order INT NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- ------------------------------------------------------------------------------
-- 2. PROFILES TABLE
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.profiles (
    id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    full_name_kh TEXT NOT NULL,
    full_name_en TEXT,
    role user_role NOT NULL DEFAULT 'teacher',
    is_teacher BOOLEAN NOT NULL DEFAULT false,
    gender TEXT CHECK (gender IN ('male', 'female', 'M', 'F', 'ប្រុស', 'ស្រី')),
    dob DATE,
    phone TEXT,
    address_code VARCHAR(8),
    joined_date DATE DEFAULT CURRENT_DATE,
    specialist_1_subject_id UUID REFERENCES public.subjects(id) ON DELETE SET NULL,
    specialist_2_subject_id UUID REFERENCES public.subjects(id) ON DELETE SET NULL,
    framework_code TEXT,       -- ក្របខណ្ឌ
    rank_level TEXT,           -- ឋានន្តរស័ក្ដិ
    salary_grade TEXT,         -- ថ្នាក់/កម្រិតប្រាក់បៀវត្ស
    avatar_url TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- ------------------------------------------------------------------------------
-- 3. ACADEMIC YEARS & TERMS
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.academic_years (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    year_name TEXT NOT NULL UNIQUE,
    is_current BOOLEAN NOT NULL DEFAULT false,
    start_date DATE,
    end_date DATE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE OR REPLACE FUNCTION public.ensure_single_current_academic_year()
RETURNS TRIGGER AS $$
BEGIN
    IF NEW.is_current = true THEN
        UPDATE public.academic_years
        SET is_current = false
        WHERE id <> NEW.id AND is_current = true;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_single_current_academic_year ON public.academic_years;
CREATE TRIGGER trg_single_current_academic_year
    BEFORE INSERT OR UPDATE OF is_current ON public.academic_years
    FOR EACH ROW
    WHEN (NEW.is_current = true)
    EXECUTE FUNCTION public.ensure_single_current_academic_year();

CREATE TABLE IF NOT EXISTS public.academic_terms (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    academic_year_id UUID NOT NULL REFERENCES public.academic_years(id) ON DELETE CASCADE,
    term_number INT NOT NULL CHECK (term_number IN (1, 2)),
    term_name_kh TEXT NOT NULL,
    start_date DATE,
    end_date DATE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    CONSTRAINT uq_year_term UNIQUE (academic_year_id, term_number)
);

CREATE TABLE IF NOT EXISTS public.term_months (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    academic_term_id UUID NOT NULL REFERENCES public.academic_terms(id) ON DELETE CASCADE,
    month_number INT NOT NULL,
    month_name_kh TEXT NOT NULL,
    is_semester_exam BOOLEAN NOT NULL DEFAULT false,
    display_order INT NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    CONSTRAINT uq_term_month UNIQUE (academic_term_id, month_number)
);

-- ------------------------------------------------------------------------------
-- 4. CLASSES TABLE
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.classes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    class_name TEXT NOT NULL,
    academic_year_id UUID NOT NULL REFERENCES public.academic_years(id) ON DELETE CASCADE,
    grade_level INT NOT NULL CHECK (grade_level >= 1 AND grade_level <= 12),
    homeroom_teacher_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    room_number TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    CONSTRAINT uq_class_year UNIQUE (class_name, academic_year_id)
);

-- ------------------------------------------------------------------------------
-- 5. STUDENTS TABLE
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.students (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    student_code TEXT NOT NULL UNIQUE,
    name_kh TEXT NOT NULL,
    name_en TEXT,
    gender TEXT NOT NULL CHECK (gender IN ('male', 'female', 'M', 'F', 'ប្រុស', 'ស្រី')),
    dob DATE NOT NULL,
    class_id UUID REFERENCES public.classes(id) ON DELETE SET NULL,
    status student_status NOT NULL DEFAULT 'active',
    contact_number TEXT,
    mother_name TEXT,
    father_name TEXT,
    guardian_name TEXT,
    place_of_birth_code VARCHAR(8),
    current_address_code VARCHAR(8),
    photo_url TEXT,
    note TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_students_class_id ON public.students(class_id);
CREATE INDEX IF NOT EXISTS idx_students_student_code ON public.students(student_code);
CREATE INDEX IF NOT EXISTS idx_students_dob ON public.students(dob);
CREATE INDEX IF NOT EXISTS idx_students_status ON public.students(status);

-- ------------------------------------------------------------------------------
-- 6. SUBJECT GRADE CONFIGS
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.subject_grade_configs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    subject_id UUID NOT NULL REFERENCES public.subjects(id) ON DELETE CASCADE,
    grade_level INT NOT NULL CHECK (grade_level >= 1 AND grade_level <= 12),
    max_score NUMERIC(5, 2) NOT NULL DEFAULT 100 CHECK (max_score > 0),
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    CONSTRAINT uq_subject_grade UNIQUE (subject_id, grade_level)
);

-- ------------------------------------------------------------------------------
-- 7. SCORES TABLE
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.scores (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    student_id UUID NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
    subject_id UUID NOT NULL REFERENCES public.subjects(id) ON DELETE CASCADE,
    term_month_id UUID NOT NULL REFERENCES public.term_months(id) ON DELETE CASCADE,
    score_value NUMERIC(5, 2) NOT NULL CHECK (score_value >= 0),
    score_type score_type_enum NOT NULL DEFAULT 'monthly',
    created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    CONSTRAINT uq_student_subject_month UNIQUE (student_id, subject_id, term_month_id)
);

CREATE INDEX IF NOT EXISTS idx_scores_student ON public.scores(student_id);
CREATE INDEX IF NOT EXISTS idx_scores_subject ON public.scores(subject_id);
CREATE INDEX IF NOT EXISTS idx_scores_term_month ON public.scores(term_month_id);

-- ------------------------------------------------------------------------------
-- 8. ATTENDANCE TABLE
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.attendance (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    student_id UUID NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
    date DATE NOT NULL,
    status attendance_status NOT NULL DEFAULT 'present',
    created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    CONSTRAINT uq_student_date UNIQUE (student_id, date)
);

CREATE INDEX IF NOT EXISTS idx_attendance_student_date ON public.attendance(student_id, date);

-- ------------------------------------------------------------------------------
-- 9. TEACHER ASSIGNMENTS TABLE
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.teacher_assignments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    teacher_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    class_id UUID NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
    subject_id UUID NOT NULL REFERENCES public.subjects(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    CONSTRAINT uq_teacher_class_subject UNIQUE (teacher_id, class_id, subject_id)
);

CREATE INDEX IF NOT EXISTS idx_teacher_assignments_teacher ON public.teacher_assignments(teacher_id);
CREATE INDEX IF NOT EXISTS idx_teacher_assignments_class ON public.teacher_assignments(class_id);

-- ------------------------------------------------------------------------------
-- 10. PERIODS TABLE
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.periods (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    academic_year_id UUID NOT NULL REFERENCES public.academic_years(id) ON DELETE CASCADE,
    period_number INT NOT NULL,
    start_time TIME NOT NULL,
    end_time TIME NOT NULL,
    label TEXT,
    session_type session_type_enum NOT NULL DEFAULT 'morning',
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    CONSTRAINT uq_year_period UNIQUE (academic_year_id, session_type, period_number)
);

-- ------------------------------------------------------------------------------
-- 11. TIMETABLE ENTRIES TABLE & CONFLICT DETECTION
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.timetable_entries (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    academic_year_id UUID NOT NULL REFERENCES public.academic_years(id) ON DELETE CASCADE,
    class_id UUID NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
    day_of_week INT NOT NULL CHECK (day_of_week BETWEEN 1 AND 6),
    period_id UUID NOT NULL REFERENCES public.periods(id) ON DELETE CASCADE,
    subject_id UUID NOT NULL REFERENCES public.subjects(id) ON DELETE CASCADE,
    teacher_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    CONSTRAINT uq_class_day_period UNIQUE (class_id, day_of_week, period_id)
);

CREATE INDEX IF NOT EXISTS idx_timetable_teacher_slot 
    ON public.timetable_entries(teacher_id, day_of_week, period_id);

CREATE OR REPLACE FUNCTION public.check_teacher_timetable_conflict()
RETURNS TRIGGER AS $$
DECLARE
    v_conflict_class TEXT;
BEGIN
    SELECT c.class_name INTO v_conflict_class
    FROM public.timetable_entries te
    JOIN public.classes c ON c.id = te.class_id
    WHERE te.teacher_id = NEW.teacher_id
      AND te.day_of_week = NEW.day_of_week
      AND te.period_id = NEW.period_id
      AND te.academic_year_id = NEW.academic_year_id
      AND te.id <> COALESCE(NEW.id, '00000000-0000-0000-0000-000000000000'::uuid)
    LIMIT 1;

    IF v_conflict_class IS NOT NULL THEN
        RAISE EXCEPTION 'លោកគ្រូ/អ្នកគ្រូ មានម៉ោងបង្រៀនរួចហើយនៅថ្នាក់ % ក្នុងម៉ោងនេះ!', v_conflict_class
            USING ERRCODE = '23505';
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_check_teacher_conflict ON public.timetable_entries;
CREATE TRIGGER trg_check_teacher_conflict
    BEFORE INSERT OR UPDATE ON public.timetable_entries
    FOR EACH ROW
    EXECUTE FUNCTION public.check_teacher_timetable_conflict();

-- ------------------------------------------------------------------------------
-- 12. SCHOOL SETTINGS TABLE
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.school_settings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    school_name_kh TEXT NOT NULL DEFAULT 'វិទ្យាល័យសម្តេចតេជោ',
    school_name_en TEXT,
    school_code TEXT,
    ministry_line_kh TEXT NOT NULL DEFAULT 'ក្រសួងអប់រំ យុវជន និងកីឡា',
    department_line_kh TEXT NOT NULL DEFAULT 'មន្ទីរអប់រំ យុវជន និងកីឡា រាជធានីភ្នំពេញ',
    district_line_kh TEXT NOT NULL DEFAULT 'ការិយាល័យអប់រំ យុវជន និងកីឡា ខណ្ឌដូនពេញ',
    address_code VARCHAR(8),
    principal_name_kh TEXT,
    motto_kh TEXT NOT NULL DEFAULT 'ជាតិ សាសនា ព្រះមហាក្សត្រ',
    logo_url TEXT,
    phone_contact TEXT,
    email_contact TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- Updated_at Trigger Handler
CREATE OR REPLACE FUNCTION public.handle_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = timezone('utc'::text, now());
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS set_profiles_updated_at ON public.profiles;
CREATE TRIGGER set_profiles_updated_at BEFORE UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

DROP TRIGGER IF EXISTS set_classes_updated_at ON public.classes;
CREATE TRIGGER set_classes_updated_at BEFORE UPDATE ON public.classes FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

DROP TRIGGER IF EXISTS set_students_updated_at ON public.students;
CREATE TRIGGER set_students_updated_at BEFORE UPDATE ON public.students FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

DROP TRIGGER IF EXISTS set_scores_updated_at ON public.scores;
CREATE TRIGGER set_scores_updated_at BEFORE UPDATE ON public.scores FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

DROP TRIGGER IF EXISTS set_school_settings_updated_at ON public.school_settings;
CREATE TRIGGER set_school_settings_updated_at BEFORE UPDATE ON public.school_settings FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- ------------------------------------------------------------------------------
-- 13. ADMINISTRATIVE ADDRESSES & RESOLVE FUNCTIONS
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.administrative_addresses (
    code VARCHAR(8) PRIMARY KEY,
    name_kh TEXT NOT NULL,
    name_en TEXT,
    type TEXT NOT NULL CHECK (type IN ('province', 'district', 'commune', 'village')),
    parent_code VARCHAR(8),
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_administrative_parent ON public.administrative_addresses(parent_code);
CREATE INDEX IF NOT EXISTS idx_administrative_type ON public.administrative_addresses(type);

CREATE OR REPLACE FUNCTION public.resolve_address(p_code TEXT)
RETURNS TEXT AS $$
DECLARE
    v_clean_code TEXT;
    v_len INT;
    v_province_code TEXT;
    v_district_code TEXT;
    v_commune_code TEXT;
    v_village_code TEXT;
    v_province_name TEXT;
    v_district_name TEXT;
    v_commune_name TEXT;
    v_village_name TEXT;
    v_result TEXT := '';
BEGIN
    IF p_code IS NULL OR TRIM(p_code) = '' THEN
        RETURN '';
    END IF;

    v_clean_code := TRIM(p_code);
    v_len := LENGTH(v_clean_code);

    IF v_len >= 2 THEN
        v_province_code := SUBSTRING(v_clean_code FROM 1 FOR 2);
        SELECT name_kh INTO v_province_name FROM public.administrative_addresses WHERE code = v_province_code;
    END IF;

    IF v_len >= 4 THEN
        v_district_code := SUBSTRING(v_clean_code FROM 1 FOR 4);
        SELECT name_kh INTO v_district_name FROM public.administrative_addresses WHERE code = v_district_code;
    END IF;

    IF v_len >= 6 THEN
        v_commune_code := SUBSTRING(v_clean_code FROM 1 FOR 6);
        SELECT name_kh INTO v_commune_name FROM public.administrative_addresses WHERE code = v_commune_code;
    END IF;

    IF v_len >= 8 THEN
        v_village_code := SUBSTRING(v_clean_code FROM 1 FOR 8);
        SELECT name_kh INTO v_village_name FROM public.administrative_addresses WHERE code = v_village_code;
    END IF;

    IF v_village_name IS NOT NULL AND v_village_name <> '' THEN
        v_result := v_village_name;
    END IF;

    IF v_commune_name IS NOT NULL AND v_commune_name <> '' THEN
        IF v_result <> '' THEN
            v_result := v_result || ', ' || v_commune_name;
        ELSE
            v_result := v_commune_name;
        END IF;
    END IF;

    IF v_district_name IS NOT NULL AND v_district_name <> '' THEN
        IF v_result <> '' THEN
            v_result := v_result || ', ' || v_district_name;
        ELSE
            v_result := v_district_name;
        END IF;
    END IF;

    IF v_province_name IS NOT NULL AND v_province_name <> '' THEN
        IF v_result <> '' THEN
            v_result := v_result || ', ' || v_province_name;
        ELSE
            v_result := v_province_name;
        END IF;
    END IF;

    IF v_result = '' THEN
        RETURN v_clean_code;
    END IF;

    RETURN v_result;
END;
$$ LANGUAGE plpgsql STABLE;

CREATE OR REPLACE FUNCTION public.resolve_address_details(p_code TEXT)
RETURNS JSONB AS $$
DECLARE
    v_clean_code TEXT;
    v_len INT;
    v_province RECORD;
    v_district RECORD;
    v_commune RECORD;
    v_village RECORD;
BEGIN
    IF p_code IS NULL OR TRIM(p_code) = '' THEN
        RETURN '{}'::jsonb;
    END IF;

    v_clean_code := TRIM(p_code);
    v_len := LENGTH(v_clean_code);

    IF v_len >= 2 THEN
        SELECT code, name_kh, name_en INTO v_province 
        FROM public.administrative_addresses 
        WHERE code = SUBSTRING(v_clean_code FROM 1 FOR 2);
    END IF;

    IF v_len >= 4 THEN
        SELECT code, name_kh, name_en INTO v_district 
        FROM public.administrative_addresses 
        WHERE code = SUBSTRING(v_clean_code FROM 1 FOR 4);
    END IF;

    IF v_len >= 6 THEN
        SELECT code, name_kh, name_en INTO v_commune 
        FROM public.administrative_addresses 
        WHERE code = SUBSTRING(v_clean_code FROM 1 FOR 6);
    END IF;

    IF v_len >= 8 THEN
        SELECT code, name_kh, name_en INTO v_village 
        FROM public.administrative_addresses 
        WHERE code = SUBSTRING(v_clean_code FROM 1 FOR 8);
    END IF;

    RETURN jsonb_build_object(
        'code', v_clean_code,
        'full_name_kh', public.resolve_address(v_clean_code),
        'province', CASE WHEN v_province.code IS NOT NULL THEN jsonb_build_object('code', v_province.code, 'name_kh', v_province.name_kh, 'name_en', v_province.name_en) ELSE NULL END,
        'district', CASE WHEN v_district.code IS NOT NULL THEN jsonb_build_object('code', v_district.code, 'name_kh', v_district.name_kh, 'name_en', v_district.name_en) ELSE NULL END,
        'commune', CASE WHEN v_commune.code IS NOT NULL THEN jsonb_build_object('code', v_commune.code, 'name_kh', v_commune.name_kh, 'name_en', v_commune.name_en) ELSE NULL END,
        'village', CASE WHEN v_village.code IS NOT NULL THEN jsonb_build_object('code', v_village.code, 'name_kh', v_village.name_kh, 'name_en', v_village.name_en) ELSE NULL END
    );
END;
$$ LANGUAGE plpgsql STABLE;

CREATE OR REPLACE FUNCTION public.get_administrative_children(p_parent_code TEXT DEFAULT NULL)
RETURNS TABLE (
    code VARCHAR(8),
    name_kh TEXT,
    name_en TEXT,
    type TEXT,
    parent_code VARCHAR(8)
) AS $$
BEGIN
    IF p_parent_code IS NULL OR p_parent_code = '' THEN
        RETURN QUERY
        SELECT a.code, a.name_kh, a.name_en, a.type, a.parent_code
        FROM public.administrative_addresses a
        WHERE a.type = 'province'
        ORDER BY a.name_kh ASC;
    ELSE
        RETURN QUERY
        SELECT a.code, a.name_kh, a.name_en, a.type, a.parent_code
        FROM public.administrative_addresses a
        WHERE a.parent_code = p_parent_code
        ORDER BY a.name_kh ASC;
    END IF;
END;
$$ LANGUAGE plpgsql STABLE SECURITY DEFINER;

-- ------------------------------------------------------------------------------
-- 14. ROW LEVEL SECURITY (RLS) & HELPER FUNCTIONS
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.current_user_role()
RETURNS user_role AS $$
    SELECT role FROM public.profiles WHERE id = auth.uid() LIMIT 1;
$$ LANGUAGE sql STABLE SECURITY DEFINER;

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN AS $$
    SELECT EXISTS (
        SELECT 1 FROM public.profiles 
        WHERE id = auth.uid() AND role = 'admin'
    );
$$ LANGUAGE sql STABLE SECURITY DEFINER;

CREATE OR REPLACE FUNCTION public.is_admin_or_principal()
RETURNS BOOLEAN AS $$
    SELECT EXISTS (
        SELECT 1 FROM public.profiles 
        WHERE id = auth.uid() AND role IN ('admin', 'principal', 'assistant')
    );
$$ LANGUAGE sql STABLE SECURITY DEFINER;

CREATE OR REPLACE FUNCTION public.is_teacher()
RETURNS BOOLEAN AS $$
    SELECT EXISTS (
        SELECT 1 FROM public.profiles 
        WHERE id = auth.uid() AND (role = 'teacher' OR is_teacher = true)
    );
$$ LANGUAGE sql STABLE SECURITY DEFINER;

CREATE OR REPLACE FUNCTION public.is_assigned_to_class_subject(p_class_id UUID, p_subject_id UUID)
RETURNS BOOLEAN AS $$
    SELECT EXISTS (
        SELECT 1 FROM public.teacher_assignments
        WHERE teacher_id = auth.uid()
          AND class_id = p_class_id
          AND subject_id = p_subject_id
    );
$$ LANGUAGE sql STABLE SECURITY DEFINER;

CREATE OR REPLACE FUNCTION public.is_homeroom_for_class(p_class_id UUID)
RETURNS BOOLEAN AS $$
    SELECT EXISTS (
        SELECT 1 FROM public.classes
        WHERE id = p_class_id AND homeroom_teacher_id = auth.uid()
    );
$$ LANGUAGE sql STABLE SECURITY DEFINER;

CREATE OR REPLACE FUNCTION public.is_assigned_to_class(p_class_id UUID)
RETURNS BOOLEAN AS $$
    SELECT EXISTS (
        SELECT 1 FROM public.teacher_assignments
        WHERE teacher_id = auth.uid() AND class_id = p_class_id
    ) OR public.is_homeroom_for_class(p_class_id);
$$ LANGUAGE sql STABLE SECURITY DEFINER;

-- Role Escalation Prevention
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

-- Enable RLS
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

-- Administrative addresses
CREATE POLICY "Public read on administrative addresses" ON public.administrative_addresses FOR SELECT USING (true);
CREATE POLICY "Admin write on administrative addresses" ON public.administrative_addresses FOR ALL TO authenticated
    USING (public.is_admin()) WITH CHECK (public.is_admin());

-- Profiles
CREATE POLICY "Authenticated users can read all profiles" ON public.profiles FOR SELECT TO authenticated USING (true);
CREATE POLICY "Users can create their initial profile" ON public.profiles FOR INSERT TO authenticated
    WITH CHECK (auth.uid() = id OR public.is_admin());
CREATE POLICY "Admin and principal can update profiles" ON public.profiles FOR UPDATE TO authenticated
    USING (public.is_admin_or_principal() OR auth.uid() = id)
    WITH CHECK (public.is_admin_or_principal() OR auth.uid() = id);
CREATE POLICY "Only admin can delete profiles" ON public.profiles FOR DELETE TO authenticated USING (public.is_admin());

-- School Settings
CREATE POLICY "Public read access to school settings" ON public.school_settings FOR SELECT USING (true);
CREATE POLICY "Admin & Principal manage school settings" ON public.school_settings FOR ALL TO authenticated
    USING (public.is_admin_or_principal()) WITH CHECK (public.is_admin_or_principal());

-- Academic Calendar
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

-- Subjects & Configs
CREATE POLICY "Public read on subjects" ON public.subjects FOR SELECT USING (true);
CREATE POLICY "Admin/Principal manage subjects" ON public.subjects FOR ALL TO authenticated
    USING (public.is_admin_or_principal()) WITH CHECK (public.is_admin_or_principal());

CREATE POLICY "Public read on subject configs" ON public.subject_grade_configs FOR SELECT USING (true);
CREATE POLICY "Admin/Principal manage subject configs" ON public.subject_grade_configs FOR ALL TO authenticated
    USING (public.is_admin_or_principal()) WITH CHECK (public.is_admin_or_principal());

-- Classes
CREATE POLICY "Public read on classes" ON public.classes FOR SELECT USING (true);
CREATE POLICY "Admin/Principal manage classes" ON public.classes FOR ALL TO authenticated
    USING (public.is_admin_or_principal()) WITH CHECK (public.is_admin_or_principal());

-- Assignments & Timetable
CREATE POLICY "Authenticated read on teacher assignments" ON public.teacher_assignments FOR SELECT TO authenticated USING (true);
CREATE POLICY "Admin/Principal manage teacher assignments" ON public.teacher_assignments FOR ALL TO authenticated
    USING (public.is_admin_or_principal()) WITH CHECK (public.is_admin_or_principal());

CREATE POLICY "Authenticated read on timetables" ON public.timetable_entries FOR SELECT TO authenticated USING (true);
CREATE POLICY "Admin/Principal manage timetables" ON public.timetable_entries FOR ALL TO authenticated
    USING (public.is_admin_or_principal()) WITH CHECK (public.is_admin_or_principal());

-- Students
CREATE POLICY "View students policy" ON public.students FOR SELECT TO authenticated
    USING (
        public.is_admin_or_principal()
        OR public.current_user_role() = 'librarian'
        OR (public.is_teacher() AND class_id IS NOT NULL AND public.is_assigned_to_class(class_id))
    );
CREATE POLICY "Admin/Principal manage students" ON public.students FOR ALL TO authenticated
    USING (public.is_admin_or_principal()) WITH CHECK (public.is_admin_or_principal());

-- Scores
CREATE POLICY "View scores policy" ON public.scores FOR SELECT TO authenticated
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
CREATE POLICY "Insert scores policy" ON public.scores FOR INSERT TO authenticated
    WITH CHECK (
        public.is_admin_or_principal()
        OR EXISTS (
            SELECT 1 FROM public.students s
            WHERE s.id = student_id
              AND public.is_assigned_to_class_subject(s.class_id, subject_id)
        )
    );
CREATE POLICY "Update scores policy" ON public.scores FOR UPDATE TO authenticated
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
CREATE POLICY "Delete scores policy" ON public.scores FOR DELETE TO authenticated
    USING (public.is_admin_or_principal());

-- Attendance
CREATE POLICY "View attendance policy" ON public.attendance FOR SELECT TO authenticated
    USING (
        public.is_admin_or_principal()
        OR public.current_user_role() = 'librarian'
        OR EXISTS (
            SELECT 1 FROM public.students s
            WHERE s.id = attendance.student_id
              AND public.is_assigned_to_class(s.class_id)
        )
    );
CREATE POLICY "Insert attendance policy" ON public.attendance FOR INSERT TO authenticated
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
CREATE POLICY "Update attendance policy" ON public.attendance FOR UPDATE TO authenticated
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
CREATE POLICY "Delete attendance policy" ON public.attendance FOR DELETE TO authenticated
    USING (public.is_admin_or_principal());

-- ------------------------------------------------------------------------------
-- 15. GRADING & CALCULATION RPCS
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_khmer_grade(p_score NUMERIC)
RETURNS TEXT AS $$
BEGIN
    IF p_score IS NULL THEN
        RETURN '-';
    ELSIF p_score >= 80.0 THEN
        RETURN 'ល្អ';
    ELSIF p_score >= 65.0 THEN
        RETURN 'ល្អបង្គួរ';
    ELSIF p_score >= 50.0 THEN
        RETURN 'មធ្យម';
    ELSE
        RETURN 'ធ្លាក់';
    END IF;
END;
$$ LANGUAGE plpgsql IMMUTABLE;

CREATE OR REPLACE FUNCTION public.get_english_grade(p_score NUMERIC)
RETURNS TEXT AS $$
BEGIN
    IF p_score IS NULL THEN
        RETURN '-';
    ELSIF p_score >= 90.0 THEN
        RETURN 'A';
    ELSIF p_score >= 80.0 THEN
        RETURN 'B';
    ELSIF p_score >= 70.0 THEN
        RETURN 'C';
    ELSIF p_score >= 60.0 THEN
        RETURN 'D';
    ELSIF p_score >= 50.0 THEN
        RETURN 'E';
    ELSE
        RETURN 'F';
    END IF;
END;
$$ LANGUAGE plpgsql IMMUTABLE;

CREATE OR REPLACE FUNCTION public.bulk_upsert_scores(p_scores JSONB)
RETURNS JSONB AS $$
DECLARE
    v_item JSONB;
    v_inserted INT := 0;
    v_user_id UUID := auth.uid();
BEGIN
    IF NOT (public.is_admin_or_principal() OR public.is_teacher()) THEN
        RAISE EXCEPTION 'លោកអ្នកគ្មានសិទ្ធិបញ្ចូលពិន្ទុឡើយ!' USING ERRCODE = '42501';
    END IF;

    FOR v_item IN SELECT * FROM jsonb_array_elements(p_scores)
    LOOP
        INSERT INTO public.scores (
            student_id,
            subject_id,
            term_month_id,
            score_value,
            score_type,
            created_by,
            updated_at
        ) VALUES (
            (v_item->>'student_id')::UUID,
            (v_item->>'subject_id')::UUID,
            (v_item->>'term_month_id')::UUID,
            (v_item->>'score_value')::NUMERIC,
            COALESCE((v_item->>'score_type')::score_type_enum, 'monthly'),
            v_user_id,
            timezone('utc'::text, now())
        )
        ON CONFLICT (student_id, subject_id, term_month_id)
        DO UPDATE SET
            score_value = EXCLUDED.score_value,
            score_type = EXCLUDED.score_type,
            updated_at = timezone('utc'::text, now());
            
        v_inserted := v_inserted + 1;
    END LOOP;

    RETURN jsonb_build_object('success', true, 'count', v_inserted);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE OR REPLACE FUNCTION public.bulk_upsert_attendance(p_records JSONB)
RETURNS JSONB AS $$
DECLARE
    v_item JSONB;
    v_count INT := 0;
    v_user_id UUID := auth.uid();
BEGIN
    IF NOT (public.is_admin_or_principal() OR public.is_teacher()) THEN
        RAISE EXCEPTION 'លោកអ្នកគ្មានសិទ្ធិកត់ត្រាវត្តមានឡើយ!' USING ERRCODE = '42501';
    END IF;

    FOR v_item IN SELECT * FROM jsonb_array_elements(p_records)
    LOOP
        INSERT INTO public.attendance (
            student_id,
            date,
            status,
            created_by,
            updated_at
        ) VALUES (
            (v_item->>'student_id')::UUID,
            (v_item->>'date')::DATE,
            (v_item->>'status')::attendance_status,
            v_user_id,
            timezone('utc'::text, now())
        )
        ON CONFLICT (student_id, date)
        DO UPDATE SET
            status = EXCLUDED.status,
            updated_at = timezone('utc'::text, now());

        v_count := v_count + 1;
    END LOOP;

    RETURN jsonb_build_object('success', true, 'count', v_count);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE OR REPLACE FUNCTION public.get_class_monthly_rankings(
    p_class_id UUID,
    p_term_month_id UUID
)
RETURNS TABLE (
    student_id UUID,
    student_code TEXT,
    name_kh TEXT,
    gender TEXT,
    total_raw_score NUMERIC,
    total_max_score NUMERIC,
    normalized_average NUMERIC,
    percentage NUMERIC,
    khmer_grade TEXT,
    english_grade TEXT,
    class_rank BIGINT,
    subject_scores JSONB
) AS $$
DECLARE
    v_grade_level INT;
BEGIN
    SELECT c.grade_level INTO v_grade_level FROM public.classes c WHERE c.id = p_class_id;

    RETURN QUERY
    WITH student_active AS (
        SELECT s.id, s.student_code, s.name_kh, s.gender
        FROM public.students s
        WHERE s.class_id = p_class_id AND s.status = 'active'
    ),
    active_subjects AS (
        SELECT s.id AS subject_id, s.subject_name, s.code, s.display_order,
               COALESCE(cfg.max_score, 100.0) AS max_score
        FROM public.subjects s
        JOIN public.subject_grade_configs cfg 
          ON cfg.subject_id = s.id 
         AND cfg.grade_level = v_grade_level
         AND cfg.is_active = true
    ),
    student_subj_scores AS (
        SELECT 
            sa.id AS student_id,
            sub.subject_id,
            sub.code AS subject_code,
            sub.subject_name,
            sub.max_score,
            sub.display_order,
            sc.score_value
        FROM student_active sa
        CROSS JOIN active_subjects sub
        LEFT JOIN public.scores sc 
          ON sc.student_id = sa.id 
         AND sc.subject_id = sub.subject_id 
         AND sc.term_month_id = p_term_month_id
    ),
    student_totals AS (
        SELECT 
            sss.student_id,
            ROUND(COALESCE(SUM(sss.score_value), 0)::NUMERIC, 2) AS sum_raw,
            ROUND(COALESCE(SUM(sss.max_score), 0)::NUMERIC, 2) AS sum_max,
            jsonb_agg(
                jsonb_build_object(
                    'subject_id', sss.subject_id,
                    'subject_code', sss.subject_code,
                    'subject_name', sss.subject_name,
                    'score_value', sss.score_value,
                    'max_score', sss.max_score,
                    'display_order', sss.display_order
                ) ORDER BY sss.display_order ASC
            ) AS subjects_json
        FROM student_subj_scores sss
        GROUP BY sss.student_id
    ),
    calc_averages AS (
        SELECT 
            sa.id AS student_id,
            sa.student_code,
            sa.name_kh,
            sa.gender,
            st.sum_raw AS total_raw_score,
            st.sum_max AS total_max_score,
            CASE 
                WHEN st.sum_max > 0 THEN ROUND(((st.sum_raw / st.sum_max) * 50.0)::NUMERIC, 2)
                ELSE 0.00
            END AS normalized_avg,
            CASE 
                WHEN st.sum_max > 0 THEN ROUND(((st.sum_raw / st.sum_max) * 100.0)::NUMERIC, 2)
                ELSE 0.00
            END AS pct,
            st.subjects_json
        FROM student_active sa
        JOIN student_totals st ON st.student_id = sa.id
    )
    SELECT 
        ca.student_id,
        ca.student_code,
        ca.name_kh,
        ca.gender,
        ca.total_raw_score,
        ca.total_max_score,
        ca.normalized_avg AS normalized_average,
        ca.pct AS percentage,
        public.get_khmer_grade(ca.pct) AS khmer_grade,
        public.get_english_grade(ca.pct) AS english_grade,
        RANK() OVER (ORDER BY ca.normalized_avg DESC) AS class_rank,
        ca.subjects_json AS subject_scores
    FROM calc_averages ca
    ORDER BY class_rank ASC, ca.student_code ASC;
END;
$$ LANGUAGE plpgsql STABLE SECURITY DEFINER;

CREATE OR REPLACE FUNCTION public.get_class_semester_rankings(
    p_class_id UUID,
    p_academic_term_id UUID
)
RETURNS TABLE (
    student_id UUID,
    student_code TEXT,
    name_kh TEXT,
    gender TEXT,
    monthly_normalized_avg NUMERIC,
    exam_normalized_avg NUMERIC,
    semester_average NUMERIC,
    semester_percentage NUMERIC,
    khmer_grade TEXT,
    english_grade TEXT,
    semester_rank BIGINT,
    monthly_details JSONB,
    exam_details JSONB
) AS $$
DECLARE
    v_grade_level INT;
BEGIN
    SELECT c.grade_level INTO v_grade_level FROM public.classes c WHERE c.id = p_class_id;

    RETURN QUERY
    WITH student_active AS (
        SELECT s.id, s.student_code, s.name_kh, s.gender
        FROM public.students s
        WHERE s.class_id = p_class_id AND s.status = 'active'
    ),
    term_regular_months AS (
        SELECT tm.id, tm.month_name_kh, tm.display_order
        FROM public.term_months tm
        WHERE tm.academic_term_id = p_academic_term_id AND tm.is_semester_exam = false
    ),
    term_exam_month AS (
        SELECT tm.id, tm.month_name_kh
        FROM public.term_months tm
        WHERE tm.academic_term_id = p_academic_term_id AND tm.is_semester_exam = true
        LIMIT 1
    ),
    active_subjects AS (
        SELECT s.id AS subject_id, s.subject_name, s.code, s.display_order,
               COALESCE(cfg.max_score, 100.0) AS max_score
        FROM public.subjects s
        JOIN public.subject_grade_configs cfg 
          ON cfg.subject_id = s.id 
         AND cfg.grade_level = v_grade_level
         AND cfg.is_active = true
    ),
    monthly_scores_agg AS (
        SELECT 
            sa.id AS student_id,
            COALESCE(SUM(sc.score_value), 0)::NUMERIC AS total_monthly_score,
            ((SELECT COALESCE(SUM(asub.max_score), 0) FROM active_subjects asub) * 
             GREATEST(1, (SELECT COUNT(*) FROM term_regular_months)))::NUMERIC AS total_monthly_max
        FROM student_active sa
        LEFT JOIN public.scores sc 
          ON sc.student_id = sa.id 
         AND sc.term_month_id IN (SELECT id FROM term_regular_months)
         AND sc.subject_id IN (SELECT subject_id FROM active_subjects)
        GROUP BY sa.id
    ),
    exam_scores_agg AS (
        SELECT 
            sa.id AS student_id,
            COALESCE(SUM(sc.score_value), 0)::NUMERIC AS total_exam_score,
            (SELECT COALESCE(SUM(asub.max_score), 0) FROM active_subjects asub)::NUMERIC AS total_exam_max
        FROM student_active sa
        LEFT JOIN public.scores sc 
          ON sc.student_id = sa.id 
         AND sc.term_month_id = (SELECT id FROM term_exam_month)
         AND sc.subject_id IN (SELECT subject_id FROM active_subjects)
        GROUP BY sa.id
    ),
    calculated AS (
        SELECT 
            sa.id AS student_id,
            sa.student_code,
            sa.name_kh,
            sa.gender,
            CASE 
                WHEN m.total_monthly_max > 0 THEN 
                    ROUND(((m.total_monthly_score / m.total_monthly_max) * 50.0)::NUMERIC, 2)
                ELSE 0.00
            END AS m_avg,
            CASE 
                WHEN e.total_exam_max > 0 THEN 
                    ROUND(((e.total_exam_score / e.total_exam_max) * 50.0)::NUMERIC, 2)
                ELSE 0.00
            END AS e_avg
        FROM student_active sa
        JOIN monthly_scores_agg m ON m.student_id = sa.id
        JOIN exam_scores_agg e ON e.student_id = sa.id
    ),
    final_averages AS (
        SELECT 
            c.student_id,
            c.student_code,
            c.name_kh,
            c.gender,
            c.m_avg AS monthly_normalized_avg,
            c.e_avg AS exam_normalized_avg,
            ROUND(((c.m_avg + c.e_avg) / 2.0)::NUMERIC, 2) AS semester_average,
            ROUND((((c.m_avg + c.e_avg) / 2.0) * 2.0)::NUMERIC, 2) AS semester_percentage
        FROM calculated c
    )
    SELECT 
        fa.student_id,
        fa.student_code,
        fa.name_kh,
        fa.gender,
        fa.monthly_normalized_avg,
        fa.exam_normalized_avg,
        fa.semester_average,
        fa.semester_percentage,
        public.get_khmer_grade(fa.semester_percentage) AS khmer_grade,
        public.get_english_grade(fa.semester_percentage) AS english_grade,
        RANK() OVER (ORDER BY fa.semester_average DESC) AS semester_rank,
        '{}'::jsonb AS monthly_details,
        '{}'::jsonb AS exam_details
    FROM final_averages fa
    ORDER BY semester_rank ASC, fa.student_code ASC;
END;
$$ LANGUAGE plpgsql STABLE SECURITY DEFINER;

CREATE OR REPLACE FUNCTION public.get_class_annual_rankings(
    p_class_id UUID,
    p_academic_year_id UUID
)
RETURNS TABLE (
    student_id UUID,
    student_code TEXT,
    name_kh TEXT,
    gender TEXT,
    term1_average NUMERIC,
    term2_average NUMERIC,
    annual_average NUMERIC,
    annual_percentage NUMERIC,
    khmer_grade TEXT,
    english_grade TEXT,
    annual_rank BIGINT
) AS $$
DECLARE
    v_term1_id UUID;
    v_term2_id UUID;
BEGIN
    SELECT id INTO v_term1_id FROM public.academic_terms 
    WHERE academic_year_id = p_academic_year_id AND term_number = 1;

    SELECT id INTO v_term2_id FROM public.academic_terms 
    WHERE academic_year_id = p_academic_year_id AND term_number = 2;

    RETURN QUERY
    WITH t1_ranks AS (
        SELECT student_id, semester_average AS t1_avg 
        FROM public.get_class_semester_rankings(p_class_id, v_term1_id)
    ),
    t2_ranks AS (
        SELECT student_id, semester_average AS t2_avg 
        FROM public.get_class_semester_rankings(p_class_id, v_term2_id)
    ),
    combined AS (
        SELECT 
            s.id AS student_id,
            s.student_code,
            s.name_kh,
            s.gender,
            COALESCE(t1.t1_avg, 0.00) AS t1_avg,
            COALESCE(t2.t2_avg, 0.00) AS t2_avg,
            ROUND(((COALESCE(t1.t1_avg, 0.00) + COALESCE(t2.t2_avg, 0.00)) / 2.0)::NUMERIC, 2) AS ann_avg,
            ROUND((((COALESCE(t1.t1_avg, 0.00) + COALESCE(t2.t2_avg, 0.00)) / 2.0) * 2.0)::NUMERIC, 2) AS ann_pct
        FROM public.students s
        LEFT JOIN t1_ranks t1 ON t1.student_id = s.id
        LEFT JOIN t2_ranks t2 ON t2.student_id = s.id
        WHERE s.class_id = p_class_id AND s.status = 'active'
    )
    SELECT 
        c.student_id,
        c.student_code,
        c.name_kh,
        c.gender,
        c.t1_avg AS term1_average,
        c.t2_avg AS term2_average,
        c.ann_avg AS annual_average,
        c.ann_pct AS annual_percentage,
        public.get_khmer_grade(c.ann_pct) AS khmer_grade,
        public.get_english_grade(c.ann_pct) AS english_grade,
        RANK() OVER (ORDER BY c.ann_avg DESC) AS annual_rank
    FROM combined c
    ORDER BY annual_rank ASC, c.student_code ASC;
END;
$$ LANGUAGE plpgsql STABLE SECURITY DEFINER;

CREATE OR REPLACE FUNCTION public.get_public_student_report(
    p_student_code TEXT,
    p_dob DATE
)
RETURNS JSONB AS $$
DECLARE
    v_student RECORD;
    v_class RECORD;
    v_school RECORD;
    v_attendance_summary JSONB;
    v_scores JSONB;
    v_result JSONB;
BEGIN
    SELECT s.* INTO v_student
    FROM public.students s
    WHERE LOWER(TRIM(s.student_code)) = LOWER(TRIM(p_student_code))
      AND s.dob = p_dob
    LIMIT 1;

    IF v_student.id IS NULL THEN
        RETURN jsonb_build_object(
            'found', false,
            'message', 'រកមិនឃើញទិន្នន័យសិស្សទេ។ សូមពិនិត្យអត្តលេខ និងថ្ងៃខែឆ្នាំកំណើតម្តងទៀត!'
        );
    END IF;

    SELECT c.*, p.full_name_kh AS homeroom_teacher_name, ay.year_name, ay.id AS year_id
    INTO v_class
    FROM public.classes c
    JOIN public.academic_years ay ON ay.id = c.academic_year_id
    LEFT JOIN public.profiles p ON p.id = c.homeroom_teacher_id
    WHERE c.id = v_student.class_id;

    SELECT * INTO v_school FROM public.school_settings LIMIT 1;

    SELECT jsonb_build_object(
        'total_recorded', COUNT(*),
        'present_days', COUNT(*) FILTER (WHERE status = 'present'),
        'absent_permission_days', COUNT(*) FILTER (WHERE status = 'absent_permission'),
        'absent_no_permission_days', COUNT(*) FILTER (WHERE status = 'absent_no_permission')
    ) INTO v_attendance_summary
    FROM public.attendance
    WHERE student_id = v_student.id;

    SELECT jsonb_agg(
        jsonb_build_object(
            'subject_id', sub.id,
            'subject_name', sub.subject_name,
            'subject_code', sub.code,
            'display_order', sub.display_order,
            'max_score', COALESCE(cfg.max_score, 100),
            'term_month_id', tm.id,
            'month_name_kh', tm.month_name_kh,
            'month_number', tm.month_number,
            'is_semester_exam', tm.is_semester_exam,
            'term_number', at.term_number,
            'term_name_kh', at.term_name_kh,
            'score_value', sc.score_value
        ) ORDER BY at.term_number ASC, tm.display_order ASC, sub.display_order ASC
    ) INTO v_scores
    FROM public.subjects sub
    LEFT JOIN public.subject_grade_configs cfg 
      ON cfg.subject_id = sub.id 
     AND cfg.grade_level = COALESCE(v_class.grade_level, 7)
     AND cfg.is_active = true
    CROSS JOIN public.academic_terms at
    JOIN public.term_months tm ON tm.academic_term_id = at.id
    LEFT JOIN public.scores sc 
      ON sc.subject_id = sub.id 
     AND sc.term_month_id = tm.id 
     AND sc.student_id = v_student.id
    WHERE at.academic_year_id = v_class.academic_year_id;

    v_result := jsonb_build_object(
        'found', true,
        'student', jsonb_build_object(
            'id', v_student.id,
            'student_code', v_student.student_code,
            'name_kh', v_student.name_kh,
            'name_en', v_student.name_en,
            'gender', v_student.gender,
            'dob', v_student.dob,
            'status', v_student.status,
            'father_name', v_student.father_name,
            'mother_name', v_student.mother_name,
            'contact_number', v_student.contact_number,
            'place_of_birth', public.resolve_address(v_student.place_of_birth_code),
            'current_address', public.resolve_address(v_student.current_address_code),
            'photo_url', v_student.photo_url
        ),
        'class', jsonb_build_object(
            'id', v_class.id,
            'class_name', v_class.class_name,
            'grade_level', v_class.grade_level,
            'academic_year', v_class.year_name,
            'homeroom_teacher', v_class.homeroom_teacher_name
        ),
        'school', jsonb_build_object(
            'school_name_kh', COALESCE(v_school.school_name_kh, 'អនុវិទ្យាល័យ សង្គ្រោះជាតិ'),
            'school_code', v_school.school_code,
            'ministry_line_kh', COALESCE(v_school.ministry_line_kh, 'ក្រសួងអប់រំ យុវជន និងកីឡា'),
            'department_line_kh', v_school.department_line_kh,
            'district_line_kh', v_school.district_line_kh,
            'principal_name_kh', v_school.principal_name_kh,
            'motto_kh', COALESCE(v_school.motto_kh, 'ជាតិ សាសនា ព្រះមហាក្សត្រ'),
            'logo_url', v_school.logo_url
        ),
        'attendance', v_attendance_summary,
        'scores', COALESCE(v_scores, '[]'::jsonb)
    );

    RETURN v_result;
END;
$$ LANGUAGE plpgsql STABLE SECURITY DEFINER;

GRANT EXECUTE ON FUNCTION public.get_public_student_report(TEXT, DATE) TO anon, authenticated;

-- ------------------------------------------------------------------------------
-- 16. SEED DATA
-- ------------------------------------------------------------------------------
INSERT INTO public.administrative_addresses (code, name_kh, name_en, type, parent_code) VALUES
('01', 'បន្ទាយមានជ័យ', 'Banteay Meanchey', 'province', NULL),
('02', 'បាត់ដំបង', 'Battambang', 'province', NULL),
('03', 'កំពង់ចាម', 'Kampong Cham', 'province', NULL),
('04', 'កំពង់ឆ្នាំង', 'Kampong Chhnang', 'province', NULL),
('05', 'កំពង់ស្ពឺ', 'Kampong Speu', 'province', NULL),
('06', 'កំពង់ធំ', 'Kampong Thom', 'province', NULL),
('07', 'កំពត', 'Kampot', 'province', NULL),
('08', 'កណ្តាល', 'Kandal', 'province', NULL),
('09', 'កោះកុង', 'Koh Kong', 'province', NULL),
('10', 'ក្រចេះ', 'Kratie', 'province', NULL),
('11', 'មណ្ឌលគិរី', 'Mondul Kiri', 'province', NULL),
('12', 'ភ្នំពេញ', 'Phnom Penh', 'province', NULL),
('13', 'ព្រះវិហារ', 'Preah Vihear', 'province', NULL),
('14', 'ព្រៃវែង', 'Prey Veng', 'province', NULL),
('15', 'ពោធិ៍សាត់', 'Pursat', 'province', NULL),
('16', 'រតនគិរី', 'Ratanak Kiri', 'province', NULL),
('17', 'សៀមរាប', 'Siem Reap', 'province', NULL),
('18', 'ព្រះសីហនុ', 'Preah Sihanouk', 'province', NULL),
('19', 'ស្ទឹងត្រែង', 'Stung Treng', 'province', NULL),
('20', 'ស្វាយរៀង', 'Svay Rieng', 'province', NULL),
('21', 'តាកែវ', 'Takeo', 'province', NULL),
('22', 'ឧត្តរមានជ័យ', 'Oddar Meanchey', 'province', NULL),
('23', 'កែប', 'Kep', 'province', NULL),
('24', 'បៃលិន', 'Pailin', 'province', NULL),
('25', 'ត្បូងឃ្មុំ', 'Tboung Khmum', 'province', NULL)
ON CONFLICT (code) DO UPDATE SET name_kh = EXCLUDED.name_kh, name_en = EXCLUDED.name_en;

INSERT INTO public.administrative_addresses (code, name_kh, name_en, type, parent_code) VALUES
('1201', 'ខណ្ឌចំការមន', 'Khan Chamkar Mon', 'district', '12'),
('1202', 'ខណ្ឌដូនពេញ', 'Khan Daun Penh', 'district', '12'),
('1203', 'ខណ្ឌ៧មករា', 'Khan 7 Makara', 'district', '12'),
('1204', 'ខណ្ឌទួលគោក', 'Khan Tuol Kouk', 'district', '12'),
('120101', 'សង្កាត់ទន្លេបាសាក់', 'Sangkat Tonle Bassac', 'commune', '1201'),
('12010101', 'ភូមិ១', 'Phum 1', 'village', '120101')
ON CONFLICT (code) DO NOTHING;

INSERT INTO public.school_settings (
    school_name_kh,
    school_name_en,
    school_code,
    ministry_line_kh,
    department_line_kh,
    district_line_kh,
    principal_name_kh,
    motto_kh
) VALUES (
    'អនុវិទ្យាល័យ សង្គ្រោះជាតិ',
    'Sangkruos Cheat Secondary School',
    '07020801712',
    'ក្រសួងអប់រំ យុវជន និងកីឡា',
    'មន្ទីរអប់រំ យុវជន និងកីឡា ខេត្តកំពត',
    'ការិយាល័យអប់រំ យុវជន និងកីឡា ស្រុកបន្ទាយមាស',
    'ម៉ី ជឿន',
    'ជាតិ សាសនា ព្រះមហាក្សត្រ'
) ON CONFLICT DO NOTHING;

INSERT INTO public.subjects (id, subject_name, code, display_order) VALUES
('a0000000-0000-0000-0000-000000000001', 'ភាសាខ្មែរ', 'KHM', 1),
('a0000000-0000-0000-0000-000000000002', 'គណិតវិទ្យា', 'MATH', 2),
('a0000000-0000-0000-0000-000000000003', 'រូបវិទ្យា', 'PHYS', 3),
('a0000000-0000-0000-0000-000000000004', 'គីមីវិទ្យា', 'CHEM', 4),
('a0000000-0000-0000-0000-000000000005', 'ជីវវិទ្យា', 'BIO', 5),
('a0000000-0000-0000-0000-000000000006', 'ផែនដីវិទ្យា', 'EARTH', 6),
('a0000000-0000-0000-0000-000000000007', 'ប្រវត្តិវិទ្យា', 'HIST', 7),
('a0000000-0000-0000-0000-000000000008', 'ភូមិវិទ្យា', 'GEO', 8),
('a0000000-0000-0000-0000-000000000009', 'សីលធម៌-ពលរដ្ឋ', 'CIVIC', 9),
('a0000000-0000-0000-0000-000000000010', 'គេហវិទ្យា', 'HE', 10),
('a0000000-0000-0000-0000-000000000011', 'អប់រំកាយ និងកីឡា', 'PE', 11),
('a0000000-0000-0000-0000-000000000012', 'ភាសាអង់គ្លេស', 'ENG', 12),
('a0000000-0000-0000-0000-000000000013', 'ព័ត៌មានវិទ្យា (ICT)', 'ICT', 13)
ON CONFLICT (code) DO UPDATE SET subject_name = EXCLUDED.subject_name;

INSERT INTO public.subject_grade_configs (subject_id, grade_level, max_score, is_active)
SELECT s.id, g.grade_level, 
       CASE 
           WHEN s.code IN ('KHM', 'MATH') THEN 100.00
           WHEN s.code IN ('PHYS', 'CHEM', 'BIO', 'HIST', 'GEO', 'ENG') THEN 75.00
           ELSE 50.00
       END AS max_score,
       true
FROM public.subjects s
CROSS JOIN (VALUES (7), (8), (9)) AS g(grade_level)
ON CONFLICT (subject_id, grade_level) DO NOTHING;

INSERT INTO public.academic_years (id, year_name, is_current, start_date, end_date)
VALUES ('b0000000-0000-0000-0000-000000000001', '2026-2027', true, '2026-11-01', '2027-08-31')
ON CONFLICT (year_name) DO UPDATE SET is_current = true;

INSERT INTO public.academic_terms (id, academic_year_id, term_number, term_name_kh, start_date, end_date) VALUES
('c0000000-0000-0000-0000-000000000001', 'b0000000-0000-0000-0000-000000000001', 1, 'ឆមាសទី ១', '2026-10-01', '2027-02-28'),
('c0000000-0000-0000-0000-000000000002', 'b0000000-0000-0000-0000-000000000001', 2, 'ឆមាសទី ២', '2027-03-01', '2027-08-31')
ON CONFLICT (academic_year_id, term_number) DO NOTHING;

INSERT INTO public.term_months (academic_term_id, month_number, month_name_kh, is_semester_exam, display_order) VALUES
('c0000000-0000-0000-0000-000000000001', 11, 'ខែវិច្ឆិកា', false, 2),
('c0000000-0000-0000-0000-000000000001', 12, 'ខែធ្នូ', false, 3),
('c0000000-0000-0000-0000-000000000001', 1, 'ខែមករា', false, 4),
('c0000000-0000-0000-0000-000000000001', 2, 'ប្រឡងឆមាសទី ១', true, 5)
ON CONFLICT (academic_term_id, month_number) DO NOTHING;

INSERT INTO public.term_months (academic_term_id, month_number, month_name_kh, is_semester_exam, display_order) VALUES
('c0000000-0000-0000-0000-000000000002', 3, 'ខែមីនា', false, 1),
('c0000000-0000-0000-0000-000000000002', 5, 'ខែឧសភា', false, 3),
('c0000000-0000-0000-0000-000000000002', 6, 'ខែមិថុនា', false, 4),
('c0000000-0000-0000-0000-000000000002', 7, 'ប្រឡងឆមាសទី ២', true, 5)
ON CONFLICT (academic_term_id, month_number) DO NOTHING;

INSERT INTO public.periods (academic_year_id, period_number, start_time, end_time, label, session_type) VALUES
('b0000000-0000-0000-0000-000000000001', 1, '07:00:00', '08:00:00', 'ម៉ោងទី ១ (ព្រឹក)', 'morning'),
('b0000000-0000-0000-0000-000000000001', 2, '08:00:00', '09:00:00', 'ម៉ោងទី ២ (ព្រឹក)', 'morning'),
('b0000000-0000-0000-0000-000000000001', 3, '09:00:00', '10:00:00', 'ម៉ោងទី ៣ (ព្រឹក)', 'morning'),
('b0000000-0000-0000-0000-000000000001', 4, '10:00:00', '11:00:00', 'ម៉ោងទី ៤ (ព្រឹក)', 'morning'),
('b0000000-0000-0000-0000-000000000001', 1, '13:00:00', '14:00:00', 'ម៉ោងទី ១ (រសៀល)', 'afternoon'),
('b0000000-0000-0000-0000-000000000001', 2, '14:00:00', '15:00:00', 'ម៉ោងទី ២ (រសៀល)', 'afternoon'),
('b0000000-0000-0000-0000-000000000001', 3, '15:00:00', '16:00:00', 'ម៉ោងទី ៣ (រសៀល)', 'afternoon'),
('b0000000-0000-0000-0000-000000000001', 4, '16:00:00', '17:00:00', 'ម៉ោងទី ៤ (រសៀល)', 'afternoon')
ON CONFLICT (academic_year_id, session_type, period_number) DO NOTHING;
