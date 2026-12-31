import { useCallback, useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowDownCircle,
  ArrowLeft,
  ArrowUpCircle,
  Crown,
  Gift,
  Headphones,
  Landmark,
  LayoutDashboard,
  Layers,
  Menu,
  MessageCircle,
  Settings,
  Trophy,
  Users,
  WalletCards,
  X,
} from 'lucide-react';
import type { AdminTab, AppRoute, PublicSettings } from '../../types';
import { api, HOOR_LOGO_PATH } from '../../lib/api';
import { playChatReceiveSound } from '../../lib/chatSounds';
import { useChatSocket } from '../../lib/useChatSocket';
import { AdminLiveChatTab } from './AdminLiveChatTab';
import { AdminLuckyDrawTab } from './AdminLuckyDrawTab';
import {
  AdminDepositsTab,
  AdminOverviewTab,
  AdminUsersTab,
  AdminWithdrawalsTab,
} from './AdminCoreTabs';
import {
  AdminDepositMethodsTab,
  AdminPlansTab,
  AdminPromosTab,
  AdminSettingsTab,
  AdminTeamLeaderTab,
  AdminWhatsAppScreenshotsTab,
  AdminWithdrawalMethodsTab,
} from './AdminConfigTabs';

const SIDEBAR_ITEMS: Array<{
  key: AdminTab;
  label: string;
  desc: string;
  icon: ReactNode;
}> = [
  { key: 'overview', label: 'Overview', desc: 'Accounting totals', icon: <LayoutDashboard className="h-4 w-4" /> },
  { key: 'users', label: 'Users', desc: 'Cards, ban & teams', icon: <Users className="h-4 w-4" /> },
  { key: 'deposits', label: 'Deposits', desc: 'Review & approve', icon: <ArrowDownCircle className="h-4 w-4" /> },
  { key: 'withdrawals', label: 'Withdrawals', desc: 'Payouts & refunds', icon: <ArrowUpCircle className="h-4 w-4" /> },
  { key: 'live-chat', label: 'Live Chat', desc: 'Support, block & login', icon: <Headphones className="h-4 w-4" /> },
  { key: 'whatsapp-screenshots', label: 'WhatsApp Screenshots', desc: 'Free PKR proof review', icon: <MessageCircle className="h-4 w-4" /> },
  { key: 'plans', label: 'Plans', desc: 'NFT investment plans', icon: <Layers className="h-4 w-4" /> },
  { key: 'team-leader', label: 'Team Leader Plan', desc: '0% commission grant', icon: <Crown className="h-4 w-4" /> },
  { key: 'promos', label: 'Promo Codes', desc: 'Bonus reward codes', icon: <Gift className="h-4 w-4" /> },
  { key: 'lucky-draw', label: 'Lucky Draw', desc: 'Tickets, 15d timer & winners', icon: <Trophy className="h-4 w-4" /> },
  { key: 'deposit-methods', label: 'Deposit Methods', desc: 'Receiving accounts', icon: <Landmark className="h-4 w-4" /> },
  { key: 'withdrawal-methods', label: 'Withdrawal Methods', desc: 'Payout channels', icon: <WalletCards className="h-4 w-4" /> },
  { key: 'settings', label: 'Settings', desc: 'Rules, tax & ImgBB', icon: <Settings className="h-4 w-4" /> },
];

export function AdminPanel({
  settings,
  onNavigate,
  onLoginAs,
  onSettingsChanged,
  notify,
}: {
  settings: PublicSettings;
  onNavigate: (route: AppRoute) => void;
  onLoginAs: (userId: number) => Promise<void>;
  onSettingsChanged: () => void;
  notify: (msg: string, type?: 'success' | 'error') => void;
}) {
  const [tab, setTab] = useState<AdminTab>('overview');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [pendingCounts, setPendingCounts] = useState({
    pending_deposits: 0,
    pending_withdrawals: 0,
    pending_whatsapp: 0,
    unread_chats: 0,
  });

  const refreshPendingCounts = useCallback(async () => {
    try {
      const res = await api<{
        pending_deposits: number;
        pending_withdrawals: number;
        pending_whatsapp?: number;
        unread_chats?: number;
      }>('/api/admin/pending-counts');
      setPendingCounts({
        pending_deposits: Number(res.pending_deposits || 0),
        pending_withdrawals: Number(res.pending_withdrawals || 0),
        pending_whatsapp: Number(res.pending_whatsapp || 0),
        unread_chats: Number(res.unread_chats || 0),
      });
    } catch {
      // ignore silently
    }
  }, []);

  useEffect(() => {
    void refreshPendingCounts();
    const timer = setInterval(() => {
      void refreshPendingCounts();
    }, 30000);
    return () => clearInterval(timer);
  }, [refreshPendingCounts]);

  useChatSocket({
    enabled: tab !== 'live-chat',
    identityKey: 'admin-badge-listener',
    onEvent: (evt) => {
      if (evt.type === 'chat:message' && evt.message.sender_role === 'user') {
        playChatReceiveSound();
        void refreshPendingCounts();
      } else if (evt.type === 'chat:threads_dirty') {
        void refreshPendingCounts();
      }
    },
  });

  const selectTab = (next: AdminTab) => {
    setTab(next);
    setDrawerOpen(false);
    void refreshPendingCounts();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const activeItem = SIDEBAR_ITEMS.find((item) => item.key === tab) || SIDEBAR_ITEMS[0];
  const totalPending =
    pendingCounts.pending_deposits +
    pendingCounts.pending_withdrawals +
    pendingCounts.pending_whatsapp +
    pendingCounts.unread_chats;

  const badgeForTab = (key: AdminTab) => {
    if (key === 'deposits') return pendingCounts.pending_deposits;
    if (key === 'withdrawals') return pendingCounts.pending_withdrawals;
    if (key === 'whatsapp-screenshots') return pendingCounts.pending_whatsapp;
    if (key === 'live-chat') return pendingCounts.unread_chats;
    return 0;
  };

  const renderSidebarNav = () => (
    <div className="flex h-full flex-col">
      <div className="hoor-heritage-bar h-1.5 w-full shrink-0" />

      {/* Sidebar Brand Header */}
      <div className="flex items-center gap-3 border-b border-[#0B409C]/10 px-4 py-4">
        <img
          src={settings.site_logo_url || HOOR_LOGO_PATH}
          alt={settings.site_name}
          referrerPolicy="no-referrer"
          className="h-11 w-11 shrink-0 rounded-2xl border-2 border-amber-300 object-cover shadow-sm"
        />
        <div className="min-w-0">
          <p className="hoor-brand-text truncate text-base font-extrabold">{settings.site_name}</p>
          <p className="text-[11px] font-semibold text-[#546E94]">Admin Control Panel</p>
        </div>
      </div>

      {/* Sidebar Menu Items */}
      <nav aria-label="Admin sidebar navigation" className="flex-1 space-y-1 overflow-y-auto p-3">
        {SIDEBAR_ITEMS.map((item) => {
          const active = tab === item.key;
          const badge = badgeForTab(item.key);
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => selectTab(item.key)}
              className={`group relative flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left transition-colors ${
                active ? 'text-white' : 'text-[#0A1F44] hover:bg-[#F0F6FD]'
              }`}
            >
              {active && (
                <motion.span
                  layoutId="adminSidebarActive"
                  transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                  className="absolute inset-0 rounded-2xl bg-gradient-to-r from-[#00A859] via-[#0B66B8] to-[#0B409C] shadow-[0_10px_22px_-12px_rgba(0,142,75,0.65)]"
                />
              )}
              <div
                className={`relative z-10 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl transition ${
                  active
                    ? 'bg-white/20 text-white'
                    : 'bg-[#EDF4FC] text-[#0B409C] group-hover:bg-white group-hover:text-emerald-700'
                }`}
              >
                {item.icon}
              </div>
              <div className="relative z-10 min-w-0 flex-1">
                <p className={`truncate text-xs font-extrabold ${active ? 'text-white' : 'text-[#0A1F44]'}`}>
                  {item.label}
                </p>
                <p className={`truncate text-[10px] ${active ? 'text-white/80' : 'text-[#546E94]'}`}>
                  {item.desc}
                </p>
              </div>
              {badge > 0 && (
                <span className="relative z-10 inline-flex h-5 min-w-[20px] shrink-0 items-center justify-center rounded-full bg-rose-600 px-1.5 tabular-nums text-[10px] font-extrabold text-white shadow-sm ring-2 ring-white">
                  {badge > 99 ? '99+' : badge}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Back to User Dashboard */}
      <div className="border-t border-[#0B409C]/10 p-3">
        <button
          type="button"
          onClick={() => onNavigate('dashboard')}
          className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-2xl border border-[#0B409C]/20 bg-[#F4F8FD] px-3 text-xs font-bold text-[#0B409C] transition hover:border-emerald-500 hover:bg-emerald-50 hover:text-emerald-700"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Back to User View</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="pb-8">
      {/* Mobile / Tablet Admin Top Bar with Hamburger + Pending Red Dot (No global header here!) */}
      <div className="hoor-glass mb-4 overflow-hidden rounded-2xl lg:hidden">
        <div className="hoor-heritage-bar h-1 w-full" />
        <div className="flex items-center justify-between gap-3 p-3">
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#0B409C]/20 bg-[#EDF4FC] text-[#0A1F44] transition hover:border-emerald-500 hover:bg-emerald-50"
            aria-label="Open admin menu"
          >
            <Menu className="h-5 w-5" />
            {totalPending > 0 && (
              <span className="absolute -right-1.5 -top-1.5 inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-rose-600 px-1 tabular-nums text-[10px] font-extrabold text-white shadow ring-2 ring-white">
                {totalPending > 99 ? '99+' : totalPending}
              </span>
            )}
          </button>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-extrabold text-[#0A1F44]">{activeItem.label}</p>
            <p className="truncate text-[11px] text-[#546E94]">{settings.site_name} Admin Panel</p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('dashboard')}
            className="inline-flex min-h-[38px] shrink-0 items-center gap-1 whitespace-nowrap rounded-xl border border-[#0B409C]/15 bg-white px-3 text-xs font-extrabold text-[#0B409C]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>User</span>
          </button>
        </div>
      </div>

      {/* Mobile Slide-In Admin Sidebar Drawer (portaled to body above everything) */}
      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {drawerOpen && (
              <div className="fixed inset-0 z-[155] flex lg:hidden">
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  onClick={() => setDrawerOpen(false)}
                  className="absolute inset-0 bg-[#0A1F44]/64"
                />
                <motion.aside
                  initial={{ x: '-100%' }}
                  animate={{ x: 0 }}
                  exit={{ x: '-100%' }}
                  transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
                  className="relative z-10 flex h-full w-72 max-w-[85vw] flex-col border-r border-[#0B409C]/15 bg-white shadow-2xl"
                >
                  <button
                    type="button"
                    data-no-morph="true"
                    onClick={() => setDrawerOpen(false)}
                    className="absolute right-3 top-4 flex h-9 w-9 items-center justify-center rounded-xl border border-[#0B409C]/15 bg-[#F4F8FD] text-[#0A1F44]"
                    aria-label="Close admin menu"
                  >
                    <X className="h-4 w-4" />
                  </button>
                  {renderSidebarNav()}
                </motion.aside>
              </div>
            )}
          </AnimatePresence>,
          document.body,
        )}

      {/* Main Split Layout: Sticky Sidebar (Desktop) + Active Content */}
      <div className="flex items-start gap-6">
        <aside className="hoor-glass sticky top-5 hidden max-h-[calc(100vh-2.5rem)] w-64 shrink-0 overflow-hidden rounded-3xl lg:block">
          {renderSidebarNav()}
        </aside>

        <div className="min-w-0 flex-1">
          <motion.div
            key={tab}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.22 }}
          >
            {tab === 'overview' && <AdminOverviewTab notify={notify} />}
            {tab === 'users' && <AdminUsersTab notify={notify} onLoginAs={onLoginAs} />}
            {tab === 'live-chat' && (
              <AdminLiveChatTab
                notify={notify}
                onLoginAs={onLoginAs}
                onPendingChange={refreshPendingCounts}
              />
            )}
            {tab === 'deposits' && (
              <AdminDepositsTab notify={notify} onPendingChange={refreshPendingCounts} />
            )}
            {tab === 'withdrawals' && (
              <AdminWithdrawalsTab
                notify={notify}
                onLoginAs={onLoginAs}
                onPendingChange={refreshPendingCounts}
              />
            )}
            {tab === 'plans' && <AdminPlansTab notify={notify} />}
            {tab === 'team-leader' && <AdminTeamLeaderTab notify={notify} />}
            {tab === 'promos' && <AdminPromosTab notify={notify} />}
            {tab === 'lucky-draw' && <AdminLuckyDrawTab notify={notify} />}
            {tab === 'whatsapp-screenshots' && (
              <AdminWhatsAppScreenshotsTab
                notify={notify}
                onPendingChange={refreshPendingCounts}
              />
            )}
            {tab === 'deposit-methods' && <AdminDepositMethodsTab notify={notify} />}
            {tab === 'withdrawal-methods' && <AdminWithdrawalMethodsTab notify={notify} />}
            {tab === 'settings' && (
              <AdminSettingsTab notify={notify} onSettingsChanged={onSettingsChanged} />
            )}
          </motion.div>
        </div>
      </div>
    </div>
  );
}
