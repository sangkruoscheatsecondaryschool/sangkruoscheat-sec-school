-- Run once in Supabase SQL Editor (safe to re-run): school address text for the public footer
ALTER TABLE public.school_settings ADD COLUMN IF NOT EXISTS address_kh TEXT;
