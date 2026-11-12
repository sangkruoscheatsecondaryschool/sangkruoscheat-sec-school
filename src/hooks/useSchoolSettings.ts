import { useState, useEffect } from 'react';
import { getSchoolSettings, fetchSchoolSettings, SCHOOL_SETTINGS_EVENT } from '@/services/schoolSettingsService';
import { SchoolSettings } from '@/types/database.types';

/** Live school information (name, ministry line, contact...) from the database. */
export function useSchoolSettings(): Partial<SchoolSettings> {
  const [settings, setSettings] = useState<Partial<SchoolSettings>>(getSchoolSettings);

  useEffect(() => {
    fetchSchoolSettings().then(setSettings);
    const handleUpdate = () => setSettings(getSchoolSettings());
    window.addEventListener(SCHOOL_SETTINGS_EVENT, handleUpdate);
    return () => window.removeEventListener(SCHOOL_SETTINGS_EVENT, handleUpdate);
  }, []);

  return settings;
}
