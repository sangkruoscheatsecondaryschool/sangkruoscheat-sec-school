export interface AdministrativeAddress {
  code: string;
  nameKh: string;
  nameEn: string;
  type: 'province' | 'district' | 'commune' | 'village';
  parentCode?: string;
}

// 25 Provinces & Capital of Cambodia (Official 2-digit NIS codes)
export const CAMBODIAN_PROVINCES: AdministrativeAddress[] = [
  { code: '01', nameKh: 'ខេត្តបន្ទាយមានជ័យ', nameEn: 'Banteay Meanchey', type: 'province' },
  { code: '02', nameKh: 'ខេត្តបាត់ដំបង', nameEn: 'Battambang', type: 'province' },
  { code: '03', nameKh: 'ខេត្តកំពង់ចាម', nameEn: 'Kampong Cham', type: 'province' },
  { code: '04', nameKh: 'ខេត្តកំពង់ឆ្នាំង', nameEn: 'Kampong Chhnang', type: 'province' },
  { code: '05', nameKh: 'ខេត្តកំពង់ស្ពឺ', nameEn: 'Kampong Speu', type: 'province' },
  { code: '06', nameKh: 'ខេត្តកំពង់ធំ', nameEn: 'Kampong Thom', type: 'province' },
  { code: '07', nameKh: 'ខេត្តកំពត', nameEn: 'Kampot', type: 'province' },
  { code: '08', nameKh: 'ខេត្តកណ្តាល', nameEn: 'Kandal', type: 'province' },
  { code: '09', nameKh: 'ខេត្តកោះកុង', nameEn: 'Koh Kong', type: 'province' },
  { code: '10', nameKh: 'ខេត្តក្រចេះ', nameEn: 'Kratie', type: 'province' },
  { code: '11', nameKh: 'ខេត្តមណ្ឌលគិរី', nameEn: 'Mondul Kiri', type: 'province' },
  { code: '12', nameKh: 'រាជធានីភ្នំពេញ', nameEn: 'Phnom Penh', type: 'province' },
  { code: '13', nameKh: 'ខេត្តព្រះវិហារ', nameEn: 'Preah Vihear', type: 'province' },
  { code: '14', nameKh: 'ខេត្តព្រៃវែង', nameEn: 'Prey Veng', type: 'province' },
  { code: '15', nameKh: 'ខេត្តពោធិ៍សាត់', nameEn: 'Pursat', type: 'province' },
  { code: '16', nameKh: 'ខេត្តរតនគិរី', nameEn: 'Ratanak Kiri', type: 'province' },
  { code: '17', nameKh: 'ខេត្តសៀមរាប', nameEn: 'Siem Reap', type: 'province' },
  { code: '18', nameKh: 'ខេត្តព្រះសីហនុ', nameEn: 'Preah Sihanouk', type: 'province' },
  { code: '19', nameKh: 'ខេត្តស្ទឹងត្រែង', nameEn: 'Stung Treng', type: 'province' },
  { code: '20', nameKh: 'ខេត្តស្វាយរៀង', nameEn: 'Svay Rieng', type: 'province' },
  { code: '21', nameKh: 'ខេត្តតាកែវ', nameEn: 'Takeo', type: 'province' },
  { code: '22', nameKh: 'ខេត្តឧត្តរមានជ័យ', nameEn: 'Oddar Meanchey', type: 'province' },
  { code: '23', nameKh: 'ខេត្តកែប', nameEn: 'Kep', type: 'province' },
  { code: '24', nameKh: 'ខេត្តបៃលិន', nameEn: 'Pailin', type: 'province' },
  { code: '25', nameKh: 'ខេត្តត្បូងឃ្មុំ', nameEn: 'Tboung Khmum', type: 'province' },
];

// Key districts across Phnom Penh & major provinces (4-digit codes)
export const CAMBODIAN_DISTRICTS: AdministrativeAddress[] = [
  // Phnom Penh (12)
  { code: '1201', nameKh: 'ខណ្ឌចំការមន', nameEn: 'Khan Chamkar Mon', type: 'district', parentCode: '12' },
  { code: '1202', nameKh: 'ខណ្ឌដូនពេញ', nameEn: 'Khan Daun Penh', type: 'district', parentCode: '12' },
  { code: '1203', nameKh: 'ខណ្ឌ៧មករា', nameEn: 'Khan 7 Makara', type: 'district', parentCode: '12' },
  { code: '1204', nameKh: 'ខណ្ឌទួលគោក', nameEn: 'Khan Tuol Kouk', type: 'district', parentCode: '12' },
  { code: '1205', nameKh: 'ខណ្ឌដង្កោ', nameEn: 'Khan Dangkao', type: 'district', parentCode: '12' },
  { code: '1206', nameKh: 'ខណ្ឌមានជ័យ', nameEn: 'Khan Mean Chey', type: 'district', parentCode: '12' },
  { code: '1207', nameKh: 'ខណ្ឌឫស្សីកែវ', nameEn: 'Khan Ruessei Kaev', type: 'district', parentCode: '12' },
  { code: '1208', nameKh: 'ខណ្ឌសែនសុខ', nameEn: 'Khan Saensokh', type: 'district', parentCode: '12' },
  { code: '1209', nameKh: 'ខណ្ឌពោធិ៍សែនជ័យ', nameEn: 'Khan Pur Senchey', type: 'district', parentCode: '12' },
  { code: '1210', nameKh: 'ខណ្ឌជ្រោយចង្វារ', nameEn: 'Khan Chrouy Changvar', type: 'district', parentCode: '12' },
  { code: '1211', nameKh: 'ខណ្ឌព្រែកព្នៅ', nameEn: 'Khan Praek Pnov', type: 'district', parentCode: '12' },
  { code: '1212', nameKh: 'ខណ្ឌច្បារអំពៅ', nameEn: 'Khan Chbar Ampov', type: 'district', parentCode: '12' },
  { code: '1213', nameKh: 'ខណ្ឌបឹងកេងកង', nameEn: 'Khan Boeng Keng Kang', type: 'district', parentCode: '12' },
  { code: '1214', nameKh: 'ខណ្ឌកំបូល', nameEn: 'Khan Kamboul', type: 'district', parentCode: '12' },

  // Kandal (08)
  { code: '0801', nameKh: 'ក្រុងតាខ្មៅ', nameEn: 'Krong Ta Khmau', type: 'district', parentCode: '08' },
  { code: '0802', nameKh: 'ស្រុកកៀនស្វាយ', nameEn: 'Kien Svay', type: 'district', parentCode: '08' },
  { code: '0803', nameKh: 'ស្រុកខ្សាច់កណ្តាល', nameEn: 'Khsach Kandal', type: 'district', parentCode: '08' },
  { code: '0804', nameKh: 'ស្រុកមុខកំពូល', nameEn: 'Mukh Kampul', type: 'district', parentCode: '08' },
  { code: '0805', nameKh: 'ស្រុកពញាឮ', nameEn: 'Ponhea Lueu', type: 'district', parentCode: '08' },

  // Siem Reap (17)
  { code: '1701', nameKh: 'ក្រុងសៀមរាប', nameEn: 'Krong Siem Reap', type: 'district', parentCode: '17' },
  { code: '1702', nameKh: 'ស្រុកបន្ទាយស្រី', nameEn: 'Banteay Srei', type: 'district', parentCode: '17' },
  { code: '1703', nameKh: 'ស្រុកប្រាសាទបាគង', nameEn: 'Prasat Bakong', type: 'district', parentCode: '17' },

  // Battambang (02)
  { code: '0201', nameKh: 'ក្រុងបាត់ដំបង', nameEn: 'Krong Battambang', type: 'district', parentCode: '02' },
  { code: '0202', nameKh: 'ស្រុកមោងឫស្សី', nameEn: 'Moung Ruessei', type: 'district', parentCode: '02' },
  { code: '0203', nameKh: 'ស្រុកថ្មគោល', nameEn: 'Thma Koul', type: 'district', parentCode: '02' },

  // Kampong Cham (03)
  { code: '0301', nameKh: 'ក្រុងកំពង់ចាម', nameEn: 'Krong Kampong Cham', type: 'district', parentCode: '03' },
  { code: '0302', nameKh: 'ស្រុកបាធាយ', nameEn: 'Batheay', type: 'district', parentCode: '03' },
  { code: '0303', nameKh: 'ស្រុកព្រៃឈរ', nameEn: 'Prey Chhor', type: 'district', parentCode: '03' },
];

// Key communes (6-digit codes)
export const CAMBODIAN_COMMUNES: AdministrativeAddress[] = [
  // Khan Daun Penh (1202)
  { code: '120201', nameKh: 'សង្កាត់ផ្សារថ្មីទី១', nameEn: 'Phsar Thmei 1', type: 'commune', parentCode: '1202' },
  { code: '120202', nameKh: 'សង្កាត់ផ្សារថ្មីទី២', nameEn: 'Phsar Thmei 2', type: 'commune', parentCode: '1202' },
  { code: '120203', nameKh: 'សង្កាត់ផ្សារថ្មីទី៣', nameEn: 'Phsar Thmei 3', type: 'commune', parentCode: '1202' },
  { code: '120204', nameKh: 'សង្កាត់បឹងរាំង', nameEn: 'Boeng Reang', type: 'commune', parentCode: '1202' },
  { code: '120205', nameKh: 'សង្កាត់ផ្សារកណ្តាលទី១', nameEn: 'Phsar Kandal 1', type: 'commune', parentCode: '1202' },
  { code: '120206', nameKh: 'សង្កាត់ផ្សារកណ្តាលទី២', nameEn: 'Phsar Kandal 2', type: 'commune', parentCode: '1202' },
  { code: '120207', nameKh: 'សង្កាត់ផ្សារចាស់', nameEn: 'Phsar Chas', type: 'commune', parentCode: '1202' },
  { code: '120208', nameKh: 'សង្កាត់ស្រះចក', nameEn: 'Srah Chak', type: 'commune', parentCode: '1202' },
  { code: '120209', nameKh: 'សង្កាត់វត្តភ្នំ', nameEn: 'Wat Phnom', type: 'commune', parentCode: '1202' },
  { code: '120210', nameKh: 'សង្កាត់ចតុមុខ', nameEn: 'Chey Chumneah', type: 'commune', parentCode: '1202' },

  // Khan Chamkar Mon (1201)
  { code: '120101', nameKh: 'សង្កាត់ទន្លេបាសាក់', nameEn: 'Tonle Bassac', type: 'commune', parentCode: '1201' },
  { code: '120102', nameKh: 'សង្កាត់ទួលទំពូងទី១', nameEn: 'Tuol Tumpung 1', type: 'commune', parentCode: '1201' },
  { code: '120103', nameKh: 'សង្កាត់ទួលទំពូងទី២', nameEn: 'Tuol Tumpung 2', type: 'commune', parentCode: '1201' },
  { code: '120104', nameKh: 'សង្កាត់បឹងត្របែក', nameEn: 'Boeng Trabaek', type: 'commune', parentCode: '1201' },
  { code: '120105', nameKh: 'សង្កាត់ផ្សារដើមថ្កូវ', nameEn: 'Phsar Daeum Thkov', type: 'commune', parentCode: '1201' },

  // Khan Tuol Kouk (1204)
  { code: '120401', nameKh: 'សង្កាត់ផ្សារដេប៉ូទី១', nameEn: 'Phsar Depo 1', type: 'commune', parentCode: '1204' },
  { code: '120402', nameKh: 'សង្កាត់ទឹកល្អក់ទី១', nameEn: 'Tuek L\'ak 1', type: 'commune', parentCode: '1204' },
  { code: '120403', nameKh: 'សង្កាត់បឹងកក់ទី១', nameEn: 'Boeng Kak 1', type: 'commune', parentCode: '1204' },

  // Krong Ta Khmau (0801)
  { code: '080101', nameKh: 'សង្កាត់តាខ្មៅ', nameEn: 'Ta Khmau', type: 'commune', parentCode: '0801' },
  { code: '080102', nameKh: 'សង្កាត់ព្រែកឫស្សី', nameEn: 'Praek Ruessei', type: 'commune', parentCode: '0801' },

  // Krong Siem Reap (1701)
  { code: '170101', nameKh: 'សង្កាត់ស្វាយដង្គំ', nameEn: 'Svay Dangkum', type: 'commune', parentCode: '1701' },
  { code: '170102', nameKh: 'សង្កាត់សាលាកំរើក', nameEn: 'Sala Kamraeuk', type: 'commune', parentCode: '1701' },
];

// Key villages (8-digit codes)
export const CAMBODIAN_VILLAGES: AdministrativeAddress[] = [
  // Sangkat Phsar Thmei 1 (120201)
  { code: '12020101', nameKh: 'ភូមិ១', nameEn: 'Phum 1', type: 'village', parentCode: '120201' },
  { code: '12020102', nameKh: 'ភូមិ២', nameEn: 'Phum 2', type: 'village', parentCode: '120201' },
  { code: '12020103', nameKh: 'ភូមិ៣', nameEn: 'Phum 3', type: 'village', parentCode: '120201' },

  // Sangkat Wat Phnom (120209)
  { code: '12020901', nameKh: 'ភូមិ១', nameEn: 'Phum 1', type: 'village', parentCode: '120209' },
  { code: '12020902', nameKh: 'ភូមិ២', nameEn: 'Phum 2', type: 'village', parentCode: '120209' },

  // Sangkat Tonle Bassac (120101)
  { code: '12010101', nameKh: 'ភូមិ១', nameEn: 'Phum 1', type: 'village', parentCode: '120101' },
  { code: '12010102', nameKh: 'ភូមិ២', nameEn: 'Phum 2', type: 'village', parentCode: '120101' },
  { code: '12010103', nameKh: 'ភូមិ៣', nameEn: 'Phum 3', type: 'village', parentCode: '120101' },
  { code: '12010104', nameKh: 'ភូមិ៤', nameEn: 'Phum 4', type: 'village', parentCode: '120101' },

  // Sangkat Tuol Tumpung 1 (120102)
  { code: '12010201', nameKh: 'ភូមិ១', nameEn: 'Phum 1', type: 'village', parentCode: '120102' },
  { code: '12010202', nameKh: 'ភូមិ២', nameEn: 'Phum 2', type: 'village', parentCode: '120102' },

  // Sangkat Ta Khmau (080101)
  { code: '08010101', nameKh: 'ភូមិតាខ្មៅ', nameEn: 'Ta Khmau', type: 'village', parentCode: '080101' },
  { code: '08010102', nameKh: 'ភូមិព្រែកសំរោង', nameEn: 'Praek Samraong', type: 'village', parentCode: '080101' },

  // Sangkat Svay Dangkum (170101)
  { code: '17010101', nameKh: 'ភូមិមណ្ឌល១', nameEn: 'Mondol 1', type: 'village', parentCode: '170101' },
  { code: '17010102', nameKh: 'ភូមិវត្តបូព៌', nameEn: 'Wat Bo', type: 'village', parentCode: '170101' },
];

/**
 * Global address text cache shared across the application.
 * Populated automatically when addresses are resolved from the database.
 */
export const globalAddressTextCache = new Map<string, string>();

/**
 * Resolves an administrative code into a full human-readable Khmer address string.
 * Example: '12020901' -> "ភូមិ១, សង្កាត់វត្តភ្នំ, ខណ្ឌដូនពេញ, រាជធានីភ្នំពេញ"
 */
export function resolveAddress(code?: string | null): string {
  if (!code || !code.trim()) return '';
  const cleanCode = code.trim();

  // 1. Check in-memory global cache first (filled from DB)
  if (globalAddressTextCache.has(cleanCode)) {
    return globalAddressTextCache.get(cleanCode)!;
  }

  const len = cleanCode.length;

  const parts: string[] = [];

  if (len >= 8) {
    const village = CAMBODIAN_VILLAGES.find((v) => v.code === cleanCode.slice(0, 8));
    if (village) parts.push(village.nameKh);
    else parts.push(`ភូមិកូដ ${cleanCode.slice(6, 8)}`);
  }

  if (len >= 6) {
    const commune = CAMBODIAN_COMMUNES.find((c) => c.code === cleanCode.slice(0, 6));
    if (commune) parts.push(commune.nameKh);
    else parts.push(`ឃុំ/សង្កាត់កូដ ${cleanCode.slice(4, 6)}`);
  }

  if (len >= 4) {
    const district = CAMBODIAN_DISTRICTS.find((d) => d.code === cleanCode.slice(0, 4));
    if (district) parts.push(district.nameKh);
    else parts.push(`ស្រុក/ខណ្ឌកូដ ${cleanCode.slice(2, 4)}`);
  }

  if (len >= 2) {
    const province = CAMBODIAN_PROVINCES.find((p) => p.code === cleanCode.slice(0, 2));
    if (province) parts.push(province.nameKh);
    else parts.push(`ខេត្តកូដ ${cleanCode.slice(0, 2)}`);
  }

  return parts.length > 0 ? parts.join(', ') : cleanCode;
}
