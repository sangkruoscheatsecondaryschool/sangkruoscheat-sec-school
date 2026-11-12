-- ==============================================================================
-- 05_SEED_DATA.SQL
-- Seed Data: Provinces of Cambodia, School Settings, Subjects, Academic Calendar
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. CAMBODIA 25 PROVINCES & CAPITAL (Official NIS 2-digit codes)
-- ------------------------------------------------------------------------------
INSERT INTO public.administrative_addresses (code, name_kh, name_en, type, parent_code) VALUES
('01', 'ខេត្តបន្ទាយមានជ័យ', 'Banteay Meanchey', 'province', NULL),
('02', 'ខេត្តបាត់ដំបង', 'Battambang', 'province', NULL),
('03', 'ខេត្តកំពង់ចាម', 'Kampong Cham', 'province', NULL),
('04', 'ខេត្តកំពង់ឆ្នាំង', 'Kampong Chhnang', 'province', NULL),
('05', 'ខេត្តកំពង់ស្ពឺ', 'Kampong Speu', 'province', NULL),
('06', 'ខេត្តកំពង់ធំ', 'Kampong Thom', 'province', NULL),
('07', 'ខេត្តកំពត', 'Kampot', 'province', NULL),
('08', 'ខេត្តកណ្តាល', 'Kandal', 'province', NULL),
('09', 'ខេត្តកោះកុង', 'Koh Kong', 'province', NULL),
('10', 'ខេត្តក្រចេះ', 'Kratie', 'province', NULL),
('11', 'ខេត្តមណ្ឌលគិរី', 'Mondul Kiri', 'province', NULL),
('12', 'រាជធានីភ្នំពេញ', 'Phnom Penh', 'province', NULL),
('13', 'ខេត្តព្រះវិហារ', 'Preah Vihear', 'province', NULL),
('14', 'ខេត្តព្រៃវែង', 'Prey Veng', 'province', NULL),
('15', 'ខេត្តពោធិ៍សាត់', 'Pursat', 'province', NULL),
('16', 'ខេត្តរតនគិរី', 'Ratanak Kiri', 'province', NULL),
('17', 'ខេត្តសៀមរាប', 'Siem Reap', 'province', NULL),
('18', 'ខេត្តព្រះសីហនុ', 'Preah Sihanouk', 'province', NULL),
('19', 'ខេត្តស្ទឹងត្រែង', 'Stung Treng', 'province', NULL),
('20', 'ខេត្តស្វាយរៀង', 'Svay Rieng', 'province', NULL),
('21', 'ខេត្តតាកែវ', 'Takeo', 'province', NULL),
('22', 'ខេត្តឧត្តរមានជ័យ', 'Oddar Meanchey', 'province', NULL),
('23', 'ខេត្តកែប', 'Kep', 'province', NULL),
('24', 'ខេត្តបៃលិន', 'Pailin', 'province', NULL),
('25', 'ខេត្តត្បូងឃ្មុំ', 'Tboung Khmum', 'province', NULL)
ON CONFLICT (code) DO UPDATE SET name_kh = EXCLUDED.name_kh, name_en = EXCLUDED.name_en;

-- Sample Districts for Phnom Penh ('12')
INSERT INTO public.administrative_addresses (code, name_kh, name_en, type, parent_code) VALUES
('1201', 'ខណ្ឌចំការមន', 'Khan Chamkar Mon', 'district', '12'),
('1202', 'ខណ្ឌដូនពេញ', 'Khan Daun Penh', 'district', '12'),
('1203', 'ខណ្ឌ៧មករា', 'Khan 7 Makara', 'district', '12'),
('1204', 'ខណ្ឌទួលគោក', 'Khan Tuol Kouk', 'district', '12'),
('1205', 'ខណ្ឌដង្កោ', 'Khan Dangkao', 'district', '12'),
('1206', 'ខណ្ឌមានជ័យ', 'Khan Mean Chey', 'district', '12'),
('1207', 'ខណ្ឌឫស្សីកែវ', 'Khan Ruessei Kaev', 'district', '12'),
('1208', 'ខណ្ឌសែនសុខ', 'Khan Saensokh', 'district', '12'),
('1209', 'ខណ្ឌពោធិ៍សែនជ័យ', 'Khan Pur Senchey', 'district', '12'),
('1210', 'ខណ្ឌជ្រោយចង្វារ', 'Khan Chrouy Changvar', 'district', '12'),
('1211', 'ខណ្ឌព្រែកព្នៅ', 'Khan Praek Pnov', 'district', '12'),
('1212', 'ខណ្ឌច្បារអំពៅ', 'Khan Chbar Ampov', 'district', '12'),
('1213', 'ខណ្ឌបឹងកេងកង', 'Khan Boeng Keng Kang', 'district', '12'),
('1214', 'ខណ្ឌកំបូល', 'Khan Kamboul', 'district', '12')
ON CONFLICT (code) DO NOTHING;

-- Sample Communes for Khan Chamkar Mon ('1201')
INSERT INTO public.administrative_addresses (code, name_kh, name_en, type, parent_code) VALUES
('120101', 'សង្កាត់ទន្លេបាសាក់', 'Sangkat Tonle Bassac', 'commune', '1201'),
('120102', 'សង្កាត់ទួលទំពូងទី១', 'Sangkat Tuol Tumpung 1', 'commune', '1201'),
('120103', 'សង្កាត់ទួលទំពូងទី២', 'Sangkat Tuol Tumpung 2', 'commune', '1201'),
('120104', 'សង្កាត់បឹងត្របែក', 'Sangkat Boeng Trabaek', 'commune', '1201'),
('120105', 'សង្កាត់ផ្សារដើមថ្កូវ', 'Sangkat Phsar Daeum Thkov', 'commune', '1201')
ON CONFLICT (code) DO NOTHING;

-- Sample Villages for Sangkat Tonle Bassac ('120101')
INSERT INTO public.administrative_addresses (code, name_kh, name_en, type, parent_code) VALUES
('12010101', 'ភូមិ១', 'Phum 1', 'village', '120101'),
('12010102', 'ភូមិ២', 'Phum 2', 'village', '120101'),
('12010103', 'ភូមិ៣', 'Phum 3', 'village', '120101'),
('12010104', 'ភូមិ៤', 'Phum 4', 'village', '120101')
ON CONFLICT (code) DO NOTHING;

-- ------------------------------------------------------------------------------
-- 2. DEFAULT SCHOOL SETTINGS
-- ------------------------------------------------------------------------------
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
    'វិទ្យាល័យ ព្រះស៊ីសុវត្ថិ',
    'Preah Sisowath High School',
    'SCH-1202-001',
    'ក្រសួងអប់រំ យុវជន និងកីឡា',
    'មន្ទីរអប់រំ យុវជន និងកីឡា រាជធានីភ្នំពេញ',
    'ការិយាល័យអប់រំ យុវជន និងកីឡា ខណ្ឌដូនពេញ',
    'សួង វ៉ាន់ដេត',
    'ជាតិ សាសនា ព្រះមហាក្សត្រ'
) ON CONFLICT DO NOTHING;

-- ------------------------------------------------------------------------------
-- 3. STANDARD CAMBODIAN CURRICULUM SUBJECTS
-- ------------------------------------------------------------------------------
INSERT INTO public.subjects (id, subject_name, code, display_order) VALUES
('a0000000-0000-0000-0000-000000000001', 'ភាសាខ្មែរ', 'KHM', 1),
('a0000000-0000-0000-0000-000000000002', 'គណិតវិទ្យា', 'MATH', 2),
('a0000000-0000-0000-0000-000000000003', 'រូបវិទ្យា', 'PHYS', 3),
('a0000000-0000-0000-0000-000000000004', 'គីមីវិទ្យា', 'CHEM', 4),
('a0000000-0000-0000-0000-000000000005', 'ជីវវិទ្យា', 'BIO', 5),
('a0000000-0000-0000-0000-000000000006', 'ប្រវត្តិវិទ្យា', 'HIST', 6),
('a0000000-0000-0000-0000-000000000007', 'ភូមិវិទ្យា', 'GEO', 7),
('a0000000-0000-0000-0000-000000000008', 'ផែនដីវិទ្យា', 'EARTH', 8),
('a0000000-0000-0000-0000-000000000009', 'សីលធម៌-ពលរដ្ឋ', 'CIVIC', 9),
('a0000000-0000-0000-0000-000000000010', 'ភាសាអង់គ្លេស', 'ENG', 10),
('a0000000-0000-0000-0000-000000000011', 'ព័ត៌មានវិទ្យា (ICT)', 'ICT', 11),
('a0000000-0000-0000-0000-000000000012', 'កីឡា & អនាម័យ', 'PE', 12)
ON CONFLICT (code) DO UPDATE SET subject_name = EXCLUDED.subject_name;

-- ------------------------------------------------------------------------------
-- 4. SUBJECT GRADE CONFIGURATIONS (Grades 7, 8, 9)
-- Standard secondary school max scores in Cambodia (e.g. 100 for Math/Khmer, 50 for others or 100 uniform)
-- ------------------------------------------------------------------------------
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

-- ------------------------------------------------------------------------------
-- 5. ACADEMIC YEAR 2026-2027 & TERMS
-- ------------------------------------------------------------------------------
INSERT INTO public.academic_years (id, year_name, is_current, start_date, end_date)
VALUES ('b0000000-0000-0000-0000-000000000001', '2026-2027', true, '2026-10-01', '2027-08-31')
ON CONFLICT (year_name) DO UPDATE SET is_current = true;

-- Academic Terms (ឆមាសទី ១ & ឆមាសទី ២)
INSERT INTO public.academic_terms (id, academic_year_id, term_number, term_name_kh, start_date, end_date) VALUES
('c0000000-0000-0000-0000-000000000001', 'b0000000-0000-0000-0000-000000000001', 1, 'ឆមាសទី ១', '2026-10-01', '2027-02-28'),
('c0000000-0000-0000-0000-000000000002', 'b0000000-0000-0000-0000-000000000001', 2, 'ឆមាសទី ២', '2027-03-01', '2027-08-31')
ON CONFLICT (academic_year_id, term_number) DO NOTHING;

-- Term Months for Semester 1: តុលា, វិច្ឆិកា, ធ្នូ, មករា, ប្រឡងឆមាសទី ១
INSERT INTO public.term_months (academic_term_id, month_number, month_name_kh, is_semester_exam, display_order) VALUES
('c0000000-0000-0000-0000-000000000001', 10, 'ខែតុលា', false, 1),
('c0000000-0000-0000-0000-000000000001', 11, 'ខែវិច្ឆិកា', false, 2),
('c0000000-0000-0000-0000-000000000001', 12, 'ខែធ្នូ', false, 3),
('c0000000-0000-0000-0000-000000000001', 1, 'ខែមករា', false, 4),
('c0000000-0000-0000-0000-000000000001', 2, 'ប្រឡងឆមាសទី ១', true, 5)
ON CONFLICT (academic_term_id, month_number) DO NOTHING;

-- Term Months for Semester 2: កុម្ភៈ, មីនា, មេសា, ឧសភា, ប្រឡងឆមាសទី ២
INSERT INTO public.term_months (academic_term_id, month_number, month_name_kh, is_semester_exam, display_order) VALUES
('c0000000-0000-0000-0000-000000000002', 3, 'ខែមីនា', false, 1),
('c0000000-0000-0000-0000-000000000002', 4, 'ខែមេសា', false, 2),
('c0000000-0000-0000-0000-000000000002', 5, 'ខែឧសភា', false, 3),
('c0000000-0000-0000-0000-000000000002', 6, 'ខែមិថុនា', false, 4),
('c0000000-0000-0000-0000-000000000002', 7, 'ប្រឡងឆមាសទី ២', true, 5)
ON CONFLICT (academic_term_id, month_number) DO NOTHING;

-- ------------------------------------------------------------------------------
-- 6. STANDARD PERIODS (Morning & Afternoon)
-- ------------------------------------------------------------------------------
INSERT INTO public.periods (academic_year_id, period_number, start_time, end_time, label, session_type) VALUES
('b0000000-0000-0000-0000-000000000001', 1, '07:00:00', '07:50:00', 'ម៉ោងទី ១ (ព្រឹក)', 'morning'),
('b0000000-0000-0000-0000-000000000001', 2, '07:55:00', '08:45:00', 'ម៉ោងទី ២ (ព្រឹក)', 'morning'),
('b0000000-0000-0000-0000-000000000001', 3, '09:00:00', '09:50:00', 'ម៉ោងទី ៣ (ព្រឹក)', 'morning'),
('b0000000-0000-0000-0000-000000000001', 4, '09:55:00', '10:45:00', 'ម៉ោងទី ៤ (ព្រឹក)', 'morning'),
('b0000000-0000-0000-0000-000000000001', 5, '10:50:00', '11:40:00', 'ម៉ោងទី ៥ (ព្រឹក)', 'morning'),

('b0000000-0000-0000-0000-000000000001', 1, '13:00:00', '13:50:00', 'ម៉ោងទី ១ (រសៀល)', 'afternoon'),
('b0000000-0000-0000-0000-000000000001', 2, '13:55:00', '14:45:00', 'ម៉ោងទី ២ (រសៀល)', 'afternoon'),
('b0000000-0000-0000-0000-000000000001', 3, '15:00:00', '15:50:00', 'ម៉ោងទី ៣ (រសៀល)', 'afternoon'),
('b0000000-0000-0000-0000-000000000001', 4, '15:55:00', '16:45:00', 'ម៉ោងទី ៤ (រសៀល)', 'afternoon'),
('b0000000-0000-0000-0000-000000000001', 5, '16:50:00', '17:40:00', 'ម៉ោងទី ៥ (រសៀល)', 'afternoon')
ON CONFLICT (academic_year_id, session_type, period_number) DO NOTHING;
