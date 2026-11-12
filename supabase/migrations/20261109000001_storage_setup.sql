-- ==============================================================================
-- Migration: 20261109000001_storage_setup.sql
-- Setup Supabase Storage Bucket for School Assets (Logo, Photos, Badges)
-- ==============================================================================

-- 1. Create 'school-assets' public bucket if not already exists
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
    'school-assets',
    'school-assets',
    true,
    5242880, -- 5MB limit
    ARRAY['image/png', 'image/jpeg', 'image/jpg', 'image/svg+xml', 'image/webp']
)
ON CONFLICT (id) DO UPDATE SET 
    public = true,
    file_size_limit = 5242880,
    allowed_mime_types = ARRAY['image/png', 'image/jpeg', 'image/jpg', 'image/svg+xml', 'image/webp'];

-- 2. Drop any previous conflicting policies on school-assets to ensure clean slate
DROP POLICY IF EXISTS "Public read access to school assets" ON storage.objects;
DROP POLICY IF EXISTS "Anyone can upload school assets" ON storage.objects;
DROP POLICY IF EXISTS "Anyone can update school assets" ON storage.objects;
DROP POLICY IF EXISTS "Anyone can delete school assets" ON storage.objects;

-- 3. Public Read Access Policy: Anyone can view school assets (Logo, etc.)
CREATE POLICY "Public read access to school assets"
    ON storage.objects FOR SELECT
    USING (bucket_id = 'school-assets');

-- 4. Upload Policy: Allow upload to school-assets bucket
CREATE POLICY "Anyone can upload school assets"
    ON storage.objects FOR INSERT
    WITH CHECK (bucket_id = 'school-assets');

-- 5. Update Policy: Allow updates to files in school-assets bucket
CREATE POLICY "Anyone can update school assets"
    ON storage.objects FOR UPDATE
    USING (bucket_id = 'school-assets')
    WITH CHECK (bucket_id = 'school-assets');

-- 6. Delete Policy: Allow deletion of files in school-assets bucket
CREATE POLICY "Anyone can delete school assets"
    ON storage.objects FOR DELETE
    USING (bucket_id = 'school-assets');

-- 7. Ensure school_settings table allows updating logo_url
DROP POLICY IF EXISTS "Allow update school settings logo" ON public.school_settings;
CREATE POLICY "Allow update school settings logo"
    ON public.school_settings FOR UPDATE
    USING (true)
    WITH CHECK (true);
