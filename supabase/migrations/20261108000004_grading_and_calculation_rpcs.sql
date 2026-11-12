-- ==============================================================================
-- 04_GRADING_AND_CALCULATION_RPCS.SQL
-- Grading formulas, Averages (out of 50), Rankings & Public Portal RPC
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. GRADE CONVERSION HELPER FUNCTIONS
-- ------------------------------------------------------------------------------

-- Khmer Grade: >= 80 (ល្អ), >= 65 (ល្អបង្គួរ), >= 50 (មធ្យម), < 50 (ធ្លាក់)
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

-- English Grade: A (>=90), B (>=80), C (>=70), D (>=60), E (>=50), F (<50)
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

-- ------------------------------------------------------------------------------
-- 2. BULK UPSERT SCORES RPC (Atomic, High Performance for Mobile Keypad Entry)
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.bulk_upsert_scores(p_scores JSONB)
RETURNS JSONB AS $$
DECLARE
    v_item JSONB;
    v_inserted INT := 0;
    v_updated INT := 0;
    v_user_id UUID := auth.uid();
BEGIN
    -- Authorization check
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

    RETURN jsonb_build_object(
        'success', true,
        'count', v_inserted
    );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- ------------------------------------------------------------------------------
-- 3. BULK UPSERT ATTENDANCE RPC
-- ------------------------------------------------------------------------------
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

-- ------------------------------------------------------------------------------
-- 4. MONTHLY CLASS RANKING & SCORES RPC
-- Formula: Normalized Average (out of 50) = (Sum of actual scores / Sum of max scores) * 50
-- Only active students are ranked.
-- ------------------------------------------------------------------------------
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
    normalized_average NUMERIC, -- Scaled out of 50
    percentage NUMERIC,         -- Scaled out of 100 for grade determination
    khmer_grade TEXT,
    english_grade TEXT,
    class_rank BIGINT,
    subject_scores JSONB
) AS $$
DECLARE
    v_grade_level INT;
BEGIN
    -- Retrieve grade level of the class
    SELECT c.grade_level INTO v_grade_level
    FROM public.classes c
    WHERE c.id = p_class_id;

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

-- ------------------------------------------------------------------------------
-- 5. SEMESTER RANKING & SCORES RPC
-- Normalized Monthly Average: (Sum of actual scores across regular months / Sum of max scores) * 50
-- Exam Average: (Exam score / Max score) * 50
-- Semester Average: (Monthly Average + Exam Average) / 2
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_class_semester_rankings(
    p_class_id UUID,
    p_academic_term_id UUID
)
RETURNS TABLE (
    student_id UUID,
    student_code TEXT,
    name_kh TEXT,
    gender TEXT,
    monthly_normalized_avg NUMERIC, -- out of 50
    exam_normalized_avg NUMERIC,    -- out of 50
    semester_average NUMERIC,       -- (Monthly Avg + Exam Avg) / 2 (out of 50)
    semester_percentage NUMERIC,    -- Scaled out of 100 for grade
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
    -- Regular monthly scores aggregation
    monthly_scores_agg AS (
        SELECT 
            sa.id AS student_id,
            COALESCE(SUM(sc.score_value), 0)::NUMERIC AS total_monthly_score,
            -- Total possible max score = sum of subject max scores * count of regular months
            ((SELECT COALESCE(SUM(asub.max_score), 0) FROM active_subjects asub) * 
             GREATEST(1, (SELECT COUNT(*) FROM term_regular_months)))::NUMERIC AS total_monthly_max
        FROM student_active sa
        LEFT JOIN public.scores sc 
          ON sc.student_id = sa.id 
         AND sc.term_month_id IN (SELECT id FROM term_regular_months)
         AND sc.subject_id IN (SELECT subject_id FROM active_subjects)
        GROUP BY sa.id
    ),
    -- Semester exam scores aggregation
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
            -- Monthly Average out of 50
            CASE 
                WHEN m.total_monthly_max > 0 THEN 
                    ROUND(((m.total_monthly_score / m.total_monthly_max) * 50.0)::NUMERIC, 2)
                ELSE 0.00
            END AS m_avg,
            -- Exam Average out of 50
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
            -- Semester Average = (Monthly Average + Exam Average) / 2
            ROUND(((c.m_avg + c.e_avg) / 2.0)::NUMERIC, 2) AS semester_average,
            -- Percentage out of 100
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

-- ------------------------------------------------------------------------------
-- 6. ANNUAL RANKING RPC
-- Formula: Annual Average = (Semester 1 Average + Semester 2 Average) / 2
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_class_annual_rankings(
    p_class_id UUID,
    p_academic_year_id UUID
)
RETURNS TABLE (
    student_id UUID,
    student_code TEXT,
    name_kh TEXT,
    gender TEXT,
    term1_average NUMERIC, -- out of 50
    term2_average NUMERIC, -- out of 50
    annual_average NUMERIC, -- (T1 + T2) / 2 (out of 50)
    annual_percentage NUMERIC, -- out of 100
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

-- ------------------------------------------------------------------------------
-- 7. PUBLIC PORTAL STUDENT REPORT RPC (Security Definer, Publicly Accessible)
-- Accessed strictly via Student ID + Date of Birth.
-- Returns student card data, monthly scores, semester calculations & attendance summary.
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_public_student_report(
    p_student_code TEXT,
    p_dob DATE
)
RETURNS JSONB AS $$
DECLARE
    v_student RECORD;
    v_class RECORD;
    v_school RECORD;
    v_academic_year RECORD;
    v_attendance_summary JSONB;
    v_scores JSONB;
    v_result JSONB;
BEGIN
    -- 1. Find matching student with case-insensitive student code and exact DOB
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

    -- 2. Class & Homeroom Teacher
    SELECT c.*, p.full_name_kh AS homeroom_teacher_name, ay.year_name, ay.id AS year_id
    INTO v_class
    FROM public.classes c
    JOIN public.academic_years ay ON ay.id = c.academic_year_id
    LEFT JOIN public.profiles p ON p.id = c.homeroom_teacher_id
    WHERE c.id = v_student.class_id;

    -- 3. School Settings (First record)
    SELECT * INTO v_school FROM public.school_settings LIMIT 1;

    -- 4. Attendance Summary
    SELECT jsonb_build_object(
        'total_recorded', COUNT(*),
        'present_days', COUNT(*) FILTER (WHERE status = 'present'),
        'absent_permission_days', COUNT(*) FILTER (WHERE status = 'absent_permission'),
        'absent_no_permission_days', COUNT(*) FILTER (WHERE status = 'absent_no_permission')
    ) INTO v_attendance_summary
    FROM public.attendance
    WHERE student_id = v_student.id;

    -- 5. Scores Breakdown per Subject and Term Month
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

    -- Assemble complete response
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
            'school_name_kh', COALESCE(v_school.school_name_kh, 'វិទ្យាល័យសម្តេចតេជោ'),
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

-- Grant public execute privilege on lookup function for Public Portal
GRANT EXECUTE ON FUNCTION public.get_public_student_report(TEXT, DATE) TO anon, authenticated;
