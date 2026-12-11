import React, { useEffect, useState } from 'react';
import { Calendar, CheckCircle2, MessageSquare, Plus, Sprout, Trash2 } from 'lucide-react';
import { apiFetch } from '../lib/api';
import type {
  AppPage,
  CropCatalogItem,
  FarmerCrop,
  HarvestReminder,
  MandiPriceRecord,
  User,
  WeatherResponse,
} from '../types';

const CROP_STAGES = ['Sowing / Nursery', 'Vegetative', 'Flowering', 'Fruiting / Grain Fill', 'Maturity / Ready to Harvest'];

interface CropIntelligenceViewProps {
  user: User | null;
  initialTab?: 'crops' | 'planner';
  onNavigate: (page: AppPage) => void;
  onAskAdvisor: (q: string) => void;
}

export const CropIntelligenceView: React.FC<CropIntelligenceViewProps> = ({
  user,
  initialTab = 'crops',
  onNavigate,
  onAskAdvisor,
}) => {
  const [tab, setTab] = useState<'crops' | 'planner'>(initialTab);
  const [catalog, setCatalog] = useState<CropCatalogItem[]>([]);
  const [myCrops, setMyCrops] = useState<FarmerCrop[]>([]);
  const [reminders, setReminders] = useState<HarvestReminder[]>([]);
  const [selectedCrop, setSelectedCrop] = useState<FarmerCrop | null>(null);
  const [storageCondition, setStorageCondition] = useState<'ambient' | 'ventilated' | 'cold_storage'>('ambient');
  const [weather, setWeather] = useState<WeatherResponse | null>(null);
  const [weatherError, setWeatherError] = useState('');
  const [mandiPrices, setMandiPrices] = useState<MandiPriceRecord[]>([]);
  const [showAddForm, setShowAddForm] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  // Form state
  const [cropName, setCropName] = useState('Tomato');
  const [variety, setVariety] = useState('');
  const [sowingDate, setSowingDate] = useState(new Date().toISOString().slice(0, 10));
  const [harvestDate, setHarvestDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 45);
    return d.toISOString().slice(0, 10);
  });
  const [area, setArea] = useState('2');
  const [stage, setStage] = useState(CROP_STAGES[3]);
  const [notes, setNotes] = useState('');

  // Reminder form
  const [remCropId, setRemCropId] = useState<number>(0);
  const [remDate, setRemDate] = useState(new Date().toISOString().slice(0, 10));
  const [remNote, setRemNote] = useState('');

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  const loadData = async () => {
    try {
      const cat = await apiFetch<{ crops: CropCatalogItem[] }>('/api/crops/catalog');
      setCatalog(cat.crops);

      if (user) {
        const [fc, rem] = await Promise.all([
          apiFetch<{ crops: FarmerCrop[] }>('/api/farmer/crops'),
          apiFetch<{ reminders: HarvestReminder[] }>('/api/farmer/reminders'),
        ]);
        setMyCrops(fc.crops);
        setReminders(rem.reminders);
        if (fc.crops.length > 0) {
          setSelectedCrop((prev) => {
            if (!prev) return fc.crops[0];
            return fc.crops.find((c) => c.id === prev.id) || fc.crops[0];
          });
          setRemCropId((prev) => prev || fc.crops[0].id);
        }
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Unable to load crop records.');
    }
  };

  useEffect(() => {
    loadData();
  }, [user?.id]);

  useEffect(() => {
    const targetCrop = selectedCrop?.crop_name || cropName;
    const targetStage = selectedCrop?.crop_stage || CROP_STAGES[4];
    const lat = user?.latitude ?? 13.1367;
    const lon = user?.longitude ?? 78.1292;
    const label = [user?.village, user?.district, user?.state].filter(Boolean).join(', ') || 'Kolar, Karnataka';
    const preferredState = user?.state || 'Karnataka';

    setWeatherError('');
    const wQs = new URLSearchParams({
      lat: String(lat),
      lon: String(lon),
      label,
      crop: targetCrop,
      stage: targetStage,
      storage: storageCondition,
    });

    apiFetch<WeatherResponse>(`/api/weather?${wQs.toString()}`)
      .then((w) => {
        setWeather(w);
        if (!w.available) setWeatherError(w.error || 'Weather exposure unavailable.');
      })
      .catch((err: any) => {
        setWeather(null);
        setWeatherError(err?.message || 'Weather exposure unavailable.');
      });

    const mQs = new URLSearchParams({
      commodity: targetCrop,
      preferredState,
      lat: String(lat),
      lon: String(lon),
      prioritizeLocation: '1',
      limit: '4',
    });
    apiFetch<{ records: MandiPriceRecord[] }>(`/api/mandi/prices?${mQs.toString()}`)
      .then((r) => setMandiPrices(r.records))
      .catch(() => setMandiPrices([]));
  }, [selectedCrop?.id, selectedCrop?.crop_stage, cropName, storageCondition, user?.id, user?.latitude, user?.longitude]);

  const handleAddCrop = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    try {
      const res = await apiFetch<{ crop: FarmerCrop }>('/api/farmer/crops', {
        method: 'POST',
        body: JSON.stringify({
          crop_name: cropName,
          variety,
          sowing_date: sowingDate,
          expected_harvest_date: harvestDate,
          cultivated_area: Number(area) || 1,
          crop_stage: stage,
          notes,
        }),
      });
      setShowAddForm(false);
      setVariety('');
      setNotes('');
      await loadData();
      setSelectedCrop(res.crop);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Unable to register crop.');
    }
  };

  const handleUpdateStage = async (cropId: number, nextStage: string) => {
    setErrorMsg('');
    try {
      await apiFetch(`/api/farmer/crops/${cropId}`, {
        method: 'PUT',
        body: JSON.stringify({ crop_stage: nextStage }),
      });
      await loadData();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Unable to update crop stage.');
    }
  };

  const handleDeleteCrop = async (cropId: number) => {
    setErrorMsg('');
    try {
      await apiFetch(`/api/farmer/crops/${cropId}`, { method: 'DELETE' });
      setSelectedCrop(null);
      await loadData();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Unable to remove crop.');
    }
  };

  const handleAddReminder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!remCropId) return;
    setErrorMsg('');
    try {
      await apiFetch('/api/farmer/reminders', {
        method: 'POST',
        body: JSON.stringify({ farmer_crop_id: remCropId, reminder_date: remDate, note: remNote }),
      });
      setRemNote('');
      await loadData();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Unable to save reminder.');
    }
  };

  const handleToggleReminder = async (r: HarvestReminder) => {
    setErrorMsg('');
    try {
      await apiFetch(`/api/farmer/reminders/${r.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ is_completed: !r.is_completed }),
      });
      await loadData();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Unable to update reminder.');
    }
  };

  const activeCatalogItem = catalog.find(
    (c) => c.name.toLowerCase() === (selectedCrop?.crop_name || cropName).toLowerCase()
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="inline-flex max-w-full overflow-x-auto rounded-lg border border-[#DCE5DA] bg-white p-1">
          <button
            type="button"
            onClick={() => setTab('crops')}
            className={`rounded-md px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              tab === 'crops' ? 'bg-[#174D35] text-white' : 'text-[#4A5A50]'
            }`}
          >
            Crop Intelligence & Details
          </button>
          <button
            type="button"
            onClick={() => setTab('planner')}
            className={`rounded-md px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              tab === 'planner' ? 'bg-[#174D35] text-white' : 'text-[#4A5A50]'
            }`}
          >
            Harvest Planner & Reminders
          </button>
        </div>

        {user && (
          <button
            type="button"
            onClick={() => setShowAddForm((s) => !s)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#174D35] px-4 py-2 text-xs font-semibold text-white hover:bg-[#123D2A] cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Add Cultivated Crop</span>
          </button>
        )}
      </div>

      {errorMsg && (
        <div className="rounded-lg border border-[#D9534F]/30 bg-[#D9534F]/10 px-4 py-2.5 text-xs text-[#B33935]">
          {errorMsg}
        </div>
      )}

      {!user && (
        <div className="rounded-xl border border-[#DCE5DA] bg-white p-5 flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-sm font-semibold text-[#202D25]">Sign in to save your farm crops and harvest reminders</p>
            <p className="text-xs text-[#718076]">
              Below you can still browse our crop catalog reference notes, local weather exposure, and mandi prices.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('login')}
            className="rounded-lg bg-[#174D35] px-4 py-2 text-xs font-semibold text-white cursor-pointer"
          >
            Sign In
          </button>
        </div>
      )}

      {showAddForm && user && (
        <form onSubmit={handleAddCrop} className="rounded-xl border border-[#DCE5DA] bg-white p-5 space-y-4">
          <h3 className="font-display text-base font-semibold text-[#174D35]">Register Active Crop</h3>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-medium text-[#718076]">Crop</label>
              <select
                value={cropName}
                onChange={(e) => setCropName(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#CBD6CA] bg-white px-3 py-2 text-sm"
              >
                {catalog.map((c) => (
                  <option key={c.id} value={c.name}>
                    {c.name} ({c.category})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#718076]">Variety (optional)</label>
              <input
                type="text"
                value={variety}
                onChange={(e) => setVariety(e.target.value)}
                placeholder="e.g., Arka Rakshak"
                className="mt-1 w-full rounded-lg border border-[#CBD6CA] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#718076]">Cultivated Area (Acres)</label>
              <input
                type="number"
                step="0.5"
                min="0.1"
                value={area}
                onChange={(e) => setArea(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#CBD6CA] px-3 py-2 text-sm font-mono-num"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#718076]">Sowing Date</label>
              <input
                type="date"
                required
                value={sowingDate}
                onChange={(e) => setSowingDate(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#CBD6CA] px-3 py-2 text-sm font-mono-num"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#718076]">Expected Harvest Date</label>
              <input
                type="date"
                required
                value={harvestDate}
                onChange={(e) => setHarvestDate(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#CBD6CA] px-3 py-2 text-sm font-mono-num"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#718076]">Current Crop Stage</label>
              <select
                value={stage}
                onChange={(e) => setStage(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#CBD6CA] bg-white px-3 py-2 text-sm"
              >
                {CROP_STAGES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="rounded-lg border border-[#CBD6CA] px-4 py-2 text-xs font-semibold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-lg bg-[#174D35] px-5 py-2 text-xs font-semibold text-white cursor-pointer"
            >
              Save Crop
            </button>
          </div>
        </form>
      )}

      {tab === 'crops' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Active Crops List */}
          <div className="lg:col-span-5 space-y-3">
            <h3 className="font-display text-base font-semibold text-[#202D25]">
              {user ? `Your Registered Crops (${myCrops.length})` : 'Reference Crop Catalog'}
            </h3>
            {user ? (
              myCrops.length === 0 ? (
                <div className="rounded-xl border border-dashed border-[#CBD6CA] bg-white p-6 text-center text-sm text-[#718076]">
                  No crops added yet. Click "Add Cultivated Crop" above to track harvest dates and weather exposure.
                </div>
              ) : (
                myCrops.map((fc) => (
                  <div
                    key={fc.id}
                    onClick={() => setSelectedCrop(fc)}
                    className={`rounded-xl border p-4 cursor-pointer transition-colors ${
                      selectedCrop?.id === fc.id
                        ? 'border-[#174D35] bg-white'
                        : 'border-[#E2E8E1] bg-white/70 hover:bg-white'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-semibold text-[#174D35]">
                          {fc.crop_name} {fc.variety ? `(${fc.variety})` : ''}
                        </p>
                        <p className="mt-0.5 text-xs text-[#718076]">
                          Stage: {fc.crop_stage} · {fc.cultivated_area} {fc.area_unit}
                        </p>
                        <p className="mt-1 font-mono-num text-xs text-[#4A5A50]">
                          Expected Harvest: {fc.expected_harvest_date}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDeleteCrop(fc.id);
                        }}
                        className="text-[#718076] hover:text-[#D9534F] p-1 cursor-pointer"
                        title="Remove crop"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))
              )
            ) : (
              catalog.slice(0, 6).map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setCropName(c.name)}
                  className={`w-full text-left rounded-xl border p-4 cursor-pointer ${
                    cropName === c.name ? 'border-[#174D35] bg-white' : 'border-[#E2E8E1] bg-white/70'
                  }`}
                >
                  <p className="font-semibold text-[#174D35]">{c.name}</p>
                  <p className="text-xs text-[#718076]">
                    {c.category} · Perishability: {c.perishability} · ~{c.typical_days_to_harvest} days
                  </p>
                </button>
              ))
            )}
          </div>

          {/* Crop Details & Intelligence Panel */}
          <div className="lg:col-span-7 rounded-xl border border-[#E2E8E1] bg-white p-6 space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#EEF2EC] pb-4">
              <div>
                <div className="flex items-center gap-2 text-xs font-semibold text-[#2F855A]">
                  <Sprout className="w-4 h-4" />
                  <span>Crop Details & Stage Monitoring</span>
                </div>
                <h3 className="mt-1 font-display text-xl font-bold text-[#174D35]">
                  {selectedCrop ? `${selectedCrop.crop_name} ${selectedCrop.variety}` : cropName}
                </h3>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {selectedCrop && (
                  <select
                    value={selectedCrop.crop_stage}
                    onChange={(e) => handleUpdateStage(selectedCrop.id, e.target.value)}
                    className="rounded-lg border border-[#CBD6CA] bg-[#F7F9F4] px-3 py-1.5 text-xs font-medium"
                  >
                    {CROP_STAGES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                )}
                <select
                  value={storageCondition}
                  onChange={(e) => setStorageCondition(e.target.value as any)}
                  aria-label="Storage condition"
                  className="rounded-lg border border-[#CBD6CA] bg-white px-3 py-1.5 text-xs font-medium"
                >
                  <option value="ambient">Ambient / Field</option>
                  <option value="ventilated">Ventilated Shed</option>
                  <option value="cold_storage">Cold Storage</option>
                </select>
              </div>
            </div>

            {activeCatalogItem && (
              <div className="rounded-lg bg-[#F7F9F4] p-4 border border-[#E2E8E1] space-y-2 text-sm">
                <p className="font-semibold text-[#202D25]">Stage & Post-Harvest Monitoring Guidance</p>
                <p className="text-xs leading-relaxed text-[#4A5A50]">{activeCatalogItem.monitoring_notes}</p>
                <p className="text-xs text-[#718076] font-mono-num">
                  Ideal temperature: {activeCatalogItem.ideal_temp_min}°C–{activeCatalogItem.ideal_temp_max}°C · Safe
                  humidity ≤ {activeCatalogItem.ideal_humidity_max}% · Perishability: {activeCatalogItem.perishability}
                </p>
                <p className="text-[11px] text-[#718076]">
                  Note: For pest or disease chemical treatments, always verify local recommendations with your nearest Krishi Vigyan Kendra (KVK).
                </p>
              </div>
            )}

            {/* Weather Exposure + Market Snapshot for this Crop */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="rounded-lg border border-[#E2E8E1] p-4">
                <p className="text-xs font-semibold text-[#718076]">Local Weather Exposure & Spoilage Risk</p>
                {weatherError ? (
                  <p className="mt-2 text-xs text-[#B33935]">{weatherError}</p>
                ) : weather?.current ? (
                  <div className="mt-2 space-y-1.5 text-xs text-[#4A5A50]">
                    <p className="font-semibold text-[#202D25]">
                      {weather.current.temperature}°C · {weather.current.humidity}% humidity · {weather.current.condition}
                    </p>
                    <p>
                      Spoilage Risk: <strong className="text-[#174D35]">{weather.spoilageRisk?.level}</strong> (
                      {weather.spoilageRisk?.harvestingStatus} · {weather.spoilageRisk?.storageCondition})
                    </p>
                    <p className="text-[11px] leading-relaxed text-[#718076]">
                      {weather.spoilageRisk?.reason}
                    </p>
                  </div>
                ) : (
                  <p className="mt-2 text-xs text-[#718076]">Loading weather...</p>
                )}
              </div>

              <div className="rounded-lg border border-[#E2E8E1] p-4">
                <p className="text-xs font-semibold text-[#718076]">Recent Mandi Rates ({user?.state || 'Karnataka'} Priority)</p>
                {mandiPrices.length > 0 ? (
                  <div className="mt-2 space-y-2 text-xs">
                    {mandiPrices.slice(0, 3).map((m) => (
                      <div key={m.id} className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-[#202D25] font-medium truncate">{m.market_name}</p>
                          <p className="text-[11px] text-[#718076]">
                            {m.arrival_date} · {m.is_sample ? 'Reference Snapshot' : 'Live APMC'}
                            {m.distanceKm != null ? ` · ${m.distanceKm} km` : ''}
                          </p>
                        </div>
                        <span className="font-mono-num font-bold text-[#174D35] shrink-0">
                          ₹{m.modal_price.toLocaleString('en-IN')}/qtl
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="mt-2 text-xs text-[#718076]">No recent price records available.</p>
                )}
              </div>
            </div>

            {/* Crop-Specific Questions */}
            <div>
              <p className="text-xs font-semibold text-[#718076]">Ask AI Krishi Advisor about this crop</p>
              <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                {[
                  `What should I monitor during the current stage of ${selectedCrop?.crop_name || cropName}?`,
                  `What weather conditions should I watch for ${selectedCrop?.crop_name || cropName}?`,
                  `What is the current mandi price for ${selectedCrop?.crop_name || cropName}?`,
                  `When should I start planning harvesting for ${selectedCrop?.crop_name || cropName}?`,
                ].map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => onAskAdvisor(q)}
                    className="flex items-center gap-2 rounded-lg border border-[#DCE5DA] bg-[#F7F9F4] px-3 py-2 text-left text-xs font-medium text-[#174D35] hover:bg-[#EAEFE8] cursor-pointer"
                  >
                    <MessageSquare className="w-3.5 h-3.5 shrink-0" />
                    <span>{q}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {tab === 'planner' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="lg:col-span-6 rounded-xl border border-[#E2E8E1] bg-white p-5 space-y-4">
            <h3 className="font-display text-base font-semibold text-[#202D25]">
              Schedule Harvest Reminder
            </h3>
            {!user || myCrops.length === 0 ? (
              <p className="text-sm text-[#718076]">
                {user
                  ? 'Add a cultivated crop first to schedule harvest reminders.'
                  : 'Sign in and add your crops to schedule harvest reminders.'}
              </p>
            ) : (
              <form onSubmit={handleAddReminder} className="space-y-3">
                <div>
                  <label className="block text-xs font-medium text-[#718076]">Select Crop</label>
                  <select
                    value={remCropId}
                    onChange={(e) => setRemCropId(Number(e.target.value))}
                    className="mt-1 w-full rounded-lg border border-[#CBD6CA] bg-white px-3 py-2 text-sm"
                  >
                    {myCrops.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.crop_name} (Harvest: {c.expected_harvest_date})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#718076]">Reminder Date</label>
                  <input
                    type="date"
                    required
                    value={remDate}
                    onChange={(e) => setRemDate(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-[#CBD6CA] px-3 py-2 text-sm font-mono-num"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#718076]">Checklist Note</label>
                  <input
                    type="text"
                    value={remNote}
                    onChange={(e) => setRemNote(e.target.value)}
                    placeholder="e.g., Arrange crates & book harvester"
                    className="mt-1 w-full rounded-lg border border-[#CBD6CA] px-3 py-2 text-sm"
                  />
                </div>
                <button
                  type="submit"
                  className="inline-flex items-center gap-2 rounded-lg bg-[#174D35] px-4 py-2 text-xs font-semibold text-white cursor-pointer"
                >
                  <Calendar className="w-4 h-4" />
                  <span>Set Harvest Reminder</span>
                </button>
              </form>
            )}
          </div>

          <div className="lg:col-span-6 rounded-xl border border-[#E2E8E1] bg-white p-5 space-y-4">
            <h3 className="font-display text-base font-semibold text-[#202D25]">
              Upcoming Harvest Reminders & 7-Day Window
            </h3>
            {reminders.length === 0 ? (
              <p className="text-sm text-[#718076]">No reminders scheduled yet.</p>
            ) : (
              <div className="divide-y divide-[#EEF2EC]">
                {reminders.map((r) => (
                  <div key={r.id} className="flex items-center justify-between py-2.5 text-sm">
                    <div>
                      <p className={`font-medium ${r.is_completed ? 'line-through text-[#718076]' : 'text-[#202D25]'}`}>
                        {r.crop_name} — {r.note || 'Harvest preparation'}
                      </p>
                      <p className="text-xs text-[#718076] font-mono-num">
                        Reminder: {r.reminder_date} · Target Harvest: {r.expected_harvest_date}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleToggleReminder(r)}
                      className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium cursor-pointer ${
                        r.is_completed ? 'bg-[#EAEFE8] text-[#2F855A]' : 'border border-[#CBD6CA] text-[#4A5A50]'
                      }`}
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>{r.is_completed ? 'Done' : 'Complete'}</span>
                    </button>
                  </div>
                ))}
              </div>
            )}

            {weather?.forecast && weather.forecast.length > 0 && (
              <div className="border-t border-[#EEF2EC] pt-3">
                <p className="text-xs font-semibold text-[#718076]">7-Day Weather Around Harvest</p>
                <div className="mt-2 grid grid-cols-4 sm:grid-cols-7 gap-1.5 text-center text-[11px]">
                  {weather.forecast.map((d) => (
                    <div key={d.date} className="rounded-md bg-[#F7F9F4] p-1.5">
                      <p className="font-mono-num font-semibold">{d.date.slice(5)}</p>
                      <p className="text-[#2F855A] font-mono-num">{d.rainProbability}%</p>
                      <p className="text-[#718076] font-mono-num">{Math.round(d.tempMax)}°</p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
