-- ==============================================================================
-- 02_ADDRESSES_AND_HELPERS.SQL
-- Cambodian Administrative Code Hierarchy & Address Resolution
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. ADMINISTRATIVE ADDRESSES TABLE
-- Code structure:
-- 2 digits: Province / Capital (ខេត្ត / រាជធានី) e.g., '12' = Phnom Penh
-- 4 digits: District / Khan / Krong (ស្រុក / ខណ្ឌ / ក្រុង) e.g., '1201' = Khan Chamkar Mon
-- 6 digits: Commune / Sangkat (ឃុំ / សង្កាត់) e.g., '120101' = Sangkat Tonle Bassac
-- 8 digits: Village (ភូមិ) e.g., '12010101' = Phum 1
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.administrative_addresses (
    code VARCHAR(8) PRIMARY KEY,
    name_kh TEXT NOT NULL,
    name_en TEXT,
    type TEXT NOT NULL CHECK (type IN ('province', 'district', 'commune', 'village')),
    parent_code VARCHAR(8),
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_administrative_parent ON public.administrative_addresses(parent_code);
CREATE INDEX IF NOT EXISTS idx_administrative_type ON public.administrative_addresses(type);

-- ------------------------------------------------------------------------------
-- 2. RESOLVE ADDRESS FUNCTION
-- Returns hierarchical full address in Khmer based on string length (2, 4, 6, 8 chars)
-- Format: "ភូមិ..., ឃុំ/សង្កាត់..., ស្រុក/ខណ្ឌ..., ខេត្ត/រាជធានី..."
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.resolve_address(p_code TEXT)
RETURNS TEXT AS $$
DECLARE
    v_clean_code TEXT;
    v_len INT;
    v_province_code TEXT;
    v_district_code TEXT;
    v_commune_code TEXT;
    v_village_code TEXT;
    
    v_province_name TEXT;
    v_district_name TEXT;
    v_commune_name TEXT;
    v_village_name TEXT;
    
    v_result TEXT := '';
BEGIN
    IF p_code IS NULL OR TRIM(p_code) = '' THEN
        RETURN '';
    END IF;

    v_clean_code := TRIM(p_code);
    v_len := LENGTH(v_clean_code);

    -- Extract level codes
    IF v_len >= 2 THEN
        v_province_code := SUBSTRING(v_clean_code FROM 1 FOR 2);
        SELECT name_kh INTO v_province_name FROM public.administrative_addresses WHERE code = v_province_code;
    END IF;

    IF v_len >= 4 THEN
        v_district_code := SUBSTRING(v_clean_code FROM 1 FOR 4);
        SELECT name_kh INTO v_district_name FROM public.administrative_addresses WHERE code = v_district_code;
    END IF;

    IF v_len >= 6 THEN
        v_commune_code := SUBSTRING(v_clean_code FROM 1 FOR 6);
        SELECT name_kh INTO v_commune_name FROM public.administrative_addresses WHERE code = v_commune_code;
    END IF;

    IF v_len >= 8 THEN
        v_village_code := SUBSTRING(v_clean_code FROM 1 FOR 8);
        SELECT name_kh INTO v_village_name FROM public.administrative_addresses WHERE code = v_village_code;
    END IF;

    -- Build full string from smallest to largest unit
    IF v_village_name IS NOT NULL AND v_village_name <> '' THEN
        v_result := v_village_name;
    END IF;

    IF v_commune_name IS NOT NULL AND v_commune_name <> '' THEN
        IF v_result <> '' THEN
            v_result := v_result || ', ' || v_commune_name;
        ELSE
            v_result := v_commune_name;
        END IF;
    END IF;

    IF v_district_name IS NOT NULL AND v_district_name <> '' THEN
        IF v_result <> '' THEN
            v_result := v_result || ', ' || v_district_name;
        ELSE
            v_result := v_district_name;
        END IF;
    END IF;

    IF v_province_name IS NOT NULL AND v_province_name <> '' THEN
        IF v_result <> '' THEN
            v_result := v_result || ', ' || v_province_name;
        ELSE
            v_result := v_province_name;
        END IF;
    END IF;

    -- If no names were found in lookup table, fall back to returning the code
    IF v_result = '' THEN
        RETURN v_clean_code;
    END IF;

    RETURN v_result;
END;
$$ LANGUAGE plpgsql STABLE;

-- ------------------------------------------------------------------------------
-- 3. STRUCTURED RESOLVE ADDRESS JSON FUNCTION
-- Returns JSON object with each level's details for frontend cascading select
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.resolve_address_details(p_code TEXT)
RETURNS JSONB AS $$
DECLARE
    v_clean_code TEXT;
    v_len INT;
    v_province RECORD;
    v_district RECORD;
    v_commune RECORD;
    v_village RECORD;
BEGIN
    IF p_code IS NULL OR TRIM(p_code) = '' THEN
        RETURN '{}'::jsonb;
    END IF;

    v_clean_code := TRIM(p_code);
    v_len := LENGTH(v_clean_code);

    IF v_len >= 2 THEN
        SELECT code, name_kh, name_en INTO v_province 
        FROM public.administrative_addresses 
        WHERE code = SUBSTRING(v_clean_code FROM 1 FOR 2);
    END IF;

    IF v_len >= 4 THEN
        SELECT code, name_kh, name_en INTO v_district 
        FROM public.administrative_addresses 
        WHERE code = SUBSTRING(v_clean_code FROM 1 FOR 4);
    END IF;

    IF v_len >= 6 THEN
        SELECT code, name_kh, name_en INTO v_commune 
        FROM public.administrative_addresses 
        WHERE code = SUBSTRING(v_clean_code FROM 1 FOR 6);
    END IF;

    IF v_len >= 8 THEN
        SELECT code, name_kh, name_en INTO v_village 
        FROM public.administrative_addresses 
        WHERE code = SUBSTRING(v_clean_code FROM 1 FOR 8);
    END IF;

    RETURN jsonb_build_object(
        'code', v_clean_code,
        'full_name_kh', public.resolve_address(v_clean_code),
        'province', CASE WHEN v_province.code IS NOT NULL THEN jsonb_build_object('code', v_province.code, 'name_kh', v_province.name_kh, 'name_en', v_province.name_en) ELSE NULL END,
        'district', CASE WHEN v_district.code IS NOT NULL THEN jsonb_build_object('code', v_district.code, 'name_kh', v_district.name_kh, 'name_en', v_district.name_en) ELSE NULL END,
        'commune', CASE WHEN v_commune.code IS NOT NULL THEN jsonb_build_object('code', v_commune.code, 'name_kh', v_commune.name_kh, 'name_en', v_commune.name_en) ELSE NULL END,
        'village', CASE WHEN v_village.code IS NOT NULL THEN jsonb_build_object('code', v_village.code, 'name_kh', v_village.name_kh, 'name_en', v_village.name_en) ELSE NULL END
    );
END;
$$ LANGUAGE plpgsql STABLE;

-- ------------------------------------------------------------------------------
-- 4. RPC: GET ADMINISTRATIVE CHILDREN (For Cascading Dropdowns)
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_administrative_children(p_parent_code TEXT DEFAULT NULL)
RETURNS TABLE (
    code VARCHAR(8),
    name_kh TEXT,
    name_en TEXT,
    type TEXT,
    parent_code VARCHAR(8)
) AS $$
BEGIN
    IF p_parent_code IS NULL OR p_parent_code = '' THEN
        RETURN QUERY
        SELECT a.code, a.name_kh, a.name_en, a.type, a.parent_code
        FROM public.administrative_addresses a
        WHERE a.type = 'province'
        ORDER BY a.name_kh ASC;
    ELSE
        RETURN QUERY
        SELECT a.code, a.name_kh, a.name_en, a.type, a.parent_code
        FROM public.administrative_addresses a
        WHERE a.parent_code = p_parent_code
        ORDER BY a.name_kh ASC;
    END IF;
END;
$$ LANGUAGE plpgsql STABLE SECURITY DEFINER;
