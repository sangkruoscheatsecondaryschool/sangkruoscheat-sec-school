-- ==============================================================================
-- 01_INITIAL_SCHEMA.SQL
-- School Management System - Core Tables, Types, and Constraints
-- ==============================================================================

-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ------------------------------------------------------------------------------
-- 1. ENUMS & DOMAINS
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
-- 2. SUBJECTS TABLE (Must exist early for FK references in profiles)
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
-- 3. PROFILES TABLE (Extends auth.users)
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
    -- Civil Servant / Teacher Salary & Framework Details (ក្របខណ្ឌ, ថ្នាក់, ឋានន្តរស័ក្ដិ)
    framework_code TEXT,       -- ក្របខណ្ឌ (ឧ. ក្របខណ្ឌឧត្តម, មូលដ្ឋាន)
    rank_level TEXT,           -- ឋានន្តរស័ក្ដិ
    salary_grade TEXT,         -- ថ្នាក់/កម្រិតប្រាក់បៀវត្ស
    avatar_url TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- ------------------------------------------------------------------------------
-- 4. ACADEMIC YEARS, TERMS & TERM MONTHS
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.academic_years (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    year_name TEXT NOT NULL UNIQUE, -- e.g., '2026-2027'
    is_current BOOLEAN NOT NULL DEFAULT false,
    start_date DATE,
    end_date DATE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- Function & trigger to ensure only one academic year is marked as is_current = true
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
    term_name_kh TEXT NOT NULL, -- e.g., 'ឆមាសទី ១', 'ឆមាសទី ២'
    start_date DATE,
    end_date DATE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    CONSTRAINT uq_year_term UNIQUE (academic_year_id, term_number)
);

CREATE TABLE IF NOT EXISTS public.term_months (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    academic_term_id UUID NOT NULL REFERENCES public.academic_terms(id) ON DELETE CASCADE,
    month_number INT NOT NULL, -- 1..12 calendar month or order index
    month_name_kh TEXT NOT NULL, -- e.g., 'តុលា', 'វិច្ឆិកា', 'ប្រឡងឆមាសទី១'
    is_semester_exam BOOLEAN NOT NULL DEFAULT false,
    display_order INT NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    CONSTRAINT uq_term_month UNIQUE (academic_term_id, month_number)
);

-- ------------------------------------------------------------------------------
-- 5. CLASSES TABLE
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.classes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    class_name TEXT NOT NULL, -- e.g., '7A', '8B', '9C'
    academic_year_id UUID NOT NULL REFERENCES public.academic_years(id) ON DELETE CASCADE,
    grade_level INT NOT NULL CHECK (grade_level >= 1 AND grade_level <= 12),
    homeroom_teacher_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    room_number TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    CONSTRAINT uq_class_year UNIQUE (class_name, academic_year_id)
);

-- ------------------------------------------------------------------------------
-- 6. STUDENTS TABLE
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.students (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    student_code TEXT NOT NULL UNIQUE, -- e.g., 'STU20260001'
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
-- 7. SUBJECT GRADE CONFIGS (Grading Rules per Subject & Grade Level)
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
-- 8. SCORES TABLE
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
-- 9. ATTENDANCE TABLE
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
-- 10. TEACHER ASSIGNMENTS TABLE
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
-- 11. PERIODS TABLE
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.periods (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    academic_year_id UUID NOT NULL REFERENCES public.academic_years(id) ON DELETE CASCADE,
    period_number INT NOT NULL, -- 1, 2, 3, 4, 5...
    start_time TIME NOT NULL,
    end_time TIME NOT NULL,
    label TEXT,                 -- e.g., 'ម៉ោងទី ១ (ព្រឹក)', 'ម៉ោងទី ៥ (រសៀល)'
    session_type session_type_enum NOT NULL DEFAULT 'morning',
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    CONSTRAINT uq_year_period UNIQUE (academic_year_id, session_type, period_number)
);

-- ------------------------------------------------------------------------------
-- 12. TIMETABLE ENTRIES TABLE & CONFLICT DETECTION
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.timetable_entries (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    academic_year_id UUID NOT NULL REFERENCES public.academic_years(id) ON DELETE CASCADE,
    class_id UUID NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
    day_of_week INT NOT NULL CHECK (day_of_week BETWEEN 1 AND 6), -- 1=Monday, 6=Saturday
    period_id UUID NOT NULL REFERENCES public.periods(id) ON DELETE CASCADE,
    subject_id UUID NOT NULL REFERENCES public.subjects(id) ON DELETE CASCADE,
    teacher_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    -- A class cannot have two subjects at the exact same day and period
    CONSTRAINT uq_class_day_period UNIQUE (class_id, day_of_week, period_id)
);

CREATE INDEX IF NOT EXISTS idx_timetable_teacher_slot 
    ON public.timetable_entries(teacher_id, day_of_week, period_id);

-- Trigger Function: Prevent Teacher Double Booking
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
-- 13. SCHOOL SETTINGS TABLE
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.school_settings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    school_name_kh TEXT NOT NULL DEFAULT 'វិទ្យាល័យសម្តេចតេជោ',
    school_name_en TEXT,
    school_code TEXT,
    ministry_line_kh TEXT NOT NULL DEFAULT 'ក្រសួងអប់រំ យុវជន និងកីឡា',
    department_line_kh TEXT NOT NULL DEFAULT 'មន្ទីរអប់រំ យុវជន និងកីឡា ខេត្ត/រាជធានី...',
    district_line_kh TEXT NOT NULL DEFAULT 'ការិយាល័យអប់រំ យុវជន និងកីឡា ស្រុក/ខណ្ឌ...',
    address_code VARCHAR(8),
    principal_name_kh TEXT,
    motto_kh TEXT NOT NULL DEFAULT 'ជាតិ សាសនា ព្រះមហាក្សត្រ',
    logo_url TEXT,
    phone_contact TEXT,
    email_contact TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- Ensure updated_at trigger utility function
CREATE OR REPLACE FUNCTION public.handle_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = timezone('utc'::text, now());
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Apply updated_at triggers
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
