import React, { useEffect, useState } from 'react';
import {
  Bell,
  Calculator,
  CloudRain,
  Home,
  LayoutDashboard,
  Map as MapIcon,
  Menu,
  Mic,
  Settings,
  Shield,
  Sprout,
  Store,
  Tractor,
  User as UserIcon,
  X,
} from 'lucide-react';
import { apiFetch, setMemoryToken } from './lib/api';
import { UI_STRINGS } from './i18n';
import { OfflineIndicator, PWAInstallButton } from './hooks/usePWA';
import { LandingPage } from './components/LandingPage';
import { AuthViews } from './components/AuthViews';
import { DashboardView } from './components/DashboardView';
import { AdvisorView } from './components/AdvisorView';
import { MandiView } from './components/MandiView';
import { WeatherView } from './components/WeatherView';
import { CropIntelligenceView } from './components/CropIntelligenceView';
import { MarketplaceView } from './components/MarketplaceView';
import { MapView } from './components/MapView';
import { MyFarmAndProfileView } from './components/MyFarmAndProfileView';
import { AdminDashboardView, NotificationsView } from './components/NotificationsAndAdminView';
import type { AppPage, LanguageCode, User } from './types';

export default function App() {
  const [page, setPage] = useState<AppPage>(() => {
    const hash = window.location.hash.replace('#', '') as AppPage;
    const valid: AppPage[] = [
      'landing',
      'login',
      'register',
      'dashboard',
      'advisor',
      'mandi',
      'market-compare',
      'profit-calculator',
      'weather',
      'crops',
      'harvest-planner',
      'equipment',
      'storage',
      'bookings',
      'map',
      'notifications',
      'my-farm',
      'profile',
      'admin',
    ];
    return valid.includes(hash) ? hash : 'landing';
  });

  const [user, setUser] = useState<User | null>(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [language, setLanguage] = useState<LanguageCode>('en');
  const [pendingAdvisorQ, setPendingAdvisorQ] = useState<string | null>(null);
  const [pendingConversationId, setPendingConversationId] = useState<number | null>(null);
  const [unreadNotifications, setUnreadNotifications] = useState(0);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const navigate = (next: AppPage) => {
    setPage(next);
    setMobileMenuOpen(false);
    if (window.location.hash !== `#${next}`) {
      window.location.hash = next;
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  useEffect(() => {
    const onHash = () => {
      const h = window.location.hash.replace('#', '') as AppPage;
      if (h) setPage(h);
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  useEffect(() => {
    apiFetch<{ user: User | null; token?: string }>('/api/auth/me')
      .then((res) => {
        if (res.user) {
          setUser(res.user);
          if (res.token) setMemoryToken(res.token);
          setLanguage(res.user.preferred_language || 'en');
          if (page === 'landing' || page === 'login' || page === 'register') {
            navigate('dashboard');
          }
        }
      })
      .catch(() => {})
      .finally(() => setAuthChecked(true));
  }, []);

  useEffect(() => {
    if (!user) {
      setUnreadNotifications(0);
      return;
    }
    apiFetch<{ notifications: Array<{ is_read: number }> }>('/api/notifications')
      .then((r) => setUnreadNotifications(r.notifications.filter((n) => !n.is_read).length))
      .catch(() => {});
  }, [user?.id, page]);

  const handleLanguageChange = async (nextLang: LanguageCode) => {
    setLanguage(nextLang);
    if (user) {
      try {
        const res = await apiFetch<{ user: User }>('/api/farmer/profile', {
          method: 'PUT',
          body: JSON.stringify({ preferred_language: nextLang }),
        });
        setUser(res.user);
      } catch {
        // keep UI language locally
      }
    }
  };

  const handleAskAdvisor = (question: string) => {
    setPendingConversationId(null);
    setPendingAdvisorQ(question);
    navigate('advisor');
  };

  const handleOpenConversation = (conversationId: number) => {
    setPendingAdvisorQ(null);
    setPendingConversationId(conversationId);
    navigate('advisor');
  };

  if (!authChecked) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F7F9F4] text-sm text-[#4A5A50]">
        Loading Krishi Mitra...
      </div>
    );
  }

  if (page === 'landing') {
    return (
      <>
        <LandingPage onNavigate={navigate} onExplorePreview={() => navigate('dashboard')} />
        <OfflineIndicator />
      </>
    );
  }

  if (page === 'login' || page === 'register') {
    return (
      <>
        <AuthViews
          mode={page}
          onNavigate={navigate}
          onAuthSuccess={(u) => {
            setUser(u);
            setLanguage(u.preferred_language || 'en');
            navigate('dashboard');
          }}
        />
        <OfflineIndicator />
      </>
    );
  }

  const strings = UI_STRINGS[language] || UI_STRINGS.en;

  const navItems: Array<{ id: AppPage; label: string; icon: React.ReactNode }> = [
    { id: 'dashboard', label: strings.nav.dashboard, icon: <LayoutDashboard className="w-4 h-4" /> },
    { id: 'advisor', label: strings.nav.advisor, icon: <Mic className="w-4 h-4" /> },
    { id: 'mandi', label: strings.nav.mandi, icon: <Store className="w-4 h-4" /> },
    { id: 'profit-calculator', label: 'Profit Calculator', icon: <Calculator className="w-4 h-4" /> },
    { id: 'weather', label: strings.nav.weather, icon: <CloudRain className="w-4 h-4" /> },
    { id: 'crops', label: strings.nav.crops, icon: <Sprout className="w-4 h-4" /> },
    { id: 'equipment', label: strings.nav.marketplace, icon: <Tractor className="w-4 h-4" /> },
    { id: 'map', label: strings.nav.map, icon: <MapIcon className="w-4 h-4" /> },
    { id: 'my-farm', label: strings.nav.myFarm, icon: <Home className="w-4 h-4" /> },
    { id: 'notifications', label: strings.nav.notifications, icon: <Bell className="w-4 h-4" /> },
    { id: 'profile', label: strings.nav.profile, icon: <Settings className="w-4 h-4" /> },
    { id: 'admin', label: strings.nav.admin, icon: <Shield className="w-4 h-4" /> },
  ];

  const isNavActive = (id: AppPage) => {
    if (id === 'mandi' && (page === 'mandi' || page === 'market-compare')) return true;
    if (id === 'crops' && (page === 'crops' || page === 'harvest-planner')) return true;
    if (id === 'equipment' && (page === 'equipment' || page === 'storage' || page === 'bookings')) return true;
    return page === id;
  };

  const pageTitleMap: Record<AppPage, string> = {
    landing: 'Home',
    login: 'Sign In',
    register: 'Register',
    dashboard: strings.nav.dashboard,
    advisor: strings.nav.advisor,
    mandi: strings.nav.mandi,
    'market-compare': 'Market Comparison',
    'profit-calculator': 'Net Profit Calculator',
    weather: strings.nav.weather,
    crops: strings.nav.crops,
    'harvest-planner': 'Harvest Planner',
    equipment: 'Equipment Rental Marketplace',
    storage: 'Storage Marketplace',
    bookings: 'Booking Management',
    map: strings.nav.map,
    notifications: strings.nav.notifications,
    'my-farm': strings.nav.myFarm,
    profile: strings.nav.profile,
    admin: strings.nav.admin,
  };

  return (
    <div className="min-h-screen bg-[#F7F9F4] text-[#202D25] flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 border-r border-[#E2E8E1] bg-white">
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#EEF2EC]">
          <button
            type="button"
            onClick={() => navigate('landing')}
            className="font-display text-lg font-bold tracking-tight text-[#174D35] cursor-pointer"
          >
            Krishi Mitra
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
          {navItems.map((item) => {
            const active = isNavActive(item.id);
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => navigate(item.id)}
                className={`flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-sm font-medium transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#174D35] text-white'
                    : 'text-[#4A5A50] hover:bg-[#F7F9F4] hover:text-[#174D35]'
                }`}
              >
                <span className="flex items-center gap-2.5 truncate">
                  {item.icon}
                  <span className="truncate">{item.label}</span>
                </span>
                {item.id === 'notifications' && unreadNotifications > 0 && (
                  <span className="font-mono-num text-xs font-bold">{unreadNotifications}</span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="border-t border-[#EEF2EC] p-4 space-y-2">
          <PWAInstallButton compact />
          {user ? (
            <button
              type="button"
              onClick={() => navigate('profile')}
              className="flex w-full items-center gap-2.5 rounded-lg bg-[#F7F9F4] p-2.5 text-left hover:bg-[#EAEFE8] cursor-pointer"
            >
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#174D35] text-xs font-bold text-white">
                {user.full_name.charAt(0).toUpperCase()}
              </div>
              <div className="min-w-0">
                <p className="truncate text-xs font-semibold text-[#202D25]">{user.full_name}</p>
                <p className="truncate text-[11px] text-[#718076]">{user.district}, {user.state}</p>
              </div>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => navigate('login')}
              className="w-full rounded-lg bg-[#174D35] py-2 text-xs font-semibold text-white cursor-pointer"
            >
              Sign In / Register
            </button>
          )}
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        {/* Top Workspace Header */}
        <header className="sticky top-0 z-20 border-b border-[#E2E8E1] bg-[#F7F9F4]/95 backdrop-blur-sm px-4 py-3 sm:px-6">
          <div className="mx-auto flex max-w-6xl items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => navigate('dashboard')}
                className="lg:hidden font-display text-base font-bold text-[#174D35] whitespace-nowrap"
              >
                Krishi Mitra
              </button>
              <span className="hidden lg:inline text-sm font-semibold text-[#202D25] truncate">
                {pageTitleMap[page]}
              </span>
            </div>

            <div className="flex items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => navigate('notifications')}
                className="relative rounded-lg border border-[#DCE5DA] bg-white p-2 text-[#4A5A50] hover:text-[#174D35] cursor-pointer"
                aria-label="Notifications"
              >
                <Bell className="w-4 h-4" />
                {unreadNotifications > 0 && (
                  <span className="ml-1 font-mono-num text-[11px] font-bold text-[#D9534F]">
                    {unreadNotifications}
                  </span>
                )}
              </button>

              {user ? (
                <button
                  type="button"
                  onClick={() => navigate('profile')}
                  className="inline-flex items-center gap-2 rounded-lg border border-[#DCE5DA] bg-white px-3 py-1.5 text-xs font-semibold text-[#202D25] hover:bg-[#EFF4ED] cursor-pointer"
                >
                  <UserIcon className="w-3.5 h-3.5 text-[#174D35]" />
                  <span className="hidden sm:inline max-w-[120px] truncate">{user.full_name}</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => navigate('login')}
                  className="rounded-lg bg-[#174D35] px-3.5 py-1.5 text-xs font-semibold text-white cursor-pointer"
                >
                  Sign In
                </button>
              )}
            </div>
          </div>
        </header>

        {/* Active Module Viewport */}
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 pb-24 lg:pb-10 sm:px-6">
          {page === 'dashboard' && (
            <DashboardView
              user={user}
              language={language}
              onLanguageChange={handleLanguageChange}
              onNavigate={navigate}
              onAskAdvisor={handleAskAdvisor}
              onOpenConversation={handleOpenConversation}
            />
          )}

          {page === 'advisor' && (
            <AdvisorView
              user={user}
              language={language}
              onLanguageChange={handleLanguageChange}
              initialQuestion={pendingAdvisorQ}
              onClearInitialQuestion={() => setPendingAdvisorQ(null)}
              initialConversationId={pendingConversationId}
              onClearInitialConversationId={() => setPendingConversationId(null)}
            />
          )}

          {(page === 'mandi' || page === 'market-compare' || page === 'profit-calculator') && (
            <MandiView
              user={user}
              initialTab={
                page === 'market-compare'
                  ? 'compare'
                  : page === 'profit-calculator'
                  ? 'calculator'
                  : 'prices'
              }
            />
          )}

          {page === 'weather' && (
            <WeatherView
              defaultLat={user?.latitude}
              defaultLon={user?.longitude}
              defaultLabel={
                [user?.village, user?.district, user?.state].filter(Boolean).join(', ') || 'Kolar, Karnataka'
              }
              defaultCrop={user?.primary_crops?.[0] || 'Tomato'}
            />
          )}

          {(page === 'crops' || page === 'harvest-planner') && (
            <CropIntelligenceView
              user={user}
              initialTab={page === 'harvest-planner' ? 'planner' : 'crops'}
              onNavigate={navigate}
              onAskAdvisor={handleAskAdvisor}
            />
          )}

          {(page === 'equipment' || page === 'storage' || page === 'bookings') && (
            <MarketplaceView
              user={user}
              initialTab={page === 'storage' ? 'storage' : page === 'bookings' ? 'bookings' : 'equipment'}
              onNavigate={navigate}
            />
          )}

          {page === 'map' && <MapView user={user} onNavigate={navigate} />}

          {(page === 'my-farm' || page === 'profile') && (
            <MyFarmAndProfileView
              mode={page}
              user={user}
              onUserUpdated={(u) => {
                setUser(u);
                if (u?.preferred_language) setLanguage(u.preferred_language);
              }}
              onNavigate={navigate}
            />
          )}

          {page === 'notifications' && (
            <NotificationsView
              user={user}
              onNavigate={navigate}
              onCountChange={setUnreadNotifications}
            />
          )}

          {page === 'admin' && (
            <AdminDashboardView
              user={user}
              onUserUpdated={(u) => setUser(u)}
              onNavigate={navigate}
            />
          )}
        </main>
      </div>

      {/* Mobile Bottom Navigation Bar (5 compact touch items <= 15% viewport height) */}
      <nav className="fixed bottom-0 inset-x-0 z-30 border-t border-[#E2E8E1] bg-white lg:hidden">
        <div className="grid grid-cols-5">
          {[
            { id: 'dashboard' as AppPage, label: 'Home', icon: <LayoutDashboard className="w-5 h-5" /> },
            { id: 'advisor' as AppPage, label: 'Advisor', icon: <Mic className="w-5 h-5" /> },
            { id: 'mandi' as AppPage, label: 'Mandi', icon: <Store className="w-5 h-5" /> },
            { id: 'weather' as AppPage, label: 'Weather', icon: <CloudRain className="w-5 h-5" /> },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => navigate(item.id)}
              className={`flex flex-col items-center justify-center py-2.5 text-[11px] font-medium cursor-pointer ${
                isNavActive(item.id) ? 'text-[#174D35] font-semibold' : 'text-[#718076]'
              }`}
            >
              {item.icon}
              <span className="mt-0.5">{item.label}</span>
            </button>
          ))}
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            className="flex flex-col items-center justify-center py-2.5 text-[11px] font-medium text-[#718076] cursor-pointer"
          >
            <Menu className="w-5 h-5" />
            <span className="mt-0.5">More</span>
          </button>
        </div>
      </nav>

      {/* Mobile More Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 lg:hidden flex justify-end">
          <div className="w-72 bg-white h-full p-5 overflow-y-auto flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between border-b border-[#EEF2EC] pb-3">
                <span className="font-display text-base font-bold text-[#174D35]">All Modules</span>
                <button type="button" onClick={() => setMobileMenuOpen(false)} className="p-1.5">
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div className="mt-3 space-y-1">
                {navItems.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => navigate(item.id)}
                    className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium ${
                      isNavActive(item.id) ? 'bg-[#174D35] text-white' : 'text-[#202D25]'
                    }`}
                  >
                    {item.icon}
                    <span>{item.label}</span>
                  </button>
                ))}
              </div>
            </div>
            <div className="pt-4 border-t border-[#EEF2EC]">
              <PWAInstallButton />
            </div>
          </div>
        </div>
      )}

      <OfflineIndicator />
    </div>
  );
}
