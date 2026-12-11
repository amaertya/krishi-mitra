import React, { useEffect, useState } from 'react';
import { CalendarCheck, MapPin, Phone, Plus, Trash2, Tractor, Warehouse, X } from 'lucide-react';
import { apiFetch } from '../lib/api';
import type { AppPage, BookingRecord, EquipmentListing, StorageListing, User } from '../types';

const EQUIP_CATEGORIES = [
  'All',
  'Tractors',
  'Power tillers',
  'Harvesters',
  'Sprayers',
  'Seed drills',
  'Rotavators',
  'Irrigation equipment',
  'Other agricultural equipment',
];

const STORAGE_CATEGORIES = ['All', 'Cold storage', 'Grain storage', 'Warehouse space', 'Temporary crop storage'];

interface MarketplaceViewProps {
  user: User | null;
  initialTab?: 'equipment' | 'storage' | 'bookings';
  onNavigate: (page: AppPage) => void;
}

export const MarketplaceView: React.FC<MarketplaceViewProps> = ({
  user,
  initialTab = 'equipment',
  onNavigate,
}) => {
  const [tab, setTab] = useState<'equipment' | 'storage' | 'bookings' | 'create'>(initialTab);
  const [equipment, setEquipment] = useState<EquipmentListing[]>([]);
  const [storage, setStorage] = useState<StorageListing[]>([]);
  const [bookings, setBookings] = useState<BookingRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [marketError, setMarketError] = useState('');

  // Filters
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [districtFilter, setDistrictFilter] = useState('');
  const [maxPriceFilter, setMaxPriceFilter] = useState('');
  const [availFilter, setAvailFilter] = useState('All');

  // Detail & Booking modal
  const [selectedItem, setSelectedItem] = useState<{
    type: 'equipment' | 'storage';
    data: EquipmentListing | StorageListing;
  } | null>(null);
  const [bookStart, setBookStart] = useState(new Date().toISOString().slice(0, 10));
  const [bookEnd, setBookEnd] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    return d.toISOString().slice(0, 10);
  });
  const [bookUnits, setBookUnits] = useState(4);
  const [bookNotes, setBookNotes] = useState('');
  const [bookFeedback, setBookFeedback] = useState('');

  // Create listing state
  const [createType, setCreateType] = useState<'equipment' | 'storage'>('equipment');
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('Tractors');
  const [description, setDescription] = useState('');
  const [price, setPrice] = useState('650');
  const [unit, setUnit] = useState('hour');
  const [capacity, setCapacity] = useState('250');
  const [village, setVillage] = useState(user?.village || '');
  const [district, setDistrict] = useState(user?.district || 'Kolar');
  const [contactInfo, setContactInfo] = useState(user?.contact || '');
  const [imageDataUrl, setImageDataUrl] = useState('');
  const [createError, setCreateError] = useState('');

  useEffect(() => {
    setTab(initialTab);
    setCategoryFilter('All');
  }, [initialTab]);

  const loadMarketplace = async (overrideCategory?: string) => {
    setLoading(true);
    setMarketError('');
    try {
      const effectiveCategory = overrideCategory !== undefined ? overrideCategory : categoryFilter;
      const qs = new URLSearchParams();
      if (effectiveCategory !== 'All') qs.set('category', effectiveCategory);
      if (districtFilter) qs.set('district', districtFilter);
      if (maxPriceFilter) qs.set('maxPrice', maxPriceFilter);
      if (availFilter !== 'All') qs.set('availability', availFilter);
      if (user?.latitude != null && user?.longitude != null) {
        qs.set('lat', String(user.latitude));
        qs.set('lon', String(user.longitude));
      }

      const [eq, st] = await Promise.all([
        apiFetch<{ listings: EquipmentListing[] }>(`/api/equipment?${qs.toString()}`),
        apiFetch<{ listings: StorageListing[] }>(`/api/storage?${qs.toString()}`),
      ]);
      setEquipment(eq.listings);
      setStorage(st.listings);

      if (user) {
        const bk = await apiFetch<{ bookings: BookingRecord[] }>('/api/bookings');
        setBookings(bk.bookings);
      }
    } catch (err: any) {
      setMarketError(err?.message || 'Unable to load marketplace listings right now.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadMarketplace();
  }, [user?.id, user?.latitude, user?.longitude, tab]);

  const handleImageFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      setCreateError('Image must be smaller than 2 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => setImageDataUrl(String(reader.result || ''));
    reader.readAsDataURL(file);
  };

  const handleCreateListing = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreateError('');
    try {
      const endpoint = createType === 'equipment' ? '/api/equipment' : '/api/storage';
      await apiFetch(endpoint, {
        method: 'POST',
        body: JSON.stringify({
          title,
          category,
          description,
          image_url: imageDataUrl,
          rental_price: Number(price),
          pricing_unit: unit,
          capacity_quintals: createType === 'storage' ? Number(capacity) : undefined,
          village,
          district,
          state: user?.state || 'Karnataka',
          owner_contact: contactInfo,
        }),
      });
      setTitle('');
      setDescription('');
      setImageDataUrl('');
      setTab(createType);
      await loadMarketplace();
    } catch (err: any) {
      setCreateError(err.message);
    }
  };

  const handleBookingSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedItem || !user) return;
    setBookFeedback('');
    try {
      await apiFetch('/api/bookings', {
        method: 'POST',
        body: JSON.stringify({
          listing_type: selectedItem.type,
          listing_id: selectedItem.data.id,
          start_date: bookStart,
          end_date: bookEnd,
          duration_units: bookUnits,
          notes: bookNotes,
        }),
      });
      setBookFeedback('Booking request submitted (Pending owner approval). Check Bookings tab for updates.');
      await loadMarketplace();
    } catch (err: any) {
      setBookFeedback(err.message);
    }
  };

  const handleBookingStatus = async (bookingId: number, status: 'accepted' | 'rejected' | 'cancelled' | 'completed') => {
    setMarketError('');
    try {
      await apiFetch(`/api/bookings/${bookingId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      await loadMarketplace();
    } catch (err: any) {
      setMarketError(err?.message || 'Failed to update booking status.');
    }
  };

  const handleDeleteListing = async (type: 'equipment' | 'storage', id: number) => {
    setMarketError('');
    try {
      await apiFetch(`/api/${type}/${id}`, { method: 'DELETE' });
      setSelectedItem(null);
      await loadMarketplace();
    } catch (err: any) {
      setMarketError(err?.message || 'Failed to delete listing.');
    }
  };

  const handleToggleAvailability = async (item: EquipmentListing) => {
    setMarketError('');
    try {
      const next = item.availability === 'available' ? 'unavailable' : 'available';
      await apiFetch(`/api/equipment/${item.id}`, {
        method: 'PUT',
        body: JSON.stringify({ availability: next }),
      });
      await loadMarketplace();
    } catch (err: any) {
      setMarketError(err?.message || 'Failed to update listing availability.');
    }
  };

  return (
    <div className="space-y-6">
      {marketError && (
        <div className="rounded-lg border border-[#D9534F]/30 bg-[#D9534F]/10 px-4 py-2.5 text-xs font-medium text-[#B33935]">
          {marketError}
        </div>
      )}

      {/* Navigation & Create CTA */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="inline-flex max-w-full overflow-x-auto rounded-lg border border-[#DCE5DA] bg-white p-1">
          <button
            type="button"
            onClick={() => {
              setTab('equipment');
              setCategoryFilter('All');
            }}
            className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-2 text-xs font-semibold cursor-pointer ${
              tab === 'equipment' ? 'bg-[#174D35] text-white' : 'text-[#4A5A50]'
            }`}
          >
            <Tractor className="w-3.5 h-3.5" />
            <span>Equipment Rental</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('storage');
              setCategoryFilter('All');
            }}
            className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-2 text-xs font-semibold cursor-pointer ${
              tab === 'storage' ? 'bg-[#174D35] text-white' : 'text-[#4A5A50]'
            }`}
          >
            <Warehouse className="w-3.5 h-3.5" />
            <span>Storage Facilities</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('bookings')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-2 text-xs font-semibold cursor-pointer ${
              tab === 'bookings' ? 'bg-[#174D35] text-white' : 'text-[#4A5A50]'
            }`}
          >
            <CalendarCheck className="w-3.5 h-3.5" />
            <span>My Bookings ({bookings.length})</span>
          </button>
        </div>

        <button
          type="button"
          onClick={() => (user ? setTab('create') : onNavigate('login'))}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#174D35] px-4 py-2 text-xs font-semibold text-white hover:bg-[#123D2A] cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>{user ? 'Publish Listing' : 'Sign In to Publish'}</span>
        </button>
      </div>

      {/* Filters for Equipment & Storage */}
      {(tab === 'equipment' || tab === 'storage') && (
        <div className="rounded-xl border border-[#E2E8E1] bg-white p-4 space-y-3">
          <div className="flex flex-wrap gap-2">
            {(tab === 'equipment' ? EQUIP_CATEGORIES : STORAGE_CATEGORIES).map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => {
                  setCategoryFilter(cat);
                  loadMarketplace(cat);
                }}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium cursor-pointer ${
                  categoryFilter === cat
                    ? 'bg-[#174D35] text-white'
                    : 'border border-[#DCE5DA] bg-[#F7F9F4] text-[#202D25]'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              loadMarketplace();
            }}
            className="grid grid-cols-1 gap-3 sm:grid-cols-4"
          >
            <input
              type="text"
              placeholder="Village or District"
              value={districtFilter}
              onChange={(e) => setDistrictFilter(e.target.value)}
              className="rounded-lg border border-[#CBD6CA] px-3 py-2 text-sm"
            />
            <input
              type="number"
              placeholder="Max Price (₹)"
              value={maxPriceFilter}
              onChange={(e) => setMaxPriceFilter(e.target.value)}
              className="rounded-lg border border-[#CBD6CA] px-3 py-2 text-sm font-mono-num"
            />
            <select
              value={availFilter}
              onChange={(e) => setAvailFilter(e.target.value)}
              className="rounded-lg border border-[#CBD6CA] bg-white px-3 py-2 text-sm"
            >
              <option value="All">All Availability</option>
              <option value="available">Available Only</option>
            </select>
            <button
              type="submit"
              className="rounded-lg bg-[#2F855A] px-4 py-2 text-sm font-semibold text-white hover:bg-[#256D49] cursor-pointer"
            >
              Apply Filters
            </button>
          </form>
        </div>
      )}

      {/* Equipment Grid */}
      {tab === 'equipment' && (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
          {loading ? (
            <p className="text-sm text-[#718076]">Loading equipment listings...</p>
          ) : equipment.length === 0 ? (
            <div className="col-span-full rounded-xl border border-[#E2E8E1] bg-white p-8 text-center text-sm text-[#718076]">
              No equipment listings match your filters.
            </div>
          ) : (
            equipment.map((item) => (
              <div key={item.id} className="overflow-hidden rounded-xl border border-[#E2E8E1] bg-white flex flex-col">
                <div className="aspect-[4/3] w-full bg-[#EFF4ED] overflow-hidden">
                  <img
                    src={item.image_url || '/src/assets/images/equip_tractor_field_1796970375207.jpg'}
                    alt={item.title}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                </div>
                <div className="flex flex-1 flex-col justify-between p-5">
                  <div>
                    <p className="text-xs text-[#718076]">
                      {item.category} · {item.availability === 'available' ? 'Available' : item.availability}
                    </p>
                    <h3 className="mt-1 font-display text-base font-bold text-[#202D25]">{item.title}</h3>
                    <p className="mt-1.5 text-xs leading-relaxed text-[#4A5A50] line-clamp-2">{item.description}</p>
                    <p className="mt-3 text-xs text-[#718076] flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5 text-[#2F855A]" />
                      <span>
                        {item.village}, {item.district}
                        {item.distanceKm != null ? ` · ~${item.distanceKm} km away` : ''}
                      </span>
                    </p>
                  </div>

                  <div className="mt-4 flex items-center justify-between border-t border-[#EEF2EC] pt-3">
                    <p className="font-mono-num text-base font-bold text-[#174D35]">
                      ₹{item.rental_price.toLocaleString('en-IN')}/{item.pricing_unit}
                    </p>
                    <div className="flex items-center gap-2">
                      {user && user.id === item.owner_id && (
                        <button
                          type="button"
                          onClick={() => handleToggleAvailability(item)}
                          className="rounded-lg border border-[#CBD6CA] px-2.5 py-1.5 text-[11px] font-medium cursor-pointer"
                        >
                          {item.availability === 'available' ? 'Mark Unavailable' : 'Set Available'}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedItem({ type: 'equipment', data: item });
                          setBookFeedback('');
                        }}
                        className="rounded-lg bg-[#174D35] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#123D2A] cursor-pointer"
                      >
                        View & Book
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* Storage Grid */}
      {tab === 'storage' && (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
          {storage.length === 0 ? (
            <div className="col-span-full rounded-xl border border-[#E2E8E1] bg-white p-8 text-center text-sm text-[#718076]">
              No storage listings match your filters.
            </div>
          ) : (
            storage.map((item) => (
              <div key={item.id} className="overflow-hidden rounded-xl border border-[#E2E8E1] bg-white flex flex-col">
                <div className="aspect-[4/3] w-full bg-[#EFF4ED] overflow-hidden">
                  <img
                    src={item.image_url || '/src/assets/images/storage_cold_warehouse_1796970376953.jpg'}
                    alt={item.title}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                </div>
                <div className="flex flex-1 flex-col justify-between p-5">
                  <div>
                    <p className="text-xs text-[#718076]">
                      {item.category} · Capacity {item.capacity_quintals} qtl · {item.availability}
                    </p>
                    <h3 className="mt-1 font-display text-base font-bold text-[#202D25]">{item.title}</h3>
                    <p className="mt-1.5 text-xs leading-relaxed text-[#4A5A50] line-clamp-2">{item.description}</p>
                    <p className="mt-3 text-xs text-[#718076] flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5 text-[#2F855A]" />
                      <span>
                        {item.village}, {item.district}
                        {item.distanceKm != null ? ` · ~${item.distanceKm} km away` : ''}
                      </span>
                    </p>
                  </div>

                  <div className="mt-4 flex items-center justify-between border-t border-[#EEF2EC] pt-3">
                    <p className="font-mono-num text-base font-bold text-[#174D35]">
                      ₹{item.rental_price.toLocaleString('en-IN')}/{item.pricing_unit}
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedItem({ type: 'storage', data: item });
                        setBookFeedback('');
                      }}
                      className="rounded-lg bg-[#174D35] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#123D2A] cursor-pointer"
                    >
                      View & Reserve
                    </button>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* Create Equipment / Storage Listing */}
      {tab === 'create' && user && (
        <form onSubmit={handleCreateListing} className="rounded-xl border border-[#E2E8E1] bg-white p-6 space-y-4">
          <div className="flex items-center justify-between border-b border-[#EEF2EC] pb-3">
            <h3 className="font-display text-lg font-semibold text-[#174D35]">Publish Rental Listing</h3>
            <div className="inline-flex rounded-lg border border-[#CBD6CA] p-0.5 text-xs">
              <button
                type="button"
                onClick={() => {
                  setCreateType('equipment');
                  setCategory('Tractors');
                  setUnit('hour');
                }}
                className={`rounded-md px-3 py-1.5 font-semibold cursor-pointer ${
                  createType === 'equipment' ? 'bg-[#174D35] text-white' : 'text-[#4A5A50]'
                }`}
              >
                Equipment
              </button>
              <button
                type="button"
                onClick={() => {
                  setCreateType('storage');
                  setCategory('Cold storage');
                  setUnit('quintal/month');
                }}
                className={`rounded-md px-3 py-1.5 font-semibold cursor-pointer ${
                  createType === 'storage' ? 'bg-[#174D35] text-white' : 'text-[#4A5A50]'
                }`}
              >
                Storage
              </button>
            </div>
          </div>

          {createError && <p className="text-xs font-medium text-[#D9534F]">{createError}</p>}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-[#718076]">Listing Title</label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={createType === 'equipment' ? 'e.g., John Deere 5050D Tractor' : 'e.g., Malur Cold Bay'}
                className="mt-1 w-full rounded-lg border border-[#CBD6CA] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#718076]">Category</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#CBD6CA] bg-white px-3 py-2 text-sm"
              >
                {(createType === 'equipment' ? EQUIP_CATEGORIES : STORAGE_CATEGORIES)
                  .filter((c) => c !== 'All')
                  .map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#718076]">Rental Price (₹)</label>
              <input
                type="number"
                required
                min={1}
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#CBD6CA] px-3 py-2 text-sm font-mono-num"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#718076]">Pricing Unit</label>
              <select
                value={unit}
                onChange={(e) => setUnit(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#CBD6CA] bg-white px-3 py-2 text-sm"
              >
                <option value="hour">Per Hour</option>
                <option value="day">Per Day</option>
                <option value="acre">Per Acre</option>
                <option value="quintal/month">Per Quintal / Month</option>
              </select>
            </div>
            {createType === 'storage' && (
              <div>
                <label className="block text-xs font-medium text-[#718076]">Capacity (Quintals)</label>
                <input
                  type="number"
                  min={10}
                  value={capacity}
                  onChange={(e) => setCapacity(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#CBD6CA] px-3 py-2 text-sm font-mono-num"
                />
              </div>
            )}
            <div>
              <label className="block text-xs font-medium text-[#718076]">Village</label>
              <input
                type="text"
                required
                value={village}
                onChange={(e) => setVillage(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#CBD6CA] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#718076]">District</label>
              <input
                type="text"
                required
                value={district}
                onChange={(e) => setDistrict(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#CBD6CA] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#718076]">Owner Contact</label>
              <input
                type="text"
                required
                value={contactInfo}
                onChange={(e) => setContactInfo(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#CBD6CA] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#718076]">Photo (JPEG/PNG/WebP ≤ 2MB)</label>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handleImageFile}
                className="mt-1 w-full text-xs text-[#4A5A50]"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#718076]">Description & Terms</label>
            <textarea
              required
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Include equipment specs, operator availability, or storage temperature controls..."
              className="mt-1 w-full rounded-lg border border-[#CBD6CA] px-3 py-2 text-sm"
            />
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setTab('equipment')}
              className="rounded-lg border border-[#CBD6CA] px-4 py-2 text-xs font-semibold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-lg bg-[#174D35] px-5 py-2 text-xs font-semibold text-white cursor-pointer"
            >
              Publish Listing
            </button>
          </div>
        </form>
      )}

      {/* Bookings Tab */}
      {tab === 'bookings' && (
        <div className="rounded-xl border border-[#E2E8E1] bg-white p-5 space-y-4">
          <h3 className="font-display text-base font-semibold text-[#202D25]">
            Equipment & Storage Booking Requests
          </h3>
          {!user ? (
            <p className="text-sm text-[#718076]">Sign in to view or submit booking requests.</p>
          ) : bookings.length === 0 ? (
            <p className="text-sm text-[#718076]">
              No booking requests yet. Select an equipment or storage listing to submit a request.
            </p>
          ) : (
            <div className="divide-y divide-[#EEF2EC]">
              {bookings.map((b) => {
                const isOwner = b.owner_id === user.id;
                return (
                  <div key={b.id} className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <p className="text-sm font-semibold text-[#202D25]">
                        {b.listing_title || `${b.listing_type} #${b.listing_id}`}
                      </p>
                      <p className="text-xs text-[#718076] font-mono-num">
                        {b.start_date} to {b.end_date} · {b.duration_units} unit(s) · Est. ₹
                        {b.total_estimate.toLocaleString('en-IN')}
                      </p>
                      <p className="mt-1 text-xs text-[#4A5A50]">
                        {isOwner ? `Requested by ${b.requester_name} (${b.requester_contact})` : `Owner: ${b.owner_name}`} ·
                        Status:{' '}
                        <strong
                          className={
                            b.status === 'accepted'
                              ? 'text-[#2F855A]'
                              : b.status === 'rejected' || b.status === 'cancelled'
                              ? 'text-[#D9534F]'
                              : 'text-[#B87B14]'
                          }
                        >
                          {b.status.toUpperCase()}
                        </strong>
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {isOwner && b.status === 'pending' && (
                        <>
                          <button
                            type="button"
                            onClick={() => handleBookingStatus(b.id, 'accepted')}
                            className="rounded-lg bg-[#2F855A] px-3 py-1.5 text-xs font-semibold text-white cursor-pointer"
                          >
                            Accept
                          </button>
                          <button
                            type="button"
                            onClick={() => handleBookingStatus(b.id, 'rejected')}
                            className="rounded-lg border border-[#D9534F]/40 px-3 py-1.5 text-xs font-semibold text-[#D9534F] cursor-pointer"
                          >
                            Reject
                          </button>
                        </>
                      )}
                      {isOwner && b.status === 'accepted' && (
                        <button
                          type="button"
                          onClick={() => handleBookingStatus(b.id, 'completed')}
                          className="rounded-lg bg-[#174D35] px-3 py-1.5 text-xs font-semibold text-white cursor-pointer"
                        >
                          Mark Completed
                        </button>
                      )}
                      {b.status === 'pending' && (
                        <button
                          type="button"
                          onClick={() => handleBookingStatus(b.id, 'cancelled')}
                          className="rounded-lg border border-[#CBD6CA] px-3 py-1.5 text-xs font-medium text-[#4A5A50] cursor-pointer"
                        >
                          Cancel
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Listing Detail & Booking Modal */}
      {selectedItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 overflow-y-auto">
          <div className="w-full max-w-lg rounded-2xl border border-[#DCE5DA] bg-white p-6 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs text-[#2F855A] font-medium">
                  {selectedItem.data.category} · {selectedItem.data.village}, {selectedItem.data.district}
                </p>
                <h3 className="font-display text-xl font-bold text-[#174D35]">{selectedItem.data.title}</h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedItem(null)}
                className="rounded-lg p-1.5 text-[#718076] hover:bg-[#F7F9F4] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="aspect-[16/9] overflow-hidden rounded-xl bg-[#F7F9F4]">
              <img
                src={selectedItem.data.image_url}
                alt={selectedItem.data.title}
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover"
              />
            </div>

            <p className="text-sm text-[#4A5A50]">{selectedItem.data.description}</p>
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#4A5A50] border-y border-[#EEF2EC] py-3">
              <span className="font-mono-num text-base font-bold text-[#174D35]">
                ₹{selectedItem.data.rental_price.toLocaleString('en-IN')}/{selectedItem.data.pricing_unit}
              </span>
              <span className="inline-flex items-center gap-1">
                <Phone className="w-3.5 h-3.5 text-[#2F855A]" />
                {selectedItem.data.owner_name}: {selectedItem.data.owner_contact}
              </span>
            </div>

            {user && user.id === selectedItem.data.owner_id && (
              <button
                type="button"
                onClick={() => handleDeleteListing(selectedItem.type, selectedItem.data.id)}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#D9534F] hover:underline cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Delete My Listing</span>
              </button>
            )}

            {user ? (
              <form onSubmit={handleBookingSubmit} className="space-y-3 pt-1">
                <p className="text-xs font-semibold text-[#202D25]">
                  Submit Booking Request (Requires Owner Approval)
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <div>
                    <label className="block text-[11px] text-[#718076]">Start Date</label>
                    <input
                      type="date"
                      required
                      value={bookStart}
                      onChange={(e) => setBookStart(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-[#CBD6CA] px-2.5 py-1.5 text-xs font-mono-num"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-[#718076]">End Date</label>
                    <input
                      type="date"
                      required
                      value={bookEnd}
                      onChange={(e) => setBookEnd(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-[#CBD6CA] px-2.5 py-1.5 text-xs font-mono-num"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-[#718076]">
                      Units ({selectedItem.data.pricing_unit})
                    </label>
                    <input
                      type="number"
                      min={1}
                      value={bookUnits}
                      onChange={(e) => setBookUnits(Number(e.target.value) || 1)}
                      className="mt-1 w-full rounded-lg border border-[#CBD6CA] px-2.5 py-1.5 text-xs font-mono-num"
                    />
                  </div>
                </div>
                <input
                  type="text"
                  value={bookNotes}
                  onChange={(e) => setBookNotes(e.target.value)}
                  placeholder="Optional note for owner (crop, field location)..."
                  className="w-full rounded-lg border border-[#CBD6CA] px-3 py-2 text-xs"
                />
                {bookFeedback && <p className="text-xs font-medium text-[#2F855A]">{bookFeedback}</p>}
                <button
                  type="submit"
                  className="w-full rounded-lg bg-[#174D35] py-2.5 text-sm font-semibold text-white hover:bg-[#123D2A] cursor-pointer"
                >
                  Request Booking (Est. ₹{(bookUnits * selectedItem.data.rental_price).toLocaleString('en-IN')})
                </button>
              </form>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setSelectedItem(null);
                  onNavigate('login');
                }}
                className="w-full rounded-lg bg-[#174D35] py-2.5 text-sm font-semibold text-white cursor-pointer"
              >
                Sign In to Request Booking
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
