-- ==============================================================================
-- 20261112000003_rename_assistant_to_secretary.sql
-- Rename user_role enum value 'assistant' -> 'secretary' (លេខាធិការ)
-- and update RLS helper functions accordingly.
-- Safe & idempotent: can be run multiple times in Supabase SQL Editor.
-- ==============================================================================

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM pg_enum e
    JOIN pg_type t ON e.enumtypid = t.oid
    JOIN pg_namespace n ON t.typnamespace = n.oid
    WHERE n.nspname = 'public' AND t.typname = 'user_role' AND e.enumlabel = 'assistant'
  ) AND NOT EXISTS (
    SELECT 1
    FROM pg_enum e
    JOIN pg_type t ON e.enumtypid = t.oid
    JOIN pg_namespace n ON t.typnamespace = n.oid
    WHERE n.nspname = 'public' AND t.typname = 'user_role' AND e.enumlabel = 'secretary'
  ) THEN
    ALTER TYPE public.user_role RENAME VALUE 'assistant' TO 'secretary';
  END IF;
END $$;

CREATE OR REPLACE FUNCTION public.is_admin_or_principal()
RETURNS BOOLEAN AS $$
    SELECT EXISTS (
        SELECT 1 FROM public.profiles
        WHERE id = auth.uid() AND role::text IN ('admin', 'principal', 'secretary', 'assistant')
    );
$$ LANGUAGE sql STABLE SECURITY DEFINER;

CREATE OR REPLACE FUNCTION public.app_is_staff()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT COALESCE(public.app_user_role() IN ('admin','principal','secretary','assistant','teacher','librarian'), false);
$$;

CREATE OR REPLACE FUNCTION public.app_is_manager()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT COALESCE(public.app_user_role() IN ('admin','principal','secretary','assistant'), false);
$$;
