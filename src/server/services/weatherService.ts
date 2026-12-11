import { db } from '../db.ts';

export interface GeoLocation {
  label: string;
  latitude: number;
  longitude: number;
  district?: string;
  state?: string;
  source: string;
}

export interface WeatherCurrent {
  temperature: number;
  humidity: number;
  precipitation: number;
  rain: number;
  rainProbability: number;
  windSpeed: number;
  weatherCode: number;
  condition: string;
  time: string;
}

export interface WeatherForecastDay {
  date: string;
  weatherCode: number;
  condition: string;
  tempMin: number;
  tempMax: number;
  rainProbability: number;
  precipitationSum: number;
  windMax: number;
}

export interface SpoilageContext {
  cropName?: string;
  cropStage?: string;
  harvestingStatus?: 'pre_harvest' | 'ready_to_harvest' | 'harvested';
  storageCondition?: 'ambient' | 'ventilated' | 'cold_storage';
}

export interface SpoilageRisk {
  crop: string;
  level: 'Low' | 'Moderate' | 'High';
  cropStage?: string;
  harvestingStatus?: string;
  storageCondition?: string;
  factors?: string[];
  assumptions?: string;
  reason: string;
  disclaimer: string;
}

function parseSqliteUtcDate(value: string): Date {
  const trimmed = String(value || '').trim();
  if (!trimmed) return new Date();
  const isoLike = trimmed.includes('T') ? trimmed : trimmed.replace(' ', 'T');
  const withTz = /([zZ]|[+-]\d{2}:?\d{2})$/.test(isoLike) ? isoLike : `${isoLike}Z`;
  const parsed = new Date(withTz);
  return Number.isNaN(parsed.getTime()) ? new Date() : parsed;
}

export interface WeatherAlert {
  alertType: string;
  severity: 'low' | 'moderate' | 'high';
  expectedDate: string;
  reason: string;
  recommendedAction: string;
}

const KNOWN_INDIAN_HUBS: Record<string, GeoLocation> = {
  bengaluru: { label: 'Bengaluru Rural, Karnataka', latitude: 13.1986, longitude: 77.7066, district: 'Bengaluru Rural', state: 'Karnataka', source: 'Verified District Coordinates' },
  bangalore: { label: 'Bengaluru, Karnataka', latitude: 12.9716, longitude: 77.5946, district: 'Bengaluru Urban', state: 'Karnataka', source: 'Verified District Coordinates' },
  kolar: { label: 'Kolar, Karnataka', latitude: 13.1367, longitude: 78.1292, district: 'Kolar', state: 'Karnataka', source: 'Verified District Coordinates' },
  mysuru: { label: 'Mysuru, Karnataka', latitude: 12.2958, longitude: 76.6394, district: 'Mysuru', state: 'Karnataka', source: 'Verified District Coordinates' },
  mandya: { label: 'Mandya, Karnataka', latitude: 12.5218, longitude: 76.8951, district: 'Mandya', state: 'Karnataka', source: 'Verified District Coordinates' },
  hubballi: { label: 'Hubballi, Dharwad, Karnataka', latitude: 15.3647, longitude: 75.1240, district: 'Dharwad', state: 'Karnataka', source: 'Verified District Coordinates' },
  belagavi: { label: 'Belagavi, Karnataka', latitude: 15.8497, longitude: 74.4977, district: 'Belagavi', state: 'Karnataka', source: 'Verified District Coordinates' },
  hassan: { label: 'Hassan, Karnataka', latitude: 13.0068, longitude: 76.0996, district: 'Hassan', state: 'Karnataka', source: 'Verified District Coordinates' },
  davangere: { label: 'Davangere, Karnataka', latitude: 14.4644, longitude: 75.9218, district: 'Davangere', state: 'Karnataka', source: 'Verified District Coordinates' },
  chikkaballapur: { label: 'Chikkaballapur, Karnataka', latitude: 13.4355, longitude: 77.7315, district: 'Chikkaballapur', state: 'Karnataka', source: 'Verified District Coordinates' },
  nashik: { label: 'Nashik, Maharashtra', latitude: 19.9975, longitude: 73.7898, district: 'Nashik', state: 'Maharashtra', source: 'Verified District Coordinates' },
  pune: { label: 'Pune, Maharashtra', latitude: 18.5204, longitude: 73.8567, district: 'Pune', state: 'Maharashtra', source: 'Verified District Coordinates' },
  guntur: { label: 'Guntur, Andhra Pradesh', latitude: 16.3067, longitude: 80.4365, district: 'Guntur', state: 'Andhra Pradesh', source: 'Verified District Coordinates' },
  indore: { label: 'Indore, Madhya Pradesh', latitude: 22.7196, longitude: 75.8577, district: 'Indore', state: 'Madhya Pradesh', source: 'Verified District Coordinates' },
  delhi: { label: 'New Delhi, Delhi', latitude: 28.6139, longitude: 77.2090, district: 'Delhi', state: 'Delhi', source: 'Verified District Coordinates' },
  '563101': { label: 'Kolar (PIN 563101), Karnataka', latitude: 13.1367, longitude: 78.1292, district: 'Kolar', state: 'Karnataka', source: 'PIN Directory' },
  '563130': { label: 'Malur (PIN 563130), Kolar, Karnataka', latitude: 13.0044, longitude: 77.9383, district: 'Kolar', state: 'Karnataka', source: 'PIN Directory' },
  '560001': { label: 'Bengaluru (PIN 560001), Karnataka', latitude: 12.9716, longitude: 77.5946, district: 'Bengaluru', state: 'Karnataka', source: 'PIN Directory' },
  '571401': { label: 'Mandya (PIN 571401), Karnataka', latitude: 12.5218, longitude: 76.8951, district: 'Mandya', state: 'Karnataka', source: 'PIN Directory' },
};

export function weatherCodeToLabel(code: number): string {
  if (code === 0) return 'Clear Sky';
  if ([1, 2, 3].includes(code)) return 'Partly Cloudy';
  if ([45, 48].includes(code)) return 'Mist / Fog';
  if ([51, 53, 55, 56, 57].includes(code)) return 'Light Drizzle';
  if ([61, 63, 65, 66, 67, 80, 81, 82].includes(code)) return 'Rain / Showers';
  if ([95, 96, 99].includes(code)) return 'Thunderstorm';
  return 'Variable Clouds';
}

function logApi(service: string, endpoint: string, statusCode: number, latencyMs: number, errorMessage?: string) {
  try {
    db.prepare(
      'INSERT INTO api_logs (service, endpoint, status_code, latency_ms, error_message) VALUES (?, ?, ?, ?, ?)'
    ).run(service, endpoint, statusCode, latencyMs, errorMessage || null);
  } catch {
    // ignore logging failure
  }
}

async function fetchWithRetry(url: string, retries = 2, timeoutMs = 8000): Promise<Response> {
  let lastErr: unknown;
  for (let i = 0; i <= retries; i++) {
    try {
      const resp = await fetch(url, {
        signal: AbortSignal.timeout(timeoutMs),
        headers: { 'User-Agent': 'KrishiMitra/1.0' },
      });
      if (resp.ok || resp.status < 500) return resp;
      lastErr = new Error(`HTTP ${resp.status}`);
    } catch (err) {
      lastErr = err;
    }
    if (i < retries) {
      await new Promise((r) => setTimeout(r, 350 * (i + 1)));
    }
  }
  throw lastErr;
}

export async function geocodeLocation(query: string): Promise<GeoLocation | null> {
  const clean = query.trim();
  if (!clean) return null;

  const lower = clean.toLowerCase();
  for (const [key, val] of Object.entries(KNOWN_INDIAN_HUBS)) {
    if (lower === key || lower.includes(key)) {
      return val;
    }
  }

  const start = Date.now();
  // Try Open-Meteo Geocoding first for place names
  if (!/^\d{6}$/.test(clean)) {
    try {
      const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(clean)}&count=5&language=en&format=json`;
      const resp = await fetchWithRetry(url, 1, 6000);
      const data = (await resp.json()) as { results?: Array<any> };
      logApi('open-meteo-geocoding', '/v1/search', resp.status, Date.now() - start);
      const indian = data.results?.find((r) => r.country_code === 'IN') || data.results?.[0];
      if (indian) {
        return {
          label: [indian.name, indian.admin2, indian.admin1].filter(Boolean).join(', '),
          latitude: indian.latitude,
          longitude: indian.longitude,
          district: indian.admin2 || indian.name,
          state: indian.admin1 || '',
          source: 'Open-Meteo Geocoding',
        };
      }
    } catch (err: any) {
      logApi('open-meteo-geocoding', '/v1/search', 503, Date.now() - start, err?.message);
    }
  }

  // Fallback to Nominatim for Indian PIN codes or rural villages
  try {
    const q = /^\d{6}$/.test(clean) ? `${clean}, India` : `${clean}, India`;
    const url = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(q)}&format=json&limit=1&countrycodes=in`;
    const resp = await fetchWithRetry(url, 1, 6000);
    const items = (await resp.json()) as Array<any>;
    logApi('nominatim', '/search', resp.status, Date.now() - start);
    if (items && items.length > 0) {
      return {
        label: items[0].display_name.split(',').slice(0, 3).join(','),
        latitude: parseFloat(items[0].lat),
        longitude: parseFloat(items[0].lon),
        source: 'OpenStreetMap Nominatim',
      };
    }
  } catch (err: any) {
    logApi('nominatim', '/search', 503, Date.now() - start, err?.message);
  }

  return null;
}

export async function getWeatherForLocation(params: {
  latitude: number;
  longitude: number;
  label: string;
  cropName?: string;
  cropStage?: string;
  harvestingStatus?: 'pre_harvest' | 'ready_to_harvest' | 'harvested';
  storageCondition?: 'ambient' | 'ventilated' | 'cold_storage';
}) {
  const lat = Number(params.latitude.toFixed(3));
  const lon = Number(params.longitude.toFixed(3));
  const locationKey = `${lat},${lon}`;

  const cached = db
    .prepare('SELECT * FROM weather_records WHERE location_key = ?')
    .get(locationKey) as
    | {
        location_key: string;
        location_label: string;
        latitude: number;
        longitude: number;
        current_json: string;
        forecast_json: string;
        fetched_at: string;
      }
    | undefined;

  // Check if cache is fresh (< 30 minutes old)
  const isFresh =
    cached && Date.now() - parseSqliteUtcDate(cached.fetched_at).getTime() < 30 * 60 * 1000;

  let current: WeatherCurrent | null = null;
  let forecast: WeatherForecastDay[] = [];
  let source = 'Open-Meteo (Live)';
  let fetchedAt = new Date().toISOString();
  let isLive = true;
  let fallbackError: string | null = null;

  if (isFresh && cached) {
    current = JSON.parse(cached.current_json);
    forecast = JSON.parse(cached.forecast_json);
    source = 'Open-Meteo (Cached <30m)';
    fetchedAt = parseSqliteUtcDate(cached.fetched_at).toISOString();
    isLive = true;
  } else {
    const start = Date.now();
    try {
      const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,relative_humidity_2m,precipitation,rain,weather_code,wind_speed_10m&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max,wind_speed_10m_max&timezone=Asia%2FKolkata&forecast_days=7`;
      const resp = await fetchWithRetry(url, 2, 8000);
      if (!resp.ok) throw new Error(`Open-Meteo returned HTTP ${resp.status}`);
      const data = (await resp.json()) as any;
      logApi('open-meteo', '/v1/forecast', resp.status, Date.now() - start);

      const d = data.daily || {};
      const c = data.current || {};
      current = {
        temperature: Number(c.temperature_2m ?? 0),
        humidity: Number(c.relative_humidity_2m ?? 0),
        precipitation: Number(c.precipitation ?? 0),
        rain: Number(c.rain ?? 0),
        rainProbability: Number(d.precipitation_probability_max?.[0] ?? 0),
        windSpeed: Number(c.wind_speed_10m ?? 0),
        weatherCode: Number(c.weather_code ?? 0),
        condition: weatherCodeToLabel(Number(c.weather_code ?? 0)),
        time: c.time || new Date().toISOString(),
      };

      forecast = (d.time || []).map((dateStr: string, idx: number) => ({
        date: dateStr,
        weatherCode: Number(d.weather_code?.[idx] ?? 0),
        condition: weatherCodeToLabel(Number(d.weather_code?.[idx] ?? 0)),
        tempMin: Number(d.temperature_2m_min?.[idx] ?? 0),
        tempMax: Number(d.temperature_2m_max?.[idx] ?? 0),
        rainProbability: Number(d.precipitation_probability_max?.[idx] ?? 0),
        precipitationSum: Number(d.precipitation_sum?.[idx] ?? 0),
        windMax: Number(d.wind_speed_10m_max?.[idx] ?? 0),
      }));

      fetchedAt = new Date().toISOString();
      db.prepare(
        `INSERT INTO weather_records (location_key, location_label, latitude, longitude, current_json, forecast_json, fetched_at)
         VALUES (?, ?, ?, ?, ?, ?, datetime('now'))
         ON CONFLICT(location_key) DO UPDATE SET
           location_label = excluded.location_label,
           current_json = excluded.current_json,
           forecast_json = excluded.forecast_json,
           fetched_at = datetime('now')`
      ).run(locationKey, params.label, lat, lon, JSON.stringify(current), JSON.stringify(forecast));
    } catch (err: any) {
      logApi('open-meteo', '/v1/forecast', 503, Date.now() - start, err?.message);
      isLive = false;
      fallbackError = err?.message || 'Unable to reach Open-Meteo weather service.';
      if (cached) {
        current = JSON.parse(cached.current_json);
        forecast = JSON.parse(cached.forecast_json);
        source = 'Open-Meteo (Last Cached Record)';
        fetchedAt = parseSqliteUtcDate(cached.fetched_at).toISOString();
      }
    }
  }

  if (!current) {
    return {
      available: false,
      isLive: false,
      location: { label: params.label, latitude: lat, longitude: lon },
      source: 'Open-Meteo (Unavailable)',
      fetchedAt,
      forecastPeriod: null,
      error: fallbackError || 'Weather data temporarily unavailable.',
      current: null,
      forecast: [],
      insights: [],
      spoilageRisk: null,
      alerts: [],
    };
  }

  const forecastPeriod =
    forecast.length > 0
      ? { start: forecast[0].date, end: forecast[forecast.length - 1].date }
      : null;

  const analysis = interpretWeatherAgri(current, forecast, {
    cropName: params.cropName,
    cropStage: params.cropStage,
    harvestingStatus: params.harvestingStatus,
    storageCondition: params.storageCondition,
  });

  return {
    available: true,
    isLive,
    location: { label: params.label, latitude: lat, longitude: lon },
    source,
    fetchedAt,
    forecastPeriod,
    warning: fallbackError ? `Live refresh failed (${fallbackError}); displaying last cached forecast.` : null,
    current,
    forecast,
    insights: analysis.insights,
    spoilageRisk: analysis.spoilageRisk,
    alerts: analysis.alerts,
  };
}

export function interpretWeatherAgri(
  current: WeatherCurrent,
  forecast: WeatherForecastDay[],
  cropNameOrCtx: string | SpoilageContext = 'Tomato'
): {
  insights: string[];
  spoilageRisk: SpoilageRisk;
  alerts: WeatherAlert[];
} {
  const ctx: SpoilageContext =
    typeof cropNameOrCtx === 'string'
      ? { cropName: cropNameOrCtx }
      : cropNameOrCtx || {};

  const cropName = (ctx.cropName || 'Tomato').trim() || 'Tomato';
  const cropStage = ctx.cropStage?.trim() || 'Unspecified stage';
  const stageLower = cropStage.toLowerCase();

  let harvestingStatus: 'pre_harvest' | 'ready_to_harvest' | 'harvested' =
    ctx.harvestingStatus || 'ready_to_harvest';
  if (!ctx.harvestingStatus) {
    if (/(sowing|nursery|vegetative|flowering)/i.test(stageLower)) {
      harvestingStatus = 'pre_harvest';
    } else if (/(maturity|ready|fruiting|grain fill|harvest)/i.test(stageLower)) {
      harvestingStatus = 'ready_to_harvest';
    }
  }
  const storageCondition: 'ambient' | 'ventilated' | 'cold_storage' = ctx.storageCondition || 'ambient';

  const insights: string[] = [];
  const alerts: WeatherAlert[] = [];

  const next3Days = forecast.slice(0, 3);
  const maxRainProb3d = Math.max(0, ...next3Days.map((d) => d.rainProbability));
  const totalRain3d = next3Days.reduce((s, d) => s + d.precipitationSum, 0);
  const maxWind7d = Math.max(current.windSpeed, ...forecast.map((d) => d.windMax));

  if (maxRainProb3d >= 60 || totalRain3d >= 10) {
    const rainyDay = next3Days.find((d) => d.rainProbability >= 60 || d.precipitationSum >= 5) || next3Days[0];
    insights.push(
      `Rain is expected around ${rainyDay?.date || 'the next 3 days'} (up to ${maxRainProb3d}% chance, ${totalRain3d.toFixed(1)} mm total). Review your harvesting and sun-drying schedule.`
    );
    alerts.push({
      alertType: 'Rainfall Window Alert',
      severity: totalRain3d >= 25 ? 'high' : 'moderate',
      expectedDate: rainyDay?.date || forecast[0]?.date || '',
      reason: `Forecast shows ${maxRainProb3d}% precipitation probability and ${totalRain3d.toFixed(1)} mm rainfall over the next 3 days.`,
      recommendedAction: 'Prioritize harvesting ripe perishable produce before rain arrives and cover harvested grains/tarpaulins.',
    });
  } else {
    insights.push(
      `Low rainfall probability (${maxRainProb3d}%) over the next 72 hours provides a favourable dry window for harvesting, curing, and field transport.`
    );
  }

  if (current.humidity >= 78) {
    insights.push(
      `High relative humidity (${current.humidity}%) may increase post-harvest moisture and storage spoilage risks. Ensure proper airflow and ventilated crates.`
    );
    alerts.push({
      alertType: 'High Humidity Storage Advisory',
      severity: current.humidity >= 88 ? 'high' : 'moderate',
      expectedDate: forecast[0]?.date || new Date().toISOString().slice(0, 10),
      reason: `Current relative humidity is ${current.humidity}%, above safe storage thresholds for most vegetables and cured grains.`,
      recommendedAction: 'Avoid airtight plastic bags for warm freshly picked produce; use ventilated crates or dry godowns.',
    });
  }

  if (maxWind7d >= 28) {
    const windyDay = forecast.find((d) => d.windMax >= 28) || forecast[0];
    insights.push(
      `Stronger winds (up to ${Math.round(maxWind7d)} km/h) are forecast. Inspect staking for tall vegetables like tomatoes and secure poly-mulch/tarpaulins.`
    );
    alerts.push({
      alertType: 'Wind Gust Advisory',
      severity: maxWind7d >= 40 ? 'high' : 'moderate',
      expectedDate: windyDay?.date || '',
      reason: `Forecast wind speed reaches ${Math.round(maxWind7d)} km/h.`,
      recommendedAction: 'Reinforce crop supports and postpone foliar spraying during gusty hours.',
    });
  }

  const hotDay = forecast.find((d) => d.tempMax >= 36);
  if (hotDay) {
    insights.push(
      `Afternoon temperatures may reach ${hotDay.tempMax}°C on ${hotDay.date}. Harvest perishable crops early morning (before 9 AM) to reduce field heat.`
    );
  }

  // Factor-based crop spoilage & weather stress assessment
  const cropRow = db
    .prepare('SELECT * FROM crops WHERE LOWER(name) = LOWER(?)')
    .get(cropName) as
    | { name: string; perishability: string; ideal_temp_max: number; ideal_humidity_max: number }
    | undefined;

  const perishability = cropRow?.perishability || 'high';
  const idealTempMax = cropRow?.ideal_temp_max ?? 30;
  const idealHumMax = cropRow?.ideal_humidity_max ?? 75;

  let score = 0;
  const factors: string[] = [];
  const assumptionsUsed: string[] = [];

  if (perishability === 'high') {
    score += 1;
    factors.push(`Crop type (${cropRow?.name || cropName}): highly perishable produce (ideal ≤${idealTempMax}°C, ≤${idealHumMax}% RH)`);
  } else if (perishability === 'medium') {
    factors.push(`Crop type (${cropRow?.name || cropName}): moderate shelf life (ideal ≤${idealTempMax}°C, ≤${idealHumMax}% RH)`);
  } else {
    factors.push(`Crop type (${cropRow?.name || cropName}): low-perishability dry grain/fiber (ideal ≤${idealTempMax}°C, ≤${idealHumMax}% RH)`);
  }

  // Crop stage & harvesting status contribution
  if (harvestingStatus === 'pre_harvest') {
    score -= 1;
    factors.push(
      `Crop stage (${cropStage}): pre-harvest field stage — post-harvest spoilage is not yet active, though standing-crop moisture stress still applies`
    );
  } else if (harvestingStatus === 'harvested') {
    score += 1;
    factors.push(
      `Harvesting status (Harvested): freshly picked produce requires temperature and moisture control immediately after harvest`
    );
  } else {
    factors.push(
      `Crop stage (${cropStage}) / Ready to harvest: mature produce is sensitive to field heat, rain bruising, and delayed dispatch`
    );
  }

  // Temperature contribution
  if (current.temperature > idealTempMax + 4) {
    score += 2;
    factors.push(`Temperature (${current.temperature}°C): well above ${idealTempMax}°C threshold, accelerating respiration and moisture loss`);
  } else if (current.temperature > idealTempMax) {
    score += 1;
    factors.push(`Temperature (${current.temperature}°C): exceeds ${idealTempMax}°C ideal threshold`);
  } else {
    factors.push(`Temperature (${current.temperature}°C): within safe range (≤${idealTempMax}°C)`);
  }

  // Humidity contribution
  if (current.humidity > idealHumMax + 10) {
    score += 2;
    factors.push(`Humidity (${current.humidity}%): significantly exceeds ${idealHumMax}% safe limit, elevating rot/mold pressure`);
  } else if (current.humidity > idealHumMax) {
    score += 1;
    factors.push(`Humidity (${current.humidity}%): exceeds ${idealHumMax}% safe limit`);
  } else {
    factors.push(`Humidity (${current.humidity}%): within safe threshold (≤${idealHumMax}%)`);
  }

  // Rainfall contribution
  if (maxRainProb3d >= 60 || totalRain3d >= 10) {
    score += 1;
    factors.push(`Rainfall (next 72h): ${maxRainProb3d}% chance / ${totalRain3d.toFixed(1)} mm forecast can wet produce and delay curing`);
  } else {
    factors.push(`Rainfall (next 72h): low (${maxRainProb3d}% chance, ${totalRain3d.toFixed(1)} mm)`);
  }

  // Storage condition contribution
  if (storageCondition === 'cold_storage') {
    score = Math.max(0, score - 2);
    factors.push(`Storage (Cold Storage): controlled cooling offsets ambient heat/humidity while produce stays inside cold bay`);
  } else if (storageCondition === 'ventilated') {
    score = Math.max(0, score - 1);
    factors.push(`Storage (Ventilated / Shade): airflow crates/sheds reduce heat buildup compared to unventilated piles`);
  } else {
    factors.push(`Storage (Ambient / Field): exposed to prevailing ambient temperature and humidity`);
  }

  if (!ctx.cropStage) assumptionsUsed.push('crop stage assumed near maturity/harvest');
  if (!ctx.storageCondition) assumptionsUsed.push('ambient storage assumed');

  let level: 'Low' | 'Moderate' | 'High' = 'Low';
  if (score >= 4) level = 'High';
  else if (score >= 2) level = 'Moderate';

  const statusLabel =
    harvestingStatus === 'harvested'
      ? 'Harvested'
      : harvestingStatus === 'pre_harvest'
      ? 'Pre-harvest'
      : 'Ready to harvest';

  const storageLabel =
    storageCondition === 'cold_storage'
      ? 'Cold storage'
      : storageCondition === 'ventilated'
      ? 'Ventilated storage'
      : 'Ambient / open';

  const spoilageRisk: SpoilageRisk = {
    crop: cropRow?.name || cropName,
    level,
    cropStage,
    harvestingStatus: statusLabel,
    storageCondition: storageLabel,
    factors,
    assumptions: assumptionsUsed.length > 0 ? `Defaulted context: ${assumptionsUsed.join('; ')}.` : undefined,
    reason: factors.join('; ') + '.',
    disclaimer:
      'Rule-based assessment derived strictly from current Open-Meteo temperature/humidity, 72h rainfall forecast, crop perishability, stage, harvesting status, and storage condition—not a guaranteed shelf-life prediction.',
  };

  return { insights, spoilageRisk, alerts };
}
