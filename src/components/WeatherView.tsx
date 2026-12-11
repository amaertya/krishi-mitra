import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Cloud,
  CloudRain,
  Compass,
  Droplets,
  MapPin,
  RefreshCw,
  Search,
  Sun,
  Thermometer,
  Wind,
} from 'lucide-react';
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  BarElement,
  Title,
  Tooltip,
  Legend,
} from 'chart.js';
import { Line } from 'react-chartjs-2';
import { apiFetch } from '../lib/api';
import type { WeatherResponse } from '../types';

ChartJS.register(CategoryScale, LinearScale, PointElement, LineElement, BarElement, Title, Tooltip, Legend);

const CROPS_FOR_RISK = ['Tomato', 'Onion', 'Potato', 'Ragi', 'Maize', 'Paddy', 'Groundnut', 'Chilli', 'Cotton'];

interface WeatherViewProps {
  defaultLat?: number | null;
  defaultLon?: number | null;
  defaultLabel?: string;
  defaultCrop?: string;
}

export const WeatherView: React.FC<WeatherViewProps> = ({
  defaultLat,
  defaultLon,
  defaultLabel = 'Kolar, Karnataka',
  defaultCrop = 'Tomato',
}) => {
  const [lat, setLat] = useState<number>(defaultLat ?? 13.1367);
  const [lon, setLon] = useState<number>(defaultLon ?? 78.1292);
  const [label, setLabel] = useState<string>(defaultLabel);
  const [crop, setCrop] = useState<string>(defaultCrop);
  const [harvestStatus, setHarvestStatus] = useState<'pre_harvest' | 'ready_to_harvest' | 'harvested'>('ready_to_harvest');
  const [storageCondition, setStorageCondition] = useState<'ambient' | 'ventilated' | 'cold_storage'>('ambient');
  const [manualOverride, setManualOverride] = useState(false);

  const [locationQuery, setLocationQuery] = useState<string>('');
  const [manualLat, setManualLat] = useState<string>(String(defaultLat ?? 13.1367));
  const [manualLon, setManualLon] = useState<string>(String(defaultLon ?? 78.1292));
  const [showManualCoords, setShowManualCoords] = useState(false);

  const [weather, setWeather] = useState<WeatherResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [geoError, setGeoError] = useState('');

  const loadWeather = async (
    targetLat = lat,
    targetLon = lon,
    targetLabel = label,
    targetCrop = crop,
    targetHarvest = harvestStatus,
    targetStorage = storageCondition
  ) => {
    setLoading(true);
    setGeoError('');
    try {
      const qs = new URLSearchParams({
        lat: String(targetLat),
        lon: String(targetLon),
        label: targetLabel,
        crop: targetCrop,
        harvestStatus: targetHarvest,
        storage: targetStorage,
      });
      const data = await apiFetch<WeatherResponse>(`/api/weather?${qs.toString()}`);
      setWeather(data);
    } catch (err: any) {
      setGeoError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!manualOverride) {
      const nextLat = defaultLat ?? 13.1367;
      const nextLon = defaultLon ?? 78.1292;
      setLat(nextLat);
      setLon(nextLon);
      setLabel(defaultLabel);
      setManualLat(String(nextLat));
      setManualLon(String(nextLon));
      setCrop(defaultCrop);
    }
  }, [defaultLat, defaultLon, defaultLabel, defaultCrop, manualOverride]);

  useEffect(() => {
    loadWeather(lat, lon, label, crop, harvestStatus, storageCondition);
  }, [lat, lon, label, crop, harvestStatus, storageCondition]);

  const handleSearchLocation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!locationQuery.trim()) return;
    setGeoError('');
    try {
      const res = await apiFetch<{ location: { label: string; latitude: number; longitude: number } }>(
        `/api/weather/geocode?q=${encodeURIComponent(locationQuery.trim())}`
      );
      setManualOverride(true);
      setLat(res.location.latitude);
      setLon(res.location.longitude);
      setLabel(res.location.label);
      setManualLat(String(res.location.latitude));
      setManualLon(String(res.location.longitude));
    } catch (err: any) {
      setGeoError(err.message);
    }
  };

  const handleBrowserLocation = () => {
    if (!navigator.geolocation) {
      setGeoError('Browser geolocation is unavailable. Enter your village, district, or PIN code manually.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const nextLat = Number(pos.coords.latitude.toFixed(4));
        const nextLon = Number(pos.coords.longitude.toFixed(4));
        const nextLabel = `GPS Location (${nextLat}, ${nextLon})`;
        setManualOverride(true);
        setLat(nextLat);
        setLon(nextLon);
        setLabel(nextLabel);
        setManualLat(String(nextLat));
        setManualLon(String(nextLon));
      },
      () => {
        setGeoError('Location permission denied. Please search by village, district, or PIN code instead.');
        setShowManualCoords(true);
      },
      { timeout: 8000 }
    );
  };

  const handleApplyCoords = (e: React.FormEvent) => {
    e.preventDefault();
    const nLat = parseFloat(manualLat);
    const nLon = parseFloat(manualLon);
    if (!Number.isFinite(nLat) || !Number.isFinite(nLon)) {
      setGeoError('Enter valid numeric latitude and longitude coordinates.');
      return;
    }
    const nextLabel = `Custom (${nLat.toFixed(2)}, ${nLon.toFixed(2)})`;
    setManualOverride(true);
    setLat(nLat);
    setLon(nLon);
    setLabel(nextLabel);
  };

  const renderWeatherIcon = (code: number) => {
    if (code === 0) return <Sun className="w-5 h-5 text-[#E5A33B]" />;
    if ([61, 63, 65, 80, 81, 82, 95, 96, 99, 51, 53, 55].includes(code)) {
      return <CloudRain className="w-5 h-5 text-[#2F855A]" />;
    }
    return <Cloud className="w-5 h-5 text-[#718076]" />;
  };

  const chartData = weather?.forecast?.length
    ? {
        labels: weather.forecast.map((d) => d.date.slice(5)),
        datasets: [
          {
            label: 'Max Temp (°C)',
            data: weather.forecast.map((d) => d.tempMax),
            borderColor: '#174D35',
            backgroundColor: '#174D35',
            tension: 0.3,
          },
          {
            label: 'Min Temp (°C)',
            data: weather.forecast.map((d) => d.tempMin),
            borderColor: '#A3C96C',
            backgroundColor: '#A3C96C',
            tension: 0.3,
          },
          {
            label: 'Rain Prob (%)',
            data: weather.forecast.map((d) => d.rainProbability),
            borderColor: '#2F855A',
            borderDash: [5, 5],
            tension: 0.3,
          },
        ],
      }
    : null;

  return (
    <div className="space-y-6">
      {/* Location & Crop Bar */}
      <div className="rounded-xl border border-[#E2E8E1] bg-white p-5 space-y-4">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <form onSubmit={handleSearchLocation} className="flex-1 flex flex-col sm:flex-row gap-3">
            <div className="flex-1">
              <label className="block text-xs font-medium text-[#718076]">
                Village, District, or 6-Digit Indian PIN Code
              </label>
              <div className="relative mt-1">
                <Search className="w-4 h-4 text-[#718076] absolute left-3 top-3" />
                <input
                  type="text"
                  value={locationQuery}
                  onChange={(e) => setLocationQuery(e.target.value)}
                  placeholder="e.g., Kolar, Mandya, Nashik, or 563130"
                  className="w-full rounded-lg border border-[#CBD6CA] pl-9 pr-3 py-2 text-sm focus:border-[#174D35] focus:outline-none"
                />
              </div>
            </div>
            <div className="flex flex-wrap items-end gap-2">
              <button
                type="submit"
                className="rounded-lg bg-[#174D35] px-4 py-2 text-sm font-semibold text-white hover:bg-[#123D2A] whitespace-nowrap cursor-pointer"
              >
                Update Location
              </button>
              <button
                type="button"
                onClick={handleBrowserLocation}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#CBD6CA] bg-[#F7F9F4] px-3.5 py-2 text-sm font-medium text-[#202D25] hover:bg-[#EAEFE8] whitespace-nowrap cursor-pointer"
              >
                <Compass className="w-4 h-4 text-[#2F855A]" />
                <span>Use GPS</span>
              </button>
              <button
                type="button"
                onClick={() => setShowManualCoords((s) => !s)}
                className="rounded-lg border border-[#CBD6CA] px-3 py-2 text-xs font-medium text-[#718076] hover:text-[#202D25] whitespace-nowrap cursor-pointer"
              >
                Lat/Lon
              </button>
            </div>
          </form>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 lg:w-[460px]">
            <div>
              <label className="block text-xs font-medium text-[#718076]">Spoilage Risk Crop</label>
              <select
                value={crop}
                onChange={(e) => setCrop(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#CBD6CA] bg-white px-3 py-2 text-sm focus:border-[#174D35] focus:outline-none"
              >
                {CROPS_FOR_RISK.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#718076]">Harvest Status</label>
              <select
                value={harvestStatus}
                onChange={(e) => setHarvestStatus(e.target.value as any)}
                className="mt-1 w-full rounded-lg border border-[#CBD6CA] bg-white px-3 py-2 text-sm focus:border-[#174D35] focus:outline-none"
              >
                <option value="pre_harvest">Standing / Growing</option>
                <option value="ready_to_harvest">Ready to Harvest</option>
                <option value="harvested">Harvested Produce</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#718076]">Storage Condition</label>
              <select
                value={storageCondition}
                onChange={(e) => setStorageCondition(e.target.value as any)}
                className="mt-1 w-full rounded-lg border border-[#CBD6CA] bg-white px-3 py-2 text-sm focus:border-[#174D35] focus:outline-none"
              >
                <option value="ambient">Ambient / Field</option>
                <option value="ventilated">Ventilated Shed</option>
                <option value="cold_storage">Cold Storage</option>
              </select>
            </div>
          </div>
        </div>

        {showManualCoords && (
          <form onSubmit={handleApplyCoords} className="flex flex-wrap items-end gap-3 border-t border-[#E2E8E1] pt-4">
            <div>
              <label className="block text-xs text-[#718076]">Latitude</label>
              <input
                type="text"
                value={manualLat}
                onChange={(e) => setManualLat(e.target.value)}
                className="mt-1 w-32 rounded-lg border border-[#CBD6CA] px-3 py-1.5 text-sm font-mono-num"
              />
            </div>
            <div>
              <label className="block text-xs text-[#718076]">Longitude</label>
              <input
                type="text"
                value={manualLon}
                onChange={(e) => setManualLon(e.target.value)}
                className="mt-1 w-32 rounded-lg border border-[#CBD6CA] px-3 py-1.5 text-sm font-mono-num"
              />
            </div>
            <button
              type="submit"
              className="rounded-lg bg-[#2F855A] px-4 py-1.5 text-sm font-semibold text-white cursor-pointer"
            >
              Apply Coordinates
            </button>
          </form>
        )}

        {geoError && (
          <p className="text-xs font-medium text-[#D9534F]">{geoError}</p>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#718076]">
          <div className="flex flex-wrap items-center gap-1.5">
            <MapPin className="w-3.5 h-3.5 text-[#2F855A]" />
            <span className="font-medium text-[#202D25]">{weather?.location.label || label}</span>
            <span>·</span>
            <span className="font-mono-num">
              {lat.toFixed(3)}°N, {lon.toFixed(3)}°E
            </span>
            {manualOverride && (
              <button
                type="button"
                onClick={() => setManualOverride(false)}
                className="ml-2 text-[#2F855A] font-medium hover:underline cursor-pointer"
              >
                Reset to Farm Location
              </button>
            )}
          </div>
          {weather && (
            <div className="flex flex-wrap items-center gap-3">
              <span>
                Source: <strong>{weather.source}</strong>
              </span>
              <span>·</span>
              <span className="font-mono-num">Updated: {new Date(weather.fetchedAt).toLocaleString('en-IN')}</span>
              <button
                type="button"
                onClick={() => loadWeather(lat, lon, label, crop, harvestStatus, storageCondition)}
                className="inline-flex items-center gap-1 text-[#174D35] font-medium hover:underline cursor-pointer"
              >
                <RefreshCw className="w-3 h-3" />
                <span>Refresh</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {loading ? (
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
          {[1, 2, 3, 4, 5].map((i) => (
            <div key={i} className="h-28 animate-pulse rounded-xl border border-[#E2E8E1] bg-white" />
          ))}
        </div>
      ) : !weather?.available || !weather.current ? (
        <div className="rounded-xl border border-[#D9534F]/30 bg-white p-6 text-sm text-[#D9534F]">
          {weather?.error || 'Weather forecast is temporarily unavailable. Check your connection and retry.'}
        </div>
      ) : (
        <>
          {weather.warning && (
            <div className="rounded-lg border border-[#E5A33B]/40 bg-[#E5A33B]/10 px-4 py-3 text-xs text-[#7A520B]">
              {weather.warning}
            </div>
          )}

          {/* Current Weather Section */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-sm font-semibold text-[#174D35]">
                Current Observed Conditions
              </h2>
              <span className="text-xs font-mono-num text-[#718076]">
                Observation time: {weather.current.time} (IST)
              </span>
            </div>

            <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
              <div className="rounded-xl border border-[#E2E8E1] bg-white p-4">
                <div className="flex items-center justify-between text-xs text-[#718076]">
                  <span>Temperature</span>
                  <Thermometer className="w-4 h-4 text-[#174D35]" />
                </div>
                <p className="mt-2 font-mono-num text-2xl font-bold text-[#174D35]">
                  {weather.current.temperature}°C
                </p>
                <p className="mt-1 text-xs text-[#4A5A50]">{weather.current.condition}</p>
              </div>

              <div className="rounded-xl border border-[#E2E8E1] bg-white p-4">
                <div className="flex items-center justify-between text-xs text-[#718076]">
                  <span>Relative Humidity</span>
                  <Droplets className="w-4 h-4 text-[#2F855A]" />
                </div>
                <p className="mt-2 font-mono-num text-2xl font-bold text-[#202D25]">
                  {weather.current.humidity}%
                </p>
                <p className="mt-1 text-xs text-[#718076]">
                  {weather.current.humidity >= 78 ? 'Elevated storage moisture' : 'Normal ambient range'}
                </p>
              </div>

              <div className="rounded-xl border border-[#E2E8E1] bg-white p-4">
                <div className="flex items-center justify-between text-xs text-[#718076]">
                  <span>Today's Rain Chance</span>
                  <CloudRain className="w-4 h-4 text-[#2F855A]" />
                </div>
                <p className="mt-2 font-mono-num text-2xl font-bold text-[#202D25]">
                  {weather.current.rainProbability}%
                </p>
                <p className="mt-1 text-xs text-[#718076] font-mono-num">
                  Current rain: {weather.current.rain} mm
                </p>
              </div>

              <div className="rounded-xl border border-[#E2E8E1] bg-white p-4">
                <div className="flex items-center justify-between text-xs text-[#718076]">
                  <span>Wind Speed</span>
                  <Wind className="w-4 h-4 text-[#718076]" />
                </div>
                <p className="mt-2 font-mono-num text-2xl font-bold text-[#202D25]">
                  {weather.current.windSpeed} <span className="text-sm font-normal">km/h</span>
                </p>
                <p className="mt-1 text-xs text-[#718076]">10m surface wind</p>
              </div>

              <div className="col-span-2 lg:col-span-1 rounded-xl border border-[#E2E8E1] bg-white p-4">
                <div className="flex items-center justify-between text-xs text-[#718076]">
                  <span>{weather.spoilageRisk?.crop} Risk</span>
                  <AlertTriangle
                    className={`w-4 h-4 ${
                      weather.spoilageRisk?.level === 'High'
                        ? 'text-[#D9534F]'
                        : weather.spoilageRisk?.level === 'Moderate'
                        ? 'text-[#E5A33B]'
                        : 'text-[#2F855A]'
                    }`}
                  />
                </div>
                <p
                  className={`mt-2 font-display text-2xl font-bold ${
                    weather.spoilageRisk?.level === 'High'
                      ? 'text-[#D9534F]'
                      : weather.spoilageRisk?.level === 'Moderate'
                      ? 'text-[#B87B14]'
                      : 'text-[#2F855A]'
                  }`}
                >
                  {weather.spoilageRisk?.level}
                </p>
                <p className="mt-1 text-xs text-[#718076]">
                  {weather.spoilageRisk?.harvestingStatus} · {weather.spoilageRisk?.storageCondition}
                </p>
              </div>
            </div>
          </div>

          {/* 7-Day Forecast & Chart */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="lg:col-span-7 rounded-xl border border-[#E2E8E1] bg-white p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-display text-base font-semibold text-[#202D25]">7-Day Local Forecast</h3>
                {weather.forecastPeriod && (
                  <span className="text-xs font-mono-num text-[#718076]">
                    Period: {weather.forecastPeriod.start} to {weather.forecastPeriod.end}
                  </span>
                )}
              </div>
              <div className="mt-4 divide-y divide-[#EEF2EC]">
                {weather.forecast.map((day) => (
                  <div key={day.date} className="flex items-center justify-between gap-2 py-2.5 text-sm">
                    <div className="flex items-center gap-3 min-w-[130px]">
                      {renderWeatherIcon(day.weatherCode)}
                      <div>
                        <p className="font-medium text-[#202D25] font-mono-num">{day.date}</p>
                        <p className="text-xs text-[#718076]">{day.condition}</p>
                      </div>
                    </div>
                    <div className="text-xs text-[#718076] font-mono-num">
                      Rain: {day.rainProbability}% ({day.precipitationSum} mm)
                    </div>
                    <div className="font-mono-num font-semibold text-[#174D35]">
                      {Math.round(day.tempMin)}° / {Math.round(day.tempMax)}°C
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="lg:col-span-5 rounded-xl border border-[#E2E8E1] bg-white p-5">
              <h3 className="font-display text-base font-semibold text-[#202D25]">
                Temperature & Rain Outlook
              </h3>
              <div className="mt-4 h-64">
                {chartData && (
                  <Line
                    data={chartData}
                    options={{
                      responsive: true,
                      maintainAspectRatio: false,
                      plugins: { legend: { position: 'bottom' } },
                    }}
                  />
                )}
              </div>
            </div>
          </div>

          {/* Agricultural Interpretation, Spoilage Risk Reason, and Weather Alerts */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <div className="rounded-xl border border-[#E2E8E1] bg-white p-5">
              <h3 className="font-display text-base font-semibold text-[#202D25]">
                Agricultural Weather Interpretation
              </h3>
              <ul className="mt-3 space-y-2.5 text-sm text-[#4A5A50]">
                {weather.insights.map((ins, i) => (
                  <li key={i} className="border-b border-[#F1F5EF] pb-2 last:border-none">
                    {ins}
                  </li>
                ))}
              </ul>

              {weather.spoilageRisk && (
                <div className="mt-4 rounded-lg bg-[#F7F9F4] p-4 border border-[#E2E8E1] space-y-2">
                  <p className="text-sm font-semibold text-[#202D25]">
                    {weather.spoilageRisk.crop} Spoilage Risk Assessment: {weather.spoilageRisk.level}
                  </p>
                  {weather.spoilageRisk.factors && weather.spoilageRisk.factors.length > 0 ? (
                    <ul className="list-disc pl-4 space-y-1 text-xs text-[#4A5A50]">
                      {weather.spoilageRisk.factors.map((f, idx) => (
                        <li key={idx}>{f}</li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-xs text-[#4A5A50]">{weather.spoilageRisk.reason}</p>
                  )}
                  {weather.spoilageRisk.assumptions && (
                    <p className="text-[11px] text-[#4A5A50]">{weather.spoilageRisk.assumptions}</p>
                  )}
                  <p className="text-[11px] text-[#718076]">{weather.spoilageRisk.disclaimer}</p>
                </div>
              )}
            </div>

            <div className="rounded-xl border border-[#E2E8E1] bg-white p-5">
              <h3 className="font-display text-base font-semibold text-[#202D25]">
                Upcoming Weather Alerts
              </h3>
              {weather.alerts.length === 0 ? (
                <p className="mt-3 text-sm text-[#718076]">
                  No high-severity weather advisories detected for the next 7 days. Continue standard field monitoring.
                </p>
              ) : (
                <div className="mt-3 space-y-3">
                  {weather.alerts.map((al, i) => (
                    <div
                      key={i}
                      className={`rounded-lg border p-4 ${
                        al.severity === 'high'
                          ? 'border-[#D9534F]/30 bg-[#D9534F]/5'
                          : 'border-[#E5A33B]/35 bg-[#E5A33B]/10'
                      }`}
                    >
                      <div className="flex items-center justify-between text-xs font-semibold">
                        <span className="text-[#202D25]">{al.alertType}</span>
                        <span className="font-mono-num text-[#718076]">
                          Severity: {al.severity.toUpperCase()} · {al.expectedDate}
                        </span>
                      </div>
                      <p className="mt-1.5 text-xs text-[#4A5A50]">{al.reason}</p>
                      <p className="mt-1.5 text-xs font-medium text-[#174D35]">Action: {al.recommendedAction}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
};
