# ប្រព័ន្ធគ្រប់គ្រងសាលារៀន (School Management System)

ប្រព័ន្ធគ្រប់គ្រងសាលារៀនបែបទំនើប (Full-featured Modern School Management System) ដែលត្រូវបានអភិវឌ្ឍឡើងដោយប្រើ **React 18 + Vite + TypeScript + Tailwind CSS** និង **Supabase (PostgreSQL, Auth, RLS, Storage)** ស្របតាមរចនាសម្ព័ន្ធ និងស្តង់ដារអប់រំរបស់ **ក្រសួងអប់រំ យុវជន និងកីឡា (MoEYS)** នៃព្រះរាជាណាចក្រកម្ពុជា។

---

## 🌟 លក្ខណៈពិសេសចម្បងៗ (Key Features)

1. **ការគ្រប់គ្រងព័ត៌មានសិស្ស (Student Management)**
   - បញ្ជីសិស្សតាមថ្នាក់ កម្រិតថ្នាក់ (៧, ៨, ៩) និងឆ្នាំសិក្សា
   - លក្ខខណ្ឌសិស្ស (ថ្មី, ត្រួតថ្នាក់, ផ្ទេរចូល, ផ្ទេរចេញ, ចូលរៀនវិញ, បោះបង់)
   - ជ្រើសរើសអាសយដ្ឋានខ្មែរ (ខេត្ត/ក្រុង ស្រុក/ខណ្ឌ ឃុំ/សង្កាត់ ភូមិ) ពេញលេញ
   - ការឡើងថ្នាក់ស្វ័យប្រវត្តិតាមលទ្ធផលសិក្សា (Student Promotion)
   - បោះពុម្ពប័ណ្ណសម្គាល់ខ្លួនសិស្ស (Student ID Card with QR Code)
   - នាំចូល/នាំចេញទិន្នន័យជា Excel (Import/Export Excel)

2. **ការគ្រប់គ្រងបុគ្គលិក និងគ្រូបង្រៀន (Teacher & Staff Management)**
   - ប្រវត្តិរូបគ្រូ មុខវិជ្ជាឯកទេសទី១ ទី២ និងបន្ទុកថ្នាក់
   - ព័ត៌មានក្របខណ្ឌរដ្ឋ ឋានន្តរស័ក្ដិ និងកាំប្រាក់ (Civil Servant Framework)
   - ការបែងចែកភារកិច្ចបង្រៀន/ការបែងចែកមុខវិជ្ជាគ្រូបង្រៀន (Teacher Subject Assignments)

3. **ការគ្រប់គ្រងពិន្ទុ និងការវាយតម្លៃ (Grading & Score Entry)**
   - បញ្ចូលពិន្ទុប្រចាំខែ (តុលា ដល់ កក្កដា), ឆមាសទី១, ឆមាសទី២ និងប្រចាំឆ្នាំ
   - គណនាចំណាត់ថ្នាក់ មធ្យមភាគនិទ្ទេស (A, B, C, D, E, F) ស្វ័យប្រវត្តិ
   - ការចាក់សោរបញ្ចូលពិន្ទុតាមខែ (Score Lock & Deadlines)
   - ក្ដារចុចលេខពិសេសសម្រាប់ទូរស័ព្ទដៃ (Mobile Numeric Keypad)
   - នាំចូល និងទាញយកពិន្ទុជា Excel Template

4. **ការកត់ត្រាវត្តមានសិស្ស (Attendance Tracking)**
   - កត់ត្រាវត្តមានប្រចាំថ្ងៃ (មានច្បាប់, ឥតច្បាប់)
   - គណនាមធ្យមភាគវត្តមាន (KPI Attendance)
   - គណនីពិសេសសម្រាប់ **ប្រធានថ្នាក់ (Class Monitor)** កត់ត្រាវត្តមានផ្ទាល់តាមទូរស័ព្ទ
   - កាលវិភាគវេនសម្អាតថ្នាក់រៀន (Class Cleaning Roster)

5. **កាលវិភាគបង្រៀន និងរៀន (Timetable Management)**
   - រៀបចំកាលវិភាគបង្រៀនតាមថ្នាក់ និងតាមគ្រូ
   - ផ្ទៀងផ្ទាត់បញ្ហាម៉ោងជាន់គ្នា (Conflict Detection)
   - តារាងកាលវិភាគរួមសម្រាប់សាលា និងការបោះពុម្ពរបាយការណ៍កាលវិភាគ

6. **របាយការណ៍ និងស្ថិតិស្ដង់ដារ MoEYS (Reports & Analytics)**
   - បញ្ជីរាយនាមសិស្ស (Nominal Roll)
   - បញ្ជីបេក្ខជនប្រឡងសញ្ញាបត្របឋមភូមិ (ឌីប្លូម ថ្នាក់ទី៩)
   - តារាងកិត្តិយសប្រចាំខែ ឆមាស និងប្រចាំឆ្នាំ (Honor Roll with custom frames)
   - តារាងស្ថិតិអាយុសិស្ស (Age Demographics) និងសិស្សបោះបង់ការសិក្សា (Dropout Report)
   - តារាងបែងចែកពិន្ទុតាមកម្រិត EMIS
   - របាយការណ៍ស្ថិតិគ្រូបង្រៀន និងបុគ្គលិកអប់រំ

7. **ការកំណត់ប្រព័ន្ធ និងបម្រុងទុកទិន្នន័យ (Settings & Backup)**
   - កំណត់ឈ្មោះសាលា ឡូហ្គោ ត្រា និងហត្ថលេខានាយក
   - បម្រុងទុកទិន្នន័យស្វ័យប្រវត្តិទៅកាន់ Google Sheets (Cloud Sync)
   - ទាញយក Backup ទាំងមូលជាឯកសារ Excel

8. **ទំព័រសាធារណៈ (Public Landing & Photo Gallery)**
   - វិបផតថលសាធារណៈសម្រាប់សិស្ស អាណាព្យាបាល និងសាធារណជន
   - អាល់ប៊ុមរូបភាពសកម្មភាពសាលា តភ្ជាប់ផ្ទាល់ជាមួយ Google Drive

---

## 🛠️ បច្ចេកវិទ្យាប្រើប្រាស់ (Tech Stack)

- **Frontend**: React 18, TypeScript, Vite, Tailwind CSS, React Router DOM v6
- **UI Components & Icons**: Radix UI primitives, Lucide React
- **Data & State**: TanStack React Query v5
- **Charts & Visualization**: Recharts
- **Excel Processing**: ExcelJS
- **Backend & Database**: Supabase (PostgreSQL 15+, Supabase Auth, Row Level Security, RPC Functions, Storage)
- **Typography**: Khmer OS Siemreap, Moul, Kantumruy Pro

---

## 👥 តួនាទីអ្នកប្រើប្រាស់ (User Roles & Permissions)

| តួនាទី (Role) | កូដក្នុងប្រព័ន្ធ | សិទ្ធិ និងដែនកំណត់ |
| :--- | :--- | :--- |
| **Super Admin** | `admin` | សិទ្ធិពេញលេញលើប្រព័ន្ធទាំងមូល គ្រប់គ្រងគណនី និងការកំណត់សាលា |
| **នាយកសាលា** | `principal` | គ្រប់គ្រងការសិក្សា សិស្ស គ្រូ ពិន្ទុ កាលវិភាគ និងរបាយការណ៍ទាំងអស់ |
| **លេខាធិការ** | `secretary` | ជំនួយការនាយក រៀបចំការសិក្សា បញ្ចូលទិន្នន័យ និងរបាយការណ៍ |
| **គ្រូបង្រៀន** | `teacher` | បញ្ចូលពិន្ទុមុខវិជ្ជាទទួលខុសត្រូវ កត់ត្រាវត្តមាន និងមើលកាលវិភាគ |
| **បណ្ណារក្ស** | `librarian` | មើលបញ្ជីសិស្ស និងកាលវិភាគ |
| **ប្រធានថ្នាក់** | `class_monitor` | កត់ត្រាវត្តមានសិស្សក្នុងថ្នាក់របស់ខ្លួន និងមើលកាលវិភាគថ្នាក់ |

---

## 🚀 ចាប់ផ្ដើមដំណើរការគម្រោង (Quick Start)

### ១. ទាញយកគម្រោង និងដំឡើង Packages
```bash
git clone https://github.com/your-username/school-management-vite.git
cd school-management-vite
npm install
```

### ២. កំណត់អថេរបរិស្ថាន (Environment Variables)
ចម្លងឯកសារ `.env.example` ទៅជា `.env` រួចបំពេញព័ត៌មាន Supabase៖
```bash
cp .env.example .env
```
កែប្រែក្នុង `.env`៖
```env
VITE_SUPABASE_URL=https://your-project-id.supabase.co
VITE_SUPABASE_ANON_KEY=your-anon-key-here
```

### ៣. រៀបចំ Database (Supabase)
មើលការណែនាំលម្អិតនៅក្នុង [SETUPGUIDE.md](./SETUPGUIDE.md) ដើម្បី Run Migration SQL Files ទាំងអស់នៅលើ Supabase SQL Editor។

### ៤. ដំណើរការលើ Local Development
```bash
npm run dev
```
បើក Browser ទៅកាន់: `http://localhost:5173`

### ៥. បង្កើត Production Build
```bash
npm run build
npm run preview
```

---

## 📖 ឯកសារណែនាំបន្ថែម (Documentation)
- [SETUPGUIDE.md](./SETUPGUIDE.md) — ការណែនាំដំឡើង Database និងប្រព័ន្ធទាំងមូលពីដំបូងរហូតដល់ចប់

---

## 📄 អាជ្ញាបណ្ណ (License)
គម្រោងនេះត្រូវបានរក្សាសិទ្ធិ និងបង្កើតឡើងសម្រាប់ការគ្រប់គ្រង និងអភិវឌ្ឍវិស័យអប់រំនៅកម្ពុជា។
