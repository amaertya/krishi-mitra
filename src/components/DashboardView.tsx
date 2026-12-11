import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Bell,
  CloudRain,
  Mic,
  MicOff,
  Send,
  Sprout,
  Store,
  Thermometer,
  Tractor,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import { getGreetingForHour, SPEECH_LANG_MAP, UI_STRINGS } from '../i18n';
import type {
  AppPage,
  BookingRecord,
  EquipmentListing,
  FarmerCrop,
  LanguageCode,
  MandiPriceRecord,
  NotificationRecord,
  User,
  WeatherResponse,
} from '../types';

interface DashboardViewProps {
  user: User | null;
  language: LanguageCode;
  onLanguageChange: (lang: LanguageCode) => void;
  onNavigate: (page: AppPage) => void;
  onAskAdvisor: (question: string) => void;
  onOpenConversation?: (conversationId: number) => void;
}

interface TopMandiHighlight {
  commodity: string;
  market_name: string;
  district: string;
  state: string;
  modal_price: number;
  unit: string;
  arrival_date: string;
  is_sample: number;
  source: string;
  distanceKm?: number | null;
  distanceNote?: string | null;
}

function formatSafeTime(ts: string | null | undefined): string {
  if (!ts) return '';
  const trimmed = String(ts).trim();
  const isoLike = trimmed.includes('T') ? trimmed : trimmed.replace(' ', 'T');
  const withTz = /([zZ]|[+-]\d{2}:?\d{2})$/.test(isoLike) ? isoLike : `${isoLike}Z`;
  const d = new Date(withTz);
  if (Number.isNaN(d.getTime())) return trimmed;
  return d.toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  user,
  language,
  onLanguageChange,
  onNavigate,
  onAskAdvisor,
  onOpenConversation,
}) => {
  const [quickQuestion, setQuickQuestion] = useState('');
  const [isListening, setIsListening] = useState(false);
  const [speechError, setSpeechError] = useState('');
  const recRef = useRef<any>(null);

  const [weather, setWeather] = useState<WeatherResponse | null>(null);
  const [weatherLoading, setWeatherLoading] = useState(true);
  const [weatherError, setWeatherError] = useState('');

  const [primaryCrop, setPrimaryCrop] = useState<string>(user?.primary_crops?.[0] || 'Tomato');
  const [topMandi, setTopMandi] = useState<TopMandiHighlight | null>(null);
  const [mandi, setMandi] = useState<MandiPriceRecord[]>([]);
  const [mandiStatus, setMandiStatus] = useState<{
    hasLiveRecords?: boolean;
    latestFetch?: string | null;
    transparencyNote?: string;
  } | null>(null);
  const [mandiLoading, setMandiLoading] = useState(true);
  const [mandiError, setMandiError] = useState('');

  const [equipment, setEquipment] = useState<EquipmentListing[]>([]);
  const [notifications, setNotifications] = useState<NotificationRecord[]>([]);
  const [bookings, setBookings] = useState<BookingRecord[]>([]);
  const [recentQuestions, setRecentQuestions] = useState<any[]>([]);
  const [savedMarkets, setSavedMarkets] = useState<any[]>([]);

  const strings = UI_STRINGS[language] || UI_STRINGS.en;
  const greeting = getGreetingForHour(language);
  const locationLabel =
    [user?.village, user?.district, user?.state].filter(Boolean).join(', ') || 'Kolar, Karnataka';
  const preferredState = user?.state || 'Karnataka';
  const primaryCropsSignature = JSON.stringify(user?.primary_crops || []);

  useEffect(() => {
    let active = true;
    const lat = user?.latitude ?? 13.1367;
    const lon = user?.longitude ?? 78.1292;

    const loadDashboardData = async () => {
      setWeatherLoading(true);
      setWeatherError('');
      setMandiLoading(true);
      setMandiError('');

      let activeCrop = user?.primary_crops?.[0] || 'Tomato';
      let activeStage: string | undefined;
      const cropSet = new Set<string>(user?.primary_crops || []);

      if (user) {
        try {
          const fc = await apiFetch<{ crops: FarmerCrop[] }>('/api/farmer/crops');
          if (active && fc.crops.length > 0) {
            activeCrop = fc.crops[0].crop_name;
            activeStage = fc.crops[0].crop_stage;
            fc.crops.forEach((c) => cropSet.add(c.crop_name));
          }
        } catch {
          // Keep profile primary crop fallback
        }
      }

      if (cropSet.size === 0) {
        cropSet.add('Tomato');
        cropSet.add('Onion');
        cropSet.add('Ragi');
      }

      if (active) setPrimaryCrop(activeCrop);

      const weatherQs = new URLSearchParams({
        lat: String(lat),
        lon: String(lon),
        label: locationLabel,
        crop: activeCrop,
      });
      if (activeStage) weatherQs.set('stage', activeStage);

      apiFetch<WeatherResponse>(`/api/weather?${weatherQs.toString()}`)
        .then((w) => {
          if (!active) return;
          setWeather(w);
          if (!w.available) {
            setWeatherError(w.error || 'Weather service temporarily unavailable.');
          }
        })
        .catch((err: any) => {
          if (!active) return;
          setWeather(null);
          setWeatherError(err?.message || 'Unable to load local weather.');
        })
        .finally(() => {
          if (active) setWeatherLoading(false);
        });

      const snapshotCrops = Array.from(cropSet);
      const snapshotQs = new URLSearchParams({
        commodities: snapshotCrops.join(','),
        preferredState,
        lat: String(lat),
        lon: String(lon),
        prioritizeLocation: '1',
        limit: '8',
      });

      const compareQs = new URLSearchParams({
        commodity: activeCrop,
        quantity: '10',
        lat: String(lat),
        lon: String(lon),
        state: preferredState,
        locationLabel,
      });

      Promise.all([
        apiFetch<{ records: MandiPriceRecord[]; dataStatus?: any }>(`/api/mandi/prices?${snapshotQs.toString()}`),
        apiFetch<{ comparisons: any[]; summary: any }>(`/api/mandi/compare?${compareQs.toString()}`),
      ])
        .then(([snapshotRes, compareRes]) => {
          if (!active) return;
          const strictCropMatches = snapshotRes.records.filter(
            (r) => r.commodity.toLowerCase() === activeCrop.toLowerCase()
          );
          setMandi(snapshotRes.records);
          setMandiStatus(snapshotRes.dataStatus || null);

          const preferredMarket =
            compareRes.summary?.sameStateBestMarket ||
            compareRes.summary?.bestNetMarket ||
            compareRes.comparisons?.[0] ||
            strictCropMatches[0] ||
            null;

          if (preferredMarket && preferredMarket.commodity.toLowerCase() === activeCrop.toLowerCase()) {
            const highestModal = compareRes.summary?.highestModalMarket;
            let distanceNote: string | null = null;
            if (
              highestModal &&
              highestModal.market_name !== preferredMarket.market_name &&
              highestModal.modal_price > preferredMarket.modal_price &&
              (highestModal.distanceKm == null || highestModal.distanceKm > 100 || !highestModal.isSameState)
            ) {
              distanceNote = `Prioritized local market; ${highestModal.market_name} is farther (${highestModal.distanceKm ?? 'far'} km)`;
            }
            setTopMandi({
              commodity: preferredMarket.commodity,
              market_name: preferredMarket.market_name,
              district: preferredMarket.district,
              state: preferredMarket.state,
              modal_price: preferredMarket.modal_price,
              unit: preferredMarket.unit || '₹/Quintal',
              arrival_date: preferredMarket.arrival_date,
              is_sample: preferredMarket.is_sample,
              source: preferredMarket.source,
              distanceKm: preferredMarket.distanceKm ?? null,
              distanceNote,
            });
          } else {
            setTopMandi(null);
          }
        })
        .catch((err: any) => {
          if (!active) return;
          setMandi([]);
          setTopMandi(null);
          setMandiError(err?.message || 'Unable to load mandi prices.');
        })
        .finally(() => {
          if (active) setMandiLoading(false);
        });

      apiFetch<{ listings: EquipmentListing[] }>(`/api/equipment?availability=available&lat=${lat}&lon=${lon}`)
        .then((r) => active && setEquipment(r.listings))
        .catch(() => {});

      if (user) {
        apiFetch<{ notifications: NotificationRecord[] }>('/api/notifications')
          .then((r) => active && setNotifications(r.notifications))
          .catch(() => {});
        apiFetch<{ bookings: BookingRecord[] }>('/api/bookings')
          .then((r) => active && setBookings(r.bookings))
          .catch(() => {});
        apiFetch<{ history: any[] }>('/api/advisor/history')
          .then((r) => active && setRecentQuestions(r.history.slice(0, 3)))
          .catch(() => {});
        apiFetch<{ savedMarkets: any[] }>('/api/farmer/saved-markets')
          .then((r) => active && setSavedMarkets(r.savedMarkets))
          .catch(() => {});
      }
    };

    loadDashboardData();
    return () => {
      active = false;
    };
  }, [user?.id, user?.district, user?.village, user?.state, user?.latitude, user?.longitude, primaryCropsSignature]);

  const toggleMic = () => {
    setSpeechError('');
    if (isListening) {
      recRef.current?.stop();
      setIsListening(false);
      return;
    }
    const SpeechRec = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRec) {
      setSpeechError('Voice input unavailable in this browser. Type your question instead.');
      return;
    }
    const rec = new SpeechRec();
    rec.lang = SPEECH_LANG_MAP[language];
    rec.interimResults = true;
    rec.onstart = () => setIsListening(true);
    rec.onresult = (e: any) => {
      let text = '';
      for (let i = 0; i < e.results.length; i++) text += e.results[i][0].transcript;
      setQuickQuestion(text);
    };
    rec.onerror = () => {
      setIsListening(false);
      setSpeechError('Microphone unavailable. Please type your question below.');
    };
    rec.onend = () => setIsListening(false);
    recRef.current = rec;
    rec.start();
  };

  const handleSubmitQuick = (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickQuestion.trim()) return;
    onAskAdvisor(quickQuestion.trim());
  };

  const unreadAlerts = notifications.filter((n) => !n.is_read).length;
  const weatherAvailable = Boolean(weather?.available && weather.current);
  const forecastAvailable = Boolean(weatherAvailable && weather?.forecast && weather.forecast.length > 0);
  const maxRain3d = forecastAvailable
    ? weather!.forecast.slice(0, 3).reduce((acc, d) => Math.max(acc, d.rainProbability), 0)
    : null;
  const totalRain3d = forecastAvailable
    ? weather!.forecast.slice(0, 3).reduce((acc, d) => acc + d.precipitationSum, 0)
    : 0;

  return (
    <div className="space-y-6">
      {/* Farmer Greeting Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-medium text-[#2F855A]">
            {locationLabel} ·{' '}
            {new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'short', year: 'numeric' })}
          </p>
          <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-[#174D35] sm:text-3xl">
            {greeting} {user ? user.full_name.split(' ')[0] : ''}
          </h1>
          <p className="mt-1 text-sm text-[#718076]">{strings.dashboardSub}</p>
        </div>

        <div className="flex items-center gap-2">
          {(['en', 'kn', 'hi'] as LanguageCode[]).map((code) => (
            <button
              key={code}
              type="button"
              onClick={() => onLanguageChange(code)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                language === code
                  ? 'bg-[#174D35] text-white'
                  : 'border border-[#CBD6CA] bg-white text-[#202D25] hover:bg-[#EFF4ED]'
              }`}
            >
              {code === 'en' ? 'EN' : code === 'kn' ? 'ಕನ್ನಡ' : 'हिन्दी'}
            </button>
          ))}
        </div>
      </div>

      {/* Prominent Voice-First AI Assistant Card */}
      <div className="rounded-2xl border border-[#174D35]/20 bg-[#174D35] p-6 text-white">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="max-w-xl">
            <h2 className="font-display text-xl font-bold sm:text-2xl">{strings.askHeading}</h2>
            <p className="mt-1 text-sm text-white/80">{strings.askSub}</p>
          </div>

          <button
            type="button"
            onClick={toggleMic}
            className={`inline-flex items-center gap-3 self-start rounded-xl px-5 py-3.5 text-sm font-semibold transition-all cursor-pointer ${
              isListening
                ? 'bg-[#D9534F] text-white ring-4 ring-white/25'
                : 'bg-[#A3C96C] text-[#174D35] hover:bg-[#b5d682]'
            }`}
          >
            {isListening ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
            <span>{isListening ? strings.listeningLabel : `Speak (${SPEECH_LANG_MAP[language]})`}</span>
          </button>
        </div>

        <form onSubmit={handleSubmitQuick} className="mt-5 flex flex-col gap-2 sm:flex-row">
          <input
            type="text"
            value={quickQuestion}
            onChange={(e) => setQuickQuestion(e.target.value)}
            placeholder={strings.askPlaceholder}
            className="flex-1 rounded-xl border border-white/20 bg-white/10 px-4 py-3 text-sm text-white placeholder:text-white/60 focus:border-[#A3C96C] focus:bg-white/15 focus:outline-none"
          />
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-white px-5 py-3 text-sm font-semibold text-[#174D35] hover:bg-[#F7F9F4] whitespace-nowrap cursor-pointer"
          >
            <Send className="w-4 h-4" />
            <span>{strings.askButton}</span>
          </button>
        </form>
        {speechError && <p className="mt-2 text-xs text-[#F5C5B8]">{speechError}</p>}

        <div className="mt-4 flex flex-wrap gap-2">
          {strings.suggestedQuestions.map((sq) => (
            <button
              key={sq}
              type="button"
              onClick={() => onAskAdvisor(sq)}
              className="rounded-lg bg-white/10 px-3 py-1.5 text-xs text-white/95 hover:bg-white/20 transition-colors text-left cursor-pointer"
            >
              {sq}
            </button>
          ))}
        </div>
      </div>

      {/* 6 Clickable Overview Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <button
          type="button"
          onClick={() => onNavigate('weather')}
          className="rounded-xl border border-[#E2E8E1] bg-white p-5 text-left hover:border-[#2F855A] transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between text-xs text-[#718076]">
            <span>Current Weather</span>
            <Thermometer className="w-4 h-4 text-[#174D35]" />
          </div>
          {weatherLoading ? (
            <>
              <p className="mt-2 font-mono-num text-2xl font-bold text-[#174D35]">--</p>
              <p className="mt-1 text-xs text-[#718076]">Loading local weather...</p>
            </>
          ) : weatherAvailable && weather?.current ? (
            <>
              <p className="mt-2 font-mono-num text-2xl font-bold text-[#174D35]">
                {weather.current.temperature}°C
              </p>
              <p className="mt-1 text-xs text-[#4A5A50]">
                {weather.current.condition} · {weather.current.humidity}% humidity
              </p>
              <p className="mt-1 text-[11px] text-[#718076] truncate">
                {weather.source} · {formatSafeTime(weather.fetchedAt)}
              </p>
            </>
          ) : (
            <>
              <p className="mt-2 font-display text-lg font-bold text-[#718076]">Unavailable</p>
              <p className="mt-1 text-xs text-[#B33935] line-clamp-2">
                {weatherError || 'Current weather temporarily unavailable.'}
              </p>
            </>
          )}
        </button>

        <button
          type="button"
          onClick={() => onNavigate('mandi')}
          className="rounded-xl border border-[#E2E8E1] bg-white p-5 text-left hover:border-[#2F855A] transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between text-xs text-[#718076]">
            <span>Top Mandi Price ({primaryCrop})</span>
            <Store className="w-4 h-4 text-[#2F855A]" />
          </div>
          {mandiLoading ? (
            <>
              <p className="mt-2 font-mono-num text-2xl font-bold text-[#202D25]">--</p>
              <p className="mt-1 text-xs text-[#718076]">Loading {primaryCrop} rates...</p>
            </>
          ) : topMandi ? (
            <>
              <p className="mt-2 font-mono-num text-2xl font-bold text-[#202D25]">
                ₹{topMandi.modal_price.toLocaleString('en-IN')}/qtl
              </p>
              <p className="mt-1 text-xs text-[#4A5A50] truncate">
                {topMandi.commodity} at {topMandi.market_name}
                {topMandi.distanceKm != null ? ` (${topMandi.distanceKm} km)` : ''}
              </p>
              <p className="mt-1 text-[11px] text-[#718076] truncate">
                {topMandi.arrival_date} · {topMandi.is_sample ? 'Reference Snapshot' : 'Live APMC'}
                {topMandi.distanceNote ? ` · ${topMandi.distanceNote}` : ''}
              </p>
            </>
          ) : (
            <>
              <p className="mt-2 font-display text-lg font-bold text-[#718076]">Unavailable</p>
              <p className="mt-1 text-xs text-[#718076]">
                {mandiError || `No verified mandi price recorded for ${primaryCrop}.`}
              </p>
            </>
          )}
        </button>

        <button
          type="button"
          onClick={() => onNavigate('weather')}
          className="rounded-xl border border-[#E2E8E1] bg-white p-5 text-left hover:border-[#2F855A] transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between text-xs text-[#718076]">
            <span>Upcoming Rainfall (72h Forecast)</span>
            <CloudRain className="w-4 h-4 text-[#2F855A]" />
          </div>
          {weatherLoading ? (
            <>
              <p className="mt-2 font-mono-num text-2xl font-bold text-[#202D25]">--</p>
              <p className="mt-1 text-xs text-[#718076]">Loading forecast...</p>
            </>
          ) : forecastAvailable && maxRain3d !== null ? (
            <>
              <p className="mt-2 font-mono-num text-2xl font-bold text-[#202D25]">{maxRain3d}%</p>
              <p className="mt-1 text-xs text-[#4A5A50]">
                {maxRain3d >= 60 || totalRain3d >= 10
                  ? `Rain expected (${totalRain3d.toFixed(1)} mm) — plan harvest`
                  : `Dry window (${totalRain3d.toFixed(1)} mm) for field work`}
              </p>
              <p className="mt-1 text-[11px] text-[#718076] font-mono-num truncate">
                {weather?.forecast?.[0]?.date} to {weather?.forecast?.[Math.min(2, weather.forecast.length - 1)]?.date}
              </p>
            </>
          ) : (
            <>
              <p className="mt-2 font-display text-lg font-bold text-[#718076]">Unavailable</p>
              <p className="mt-1 text-xs text-[#B33935]">Forecast data temporarily unavailable.</p>
            </>
          )}
        </button>

        <button
          type="button"
          onClick={() => onNavigate('crops')}
          className="rounded-xl border border-[#E2E8E1] bg-white p-5 text-left hover:border-[#2F855A] transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between text-xs text-[#718076]">
            <span>Crop Spoilage Risk ({primaryCrop})</span>
            <AlertTriangle
              className={`w-4 h-4 ${
                !weather?.spoilageRisk
                  ? 'text-[#718076]'
                  : weather.spoilageRisk.level === 'High'
                  ? 'text-[#D9534F]'
                  : weather.spoilageRisk.level === 'Moderate'
                  ? 'text-[#E5A33B]'
                  : 'text-[#2F855A]'
              }`}
            />
          </div>
          {weatherLoading ? (
            <>
              <p className="mt-2 font-display text-2xl font-bold text-[#718076]">--</p>
              <p className="mt-1 text-xs text-[#718076]">Evaluating weather & crop factors...</p>
            </>
          ) : weather?.spoilageRisk ? (
            <>
              <p className="mt-2 font-display text-2xl font-bold text-[#202D25]">
                {weather.spoilageRisk.level}
              </p>
              <p className="mt-1 text-xs text-[#4A5A50] line-clamp-2">{weather.spoilageRisk.reason}</p>
            </>
          ) : (
            <>
              <p className="mt-2 font-display text-lg font-bold text-[#718076]">Unavailable</p>
              <p className="mt-1 text-xs text-[#718076]">Requires weather telemetry to assess risk.</p>
            </>
          )}
        </button>

        <button
          type="button"
          onClick={() => onNavigate('equipment')}
          className="rounded-xl border border-[#E2E8E1] bg-white p-5 text-left hover:border-[#2F855A] transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between text-xs text-[#718076]">
            <span>Nearby Equipment Available</span>
            <Tractor className="w-4 h-4 text-[#174D35]" />
          </div>
          <p className="mt-2 font-mono-num text-2xl font-bold text-[#202D25]">{equipment.length}</p>
          <p className="mt-1 text-xs text-[#718076] truncate">
            {equipment[0]?.distanceKm != null
              ? `Nearest ~${Math.min(...equipment.map((e) => e.distanceKm ?? 9999))} km away · Ready to book`
              : 'Tractors, harvesters & sprayers ready to book'}
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('notifications')}
          className="rounded-xl border border-[#E2E8E1] bg-white p-5 text-left hover:border-[#2F855A] transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between text-xs text-[#718076]">
            <span>Agricultural Alerts</span>
            <Bell className="w-4 h-4 text-[#E5A33B]" />
          </div>
          <p className="mt-2 font-mono-num text-2xl font-bold text-[#202D25]">
            {user ? unreadAlerts : weather?.alerts?.length || 0}
          </p>
          <p className="mt-1 text-xs text-[#718076]">
            {user ? 'Unread farm, weather & booking alerts' : 'Active weather advisories'}
          </p>
        </button>
      </div>

      {/* Market Snapshot + Recent Activity */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-7 rounded-xl border border-[#E2E8E1] bg-white p-5">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="font-display text-base font-semibold text-[#202D25]">
                Market Snapshot ({preferredState} Priority)
              </h3>
              {mandiStatus?.latestFetch && (
                <p className="text-[11px] text-[#718076] font-mono-num">
                  {mandiStatus.hasLiveRecords ? 'Live APMC Feed' : 'Reference Snapshot'} · Updated{' '}
                  {formatSafeTime(mandiStatus.latestFetch)}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={() => onNavigate('mandi')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#174D35] hover:underline cursor-pointer"
            >
              <span>All Mandi Prices</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="mt-3 divide-y divide-[#EEF2EC]">
            {mandiLoading ? (
              <p className="py-4 text-xs text-[#718076]">Loading local market rates...</p>
            ) : mandiError || mandi.length === 0 ? (
              <p className="py-4 text-xs text-[#718076]">
                {mandiError || 'No mandi price records available right now.'}
              </p>
            ) : (
              mandi.slice(0, 5).map((row) => (
                <div key={row.id} className="flex items-center justify-between gap-2 py-2.5 text-sm">
                  <div className="min-w-0">
                    <p className="font-semibold text-[#202D25] truncate">{row.commodity}</p>
                    <p className="text-xs text-[#718076] truncate">
                      {row.market_name} ({row.state}) · {row.arrival_date}
                      {row.distanceKm != null ? ` · ${row.distanceKm} km` : ''}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="font-mono-num font-bold text-[#174D35]">
                      ₹{row.modal_price.toLocaleString('en-IN')}/qtl
                    </p>
                    <p className="text-[11px] text-[#718076]">
                      {row.is_sample ? 'Reference Snapshot' : 'Live APMC'}
                    </p>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="lg:col-span-5 rounded-xl border border-[#E2E8E1] bg-white p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-base font-semibold text-[#202D25]">Recent Activity & Farm</h3>
            <button
              type="button"
              onClick={() => onNavigate('my-farm')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#174D35] hover:underline cursor-pointer"
            >
              <Sprout className="w-3.5 h-3.5" />
              <span>My Farm</span>
            </button>
          </div>

          {!user ? (
            <div className="rounded-lg border border-[#DCE5DA] bg-[#F7F9F4] p-4 text-sm text-[#4A5A50]">
              <p className="font-medium text-[#202D25]">Exploring in guest mode</p>
              <p className="mt-1 text-xs text-[#718076]">
                Sign in or create a farmer account to save your crops, track harvest reminders, bookmark markets, and
                manage equipment bookings.
              </p>
              <div className="mt-3 flex gap-2">
                <button
                  type="button"
                  onClick={() => onNavigate('register')}
                  className="rounded-lg bg-[#174D35] px-3.5 py-2 text-xs font-semibold text-white cursor-pointer"
                >
                  Register
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('login')}
                  className="rounded-lg border border-[#CBD6CA] bg-white px-3.5 py-2 text-xs font-semibold text-[#202D25] cursor-pointer"
                >
                  Sign In
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-3 text-xs">
              <div>
                <p className="font-semibold text-[#4A5A50]">Recent Advisor Questions</p>
                {recentQuestions.length === 0 ? (
                  <p className="mt-1 text-[#718076]">No questions asked yet.</p>
                ) : (
                  recentQuestions.map((q) => (
                    <button
                      key={q.id}
                      type="button"
                      onClick={() => {
                        if (q.conversation_id && onOpenConversation) {
                          onOpenConversation(q.conversation_id);
                        } else {
                          onAskAdvisor(q.question);
                        }
                      }}
                      className="mt-1.5 block w-full truncate rounded-lg bg-[#F7F9F4] px-3 py-2 text-left text-[#202D25] hover:bg-[#EAEFE8] cursor-pointer"
                    >
                      {q.question}
                    </button>
                  ))
                )}
              </div>

              <div>
                <p className="font-semibold text-[#4A5A50]">Saved Markets ({savedMarkets.length})</p>
                <p className="mt-1 text-[#718076]">
                  {savedMarkets.length > 0
                    ? savedMarkets.map((m) => m.market_name).join(' · ')
                    : 'Save markets from the Mandi Prices table for quick tracking.'}
                </p>
              </div>

              <div>
                <p className="font-semibold text-[#4A5A50]">Active Booking Requests ({bookings.length})</p>
                <button
                  type="button"
                  onClick={() => onNavigate('bookings')}
                  className="mt-1 text-[#2F855A] font-medium hover:underline cursor-pointer"
                >
                  View all equipment & storage bookings
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
