import { getSchoolSettings } from '@/services/schoolSettingsService';
import ExcelJS from 'exceljs';
import { AttendanceStatus } from '@/types/database.types';

export interface DailyAttendanceRecord {
  studentId: string;
  studentCode: string;
  nameKh: string;
  gender: 'ប្រុស' | 'ស្រី';
  status: AttendanceStatus;
  note?: string;
}

export interface AttendanceKPIs {
  total: number;
  present: number;
  absentPermission: number;
  absentNoPermission: number;
  presentRate: number;
}

export function computeAttendanceKPIs(records: DailyAttendanceRecord[]): AttendanceKPIs {
  const total = records.length;
  if (total === 0) {
    return { total: 0, present: 0, absentPermission: 0, absentNoPermission: 0, presentRate: 0 };
  }

  const present = records.filter((r) => r.status === 'present').length;
  const absentPermission = records.filter((r) => r.status === 'absent_permission').length;
  const absentNoPermission = records.filter((r) => r.status === 'absent_no_permission').length;
  const presentRate = Math.round((present / total) * 100);

  return {
    total,
    present,
    absentPermission,
    absentNoPermission,
    presentRate,
  };
}

/**
 * Trigger browser file download from an ExcelJS buffer
 */
function downloadWorkbookBuffer(buffer: ArrayBuffer, fileName: string) {
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/**
 * Export Monthly Attendance Grid to Excel (Landscape MoEYS standard)
 */
export async function exportMonthlyAttendanceToExcel(options: {
  className: string;
  monthNameKh: string;
  year: number;
  monthNumber: number; // 1-12
  homeroomTeacherName?: string;
  students: {
    studentCode: string;
    nameKh: string;
    gender: 'ប្រុស' | 'ស្រី';
    dailyStatus: Record<number, AttendanceStatus | null>;
  }[];
}) {
  const { className, monthNameKh, year, monthNumber, homeroomTeacherName = 'ម៉ៅ វុទ្ធី', students } = options;
  const daysInMonth = new Date(year, monthNumber, 0).getDate();

  const workbook = new ExcelJS.Workbook();
  const sheetName = `វត្តមាន_${className}_${monthNameKh}`.slice(0, 31);
  const worksheet = workbook.addWorksheet(sheetName, {
    pageSetup: { paperSize: 9, orientation: 'landscape', fitToPage: true, fitToWidth: 1 },
  });

  // Top School Header
  worksheet.mergeCells(`A1:${String.fromCharCode(65 + 4 + daysInMonth + 3)}1`);
  const h1 = worksheet.getCell('A1');
  h1.value = `${getSchoolSettings().school_name_kh} - បញ្ជីវត្តមានសិស្សប្រចាំខែ`;
  h1.font = { name: 'Siemreap', size: 14, bold: true, color: { argb: 'FF1E3A8A' } };
  h1.alignment = { horizontal: 'center', vertical: 'middle' };
  worksheet.getRow(1).height = 26;

  worksheet.mergeCells(`A2:${String.fromCharCode(65 + 4 + daysInMonth + 3)}2`);
  const h2 = worksheet.getCell('A2');
  h2.value = `ថ្នាក់៖ ${className} • ${monthNameKh} ឆ្នាំ ${year} • គ្រូបន្ទុកថ្នាក់៖ ${homeroomTeacherName} • ចំនួនសិស្ស៖ ${students.length} នាក់`;
  h2.font = { name: 'Siemreap', size: 10, italic: true, color: { argb: 'FF475569' } };
  h2.alignment = { horizontal: 'center', vertical: 'middle' };
  worksheet.getRow(2).height = 20;

  // Header Row 4: Column Titles
  const headers = ['ល.រ', 'អត្តលេខ', 'គោត្តនាម និងនាម', 'ភេទ'];
  for (let d = 1; d <= daysInMonth; d++) {
    headers.push(String(d));
  }
  headers.push('វត្តមាន (P)', 'ច្បាប់ (A)', 'ឥតច្បាប់ (O)');

  const headerRow = worksheet.getRow(4);
  headerRow.values = headers;
  headerRow.height = 24;

  headerRow.eachCell((cell, colNum) => {
    cell.font = { name: 'Siemreap', size: 9, bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FF1E3A8A' },
    };
    cell.alignment = { horizontal: 'center', vertical: 'middle' };
    cell.border = {
      top: { style: 'thin', color: { argb: 'FFCBD5E1' } },
      left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
      bottom: { style: 'medium', color: { argb: 'FF1E40AF' } },
      right: { style: 'thin', color: { argb: 'FFCBD5E1' } },
    };

    // Sunday indicator
    if (colNum >= 5 && colNum <= 4 + daysInMonth) {
      const dayNum = colNum - 4;
      const dayOfWeek = new Date(year, monthNumber - 1, dayNum).getDay();
      if (dayOfWeek === 0) {
        // Sunday
        cell.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: 'FF991B1B' }, // Red for Sunday
        };
      }
    }
  });

  // Data Rows
  students.forEach((s, idx) => {
    const rowNum = idx + 5;
    const row = worksheet.getRow(rowNum);

    let pCount = 0;
    let aCount = 0;
    let oCount = 0;

    const rowValues: any[] = [idx + 1, s.studentCode, s.nameKh, s.gender];

    for (let d = 1; d <= daysInMonth; d++) {
      const dayOfWeek = new Date(year, monthNumber - 1, d).getDay();
      if (dayOfWeek === 0) {
        rowValues.push('-'); // Sunday
        continue;
      }

      const st = s.dailyStatus[d];
      if (st === 'present') {
        rowValues.push('P');
        pCount++;
      } else if (st === 'absent_permission') {
        rowValues.push('A');
        aCount++;
      } else if (st === 'absent_no_permission') {
        rowValues.push('O');
        oCount++;
      } else {
        rowValues.push('P'); // Default present on school days
        pCount++;
      }
    }

    rowValues.push(pCount, aCount, oCount);
    row.values = rowValues;
    row.height = 20;

    row.eachCell((cell, colNum) => {
      cell.font = { name: 'Siemreap', size: 9 };
      cell.border = {
        top: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        left: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        right: { style: 'thin', color: { argb: 'FFE2E8F0' } },
      };

      if (colNum === 3) {
        cell.alignment = { horizontal: 'left', vertical: 'middle' };
      } else {
        cell.alignment = { horizontal: 'center', vertical: 'middle' };
        if (colNum === 2 || colNum > 4) {
          cell.font = { name: 'Inter', size: 9 };
        }
      }

      // Value color accents
      const val = cell.value;
      if (val === 'O') {
        cell.font = { name: 'Inter', size: 9, bold: true, color: { argb: 'FFE11D48' } };
      } else if (val === 'A') {
        cell.font = { name: 'Inter', size: 9, bold: true, color: { argb: 'FFD97706' } };
      }

      if (idx % 2 === 1) {
        cell.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: 'FFF8FAFC' },
        };
      }
    });
  });

  // Column widths
  const cols = [
    { width: 5 },  // No
    { width: 14 }, // Code
    { width: 22 }, // Name Kh
    { width: 7 },  // Gender
  ];
  for (let d = 1; d <= daysInMonth; d++) {
    cols.push({ width: 3.5 });
  }
  cols.push({ width: 10 }, { width: 10 }, { width: 11 });
  worksheet.columns = cols;

  const buffer = await workbook.xlsx.writeBuffer();
  downloadWorkbookBuffer(buffer, `វត្តមាន_${className}_${monthNameKh}_${year}.xlsx`);
}
