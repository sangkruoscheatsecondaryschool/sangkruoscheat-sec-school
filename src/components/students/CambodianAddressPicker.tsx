import { useEffect, useState, useRef } from 'react';
import { Select } from '@/components/ui/select';
import {
  AdminAddressItem,
  fetchProvinces,
  fetchDistricts,
  fetchCommunes,
  fetchVillages,
  formatKhmerUnit,
  resolveAddressFromDb,
} from '@/services/addressService';
import { MapPin, Loader2 } from 'lucide-react';

interface CambodianAddressPickerProps {
  label?: string;
  value?: string | null;
  onChange: (code: string, resolvedAddress: string) => void;
  required?: boolean;
}

export function CambodianAddressPicker({
  label = 'អាសយដ្ឋានបច្ចុប្បន្ន (រដ្ឋបាលកម្ពុជា)',
  value,
  onChange,
  required = false,
}: CambodianAddressPickerProps) {
  const [provinces, setProvinces] = useState<AdminAddressItem[]>([]);
  const [districts, setDistricts] = useState<AdminAddressItem[]>([]);
  const [communes, setCommunes] = useState<AdminAddressItem[]>([]);
  const [villages, setVillages] = useState<AdminAddressItem[]>([]);

  const [provinceCode, setProvinceCode] = useState('');
  const [districtCode, setDistrictCode] = useState('');
  const [communeCode, setCommuneCode] = useState('');
  const [villageCode, setVillageCode] = useState('');
  const [resolvedAddress, setResolvedAddress] = useState('');

  const [loadingProvinces, setLoadingProvinces] = useState(false);
  const [loadingDistricts, setLoadingDistricts] = useState(false);
  const [loadingCommunes, setLoadingCommunes] = useState(false);
  const [loadingVillages, setLoadingVillages] = useState(false);

  // Prevent circular update loops
  const lastEmittedCode = useRef<string | null>(null);

  // 1. Initial load of provinces
  useEffect(() => {
    let isMounted = true;
    setLoadingProvinces(true);
    fetchProvinces().then((provs) => {
      if (isMounted) {
        setProvinces(provs);
        setLoadingProvinces(false);
      }
    });
    return () => {
      isMounted = false;
    };
  }, []);

  // 2. Synchronize internal state when external `value` prop changes
  useEffect(() => {
    if (!value || value === lastEmittedCode.current) {
      if (!value) {
        setProvinceCode('');
        setDistrictCode('');
        setCommuneCode('');
        setVillageCode('');
        setResolvedAddress('');
      }
      return;
    }

    const clean = value.trim();
    const p = clean.slice(0, 2);
    const d = clean.length >= 4 ? clean.slice(0, 4) : '';
    const c = clean.length >= 6 ? clean.slice(0, 6) : '';
    const v = clean.length >= 8 ? clean.slice(0, 8) : '';

    setProvinceCode(p);
    setDistrictCode(d);
    setCommuneCode(c);
    setVillageCode(v);

    // Resolve human-readable address from DB
    resolveAddressFromDb(clean).then((addr) => {
      setResolvedAddress(addr);
    });

    // Cascading fetch
    if (p) {
      setLoadingDistricts(true);
      fetchDistricts(p).then((dists) => {
        setDistricts(dists);
        setLoadingDistricts(false);
      });
    } else {
      setDistricts([]);
    }

    if (d) {
      setLoadingCommunes(true);
      fetchCommunes(d).then((comms) => {
        setCommunes(comms);
        setLoadingCommunes(false);
      });
    } else {
      setCommunes([]);
    }

    if (c) {
      setLoadingVillages(true);
      fetchVillages(c).then((vills) => {
        setVillages(vills);
        setLoadingVillages(false);
      });
    } else {
      setVillages([]);
    }
  }, [value]);

  const notifyChange = async (code: string) => {
    lastEmittedCode.current = code;
    const resolved = await resolveAddressFromDb(code);
    setResolvedAddress(resolved);
    onChange(code, resolved);
  };

  const handleProvinceChange = async (newP: string) => {
    setProvinceCode(newP);
    setDistrictCode('');
    setCommuneCode('');
    setVillageCode('');
    setCommunes([]);
    setVillages([]);

    if (newP) {
      setLoadingDistricts(true);
      const dists = await fetchDistricts(newP);
      setDistricts(dists);
      setLoadingDistricts(false);
      await notifyChange(newP);
    } else {
      setDistricts([]);
      await notifyChange('');
    }
  };

  const handleDistrictChange = async (newD: string) => {
    setDistrictCode(newD);
    setCommuneCode('');
    setVillageCode('');
    setVillages([]);

    if (newD) {
      setLoadingCommunes(true);
      const comms = await fetchCommunes(newD);
      setCommunes(comms);
      setLoadingCommunes(false);
      await notifyChange(newD);
    } else {
      setCommunes([]);
      await notifyChange(provinceCode);
    }
  };

  const handleCommuneChange = async (newC: string) => {
    setCommuneCode(newC);
    setVillageCode('');

    if (newC) {
      setLoadingVillages(true);
      const vills = await fetchVillages(newC);
      setVillages(vills);
      setLoadingVillages(false);
      await notifyChange(newC);
    } else {
      setVillages([]);
      await notifyChange(districtCode || provinceCode);
    }
  };

  const handleVillageChange = async (newV: string) => {
    setVillageCode(newV);
    const finalCode = newV || communeCode || districtCode || provinceCode;
    await notifyChange(finalCode);
  };

  const currentCode = villageCode || communeCode || districtCode || provinceCode;

  return (
    <div className="space-y-2.5 p-3.5 rounded-xl border border-slate-200 bg-slate-50/70 shadow-sm">
      <div className="flex items-center justify-between">
        <label className="block text-xs font-semibold text-slate-800">
          <MapPin className="inline h-3.5 w-3.5 mr-1 text-blue-600 mb-0.5" />
          {label} {required && <span className="text-red-500">*</span>}
        </label>
        {currentCode && (
          <span className="text-[10px] font-mono text-slate-500 bg-white px-2 py-0.5 rounded border border-slate-200">
            កូដ៖ {currentCode}
          </span>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
        {/* 1. Province Selector */}
        <div>
          <label className="block text-[11px] text-slate-600 mb-1 font-medium">
            ខេត្ត / រាជធានី
            {loadingProvinces && <Loader2 className="inline ml-1 h-3 w-3 animate-spin text-blue-600" />}
          </label>
          <Select
            value={provinceCode}
            onChange={(e) => handleProvinceChange(e.target.value)}
            disabled={loadingProvinces}
            className="text-xs h-9 bg-white"
          >
            <option value="">-- ជ្រើសរើសខេត្ត/រាជធានី --</option>
            {provinces.map((p) => (
              <option key={p.code} value={p.code.padStart(2, '0')}>
                {formatKhmerUnit(p)}
              </option>
            ))}
          </Select>
        </div>

        {/* 2. District Selector */}
        <div>
          <label className="block text-[11px] text-slate-600 mb-1 font-medium">
            ស្រុក / ខណ្ឌ / ក្រុង
            {loadingDistricts && <Loader2 className="inline ml-1 h-3 w-3 animate-spin text-blue-600" />}
          </label>
          <Select
            value={districtCode}
            onChange={(e) => handleDistrictChange(e.target.value)}
            disabled={!provinceCode || loadingDistricts || districts.length === 0}
            className="text-xs h-9 bg-white disabled:bg-slate-100"
          >
            <option value="">
              {!provinceCode
                ? '-- រង់ចាំរើសខេត្ត --'
                : districts.length === 0
                ? '-- គ្មានទិន្នន័យ --'
                : '-- ជ្រើសរើសស្រុក/ខណ្ឌ --'}
            </option>
            {districts.map((d) => (
              <option key={d.code} value={d.code}>
                {formatKhmerUnit(d, provinceCode)}
              </option>
            ))}
          </Select>
        </div>

        {/* 3. Commune Selector */}
        <div>
          <label className="block text-[11px] text-slate-600 mb-1 font-medium">
            ឃុំ / សង្កាត់
            {loadingCommunes && <Loader2 className="inline ml-1 h-3 w-3 animate-spin text-blue-600" />}
          </label>
          <Select
            value={communeCode}
            onChange={(e) => handleCommuneChange(e.target.value)}
            disabled={!districtCode || loadingCommunes || communes.length === 0}
            className="text-xs h-9 bg-white disabled:bg-slate-100"
          >
            <option value="">
              {!districtCode
                ? '-- រង់ចាំរើសស្រុក --'
                : communes.length === 0
                ? '-- គ្មានទិន្នន័យ --'
                : '-- ជ្រើសរើសឃុំ/សង្កាត់ --'}
            </option>
            {communes.map((c) => (
              <option key={c.code} value={c.code}>
                {formatKhmerUnit(c, provinceCode)}
              </option>
            ))}
          </Select>
        </div>

        {/* 4. Village Selector */}
        <div>
          <label className="block text-[11px] text-slate-600 mb-1 font-medium">
            ភូមិ
            {loadingVillages && <Loader2 className="inline ml-1 h-3 w-3 animate-spin text-blue-600" />}
          </label>
          <Select
            value={villageCode}
            onChange={(e) => handleVillageChange(e.target.value)}
            disabled={!communeCode || loadingVillages || villages.length === 0}
            className="text-xs h-9 bg-white disabled:bg-slate-100"
          >
            <option value="">
              {!communeCode
                ? '-- រង់ចាំរើសឃុំ --'
                : villages.length === 0
                ? '-- គ្មានទិន្នន័យ --'
                : '-- ជ្រើសរើសភូមិ --'}
            </option>
            {villages.map((v) => (
              <option key={v.code} value={v.code}>
                {formatKhmerUnit(v, provinceCode)}
              </option>
            ))}
          </Select>
        </div>
      </div>

      {resolvedAddress && (
        <p className="text-[11px] text-blue-900 bg-blue-50/90 p-2.5 rounded-lg border border-blue-200 font-medium">
          <strong className="text-blue-950 font-semibold">អាសយដ្ឋានពេញលេញ៖</strong> {resolvedAddress}
        </p>
      )}
    </div>
  );
}
