-- ==============================================================================
-- SALARY POSITIONS & TEACHER SALARY HISTORY SETUP
-- ==============================================================================

-- 1. Create public.salary_positions table
create table if not exists public.salary_positions (
  id uuid not null default gen_random_uuid (),
  cadre_code text not null,
  class_number smallint not null,
  rank_number smallint null,
  display_label text not null,
  sort_order integer not null,
  created_at timestamp with time zone not null default now(),
  constraint salary_positions_pkey primary key (id),
  constraint salary_positions_display_label_key unique (display_label),
  constraint salary_positions_sort_order_key unique (sort_order)
) TABLESPACE pg_default;

-- 2. Create public.teacher_salary_history table
create table if not exists public.teacher_salary_history (
  id uuid not null default gen_random_uuid(),
  teacher_id uuid not null references public.profiles(id) on delete cascade,
  salary_position_id uuid references public.salary_positions(id) on delete set null,
  salary_grade text not null,
  rank_level text,
  effective_date date not null default current_date,
  promotion_type text default 'ឡើងតាមវេន',
  reference_document text,
  notes text,
  created_at timestamp with time zone not null default now(),
  constraint teacher_salary_history_pkey primary key (id)
);

create index if not exists idx_teacher_salary_history_teacher_id on public.teacher_salary_history(teacher_id);
create index if not exists idx_teacher_salary_history_effective_date on public.teacher_salary_history(effective_date desc);

-- 3. Row Level Security (RLS)
alter table public.salary_positions enable row level security;
alter table public.teacher_salary_history enable row level security;

drop policy if exists "Allow read salary_positions" on public.salary_positions;
drop policy if exists "Allow all on salary_positions" on public.salary_positions;
create policy "Allow read salary_positions" on public.salary_positions for select using (true);
create policy "Allow all on salary_positions" on public.salary_positions for all using (true);

drop policy if exists "Allow read teacher_salary_history" on public.teacher_salary_history;
drop policy if exists "Allow all on teacher_salary_history" on public.teacher_salary_history;
create policy "Allow read teacher_salary_history" on public.teacher_salary_history for select using (true);
create policy "Allow all on teacher_salary_history" on public.teacher_salary_history for all using (true);

-- 4. Seed Standard Cambodian Civil Servant Salary Positions
insert into public.salary_positions (cadre_code, class_number, rank_number, display_label, sort_order)
values
  -- ក្របខណ្ឌ ក (ឧត្តម)
  ('ក', 1, 1, 'ក.១.១ (ថ្នាក់លេខ ១)', 1),
  ('ក', 1, 2, 'ក.១.២ (ថ្នាក់លេខ ២)', 2),
  ('ក', 1, 3, 'ក.១.៣ (ថ្នាក់លេខ ៣)', 3),
  ('ក', 1, 4, 'ក.១.៤ (ថ្នាក់លេខ ៤)', 4),
  ('ក', 2, 1, 'ក.២.១ (ថ្នាក់លេខ ១)', 5),
  ('ក', 2, 2, 'ក.២.២ (ថ្នាក់លេខ ២)', 6),
  ('ក', 2, 3, 'ក.២.៣ (ថ្នាក់លេខ ៣)', 7),
  ('ក', 2, 4, 'ក.២.៤ (ថ្នាក់លេខ ៤)', 8),
  ('ក', 3, 1, 'ក.៣.១ (ថ្នាក់លេខ ១)', 9),
  ('ក', 3, 2, 'ក.៣.២ (ថ្នាក់លេខ ២)', 10),
  ('ក', 3, 3, 'ក.៣.៣ (ថ្នាក់លេខ ៣)', 11),
  ('ក', 3, 4, 'ក.៣.៤ (ថ្នាក់លេខ ៤)', 12),
  ('ក', 3, 5, 'ក.៣.៥ (ថ្នាក់លេខ ៥)', 13),
  ('ក', 3, 6, 'ក.៣.៦ (ថ្នាក់លេខ ៦)', 14),

  -- ក្របខណ្ឌ ខ (មូលដ្ឋាន)
  ('ខ', 1, 1, 'ខ.១.១ (ថ្នាក់លេខ ១)', 15),
  ('ខ', 1, 2, 'ខ.១.២ (ថ្នាក់លេខ ២)', 16),
  ('ខ', 1, 3, 'ខ.១.៣ (ថ្នាក់លេខ ៣)', 17),
  ('ខ', 1, 4, 'ខ.១.៤ (ថ្នាក់លេខ ៤)', 18),
  ('ខ', 2, 1, 'ខ.២.១ (ថ្នាក់លេខ ១)', 19),
  ('ខ', 2, 2, 'ខ.២.២ (ថ្នាក់លេខ ២)', 20),
  ('ខ', 2, 3, 'ខ.២.៣ (ថ្នាក់លេខ ៣)', 21),
  ('ខ', 2, 4, 'ខ.២.៤ (ថ្នាក់លេខ ៤)', 22),
  ('ខ', 3, 1, 'ខ.៣.១ (ថ្នាក់លេខ ១)', 23),
  ('ខ', 3, 2, 'ខ.៣.២ (ថ្នាក់លេខ ២)', 24),
  ('ខ', 3, 3, 'ខ.៣.៣ (ថ្នាក់លេខ ៣)', 25),
  ('ខ', 3, 4, 'ខ.៣.៤ (ថ្នាក់លេខ ៤)', 26),
  ('ខ', 3, 5, 'ខ.៣.៥ (ថ្នាក់លេខ ៥)', 27),
  ('ខ', 3, 6, 'ខ.៣.៦ (ថ្នាក់លេខ ៦)', 28),

  -- ក្របខណ្ឌ គ (បឋម)
  ('គ', 1, 1, 'គ.១.១ (ថ្នាក់លេខ ១)', 29),
  ('គ', 1, 2, 'គ.១.២ (ថ្នាក់លេខ ២)', 30),
  ('គ', 1, 3, 'គ.១.៣ (ថ្នាក់លេខ ៣)', 31),
  ('គ', 1, 4, 'គ.១.៤ (ថ្នាក់លេខ ៤)', 32),
  ('គ', 2, 1, 'គ.២.១ (ថ្នាក់លេខ ១)', 33),
  ('គ', 2, 2, 'គ.២.២ (ថ្នាក់លេខ ២)', 34),
  ('គ', 2, 3, 'គ.២.៣ (ថ្នាក់លេខ ៣)', 35),
  ('គ', 2, 4, 'គ.២.៤ (ថ្នាក់លេខ ៤)', 36),
  ('គ', 3, 1, 'គ.៣.១ (ថ្នាក់លេខ ១)', 37),
  ('គ', 3, 2, 'គ.៣.២ (ថ្នាក់លេខ ២)', 38),
  ('គ', 3, 3, 'គ.៣.៣ (ថ្នាក់លេខ ៣)', 39),
  ('គ', 3, 4, 'គ.៣.៤ (ថ្នាក់លេខ ៤)', 40),
  ('គ', 3, 5, 'គ.៣.៥ (ថ្នាក់លេខ ៥)', 41),
  ('គ', 3, 6, 'គ.៣.៦ (ថ្នាក់លេខ ៦)', 42)
on conflict (display_label) do nothing;
