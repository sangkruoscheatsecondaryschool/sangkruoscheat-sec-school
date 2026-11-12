# សៀវភៅណែនាំដំឡើងប្រព័ន្ធ (Complete System Setup Guide)

ឯកសារនេះរៀបរាប់លម្អិតអំពីជំហានក្នុងការដំឡើងប្រព័ន្ធគ្រប់គ្រងសាលារៀន (School Management System) ទាំង **Frontend** និង **Backend (Supabase)** ពីដំបូងរហូតដល់ដំណើរការពេញលេញ។

---

## តម្រូវការជាមុន (Prerequisites)

1. **Node.js**: កំណែ `v18.0.0` ឬខ្ពស់ជាងនេះ (ណែនាំ `v20.x LTS`)
2. **NPM**: កំណែ `v9.x` ឬខ្ពស់ជាងនេះ
3. **គណនី Supabase**: បង្កើតគណនីឥតគិតថ្លៃនៅ [supabase.com](https://supabase.com)
4. **Git**: សម្រាប់គ្រប់គ្រង Code Version

---

## ផ្នែកទី ១៖ ការរៀបចំ Backend (Supabase Setup)

### ជំហានទី ១.១៖ បង្កើតគម្រោងថ្មីនៅលើ Supabase
1. ចូលទៅកាន់ [Supabase Dashboard](https://supabase.com/dashboard)
2. ចុច **"New Project"**
3. បំពេញព័ត៌មាន៖
   - **Name**: `school-management-system` (ឬឈ្មោះតាមចិត្ត)
   - **Database Password**: កំណត់ពាក្យសម្ងាត់សុវត្ថិភាពខ្ពស់ (សូមកត់ទុក)
   - **Region**: ជ្រើសរើស `Singapore` (សម្រាប់ល្បឿនលឿននៅកម្ពុជា)
4. ចុច **"Create new project"** ហើយរង់ចាំ ២-៣ នាទីឱ្យ Database រៀបចំរួចរាល់។

### ជំហានទី ១.២៖ ដំណើរការ SQL Schema & Migrations
សូមចូលទៅកាន់ម៉ឺនុយ **SQL Editor** ក្នុង Supabase Dashboard រួច Run ឯកសារ SQL តាមលំដាប់លំដោយខាងក្រោម៖

#### ជម្រើសងាយស្រួលបំផុត (All-in-One Option):
ប្រសិនបើអ្នកចង់រៀបចំ Database ទាំងមូលក្នុងពេលតែមួយ សូមបើកឯកសារ៖
- `supabase/COMPLETE_SUPABASE_SETUP.sql`
ចម្លង Code ទាំងអស់ paste ចូលក្នុង Supabase SQL Editor រួចចុច **Run**។

---

#### ជម្រើសតាមលំដាប់លំដោយស្តង់ដារ (Step-by-Step Migrations):
ប្រសិនបើអ្នកចង់ Run តាមលំដាប់ Migration មួយម្តងៗ៖
1. `supabase/migrations/20261108000001_initial_schema.sql` (តារាងគ្រឹះ៖ profiles, classes, students, subjects, scores, attendance)
2. `supabase/migrations/20261108000002_addresses_and_helpers.sql` (តារាងអាសយដ្ឋានកម្ពុជា)
3. `supabase/migrations/20261108000003_rls_policies.sql` (Row Level Security & Functions)
4. `supabase/migrations/20261108000004_grading_and_calculation_rpcs.sql` (RPC Functions គណនាពិន្ទុ មធ្យមភាគ និងចំណាត់ថ្នាក់)
5. `supabase/migrations/20261108000005_seed_data.sql` (ទិន្នន័យគំរូមុខវិជ្ជា និងថ្នាក់)
6. `supabase/migrations/20261109000001_storage_setup.sql` (Storage Bucket សម្រាប់រូបថតសិស្ស និងឡូហ្គោ)
7. `supabase/migrations/20261112000001_student_condition_and_staff_id.sql` (លក្ខខណ្ឌសិស្ស និងអត្តលេខមន្ត្រីរាជការ)
8. `supabase/migrations/20261112000002_add_class_monitor_enum.sql` (បន្ថែមតួនាទី `class_monitor`)
9. `supabase/migrations/20261112000003_rename_assistant_to_secretary.sql` (ប្តូរតួនាទី `assistant` ទៅជា `secretary`)

---

### ជំហានទី ១.៣៖ បង្កើតគណនី Super Admin ដំបូង
នៅក្នុង **SQL Editor** សូមបើកឯកសារ `supabase/CREATE_SUPER_ADMIN.sql` ឬ Run SQL ខាងក្រោម (អ្នកអាចកែប្រែអ៊ីមែល និងពាក្យសម្ងាត់តាមតម្រូវការ)៖

```sql
-- បង្កើត Super Admin ដំបូង
SELECT public.admin_create_user(
  'admin@school.local',       -- Email
  'Admin@123456',             -- Password (យ៉ាងតិច ៦ ខ្ទង់)
  'admin',                    -- Username
  'អ្នកគ្រប់គ្រងជាន់ខ្ពស់',        -- Full Name
  'admin'::public.user_role,  -- Role
  false,                      -- Is Teacher
  '012345678'                 -- Phone
);
```

### ជំហានទី ១.៤៖ យក API Credentials របស់ Supabase
1. ចូលទៅកាន់ **Project Settings** > **API**
2. ចម្លងយក៖
   - **Project URL** (ឧ. `https://xxxx.supabase.co`)
   - **Project API Anon Key** (`anon` `public`)

---

## ផ្នែកទី ២៖ ការរៀបចំ Frontend (Vite + React)

### ជំហានទី ២.១៖ កំណត់អថេរបរិស្ថាន (.env)
នៅ Root Directory នៃគម្រោង បង្កើតឯកសារ `.env` (ចម្លងចេញពី `.env.example`)៖
```env
VITE_SUPABASE_URL=https://your-project-id.supabase.co
VITE_SUPABASE_ANON_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...
```

### ជំហានទី ២.២៖ ដំឡើង Node Modules
```bash
npm install
```

### ជំហានទី ២.៣៖ ដំណើរការ Local Development Server
```bash
npm run dev
```
បើក Browser ទៅកាន់: `http://localhost:5173`
- ចូលប្រើដោយប្រើគណនី Super Admin ដែលបានបង្កើតខាងលើ៖
  - **Username/Email**: `admin` ឬ `admin@school.local`
  - **Password**: `Admin@123456`

---

## ផ្នែកទី ៣៖ ការបោះពុម្ព និងដាក់ឱ្យប្រើប្រាស់ (Production Deployment)

### ជម្រើសទី ១៖ ដាក់ឱ្យដំណើរការលើ Cloud (Vercel / Netlify / Cloudflare Pages)

#### សម្រាប់ Vercel:
1. Push Code ទៅកាន់ GitHub
2. ចូលទៅកាន់ [vercel.com](https://vercel.com) ហើយ Import GitHub Repository នេះ
3. ត្រង់កន្លែង **Environment Variables** បន្ថែម៖
   - `VITE_SUPABASE_URL` = URL Supabase របស់អ្នក
   - `VITE_SUPABASE_ANON_KEY` = Anon Key Supabase របស់អ្នក
4. Build Command: `npm run build`
5. Output Directory: `dist`
6. ចុច **Deploy**

> [!NOTE]
> ដោយសារគម្រោងនេះជា Single Page Application (SPA), ឯកសារ `dist` ត្រូវការ redirect រាល់ Route ទាំងអស់ទៅកាន់ `index.html`។ ប្រសិនបើដាក់លើ Vercel សូមប្រាកដថាមាន `vercel.json` ដូចខាងក្រោម (បើចាំបាច់)៖
> ```json
> {
>   "rewrites": [{ "source": "/(.*)", "destination": "/index.html" }]
> }
> ```

---

## ផ្នែកទី ៤៖ ការរៀបចំ Cloud Backup (Google Sheets Sync - ជម្រើសបន្ថែម)

ប្រសិនបើចង់ប្រើប្រាស់មុខងារបម្រុងទុកទិន្នន័យស្វ័យប្រវត្តិទៅកាន់ Google Sheets៖
1. ចូលទៅកាន់ Google Drive បង្កើត Google Spreadsheet ថ្មីមួយ
2. ចូលទៅកាន់ **Extensions** > **Apps Script**
3. ក្នុងប្រព័ន្ធ School Management ចូលទៅកាន់ម៉ឺនុយ **ការកំណត់ទូទៅ (Settings)** > ចុច **"យកកូដ Google Apps Script"**
4. Copy កូដ Apps Script ទៅ paste ក្នុង Google Apps Script Editor
5. ចុច **Deploy** > **New Deployment** > ជ្រើសរើសប្រភេទ **Web app**
   - Execute as: **Me**
   - Who has access: **Anyone**
6. ចម្លង **Web App URL** យកមក paste ចូលក្នុងប្រអប់ Google Apps Script URL ក្នុង SettingsPage រួចចុច **រក្សាទុក**។

---

## ផ្នែកទី ៥៖ បញ្ហាដែលអាចជួបប្រទះ និងដំណោះស្រាយ (Troubleshooting)

1. **បញ្ហា៖ Font ខ្មែរមើលទៅមិនស្អាត ឬមិនចេញ Siemreap**
   - ដំណោះស្រាយ៖ ប្រព័ន្ធបានភ្ជាប់ Font ខ្មែរ `Siemreap`, `Moul`, និង `Kantumruy Pro` ពី Google Fonts នៅក្នុង `index.html` រួចជាស្រេច។ សូមប្រាកដថាឧបករណ៍មានការភ្ជាប់ Internet ពេលបើកដំបូង។

2. **បញ្ហា៖ ចូល Login មិនកើត ឬប្រាប់ថា "រកមិនឃើញគណនី"**
   - ដំណោះស្រាយ៖ សូមប្រាកដថាអ្នកបានបំពេញ `VITE_SUPABASE_URL` និង `VITE_SUPABASE_ANON_KEY` ត្រឹមត្រូវក្នុង `.env` ហើយបាន Run SQL បង្កើត Super Admin ក្នុង Supabase SQL Editor រួចរាល់។

3. **បញ្ហា៖ Error កែប្រែតួនាទីទៅ "លេខាធិការ"**
   - ដំណោះស្រាយ៖ ត្រូវប្រាកដថាបាន Run ឯកសារ migration `20261112000003_rename_assistant_to_secretary.sql` ដើម្បីឱ្យ PostgreSQL Enum `user_role` ស្គាល់តម្លៃ `secretary`។
