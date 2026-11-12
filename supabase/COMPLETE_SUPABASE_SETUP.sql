-- ==============================================================================
-- COMPLETE_SUPABASE_SETUP.SQL
-- Robust Full Setup & Seed Script for Cambodian School Management System (Sisowath SIS)
-- ==============================================================================
-- Run this script in your Supabase Dashboard -> SQL Editor
-- Handles all existing tables, foreign keys, and unique constraints gracefully.
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. STORAGE BUCKET FOR SCHOOL ASSETS (Logos, Photos, Banners)
-- ------------------------------------------------------------------------------
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
    'school-assets',
    'school-assets',
    true,
    5242880,
    ARRAY['image/png', 'image/jpeg', 'image/jpg', 'image/svg+xml', 'image/webp']
)
ON CONFLICT (id) DO UPDATE SET 
    public = true,
    file_size_limit = 5242880,
    allowed_mime_types = ARRAY['image/png', 'image/jpeg', 'image/jpg', 'image/svg+xml', 'image/webp'];

-- Storage Policies
DROP POLICY IF EXISTS "Public read access to school assets" ON storage.objects;
DROP POLICY IF EXISTS "Anyone can upload school assets" ON storage.objects;
DROP POLICY IF EXISTS "Anyone can update school assets" ON storage.objects;
DROP POLICY IF EXISTS "Anyone can delete school assets" ON storage.objects;

CREATE POLICY "Public read access to school assets" ON storage.objects FOR SELECT USING (bucket_id = 'school-assets');
CREATE POLICY "Anyone can upload school assets" ON storage.objects FOR INSERT WITH CHECK (bucket_id = 'school-assets');
CREATE POLICY "Anyone can update school assets" ON storage.objects FOR UPDATE USING (bucket_id = 'school-assets') WITH CHECK (bucket_id = 'school-assets');
CREATE POLICY "Anyone can delete school assets" ON storage.objects FOR DELETE USING (bucket_id = 'school-assets');

-- ------------------------------------------------------------------------------
-- 2. ENABLE PUBLIC/DEVELOPMENT ACCESS POLICIES (RLS)
-- ------------------------------------------------------------------------------
-- Unlink profiles.id strict FK to auth.users so teacher records can be managed directly
ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_id_fkey;
ALTER TABLE public.profiles ALTER COLUMN id SET DEFAULT gen_random_uuid();

-- School Settings
ALTER TABLE public.school_settings ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Public read access to school settings" ON public.school_settings;
DROP POLICY IF EXISTS "Manage school settings" ON public.school_settings;
CREATE POLICY "Public read access to school settings" ON public.school_settings FOR SELECT USING (true);
CREATE POLICY "Manage school settings" ON public.school_settings FOR ALL USING (true) WITH CHECK (true);

-- Profiles
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Public read profiles" ON public.profiles;
DROP POLICY IF EXISTS "Manage profiles" ON public.profiles;
CREATE POLICY "Public read profiles" ON public.profiles FOR SELECT USING (true);
CREATE POLICY "Manage profiles" ON public.profiles FOR ALL USING (true) WITH CHECK (true);

-- Classes
ALTER TABLE public.classes ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Public read on classes" ON public.classes;
DROP POLICY IF EXISTS "Manage classes" ON public.classes;
CREATE POLICY "Public read on classes" ON public.classes FOR SELECT USING (true);
CREATE POLICY "Manage classes" ON public.classes FOR ALL USING (true) WITH CHECK (true);

-- Students
ALTER TABLE public.students ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Public read students" ON public.students;
DROP POLICY IF EXISTS "Manage students" ON public.students;
CREATE POLICY "Public read students" ON public.students FOR SELECT USING (true);
CREATE POLICY "Manage students" ON public.students FOR ALL USING (true) WITH CHECK (true);

-- Subjects
ALTER TABLE public.subjects ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Public read subjects" ON public.subjects;
DROP POLICY IF EXISTS "Manage subjects" ON public.subjects;
CREATE POLICY "Public read subjects" ON public.subjects FOR SELECT USING (true);
CREATE POLICY "Manage subjects" ON public.subjects FOR ALL USING (true) WITH CHECK (true);

-- Teacher Assignments
ALTER TABLE public.teacher_assignments ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Public read teacher assignments" ON public.teacher_assignments;
DROP POLICY IF EXISTS "Manage teacher assignments" ON public.teacher_assignments;
CREATE POLICY "Public read teacher assignments" ON public.teacher_assignments FOR SELECT USING (true);
CREATE POLICY "Manage teacher assignments" ON public.teacher_assignments FOR ALL USING (true) WITH CHECK (true);

-- Scores
ALTER TABLE public.scores ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Public read scores" ON public.scores;
DROP POLICY IF EXISTS "Manage scores" ON public.scores;
CREATE POLICY "Public read scores" ON public.scores FOR SELECT USING (true);
CREATE POLICY "Manage scores" ON public.scores FOR ALL USING (true) WITH CHECK (true);

-- Attendance
ALTER TABLE public.attendance ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Public read attendance" ON public.attendance;
DROP POLICY IF EXISTS "Manage attendance" ON public.attendance;
CREATE POLICY "Public read attendance" ON public.attendance FOR SELECT USING (true);
CREATE POLICY "Manage attendance" ON public.attendance FOR ALL USING (true) WITH CHECK (true);

-- Timetable
ALTER TABLE public.timetable_entries ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Public read timetable" ON public.timetable_entries;
DROP POLICY IF EXISTS "Manage timetable" ON public.timetable_entries;
CREATE POLICY "Public read timetable" ON public.timetable_entries FOR SELECT USING (true);
CREATE POLICY "Manage timetable" ON public.timetable_entries FOR ALL USING (true) WITH CHECK (true);

-- ------------------------------------------------------------------------------
-- 3. SCHOOL SETTINGS SEED (Official Sisowath High School Data)
-- ------------------------------------------------------------------------------
INSERT INTO public.school_settings (
    id,
    school_name_kh,
    school_name_en,
    school_code,
    ministry_line_kh,
    department_line_kh,
    district_line_kh,
    principal_name_kh,
    motto_kh,
    address_code
) VALUES (
    '4db01833-997d-42b4-a8f1-2647b25fc062',
    'វិទ្យាល័យ ព្រះស៊ីសុវត្ថិ',
    'Preah Sisowath High School',
    'SIS-2026-PP',
    'ក្រសួងអប់រំ យុវជន និងកីឡា',
    'មន្ទីរអប់រំ យុវជន និងកីឡា រាជធានីភ្នំពេញ',
    'ការិយាល័យអប់រំ យុវជន និងកីឡា នៃរដ្ឋបាលខណ្ឌដូនពេញ',
    'សួង វ៉ាន់ដេត',
    'ជាតិ សាសនា ព្រះមហាក្សត្រ',
    '12020901'
)
ON CONFLICT (id) DO UPDATE SET
    school_name_kh = EXCLUDED.school_name_kh,
    school_name_en = EXCLUDED.school_name_en,
    school_code = EXCLUDED.school_code,
    ministry_line_kh = EXCLUDED.ministry_line_kh,
    department_line_kh = EXCLUDED.department_line_kh,
    district_line_kh = EXCLUDED.district_line_kh,
    principal_name_kh = EXCLUDED.principal_name_kh,
    motto_kh = EXCLUDED.motto_kh;

-- ------------------------------------------------------------------------------
-- 4. ACADEMIC YEAR 2026-2027 & TERMS
-- ------------------------------------------------------------------------------
INSERT INTO public.academic_years (id, year_name, is_current, start_date, end_date)
VALUES ('b0000000-0000-0000-0000-000000000001', '2026-2027', true, '2026-10-01', '2027-08-31')
ON CONFLICT (year_name) DO UPDATE SET is_current = true;

INSERT INTO public.academic_terms (id, academic_year_id, term_number, term_name_kh, start_date, end_date) VALUES
('c0000000-0000-0000-0000-000000000001', 'b0000000-0000-0000-0000-000000000001', 1, 'ឆមាសទី ១', '2026-10-01', '2027-02-28'),
('c0000000-0000-0000-0000-000000000002', 'b0000000-0000-0000-0000-000000000001', 2, 'ឆមាសទី ២', '2027-03-01', '2027-08-31')
ON CONFLICT (academic_year_id, term_number) DO NOTHING;

-- Term Months (Using exact constraint uq_term_month on (academic_term_id, month_number))
INSERT INTO public.term_months (academic_term_id, month_number, month_name_kh, is_semester_exam, display_order) VALUES
('c0000000-0000-0000-0000-000000000001', 10, 'ខែតុលា', false, 1),
('c0000000-0000-0000-0000-000000000001', 11, 'ខែវិច្ឆិកា', false, 2),
('c0000000-0000-0000-0000-000000000001', 12, 'ខែធ្នូ', false, 3),
('c0000000-0000-0000-0000-000000000001', 1, 'ខែមករា', false, 4),
('c0000000-0000-0000-0000-000000000001', 2, 'ប្រឡងឆមាសទី ១', true, 5),
('c0000000-0000-0000-0000-000000000002', 3, 'ខែមីនា', false, 1),
('c0000000-0000-0000-0000-000000000002', 4, 'ខែមេសា', false, 2),
('c0000000-0000-0000-0000-000000000002', 5, 'ខែឧសភា', false, 3),
('c0000000-0000-0000-0000-000000000002', 6, 'ខែមិថុនា', false, 4),
('c0000000-0000-0000-0000-000000000002', 7, 'ប្រឡងឆមាសទី ២', true, 5)
ON CONFLICT (academic_term_id, month_number) DO UPDATE SET
    month_name_kh = EXCLUDED.month_name_kh,
    is_semester_exam = EXCLUDED.is_semester_exam,
    display_order = EXCLUDED.display_order;

-- ------------------------------------------------------------------------------
-- 5. TEACHER & STAFF PROFILES
-- ------------------------------------------------------------------------------
INSERT INTO public.profiles (
    id, full_name_kh, full_name_en, role, is_teacher, gender, dob, phone,
    framework_code, rank_level, salary_grade, joined_date, address_code
) VALUES
(
    'e0000000-0000-0000-0000-000000000001',
    'ម៉ៅ វុទ្ធី',
    'Mao Vuthy',
    'teacher',
    true,
    'ប្រុស',
    '1982-04-12',
    '098 555 444',
    'ក្របខណ្ឌគ្រូបង្រៀនកម្រិតឧត្តម',
    'វរមន្ត្រី',
    'ក.១.១ (ថ្នាក់លេខ ១)',
    '2008-10-01',
    '12020901'
),
(
    'e0000000-0000-0000-0000-000000000002',
    'សួង ចិន្តា',
    'Suong Chenda',
    'teacher',
    true,
    'ស្រី',
    '1986-08-25',
    '012 222 333',
    'ក្របខណ្ឌគ្រូបង្រៀនកម្រិតឧត្តម',
    'អនុមន្ត្រី',
    'ក.១.៣ (ថ្នាក់លេខ ៣)',
    '2012-10-01',
    '12010101'
),
(
    'e0000000-0000-0000-0000-000000000003',
    'គង់ វណ្ណារ៉ា',
    'Kong Vannara',
    'teacher',
    true,
    'ប្រុស',
    '1990-11-15',
    '015 999 888',
    'ក្របខណ្ឌគ្រូបង្រៀនកម្រិតមូលដ្ឋាន',
    'មន្ត្រីក្រមការ',
    'ក.២.១ (ថ្នាក់លេខ ១)',
    '2015-10-01',
    '12030101'
),
(
    'e0000000-0000-0000-0000-000000000004',
    'កែវ ពិសិដ្ឋ',
    'Keo Piseth',
    'teacher',
    true,
    'ប្រុស',
    '1985-02-18',
    '077 444 111',
    'ក្របខណ្ឌគ្រូបង្រៀនកម្រិតឧត្តម',
    'វរមន្ត្រី',
    'ក.១.២ (ថ្នាក់លេខ ២)',
    '2010-10-01',
    '12040101'
),
(
    'e0000000-0000-0000-0000-000000000005',
    'ទូច វណ្ណនី',
    'Touch Vannny',
    'teacher',
    true,
    'ស្រី',
    '1988-06-30',
    '097 888 222',
    'ក្របខណ្ឌគ្រូបង្រៀនកម្រិតមូលដ្ឋាន',
    'អនុមន្ត្រី',
    'ក.២.២ (ថ្នាក់លេខ ២)',
    '2013-10-01',
    '12050101'
),
(
    'e0000000-0000-0000-0000-000000000006',
    'សោម ចរិយា',
    'Som Chariya',
    'teacher',
    true,
    'ស្រី',
    '1992-09-10',
    '088 123 456',
    'ក្របខណ្ឌគ្រូបង្រៀនកម្រិតមូលដ្ឋាន',
    'មន្ត្រីក្រមការ',
    'ក.២.៣ (ថ្នាក់លេខ ៣)',
    '2017-10-01',
    '12060101'
),
(
    'e0000000-0000-0000-0000-000000000099',
    'សួង វ៉ាន់ដេត (Super Admin)',
    'Soung Vandeth',
    'admin',
    true,
    'ប្រុស',
    '1975-01-01',
    '012 888 999',
    'ក្របខណ្ឌឧត្តម',
    'ឧត្តមមន្ត្រី',
    'ក.១.១ (ថ្នាក់លេខ ១)',
    '2000-10-01',
    '12020901'
)
ON CONFLICT (id) DO UPDATE SET
    full_name_kh = EXCLUDED.full_name_kh,
    full_name_en = EXCLUDED.full_name_en,
    phone = EXCLUDED.phone;

-- ------------------------------------------------------------------------------
-- 6. CLASSES TABLE
-- ------------------------------------------------------------------------------
INSERT INTO public.classes (id, class_name, academic_year_id, grade_level, homeroom_teacher_id, room_number) VALUES
('f0000000-0000-0000-0000-000000000001', '7A', 'b0000000-0000-0000-0000-000000000001', 7, 'e0000000-0000-0000-0000-000000000001', 'B201'),
('f0000000-0000-0000-0000-000000000002', '7B', 'b0000000-0000-0000-0000-000000000001', 7, 'e0000000-0000-0000-0000-000000000002', 'B202'),
('f0000000-0000-0000-0000-000000000003', '8A', 'b0000000-0000-0000-0000-000000000001', 8, 'e0000000-0000-0000-0000-000000000004', 'B301'),
('f0000000-0000-0000-0000-000000000004', '8B', 'b0000000-0000-0000-0000-000000000001', 8, 'e0000000-0000-0000-0000-000000000005', 'B302'),
('f0000000-0000-0000-0000-000000000005', '9A', 'b0000000-0000-0000-0000-000000000001', 9, 'e0000000-0000-0000-0000-000000000003', 'B401'),
('f0000000-0000-0000-0000-000000000006', '9B', 'b0000000-0000-0000-0000-000000000001', 9, 'e0000000-0000-0000-0000-000000000006', 'B402')
ON CONFLICT (class_name, academic_year_id) DO UPDATE SET
    room_number = EXCLUDED.room_number,
    homeroom_teacher_id = EXCLUDED.homeroom_teacher_id;

-- ------------------------------------------------------------------------------
-- 7. STUDENTS TABLE (Sample 14 Sisowath Students)
-- ------------------------------------------------------------------------------
INSERT INTO public.students (
    id, student_code, name_kh, name_en, gender, dob, class_id, status,
    contact_number, father_name, mother_name, place_of_birth_code, current_address_code, note
) VALUES
(
    '01000000-0000-0000-0000-000000000001',
    'STU20260001',
    'សុខ សម្បត្តិ',
    'Sok Sambath',
    'ប្រុស',
    '2011-05-15',
    'f0000000-0000-0000-0000-000000000001',
    'active',
    '012 345 678',
    'សុខ វណ្ណា',
    'ជា សុខា',
    '12',
    '12020901',
    'សិស្សពូកែគណិតវិទ្យា'
),
(
    '01000000-0000-0000-0000-000000000002',
    'STU20260002',
    'ចាន់ មុនីរ័ត្ន',
    'Chan Monyrath',
    'ស្រី',
    '2011-08-20',
    'f0000000-0000-0000-0000-000000000001',
    'active',
    '098 765 432',
    'ចាន់ សារ៉េត',
    'អ៊ុំ ម៉ាលី',
    '08',
    '12020901',
    'ប្រធានថ្នាក់'
),
(
    '01000000-0000-0000-0000-000000000003',
    'STU20260003',
    'ហេង វាសនា',
    'Heng Veasna',
    'ប្រុស',
    '2011-03-10',
    'f0000000-0000-0000-0000-000000000002',
    'active',
    '077 112 233',
    'ហេង គឹមសាន',
    'សេង ផល្លា',
    '14',
    '12020901',
    NULL
),
(
    '01000000-0000-0000-0000-000000000004',
    'STU20260004',
    'ម៉ៅ សុភា',
    'Mao Sophear',
    'ស្រី',
    '2011-12-05',
    'f0000000-0000-0000-0000-000000000002',
    'active',
    '089 445 566',
    'ម៉ៅ វិបុល',
    'ប៉ែន ពិសី',
    '03',
    '12020901',
    'អនុប្រធានថ្នាក់'
),
(
    '01000000-0000-0000-0000-000000000005',
    'STU20260005',
    'ឡុង ចាន់ថន',
    'Long Chanthon',
    'ប្រុស',
    '2010-07-22',
    'f0000000-0000-0000-0000-000000000003',
    'active',
    '015 889 900',
    'ឡុង សុធា',
    'ម៉ែន រីណា',
    '07',
    '12020901',
    NULL
),
(
    '01000000-0000-0000-0000-000000000006',
    'STU20260006',
    'ជា សុខលាភ',
    'Chea Sokleap',
    'ស្រី',
    '2010-09-18',
    'f0000000-0000-0000-0000-000000000003',
    'active',
    '011 223 344',
    'ជា បូរ៉ា',
    'គង់ ស្រីមុំ',
    '21',
    '12020901',
    NULL
),
(
    '01000000-0000-0000-0000-000000000007',
    'STU20260007',
    'រ័ត្ន វិសាល',
    'Roth Visal',
    'ប្រុស',
    '2009-02-14',
    'f0000000-0000-0000-0000-000000000005',
    'active',
    '069 778 899',
    'រ័ត្ន ធីតា',
    'កែវ សោភា',
    '12',
    '12020901',
    'សិស្សពូកែរូបវិទ្យា'
),
(
    '01000000-0000-0000-0000-000000000008',
    'STU20260008',
    'អ៊ុង កល្យាណ',
    'Oung Kalyan',
    'ស្រី',
    '2009-11-30',
    'f0000000-0000-0000-0000-000000000005',
    'active',
    '093 334 455',
    'អ៊ុង វុទ្ធី',
    'យិន សុវណ្ណ',
    '02',
    '12020901',
    NULL
),
(
    '01000000-0000-0000-0000-000000000009',
    'STU20260009',
    'លឹម គង់ហេង',
    'Lim Kongheng',
    'ប្រុស',
    '2011-04-11',
    'f0000000-0000-0000-0000-000000000001',
    'active',
    '012 998 877',
    'លឹម សុវណ្ណ',
    'ថន វណ្ណា',
    '12',
    '12020901',
    NULL
),
(
    '01000000-0000-0000-0000-000000000010',
    'STU20260010',
    'ទេព កល្យាណ',
    'Tep Kalyan',
    'ស្រី',
    '2011-09-09',
    'f0000000-0000-0000-0000-000000000001',
    'active',
    '098 112 244',
    'ទេព វីរៈ',
    'ស្រី ពៅ',
    '12',
    '12020901',
    NULL
),
(
    '01000000-0000-0000-0000-000000000011',
    'STU20260011',
    'ម៉ែន រស្មី',
    'Men Reaksmey',
    'ប្រុស',
    '2011-06-18',
    'f0000000-0000-0000-0000-000000000001',
    'active',
    '087 665 544',
    'ម៉ែន ផល',
    'ហេង សារ៉ាត់',
    '12',
    '12020901',
    NULL
),
(
    '01000000-0000-0000-0000-000000000012',
    'STU20260012',
    'សំអុល មុន្នីកា',
    'Samol Monika',
    'ស្រី',
    '2011-01-25',
    'f0000000-0000-0000-0000-000000000001',
    'active',
    '010 334 455',
    'សំអុល សុធារិទ្ធ',
    'អ៊ុក សុជាតា',
    '12',
    '12020901',
    NULL
),
(
    '01000000-0000-0000-0000-000000000013',
    'STU20260013',
    'ស៊ន វ៉ាន់ដា',
    'Sorn Vanda',
    'ប្រុស',
    '2011-10-12',
    'f0000000-0000-0000-0000-000000000001',
    'active',
    '096 778 899',
    'ស៊ន ចាន់ដា',
    'យន់ ពិសី',
    '12',
    '12020901',
    NULL
),
(
    '01000000-0000-0000-0000-000000000014',
    'STU20260014',
    'អ៊ុំ ស្រីនិច',
    'Oum Sreynich',
    'ស្រី',
    '2011-07-07',
    'f0000000-0000-0000-0000-000000000001',
    'active',
    '012 445 566',
    'អ៊ុំ ចាន់ឌី',
    'ម៉ៅ ស្រីពៅ',
    '12',
    '12020901',
    NULL
)
ON CONFLICT (student_code) DO UPDATE SET
    name_kh = EXCLUDED.name_kh,
    name_en = EXCLUDED.name_en,
    class_id = EXCLUDED.class_id,
    dob = EXCLUDED.dob;

-- ------------------------------------------------------------------------------
-- 8. TEACHER ASSIGNMENTS SEED (Using dynamic subject lookup)
-- ------------------------------------------------------------------------------
INSERT INTO public.teacher_assignments (teacher_id, class_id, subject_id) VALUES
-- ម៉ៅ វុទ្ធី (t1) -> 7A (Math, Phys), 7B (Math)
('e0000000-0000-0000-0000-000000000001', 'f0000000-0000-0000-0000-000000000001', (SELECT id FROM public.subjects WHERE code = 'MATH')),
('e0000000-0000-0000-0000-000000000001', 'f0000000-0000-0000-0000-000000000001', (SELECT id FROM public.subjects WHERE code = 'PHYS')),
('e0000000-0000-0000-0000-000000000001', 'f0000000-0000-0000-0000-000000000002', (SELECT id FROM public.subjects WHERE code = 'MATH')),

-- សួង ចិន្តា (t2) -> 7A (Khmer), 7B (Khmer, Hist)
('e0000000-0000-0000-0000-000000000002', 'f0000000-0000-0000-0000-000000000001', (SELECT id FROM public.subjects WHERE code = 'KHM')),
('e0000000-0000-0000-0000-000000000002', 'f0000000-0000-0000-0000-000000000002', (SELECT id FROM public.subjects WHERE code = 'KHM')),
('e0000000-0000-0000-0000-000000000002', 'f0000000-0000-0000-0000-000000000002', (SELECT id FROM public.subjects WHERE code = 'HIST')),

-- គង់ វណ្ណារ៉ា (t3) -> 7A (English, ICT), 9A (English)
('e0000000-0000-0000-0000-000000000003', 'f0000000-0000-0000-0000-000000000001', (SELECT id FROM public.subjects WHERE code = 'ENG')),
('e0000000-0000-0000-0000-000000000003', 'f0000000-0000-0000-0000-000000000001', (SELECT id FROM public.subjects WHERE code = 'ICT')),
('e0000000-0000-0000-0000-000000000003', 'f0000000-0000-0000-0000-000000000005', (SELECT id FROM public.subjects WHERE code = 'ENG'))
ON CONFLICT (teacher_id, class_id, subject_id) DO NOTHING;

-- ------------------------------------------------------------------------------
-- 9. SAMPLE SCORES (Class 7A - Dynamic term_month lookup)
-- ------------------------------------------------------------------------------
INSERT INTO public.scores (student_id, subject_id, term_month_id, score_value, score_type)
SELECT 
    '01000000-0000-0000-0000-000000000001',
    (SELECT id FROM public.subjects WHERE code = 'MATH'),
    tm.id,
    95.0,
    'monthly'
FROM public.term_months tm
WHERE tm.month_number = 11 OR tm.month_number = 10
ORDER BY tm.month_number ASC
LIMIT 1
ON CONFLICT (student_id, subject_id, term_month_id) DO UPDATE SET score_value = EXCLUDED.score_value;

INSERT INTO public.scores (student_id, subject_id, term_month_id, score_value, score_type)
SELECT 
    '01000000-0000-0000-0000-000000000001',
    (SELECT id FROM public.subjects WHERE code = 'KHM'),
    tm.id,
    88.0,
    'monthly'
FROM public.term_months tm
WHERE tm.month_number = 11 OR tm.month_number = 10
ORDER BY tm.month_number ASC
LIMIT 1
ON CONFLICT (student_id, subject_id, term_month_id) DO UPDATE SET score_value = EXCLUDED.score_value;

INSERT INTO public.scores (student_id, subject_id, term_month_id, score_value, score_type)
SELECT 
    '01000000-0000-0000-0000-000000000002',
    (SELECT id FROM public.subjects WHERE code = 'MATH'),
    tm.id,
    90.0,
    'monthly'
FROM public.term_months tm
WHERE tm.month_number = 11 OR tm.month_number = 10
ORDER BY tm.month_number ASC
LIMIT 1
ON CONFLICT (student_id, subject_id, term_month_id) DO UPDATE SET score_value = EXCLUDED.score_value;

INSERT INTO public.scores (student_id, subject_id, term_month_id, score_value, score_type)
SELECT 
    '01000000-0000-0000-0000-000000000002',
    (SELECT id FROM public.subjects WHERE code = 'KHM'),
    tm.id,
    94.0,
    'monthly'
FROM public.term_months tm
WHERE tm.month_number = 11 OR tm.month_number = 10
ORDER BY tm.month_number ASC
LIMIT 1
ON CONFLICT (student_id, subject_id, term_month_id) DO UPDATE SET score_value = EXCLUDED.score_value;

-- ------------------------------------------------------------------------------
-- 10. SAMPLE ATTENDANCE (Class 7A - Today)
-- ------------------------------------------------------------------------------
INSERT INTO public.attendance (student_id, date, status) VALUES
('01000000-0000-0000-0000-000000000001', CURRENT_DATE, 'present'),
('01000000-0000-0000-0000-000000000002', CURRENT_DATE, 'present'),
('01000000-0000-0000-0000-000000000009', CURRENT_DATE, 'absent_permission'),
('01000000-0000-0000-0000-000000000010', CURRENT_DATE, 'present'),
('01000000-0000-0000-0000-000000000011', CURRENT_DATE, 'present'),
('01000000-0000-0000-0000-000000000012', CURRENT_DATE, 'present'),
('01000000-0000-0000-0000-000000000013', CURRENT_DATE, 'absent_no_permission'),
('01000000-0000-0000-0000-000000000014', CURRENT_DATE, 'present')
ON CONFLICT (student_id, date) DO UPDATE SET
    status = EXCLUDED.status;
