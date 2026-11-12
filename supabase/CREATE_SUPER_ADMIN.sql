-- ==============================================================================
-- CREATE_SUPER_ADMIN.SQL  (contains a password - DO NOT COMMIT / SHARE)
-- Run in Supabase SQL Editor AFTER AUTH_AND_CONFIG_SETUP.sql. Safe to re-run.
-- Delete this file after running.
-- ==============================================================================
DO $$
DECLARE
  v_email    text := 'sangkruoscheatsecondaryschool@gmail.com';
  v_username text := 'skc-admin';
  v_password text := '07020801712';
  v_id       uuid;
BEGIN
  SELECT id INTO v_id FROM auth.users WHERE lower(email) = lower(v_email);

  IF v_id IS NULL THEN
    v_id := gen_random_uuid();
    INSERT INTO auth.users (
      instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
      raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
      confirmation_token, recovery_token, email_change, email_change_token_new
    ) VALUES (
      '00000000-0000-0000-0000-000000000000', v_id, 'authenticated', 'authenticated',
      v_email, extensions.crypt(v_password, extensions.gen_salt('bf')), now(),
      '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb, now(), now(),
      '', '', '', ''
    );
    INSERT INTO auth.identities (id, user_id, identity_data, provider, provider_id, last_sign_in_at, created_at, updated_at)
    VALUES (gen_random_uuid(), v_id,
            jsonb_build_object('sub', v_id::text, 'email', v_email, 'email_verified', true),
            'email', v_id::text, now(), now(), now());
  ELSE
    UPDATE auth.users SET encrypted_password = extensions.crypt(v_password, extensions.gen_salt('bf')),
           email_confirmed_at = COALESCE(email_confirmed_at, now()), updated_at = now()
    WHERE id = v_id;
  END IF;

  INSERT INTO public.profiles (id, full_name_kh, full_name_en, role, is_teacher, username, email)
  VALUES (v_id, 'អ្នកគ្រប់គ្រងប្រព័ន្ធ (Super Admin)', 'Super Admin', 'admin', false, v_username, v_email)
  ON CONFLICT (id) DO UPDATE SET role = 'admin', username = EXCLUDED.username, email = EXCLUDED.email;
END $$;
