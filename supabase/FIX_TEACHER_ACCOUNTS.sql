-- ==============================================================================
-- FIX_TEACHER_ACCOUNTS.sql (Updated)
-- កែសម្រួល Function ដែលមានស្រាប់ ដើម្បីកុំឱ្យជួប Error 42501 permission denied
-- ==============================================================================

-- ផ្តល់សិទ្ធិលើ schema public ជូន postgres (ការពារករណីបាត់សិទ្ធិ)
GRANT ALL ON SCHEMA public TO postgres;
GRANT USAGE, CREATE ON SCHEMA public TO postgres;

-- ១. កែសម្រួល admin_reset_password (Function នេះមានស្រាប់ក្នុង Database)
-- បើ User មិនទាន់មានក្នុង auth.users វានឹងបង្កើតចូល auth.users ដោយស្វ័យប្រវត្តិ
CREATE OR REPLACE FUNCTION public.admin_reset_password(p_user_id uuid, p_new_password text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions, auth
AS $$
DECLARE
  v_email text;
  v_username text;
  v_caller_role text;
  v_exists boolean;
  v_profile record;
BEGIN
  -- ពិនិត្យសិទ្ធិ៖ អនុញ្ញាតឱ្យទាំង Admin និង Principal (នាយកសាលា) ដំណើរការបាន
  v_caller_role := public.app_user_role();
  IF v_caller_role NOT IN ('admin', 'principal') THEN
    RAISE EXCEPTION 'មានតែ Admin ឬ នាយកសាលា ប៉ុណ្ណោះដែលអាចកំណត់ពាក្យសម្ងាត់បាន';
  END IF;

  IF length(p_new_password) < 6 THEN
    RAISE EXCEPTION 'ពាក្យសម្ងាត់ត្រូវមានយ៉ាងតិច ៦ តួអក្សរ';
  END IF;

  -- ស្វែងរកទិន្នន័យ Profile របស់គ្រូ/បុគ្គលិក
  SELECT * INTO v_profile FROM public.profiles WHERE id = p_user_id;
  IF v_profile.id IS NULL THEN
    RAISE EXCEPTION 'រកមិនឃើញ Profile សម្រាប់ ID នេះទេ';
  END IF;

  -- កំណត់ Username និង Email ប្រសិនបើមិនទាន់មាន
  v_username := lower(trim(COALESCE(v_profile.username, 'teacher_' || substr(p_user_id::text, 1, 8))));
  v_email := lower(trim(COALESCE(v_profile.email, v_username || '@school.local')));
  IF v_email = '' OR v_email IS NULL THEN
    v_email := v_username || '@school.local';
  END IF;

  -- ឆែកមើលថាតើមានក្នុង auth.users រួចហើយឬនៅ
  SELECT EXISTS(SELECT 1 FROM auth.users WHERE id = p_user_id) INTO v_exists;

  IF v_exists THEN
    -- កែប្រែ Password និង Email ក្នុង auth.users
    UPDATE auth.users
    SET 
      encrypted_password = extensions.crypt(p_new_password, extensions.gen_salt('bf')),
      email = v_email,
      updated_at = now()
    WHERE id = p_user_id;

    -- កែប្រែក្នុង auth.identities
    UPDATE auth.identities
    SET 
      identity_data = jsonb_build_object('sub', p_user_id::text, 'email', v_email, 'email_verified', true),
      updated_at = now()
    WHERE user_id = p_user_id;
  ELSE
    -- បង្កើត User ថ្មីក្នុង auth.users ដោយប្រើប្រាស់ ID របស់គ្រូដដែល (មិនបាត់បង់ការចាត់តាំង ឬកាលវិភាគ)
    INSERT INTO auth.users (
      instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
      raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
      confirmation_token, recovery_token, email_change, email_change_token_new
    ) VALUES (
      '00000000-0000-0000-0000-000000000000',
      p_user_id,
      'authenticated',
      'authenticated',
      v_email,
      extensions.crypt(p_new_password, extensions.gen_salt('bf')),
      now(),
      '{"provider":"email","providers":["email"]}'::jsonb,
      '{}'::jsonb,
      now(),
      now(),
      '', '', '', ''
    );

    INSERT INTO auth.identities (
      id, user_id, identity_data, provider, provider_id, last_sign_in_at, created_at, updated_at
    ) VALUES (
      gen_random_uuid(),
      p_user_id,
      jsonb_build_object('sub', p_user_id::text, 'email', v_email, 'email_verified', true),
      'email',
      p_user_id::text,
      now(),
      now(),
      now()
    );
  END IF;

  -- ធ្វើបច្ចុប្បន្នភាពក្នុង public.profiles
  UPDATE public.profiles
  SET 
    email = v_email,
    username = v_username,
    updated_at = now()
  WHERE id = p_user_id;

END;
$$;

-- ២. កែសម្រួល admin_create_user (Function នេះមានស្រាប់ក្នុង Database)
CREATE OR REPLACE FUNCTION public.admin_create_user(
  p_email text,
  p_password text,
  p_username text,
  p_full_name_kh text,
  p_role text DEFAULT 'teacher',
  p_is_teacher boolean DEFAULT true,
  p_phone text DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions, auth
AS $$
DECLARE
  new_id uuid;
  v_caller_role text;
  v_existing_profile record;
BEGIN
  v_caller_role := public.app_user_role();
  IF v_caller_role NOT IN ('admin', 'principal') THEN
    RAISE EXCEPTION 'មានតែ Admin ឬ នាយកសាលា ប៉ុណ្ណោះដែលអាចបង្កើតគណនីបាន';
  END IF;

  IF length(p_password) < 6 THEN
    RAISE EXCEPTION 'ពាក្យសម្ងាត់ត្រូវមានយ៉ាងតិច ៦ តួអក្សរ';
  END IF;

  -- បើមាន profile ដែលមាន username ឬ email នេះរួចហើយ ភ្ជាប់ និង Reset Password តែម្ដង
  SELECT * INTO v_existing_profile FROM public.profiles 
  WHERE lower(username) = lower(trim(p_username)) OR lower(email) = lower(trim(p_email))
  LIMIT 1;

  IF v_existing_profile.id IS NOT NULL THEN
    PERFORM public.admin_reset_password(v_existing_profile.id, p_password);
    UPDATE public.profiles 
    SET full_name_kh = p_full_name_kh, role = p_role::user_role, is_teacher = p_is_teacher, phone = p_phone
    WHERE id = v_existing_profile.id;
    RETURN v_existing_profile.id;
  END IF;

  new_id := gen_random_uuid();

  INSERT INTO auth.users (
    instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
    confirmation_token, recovery_token, email_change, email_change_token_new
  ) VALUES (
    '00000000-0000-0000-0000-000000000000', new_id, 'authenticated', 'authenticated',
    lower(trim(p_email)), extensions.crypt(p_password, extensions.gen_salt('bf')), now(),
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
END;
$$;

-- ៣. ផ្ដល់សិទ្ធិ Execute
GRANT EXECUTE ON FUNCTION public.admin_reset_password(uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_create_user(text, text, text, text, text, boolean, text) TO authenticated;
