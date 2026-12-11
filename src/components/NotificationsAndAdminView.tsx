import React, { useEffect, useState } from 'react';
import { Bell, CheckCheck, Shield, Trash2 } from 'lucide-react';
import { apiFetch } from '../lib/api';
import type { AppPage, NotificationRecord, User } from '../types';

function parseSafeDate(raw: string | null | undefined): Date | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  const normalized =
    /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(trimmed)
      ? trimmed.replace(' ', 'T') + 'Z'
      : trimmed;
  const parsed = new Date(normalized);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export const NotificationsView: React.FC<{
  user: User | null;
  onNavigate: (page: AppPage) => void;
  onCountChange?: (unread: number) => void;
}> = ({ user, onNavigate, onCountChange }) => {
  const [items, setItems] = useState<NotificationRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [notifError, setNotifError] = useState('');

  const load = async () => {
    if (!user) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setNotifError('');
    try {
      const res = await apiFetch<{ notifications: NotificationRecord[] }>('/api/notifications');
      setItems(res.notifications);
      onCountChange?.(res.notifications.filter((n) => !n.is_read).length);
    } catch (err: any) {
      setNotifError(err?.message || 'Unable to load notifications.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [user?.id]);

  if (!user) {
    return (
      <div className="rounded-xl border border-[#E2E8E1] bg-white p-8 text-center space-y-3">
        <Bell className="mx-auto w-7 h-7 text-[#174D35]" />
        <p className="text-sm font-semibold text-[#202D25]">Sign in to manage your farm alerts and booking notifications</p>
        <button
          type="button"
          onClick={() => onNavigate('login')}
          className="rounded-lg bg-[#174D35] px-4 py-2 text-xs font-semibold text-white cursor-pointer"
        >
          Sign In
        </button>
      </div>
    );
  }

  const markRead = async (id: number) => {
    setNotifError('');
    try {
      await apiFetch(`/api/notifications/${id}/read`, { method: 'PATCH' });
      load();
    } catch (err: any) {
      setNotifError(err?.message || 'Unable to mark notification as read.');
    }
  };

  const dismiss = async (id: number) => {
    setNotifError('');
    try {
      await apiFetch(`/api/notifications/${id}/dismiss`, { method: 'PATCH' });
      load();
    } catch (err: any) {
      setNotifError(err?.message || 'Unable to dismiss notification.');
    }
  };

  const markAllRead = async () => {
    setNotifError('');
    try {
      await apiFetch('/api/notifications/mark-all-read', { method: 'POST' });
      load();
    } catch (err: any) {
      setNotifError(err?.message || 'Unable to mark notifications as read.');
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-bold text-[#174D35]">Alerts & Notification Center</h2>
          <p className="text-xs text-[#718076]">
            In-app weather alerts, harvest reminders, and equipment booking updates.
          </p>
        </div>
        {items.some((i) => !i.is_read) && (
          <button
            type="button"
            onClick={markAllRead}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#CBD6CA] bg-white px-3.5 py-2 text-xs font-semibold text-[#174D35] cursor-pointer"
          >
            <CheckCheck className="w-3.5 h-3.5" />
            <span>Mark All Read</span>
          </button>
        )}
      </div>

      {notifError && (
        <div className="rounded-lg border border-[#D9534F]/30 bg-[#D9534F]/10 px-4 py-2.5 text-xs font-medium text-[#B33935]">
          {notifError}
        </div>
      )}

      {loading ? (
        <p className="text-sm text-[#718076]">Loading notifications...</p>
      ) : items.length === 0 ? (
        <div className="rounded-xl border border-[#E2E8E1] bg-white p-8 text-center text-sm text-[#718076]">
          No active alerts or notifications.
        </div>
      ) : (
        <div className="space-y-3">
          {items.map((n) => (
            <div
              key={n.id}
              className={`rounded-xl border p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 ${
                n.is_read ? 'border-[#E2E8E1] bg-white' : 'border-[#2F855A]/40 bg-[#F7F9F4]'
              }`}
            >
              <div>
                <p className="text-xs text-[#718076]">
                  {n.category.toUpperCase()} · {n.is_read ? 'Read' : 'Unread'} ·{' '}
                  <span className="font-mono-num">
                    {parseSafeDate(n.created_at)?.toLocaleString() || n.created_at}
                  </span>
                </p>
                <p className="mt-0.5 text-sm font-semibold text-[#202D25]">{n.title}</p>
                <p className="mt-1 text-xs text-[#4A5A50]">{n.message}</p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => onNavigate((n.target_page as AppPage) || 'dashboard')}
                  className="rounded-lg bg-[#174D35] px-3 py-1.5 text-xs font-semibold text-white cursor-pointer"
                >
                  Open
                </button>
                {!n.is_read && (
                  <button
                    type="button"
                    onClick={() => markRead(n.id)}
                    className="rounded-lg border border-[#CBD6CA] px-2.5 py-1.5 text-xs font-medium cursor-pointer"
                  >
                    Mark Read
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => dismiss(n.id)}
                  className="p-1.5 text-[#718076] hover:text-[#D9534F] cursor-pointer"
                  title="Dismiss"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export const AdminDashboardView: React.FC<{
  user: User | null;
  onUserUpdated: (user: User) => void;
  onNavigate: (page: AppPage) => void;
}> = ({ user, onUserUpdated, onNavigate }) => {
  const [accessStatus, setAccessStatus] = useState<{
    hasAdmin: boolean;
    isCurrentUserAdmin: boolean;
    canClaimFirstAdmin: boolean;
    usingEnvPasscode?: boolean;
  } | null>(null);
  const [statusLoading, setStatusLoading] = useState(true);
  const [passcode, setPasscode] = useState('');
  const [claimError, setClaimError] = useState('');
  const [submittingClaim, setSubmittingClaim] = useState(false);
  const [overview, setOverview] = useState<any>(null);
  const [adminError, setAdminError] = useState('');

  // Add crop form
  const [newCropName, setNewCropName] = useState('');
  const [newCropCategory, setNewCropCategory] = useState('Vegetable');
  const [newCropPerish, setNewCropPerish] = useState<'high' | 'medium' | 'low'>('medium');

  const loadAdmin = async () => {
    setStatusLoading(true);
    try {
      const status = await apiFetch<any>('/api/admin/access-status');
      setAccessStatus(status);
      if (status.isCurrentUserAdmin) {
        const ov = await apiFetch('/api/admin/overview');
        setOverview(ov);
      }
    } catch (err: any) {
      setClaimError(err?.message || 'Unable to verify administrator status.');
    } finally {
      setStatusLoading(false);
    }
  };

  useEffect(() => {
    loadAdmin();
  }, [user?.id, user?.role]);

  if (!user) {
    return (
      <div className="rounded-xl border border-[#E2E8E1] bg-white p-8 text-center space-y-3">
        <Shield className="mx-auto w-8 h-8 text-[#174D35]" />
        <p className="text-sm font-semibold text-[#202D25]">Administrator Sign In Required</p>
        <button
          type="button"
          onClick={() => onNavigate('login')}
          className="rounded-lg bg-[#174D35] px-5 py-2 text-xs font-semibold text-white cursor-pointer"
        >
          Sign In
        </button>
      </div>
    );
  }

  if (statusLoading && !accessStatus) {
    return <p className="text-sm text-[#718076]">Checking administrator verification status...</p>;
  }

  if (!accessStatus?.isCurrentUserAdmin) {
    const handleClaim = async (e: React.FormEvent) => {
      e.preventDefault();
      setClaimError('');
      setSubmittingClaim(true);
      try {
        const res = await apiFetch<{ user: User }>('/api/admin/claim', {
          method: 'POST',
          body: JSON.stringify({ passcode }),
        });
        onUserUpdated(res.user);
        setPasscode('');
        await loadAdmin();
      } catch (err: any) {
        setClaimError(err?.message || 'Unable to verify administrator passcode.');
      } finally {
        setSubmittingClaim(false);
      }
    };

    return (
      <div className="max-w-md rounded-xl border border-[#DCE5DA] bg-white p-6 space-y-4">
        <div className="flex items-center gap-2 text-[#174D35]">
          <Shield className="w-5 h-5" />
          <h2 className="font-display text-lg font-bold">
            {accessStatus?.canClaimFirstAdmin ? 'First-Run Admin Setup' : 'Administrator Verification'}
          </h2>
        </div>
        <p className="text-xs leading-relaxed text-[#4A5A50]">
          {accessStatus?.canClaimFirstAdmin
            ? 'No administrator has been configured yet. Enter a new administrator passcode (minimum 6 characters) to claim the protected Admin Panel for this account.'
            : accessStatus?.usingEnvPasscode
            ? 'Enter the ADMIN_PASSCODE configured in your server environment secrets to unlock administrative controls.'
            : 'Enter the administrator passcode set during initial setup to unlock administrative controls.'}
        </p>
        {claimError && (
          <div className="rounded-lg bg-[#D9534F]/10 px-3 py-2 text-xs text-[#B33935]">
            {claimError}
          </div>
        )}
        <form onSubmit={handleClaim} className="space-y-3">
          <input
            type="password"
            required
            minLength={6}
            value={passcode}
            onChange={(e) => setPasscode(e.target.value)}
            placeholder="Administrator passcode (6+ characters)"
            className="w-full rounded-lg border border-[#CBD6CA] px-3 py-2 text-sm"
          />
          <button
            type="submit"
            disabled={submittingClaim}
            className="w-full rounded-lg bg-[#174D35] py-2.5 text-xs font-semibold text-white disabled:opacity-50 cursor-pointer"
          >
            {submittingClaim
              ? 'Verifying...'
              : accessStatus?.canClaimFirstAdmin
              ? 'Claim Admin Access'
              : 'Verify Admin Passcode'}
          </button>
        </form>
      </div>
    );
  }

  const toggleModerate = async (type: 'equipment' | 'storage', id: number, current: number) => {
    setAdminError('');
    try {
      await apiFetch(`/api/admin/listings/${type}/${id}/moderate`, {
        method: 'PATCH',
        body: JSON.stringify({ is_moderated: current === 0 }),
      });
      loadAdmin();
    } catch (err: any) {
      setAdminError(err?.message || 'Unable to moderate listing.');
    }
  };

  const handleAddCropCatalog = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCropName.trim()) return;
    setAdminError('');
    try {
      await apiFetch('/api/admin/crops', {
        method: 'POST',
        body: JSON.stringify({
          name: newCropName,
          category: newCropCategory,
          perishability: newCropPerish,
        }),
      });
      setNewCropName('');
      loadAdmin();
    } catch (err: any) {
      setAdminError(err?.message || 'Unable to update crop catalog.');
    }
  };

  if (!overview) {
    return <p className="text-sm text-[#718076]">Loading administration console...</p>;
  }

  return (
    <div className="space-y-6">
      {adminError && (
        <div className="rounded-lg border border-[#D9534F]/30 bg-[#D9534F]/10 px-4 py-2.5 text-xs font-medium text-[#B33935]">
          {adminError}
        </div>
      )}
      {/* KPI Strip */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
        <div className="rounded-xl border border-[#E2E8E1] bg-white p-4">
          <p className="text-xs text-[#718076]">Registered Farmers</p>
          <p className="mt-1 font-mono-num text-2xl font-bold text-[#174D35]">{overview.stats.usersCount}</p>
        </div>
        <div className="rounded-xl border border-[#E2E8E1] bg-white p-4">
          <p className="text-xs text-[#718076]">Equipment Listings</p>
          <p className="mt-1 font-mono-num text-2xl font-bold text-[#202D25]">{overview.stats.equipCount}</p>
        </div>
        <div className="rounded-xl border border-[#E2E8E1] bg-white p-4">
          <p className="text-xs text-[#718076]">Storage Listings</p>
          <p className="mt-1 font-mono-num text-2xl font-bold text-[#202D25]">{overview.stats.storageCount}</p>
        </div>
        <div className="rounded-xl border border-[#E2E8E1] bg-white p-4">
          <p className="text-xs text-[#718076]">Total Bookings</p>
          <p className="mt-1 font-mono-num text-2xl font-bold text-[#202D25]">{overview.stats.bookingsCount}</p>
        </div>
        <div className="rounded-xl border border-[#E2E8E1] bg-white p-4">
          <p className="text-xs text-[#718076]">AI Advisor Queries</p>
          <p className="mt-1 font-mono-num text-2xl font-bold text-[#2F855A]">{overview.stats.advisorCalls}</p>
        </div>
      </div>

      {/* Data Freshness & External API Health */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-[#E2E8E1] bg-white p-5 space-y-3">
          <h3 className="font-display text-base font-semibold text-[#202D25]">
            External API Health & Data Freshness
          </h3>
          <div className="space-y-2 text-xs text-[#4A5A50]">
            <p>
              Gemini AI Integration:{' '}
              <strong>{overview.freshness.geminiConfigured ? 'Configured (gemini-4-hydrogen)' : 'Rule-Based Fallback Mode'}</strong>
            </p>
            <p>
              data.gov.in Agmarknet Feed:{' '}
              <strong>{overview.freshness.dataGovConfigured ? 'Live Key Active' : 'Reference Snapshot Mode'}</strong>
            </p>
            <p className="font-mono-num">Last Mandi Sync: {overview.freshness.lastMandiFetch || 'N/A'}</p>
            <p className="font-mono-num">Last Weather Fetch: {overview.freshness.lastWeatherFetch || 'N/A'}</p>
          </div>
          <div className="max-h-48 overflow-y-auto border-t border-[#EEF2EC] pt-3">
            <p className="text-xs font-semibold text-[#718076] mb-2">Recent External API Logs</p>
            {overview.apiLogs.map((log: any) => (
              <div key={log.id} className="flex justify-between py-1 text-[11px] font-mono-num border-b border-[#F5F7F4]">
                <span>
                  {log.service} ({log.status_code})
                </span>
                <span>{log.latency_ms} ms</span>
              </div>
            ))}
          </div>
        </div>

        {/* Add Crop Category */}
        <div className="rounded-xl border border-[#E2E8E1] bg-white p-5 space-y-4">
          <h3 className="font-display text-base font-semibold text-[#202D25]">Manage Crop Catalog</h3>
          <form onSubmit={handleAddCropCatalog} className="space-y-3">
            <input
              type="text"
              required
              value={newCropName}
              onChange={(e) => setNewCropName(e.target.value)}
              placeholder="New Crop Name (e.g., Banana)"
              className="w-full rounded-lg border border-[#CBD6CA] px-3 py-2 text-sm"
            />
            <div className="grid grid-cols-2 gap-3">
              <input
                type="text"
                value={newCropCategory}
                onChange={(e) => setNewCropCategory(e.target.value)}
                placeholder="Category"
                className="rounded-lg border border-[#CBD6CA] px-3 py-2 text-sm"
              />
              <select
                value={newCropPerish}
                onChange={(e) => setNewCropPerish(e.target.value as any)}
                className="rounded-lg border border-[#CBD6CA] bg-white px-3 py-2 text-sm"
              >
                <option value="high">High Perishability</option>
                <option value="medium">Medium Perishability</option>
                <option value="low">Low Perishability</option>
              </select>
            </div>
            <button
              type="submit"
              className="rounded-lg bg-[#174D35] px-4 py-2 text-xs font-semibold text-white cursor-pointer"
            >
              Add / Update Crop Category
            </button>
          </form>
        </div>
      </div>

      {/* Listing Moderation & Users */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-[#E2E8E1] bg-white p-5 space-y-3">
          <h3 className="font-display text-base font-semibold text-[#202D25]">Moderate Marketplace Listings</h3>
          <div className="divide-y divide-[#EEF2EC] max-h-64 overflow-y-auto">
            {overview.listings.equipment.map((eq: any) => (
              <div key={`eq-${eq.id}`} className="py-2.5 flex items-center justify-between text-xs">
                <div>
                  <p className="font-semibold text-[#202D25]">{eq.title}</p>
                  <p className="text-[#718076]">
                    Equipment · Owner: {eq.owner_name} · {eq.is_moderated ? 'Hidden' : 'Visible'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => toggleModerate('equipment', eq.id, eq.is_moderated)}
                  className="rounded-lg border border-[#CBD6CA] px-2.5 py-1 font-medium cursor-pointer"
                >
                  {eq.is_moderated ? 'Restore' : 'Hide'}
                </button>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-xl border border-[#E2E8E1] bg-white p-5 space-y-3">
          <h3 className="font-display text-base font-semibold text-[#202D25]">Registered Users</h3>
          <div className="divide-y divide-[#EEF2EC] max-h-64 overflow-y-auto">
            {overview.recentUsers.map((u: any) => (
              <div key={u.id} className="py-2.5 flex items-center justify-between text-xs">
                <div>
                  <p className="font-semibold text-[#202D25]">{u.full_name}</p>
                  <p className="text-[#718076]">
                    {u.contact} · {u.district}, {u.state}
                  </p>
                </div>
                <span className="font-mono-num uppercase text-[#174D35]">{u.role}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
