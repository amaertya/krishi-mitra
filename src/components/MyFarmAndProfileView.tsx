import React, { useEffect, useState } from 'react';
import { Bookmark, Calendar, LogOut, MapPin, Save, Sprout, Trash2 } from 'lucide-react';
import { apiFetch, setMemoryToken } from '../lib/api';
import { PWAInstallButton } from '../hooks/usePWA';
import type { AppPage, BookingRecord, FarmerCrop, HarvestReminder, LanguageCode, User } from '../types';

const CROPS_OPTIONS = ['Tomato', 'Onion', 'Potato', 'Ragi', 'Maize', 'Paddy', 'Groundnut', 'Chilli', 'Cotton', 'Tur Dal'];

interface MyFarmAndProfileProps {
  mode: 'my-farm' | 'profile';
  user: User | null;
  onUserUpdated: (user: User | null) => void;
  onNavigate: (page: AppPage) => void;
}

export const MyFarmAndProfileView: React.FC<MyFarmAndProfileProps> = ({
  mode,
  user,
  onUserUpdated,
  onNavigate,
}) => {
  const [crops, setCrops] = useState<FarmerCrop[]>([]);
  const [reminders, setReminders] = useState<HarvestReminder[]>([]);
  const [savedMarkets, setSavedMarkets] = useState<any[]>([]);
  const [bookings, setBookings] = useState<BookingRecord[]>([]);

  // Profile edit state
  const [fullName, setFullName] = useState(user?.full_name || '');
  const [lang, setLang] = useState<LanguageCode>(user?.preferred_language || 'en');
  const [stateName, setStateName] = useState(user?.state || 'Karnataka');
  const [district, setDistrict] = useState(user?.district || '');
  const [village, setVillage] = useState(user?.village || '');
  const [pinCode, setPinCode] = useState(user?.pin_code || '');
  const [farmSize, setFarmSize] = useState(user?.farm_size ? String(user.farm_size) : '');
  const [primaryCrops, setPrimaryCrops] = useState<string[]>(user?.primary_crops || []);
  const [saveMsg, setSaveMsg] = useState('');
  const [saveError, setSaveError] = useState('');
  const [farmError, setFarmError] = useState('');

  useEffect(() => {
    if (!user) return;
    setFullName(user.full_name);
    setLang(user.preferred_language);
    setStateName(user.state);
    setDistrict(user.district);
    setVillage(user.village);
    setPinCode(user.pin_code);
    setFarmSize(user.farm_size ? String(user.farm_size) : '');
    setPrimaryCrops(user.primary_crops || []);

    setFarmError('');
    Promise.all([
      apiFetch<{ crops: FarmerCrop[] }>('/api/farmer/crops'),
      apiFetch<{ reminders: HarvestReminder[] }>('/api/farmer/reminders'),
      apiFetch<{ savedMarkets: any[] }>('/api/farmer/saved-markets'),
      apiFetch<{ bookings: BookingRecord[] }>('/api/bookings'),
    ])
      .then(([c, r, m, b]) => {
        setCrops(c.crops);
        setReminders(r.reminders);
        setSavedMarkets(m.savedMarkets);
        setBookings(b.bookings);
      })
      .catch((err: any) => {
        setFarmError(err?.message || 'Unable to load farm summary details.');
      });
  }, [user?.id]);

  if (!user) {
    return (
      <div className="rounded-xl border border-[#DCE5DA] bg-white p-8 text-center space-y-3">
        <Sprout className="mx-auto w-8 h-8 text-[#174D35]" />
        <h3 className="font-display text-lg font-bold text-[#174D35]">Sign in to access {mode === 'my-farm' ? 'My Farm' : 'Profile & Settings'}</h3>
        <p className="text-sm text-[#718076]">
          Manage your cultivated crops, harvest calendar, saved APMC markets, and rental bookings in one workspace.
        </p>
        <div className="flex justify-center gap-3 pt-2">
          <button
            type="button"
            onClick={() => onNavigate('login')}
            className="rounded-lg bg-[#174D35] px-5 py-2.5 text-sm font-semibold text-white cursor-pointer"
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => onNavigate('register')}
            className="rounded-lg border border-[#CBD6CA] px-5 py-2.5 text-sm font-semibold text-[#202D25] cursor-pointer"
          >
            Register
          </button>
        </div>
      </div>
    );
  }

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaveMsg('');
    setSaveError('');
    try {
      const res = await apiFetch<{ user: User }>('/api/farmer/profile', {
        method: 'PUT',
        body: JSON.stringify({
          full_name: fullName,
          preferred_language: lang,
          state: stateName,
          district,
          village,
          pin_code: pinCode,
          farm_size: farmSize ? Number(farmSize) : null,
          primary_crops: primaryCrops,
        }),
      });
      onUserUpdated(res.user);
      setSaveMsg('Profile and location coordinates updated.');
      setTimeout(() => setSaveMsg(''), 3000);
    } catch (err: any) {
      setSaveError(err?.message || 'Unable to save profile changes.');
    }
  };

  const handleLogout = async () => {
    setSaveError('');
    try {
      await apiFetch('/api/auth/logout', { method: 'POST' });
    } catch {
      // Proceed with local session clear even if server session already expired
    }
    setMemoryToken(null);
    onUserUpdated(null);
    onNavigate('landing');
  };

  const removeSavedMarket = async (id: number) => {
    setFarmError('');
    try {
      await apiFetch(`/api/farmer/saved-markets/${id}`, { method: 'DELETE' });
      setSavedMarkets((prev) => prev.filter((m) => m.id !== id));
    } catch (err: any) {
      setFarmError(err?.message || 'Unable to remove saved market.');
    }
  };

  if (mode === 'my-farm') {
    return (
      <div className="space-y-6">
        {farmError && (
          <div className="rounded-lg border border-[#D9534F]/30 bg-[#D9534F]/10 px-4 py-2.5 text-xs font-medium text-[#B33935]">
            {farmError}
          </div>
        )}
        {/* Farm Summary */}
        <div className="rounded-xl border border-[#DCE5DA] bg-white p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-[#2F855A] flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5" />
              <span>
                {[user.village, user.district, user.state].filter(Boolean).join(', ')} {user.pin_code ? `(${user.pin_code})` : ''}
              </span>
            </p>
            <h2 className="mt-1 font-display text-2xl font-bold text-[#174D35]">{user.full_name}'s Farm</h2>
            <p className="mt-1 text-xs text-[#718076]">
              Farm Area: {user.farm_size ? `${user.farm_size} acres` : 'Not specified'} · Primary Crops:{' '}
              {user.primary_crops.join(', ') || 'None selected'}
            </p>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => onNavigate('crops')}
              className="rounded-lg bg-[#174D35] px-4 py-2 text-xs font-semibold text-white cursor-pointer"
            >
              Manage Crops
            </button>
            <button
              type="button"
              onClick={() => onNavigate('profile')}
              className="rounded-lg border border-[#CBD6CA] px-4 py-2 text-xs font-semibold text-[#202D25] cursor-pointer"
            >
              Edit Farm Profile
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          {/* Crop Calendar & Upcoming Harvests */}
          <div className="rounded-xl border border-[#E2E8E1] bg-white p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-semibold text-[#202D25]">
                Registered Crops & Harvest Calendar
              </h3>
              <button
                type="button"
                onClick={() => onNavigate('harvest-planner')}
                className="text-xs font-semibold text-[#2F855A] hover:underline cursor-pointer"
              >
                Open Planner
              </button>
            </div>
            {crops.length === 0 ? (
              <p className="text-sm text-[#718076]">No active crops logged yet.</p>
            ) : (
              <div className="divide-y divide-[#EEF2EC]">
                {crops.map((c) => (
                  <div key={c.id} className="py-2.5 flex items-center justify-between text-sm">
                    <div>
                      <p className="font-semibold text-[#202D25]">
                        {c.crop_name} {c.variety ? `(${c.variety})` : ''}
                      </p>
                      <p className="text-xs text-[#718076]">
                        {c.crop_stage} · {c.cultivated_area} {c.area_unit}
                      </p>
                    </div>
                    <div className="text-right font-mono-num text-xs text-[#174D35]">
                      <Calendar className="inline w-3.5 h-3.5 mr-1" />
                      {c.expected_harvest_date}
                    </div>
                  </div>
                ))}
              </div>
            )}
            {reminders.length > 0 && (
              <p className="border-t border-[#EEF2EC] pt-3 text-xs text-[#718076]">
                Active Reminders: {reminders.filter((r) => !r.is_completed).length} upcoming
              </p>
            )}
          </div>

          {/* Saved Markets & Rental Bookings */}
          <div className="space-y-6">
            <div className="rounded-xl border border-[#E2E8E1] bg-white p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-base font-semibold text-[#202D25]">Saved Mandi Markets</h3>
                <button
                  type="button"
                  onClick={() => onNavigate('mandi')}
                  className="text-xs font-semibold text-[#2F855A] hover:underline cursor-pointer"
                >
                  Browse Mandis
                </button>
              </div>
              {savedMarkets.length === 0 ? (
                <p className="text-sm text-[#718076]">No saved markets yet.</p>
              ) : (
                <div className="divide-y divide-[#EEF2EC]">
                  {savedMarkets.map((m) => (
                    <div key={m.id} className="py-2 flex items-center justify-between text-sm">
                      <span className="flex items-center gap-2">
                        <Bookmark className="w-3.5 h-3.5 text-[#2F855A]" />
                        <span>
                          {m.market_name} ({m.district})
                        </span>
                      </span>
                      <button
                        type="button"
                        onClick={() => removeSavedMarket(m.id)}
                        className="text-[#718076] hover:text-[#D9534F] cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-xl border border-[#E2E8E1] bg-white p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-base font-semibold text-[#202D25]">Rental Bookings</h3>
                <button
                  type="button"
                  onClick={() => onNavigate('bookings')}
                  className="text-xs font-semibold text-[#2F855A] hover:underline cursor-pointer"
                >
                  Manage All
                </button>
              </div>
              {bookings.length === 0 ? (
                <p className="text-sm text-[#718076]">No active rental bookings.</p>
              ) : (
                <div className="divide-y divide-[#EEF2EC]">
                  {bookings.slice(0, 4).map((b) => (
                    <div key={b.id} className="py-2 flex items-center justify-between text-xs">
                      <span className="font-medium text-[#202D25]">{b.listing_title}</span>
                      <span className="font-mono-num uppercase text-[#174D35]">{b.status}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-3xl space-y-6">
      <form onSubmit={handleSaveProfile} className="rounded-xl border border-[#E2E8E1] bg-white p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EEF2EC] pb-4">
          <div>
            <h2 className="font-display text-lg font-bold text-[#174D35]">Profile & Settings</h2>
            <p className="text-xs text-[#718076]">Account: {user.contact} · Role: {user.role}</p>
          </div>
          <div className="flex items-center gap-2">
            <PWAInstallButton />
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#D9534F]/40 px-3.5 py-2 text-xs font-semibold text-[#D9534F] hover:bg-[#D9534F]/10 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Logout</span>
            </button>
          </div>
        </div>

        {saveMsg && (
          <div className="rounded-lg bg-[#2F855A]/10 px-4 py-2.5 text-xs font-medium text-[#174D35]">
            {saveMsg}
          </div>
        )}
        {saveError && (
          <div className="rounded-lg border border-[#D9534F]/30 bg-[#D9534F]/10 px-4 py-2.5 text-xs font-medium text-[#B33935]">
            {saveError}
          </div>
        )}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-medium text-[#718076]">Full Name</label>
            <input
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="mt-1 w-full rounded-lg border border-[#CBD6CA] px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#718076]">Preferred Language</label>
            <select
              value={lang}
              onChange={(e) => setLang(e.target.value as LanguageCode)}
              className="mt-1 w-full rounded-lg border border-[#CBD6CA] bg-white px-3 py-2 text-sm"
            >
              <option value="en">English</option>
              <option value="kn">ಕನ್ನಡ (Kannada)</option>
              <option value="hi">हिन्दी (Hindi)</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-[#718076]">State</label>
            <input
              type="text"
              value={stateName}
              onChange={(e) => setStateName(e.target.value)}
              className="mt-1 w-full rounded-lg border border-[#CBD6CA] px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#718076]">District</label>
            <input
              type="text"
              value={district}
              onChange={(e) => setDistrict(e.target.value)}
              className="mt-1 w-full rounded-lg border border-[#CBD6CA] px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#718076]">Village</label>
            <input
              type="text"
              value={village}
              onChange={(e) => setVillage(e.target.value)}
              className="mt-1 w-full rounded-lg border border-[#CBD6CA] px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#718076]">PIN Code</label>
            <input
              type="text"
              value={pinCode}
              onChange={(e) => setPinCode(e.target.value)}
              className="mt-1 w-full rounded-lg border border-[#CBD6CA] px-3 py-2 text-sm font-mono-num"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#718076]">Farm Size (Acres)</label>
            <input
              type="number"
              step="0.1"
              value={farmSize}
              onChange={(e) => setFarmSize(e.target.value)}
              className="mt-1 w-full rounded-lg border border-[#CBD6CA] px-3 py-2 text-sm font-mono-num"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-[#718076]">Primary Crops</label>
          <div className="mt-2 flex flex-wrap gap-2">
            {CROPS_OPTIONS.map((c) => {
              const active = primaryCrops.includes(c);
              return (
                <button
                  key={c}
                  type="button"
                  onClick={() =>
                    setPrimaryCrops((prev) => (prev.includes(c) ? prev.filter((x) => x !== c) : [...prev, c]))
                  }
                  className={`rounded-lg border px-3 py-1.5 text-xs font-medium cursor-pointer ${
                    active ? 'border-[#174D35] bg-[#174D35] text-white' : 'border-[#CBD6CA] bg-[#F7F9F4]'
                  }`}
                >
                  {c}
                </button>
              );
            })}
          </div>
        </div>

        <button
          type="submit"
          className="inline-flex items-center gap-2 rounded-lg bg-[#174D35] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#123D2A] cursor-pointer"
        >
          <Save className="w-4 h-4" />
          <span>Save Profile Changes</span>
        </button>
      </form>
    </div>
  );
};
