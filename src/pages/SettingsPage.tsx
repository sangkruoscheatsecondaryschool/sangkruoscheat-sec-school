import React, { useState, useRef, useEffect } from 'react';
import { km } from '@/locales/km';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Select } from '@/components/ui/select';
import { CambodianAddressPicker } from '@/components/students/CambodianAddressPicker';
import {
  CalendarPreset,
  getCalendarPresets,
  saveCalendarPresets,
  DEFAULT_CALENDAR_PRESETS,
} from '@/lib/calendarPresets';
import {
  getGoogleDriveConfig,
  saveGoogleDriveConfig,
  syncFromGoogleDrive,
  GoogleDriveConfig,
} from '@/lib/googleDriveService';
import {
  uploadSchoolLogo,
  saveSchoolLogoUrl,
  removeSchoolLogo,
} from '@/lib/storageService';
import { useSchoolLogo } from '@/hooks/useSchoolLogo';
import {
  fetchSchoolSettings,
  updateSchoolSettings,
} from '@/services/schoolSettingsService';
import {
  getGoogleSheetsWebhookUrl,
  saveGoogleSheetsWebhookUrl,
  getGoogleSheetsLastSync,
  getGoogleSheetsAutoSync,
  setGoogleSheetsAutoSync,
  syncToGoogleSheets,
  downloadFullOfflineBackupExcel,
  resetAllAddressesSyncCache,
  GOOGLE_APPS_SCRIPT_TEMPLATE,
  BackupResult,
} from '@/services/googleSheetsBackupService';
import { ALL_MONTHS } from '@/pages/CalendarPage';
import {
  School,
  Save,
  FileSpreadsheet,
  RefreshCw,
  CheckCircle2,
  Check,
  Image as ImageIcon,
  MapPin,
  X,
  CalendarDays,
  Edit,
  Trash2,
  Plus,
  RotateCcw,
  Sparkles,
  FolderOpen,
  Upload,
  Camera,
  Link as LinkIcon,
} from 'lucide-react';

export function SettingsPage() {
  const [schoolName, setSchoolName] = useState('');
  const [schoolNameEn, setSchoolNameEn] = useState('');
  const [schoolCode, setSchoolCode] = useState('');
  const [ministryLine, setMinistryLine] = useState('');
  const [deptLine, setDeptLine] = useState('');
  const [districtLine, setDistrictLine] = useState('');
  const [principalName, setPrincipalName] = useState('');
  const [motto, setMotto] = useState('');
  const [addressCode, setAddressCode] = useState('');
  const [schoolPhone, setSchoolPhone] = useState('');
  const [schoolEmail, setSchoolEmail] = useState('');
  const [schoolAddress, setSchoolAddress] = useState('');

  useEffect(() => {
    fetchSchoolSettings().then((s) => {
      if (s) {
        if (s.school_name_kh) setSchoolName(s.school_name_kh);
        if (s.school_name_en) setSchoolNameEn(s.school_name_en);
        if (s.school_code) setSchoolCode(s.school_code);
        if (s.ministry_line_kh) setMinistryLine(s.ministry_line_kh);
        if (s.department_line_kh) setDeptLine(s.department_line_kh);
        if (s.district_line_kh) setDistrictLine(s.district_line_kh);
        if (s.principal_name_kh) setPrincipalName(s.principal_name_kh);
        if (s.motto_kh) setMotto(s.motto_kh);
        if (s.address_code) setAddressCode(s.address_code);
        if (s.phone_contact) setSchoolPhone(s.phone_contact);
        if (s.email_contact) setSchoolEmail(s.email_contact);
        if (s.address_kh) setSchoolAddress(s.address_kh);
      }
    });

  }, []);

  // School Logo state
  const schoolLogo = useSchoolLogo();
  const [isUploadingLogo, setIsUploadingLogo] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [showUrlInput, setShowUrlInput] = useState(false);
  const [urlInputValue, setUrlInputValue] = useState('');

  // Google Drive Gallery Config
  const [driveConfig, setDriveConfig] = useState<GoogleDriveConfig>(getGoogleDriveConfig);
  const [syncingDrive, setSyncingDrive] = useState(false);

  // Google Sheets Backup
  const [gsheetWebhook, setGsheetWebhook] = useState(getGoogleSheetsWebhookUrl);
  const [autoSyncEnabled, setAutoSyncEnabled] = useState(getGoogleSheetsAutoSync);
  const [syncing, setSyncing] = useState(false);
  const [downloadingExcel, setDownloadingExcel] = useState(false);
  const [lastSyncTime, setLastSyncTime] = useState(getGoogleSheetsLastSync);
  const [lastBackupStats, setLastBackupStats] = useState<BackupResult['stats'] | null>(null);
  const [showScriptModal, setShowScriptModal] = useState(false);
  const [copiedScript, setCopiedScript] = useState(false);

  // Calendar Presets
  const [presets, setPresets] = useState<CalendarPreset[]>(getCalendarPresets);
  const [presetModalOpen, setPresetModalOpen] = useState(false);
  const [editingPreset, setEditingPreset] = useState<CalendarPreset | null>(null);

  // Preset Form fields
  const [formName, setFormName] = useState('');
  const [formDesc, setFormDesc] = useState('');
  const [formT1Start, setFormT1Start] = useState('oct');
  const [formT1End, setFormT1End] = useState('jan');
  const [formT1Exam, setFormT1Exam] = useState('jan');
  const [formT2Start, setFormT2Start] = useState('feb');
  const [formT2End, setFormT2End] = useState('jun');
  const [formT2Exam, setFormT2Exam] = useState('jun');

  // Toast
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 3500);
  };

  const handleManualBackup = async () => {
    if (!gsheetWebhook.trim()) {
      alert('សូមបញ្ចូល Google Apps Script Webhook URL មុនពេលធ្វើសមកាលកម្ម ឬចុច "របៀបកំណត់" ដើម្បីមើលការណែនាំ');
      return;
    }
    setSyncing(true);
    try {
      await saveGoogleSheetsWebhookUrl(gsheetWebhook);
      const res = await syncToGoogleSheets(gsheetWebhook);
      setLastSyncTime(res.timestamp);
      if (res.stats) setLastBackupStats(res.stats);
      showToast(res.message);
    } catch (err: any) {
      alert(`បរាជ័យក្នុងការបម្រុងទុក: ${err?.message || err}`);
    } finally {
      setSyncing(false);
    }
  };

  const handleDownloadFullBackup = async () => {
    setDownloadingExcel(true);
    try {
      await downloadFullOfflineBackupExcel();
      showToast('បានទាញយកឯកសារបម្រុងទុកពេញលេញ (Excel) ដោយជោគជ័យ!');
    } catch (err: any) {
      alert(`បរាជ័យក្នុងការទាញយក: ${err?.message || err}`);
    } finally {
      setDownloadingExcel(false);
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    const ok = await updateSchoolSettings({
      school_name_kh: schoolName,
      school_name_en: schoolNameEn,
      school_code: schoolCode,
      ministry_line_kh: ministryLine,
      department_line_kh: deptLine,
      district_line_kh: districtLine,
      principal_name_kh: principalName,
      motto_kh: motto,
      address_code: addressCode,
      phone_contact: schoolPhone,
      email_contact: schoolEmail,
      address_kh: schoolAddress,
    });
    showToast(ok ? 'រក្សាទុកទិន្នន័យក្នុងម៉ាស៊ីនមេដោយជោគជ័យ' : 'រក្សាទុកមិនបានជោគជ័យ! សូមព្យាយាមម្តងទៀត');
  };

  const handleSaveDriveConfig = (e: React.FormEvent) => {
    e.preventDefault();
    saveGoogleDriveConfig(driveConfig);
    showToast('បានរក្សាទុកការកំណត់ Google Drive Gallery រួចរាល់');
  };

  const handleTestDriveSync = async () => {
    setSyncingDrive(true);
    const result = await syncFromGoogleDrive(driveConfig.folderId, driveConfig.apiKey);
    setSyncingDrive(false);
    if (result.success) {
      setDriveConfig(getGoogleDriveConfig());
      showToast(`បានធ្វើសមកាលកម្មជោគជ័យ! ទាញបានរូបភាពចំនួន ${result.photos.length} សន្លឹក`);
    } else {
      showToast(result.error || 'បរាជ័យក្នុងការទាញទិន្នន័យពី Drive');
    }
  };

  // Logo Handlers
  const handleLogoFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsUploadingLogo(true);
    const result = await uploadSchoolLogo(file);
    setIsUploadingLogo(false);

    // Clear file input value so re-selecting same file works
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }

    if (result.success && result.url) {
        showToast('រក្សាទុកទិន្នន័យក្នុងម៉ាស៊ីនមេដោយជោគជ័យ');
    } else {
      showToast(result.error || 'បរាជ័យក្នុងការ Upload រូបភាព');
    }
  };

  const handleSaveLogoUrl = async () => {
    if (!urlInputValue.trim()) return;
    const ok = await saveSchoolLogoUrl(urlInputValue.trim());
    if (ok) {
      setShowUrlInput(false);
      setUrlInputValue('');
      showToast('បានភ្ជាប់ Link រូបភាព Logo ដោយជោគជ័យ!');
    }
  };

  const handleRemoveLogo = async () => {
    if (window.confirm('តើលោកអ្នកចង់លុបរូបភាពនិមិត្តសញ្ញានេះ ហើយប្រើរូបសញ្ញាលំនាំដើមវិញមែនទេ?')) {
      await removeSchoolLogo();
      showToast('បានលុបរូបភាពនិមិត្តសញ្ញាសាលារួចរាល់');
    }
  };

  // Open Add/Edit Preset Modal
  const openPresetModal = (preset?: CalendarPreset) => {
    if (preset) {
      setEditingPreset(preset);
      setFormName(preset.name);
      setFormDesc(preset.description);
      setFormT1Start(preset.term1.startMonth);
      setFormT1End(preset.term1.endMonth);
      setFormT1Exam(preset.term1.examMonth);
      setFormT2Start(preset.term2.startMonth);
      setFormT2End(preset.term2.endMonth);
      setFormT2Exam(preset.term2.examMonth);
    } else {
      setEditingPreset(null);
      setFormName('');
      setFormDesc('');
      setFormT1Start('oct');
      setFormT1End('jan');
      setFormT1Exam('jan');
      setFormT2Start('feb');
      setFormT2End('jun');
      setFormT2Exam('jun');
    }
    setPresetModalOpen(true);
  };

  const handleSavePreset = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formName.trim()) {
      alert('សូមបញ្ចូលឈ្មោះគំរូកាលវិភាគ!');
      return;
    }

    let updatedList: CalendarPreset[];
    if (editingPreset) {
      updatedList = presets.map((p) =>
        p.id === editingPreset.id
          ? {
              ...p,
              name: formName.trim(),
              description: formDesc.trim(),
              term1: { startMonth: formT1Start, endMonth: formT1End, examMonth: formT1Exam },
              term2: { startMonth: formT2Start, endMonth: formT2End, examMonth: formT2Exam },
            }
          : p
      );
      showToast(`បានកែប្រែគំរូ "${formName}" ដោយជោគជ័យ!`);
    } else {
      const newPreset: CalendarPreset = {
        id: `preset-${Date.now()}`,
        name: formName.trim(),
        description: formDesc.trim(),
        isDefault: false,
        term1: { startMonth: formT1Start, endMonth: formT1End, examMonth: formT1Exam },
        term2: { startMonth: formT2Start, endMonth: formT2End, examMonth: formT2Exam },
      };
      updatedList = [...presets, newPreset];
      showToast(`បានបង្កើតគំរូកាលវិភាគថ្មី "${formName}"!`);
    }

    setPresets(updatedList);
    saveCalendarPresets(updatedList);
    setPresetModalOpen(false);
  };

  const handleDeletePreset = (id: string, name: string) => {
    if (window.confirm(`តើលោកអ្នកពិតជាចង់លុបគំរូ "${name}" មែនទេ?`)) {
      const updated = presets.filter((p) => p.id !== id);
      setPresets(updated);
      saveCalendarPresets(updated);
      showToast(`បានលុបគំរូ "${name}" រួចរាល់`);
    }
  };

  const handleResetPresetsToDefault = () => {
    if (window.confirm('តើលោកអ្នកចង់កំណត់គំរូទាំងអស់ឡើងវិញតាមលំនាំដើមរបស់ក្រសួងអប់រំមែនទេ?')) {
      setPresets(DEFAULT_CALENDAR_PRESETS);
      saveCalendarPresets(DEFAULT_CALENDAR_PRESETS);
      showToast('បានកំណត់គំរូកាលវិភាគឡើងវិញតាមលំនាំដើម');
    }
  };

  const getMonthName = (id: string) => ALL_MONTHS.find((m) => m.id === id)?.nameKh || id;
  const getShortName = (id: string) => ALL_MONTHS.find((m) => m.id === id)?.shortName || id;

  return (
    <div className="space-y-6">
      {/* Toast */}
      {toastMsg && (
        <div className="fixed bottom-6 right-6 z-50 flex items-center gap-2 px-4 py-3 bg-slate-900 text-white rounded-xl shadow-xl border border-slate-700 animate-in slide-in-from-bottom-3 duration-200 text-xs">
          <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
          <span className="font-medium">{toastMsg}</span>
          <button onClick={() => setToastMsg(null)} className="ml-2 text-slate-400 hover:text-white">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold text-slate-900 tracking-tight font-moul">
          {km.nav.settings}
        </h1>
        <p className="text-xs text-slate-500 mt-1">
          ព័ត៌មានគ្រឹះស្ថានសិក្សា ក្បាលលិខិតផ្លូវការក្រសួង គំរូកាលវិភាគឆមាស និងការបម្រុងទុកទិន្នន័យ
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Main Settings Form */}
        <Card className="border-slate-200 lg:col-span-2 shadow-xs">
          <CardHeader className="border-b border-slate-100 bg-slate-50/50">
            <CardTitle className="text-sm font-bold flex items-center gap-2 font-moul">
              <School className="h-4 w-4 text-blue-600" />
              ព័ត៌មានផ្លូវការរបស់សាលា (MoEYS Standard Headers)
            </CardTitle>
          </CardHeader>
          <CardContent className="p-6 space-y-5 text-xs">
            <form onSubmit={handleSaveSettings} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    ឈ្មោះគ្រឹះស្ថានសិក្សា (ខ្មែរ) (*)
                  </label>
                  <Input value={schoolName} onChange={(e) => setSchoolName(e.target.value)} />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    ឈ្មោះគ្រឹះស្ថានសិក្សា (អង់គ្លេស / English)
                  </label>
                  <Input
                    value={schoolNameEn}
                    onChange={(e) => setSchoolNameEn(e.target.value)}
                    placeholder="e.g. Sangkruos Cheat Secondary School"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    កូដសម្គាល់សាលា (School Code)
                  </label>
                  <Input value={schoolCode} onChange={(e) => setSchoolCode(e.target.value)} className="font-sans" />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    បន្ទាត់ក្រសួង (ជួរទី ១)
                  </label>
                  <Input value={ministryLine} onChange={(e) => setMinistryLine(e.target.value)} />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    បន្ទាត់មន្ទីរអប់រំ (ជួរទី ២)
                  </label>
                  <Input value={deptLine} onChange={(e) => setDeptLine(e.target.value)} />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    បន្ទាត់ការិយាល័យស្រុក/ខណ្ឌ (ជួរទី ៣)
                  </label>
                  <Input value={districtLine} onChange={(e) => setDistrictLine(e.target.value)} />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    ពាក្យស្លោកសាលា (Motto / Slogan)
                  </label>
                  <Input value={motto} onChange={(e) => setMotto(e.target.value)} />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  ឈ្មោះនាយកសាលា (ហត្ថលេខាផ្លូវការ)
                </label>
                <Input value={principalName} onChange={(e) => setPrincipalName(e.target.value)} />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">លេខទូរស័ព្ទសាលា</label>
                  <Input value={schoolPhone} onChange={(e) => setSchoolPhone(e.target.value)} />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">អ៊ីមែលសាលា</label>
                  <Input type="email" value={schoolEmail} onChange={(e) => setSchoolEmail(e.target.value)} />
                </div>
              </div>
              {/* Cambodian Administrative Address */}
              <div className="space-y-1.5 pt-2">
                <label className="block font-semibold text-slate-700 mb-1 flex items-center gap-1">
                  <MapPin className="h-3.5 w-3.5 text-rose-600" />
                  ទីតាំង និងអាសយដ្ឋានគ្រឹះស្ថានសិក្សា (បង្ហាញលើគេហទំព័រសាធារណៈ)
                </label>
                <CambodianAddressPicker
                  value={addressCode}
                  onChange={(code, resolved) => {
                    setAddressCode(code);
                    setSchoolAddress(resolved);
                  }}
                />
              </div>

              <div className="pt-3 flex justify-end">
                <Button
                  type="submit"
                  size="sm"
                  className="font-semibold text-xs bg-blue-700 hover:bg-blue-800 text-white shadow-xs"
                >
                  <Save className="h-4 w-4 mr-1.5" />
                  រក្សាទុកការកំណត់
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>

        {/* Right Column: Google Sheets Backup & Cloud Status */}
        <div className="space-y-6">
          <Card className="border-slate-200 shadow-xs overflow-hidden">
            <CardHeader className="border-b border-slate-100 bg-gradient-to-r from-emerald-50 via-teal-50 to-white pb-3">
              <CardTitle className="text-sm font-bold flex items-center gap-2 text-emerald-950 font-moul">
                <FileSpreadsheet className="h-4 w-4 text-emerald-600" />
                Google Sheets Backup (ស្វ័យប្រវត្តិ)
              </CardTitle>
            </CardHeader>
            <CardContent className="p-5 space-y-4 text-xs">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Badge variant={gsheetWebhook ? 'success' : 'outline'} className="text-[10px] inline-flex items-center gap-1">
                    <Check className="h-3 w-3" />
                    {gsheetWebhook ? 'បានកំណត់ Webhook' : 'មិនទាន់ភ្ជាប់'}
                  </Badge>
                  <span className="text-slate-500 font-sans text-[11px]">Google Apps Script / Sheets</span>
                </div>
                <button
                  type="button"
                  onClick={() => setShowScriptModal(true)}
                  className="text-xs font-semibold text-emerald-700 hover:text-emerald-900 underline"
                >
                  របៀបកំណត់ (Apps Script)
                </button>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Google Apps Script Webhook URL
                </label>
                <div className="flex gap-2">
                  <Input
                    value={gsheetWebhook}
                    onChange={(e) => setGsheetWebhook(e.target.value)}
                    placeholder="https://script.google.com/macros/s/.../exec"
                    className="text-xs font-sans"
                  />
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={async () => {
                      await saveGoogleSheetsWebhookUrl(gsheetWebhook);
                      showToast('បានរក្សាទុក Webhook URL ដោយជោគជ័យ!');
                    }}
                    className="shrink-0 text-xs border-emerald-300 text-emerald-800"
                  >
                    រក្សាទុក
                  </Button>
                </div>
                <p className="text-[10px] text-slate-400 mt-1">
                  បម្រុងទុកទិន្នន័យសាលាទាំងមូល (១៣ តារាង + Dashboard + រូបមន្ត Reference អាសយដ្ឋាន/ពិន្ទុ/វត្តមាន) ទៅកាន់ Google Sheets ដោយស្វ័យប្រវត្តិ។
                </p>
              </div>

              {/* Daily Auto-Sync Toggle */}
              <div className="flex items-center justify-between p-2.5 rounded-xl bg-emerald-50/70 border border-emerald-200/80">
                <div>
                  <p className="text-[11px] font-bold text-emerald-900">បម្រុងទុកស្វ័យប្រវត្តិប្រចាំថ្ងៃ</p>
                  <p className="text-[10px] text-emerald-700">ធ្វើសមកាលកម្មស្វ័យប្រវត្តិ ១ ដង/ថ្ងៃ ពេលចូលប្រព័ន្ធ</p>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    const next = !autoSyncEnabled;
                    setAutoSyncEnabled(next);
                    await setGoogleSheetsAutoSync(next);
                    showToast(next ? 'បានបើកការបម្រុងទុកស្វ័យប្រវត្តិប្រចាំថ្ងៃ' : 'បានបិទការបម្រុងទុកស្វ័យប្រវត្តិ');
                  }}
                  className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors ${
                    autoSyncEnabled ? 'bg-emerald-600' : 'bg-slate-300'
                  }`}
                  aria-label="Toggle daily auto backup"
                >
                  <span
                    className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow transition ${
                      autoSyncEnabled ? 'translate-x-4' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>

              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5">
                <div className="flex justify-between text-slate-500">
                  <span>បម្រុងទុកចុងក្រោយ៖</span>
                  <span className="font-semibold text-slate-800 font-sans">{lastSyncTime}</span>
                </div>
                <div className="flex justify-between text-slate-500">
                  <span>ទំហំបម្រុងទុក៖</span>
                  <span className="font-semibold text-emerald-700">១៨ តារាង (Dashboard + កាលវិភាគ + អាសយដ្ឋាន)</span>
                </div>
                {lastBackupStats && (
                  <div className="pt-1.5 mt-1.5 border-t border-slate-200 grid grid-cols-2 gap-1 text-[10px] text-slate-600">
                    <span>សិស្ស៖ <b>{lastBackupStats.studentsCount}</b></span>
                    <span>គ្រូ៖ <b>{lastBackupStats.teachersCount}</b></span>
                    <span>ពិន្ទុ៖ <b>{lastBackupStats.scoresCount ?? 0}</b></span>
                    <span>វត្តមាន៖ <b>{lastBackupStats.attendanceCount ?? 0}</b></span>
                    <span className="col-span-2 text-emerald-700">
                      អាសយដ្ឋានពេញ៖ <b>{lastBackupStats.allAddressesCount ?? 0}</b>{' '}
                      {lastBackupStats.allAddressesSkipped ? '(រំលង — មានគ្រប់ដដែល)' : '(បានទាញបញ្ចូលថ្មី)'}
                    </span>
                  </div>
                )}
                <div className="pt-1 flex justify-end">
                  <button
                    type="button"
                    onClick={() => {
                      resetAllAddressesSyncCache();
                      showToast('បានកំណត់ឱ្យទាញទិន្នន័យអាសយដ្ឋានពេញឡើងវិញនៅពេល Sync បន្ទាប់');
                    }}
                    className="text-[10px] text-slate-500 hover:text-blue-700 underline"
                  >
                    បង្ខំទាញអាសយដ្ឋានពេញឡើងវិញលើកក្រោយ
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-2 pt-1">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={handleManualBackup}
                  disabled={syncing}
                  className="w-full text-xs font-semibold border-emerald-300 text-emerald-800 hover:bg-emerald-50 shadow-xs"
                >
                  <RefreshCw className={`h-3.5 w-3.5 mr-1.5 ${syncing ? 'animate-spin' : ''}`} />
                  {syncing ? 'កំពុងធ្វើសមកាលកម្ម...' : 'ធ្វើសមកាលកម្មទៅ Google Sheets (Sync Now)'}
                </Button>

                <Button
                  size="sm"
                  variant="outline"
                  onClick={handleDownloadFullBackup}
                  disabled={downloadingExcel}
                  className="w-full text-xs font-semibold border-blue-300 text-blue-800 hover:bg-blue-50 shadow-xs"
                >
                  <FileSpreadsheet className={`h-3.5 w-3.5 mr-1.5 ${downloadingExcel ? 'animate-spin' : ''}`} />
                  {downloadingExcel ? 'កំពុងបង្កើតឯកសារ...' : 'ទាញយកឯកសារបម្រុងទុក Offline (.xlsx)'}
                </Button>
              </div>
            </CardContent>
          </Card>

          {/* School Brand & Seal Preview with Uploader */}
          <Card className="border-slate-200 shadow-xs overflow-hidden">
            <CardHeader className="pb-3 border-b border-slate-100 bg-slate-50/50">
              <CardTitle className="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center justify-between">
                <span className="flex items-center gap-1.5">
                  <ImageIcon className="h-4 w-4 text-blue-600" />
                  និមិត្តសញ្ញាសាលា (School Seal / Logo)
                </span>
                {isUploadingLogo ? (
                  <Badge className="bg-blue-100 text-blue-800 border-blue-200 text-[9px] animate-pulse">
                    កំពុង Upload...
                  </Badge>
                ) : schoolLogo ? (
                  <Badge variant="success" className="text-[9px]">
                    បានបញ្ចូល
                  </Badge>
                ) : null}
              </CardTitle>
            </CardHeader>
            <CardContent className="p-5 flex flex-col items-center justify-center text-center space-y-3">
              {/* Hidden file input */}
              <input
                type="file"
                ref={fileInputRef}
                accept="image/png, image/jpeg, image/jpg, image/svg+xml, image/webp"
                onChange={handleLogoFileUpload}
                disabled={isUploadingLogo}
                className="hidden"
              />

              {/* Logo Preview Box */}
              {schoolLogo ? (
                <div
                  onClick={() => !isUploadingLogo && fileInputRef.current?.click()}
                  className="relative group cursor-pointer h-28 w-28 rounded-3xl bg-white border-2 border-blue-200 hover:border-blue-500 flex items-center justify-center p-2 shadow-md transition-all overflow-hidden"
                  title="ចុចដើម្បីផ្លាស់ប្ដូររូបភាព Logo"
                >
                  <img
                    src={schoolLogo}
                    alt={schoolName}
                    className="h-full w-full object-contain rounded-2xl"
                  />
                  {isUploadingLogo ? (
                    <div className="absolute inset-0 bg-blue-900/60 flex flex-col items-center justify-center text-white text-[10px] font-semibold gap-1">
                      <RefreshCw className="h-5 w-5 animate-spin text-white" />
                      <span>កំពុង Upload...</span>
                    </div>
                  ) : (
                    <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity flex flex-col items-center justify-center text-white text-[10px] font-semibold gap-1">
                      <Camera className="h-5 w-5" />
                      <span>ប្តូររូប</span>
                    </div>
                  )}
                </div>
              ) : (
                <div
                  onClick={() => !isUploadingLogo && fileInputRef.current?.click()}
                  className="group cursor-pointer h-28 w-28 rounded-3xl bg-blue-50/70 border-2 border-dashed border-blue-300 hover:border-blue-600 hover:bg-blue-100/60 flex flex-col items-center justify-center text-blue-700 shadow-inner transition-all relative overflow-hidden"
                  title="ចុចដើម្បីជ្រើសរើសរូបភាព Logo ពីឧបករណ៍របស់អ្នក"
                >
                  {isUploadingLogo ? (
                    <div className="flex flex-col items-center justify-center">
                      <RefreshCw className="h-6 w-6 mb-1 text-blue-600 animate-spin" />
                      <span className="text-[10px] font-bold text-blue-800">កំពុង Upload...</span>
                    </div>
                  ) : (
                    <>
                      <Upload className="h-7 w-7 mb-1 text-blue-600 group-hover:scale-110 transition-transform" />
                      <span className="text-[10px] font-bold text-blue-800">ជ្រើសរូប Logo</span>
                    </>
                  )}
                </div>
              )}

              <div>
                <h4 className="font-bold text-slate-800 text-xs font-moul">{schoolName}</h4>
                <p className="text-[10px] text-slate-400 font-sans mt-0.5">{schoolCode}</p>
              </div>

              {/* Storage Source Status Badge */}
              <div className="pt-0.5">
                {!schoolLogo && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-medium bg-slate-50 text-slate-600 border border-slate-200">
                    រូបសញ្ញាលំនាំដើម
                  </span>
                )}
              </div>

              {/* Action Buttons */}
              <div className="flex items-center gap-2 flex-wrap justify-center w-full pt-1">
                <Button
                  type="button"
                  size="sm"
                  disabled={isUploadingLogo}
                  onClick={() => fileInputRef.current?.click()}
                  className="text-xs font-semibold bg-blue-700 hover:bg-blue-800 text-white shadow-xs flex-1"
                >
                  {isUploadingLogo ? (
                    <>
                      <RefreshCw className="h-3.5 w-3.5 mr-1 animate-spin" />
                      កំពុង Upload...
                    </>
                  ) : (
                    <>
                      <Upload className="h-3.5 w-3.5 mr-1" />
                      {schoolLogo ? 'ប្តូររូបភាព' : 'បញ្ចូលរូប Logo'}
                    </>
                  )}
                </Button>

                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={isUploadingLogo}
                  onClick={() => setShowUrlInput(!showUrlInput)}
                  className="text-xs font-semibold border-slate-300 text-slate-700 hover:bg-slate-50"
                  title="បញ្ចូលតាមរយៈ Link រូបភាព"
                >
                  <LinkIcon className="h-3.5 w-3.5" />
                </Button>

                {schoolLogo && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={isUploadingLogo}
                    onClick={handleRemoveLogo}
                    className="text-xs font-semibold border-rose-200 text-rose-600 hover:bg-rose-50"
                    title="លុបរូបភាព និងប្រើរូបសញ្ញាលំនាំដើម"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                )}
              </div>

              {/* URL Input Dropdown */}
              {showUrlInput && (
                <div className="w-full p-2.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2 text-left animate-in fade-in duration-150">
                  <label className="block text-[10px] font-semibold text-slate-600">
                    បញ្ចូល Link (URL) នៃរូបភាព Logo៖
                  </label>
                  <Input
                    value={urlInputValue}
                    onChange={(e) => setUrlInputValue(e.target.value)}
                    placeholder="https://example.com/logo.png"
                    className="text-xs font-sans h-8"
                  />
                  <div className="flex justify-end gap-1.5 pt-1">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => setShowUrlInput(false)}
                      className="text-[11px] h-7 px-2"
                    >
                      បោះបង់
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      onClick={handleSaveLogoUrl}
                      className="text-[11px] h-7 px-2.5 bg-blue-700 text-white font-semibold"
                    >
                      ភ្ជាប់រូប
                    </Button>
                  </div>
                </div>
              )}

              <p className="text-[10px] text-slate-400 leading-tight">
                * គាំទ្រឯកសារ PNG, JPG, SVG ឬ WebP (ទំហំក្រោម 5MB)
              </p>
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Calendar Presets Configuration Card */}
      <Card id="calendar-presets" className="border-slate-200 shadow-xs">
        <CardHeader className="border-b border-slate-100 bg-gradient-to-r from-blue-50/70 via-indigo-50/50 to-white pb-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <CardTitle className="text-base font-bold flex items-center gap-2 font-moul text-slate-900">
                <CalendarDays className="h-5 w-5 text-indigo-600" />
                ការកំណត់គំរូកាលវិភាគឆមាស (Academic Calendar Presets)
              </CardTitle>
              <p className="text-xs text-slate-500 mt-1">
                Admin អាចកំណត់ ឬកែប្រែគំរូបវេសនកាល (ស្ដង់ដារក្រសួង, កាលវិភាគយឺត...) សម្រាប់ឱ្យអ្នកប្រើប្រាស់ជ្រើសរើសក្នុងទំព័រ /calendar
              </p>
            </div>

            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={handleResetPresetsToDefault}
                className="text-xs font-medium border-slate-300 text-slate-600 hover:bg-slate-50"
              >
                <RotateCcw className="h-3.5 w-3.5 mr-1 text-slate-500" />
                ស្ដារលំនាំដើម
              </Button>
              <Button
                size="sm"
                onClick={() => openPresetModal()}
                className="text-xs font-semibold bg-indigo-600 hover:bg-indigo-700 text-white shadow-xs"
              >
                <Plus className="h-4 w-4 mr-1" />
                បន្ថែមគំរូថ្មី
              </Button>
            </div>
          </div>
        </CardHeader>

        <CardContent className="p-6">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {presets.map((p) => (
              <div
                key={p.id}
                className="p-4 rounded-2xl border border-slate-200 bg-white shadow-2xs hover:shadow-xs transition-shadow flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <h4 className="font-bold text-slate-900 text-xs font-moul leading-snug">
                      {p.name}
                    </h4>
                    {p.isDefault && (
                      <Badge variant="outline" className="text-[9px] text-blue-700 border-blue-200 shrink-0">
                        លំនាំដើម
                      </Badge>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-500 mt-1 line-clamp-2">
                    {p.description}
                  </p>

                  <div className="mt-3.5 space-y-2 text-xs">
                    {/* Term 1 */}
                    <div className="p-2.5 rounded-xl bg-blue-50/60 border border-blue-100">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="font-bold text-blue-900">ឆមាសទី ១៖</span>
                        <span className="font-semibold text-blue-800">
                          {getShortName(p.term1.startMonth)} - {getShortName(p.term1.endMonth)}
                        </span>
                      </div>
                      <div className="text-[10px] text-blue-700/80 mt-0.5">
                        ប្រឡងឆមាស៖ <span className="font-medium">{getMonthName(p.term1.examMonth)}</span>
                      </div>
                    </div>

                    {/* Term 2 */}
                    <div className="p-2.5 rounded-xl bg-indigo-50/60 border border-indigo-100">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="font-bold text-indigo-900">ឆមាសទី ២៖</span>
                        <span className="font-semibold text-indigo-800">
                          {getShortName(p.term2.startMonth)} - {getShortName(p.term2.endMonth)}
                        </span>
                      </div>
                      <div className="text-[10px] text-indigo-700/80 mt-0.5">
                        ប្រឡងឆមាស៖ <span className="font-medium">{getMonthName(p.term2.examMonth)}</span>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="pt-3 mt-3 border-t border-slate-100 flex items-center justify-end gap-1.5">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => openPresetModal(p)}
                    className="text-xs h-7 px-2 text-indigo-600 hover:bg-indigo-50"
                  >
                    <Edit className="h-3.5 w-3.5 mr-1" />
                    កែប្រែ
                  </Button>
                  {!p.isDefault && (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => handleDeletePreset(p.id, p.name)}
                      className="text-xs h-7 px-2 text-rose-600 hover:bg-rose-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Google Drive Photo Gallery Integration Card */}
      <Card id="drive-gallery" className="border-slate-200 shadow-xs overflow-hidden">
        <CardHeader className="border-b border-slate-100 bg-gradient-to-r from-blue-50/80 via-sky-50/50 to-white pb-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <CardTitle className="text-base font-bold flex items-center gap-2 font-moul text-slate-900">
                <FolderOpen className="h-5 w-5 text-blue-600" />
                ការភ្ជាប់ Google Drive Photo Gallery (រូបភាពសកម្មភាព & សេចក្ដីប្រកាស)
              </CardTitle>
              <p className="text-xs text-slate-500 mt-1">
                ប្រព័ន្ធទាញយករូបភាព និងព័ត៌មានពី Google Drive ដោយស្វ័យប្រវត្តិ ដោយយកឈ្មោះ Sub-folder ធ្វើជា Category Title
              </p>
            </div>

            <div className="flex items-center gap-2">
              <Badge variant="success" className="text-[10px] inline-flex items-center gap-1">
                <Check className="h-3 w-3" />
                Drive API Ready
              </Badge>
            </div>
          </div>
        </CardHeader>

        <CardContent className="p-6 space-y-6 text-xs">
          {/* Instructions Box */}
          <div className="p-4 rounded-2xl bg-blue-50/60 border border-blue-200/80 text-blue-950 space-y-2">
            <h4 className="font-bold text-xs flex items-center gap-1.5 font-moul text-blue-900">
              <Sparkles className="h-4 w-4 text-blue-600" />
              របៀបរៀបចំ Folder ក្នុង Google Drive ដើម្បីឱ្យរូបភាពបង្ហាញស្វ័យប្រវត្តិ៖
            </h4>
            <ol className="list-decimal list-inside space-y-1 text-[11px] text-blue-900/90 leading-relaxed">
              <li>
                <strong>បង្កើត Root Folder៖</strong> បង្កើត Folder ធំមួយក្នុង Google Drive ហើយចែករំលែកសិទ្ធិជា <em>"Anyone with the link can view"</em>។
              </li>
              <li>
                <strong>បង្កើត Sub-folders ជា Category៖</strong> ឈ្មោះ Sub-folder នីមួយៗ នឹងក្លាយជាឈ្មោះ Category Title លើគេហទំព័រ (ឧ. <em>"សកម្មភាពកីឡា"</em>, <em>"ពិធីចែកប័ណ្ណសរសើរ"</em>, <em>"សេចក្ដីប្រកាសផ្លូវការ"</em>...)។
              </li>
              <li>
                <strong>Upload រូបភាព៖</strong> គ្រាន់តែទម្លាក់រូបភាពចូលទៅក្នុង Sub-folder ណាមួយ រូបភាពទាំងនោះនឹងបង្ហាញក្នុង Category នោះភ្លាមៗ!
              </li>
            </ol>
          </div>

          {/* Drive Settings Form */}
          <form onSubmit={handleSaveDriveConfig} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Google Drive Root Folder ID (*)
                </label>
                <Input
                  value={driveConfig.folderId}
                  onChange={(e) => setDriveConfig({ ...driveConfig, folderId: e.target.value })}
                  placeholder="ឧ. 1A2b3C4d5E6f_FolderId..."
                  className="font-sans text-xs"
                />
                <span className="text-[10px] text-slate-400 mt-0.5 block">
                  (ជាកូដសម្គាល់ Folder ក្នុង Link Google Drive៖ drive.google.com/drive/folders/<strong>[FOLDER_ID]</strong>)
                </span>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Google Drive API Key (បើមាន)
                </label>
                <Input
                  type="password"
                  value={driveConfig.apiKey}
                  onChange={(e) => setDriveConfig({ ...driveConfig, apiKey: e.target.value })}
                  placeholder="AIzaSy..."
                  className="font-sans text-xs"
                />
                <span className="text-[10px] text-slate-400 mt-0.5 block">
                  (បើទទេ ប្រព័ន្ធនឹងប្រើទិន្នន័យ Demo/Cache រូបភាពស្ដង់ដារដែលបានរៀបចំទុក)
                </span>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2">
              <div className="text-slate-500 text-[11px]">
                បានធ្វើសមកាលកម្មចុងក្រោយ៖ <strong className="text-slate-800 font-sans">{driveConfig.lastSynced || 'ថ្មីៗ'}</strong>
              </div>

              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleTestDriveSync}
                  disabled={syncingDrive}
                  className="text-xs font-semibold border-blue-300 text-blue-700 hover:bg-blue-50"
                >
                  <RefreshCw className={`h-3.5 w-3.5 mr-1.5 ${syncingDrive ? 'animate-spin' : ''}`} />
                  {syncingDrive ? 'កំពុងទាញរូប...' : 'តេស្ត & ទាញទិន្នន័យពី Drive'}
                </Button>

                <Button
                  type="submit"
                  size="sm"
                  className="text-xs font-semibold bg-blue-700 hover:bg-blue-800 text-white shadow-xs"
                >
                  <Save className="h-4 w-4 mr-1.5" />
                  រក្សាទុកការកំណត់ Drive
                </Button>
              </div>
            </div>
          </form>
        </CardContent>
      </Card>

      {/* Add / Edit Preset Modal */}
      {presetModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 no-print backdrop-blur-xs animate-in fade-in duration-150"
          onClick={() => setPresetModalOpen(false)}
        >
          <div
            className="w-full max-w-lg rounded-3xl bg-white shadow-2xl border border-slate-200 p-6 animate-in zoom-in-95 duration-150 max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3 mb-4">
              <div className="flex items-center gap-2">
                <div className="h-8 w-8 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center">
                  <CalendarDays className="h-4 w-4" />
                </div>
                <div>
                  <h3 className="font-bold text-slate-900 font-moul text-sm">
                    {editingPreset ? 'កែប្រែគំរូកាលវិភាគឆមាស' : 'បន្ថែមគំរូកាលវិភាគថ្មី'}
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    កំណត់ចន្លោះខែឆមាសទី ១ និងឆមាសទី ២ សម្រាប់គំរូនេះ
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPresetModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSavePreset} className="space-y-4 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  ឈ្មោះគំរូកាលវិភាគ (*)
                </label>
                <Input
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  placeholder="ឧ. ស្ដង់ដារទូទៅក្រសួង, កាលវិភាគយឺត..."
                  className="text-xs"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  ការពិពណ៌នា
                </label>
                <Input
                  value={formDesc}
                  onChange={(e) => setFormDesc(e.target.value)}
                  placeholder="ឧ. សម្រាប់គ្រឹះស្ថានអនុវត្តតាមស្ដង់ដារ..."
                  className="text-xs"
                />
              </div>

              {/* Term 1 Configuration */}
              <div className="p-3.5 bg-blue-50/50 rounded-2xl border border-blue-100 space-y-3">
                <span className="font-bold text-blue-950 block text-xs font-moul">
                  ការកំណត់ឆមាសទី ១
                </span>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-medium text-slate-600 mb-1">ពីខែ (ចាប់ផ្តើម)</label>
                    <Select
                      value={formT1Start}
                      onChange={(e) => setFormT1Start(e.target.value)}
                      className="text-xs"
                    >
                      {ALL_MONTHS.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.nameKh} ({m.shortName})
                        </option>
                      ))}
                    </Select>
                  </div>
                  <div>
                    <label className="block font-medium text-slate-600 mb-1">ដល់ខែ (បញ្ចប់)</label>
                    <Select
                      value={formT1End}
                      onChange={(e) => setFormT1End(e.target.value)}
                      className="text-xs"
                    >
                      {ALL_MONTHS.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.nameKh} ({m.shortName})
                        </option>
                      ))}
                    </Select>
                  </div>
                </div>
                <div>
                  <label className="block font-medium text-slate-600 mb-1">
                    ខែប្រឡងឆមាសទី ១
                  </label>
                  <Select
                    value={formT1Exam}
                    onChange={(e) => setFormT1Exam(e.target.value)}
                    className="text-xs"
                  >
                    {ALL_MONTHS.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.nameKh} (ប្រឡងឆមាសទី ១)
                      </option>
                    ))}
                  </Select>
                </div>
              </div>

              {/* Term 2 Configuration */}
              <div className="p-3.5 bg-indigo-50/50 rounded-2xl border border-indigo-100 space-y-3">
                <span className="font-bold text-indigo-950 block text-xs font-moul">
                  ការកំណត់ឆមាសទី ២
                </span>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-medium text-slate-600 mb-1">ពីខែ (ចាប់ផ្តើម)</label>
                    <Select
                      value={formT2Start}
                      onChange={(e) => setFormT2Start(e.target.value)}
                      className="text-xs"
                    >
                      {ALL_MONTHS.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.nameKh} ({m.shortName})
                        </option>
                      ))}
                    </Select>
                  </div>
                  <div>
                    <label className="block font-medium text-slate-600 mb-1">ដល់ខែ (បញ្ចប់)</label>
                    <Select
                      value={formT2End}
                      onChange={(e) => setFormT2End(e.target.value)}
                      className="text-xs"
                    >
                      {ALL_MONTHS.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.nameKh} ({m.shortName})
                        </option>
                      ))}
                    </Select>
                  </div>
                </div>
                <div>
                  <label className="block font-medium text-slate-600 mb-1">
                    ខែប្រឡងឆមាសទី ២
                  </label>
                  <Select
                    value={formT2Exam}
                    onChange={(e) => setFormT2Exam(e.target.value)}
                    className="text-xs"
                  >
                    {ALL_MONTHS.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.nameKh} (ប្រឡងឆមាសទី ២)
                      </option>
                    ))}
                  </Select>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setPresetModalOpen(false)}
                  className="text-xs"
                >
                  បោះបង់
                </Button>
                <Button
                  type="submit"
                  size="sm"
                  className="text-xs font-semibold bg-indigo-600 hover:bg-indigo-700 text-white"
                >
                  {editingPreset ? 'រក្សាទុកការកែប្រែ' : 'បង្កើតគំរូ'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Google Apps Script Setup Guide Modal */}
      {showScriptModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
          onClick={() => setShowScriptModal(false)}
        >
          <div
            className="w-full max-w-2xl max-h-[90vh] flex flex-col rounded-2xl bg-white shadow-2xl border border-slate-200 overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b px-6 py-4 bg-emerald-50 text-emerald-950">
              <h3 className="font-bold text-sm font-moul flex items-center gap-2">
                <FileSpreadsheet className="h-5 w-5 text-emerald-600" />
                របៀបកំណត់ Google Sheets Backup (ស្វ័យប្រវត្តិ)
              </h3>
              <button
                type="button"
                onClick={() => setShowScriptModal(false)}
                className="text-slate-400 hover:text-slate-700"
              >
                ✕
              </button>
            </div>
            <div className="p-6 space-y-4 overflow-y-auto text-xs leading-relaxed text-slate-700">
              <div className="space-y-2">
                <p className="font-bold text-slate-900">ជំហានងាយៗចំនួន ៤៖</p>
                <ol className="list-decimal list-inside space-y-1.5 pl-1">
                  <li>បើក Google Drive ហើយបង្កើតឯកសារ <strong>Google Sheets</strong> ថ្មីមួយ (ឧ. ឈ្មោះ <em>"School_Backup"</em>)។</li>
                  <li>នៅលើ Google Sheets នោះ ចុចលើ <strong>Extensions (ផ្នែកបន្ថែម)</strong> ➔ ជ្រើសរើស <strong>Apps Script</strong>។</li>
                  <li>លុបកូដចាស់ចោលទាំងអស់ រួច <strong>Paste (បិទភ្ជាប់) កូដខាងក្រោម</strong> ចូល រួចចុច <strong>Save (រូបថាស)</strong>។</li>
                  <li>
                    ចុចប៊ូតុង <strong>Deploy (ដាក់ពង្រាយ)</strong> ➔ <strong>New deployment</strong> ➔ ជ្រើសរើសប្រភេទ <strong>Web app</strong>៖
                    <ul className="list-disc list-inside pl-4 mt-1 space-y-1 text-slate-600">
                      <li>Execute as: <strong>Me (គណនីរបស់អ្នក)</strong></li>
                      <li>Who has access: <strong>Anyone (អ្នកណាក៏បាន)</strong></li>
                    </ul>
                    ចុច Deploy រួច <strong>Copy យក Web App URL</strong> មកបិទភ្ជាប់ក្នុងប្រអប់ខាងលើជាការស្រេច!
                  </li>
                </ol>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-slate-800">កូដ Google Apps Script (ចុច Copy យកទៅបិទភ្ជាប់)៖</span>
                  <Button
                    size="sm"
                    variant="outline"
                    className="text-xs h-7 border-emerald-300 text-emerald-800"
                    onClick={() => {
                      navigator.clipboard.writeText(GOOGLE_APPS_SCRIPT_TEMPLATE);
                      setCopiedScript(true);
                      setTimeout(() => setCopiedScript(false), 2500);
                    }}
                  >
                    {copiedScript ? '✓ បានចម្លងកូដរួចរាល់' : 'ចម្លងកូដ (Copy Code)'}
                  </Button>
                </div>
                <pre className="p-3 bg-slate-900 text-emerald-400 font-sans text-[11px] rounded-xl overflow-x-auto max-h-56 select-all">
                  {GOOGLE_APPS_SCRIPT_TEMPLATE}
                </pre>
              </div>
            </div>
            <div className="border-t p-4 flex justify-end bg-slate-50">
              <Button
                size="sm"
                className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs"
                onClick={() => setShowScriptModal(false)}
              >
                យល់ព្រម
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
