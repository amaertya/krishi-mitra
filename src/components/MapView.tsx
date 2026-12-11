import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import { MapPin } from 'lucide-react';
import { apiFetch } from '../lib/api';
import type { AppPage, EquipmentListing, MarketRecord, StorageListing, User } from '../types';

interface MapViewProps {
  user: User | null;
  onNavigate: (page: AppPage) => void;
}

export const MapView: React.FC<MapViewProps> = ({ user, onNavigate }) => {
  const [layer, setLayer] = useState<'markets' | 'equipment' | 'storage'>('markets');
  const [markets, setMarkets] = useState<MarketRecord[]>([]);
  const [equipment, setEquipment] = useState<EquipmentListing[]>([]);
  const [storage, setStorage] = useState<StorageListing[]>([]);
  const [selectedInfo, setSelectedInfo] = useState<{
    title: string;
    subtitle: string;
    detail: string;
    targetPage: AppPage;
  } | null>(null);

  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const markersLayerRef = useRef<L.LayerGroup | null>(null);

  useEffect(() => {
    Promise.all([
      apiFetch<{ markets: MarketRecord[] }>('/api/mandi/markets'),
      apiFetch<{ listings: EquipmentListing[] }>('/api/equipment'),
      apiFetch<{ listings: StorageListing[] }>('/api/storage'),
    ])
      .then(([m, eq, st]) => {
        setMarkets(m.markets);
        setEquipment(eq.listings);
        setStorage(st.listings);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!mapContainerRef.current || mapInstanceRef.current) return;

    const centerLat = user?.latitude ?? 13.1367;
    const centerLon = user?.longitude ?? 78.1292;
    const map = L.map(mapContainerRef.current, {
      zoomAnimation: false,
      fadeAnimation: false,
      markerZoomAnimation: false,
    }).setView([centerLat, centerLon], 8, { animate: false });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
    }).addTo(map);

    markersLayerRef.current = L.layerGroup().addTo(map);
    mapInstanceRef.current = map;

    const resizeTimer = window.setTimeout(() => {
      if (mapInstanceRef.current === map) {
        map.invalidateSize({ animate: false });
      }
    }, 100);

    return () => {
      window.clearTimeout(resizeTimer);
      map.stop();
      markersLayerRef.current?.clearLayers();
      markersLayerRef.current = null;
      mapInstanceRef.current = null;
      map.remove();
    };
  }, []);

  useEffect(() => {
    const map = mapInstanceRef.current;
    const group = markersLayerRef.current;
    if (!map || !group) return;

    group.clearLayers();

    const farmerLat = user?.latitude ?? 13.1367;
    const farmerLon = user?.longitude ?? 78.1292;

    // Farmer location circle marker
    L.circleMarker([farmerLat, farmerLon], {
      radius: 9,
      color: '#174D35',
      fillColor: '#A3C96C',
      fillOpacity: 0.9,
      weight: 3,
    })
      .bindPopup(
        `<strong>Your Selected Location</strong><br/>${
          [user?.village, user?.district, user?.state].filter(Boolean).join(', ') || 'Kolar, Karnataka'
        }`
      )
      .addTo(group);

    const bounds: Array<[number, number]> = [[farmerLat, farmerLon]];

    if (layer === 'markets') {
      markets.forEach((m) => {
        if (m.latitude && m.longitude) {
          bounds.push([m.latitude, m.longitude]);
          const marker = L.circleMarker([m.latitude, m.longitude], {
            radius: 7,
            color: '#174D35',
            fillColor: '#174D35',
            fillOpacity: 0.85,
            weight: 2,
          }).addTo(group);
          marker.bindPopup(`<strong>${m.name}</strong><br/>${m.district}, ${m.state} (${m.apmc_code})`);
          marker.on('click', () => {
            setSelectedInfo({
              title: m.name,
              subtitle: `${m.district}, ${m.state} · ${m.apmc_code}`,
              detail: `Official APMC Market yard (${m.latitude.toFixed(4)}, ${m.longitude.toFixed(4)}).`,
              targetPage: 'mandi',
            });
          });
        }
      });
    } else if (layer === 'equipment') {
      equipment.forEach((eq) => {
        if (eq.latitude && eq.longitude) {
          bounds.push([eq.latitude, eq.longitude]);
          const marker = L.circleMarker([eq.latitude, eq.longitude], {
            radius: 8,
            color: '#2F855A',
            fillColor: '#2F855A',
            fillOpacity: 0.85,
            weight: 2,
          }).addTo(group);
          marker.bindPopup(
            `<strong>${eq.title}</strong><br/>₹${eq.rental_price}/${eq.pricing_unit}<br/>${eq.village}, ${eq.district}`
          );
          marker.on('click', () => {
            setSelectedInfo({
              title: eq.title,
              subtitle: `${eq.category} · ${eq.village}, ${eq.district}`,
              detail: `₹${eq.rental_price}/${eq.pricing_unit} · Status: ${eq.availability}`,
              targetPage: 'equipment',
            });
          });
        }
      });
    } else {
      storage.forEach((st) => {
        if (st.latitude && st.longitude) {
          bounds.push([st.latitude, st.longitude]);
          const marker = L.circleMarker([st.latitude, st.longitude], {
            radius: 8,
            color: '#E5A33B',
            fillColor: '#E5A33B',
            fillOpacity: 0.9,
            weight: 2,
          }).addTo(group);
          marker.bindPopup(
            `<strong>${st.title}</strong><br/>₹${st.rental_price}/${st.pricing_unit}<br/>Capacity: ${st.capacity_quintals} qtl`
          );
          marker.on('click', () => {
            setSelectedInfo({
              title: st.title,
              subtitle: `${st.category} · ${st.village}, ${st.district}`,
              detail: `₹${st.rental_price}/${st.pricing_unit} · Capacity: ${st.capacity_quintals} quintals`,
              targetPage: 'storage',
            });
          });
        }
      });
    }

    if (bounds.length > 1) {
      map.invalidateSize({ animate: false });
      map.fitBounds(bounds, { padding: [35, 35], maxZoom: 11, animate: false });
    }
  }, [layer, markets, equipment, storage, user?.latitude, user?.longitude]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="inline-flex rounded-lg border border-[#DCE5DA] bg-white p-1">
          <button
            type="button"
            onClick={() => setLayer('markets')}
            className={`rounded-md px-4 py-2 text-xs font-semibold cursor-pointer ${
              layer === 'markets' ? 'bg-[#174D35] text-white' : 'text-[#4A5A50]'
            }`}
          >
            Market Map ({markets.length})
          </button>
          <button
            type="button"
            onClick={() => setLayer('equipment')}
            className={`rounded-md px-4 py-2 text-xs font-semibold cursor-pointer ${
              layer === 'equipment' ? 'bg-[#174D35] text-white' : 'text-[#4A5A50]'
            }`}
          >
            Equipment Map ({equipment.length})
          </button>
          <button
            type="button"
            onClick={() => setLayer('storage')}
            className={`rounded-md px-4 py-2 text-xs font-semibold cursor-pointer ${
              layer === 'storage' ? 'bg-[#174D35] text-white' : 'text-[#4A5A50]'
            }`}
          >
            Storage Map ({storage.length})
          </button>
        </div>

        <p className="text-xs text-[#718076] flex items-center gap-1.5">
          <MapPin className="w-3.5 h-3.5 text-[#2F855A]" />
          <span>OpenStreetMap · Verified APMC & Listing Coordinates</span>
        </p>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="lg:col-span-9 overflow-hidden rounded-xl border border-[#DCE5DA] bg-white">
          <div ref={mapContainerRef} className="h-[460px] w-full" />
        </div>

        <div className="lg:col-span-3 rounded-xl border border-[#E2E8E1] bg-white p-5 space-y-4">
          <h3 className="font-display text-base font-semibold text-[#202D25]">Selected Marker</h3>
          {selectedInfo ? (
            <div className="space-y-3">
              <div>
                <p className="font-semibold text-[#174D35]">{selectedInfo.title}</p>
                <p className="text-xs text-[#718076]">{selectedInfo.subtitle}</p>
              </div>
              <p className="text-xs text-[#4A5A50] leading-relaxed">{selectedInfo.detail}</p>
              <button
                type="button"
                onClick={() => onNavigate(selectedItemTarget(selectedInfo.targetPage))}
                className="w-full rounded-lg bg-[#174D35] py-2 text-xs font-semibold text-white cursor-pointer"
              >
                Open Details Page
              </button>
            </div>
          ) : (
            <p className="text-xs text-[#718076] leading-relaxed">
              Click any marker on the map to inspect its name, coordinates, price, and jump to its module. The green
              highlighted dot marks your farm location.
            </p>
          )}
        </div>
      </div>
    </div>
  );
};

function selectedItemTarget(p: AppPage): AppPage {
  return p;
}
