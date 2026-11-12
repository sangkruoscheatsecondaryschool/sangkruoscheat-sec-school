import { useState, useEffect, useCallback } from 'react';
import {
  AcademicYearRow,
  fetchAcademicYears,
  getActiveAcademicYear,
  setActiveAcademicYear,
} from '@/services/calendarService';

export function useAcademicYear() {
  const [activeYear, setActiveYear] = useState<AcademicYearRow>({
    id: 'b0000000-0000-0000-0000-000000000001',
    year_name: '២០២៦~២០២៧',
    is_current: true,
    start_date: '2026-11-01',
    end_date: '2027-08-31',
  });
  const [allYears, setAllYears] = useState<AcademicYearRow[]>([]);
  const [loadingYear, setLoadingYear] = useState(true);

  const loadAcademicYears = useCallback(async (force = false) => {
    setLoadingYear(true);
    try {
      const [list, current] = await Promise.all([
        fetchAcademicYears(),
        getActiveAcademicYear(force),
      ]);
      setAllYears(list);
      setActiveYear(current);
    } finally {
      setLoadingYear(false);
    }
  }, []);

  useEffect(() => {
    loadAcademicYears(false);

    const handleUpdated = () => {
      loadAcademicYears(true);
    };
    window.addEventListener('academic-year-updated', handleUpdated);
    return () => {
      window.removeEventListener('academic-year-updated', handleUpdated);
    };
  }, [loadAcademicYears]);

  const switchActiveYear = async (yearId: string) => {
    const ok = await setActiveAcademicYear(yearId);
    if (ok) {
      await loadAcademicYears(true);
    }
    return ok;
  };

  return {
    activeYear,
    activeYearId: activeYear.id,
    allYears,
    loadingYear,
    switchActiveYear,
    refreshYears: () => loadAcademicYears(true),
  };
}
