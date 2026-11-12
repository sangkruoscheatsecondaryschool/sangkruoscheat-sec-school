-- ==============================================================================
-- 20261112000001_student_condition_and_staff_id.sql
-- Move student condition & origin metadata from app_kv to native `students` columns,
-- and add `civil_servant_id` (អត្តលេខមន្ត្រីរាជការ) to `profiles`.
-- Safe & idempotent: can be run multiple times in Supabase SQL Editor.
-- ==============================================================================

-- 1. Extend public.students with official EMIS/MoEYS columns
ALTER TABLE public.students
  ADD COLUMN IF NOT EXISTS student_condition TEXT NOT NULL DEFAULT 'new',
  ADD COLUMN IF NOT EXISTS enrollment_type TEXT NOT NULL DEFAULT 'new',
  ADD COLUMN IF NOT EXISTS dropout_status TEXT NOT NULL DEFAULT 'active',
  ADD COLUMN IF NOT EXISTS dropout_semester INT,
  ADD COLUMN IF NOT EXISTS dropout_reason TEXT,
  ADD COLUMN IF NOT EXISTS previous_grade TEXT,
  ADD COLUMN IF NOT EXISTS previous_school TEXT;

CREATE INDEX IF NOT EXISTS idx_students_condition ON public.students(student_condition);
CREATE INDEX IF NOT EXISTS idx_students_enrollment_type ON public.students(enrollment_type);
CREATE INDEX IF NOT EXISTS idx_students_dropout_status ON public.students(dropout_status);

-- 2. Extend public.profiles with Civil Servant ID (អត្តលេខមន្ត្រីរាជការ / ក្រសួងមុខងារសាធារណៈ)
-- Applicable only to permanent/framework teachers (គ្រូក្របខណ្ឌ), nullable for contract/community teachers.
-- Format: 10 digits e.g. 1020700003 (1=Male/2=Female + YY birth year + PP province code + 5-digit serial)
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS civil_servant_id TEXT;

CREATE INDEX IF NOT EXISTS idx_profiles_civil_servant_id ON public.profiles(civil_servant_id);

-- 3. Migrate existing student metadata from app_kv ('students_meta_registry') into public.students
DO $$
DECLARE
  kv_payload JSONB;
  kv_key TEXT;
  kv_rec JSONB;
  derived_cond TEXT;
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'app_kv'
  ) THEN
    SELECT value INTO kv_payload
    FROM public.app_kv
    WHERE key = 'students_meta_registry'
    LIMIT 1;

    IF kv_payload IS NOT NULL AND jsonb_typeof(kv_payload) = 'object' THEN
      FOR kv_key, kv_rec IN SELECT * FROM jsonb_each(kv_payload) LOOP
        derived_cond := COALESCE(
          NULLIF(kv_rec->>'student_condition', ''),
          CASE
            WHEN COALESCE(kv_rec->>'dropout_status', '') IN ('dropout_sem1', 'dropout_sem2', 'dropped', 'transferred_out')
              THEN kv_rec->>'dropout_status'
            WHEN COALESCE(kv_rec->>'enrollment_type', '') = 'repeating'
              THEN 'repeating'
            ELSE 'new'
          END
        );

        UPDATE public.students
        SET
          student_condition = derived_cond,
          enrollment_type = COALESCE(NULLIF(kv_rec->>'enrollment_type', ''), enrollment_type),
          dropout_status = COALESCE(NULLIF(kv_rec->>'dropout_status', ''), dropout_status),
          dropout_semester = CASE
            WHEN (kv_rec->>'dropout_semester') ~ '^\d+$' THEN (kv_rec->>'dropout_semester')::INT
            ELSE dropout_semester
          END,
          dropout_reason = COALESCE(NULLIF(kv_rec->>'dropout_reason', ''), dropout_reason),
          previous_grade = COALESCE(NULLIF(kv_rec->>'previous_grade', ''), previous_grade),
          previous_school = COALESCE(NULLIF(kv_rec->>'previous_school', ''), previous_school)
        WHERE id::TEXT = kv_key;
      END LOOP;
    END IF;
  END IF;
END $$;
