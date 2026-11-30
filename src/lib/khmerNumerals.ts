/**
 * Converts standard Hindu-Arabic digits (0-9) to Khmer numerals (០-៩)
 */
export function toKhmerNum(num: number | string | null | undefined): string {
  if (num === null || num === undefined || num === '') return '';
  
  const khmerDigits = ['០', '១', '២', '៣', '៤', '៥', '៦', '៧', '៨', '៩'];
  const str = String(num);
  
  return str.replace(/[0-9]/g, (match) => khmerDigits[parseInt(match, 10)]);
}

/**
 * Converts Khmer numerals (០-៩) back to standard Arabic digits (0-9)
 */
export function toArabicNum(str: string): string {
  if (!str) return '';
  const khmerDigits = ['០', '១', '២', '៣', '៤', '៥', '៦', '៧', '៨', '៩'];
  let result = str;
  khmerDigits.forEach((kh, index) => {
    result = result.replace(new RegExp(kh, 'g'), String(index));
  });
  return result;
}

/**
 * Formats a date string (YYYY-MM-DD, ISO, or DD/MM/YYYY) into dd-mm-yyyy format.
 */
export function formatDobDDMMYYYY(
  dateStr: string | null | undefined,
  fallback = '-'
): string {
  const raw = (dateStr || '').trim();
  if (!raw) return fallback;

  const isoMatch = raw.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (isoMatch) {
    const [, y, m, d] = isoMatch;
    return `${d.padStart(2, '0')}-${m.padStart(2, '0')}-${y}`;
  }

  const dmyMatch = raw.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
  if (dmyMatch) {
    const [, d, m, y] = dmyMatch;
    return `${d.padStart(2, '0')}-${m.padStart(2, '0')}-${y}`;
  }

  return raw;
}

/**
 * Formats a date string (YYYY-MM-DD) into Khmer format (ថ្ងៃទី XX ខែ XX ឆ្នាំ XXXX)
 */
export function formatKhmerDate(dateStr: string | null | undefined): string {
  if (!dateStr) return '-';
  try {
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return dateStr;

    const khmerMonths = [
      'មករា', 'កុម្ភៈ', 'មីនា', 'មេសា', 'ឧសភា', 'មិថុនា',
      'កក្កដា', 'សីហា', 'កញ្ញា', 'តុលា', 'វិច្ឆិកា', 'ធ្នូ'
    ];

    const day = toKhmerNum(d.getDate());
    const month = khmerMonths[d.getMonth()];
    const year = toKhmerNum(d.getFullYear());

    return `ថ្ងៃទី ${day} ខែ ${month} ឆ្នាំ ${year}`;
  } catch {
    return dateStr;
  }
}

/**
 * Khmer Grade Evaluation based on score percentage (out of 100)
 * >= 80: ល្អ
 * >= 65: ល្អបង្គួរ
 * >= 50: មធ្យម
 * < 50: ធ្លាក់
 */
export function calculateKhmerGrade(percentage: number | null | undefined): string {
  if (percentage === null || percentage === undefined || isNaN(percentage)) return '-';
  if (percentage >= 80) return 'ល្អ';
  if (percentage >= 65) return 'ល្អបង្គួរ';
  if (percentage >= 50) return 'មធ្យម';
  return 'ធ្លាក់';
}

/**
 * English Grade Evaluation
 * >= 90: A, >= 80: B, >= 70: C, >= 60: D, >= 50: E, < 50: F
 */
export function calculateEnglishGrade(percentage: number | null | undefined): string {
  if (percentage === null || percentage === undefined || isNaN(percentage)) return '-';
  if (percentage >= 90) return 'A';
  if (percentage >= 80) return 'B';
  if (percentage >= 70) return 'C';
  if (percentage >= 60) return 'D';
  if (percentage >= 50) return 'E';
  return 'F';
}
