import { useState, useEffect } from 'react';
import { getCachedSchoolLogo, fetchSchoolLogoFromCloud, SCHOOL_LOGO_EVENT } from '@/lib/storageService';

/** School logo from Supabase (`school_settings.logo_url`), kept in sync across components. */
export function useSchoolLogo() {
  const [logoUrl, setLogoUrl] = useState<string | null>(getCachedSchoolLogo);

  useEffect(() => {
    fetchSchoolLogoFromCloud().then(setLogoUrl);

    const handleUpdate = () => setLogoUrl(getCachedSchoolLogo());
    window.addEventListener(SCHOOL_LOGO_EVENT, handleUpdate);
    return () => window.removeEventListener(SCHOOL_LOGO_EVENT, handleUpdate);
  }, []);

  return logoUrl;
}
