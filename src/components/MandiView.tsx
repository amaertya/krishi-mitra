import React, { useEffect, useState } from 'react';
import { AlertTriangle, Bookmark, Calculator, MapPin, RefreshCw, Scale, Search, TrendingUp, X } from 'lucide-react';
import { Line } from 'react-chartjs-2';
import { apiFetch } from '../lib/api';
import type { MandiPriceRecord, User } from '../types';

const QUICK_CROPS = ['All', 'Tomato', 'Onion', 'Potato', 'Ragi', 'Maize', 'Paddy', 'Groundnut', 'Chilli', 'Cotton'];

interface MandiViewProps {
  initialTab?: 'prices' | 'compare' | 'calculator';
  user: User | null;
}

function formatSafeUtc(ts: string | null | undefined): string {
  if (!ts) return '';
  const trimmed = String(ts).trim();
  const isoLike = trimmed.includes('T') ? trimmed : trimmed.replace(' ', 'T');
  const withTz = /([zZ]|[+-]\d{2}:?\d{2})$/.test(isoLike) ? isoLike : `${isoLike}Z`;
  const d = new Date(withTz);
  return Number.isNaN(d.getTime()) ? trimmed : d.toLocaleString('en-IN');
}

export const MandiView: React.FC<MandiViewProps> = ({ initialTab = 'prices', user }) => {
  const defaultCrop = user?.primary_crops?.[0] || 'Tomato';
  const userLat = user?.latitude ?? 13.1367;
  const userLon = user?.longitude ?? 78.1292;
  const userLocationLabel =
    [user?.village, user?.district, user?.state].filter(Boolean).join(', ') || 'Kolar, Karnataka';
  const userState = user?.state || 'Karnataka';

  const [tab, setTab] = useState<'prices' | 'compare' | 'calculator'>(initialTab);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  // Search state
  const [commodity, setCommodity] = useState('All');
  const [stateFilter, setStateFilter] = useState('');
  const [districtFilter, setDistrictFilter] = useState('');
  const [marketFilter, setMarketFilter] = useState('');
  const [dateFilter, setDateFilter] = useState('');
  const [prioritizeNearby, setPrioritizeNearby] = useState(true);
  const [records, setRecords] = useState<MandiPriceRecord[]>([]);
  const [dataStatus, setDataStatus] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [syncMessage, setSyncMessage] = useState('');
  const [savedNotice, setSavedNotice] = useState('');

  // Trend state
  const [trendCrop, setTrendCrop] = useState(defaultCrop);
  const [trendMarket, setTrendMarket] = useState('All');
  const [trendData, setTrendData] = useState<any>(null);

  // Market Compare state
  const [compareCrop, setCompareCrop] = useState(defaultCrop);
  const [compareQty, setCompareQty] = useState(15);
  const [transportRate, setTransportRate] = useState(28);
  const [compareData, setCompareData] = useState<any>(null);
  const [compareLoading, setCompareLoading] = useState(false);

  // Net Profit Calculator state
  const [calcCrop, setCalcCrop] = useState(defaultCrop);
  const [calcQty, setCalcQty] = useState(20);
  const [calcOptions, setCalcOptions] = useState([
    { marketName: 'Market A (e.g., Kolar APMC)', sellingPrice: 2250, transportCost: 300, loadingCost: 250, packagingCost: 400, otherCost: 100 },
    { marketName: 'Market B (e.g., Yeshwanthpur APMC)', sellingPrice: 2380, transportCost: 1650, loadingCost: 300, packagingCost: 400, otherCost: 150 },
  ]);
  const [calcResult, setCalcResult] = useState<any>(null);

  const fetchPrices = async (opts?: {
    commodity?: string;
    state?: string;
    district?: string;
    market?: string;
    date?: string;
    prioritize?: boolean;
  }) => {
    setLoading(true);
    setErrorMsg('');
    try {
      const nextCommodity = opts?.commodity ?? commodity;
      const nextState = opts?.state ?? stateFilter;
      const nextDistrict = opts?.district ?? districtFilter;
      const nextMarket = opts?.market ?? marketFilter;
      const nextDate = opts?.date ?? dateFilter;
      const nextPrioritize = opts?.prioritize ?? prioritizeNearby;

      const qs = new URLSearchParams();
      if (nextCommodity !== 'All') qs.set('commodity', nextCommodity);
      if (nextState) qs.set('state', nextState);
      if (nextDistrict) qs.set('district', nextDistrict);
      if (nextMarket) qs.set('market', nextMarket);
      if (nextDate) qs.set('date', nextDate);
      qs.set('lat', String(userLat));
      qs.set('lon', String(userLon));
      qs.set('preferredState', userState);
      if (nextPrioritize) qs.set('prioritizeLocation', '1');

      const res = await apiFetch<{ records: MandiPriceRecord[]; dataStatus: any }>(`/api/mandi/prices?${qs.toString()}`);
      setRecords(res.records);
      setDataStatus(res.dataStatus);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Unable to load mandi prices right now.');
    } finally {
      setLoading(false);
    }
  };

  const fetchTrends = async (crop = trendCrop, market = trendMarket) => {
    try {
      const qs = new URLSearchParams({ commodity: crop });
      if (market !== 'All') qs.set('market', market);
      const res = await apiFetch(`/api/mandi/trends?${qs.toString()}`);
      setTrendData(res);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Unable to load mandi price trends.');
    }
  };

  const fetchComparison = async (crop = compareCrop, qty = compareQty, rate = transportRate) => {
    setCompareLoading(true);
    setErrorMsg('');
    try {
      const qs = new URLSearchParams({
        commodity: crop,
        quantity: String(qty),
        transportRate: String(rate),
        lat: String(userLat),
        lon: String(userLon),
        state: userState,
        locationLabel: userLocationLabel,
      });
      const res = await apiFetch(`/api/mandi/compare?${qs.toString()}`);
      setCompareData(res);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Unable to compare markets right now.');
    } finally {
      setCompareLoading(false);
    }
  };

  useEffect(() => {
    fetchPrices();
    fetchTrends(defaultCrop, trendMarket);
    fetchComparison(defaultCrop, compareQty, transportRate);
  }, [user?.id, userLat, userLon, userState]);

  const handleClearFilters = () => {
    setCommodity('All');
    setStateFilter('');
    setDistrictFilter('');
    setMarketFilter('');
    setDateFilter('');
    fetchPrices({ commodity: 'All', state: '', district: '', market: '', date: '' });
  };

  const handleSyncOfficial = async () => {
    setSyncMessage('Checking official data.gov.in Agmarknet feed...');
    try {
      const res = await apiFetch<{ synced: boolean; reason?: string; inserted: number }>('/api/mandi/sync', {
        method: 'POST',
        body: JSON.stringify({ commodity: commodity !== 'All' ? commodity : undefined }),
      });
      if (res.synced) {
        setSyncMessage(`Synced ${res.inserted} live records from Agmarknet / data.gov.in.`);
        fetchPrices();
      } else {
        setSyncMessage(res.reason || 'Live feed unavailable; displaying verified reference records.');
      }
    } catch (err: any) {
      setSyncMessage(err.message);
    }
  };

  const handleSaveMarket = async (r: MandiPriceRecord) => {
    if (!user) {
      setSavedNotice('Sign in to save markets to your profile.');
      return;
    }
    try {
      await apiFetch('/api/farmer/saved-markets', {
        method: 'POST',
        body: JSON.stringify({
          market_id: r.market_id,
          market_name: r.market_name,
          district: r.district,
          state: r.state,
        }),
      });
      setSavedNotice(`Saved ${r.market_name} to your farm workspace.`);
      setTimeout(() => setSavedNotice(''), 3000);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not save market.');
    }
  };

  const handleCalculateProfit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    try {
      const res = await apiFetch('/api/mandi/calculate-profit', {
        method: 'POST',
        body: JSON.stringify({
          cropName: calcCrop,
          quantityQuintals: calcQty,
          options: calcOptions,
        }),
      });
      setCalcResult(res);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Unable to calculate profit.');
    }
  };

  const addCalculatorMarket = () => {
    setCalcOptions((prev) => [
      ...prev,
      {
        marketName: `Market ${String.fromCharCode(65 + prev.length)}`,
        sellingPrice: 2300,
        transportCost: 600,
        loadingCost: 250,
        packagingCost: 350,
        otherCost: 100,
      },
    ]);
  };

  const hasActiveFilters =
    commodity !== 'All' || Boolean(stateFilter || districtFilter || marketFilter || dateFilter);

  return (
    <div className="space-y-6">
      {/* Sub-navigation tabs */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="inline-flex max-w-full overflow-x-auto rounded-lg border border-[#DCE5DA] bg-white p-1">
          <button
            type="button"
            onClick={() => setTab('prices')}
            className={`rounded-md px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              tab === 'prices' ? 'bg-[#174D35] text-white' : 'text-[#4A5A50] hover:text-[#174D35]'
            }`}
          >
            Mandi Price Table & Trends
          </button>
          <button
            type="button"
            onClick={() => setTab('compare')}
            className={`rounded-md px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              tab === 'compare' ? 'bg-[#174D35] text-white' : 'text-[#4A5A50] hover:text-[#174D35]'
            }`}
          >
            Market Comparison
          </button>
          <button
            type="button"
            onClick={() => setTab('calculator')}
            className={`rounded-md px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              tab === 'calculator' ? 'bg-[#174D35] text-white' : 'text-[#4A5A50] hover:text-[#174D35]'
            }`}
          >
            Net Profit Calculator
          </button>
        </div>

        <button
          type="button"
          onClick={handleSyncOfficial}
          className="inline-flex items-center gap-2 rounded-lg border border-[#CBD6CA] bg-white px-3.5 py-2 text-xs font-semibold text-[#174D35] hover:bg-[#EFF4ED] cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Sync Official Agmarknet Feed</span>
        </button>
      </div>

      {dataStatus && (
        <div className="rounded-lg border border-[#E2E8E1] bg-white px-4 py-3 text-xs text-[#4A5A50] flex flex-wrap items-center justify-between gap-2">
          <span>
            <strong>Data Transparency:</strong> {dataStatus.transparencyNote}
          </span>
          {dataStatus.latestFetch && (
            <span className="font-mono-num text-[#718076]">
              Last updated: {formatSafeUtc(dataStatus.latestFetch)}
            </span>
          )}
        </div>
      )}

      {errorMsg && (
        <div className="rounded-lg border border-[#D9534F]/30 bg-[#D9534F]/10 px-4 py-2.5 text-xs text-[#B33935]">
          {errorMsg}
        </div>
      )}

      {syncMessage && (
        <div className="rounded-lg border border-[#2F855A]/30 bg-[#2F855A]/10 px-4 py-2.5 text-xs text-[#174D35]">
          {syncMessage}
        </div>
      )}
      {savedNotice && (
        <div className="rounded-lg border border-[#2F855A]/30 bg-[#2F855A]/10 px-4 py-2.5 text-xs text-[#174D35]">
          {savedNotice}
        </div>
      )}

      {tab === 'prices' && (
        <>
          {/* Quick Crop Filters & Search */}
          <div className="rounded-xl border border-[#E2E8E1] bg-white p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap gap-2">
                {QUICK_CROPS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => {
                      setCommodity(c);
                      fetchPrices({ commodity: c });
                      if (c !== 'All') {
                        setTrendCrop(c);
                        fetchTrends(c, trendMarket);
                      }
                    }}
                    className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                      commodity === c
                        ? 'bg-[#174D35] text-white'
                        : 'bg-[#F7F9F4] text-[#202D25] border border-[#DCE5DA] hover:bg-[#EAEFE8]'
                    }`}
                  >
                    {c}
                  </button>
                ))}
              </div>

              <label className="inline-flex items-center gap-2 text-xs text-[#4A5A50] cursor-pointer">
                <input
                  type="checkbox"
                  checked={prioritizeNearby}
                  onChange={(e) => {
                    const next = e.target.checked;
                    setPrioritizeNearby(next);
                    fetchPrices({ prioritize: next });
                  }}
                  className="rounded border-[#CBD6CA] accent-[#174D35]"
                />
                <span>Prioritize {userState} & nearby markets</span>
              </label>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                fetchPrices();
              }}
              className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5"
            >
              <input
                type="text"
                placeholder="State (e.g., Karnataka)"
                value={stateFilter}
                onChange={(e) => setStateFilter(e.target.value)}
                className="rounded-lg border border-[#CBD6CA] px-3 py-2 text-sm"
              />
              <input
                type="text"
                placeholder="District (e.g., Kolar)"
                value={districtFilter}
                onChange={(e) => setDistrictFilter(e.target.value)}
                className="rounded-lg border border-[#CBD6CA] px-3 py-2 text-sm"
              />
              <input
                type="text"
                placeholder="Market / APMC name"
                value={marketFilter}
                onChange={(e) => setMarketFilter(e.target.value)}
                className="rounded-lg border border-[#CBD6CA] px-3 py-2 text-sm"
              />
              <input
                type="date"
                value={dateFilter}
                onChange={(e) => setDateFilter(e.target.value)}
                className="rounded-lg border border-[#CBD6CA] px-3 py-2 text-sm font-mono-num"
              />
              <div className="flex gap-2">
                <button
                  type="submit"
                  className="flex-1 inline-flex items-center justify-center gap-2 rounded-lg bg-[#174D35] px-4 py-2 text-sm font-semibold text-white hover:bg-[#123D2A] cursor-pointer"
                >
                  <Search className="w-4 h-4" />
                  <span>Search</span>
                </button>
                {hasActiveFilters && (
                  <button
                    type="button"
                    onClick={handleClearFilters}
                    title="Clear filters"
                    className="inline-flex items-center justify-center rounded-lg border border-[#CBD6CA] px-3 py-2 text-xs font-medium text-[#4A5A50] hover:bg-[#F7F9F4] cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>
            </form>
          </div>

          {/* Mandi Table */}
          <div className="rounded-xl border border-[#E2E8E1] bg-white overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-[#E2E8E1] bg-[#F7F9F4] text-xs font-semibold text-[#4A5A50]">
                  <tr>
                    <th className="px-4 py-3">Commodity</th>
                    <th className="px-4 py-3">Market (APMC)</th>
                    <th className="px-4 py-3">District / State</th>
                    <th className="px-4 py-3 text-right">Distance</th>
                    <th className="px-4 py-3 text-right">Min (₹/qtl)</th>
                    <th className="px-4 py-3 text-right">Max (₹/qtl)</th>
                    <th className="px-4 py-3 text-right">Modal (₹/qtl)</th>
                    <th className="px-4 py-3">Arrival Date</th>
                    <th className="px-4 py-3">Source</th>
                    <th className="px-4 py-3 text-right">Save</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EEF2EC]">
                  {loading ? (
                    <tr>
                      <td colSpan={10} className="px-4 py-8 text-center text-sm text-[#718076]">
                        Loading mandi prices...
                      </td>
                    </tr>
                  ) : records.length === 0 ? (
                    <tr>
                      <td colSpan={10} className="px-4 py-8 text-center text-sm text-[#718076]">
                        No mandi records match your filter criteria. Try clearing the date or district filter.
                      </td>
                    </tr>
                  ) : (
                    records.map((r) => (
                      <tr key={r.id} className="hover:bg-[#F7F9F4]/60">
                        <td className="px-4 py-3 font-semibold text-[#202D25]">{r.commodity}</td>
                        <td className="px-4 py-3 text-[#202D25]">{r.market_name}</td>
                        <td className="px-4 py-3 text-xs text-[#718076]">
                          {r.district}, {r.state}
                        </td>
                        <td className="px-4 py-3 text-right font-mono-num text-xs text-[#718076]">
                          {r.distanceKm != null ? `${r.distanceKm} km` : '—'}
                        </td>
                        <td className="px-4 py-3 text-right font-mono-num text-[#4A5A50]">
                          ₹{r.min_price.toLocaleString('en-IN')}
                        </td>
                        <td className="px-4 py-3 text-right font-mono-num text-[#4A5A50]">
                          ₹{r.max_price.toLocaleString('en-IN')}
                        </td>
                        <td className="px-4 py-3 text-right font-mono-num font-bold text-[#174D35]">
                          ₹{r.modal_price.toLocaleString('en-IN')}
                        </td>
                        <td className="px-4 py-3 font-mono-num text-xs text-[#4A5A50]">{r.arrival_date}</td>
                        <td className="px-4 py-3 text-xs text-[#718076]">
                          {r.is_sample ? 'Reference Snapshot' : r.source}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            onClick={() => handleSaveMarket(r)}
                            title="Save market"
                            className="inline-flex items-center gap-1 text-xs font-medium text-[#2F855A] hover:text-[#174D35] cursor-pointer"
                          >
                            <Bookmark className="w-3.5 h-3.5" />
                            <span>Save</span>
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Historical Trend Chart & Selling-Window Intelligence */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="lg:col-span-7 rounded-xl border border-[#E2E8E1] bg-white p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="font-display text-base font-semibold text-[#202D25]">
                    Historical Modal Price Trend ({trendCrop})
                  </h3>
                  <p className="text-xs text-[#718076]">
                    Strictly plots actual recorded arrival dates — no synthetic history.
                  </p>
                </div>
                <select
                  value={trendCrop}
                  onChange={(e) => {
                    setTrendCrop(e.target.value);
                    fetchTrends(e.target.value, trendMarket);
                  }}
                  className="rounded-lg border border-[#CBD6CA] bg-white px-3 py-1.5 text-xs font-medium"
                >
                  {QUICK_CROPS.filter((c) => c !== 'All').map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              <div className="mt-4 h-60">
                {trendData?.sufficientData ? (
                  <Line
                    data={{
                      labels: trendData.series.map((s: any) => s.date),
                      datasets: [
                        {
                          label: `${trendCrop} Modal Price (₹/Quintal)`,
                          data: trendData.series.map((s: any) => s.modalPrice),
                          borderColor: '#174D35',
                          backgroundColor: '#A3C96C',
                          tension: 0.25,
                        },
                      ],
                    }}
                    options={{
                      responsive: true,
                      maintainAspectRatio: false,
                      plugins: { legend: { display: false } },
                    }}
                  />
                ) : (
                  <div className="flex h-full items-center justify-center rounded-lg border border-dashed border-[#CBD6CA] bg-[#F7F9F4] p-6 text-center text-sm text-[#718076]">
                    {trendData?.explanation ||
                      'Not enough historical date records yet to compute a reliable trend.'}
                  </div>
                )}
              </div>
            </div>

            <div className="lg:col-span-5 rounded-xl border border-[#E2E8E1] bg-white p-5 flex flex-col justify-between">
              <div>
                <div className="flex items-center gap-2 text-xs font-semibold text-[#2F855A]">
                  <TrendingUp className="w-4 h-4" />
                  <span>Selling-Window Intelligence</span>
                </div>
                <h3 className="mt-2 font-display text-lg font-semibold text-[#202D25]">
                  Trend: {trendData?.trend || 'Checking'}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-[#4A5A50]">
                  {trendData?.explanation}
                </p>
                <div className="mt-4 space-y-2 border-t border-[#EEF2EC] pt-4 text-xs text-[#4A5A50]">
                  <p>
                    <strong>Perishability & Weather Note:</strong> Highly perishable crops (Tomato) should not be held in
                    ambient storage when humidity exceeds 75%. Dry grains (Ragi, Paddy, Maize) allow flexible holding if
                    ventilated storage is available.
                  </p>
                  <p className="text-[#718076]">
                    <strong>Uncertainty Notice:</strong> Market prices fluctuate based on daily arrivals and demand. Krishi
                    Mitra never guarantees future price rises or falls.
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  setCompareCrop(trendCrop);
                  fetchComparison(trendCrop, compareQty, transportRate);
                  setTab('compare');
                }}
                className="mt-5 w-full rounded-lg bg-[#174D35] py-2.5 text-xs font-semibold text-white hover:bg-[#123D2A] cursor-pointer"
              >
                Compare Markets for {trendCrop}
              </button>
            </div>
          </div>
        </>
      )}

      {tab === 'compare' && (
        <div className="space-y-6">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              fetchComparison(compareCrop, compareQty, transportRate);
            }}
            className="rounded-xl border border-[#E2E8E1] bg-white p-5 space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#718076]">
              <span className="inline-flex items-center gap-1.5 font-medium text-[#202D25]">
                <MapPin className="w-3.5 h-3.5 text-[#2F855A]" />
                Reference Location: {userLocationLabel} ({userLat.toFixed(2)}°N, {userLon.toFixed(2)}°E)
              </span>
              {compareData?.summary && (
                <span>
                  {compareData.summary.dataSourceLabel}
                  {compareData.summary.latestFetch ? ` · Updated ${formatSafeUtc(compareData.summary.latestFetch)}` : ''}
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-4 items-end">
              <div>
                <label className="block text-xs font-medium text-[#718076]">Commodity</label>
                <select
                  value={compareCrop}
                  onChange={(e) => {
                    const next = e.target.value;
                    setCompareCrop(next);
                    fetchComparison(next, compareQty, transportRate);
                  }}
                  className="mt-1 w-full rounded-lg border border-[#CBD6CA] bg-white px-3 py-2 text-sm"
                >
                  {QUICK_CROPS.filter((c) => c !== 'All').map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#718076]">Quantity (Quintals)</label>
                <input
                  type="number"
                  min={1}
                  value={compareQty}
                  onChange={(e) => setCompareQty(Number(e.target.value) || 1)}
                  className="mt-1 w-full rounded-lg border border-[#CBD6CA] px-3 py-2 text-sm font-mono-num"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#718076]">Transport Estimate (₹/km)</label>
                <input
                  type="number"
                  min={0}
                  value={transportRate}
                  onChange={(e) => setTransportRate(Number(e.target.value) || 0)}
                  className="mt-1 w-full rounded-lg border border-[#CBD6CA] px-3 py-2 text-sm font-mono-num"
                />
              </div>
              <button
                type="submit"
                disabled={compareLoading}
                className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#174D35] px-4 py-2 text-sm font-semibold text-white hover:bg-[#123D2A] disabled:opacity-60 cursor-pointer"
              >
                <Scale className="w-4 h-4" />
                <span>{compareLoading ? 'Comparing...' : 'Compare Markets'}</span>
              </button>
            </div>
          </form>

          {compareData?.summary?.distanceTransportWarning && (
            <div className="rounded-xl border border-[#E5A33B]/45 bg-[#E5A33B]/10 p-4 flex items-start gap-2.5 text-xs text-[#7A520B]">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold">Distance & Transport Trade-off</p>
                <p className="mt-0.5 leading-relaxed">{compareData.summary.distanceTransportWarning}</p>
              </div>
            </div>
          )}

          {compareData?.summary && (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              <div className="rounded-xl border border-[#E2E8E1] bg-white p-5">
                <p className="text-xs text-[#718076]">Highest Modal Price ({compareData.commodity})</p>
                <p className="mt-1 font-display text-lg font-bold text-[#174D35]">
                  {compareData.summary.highestModalMarket.market_name}
                </p>
                <p className="font-mono-num text-xl font-bold text-[#202D25]">
                  ₹{compareData.summary.highestModalMarket.modal_price.toLocaleString('en-IN')}/qtl
                </p>
                <p className="mt-1 text-[11px] text-[#718076]">
                  {compareData.summary.highestModalMarket.district}, {compareData.summary.highestModalMarket.state}
                  {compareData.summary.highestModalMarket.distanceKm != null
                    ? ` · ${compareData.summary.highestModalMarket.distanceKm} km away`
                    : ''}
                </p>
              </div>
              <div className="rounded-xl border border-[#E2E8E1] bg-white p-5">
                <p className="text-xs text-[#718076]">Price Spread Across Markets</p>
                <p className="mt-1 font-mono-num text-2xl font-bold text-[#202D25]">
                  ₹{compareData.summary.priceDifferencePerQuintal.toLocaleString('en-IN')}/qtl
                </p>
                <p className="text-xs text-[#718076]">
                  Lowest: {compareData.summary.lowestModalMarket.market_name} (₹
                  {compareData.summary.lowestModalMarket.modal_price.toLocaleString('en-IN')}/qtl)
                </p>
              </div>
              <div className="rounded-xl border border-[#174D35]/30 bg-[#174D35] p-5 text-white">
                <p className="text-xs text-[#A3C96C]">Best Estimated Net Return ({compareQty} qtl)</p>
                <p className="mt-1 font-display text-lg font-bold">
                  {compareData.summary.bestNetMarket.market_name}
                </p>
                <p className="font-mono-num text-xl font-bold">
                  ₹{compareData.summary.bestNetMarket.estimatedNetRevenue.toLocaleString('en-IN')}
                </p>
                <p className="mt-1 text-[11px] text-white/80">
                  {compareData.summary.bestNetMarket.distanceKm != null
                    ? `${compareData.summary.bestNetMarket.distanceKm} km away · `
                    : ''}
                  {compareData.summary.bestNetMarket.arrival_date}
                </p>
              </div>
            </div>
          )}

          <div className="rounded-xl border border-[#E2E8E1] bg-white overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-[#E2E8E1] bg-[#F7F9F4] text-xs font-semibold text-[#4A5A50]">
                  <tr>
                    <th className="px-4 py-3">Market (APMC)</th>
                    <th className="px-4 py-3">Location</th>
                    <th className="px-4 py-3">Date & Source</th>
                    <th className="px-4 py-3 text-right">Distance</th>
                    <th className="px-4 py-3 text-right">Modal (₹/qtl)</th>
                    <th className="px-4 py-3 text-right">Gross Revenue</th>
                    <th className="px-4 py-3 text-right">Est. Transport</th>
                    <th className="px-4 py-3 text-right">Est. Net Revenue</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EEF2EC]">
                  {!compareData?.comparisons?.length ? (
                    <tr>
                      <td colSpan={8} className="px-4 py-8 text-center text-sm text-[#718076]">
                        {compareLoading ? 'Comparing markets...' : `No market comparison records available for ${compareCrop}.`}
                      </td>
                    </tr>
                  ) : (
                    compareData.comparisons.map((c: any) => (
                      <tr key={c.market_name}>
                        <td className="px-4 py-3 font-semibold text-[#202D25]">
                          {c.market_name}
                          {!c.isSameState && (
                            <span className="ml-1.5 text-[11px] font-normal text-[#B87B14]">(Out of state)</span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-xs text-[#718076]">
                          {c.district}, {c.state}
                        </td>
                        <td className="px-4 py-3 text-xs text-[#718076]">
                          <span className="font-mono-num">{c.arrival_date}</span> ·{' '}
                          {c.is_sample ? 'Reference Snapshot' : 'Live APMC'}
                        </td>
                        <td className="px-4 py-3 text-right font-mono-num text-xs">
                          {c.distanceKm != null ? `${c.distanceKm} km` : 'N/A'}
                        </td>
                        <td className="px-4 py-3 text-right font-mono-num">
                          ₹{c.modal_price.toLocaleString('en-IN')}
                        </td>
                        <td className="px-4 py-3 text-right font-mono-num">
                          ₹{c.grossRevenue.toLocaleString('en-IN')}
                        </td>
                        <td className="px-4 py-3 text-right font-mono-num text-[#718076]">
                          -₹{c.transportEstimate.toLocaleString('en-IN')}
                        </td>
                        <td className="px-4 py-3 text-right font-mono-num font-bold text-[#174D35]">
                          ₹{c.estimatedNetRevenue.toLocaleString('en-IN')}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
            {compareData?.summary?.assumptionNote && (
              <p className="border-t border-[#E2E8E1] bg-[#F7F9F4] px-4 py-3 text-xs text-[#718076]">
                {compareData.summary.assumptionNote}
              </p>
            )}
          </div>
        </div>
      )}

      {tab === 'calculator' && (
        <div className="space-y-6">
          <form onSubmit={handleCalculateProfit} className="rounded-xl border border-[#E2E8E1] bg-white p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#EEF2EC] pb-4">
              <div>
                <h3 className="font-display text-lg font-semibold text-[#202D25]">
                  Smart Net Profit Calculator
                </h3>
                <p className="text-xs text-[#718076]">
                  Compare actual cash-in-hand across two or more markets after deducting your user-entered expenses.
                </p>
              </div>
              <button
                type="button"
                onClick={addCalculatorMarket}
                className="rounded-lg border border-[#CBD6CA] px-3.5 py-2 text-xs font-semibold text-[#174D35] hover:bg-[#EFF4ED] cursor-pointer"
              >
                + Add Another Market
              </button>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-medium text-[#718076]">Crop Name</label>
                <input
                  type="text"
                  value={calcCrop}
                  onChange={(e) => setCalcCrop(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#CBD6CA] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#718076]">Harvest Quantity (Quintals)</label>
                <input
                  type="number"
                  min={0.5}
                  step={0.5}
                  value={calcQty}
                  onChange={(e) => setCalcQty(Number(e.target.value) || 1)}
                  className="mt-1 w-full rounded-lg border border-[#CBD6CA] px-3 py-2 text-sm font-mono-num"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
              {calcOptions.map((opt, idx) => (
                <div key={idx} className="rounded-xl border border-[#DCE5DA] bg-[#F7F9F4] p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <input
                      type="text"
                      value={opt.marketName}
                      onChange={(e) => {
                        const next = [...calcOptions];
                        next[idx].marketName = e.target.value;
                        setCalcOptions(next);
                      }}
                      className="w-full rounded-lg border border-[#CBD6CA] bg-white px-3 py-1.5 text-sm font-semibold text-[#174D35]"
                    />
                    {calcOptions.length > 2 && (
                      <button
                        type="button"
                        onClick={() => setCalcOptions((prev) => prev.filter((_, i) => i !== idx))}
                        className="text-xs text-[#D9534F] font-medium px-2 cursor-pointer"
                      >
                        Remove
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-3 text-xs">
                    <div>
                      <label className="text-[#4A5A50]">Selling Price (₹/qtl)</label>
                      <input
                        type="number"
                        value={opt.sellingPrice}
                        onChange={(e) => {
                          const next = [...calcOptions];
                          next[idx].sellingPrice = Number(e.target.value) || 0;
                          setCalcOptions(next);
                        }}
                        className="mt-1 w-full rounded-lg border border-[#CBD6CA] bg-white px-2.5 py-1.5 text-sm font-mono-num"
                      />
                    </div>
                    <div>
                      <label className="text-[#4A5A50]">Transportation Cost (₹)</label>
                      <input
                        type="number"
                        value={opt.transportCost}
                        onChange={(e) => {
                          const next = [...calcOptions];
                          next[idx].transportCost = Number(e.target.value) || 0;
                          setCalcOptions(next);
                        }}
                        className="mt-1 w-full rounded-lg border border-[#CBD6CA] bg-white px-2.5 py-1.5 text-sm font-mono-num"
                      />
                    </div>
                    <div>
                      <label className="text-[#4A5A50]">Loading / Unloading (₹)</label>
                      <input
                        type="number"
                        value={opt.loadingCost}
                        onChange={(e) => {
                          const next = [...calcOptions];
                          next[idx].loadingCost = Number(e.target.value) || 0;
                          setCalcOptions(next);
                        }}
                        className="mt-1 w-full rounded-lg border border-[#CBD6CA] bg-white px-2.5 py-1.5 text-sm font-mono-num"
                      />
                    </div>
                    <div>
                      <label className="text-[#4A5A50]">Packaging & Crates (₹)</label>
                      <input
                        type="number"
                        value={opt.packagingCost}
                        onChange={(e) => {
                          const next = [...calcOptions];
                          next[idx].packagingCost = Number(e.target.value) || 0;
                          setCalcOptions(next);
                        }}
                        className="mt-1 w-full rounded-lg border border-[#CBD6CA] bg-white px-2.5 py-1.5 text-sm font-mono-num"
                      />
                    </div>
                    <div className="col-span-2">
                      <label className="text-[#4A5A50]">Other Expenses (weighing, commission, ₹)</label>
                      <input
                        type="number"
                        value={opt.otherCost}
                        onChange={(e) => {
                          const next = [...calcOptions];
                          next[idx].otherCost = Number(e.target.value) || 0;
                          setCalcOptions(next);
                        }}
                        className="mt-1 w-full rounded-lg border border-[#CBD6CA] bg-white px-2.5 py-1.5 text-sm font-mono-num"
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <button
              type="submit"
              className="inline-flex items-center gap-2 rounded-lg bg-[#174D35] px-6 py-3 text-sm font-semibold text-white hover:bg-[#123D2A] cursor-pointer"
            >
              <Calculator className="w-4 h-4" />
              <span>Calculate Estimated Net Profit</span>
            </button>
          </form>

          {calcResult && (
            <div className="rounded-xl border border-[#174D35]/25 bg-white p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <p className="text-xs font-medium text-[#2F855A]">
                    Best Estimated Financial Option ({calcResult.cropName} · {calcResult.quantityQuintals} quintals)
                  </p>
                  <h4 className="font-display text-xl font-bold text-[#174D35]">
                    {calcResult.bestOption.marketName} — ₹{calcResult.bestOption.netRevenue.toLocaleString('en-IN')} Net
                  </h4>
                </div>
                {calcResult.netDifference > 0 && (
                  <p className="font-mono-num text-sm font-semibold text-[#2F855A]">
                    +₹{calcResult.netDifference.toLocaleString('en-IN')} higher net return vs lowest option
                  </p>
                )}
              </div>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {calcResult.results.map((r: any) => (
                  <div
                    key={r.marketName}
                    className={`rounded-lg border p-4 ${
                      r.marketName === calcResult.bestOption.marketName
                        ? 'border-[#174D35] bg-[#F7F9F4]'
                        : 'border-[#E2E8E1] bg-white'
                    }`}
                  >
                    <p className="font-semibold text-[#202D25]">{r.marketName}</p>
                    <div className="mt-3 space-y-1.5 text-sm font-mono-num">
                      <div className="flex justify-between">
                        <span className="text-[#718076]">Gross Revenue</span>
                        <span>₹{r.grossRevenue.toLocaleString('en-IN')}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-[#718076]">Total User-Entered Expenses</span>
                        <span className="text-[#D9534F]">-₹{r.totalExpenses.toLocaleString('en-IN')}</span>
                      </div>
                      <div className="flex justify-between border-t border-[#E2E8E1] pt-1.5 font-bold text-[#174D35]">
                        <span>Estimated Net Revenue</span>
                        <span>₹{r.netRevenue.toLocaleString('en-IN')}</span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
              <p className="text-xs text-[#718076]">
                Note: Calculations rely strictly on your entered selling prices, transport costs, loading, packaging, and other expenses.
              </p>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
