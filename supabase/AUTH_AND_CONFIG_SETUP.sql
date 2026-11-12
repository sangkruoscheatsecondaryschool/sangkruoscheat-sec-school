-- ==============================================================================
-- AUTH_AND_CONFIG_SETUP.SQL
-- Real authentication + cloud configuration storage (replaces localStorage)
-- Run ONCE in Supabase Dashboard -> SQL Editor (safe to re-run).
-- Run AFTER COMPLETE_SUPABASE_SETUP.sql
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. PROFILES: username + email columns (login by username OR email)
-- ------------------------------------------------------------------------------
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS username TEXT;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS email TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS uq_profiles_username ON public.profiles (lower(username)) WHERE username IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS uq_profiles_email ON public.profiles (lower(email)) WHERE email IS NOT NULL;

-- ------------------------------------------------------------------------------
-- 2. HELPER FUNCTIONS (role checks used by RLS + RPCs)
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.app_user_role()
RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT role::text FROM public.profiles WHERE id = auth.uid();
$$;

CREATE OR REPLACE FUNCTION public.app_is_staff()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT COALESCE(public.app_user_role() IN ('admin','principal','secretary','assistant','teacher','librarian'), false);
$$;

CREATE OR REPLACE FUNCTION public.app_is_manager()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT COALESCE(public.app_user_role() IN ('admin','principal','secretary','assistant'), false);
$$;

-- Resolve a username to its login email (used by the login form)
CREATE OR REPLACE FUNCTION public.get_login_email(p_username text)
RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT email FROM public.profiles WHERE lower(username) = lower(trim(p_username)) LIMIT 1;
$$;
GRANT EXECUTE ON FUNCTION public.get_login_email(text) TO anon, authenticated;

-- ------------------------------------------------------------------------------
-- 3. CLOUD CONFIG STORE (replaces localStorage: calendar presets, drive config,
--    gallery cache, academic years, semester config ...)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.app_kv (
    key TEXT PRIMARY KEY,
    value JSONB NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.app_kv ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "kv read" ON public.app_kv;
DROP POLICY IF EXISTS "kv write" ON public.app_kv;
CREATE POLICY "kv read" ON public.app_kv FOR SELECT USING (true);
CREATE POLICY "kv write" ON public.app_kv FOR ALL TO authenticated
    USING (public.app_is_manager()) WITH CHECK (public.app_is_manager());

-- ------------------------------------------------------------------------------
-- 4. ADMIN USER MANAGEMENT RPCs (only role = admin may call)
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_create_user(
    p_email text, p_password text, p_username text, p_full_name_kh text,
    p_role text, p_is_teacher boolean DEFAULT false, p_phone text DEFAULT NULL
) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions, auth AS $$
DECLARE new_id uuid := gen_random_uuid();
BEGIN
  IF public.app_user_role() IS DISTINCT FROM 'admin' THEN
    RAISE EXCEPTION 'Only super admin can create users';
  END IF;
  IF length(p_password) < 6 THEN RAISE EXCEPTION 'Password must be at least 6 characters'; END IF;

  INSERT INTO auth.users (
    instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
    confirmation_token, recovery_token, email_change, email_change_token_new
  ) VALUES (
    '00000000-0000-0000-0000-000000000000', new_id, 'authenticated', 'authenticated',
    lower(trim(p_email)), crypt(p_password, gen_salt('bf')), now(),
    '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb, now(), now(),
    '', '', '', ''
  );

  INSERT INTO auth.identities (id, user_id, identity_data, provider, provider_id, last_sign_in_at, created_at, updated_at)
  VALUES (gen_random_uuid(), new_id,
          jsonb_build_object('sub', new_id::text, 'email', lower(trim(p_email)), 'email_verified', true),
          'email', new_id::text, now(), now(), now());

  INSERT INTO public.profiles (id, full_name_kh, role, is_teacher, phone, username, email)
  VALUES (new_id, p_full_name_kh, p_role::user_role, p_is_teacher, p_phone, lower(trim(p_username)), lower(trim(p_email)));

  RETURN new_id;
END $$;

CREATE OR REPLACE FUNCTION public.admin_reset_password(p_user_id uuid, p_new_password text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions, auth AS $$
BEGIN
  IF public.app_user_role() IS DISTINCT FROM 'admin' THEN
    RAISE EXCEPTION 'Only super admin can reset passwords';
  END IF;
  IF length(p_new_password) < 6 THEN RAISE EXCEPTION 'Password must be at least 6 characters'; END IF;
  UPDATE auth.users SET encrypted_password = crypt(p_new_password, gen_salt('bf')), updated_at = now()
  WHERE id = p_user_id;
END $$;

CREATE OR REPLACE FUNCTION public.admin_delete_user(p_user_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, auth AS $$
BEGIN
  IF public.app_user_role() IS DISTINCT FROM 'admin' THEN
    RAISE EXCEPTION 'Only super admin can delete users';
  END IF;
  IF p_user_id = auth.uid() THEN RAISE EXCEPTION 'You cannot delete your own account'; END IF;
  DELETE FROM public.profiles WHERE id = p_user_id;
  DELETE FROM auth.users WHERE id = p_user_id;
END $$;

GRANT EXECUTE ON FUNCTION public.admin_create_user(text,text,text,text,text,boolean,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_reset_password(uuid,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_delete_user(uuid) TO authenticated;

-- ------------------------------------------------------------------------------
-- 5. REMOVE DEMO ACCOUNTS (fake seeded staff profiles)
-- ------------------------------------------------------------------------------
DELETE FROM public.profiles WHERE id IN (
  'e0000000-0000-0000-0000-000000000099',
  'e0000000-0000-0000-0000-000000000098',
  'e0000000-0000-0000-0000-000000000097',
  'e0000000-0000-0000-0000-000000000096'
);

-- ------------------------------------------------------------------------------
-- 6. TIGHTEN RLS: reading stays public (public portal), WRITING requires login
-- ------------------------------------------------------------------------------
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['school_settings','profiles','classes','students','subjects',
                           'teacher_assignments','scores','attendance','timetable_entries']
  LOOP
    IF to_regclass('public.' || t) IS NOT NULL THEN
      EXECUTE format('DROP POLICY IF EXISTS "Manage %s" ON public.%I', replace(t,'_',' '), t);
      EXECUTE format('DROP POLICY IF EXISTS "Manage school settings" ON public.%I', t);
      EXECUTE format('DROP POLICY IF EXISTS "Manage profiles" ON public.%I', t);
      EXECUTE format('DROP POLICY IF EXISTS "Manage classes" ON public.%I', t);
      EXECUTE format('DROP POLICY IF EXISTS "Manage students" ON public.%I', t);
      EXECUTE format('DROP POLICY IF EXISTS "Manage subjects" ON public.%I', t);
      EXECUTE format('DROP POLICY IF EXISTS "Manage teacher assignments" ON public.%I', t);
      EXECUTE format('DROP POLICY IF EXISTS "Manage scores" ON public.%I', t);
      EXECUTE format('DROP POLICY IF EXISTS "Manage attendance" ON public.%I', t);
      EXECUTE format('DROP POLICY IF EXISTS "staff write" ON public.%I', t);
      EXECUTE format('CREATE POLICY "staff write" ON public.%I FOR ALL TO authenticated USING (public.app_is_staff()) WITH CHECK (public.app_is_staff())', t);
    END IF;
  END LOOP;
END $$;

-- Storage: only logged-in staff may upload/modify school assets (public read stays)
DROP POLICY IF EXISTS "Anyone can upload school assets" ON storage.objects;
DROP POLICY IF EXISTS "Anyone can update school assets" ON storage.objects;
DROP POLICY IF EXISTS "Anyone can delete school assets" ON storage.objects;
DROP POLICY IF EXISTS "Staff upload school assets" ON storage.objects;
DROP POLICY IF EXISTS "Staff update school assets" ON storage.objects;
DROP POLICY IF EXISTS "Staff delete school assets" ON storage.objects;
CREATE POLICY "Staff upload school assets" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'school-assets' AND public.app_is_staff());
CREATE POLICY "Staff update school assets" ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id = 'school-assets' AND public.app_is_staff()) WITH CHECK (bucket_id = 'school-assets' AND public.app_is_staff());
CREATE POLICY "Staff delete school assets" ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'school-assets' AND public.app_is_staff());
