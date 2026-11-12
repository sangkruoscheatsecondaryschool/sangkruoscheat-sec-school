# Phase 1: Database Schema & RPC Architecture (Supabase / PostgreSQL)

This directory contains the complete database migration files and SQL logic for the Cambodian School Management System.

---

## 📁 Migration Structure

- [20261108000001_initial_schema.sql](file:///d:/project/school-management-vite/supabase/migrations/20261108000001_initial_schema.sql):
  - Extensions (`uuid-ossp`, `pgcrypto`)
  - Enums (`user_role`, `student_status`, `score_type_enum`, `attendance_status`, `session_type_enum`)
  - Core Tables: `profiles`, `subjects`, `academic_years`, `academic_terms`, `term_months`, `classes`, `students`, `subject_grade_configs`, `scores`, `attendance`, `teacher_assignments`, `periods`, `timetable_entries`, `school_settings`
  - Automated triggers: Timetable teacher collision prevention (`check_teacher_timetable_conflict`), single active academic year, and `updated_at` timestamps.

- [20261108000002_addresses_and_helpers.sql](file:///d:/project/school-management-vite/supabase/migrations/20261108000002_addresses_and_helpers.sql):
  - Administrative address code system (`2` chars = Province, `4` chars = District, `6` chars = Commune, `8` chars = Village).
  - PostgreSQL function `resolve_address(code)` returning the hierarchical Khmer address string.
  - PostgreSQL function `resolve_address_details(code)` returning a JSON object for frontend cascading pickers.
  - RPC `get_administrative_children(parent_code)` for step-by-step cascading dropdown loading.

- [20261108000003_rls_policies.sql](file:///d:/project/school-management-vite/supabase/migrations/20261108000003_rls_policies.sql):
  - Row Level Security (RLS) enabled on all 15 tables.
  - Security Definer helper functions: `current_user_role()`, `is_admin()`, `is_admin_or_principal()`, `is_teacher()`, `is_assigned_to_class_subject()`, `is_homeroom_for_class()`, `is_assigned_to_class()`.
  - Database-level trigger `prevent_unauthorized_role_change()` preventing any non-Super Admin from updating user roles in `profiles`.
  - Granular policies separating Super Admin, Principal/Assistant, Teacher, Librarian, and Public Portal.

- [20261108000004_grading_and_calculation_rpcs.sql](file:///d:/project/school-management-vite/supabase/migrations/20261108000004_grading_and_calculation_rpcs.sql):
  - Grade converters: `get_khmer_grade()` (>=80 ល្អ, >=65 ល្អបង្គួរ, >=50 មធ្យម, <50 ធ្លាក់) and `get_english_grade()` (A, B, C, D, E, F).
  - Mobile Score Keypad Bulk Upsert RPC: `bulk_upsert_scores()`.
  - Bulk Attendance Upsert RPC: `bulk_upsert_attendance()`.
  - Monthly Ranking RPC: `get_class_monthly_rankings()` calculating raw score sum, normalized average out of 50 `(sum_actual / sum_max) * 50`, percentage, Khmer/English grades, and active student rankings.
  - Semester Ranking RPC: `get_class_semester_rankings()` calculating monthly average, exam average out of 50, semester average `(Monthly + Exam) / 2`, percentage, and semester ranks.
  - Annual Ranking RPC: `get_class_annual_rankings()` calculating `(Semester 1 + Semester 2) / 2` and annual ranks.
  - Public Portal Lookup RPC: `get_public_student_report(p_student_code, p_dob)`: Security Definer function allowing unauthenticated public query of student results, attendance records, school info, and rankings matching exact Student ID and Date of Birth.

- [20261108000005_seed_data.sql](file:///d:/project/school-management-vite/supabase/migrations/20261108000005_seed_data.sql):
  - All 25 official Cambodian provinces & capital with 2-digit NIS codes.
  - Phnom Penh districts, communes, and villages.
  - MoEYS standard high school subjects (Khmer, Math, Physics, Chemistry, Biology, History, Geography, Earth Science, Civics, English, ICT, PE).
  - Subject configurations for Grades 7, 8, and 9.
  - Academic year 2026-2027 with Semester 1 & Semester 2, dynamic monthly and exam configs.
  - Standard morning & afternoon timetable periods.

- [schema_full.sql](file:///d:/project/school-management-vite/supabase/schema_full.sql):
  - Consolidated single-file SQL script ready to run in Supabase SQL Editor.

---

## 🚀 How to Apply to Supabase

### Option 1: Supabase Web Dashboard (Easiest)
1. Open your Supabase Project Dashboard (`https://supabase.com/dashboard/project/<your-project-id>`).
2. Go to **SQL Editor** in the left sidebar.
3. Open or copy the contents of [supabase/schema_full.sql](file:///d:/project/school-management-vite/supabase/schema_full.sql).
4. Paste it into the editor and click **Run**.

### Option 2: Supabase CLI (Local Development)
```bash
npx supabase db push
# or
npx supabase migration up
```
