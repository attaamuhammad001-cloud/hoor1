import { useCallback, useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowLeftRight } from 'lucide-react';
import { api, HOOR_LOGO_PATH, setAuthToken } from './lib/api';
import type { ApiError } from './lib/api';
import { preloadWebsiteIcons } from './lib/iconCache';
import type { AppRoute, PublicSettings, User } from './types';
import {
  Icon3DDeposit,
  Icon3DHome,
  Icon3DMore,
  Icon3DPlans,
  Icon3DRefer,
} from './components/Icons3D';
import { ToastStack } from './components/UI';
import type { ToastItem } from './components/UI';
import { useGlobalButtonMorph } from './components/MorphButton';
import { PakAnimatedBackground } from './components/PakAnimatedBackground';
import { WelcomePopupModal } from './components/WelcomePopupModal';
import { WhatsAppRewardModal } from './components/WhatsAppRewardModal';
import { LiveChatLauncher } from './components/LiveChatWidget';
import { AuthPage } from './pages/AuthPage';
import { DashboardPage } from './pages/DashboardPage';
import { PlansPage } from './pages/PlansPage';
import { DepositPage } from './pages/DepositPage';
import { WithdrawPage } from './pages/WithdrawPage';
import { TeamPage } from './pages/TeamPage';
import { MorePage } from './pages/MorePage';
import { LiveChatPage } from './pages/LiveChatPage';
import { LuckyDrawPage } from './pages/LuckyDrawPage';
import {
  BindAccountPage,
  DepositHistoryPage,
  MyPlansPage,
  PromoCodePage,
  SupportPage,
  TransactionHistoryPage,
  WithdrawalHistoryPage,
} from './pages/HistoryPages';
import { AdminPanel } from './pages/admin/AdminPanel';

const FALLBACK_SETTINGS: PublicSettings = {
  site_name: 'HOOR-2027',
  site_logo_url: HOOR_LOGO_PATH,
  quick_amounts: [500, 1000, 2000, 5000, 10000, 25000],
  withdrawal_rules: [],
  min_withdrawal: 300,
  referral_l1_percent: 10,
  referral_l2_percent: 2,
  referral_l3_percent: 1,
  support_info: '',
  free_reward_amount: 50,
  whatsapp_channel_url: '',
  certificate_1_url: '',
  certificate_2_url: '',
  min_deposit: 500,
  min_plan_price: 500,
  imgbb_configured: false,
  has_users: true,
};

export default function App() {
  const [booting, setBooting] = useState(true);
  const [settings, setSettings] = useState<PublicSettings>(FALLBACK_SETTINGS);
  const [user, setUser] = useState<User | null>(null);
  const [isImpersonating, setIsImpersonating] = useState(false);
  const [adminUser, setAdminUser] = useState<User | null>(null);
  const [route, setRoute] = useState<AppRoute>('dashboard');
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [bannedNotice, setBannedNotice] = useState('');
  const [welcomeOpen, setWelcomeOpen] = useState(false);
  const [rewardModalOpen, setRewardModalOpen] = useState(false);
  const [rewardStatus, setRewardStatus] = useState<'none' | 'pending' | 'approved' | 'rejected'>('none');
  const [welcomeShown, setWelcomeShown] = useState(false);

  useGlobalButtonMorph();

  const notify = useCallback((message: string, type: 'success' | 'error' = 'success') => {
    const id = Date.now() + Math.floor(Math.random() * 1000);
    setToasts((prev) => [...prev.slice(-3), { id, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4200);
  }, []);

  const refreshPublicConfig = useCallback(async () => {
    try {
      const cfg = await api<PublicSettings>('/api/public-config');
      setSettings(cfg);
    } catch {
      // keep defaults
    }
  }, []);

  useEffect(() => {
    preloadWebsiteIcons();
    void (async () => {
      await refreshPublicConfig();
      try {
        const me = await api<{
          user: User;
          token?: string | null;
          is_impersonating: boolean;
          admin_user: User | null;
          settings: PublicSettings;
        }>('/api/auth/me');
        if (me.token) setAuthToken(me.token);
        setUser(me.user);
        setIsImpersonating(Boolean(me.is_impersonating));
        setAdminUser(me.admin_user || null);
        if (me.settings) setSettings(me.settings);
      } catch (err) {
        const apiErr = err as ApiError;
        if (apiErr?.banned) {
          setBannedNotice(apiErr.message || 'Your account has been banned.');
        }
        setAuthToken(null);
        setUser(null);
      } finally {
        setBooting(false);
      }
    })();
  }, [refreshPublicConfig]);

  const forceScrollTop = useCallback(() => {
    if (typeof window === 'undefined') return;
    window.scrollTo(0, 0);
    document.documentElement.scrollTop = 0;
    document.body.scrollTop = 0;
  }, []);

  // Show Urdu Welcome Popup 0.50 seconds (500ms) after website opens with fresh real-time settings
  useEffect(() => {
    if (booting || !user || route === 'admin' || welcomeShown) return;
    const t = window.setTimeout(() => {
      void refreshPublicConfig();
      setWelcomeOpen(true);
      setWelcomeShown(true);
    }, 500);
    return () => window.clearTimeout(t);
  }, [booting, user, route, welcomeShown, refreshPublicConfig]);

  // Prevent browser from restoring old scrolled-to-bottom position on app open / refresh
  useEffect(() => {
    if (typeof window === 'undefined') return;
    if ('scrollRestoration' in window.history) {
      window.history.scrollRestoration = 'manual';
    }
    forceScrollTop();
  }, [forceScrollTop]);

  // Always snap cleanly to top when finishing boot, switching user, or changing route
  useEffect(() => {
    forceScrollTop();
    const raf = window.requestAnimationFrame(() => forceScrollTop());
    const timer = window.setTimeout(() => forceScrollTop(), 60);
    return () => {
      window.cancelAnimationFrame(raf);
      window.clearTimeout(timer);
    };
  }, [booting, route, user?.id, forceScrollTop]);

  const handleNavigate = useCallback(
    (next: AppRoute) => {
      if (document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
      }
      setRoute(next);
      forceScrollTop();
    },
    [forceScrollTop],
  );

  const handleAuthSuccess = (authedUser: User) => {
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    setBannedNotice('');
    setUser(authedUser);
    setIsImpersonating(false);
    setAdminUser(null);
    setRoute('dashboard');
    forceScrollTop();
    void refreshPublicConfig();
  };

  const handleLogout = async () => {
    try {
      await api('/api/auth/logout', { method: 'POST' });
    } catch {
      // ignore
    }
    setAuthToken(null);
    setUser(null);
    setIsImpersonating(false);
    setAdminUser(null);
    setRoute('dashboard');
    forceScrollTop();
    void refreshPublicConfig();
    notify('You have been signed out.', 'success');
  };

  const handleLoginAs = async (targetUserId: number) => {
    try {
      const res = await api<{
        user: User;
        is_impersonating: boolean;
        admin_user: User;
      }>(`/api/admin/login-as/${targetUserId}`, { method: 'POST' });
      setUser(res.user);
      setIsImpersonating(res.is_impersonating);
      setAdminUser(res.admin_user || null);
      setRoute('dashboard');
      forceScrollTop();
      notify(`Viewing account as ${res.user.full_name}.`, 'success');
    } catch (err: any) {
      notify(err.message || 'Could not log in as user.', 'error');
    }
  };

  const handleReturnAdmin = async () => {
    try {
      const res = await api<{ user: User; is_impersonating: boolean }>('/api/auth/return-admin', {
        method: 'POST',
      });
      setUser(res.user);
      setIsImpersonating(false);
      setAdminUser(null);
      setRoute('admin');
      notify('Returned to Admin Panel.', 'success');
    } catch (err: any) {
      notify(err.message || 'Could not return to Admin Panel.', 'error');
    }
  };

  if (booting) {
    return (
      <div className="relative flex min-h-screen flex-col items-center justify-center gap-4 overflow-hidden px-4">
        <PakAnimatedBackground />
        <motion.div
          animate={{ scale: [0.96, 1.04, 0.96] }}
          transition={{ duration: 1.8, repeat: Infinity, ease: 'easeInOut' }}
          className="relative z-10"
        >
          <div className="absolute -inset-2 rounded-[2rem] bg-gradient-to-tr from-emerald-400/50 via-amber-300/60 to-sky-400/50 shadow-[0_0_28px_rgba(240,179,35,0.45)]" />
          <img
            src={HOOR_LOGO_PATH}
            alt="HOOR-2027"
            referrerPolicy="no-referrer"
            className="relative h-24 w-24 rounded-3xl border-2 border-amber-300 object-cover shadow-2xl"
          />
        </motion.div>
        <p className="hoor-brand-text relative z-10 text-2xl font-extrabold tracking-wide">HOOR-2027</p>
      </div>
    );
  }

  if (!user) {
    return (
      <>
        <ToastStack toasts={toasts} onDismiss={(id) => setToasts((p) => p.filter((x) => x.id !== id))} />
        <AuthPage
          settings={settings}
          onSuccess={handleAuthSuccess}
          notify={notify}
          initialBannedMessage={bannedNotice}
          onClearBannedMessage={() => setBannedNotice('')}
        />
      </>
    );
  }

  const mobileTabs: Array<{ route: AppRoute; label: string; icon: ReactNode; center?: boolean }> = [
    { route: 'dashboard', label: 'Home', icon: <Icon3DHome size={30} /> },
    { route: 'plans', label: 'Plans', icon: <Icon3DPlans size={30} /> },
    { route: 'deposit', label: 'Deposit', icon: <Icon3DDeposit size={38} />, center: true },
    { route: 'team', label: 'Team', icon: <Icon3DRefer size={30} /> },
    { route: 'more', label: 'More', icon: <Icon3DMore size={30} /> },
  ];

  const isAdmin = user.role === 'admin' || (isImpersonating && adminUser?.role === 'admin');

  return (
    <div className="relative min-h-screen overflow-x-clip text-[#0A1F44]">
      {/* Global Animated Pakistani Daylight Background (All Pages) */}
      <PakAnimatedBackground />

      <ToastStack toasts={toasts} onDismiss={(id) => setToasts((p) => p.filter((x) => x.id !== id))} />

      <WelcomePopupModal
        open={welcomeOpen}
        onClose={() => setWelcomeOpen(false)}
        onOpenReward={() => setRewardModalOpen(true)}
        settings={settings}
      />

      <WhatsAppRewardModal
        open={rewardModalOpen}
        onClose={() => setRewardModalOpen(false)}
        settings={settings}
        notify={notify}
        onStatusChange={setRewardStatus}
      />

      {route !== 'admin' && route !== 'live-chat' && (
        <LiveChatLauncher
          user={user}
          onOpenFullChat={() => handleNavigate('live-chat')}
          onUserUpdate={setUser}
          notify={notify}
        />
      )}

      {/* Admin Impersonation Bar (z-50) */}
      {isImpersonating && (
        <div className="sticky top-0 z-50 flex flex-wrap items-center justify-between gap-2 border-b border-amber-300 bg-gradient-to-r from-amber-100 via-sky-50 to-emerald-50 px-4 py-2 text-xs shadow-sm">
          <span className="flex items-center gap-1.5 font-bold text-[#0A1F44]">
            <ArrowLeftRight className="h-3.5 w-3.5 text-[#0B409C]" />
            Viewing account as <strong>{user.full_name}</strong> ({user.mobile})
          </span>
          <button
            type="button"
            onClick={() => void handleReturnAdmin()}
            className="hoor-btn-gold whitespace-nowrap rounded-lg px-3 py-1 text-[11px] font-bold"
          >
            Return to Admin Panel
          </button>
        </div>
      )}

      {/* Main Content Container (Top global header removed for ultra-clean full-screen look) */}
      <main
        className={`relative z-10 mx-auto ${
          route === 'admin'
            ? 'max-w-[1440px] px-3 pt-3 pb-10 sm:px-6 sm:pt-5'
            : 'max-w-6xl px-4 pt-4 pb-32 sm:px-6 sm:pt-5'
        }`}
      >
        <AnimatePresence mode="wait" onExitComplete={forceScrollTop}>
          <motion.div
            key={route}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
          >
            {route === 'dashboard' && (
              <DashboardPage
                user={user}
                settings={settings}
                rewardStatus={rewardStatus}
                onRewardStatusChange={setRewardStatus}
                onSettingsUpdate={setSettings}
                onNavigate={handleNavigate}
                onUserUpdate={setUser}
                onOpenFreeReward={() => setRewardModalOpen(true)}
              />
            )}
            {route === 'plans' && (
              <PlansPage
                user={user}
                onUserUpdate={setUser}
                onNavigate={handleNavigate}
                notify={notify}
              />
            )}
            {route === 'deposit' && (
              <DepositPage settings={settings} onNavigate={handleNavigate} notify={notify} />
            )}
            {route === 'withdraw' && (
              <WithdrawPage
                user={user}
                settings={settings}
                onUserUpdate={setUser}
                onNavigate={handleNavigate}
                notify={notify}
              />
            )}
            {route === 'team' && <TeamPage notify={notify} />}
            {route === 'more' && (
              <MorePage user={user} onNavigate={handleNavigate} onLogout={() => void handleLogout()} />
            )}
            {route === 'tx-history' && <TransactionHistoryPage onNavigate={handleNavigate} />}
            {route === 'deposit-history' && <DepositHistoryPage onNavigate={handleNavigate} />}
            {route === 'withdraw-history' && (
              <WithdrawalHistoryPage
                user={user}
                settings={settings}
                onNavigate={handleNavigate}
                notify={notify}
              />
            )}
            {route === 'my-plans' && <MyPlansPage onNavigate={handleNavigate} />}
            {route === 'promo' && (
              <PromoCodePage onNavigate={handleNavigate} onUserUpdate={setUser} notify={notify} />
            )}
            {route === 'bind-account' && (
              <BindAccountPage
                user={user}
                onNavigate={handleNavigate}
                onUserUpdate={setUser}
                notify={notify}
              />
            )}
            {route === 'support' && (
              <SupportPage
                settings={settings}
                onNavigate={handleNavigate}
                onOpenLiveChat={() => handleNavigate('live-chat')}
              />
            )}
            {route === 'live-chat' && (
              <LiveChatPage
                user={user}
                settings={settings}
                onNavigate={handleNavigate}
                onUserUpdate={setUser}
                notify={notify}
              />
            )}
            {route === 'lucky-draw' && (
              <LuckyDrawPage
                user={user}
                onNavigate={handleNavigate}
                onUserUpdate={setUser}
                notify={notify}
              />
            )}
            {route === 'admin' && isAdmin && !isImpersonating && (
              <AdminPanel
                settings={settings}
                onNavigate={handleNavigate}
                onLoginAs={handleLoginAs}
                onSettingsChanged={() => void refreshPublicConfig()}
                notify={notify}
              />
            )}
          </motion.div>
        </AnimatePresence>
      </main>

      {/* Animated Floating Glass Bottom Navigation Dock (visible on all screens when not in Admin or Full-Page Chat) */}
      {route !== 'admin' && route !== 'live-chat' && (
        <div className="pointer-events-none fixed bottom-0 left-0 right-0 z-30 px-2 pb-[max(0.65rem,env(safe-area-inset-bottom))]">
          <motion.nav
            initial={{ y: 28, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{ type: 'spring', stiffness: 320, damping: 28 }}
            aria-label="Mobile navigation"
            className="pointer-events-auto relative mx-auto grid h-[74px] max-w-md grid-cols-5 items-center rounded-[1.9rem] border-2 border-white bg-white/97 px-1.5 shadow-[0_14px_34px_-10px_rgba(10,31,68,0.28),0_0_0_1px_rgba(11,64,156,0.08)]"
          >
            {/* Subtle top emerald-royal-gold animated hairline */}
            <div className="hoor-heritage-bar pointer-events-none absolute inset-x-8 top-0 h-[2.5px] rounded-b-full opacity-90" />

            {mobileTabs.map((item) => {
              const active =
                route === item.route ||
                (item.route === 'more' &&
                  ['tx-history', 'deposit-history', 'withdraw-history', 'promo', 'my-plans', 'bind-account', 'support', 'live-chat', 'lucky-draw'].includes(route));

              if (item.center) {
                return (
                  <button
                    key={item.route}
                    type="button"
                    data-no-morph="true"
                    onClick={() => handleNavigate(item.route)}
                    className="relative flex flex-col items-center justify-center"
                  >
                    <motion.div
                      animate={
                        active
                          ? { y: -18, scale: 1.1 }
                          : { y: -14, scale: 1 }
                      }
                      transition={{ type: 'spring', stiffness: 420, damping: 26 }}
                      whileTap={{ scale: 0.92, y: -11 }}
                      className={`relative flex h-[58px] w-[58px] items-center justify-center rounded-2xl border-2 bg-gradient-to-br from-[#00A859] via-[#0B66B8] to-[#0B409C] p-1 shadow-[0_14px_28px_-6px_rgba(0,142,75,0.7)] ${
                        active ? 'border-amber-300 ring-4 ring-amber-300/45' : 'border-white'
                      }`}
                    >
                      {active && (
                        <motion.span
                          initial={{ scale: 0.85, opacity: 0.8 }}
                          animate={{ scale: 1.38, opacity: 0 }}
                          transition={{ duration: 1.4, repeat: Infinity, ease: 'easeOut' }}
                          className="pointer-events-none absolute inset-0 rounded-2xl border-2 border-emerald-400"
                        />
                      )}
                      <div className="overflow-hidden rounded-xl">{item.icon}</div>
                    </motion.div>
                    <motion.span
                      animate={active ? { scale: 1.08, y: -1 } : { scale: 1, y: 0 }}
                      className={`-mt-2.5 text-[10px] font-extrabold tracking-tight ${
                        active ? 'text-[#007A43]' : 'text-[#314E78]'
                      }`}
                    >
                      {item.label}
                    </motion.span>
                    {active && (
                      <motion.span
                        layoutId="mobileNavActiveBar"
                        transition={{ type: 'spring', stiffness: 460, damping: 32 }}
                        className="mt-0.5 h-1 w-6 rounded-full bg-gradient-to-r from-[#00A859] to-[#F0B323]"
                      />
                    )}
                  </button>
                );
              }

              return (
                <button
                  key={item.route}
                  type="button"
                  data-no-morph="true"
                  onClick={() => handleNavigate(item.route)}
                  className="relative flex h-full flex-col items-center justify-center gap-0.5 rounded-2xl"
                >
                  {active && (
                    <motion.span
                      layoutId="mobileNavDockGlow"
                      transition={{ type: 'spring', stiffness: 420, damping: 28 }}
                      className="absolute inset-x-1 inset-y-1.5 rounded-2xl bg-gradient-to-b from-emerald-100/90 via-sky-50/90 to-amber-100/75 shadow-inner ring-1 ring-emerald-500/25"
                    />
                  )}
                  <motion.div
                    animate={
                      active
                        ? { y: -4, scale: 1.14 }
                        : { y: 0, scale: 1 }
                    }
                    transition={{ type: 'spring', stiffness: 450, damping: 24 }}
                    whileTap={{ scale: 0.9 }}
                    className={`relative z-10 rounded-xl ${
                      active ? 'shadow-[0_8px_18px_-6px_rgba(11,64,156,0.45)] ring-2 ring-amber-300/80' : ''
                    }`}
                  >
                    {item.icon}
                  </motion.div>
                  <motion.span
                    animate={active ? { scale: 1.05 } : { scale: 1 }}
                    className={`relative z-10 text-[10px] font-extrabold tracking-tight ${
                      active ? 'text-[#0B409C]' : 'text-[#3B5680]'
                    }`}
                  >
                    {item.label}
                  </motion.span>
                  {active && (
                    <motion.span
                      layoutId="mobileNavActiveBar"
                      transition={{ type: 'spring', stiffness: 460, damping: 32 }}
                      className="relative z-10 h-1 w-5 rounded-full bg-gradient-to-r from-[#00A859] via-[#1B6DE2] to-[#F0B323]"
                    />
                  )}
                </button>
              );
            })}
          </motion.nav>
        </div>
      )}
    </div>
  );
}
