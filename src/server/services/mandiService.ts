import { db } from '../db.ts';

export interface MandiSearchParams {
  commodity?: string;
  commodities?: string[];
  state?: string;
  district?: string;
  market?: string;
  date?: string;
  preferredState?: string;
  userLat?: number | null;
  userLon?: number | null;
  prioritizeLocation?: boolean;
  page?: number;
  limit?: number;
}

export interface MandiPriceRow {
  id: number;
  commodity: string;
  market_id: number | null;
  market_name: string;
  state: string;
  district: string;
  min_price: number;
  max_price: number;
  modal_price: number;
  unit: string;
  arrival_date: string;
  source: string;
  is_sample: number;
  fetched_at: string;
  latitude?: number;
  longitude?: number;
  distanceKm?: number | null;
}

function toIsoUtc(value: string | null | undefined): string | null {
  if (!value) return null;
  const trimmed = String(value).trim();
  const isoLike = trimmed.includes('T') ? trimmed : trimmed.replace(' ', 'T');
  const withTz = /([zZ]|[+-]\d{2}:?\d{2})$/.test(isoLike) ? isoLike : `${isoLike}Z`;
  const parsed = new Date(withTz);
  return Number.isNaN(parsed.getTime()) ? value : parsed.toISOString();
}

export function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function searchMandiPrices(params: MandiSearchParams) {
  const where: string[] = ['1=1'];
  const values: any[] = [];

  if (params.commodities && params.commodities.length > 0) {
    const cleanList = params.commodities.map((c) => c.trim()).filter(Boolean);
    if (cleanList.length > 0) {
      where.push(`LOWER(mp.commodity) IN (${cleanList.map(() => 'LOWER(?)').join(', ')})`);
      values.push(...cleanList);
    }
  } else if (params.commodity && params.commodity !== 'All') {
    where.push('LOWER(mp.commodity) LIKE LOWER(?)');
    values.push(`%${params.commodity.trim()}%`);
  }
  if (params.state && params.state !== 'All') {
    where.push('LOWER(mp.state) LIKE LOWER(?)');
    values.push(`%${params.state.trim()}%`);
  }
  if (params.district && params.district !== 'All') {
    where.push('LOWER(mp.district) LIKE LOWER(?)');
    values.push(`%${params.district.trim()}%`);
  }
  if (params.market && params.market !== 'All') {
    where.push('LOWER(mp.market_name) LIKE LOWER(?)');
    values.push(`%${params.market.trim()}%`);
  }
  if (params.date) {
    where.push('mp.arrival_date = ?');
    values.push(params.date.trim());
  }

  const page = Math.max(1, Number(params.page || 1));
  const limit = Math.min(100, Math.max(5, Number(params.limit || 25)));
  const offset = (page - 1) * limit;

  const sqlBase = `
    FROM mandi_prices mp
    LEFT JOIN markets m ON mp.market_id = m.id
    WHERE ${where.join(' AND ')}
  `;

  const totalRow = db.prepare(`SELECT COUNT(*) as total ${sqlBase}`).get(...values) as { total: number };

  const hasCoords = params.userLat != null && params.userLon != null && Number.isFinite(params.userLat) && Number.isFinite(params.userLon);

  let rows: MandiPriceRow[];
  if (params.prioritizeLocation && (params.preferredState || hasCoords)) {
    const allMatches = db
      .prepare(
        `SELECT mp.*, m.latitude, m.longitude
         ${sqlBase}
         ORDER BY mp.arrival_date DESC, mp.modal_price DESC
         LIMIT 200`
      )
      .all(...values) as MandiPriceRow[];

    const enriched = allMatches.map((r) => ({
      ...r,
      distanceKm:
        hasCoords && r.latitude != null && r.longitude != null
          ? Math.round(haversineKm(params.userLat!, params.userLon!, r.latitude, r.longitude))
          : null,
    }));

    const prefStateLower = params.preferredState?.trim().toLowerCase() || '';
    enriched.sort((a, b) => {
      if (a.arrival_date !== b.arrival_date) return b.arrival_date.localeCompare(a.arrival_date);
      if (prefStateLower) {
        const aSame = a.state.toLowerCase() === prefStateLower ? 0 : 1;
        const bSame = b.state.toLowerCase() === prefStateLower ? 0 : 1;
        if (aSame !== bSame) return aSame - bSame;
      }
      if (a.distanceKm != null && b.distanceKm != null && a.distanceKm !== b.distanceKm) {
        return a.distanceKm - b.distanceKm;
      }
      return b.modal_price - a.modal_price;
    });

    rows = enriched.slice(offset, offset + limit);
  } else {
    const rawRows = db
      .prepare(
        `SELECT mp.*, m.latitude, m.longitude
         ${sqlBase}
         ORDER BY mp.arrival_date DESC, mp.modal_price DESC
         LIMIT ? OFFSET ?`
      )
      .all(...values, limit, offset) as MandiPriceRow[];

    rows = rawRows.map((r) => ({
      ...r,
      distanceKm:
        hasCoords && r.latitude != null && r.longitude != null
          ? Math.round(haversineKm(params.userLat!, params.userLon!, r.latitude, r.longitude))
          : null,
    }));
  }

  const hasLive = rows.some((r) => r.is_sample === 0);
  const hasSample = rows.some((r) => r.is_sample === 1);
  const latestFetch = toIsoUtc(rows[0]?.fetched_at || null);

  return {
    records: rows,
    total: totalRow.total,
    page,
    limit,
    totalPages: Math.max(1, Math.ceil(totalRow.total / limit)),
    dataStatus: {
      hasLiveApiKey: Boolean(process.env.DATA_GOV_API_KEY),
      hasLiveRecords: hasLive,
      hasSampleRecords: hasSample,
      latestFetch,
      transparencyNote: hasLive
        ? 'Includes live records fetched from Agmarknet / data.gov.in.'
        : 'Displaying clearly labeled Agmarknet reference snapshot records (demonstration dataset — not live today). Configure DATA_GOV_API_KEY to fetch live daily data.gov.in APMC feeds.',
    },
  };
}

export async function syncLiveDataGovPrices(opts: { commodity?: string; state?: string } = {}) {
  const apiKey = process.env.DATA_GOV_API_KEY;
  if (!apiKey) {
    return {
      synced: false,
      reason: 'DATA_GOV_API_KEY is not configured in server secrets.',
      inserted: 0,
    };
  }

  const start = Date.now();
  const baseUrl = 'https://api.data.gov.in/resource/9ef84268-d588-465a-a308-a864a43d0070';
  const url = new URL(baseUrl);
  url.searchParams.set('api-key', apiKey);
  url.searchParams.set('format', 'json');
  url.searchParams.set('limit', '50');
  if (opts.commodity) url.searchParams.set('filters[commodity]', opts.commodity);
  if (opts.state) url.searchParams.set('filters[state]', opts.state);

  try {
    const resp = await fetch(url.toString(), { signal: AbortSignal.timeout(10000) });
    if (!resp.ok) {
      db.prepare('INSERT INTO api_logs (service, endpoint, status_code, latency_ms, error_message) VALUES (?, ?, ?, ?, ?)')
        .run('data.gov.in', '/resource/9ef84268', resp.status, Date.now() - start, `HTTP ${resp.status}`);
      return { synced: false, reason: `data.gov.in returned HTTP ${resp.status}`, inserted: 0 };
    }
    const payload = (await resp.json()) as { records?: Array<any> };
    db.prepare('INSERT INTO api_logs (service, endpoint, status_code, latency_ms) VALUES (?, ?, ?, ?)')
      .run('data.gov.in', '/resource/9ef84268', resp.status, Date.now() - start);

    const records = payload.records || [];
    let inserted = 0;

    const findMarket = db.prepare('SELECT id FROM markets WHERE LOWER(name) LIKE LOWER(?) LIMIT 1');
    const insertStmt = db.prepare(`
      INSERT INTO mandi_prices (commodity, market_id, market_name, state, district, min_price, max_price, modal_price, unit, arrival_date, source, is_sample, fetched_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, '₹/Quintal', ?, 'Agmarknet / data.gov.in (Live)', 0, datetime('now'))
    `);

    for (const r of records) {
      const commodity = String(r.commodity || '').trim();
      const marketName = String(r.market || '').trim();
      const state = String(r.state || '').trim();
      const district = String(r.district || '').trim();
      const minP = Number(r.min_price);
      const maxP = Number(r.max_price);
      const modalP = Number(r.modal_price);
      // data.gov.in arrival_date is typically dd/mm/yyyy
      let arrivalDate = String(r.arrival_date || '').trim();
      if (/^\d{2}\/\d{2}\/\d{4}$/.test(arrivalDate)) {
        const [dd, mm, yyyy] = arrivalDate.split('/');
        arrivalDate = `${yyyy}-${mm}-${dd}`;
      }
      if (!commodity || !marketName || !Number.isFinite(modalP)) continue;

      const m = findMarket.get(`%${marketName}%`) as { id: number } | undefined;
      insertStmt.run(
        commodity,
        m?.id || null,
        marketName,
        state,
        district,
        Number.isFinite(minP) ? minP : modalP,
        Number.isFinite(maxP) ? maxP : modalP,
        modalP,
        arrivalDate || new Date().toISOString().slice(0, 10)
      );
      inserted++;
    }

    return { synced: true, inserted, totalFetched: records.length };
  } catch (err: any) {
    db.prepare('INSERT INTO api_logs (service, endpoint, status_code, latency_ms, error_message) VALUES (?, ?, ?, ?, ?)')
      .run('data.gov.in', '/resource/9ef84268', 503, Date.now() - start, err?.message || 'Network error');
    return { synced: false, reason: err?.message || 'Failed to connect to data.gov.in', inserted: 0 };
  }
}

export function compareMarketsForCommodity(params: {
  commodity: string;
  quantityQuintals?: number;
  userLat?: number | null;
  userLon?: number | null;
  transportRatePerKm?: number;
  preferredState?: string;
  preferredLocationLabel?: string;
}) {
  const qty = Math.max(1, Number(params.quantityQuintals || 10));
  const ratePerKm = Number(params.transportRatePerKm ?? 28);
  const prefStateLower = params.preferredState?.trim().toLowerCase() || '';

  // Get latest record per market for the requested commodity
  const rows = db
    .prepare(
      `SELECT mp.*, m.latitude, m.longitude
       FROM mandi_prices mp
       LEFT JOIN markets m ON mp.market_id = m.id
       WHERE LOWER(mp.commodity) = LOWER(?)
       ORDER BY mp.arrival_date DESC, mp.fetched_at DESC`
    )
    .all(params.commodity.trim()) as MandiPriceRow[];

  const latestByMarket = new Map<string, MandiPriceRow>();
  for (const r of rows) {
    if (!latestByMarket.has(r.market_name)) {
      latestByMarket.set(r.market_name, r);
    }
  }

  const comparisons = Array.from(latestByMarket.values()).map((r) => {
    let distanceKm: number | null = null;
    if (
      params.userLat != null &&
      params.userLon != null &&
      r.latitude != null &&
      r.longitude != null
    ) {
      distanceKm = Math.round(haversineKm(params.userLat, params.userLon, r.latitude, r.longitude));
    }
    const transportEstimate = distanceKm != null ? Math.round(distanceKm * ratePerKm) : 800;
    const grossRevenue = Math.round(qty * r.modal_price);
    const estimatedNetRevenue = grossRevenue - transportEstimate;
    const isSameState = prefStateLower ? r.state.toLowerCase() === prefStateLower : true;
    return {
      ...r,
      fetched_at: toIsoUtc(r.fetched_at) || r.fetched_at,
      quantityQuintals: qty,
      distanceKm,
      isSameState,
      transportEstimate,
      grossRevenue,
      estimatedNetRevenue,
    };
  });

  if (comparisons.length === 0) {
    return {
      commodity: params.commodity,
      quantityQuintals: qty,
      comparisons: [],
      summary: null,
    };
  }

  const sortedByModal = [...comparisons].sort((a, b) => b.modal_price - a.modal_price);
  const sortedByNet = [...comparisons].sort((a, b) => b.estimatedNetRevenue - a.estimatedNetRevenue);
  const sortedByDistance = [...comparisons].sort((a, b) => {
    if (a.distanceKm != null && b.distanceKm != null) return a.distanceKm - b.distanceKm;
    return (a.isSameState ? 0 : 1) - (b.isSameState ? 0 : 1);
  });

  const highestModal = sortedByModal[0];
  const bestNet = sortedByNet[0];
  const nearest = sortedByDistance[0];
  const sameStateBest = comparisons
    .filter((c) => c.isSameState)
    .sort((a, b) => b.estimatedNetRevenue - a.estimatedNetRevenue)[0] || null;

  let distanceTransportWarning: string | null = null;
  const highestIsFar =
    (highestModal.distanceKm != null && highestModal.distanceKm > 100) ||
    (prefStateLower && !highestModal.isSameState);

  if (highestIsFar && nearest && highestModal.market_name !== nearest.market_name) {
    const distPart =
      highestModal.distanceKm != null
        ? `is ~${highestModal.distanceKm} km from ${params.preferredLocationLabel || 'your location'} (~₹${highestModal.transportEstimate.toLocaleString('en-IN')} est. transport)`
        : `is in ${highestModal.state} (outside ${params.preferredState})`;
    distanceTransportWarning = `${highestModal.market_name} (${highestModal.district}, ${highestModal.state}) shows the highest modal quote (₹${highestModal.modal_price.toLocaleString('en-IN')}/qtl), but ${distPart}. Compare it against nearby ${nearest.market_name} (${nearest.distanceKm != null ? `${nearest.distanceKm} km away, ` : ''}₹${nearest.modal_price.toLocaleString('en-IN')}/qtl, est. net ₹${nearest.estimatedNetRevenue.toLocaleString('en-IN')}) and factor travel time, vehicle hire, and perishability before dispatching.`;
  } else if (
    bestNet.distanceKm != null &&
    nearest.distanceKm != null &&
    bestNet.market_name !== nearest.market_name &&
    bestNet.distanceKm - nearest.distanceKm > 40
  ) {
    distanceTransportWarning = `${bestNet.market_name} is ~${bestNet.distanceKm} km away vs ${nearest.market_name} at ~${nearest.distanceKm} km. Higher net return assumes ₹${ratePerKm}/km transport and zero transit spoilage.`;
  }

  const anyLive = comparisons.some((c) => c.is_sample === 0);
  const latestFetch = comparisons.reduce<string | null>((acc, c) => {
    if (!acc) return c.fetched_at;
    return c.fetched_at > acc ? c.fetched_at : acc;
  }, null);

  return {
    commodity: params.commodity,
    quantityQuintals: qty,
    comparisons: sortedByNet,
    summary: {
      highestModalMarket: highestModal,
      lowestModalMarket: sortedByModal[sortedByModal.length - 1],
      priceDifferencePerQuintal: highestModal.modal_price - sortedByModal[sortedByModal.length - 1].modal_price,
      bestNetMarket: bestNet,
      nearestMarket: nearest,
      sameStateBestMarket: sameStateBest,
      distanceTransportWarning,
      hasLiveRecords: anyLive,
      dataSourceLabel: anyLive ? 'Agmarknet / data.gov.in (Live)' : 'Agmarknet Reference Snapshot (Demo Dataset)',
      latestFetch,
      assumptionNote: `Transport estimate from ${params.preferredLocationLabel || 'your selected coordinates'} uses ${
        params.userLat != null ? `straight-line distance × ₹${ratePerKm}/km` : 'default ₹800 local trip estimate'
      }. Enter exact transport, loading, and commission expenses in the Net Profit Calculator for precise margins.`,
    },
  };
}

export function getPriceTrends(params: { commodity: string; market?: string }) {
  const where = ['LOWER(commodity) = LOWER(?)'];
  const vals: any[] = [params.commodity.trim()];
  if (params.market && params.market !== 'All') {
    where.push('LOWER(market_name) = LOWER(?)');
    vals.push(params.market.trim());
  }

  const records = db
    .prepare(
      `SELECT arrival_date, market_name, ROUND(AVG(modal_price)) as modal_price, MIN(min_price) as min_price, MAX(max_price) as max_price, MAX(is_sample) as is_sample, MAX(source) as source
       FROM mandi_prices
       WHERE ${where.join(' AND ')}
       GROUP BY arrival_date, market_name
       ORDER BY arrival_date ASC`
    )
    .all(...vals) as Array<{
      arrival_date: string;
      market_name: string;
      modal_price: number;
      min_price: number;
      max_price: number;
      is_sample: number;
      source: string;
    }>;

  // Aggregate by date across selected market(s)
  const byDate = new Map<string, number[]>();
  for (const r of records) {
    const arr = byDate.get(r.arrival_date) || [];
    arr.push(r.modal_price);
    byDate.set(r.arrival_date, arr);
  }
  const series = Array.from(byDate.entries()).map(([date, prices]) => ({
    date,
    modalPrice: Math.round(prices.reduce((a, b) => a + b, 0) / prices.length),
  }));

  if (series.length < 3) {
    return {
      commodity: params.commodity,
      market: params.market || 'All Markets',
      sufficientData: false,
      trend: 'Insufficient Data',
      explanation: `Only ${series.length} historical date point(s) recorded. At least 3 distinct arrival dates are required to compute a reliable price trend—no artificial history has been generated.`,
      series,
      records,
    };
  }

  const first = series[0].modalPrice;
  const last = series[series.length - 1].modalPrice;
  const pctChange = ((last - first) / Math.max(1, first)) * 100;

  let trend: 'Rising' | 'Stable' | 'Falling' = 'Stable';
  if (pctChange >= 3) trend = 'Rising';
  else if (pctChange <= -3) trend = 'Falling';

  return {
    commodity: params.commodity,
    market: params.market || 'All Markets',
    sufficientData: true,
    trend,
    pctChange: Number(pctChange.toFixed(1)),
    explanation: `Observed modal price moved from ₹${first}/qtl (${series[0].date}) to ₹${last}/qtl (${series[series.length - 1].date}), a ${pctChange >= 0 ? '+' : ''}${pctChange.toFixed(1)}% change over ${series.length} recorded dates.`,
    series,
    records,
  };
}
