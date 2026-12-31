import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { motion } from 'framer-motion';
import {
  ArrowUpRight,
  ChevronRight,
  Clock,
  MessageCircle,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import {
  api,
  formatCountdown,
  formatPKR,
  HOOR_LOGO_PATH,
  HOOR_PLAN_FALLBACK,
} from '../lib/api';
import type { AppRoute, PublicSettings, User, UserPlan } from '../types';
import {
  CrescentStarMark,
  Icon3DCrown,
  Icon3DDeposit,
  Icon3DHistory,
  Icon3DMore,
  Icon3DPlans,
  Icon3DPromo,
  Icon3DRefer,
  Icon3DShield,
  Icon3DWithdraw,
} from '../components/Icons3D';
import { NftAvatar } from '../components/NftAvatar';
import { CertificatesModal } from '../components/CertificatesModal';
import { AnimatedPKR, CopyButton, LoadingSkeleton, StatusIndicator } from '../components/UI';

export function DashboardPage({
  user,
  settings,
  rewardStatus,
  onRewardStatusChange,
  onSettingsUpdate,
  onNavigate,
  onUserUpdate,
  onOpenFreeReward,
}: {
  user: User;
  settings: PublicSettings;
  rewardStatus: 'none' | 'pending' | 'approved' | 'rejected';
  onRewardStatusChange: (status: 'none' | 'pending' | 'approved' | 'rejected') => void;
  onSettingsUpdate: (s: PublicSettings) => void;
  onNavigate: (route: AppRoute) => void;
  onUserUpdate: (u: User) => void;
  onOpenFreeReward: () => void;
}) {
  const [loading, setLoading] = useState(true);
  const [activePlans, setActivePlans] = useState<UserPlan[]>([]);
  const [certsOpen, setCertsOpen] = useState(false);

  const loadDashboard = async () => {
    try {
      const data = await api<{
        user: User;
        active_plans: UserPlan[];
        whatsapp_reward_status?: 'none' | 'pending' | 'approved' | 'rejected';
        settings?: PublicSettings;
      }>('/api/dashboard');
      onUserUpdate(data.user);
      setActivePlans(data.active_plans || []);
      if (data.whatsapp_reward_status) {
        onRewardStatusChange(data.whatsapp_reward_status);
      }
      if (data.settings) {
        onSettingsUpdate(data.settings);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadDashboard();
  }, []);

  const freeRewardAmount = Number(settings.free_reward_amount ?? 50);

  const quickActions: Array<{
    key: string;
    label: string;
    icon: ReactNode;
    accent: string;
    onClick: () => void;
  }> = [
    { key: 'deposit', label: 'Deposit', icon: <Icon3DDeposit size={46} />, accent: 'hover:ring-emerald-300/70', onClick: () => onNavigate('deposit') },
    { key: 'withdraw', label: 'Withdraw', icon: <Icon3DWithdraw size={46} />, accent: 'hover:ring-amber-300/80', onClick: () => onNavigate('withdraw') },
    { key: 'plans', label: 'Plans', icon: <Icon3DPlans size={46} />, accent: 'hover:ring-sky-300/80', onClick: () => onNavigate('plans') },
    { key: 'free-pkr', label: 'Free PKR', icon: <Icon3DPromo size={46} />, accent: 'hover:ring-emerald-400/80', onClick: onOpenFreeReward },
    { key: 'certs', label: 'Certificates', icon: <Icon3DShield size={46} />, accent: 'hover:ring-amber-300/80', onClick: () => setCertsOpen(true) },
    { key: 'team', label: 'Refer', icon: <Icon3DRefer size={46} />, accent: 'hover:ring-emerald-300/70', onClick: () => onNavigate('team') },
    { key: 'tx-history', label: 'History', icon: <Icon3DHistory size={46} />, accent: 'hover:ring-blue-300/70', onClick: () => onNavigate('tx-history') },
    { key: 'more', label: 'More', icon: <Icon3DMore size={46} />, accent: 'hover:ring-sky-300/70', onClick: () => onNavigate('more') },
  ];

  return (
    <div className="space-y-4 pb-4 sm:space-y-5">
      {/* 1. Signature Royal-Emerald-Gold Pakistani NFT Greeting Vault */}
      <motion.section
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
        className="overflow-hidden rounded-[2rem] bg-gradient-to-br from-[#00A859] via-[#1B6DE2] to-[#F0B323] p-[2.5px] shadow-[0_22px_48px_-22px_rgba(10,31,68,0.36)]"
      >
        <div className="hoor-sheen relative overflow-hidden rounded-[1.86rem] bg-gradient-to-br from-[#062458] via-[#0B409C] to-[#007A43] p-4 text-white sm:px-6 sm:py-5">
          <div aria-hidden="true" className="hoor-lattice pointer-events-none absolute inset-0 opacity-40" />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-12 -top-12 h-52 w-52 rounded-full bg-[radial-gradient(circle,rgba(252,211,77,0.26)_0%,rgba(252,211,77,0)_70%)]"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-12 left-10 h-44 w-44 rounded-full bg-[radial-gradient(circle,rgba(52,211,153,0.26)_0%,rgba(52,211,153,0)_70%)]"
          />
          <div className="relative z-10 flex flex-wrap items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3.5">
              <div className="relative shrink-0">
                <div className="hoor-avatar-ring absolute -inset-1.5 rounded-[1.4rem] bg-conic from-emerald-400 via-amber-300 to-sky-400 opacity-90" />
                <div className="relative rounded-2xl bg-white p-0.5 shadow-lg">
                  <NftAvatar seed={user.avatar_seed} name={user.full_name} size={56} />
                </div>
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-[11px] font-extrabold text-amber-200">
                  <CrescentStarMark size={15} />
                  <span>Assalam-o-Alaikum</span>
                  <span aria-hidden="true" className="text-white/40">·</span>
                  <span className="text-emerald-200">{settings.site_name}</span>
                </div>
                <h1 className="truncate text-lg font-extrabold tracking-tight text-white drop-shadow-sm sm:text-2xl">
                  {user.full_name}
                </h1>
                <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-sky-100/95">
                  <span className="tabular-nums font-semibold">{user.mobile}</span>
                  <span aria-hidden="true">·</span>
                  <span className="rounded-md bg-white/18 px-1.5 py-0.5 font-mono text-[11px] font-extrabold text-amber-200">
                    {user.refer_code}
                  </span>
                  <CopyButton
                    value={user.refer_code}
                    compact
                    label="Copy"
                    className="!border-white/30 !bg-white/95 !text-[#0B409C]"
                  />
                </div>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-2.5">
              {user.role === 'admin' ? (
                <button
                  type="button"
                  onClick={() => onNavigate('admin')}
                  className="hoor-btn-gold inline-flex min-h-[42px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl px-4 text-xs font-extrabold"
                >
                  <ShieldCheck className="h-4 w-4" />
                  <span>Admin Panel</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => onNavigate('plans')}
                  className="hidden min-h-[40px] shrink-0 items-center gap-1.5 rounded-xl border border-amber-300/65 bg-white/16 px-4 text-xs font-extrabold text-amber-100 transition hover:bg-white/26 sm:inline-flex"
                >
                  <Sparkles className="h-3.5 w-3.5 text-amber-300" />
                  <span>Explore Plans</span>
                </button>
              )}
              <img
                src={settings.site_logo_url || HOOR_LOGO_PATH}
                alt={settings.site_name}
                referrerPolicy="no-referrer"
                className="h-10 w-10 rounded-2xl border-2 border-amber-300/80 object-cover shadow-lg sm:h-11 sm:w-11"
              />
            </div>
          </div>
        </div>
      </motion.section>

      {/* 2. EXACTLY TWO BALANCE VAULT CARDS — STRICTLY SIDE-BY-SIDE (grid-cols-2 on mobile & desktop!) */}
      <section className="grid grid-cols-2 gap-3 sm:gap-4">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, delay: 0.04 }}
          className="hoor-sheen relative flex flex-col justify-between overflow-hidden rounded-[1.8rem] border-2 border-emerald-200/75 bg-gradient-to-br from-[#00B864] via-[#027C45] to-[#04412B] p-4 text-white shadow-[0_18px_38px_-14px_rgba(0,142,75,0.62)] sm:p-5"
        >
          <div aria-hidden="true" className="hoor-lattice pointer-events-none absolute inset-0 opacity-65" />
          <svg
            aria-hidden="true"
            viewBox="0 0 80 80"
            className="pointer-events-none absolute -bottom-5 -right-5 h-24 w-24 text-white/10 sm:h-28 sm:w-28"
            fill="currentColor"
          >
            <path d="M52 12A28 28 0 1 0 64 56A22 22 0 1 1 52 12Z" />
          </svg>
          <div className="relative z-10 flex items-start justify-between gap-2">
            <div className="min-w-0">
              <span className="inline-flex items-center gap-1 text-[10px] font-extrabold uppercase tracking-wider text-emerald-100 sm:text-xs sm:normal-case sm:tracking-normal">
                Deposit Balance
              </span>
              <div className="mt-1.5 truncate text-xl font-extrabold leading-tight tracking-tight text-white drop-shadow-sm sm:text-3xl">
                <AnimatedPKR value={user.deposit_balance} />
              </div>
              <p className="mt-1 hidden text-xs text-emerald-100/90 sm:block">
                Ready for investment plans
              </p>
            </div>
            <div className="shrink-0">
              <Icon3DDeposit size={36} className="!rounded-xl !border-white/75 shadow-lg sm:!h-12 sm:!w-12 sm:!rounded-2xl" />
            </div>
          </div>

          <button
            type="button"
            onClick={() => onNavigate('deposit')}
            className="relative z-10 mt-4 inline-flex min-h-[42px] w-full items-center justify-center gap-1 whitespace-nowrap rounded-xl bg-white px-2.5 text-xs font-extrabold text-[#045F36] shadow-md transition hover:bg-amber-50 active:scale-[0.97]"
          >
            <span>Add Deposit</span>
            <ArrowUpRight className="h-3.5 w-3.5 shrink-0" />
          </button>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, delay: 0.07 }}
          className="hoor-sheen relative flex flex-col justify-between overflow-hidden rounded-[1.8rem] border-2 border-amber-300/75 bg-gradient-to-br from-[#2377EA] via-[#0B409C] to-[#051F4E] p-4 text-white shadow-[0_18px_38px_-14px_rgba(11,64,156,0.62)] sm:p-5"
        >
          <div aria-hidden="true" className="hoor-lattice pointer-events-none absolute inset-0 opacity-65" />
          <svg
            aria-hidden="true"
            viewBox="0 0 80 80"
            className="pointer-events-none absolute -bottom-4 -right-4 h-24 w-24 text-amber-200/12 sm:h-28 sm:w-28"
            fill="currentColor"
          >
            <path d="M12 60L8 26L28 40L40 14L52 40L72 26L68 60H12Z" />
          </svg>
          <div className="relative z-10 flex items-start justify-between gap-2">
            <div className="min-w-0">
              <span className="inline-flex items-center gap-1 text-[10px] font-extrabold uppercase tracking-wider text-amber-200 sm:text-xs sm:normal-case sm:tracking-normal">
                Wallet Balance
              </span>
              <div className="mt-1.5 truncate text-xl font-extrabold leading-tight tracking-tight text-white drop-shadow-sm sm:text-3xl">
                <AnimatedPKR value={user.wallet_balance} />
              </div>
              <p className="mt-1 hidden text-xs text-sky-100/90 sm:block">
                Daily profit &amp; commissions
              </p>
            </div>
            <div className="shrink-0">
              <Icon3DWithdraw size={36} className="!rounded-xl !border-amber-200/85 shadow-lg sm:!h-12 sm:!w-12 sm:!rounded-2xl" />
            </div>
          </div>

          <button
            type="button"
            onClick={() => onNavigate('withdraw')}
            className="relative z-10 mt-4 inline-flex min-h-[42px] w-full items-center justify-center gap-1 whitespace-nowrap rounded-xl bg-gradient-to-r from-[#FFE374] via-[#F5C542] to-[#E6A619] px-2.5 text-xs font-extrabold text-[#0A1F44] shadow-md transition hover:brightness-105 active:scale-[0.97]"
          >
            <span>Withdraw</span>
            <ArrowUpRight className="h-3.5 w-3.5 shrink-0" />
          </button>
        </motion.div>
      </section>

      {/* 3. Urdu Free PKR WhatsApp Channel Banner (Dynamic Live Status) */}
      <motion.button
        type="button"
        dir="rtl"
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3, delay: 0.09 }}
        whileTap={{ scale: 0.985 }}
        onClick={onOpenFreeReward}
        className="hoor-sheen flex w-full items-center justify-between gap-3 overflow-hidden rounded-[1.8rem] border-2 border-emerald-300 bg-gradient-to-r from-[#0E7C3A] via-[#1FA855] to-[#0B409C] px-4 py-3.5 text-right text-white shadow-[0_18px_36px_-16px_rgba(0,142,75,0.62)] sm:px-5"
      >
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border-2 border-amber-300 bg-white/18 shadow-inner">
            <MessageCircle className="h-6 w-6 text-amber-200" />
          </div>
          <div className="min-w-0">
            <p className="flex items-center gap-1 text-[11px] font-bold text-amber-200">
              <CrescentStarMark size={13} />
              <span>
                {rewardStatus === 'approved'
                  ? 'انعام حاصل ہو چکا ہے'
                  : rewardStatus === 'pending'
                    ? 'اسکرین شاٹ زیر التوا ہے'
                    : 'واٹس ایپ چینل فالو انعام'}
              </span>
            </p>
            <p className="truncate text-base font-extrabold sm:text-lg">
              گیٹ فری {formatPKR(freeRewardAmount)}
            </p>
            <p className="truncate text-[11px] text-emerald-50/95">
              {rewardStatus === 'approved'
                ? 'ہمارا واٹس ایپ چینل دیکھنے کے لیے کلک کریں'
                : rewardStatus === 'pending'
                  ? 'ایڈمن تصدیق کے بعد انعام والٹ میں شامل ہوگا'
                  : rewardStatus === 'rejected'
                    ? 'پچھلا اسکرین شاٹ مسترد ہوا، دوبارہ اپلوڈ کریں'
                    : 'چینل فالو کر کے اسکرین شاٹ اپلوڈ کریں اور مفت انعام پائیں'}
            </p>
          </div>
        </div>
        <span className="shrink-0 rounded-xl bg-gradient-to-r from-[#FFE374] to-[#F0B323] px-3 py-2 text-xs font-extrabold text-[#0A1F44] shadow-sm">
          {rewardStatus === 'approved'
            ? 'چینل کھولیں'
            : rewardStatus === 'pending'
              ? 'سبمٹڈ'
              : 'حاصل کریں'}
        </span>
      </motion.button>

      {/* 3B. Grand 3D Lucky Draw Spotlight Banner */}
      <motion.button
        type="button"
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3, delay: 0.1 }}
        whileTap={{ scale: 0.985 }}
        onClick={() => onNavigate('lucky-draw')}
        className="hoor-sheen flex w-full items-center justify-between gap-3 overflow-hidden rounded-[1.8rem] border-2 border-amber-300/80 bg-gradient-to-r from-[#061B3F] via-[#0B409C] to-[#007A43] px-4 py-3.5 text-left text-white shadow-[0_18px_38px_-16px_rgba(11,64,156,0.58)] sm:px-5"
      >
        <div className="flex min-w-0 items-center gap-3">
          <div className="shrink-0">
            <Icon3DCrown size={46} className="!rounded-2xl shadow-lg" />
          </div>
          <div className="min-w-0">
            <p className="flex items-center gap-1 text-[10.5px] font-extrabold uppercase tracking-wider text-amber-300">
              <Sparkles className="h-3.5 w-3.5" />
              <span>Interactive 3D Showroom · 15 Days</span>
            </p>
            <p className="truncate text-base font-extrabold sm:text-lg">
              Grand Lucky Draw — Rs 100 Ticket
            </p>
            <p className="truncate text-[11px] text-sky-100/90">
              Gold · Laptop · Mobile · Washer — 3 Winners!
            </p>
          </div>
        </div>
        <span className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-gradient-to-r from-[#FFE374] to-[#F0B323] px-3 py-2 text-xs font-extrabold text-[#0A1F44] shadow-sm">
          <span>Enter 3D</span>
          <ChevronRight className="h-3.5 w-3.5" />
        </span>
      </motion.button>

      {/* 4. Quick Actions Dock (includes Free PKR & Certificates!) */}
      <motion.section
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3, delay: 0.11 }}
        className="overflow-hidden rounded-[2rem] border border-white/95 bg-white/96 shadow-[0_18px_40px_-22px_rgba(10,31,68,0.22)]"
      >
        <div className="hoor-heritage-bar h-1 w-full" />
        <div className="p-4 sm:p-5">
          <div className="mb-3 flex items-center justify-between px-1">
            <div className="flex items-center gap-2">
              <CrescentStarMark size={16} />
              <h2 className="text-sm font-extrabold text-[#0A1F44] sm:text-base">Quick Actions</h2>
            </div>
            <span className="text-[11px] font-extrabold text-[#007A43]">Instant Access</span>
          </div>
          <div className="grid grid-cols-4 gap-2 sm:grid-cols-8 sm:gap-2.5">
            {quickActions.map((act) => (
              <motion.button
                key={act.key}
                type="button"
                whileHover={{ y: -3, scale: 1.04 }}
                whileTap={{ scale: 0.94 }}
                onClick={act.onClick}
                className={`flex flex-col items-center gap-1.5 rounded-2xl border border-white/80 bg-gradient-to-b from-[#F8FBFF] to-white p-2 text-center shadow-sm ring-1 ring-[#0B409C]/6 transition hover:shadow-md ${act.accent}`}
              >
                {act.icon}
                <span className="whitespace-nowrap text-[10.5px] font-extrabold tracking-tight text-[#0A1F44] sm:text-[11px]">
                  {act.label}
                </span>
              </motion.button>
            ))}
          </div>
        </div>
      </motion.section>

      {/* 5. Dual Feature Spotlight Banners */}
      <section className="grid gap-3 sm:grid-cols-2 sm:gap-4">
        <button
          type="button"
          onClick={() => onNavigate('plans')}
          className="hoor-sheen flex items-center justify-between gap-3 overflow-hidden rounded-[1.75rem] border border-amber-300/70 bg-gradient-to-r from-[#062458] via-[#0B409C] to-[#0E5D47] p-4 text-left text-white shadow-[0_16px_34px_-18px_rgba(11,64,156,0.55)] transition hover:-translate-y-0.5"
        >
          <div className="flex min-w-0 items-center gap-3">
            <Icon3DCrown size={44} className="!rounded-2xl shadow-lg" />
            <div className="min-w-0">
              <p className="text-[10px] font-extrabold uppercase tracking-wider text-amber-200">
                Daily Returns
              </p>
              <p className="truncate text-sm font-extrabold text-white sm:text-base">
                Upgrade NFT Plan Vaults
              </p>
              <p className="truncate text-[11px] text-sky-100/90">
                Instant &amp; 24h earning cycles
              </p>
            </div>
          </div>
          <ChevronRight className="h-5 w-5 shrink-0 text-amber-200" />
        </button>

        <button
          type="button"
          onClick={() => onNavigate('team')}
          className="hoor-sheen flex items-center justify-between gap-3 overflow-hidden rounded-[1.75rem] border border-emerald-300/80 bg-gradient-to-r from-[#007A43] via-[#009954] to-[#0B409C] p-4 text-left text-white shadow-[0_16px_34px_-18px_rgba(0,142,75,0.52)] transition hover:-translate-y-0.5"
        >
          <div className="flex min-w-0 items-center gap-3">
            <Icon3DRefer size={44} className="!rounded-2xl !border-amber-200/80 shadow-lg" />
            <div className="min-w-0">
              <p className="text-[10px] font-extrabold uppercase tracking-wider text-amber-200">
                3-Level Rewards
              </p>
              <p className="truncate text-sm font-extrabold text-white sm:text-base">
                Invite &amp; Grow Your Team
              </p>
              <p className="truncate text-[11px] text-emerald-50/90">
                {settings.referral_l1_percent}% · {settings.referral_l2_percent}% · {settings.referral_l3_percent}% commission
              </p>
            </div>
          </div>
          <ChevronRight className="h-5 w-5 shrink-0 text-amber-200" />
        </button>
      </section>

      {/* 6. Active Investment Plans (Stats Strip & Recent Activity strictly removed!) */}
      <section className="space-y-3">
        <div className="flex items-center justify-between px-1">
          <div className="flex items-center gap-2">
            <Icon3DPlans size={30} className="!rounded-xl" />
            <h2 className="text-base font-extrabold text-[#0A1F44] sm:text-lg">Active Plans</h2>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('plans')}
            className="inline-flex items-center gap-0.5 rounded-xl bg-white/96 px-3 py-1.5 text-xs font-extrabold text-[#0B409C] shadow-sm transition hover:bg-white hover:text-emerald-700"
          >
            <span>All Plans</span>
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>

        {loading ? (
          <LoadingSkeleton rows={2} />
        ) : activePlans.length === 0 ? (
          <div className="flex flex-col items-center justify-between gap-4 rounded-[2rem] border-2 border-amber-200/85 bg-white/97 p-5 text-center shadow-[0_16px_36px_-20px_rgba(10,31,68,0.2)] sm:flex-row sm:text-left">
            <div className="flex items-center gap-3.5">
              <img
                src={HOOR_PLAN_FALLBACK}
                alt=""
                referrerPolicy="no-referrer"
                className="h-16 w-16 shrink-0 rounded-2xl border-2 border-amber-300/80 object-cover shadow-md"
              />
              <div>
                <h3 className="text-sm font-extrabold text-[#0A1F44]">Start Your First NFT Plan</h3>
                <p className="mt-0.5 text-xs text-[#4C6488]">
                  Top up your Deposit Balance and activate a plan to unlock daily PKR returns.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('plans')}
              className="hoor-btn-emerald min-h-[44px] shrink-0 whitespace-nowrap rounded-xl px-5 text-xs font-extrabold"
            >
              Browse Plans
            </button>
          </div>
        ) : (
          <div className="grid gap-3.5 lg:grid-cols-2">
            {activePlans.map((plan) => {
              const daysPaid = Number(plan.days_paid || 0);
              const duration = Math.max(1, Number(plan.duration_days || 1));
              const remaining = Math.max(0, duration - daysPaid);
              const pct = Math.min(100, Math.round((daysPaid / duration) * 100));

              return (
                <div
                  key={plan.id}
                  className="overflow-hidden rounded-[1.85rem] bg-gradient-to-br from-[#00A859]/35 via-[#1B6DE2]/25 to-[#F0B323]/45 p-[1.5px] shadow-[0_16px_36px_-20px_rgba(10,31,68,0.22)]"
                >
                  <div className="rounded-[1.78rem] bg-white/97 p-4 sm:p-5">
                    <div className="flex items-start gap-3.5">
                      <img
                        src={plan.plan_image_url || HOOR_PLAN_FALLBACK}
                        alt={plan.plan_name}
                        referrerPolicy="no-referrer"
                        onError={(e) => {
                          (e.currentTarget as HTMLImageElement).src = HOOR_PLAN_FALLBACK;
                        }}
                        className="h-16 w-16 shrink-0 rounded-2xl border-2 border-amber-300/80 object-cover shadow-md"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <h3 className="truncate text-sm font-extrabold text-[#0A1F44] sm:text-base">
                            {plan.plan_name}
                          </h3>
                          <StatusIndicator status={plan.status} />
                        </div>
                        <p className="mt-0.5 text-xs font-semibold text-[#546E94] tabular-nums">
                          {formatPKR(plan.price)} · Daily {formatPKR(plan.daily_earning)}
                        </p>
                        <div className="mt-1.5 inline-flex items-center gap-1 rounded-lg bg-[#EEF5FC] px-2.5 py-0.5 text-[11px] font-bold text-[#0B409C]">
                          <Clock className="h-3 w-3 shrink-0" />
                          <span>Next: {formatCountdown(plan.next_earning_at)}</span>
                        </div>
                      </div>
                    </div>

                    <div className="mt-3.5 grid grid-cols-3 gap-2 border-t border-[#0B409C]/10 pt-3 text-xs">
                      <div>
                        <p className="text-[#546E94]">Earned</p>
                        <p className="mt-0.5 font-extrabold text-emerald-700 tabular-nums">
                          {formatPKR(plan.total_earned)}
                        </p>
                      </div>
                      <div>
                        <p className="text-[#546E94]">Remaining</p>
                        <p className="mt-0.5 font-extrabold text-[#0A1F44] tabular-nums">{remaining} days</p>
                      </div>
                      <div className="text-right">
                        <p className="text-[#546E94]">Total Return</p>
                        <p className="mt-0.5 font-extrabold text-[#B87A05] tabular-nums">
                          {formatPKR(plan.total_return)}
                        </p>
                      </div>
                    </div>

                    <div className="mt-3">
                      <div className="mb-1 flex items-center justify-between text-[11px] font-bold text-[#546E94] tabular-nums">
                        <span>Progress ({daysPaid}/{duration} days)</span>
                        <span className="text-[#0B409C]">{pct}%</span>
                      </div>
                      <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#E5EEF9]">
                        <div
                          style={{ width: `${pct}%` }}
                          className="hoor-progress-shimmer relative h-full overflow-hidden rounded-full bg-gradient-to-r from-[#00A859] via-[#1B6DE2] to-[#F0B323]"
                        />
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <CertificatesModal
        open={certsOpen}
        onClose={() => setCertsOpen(false)}
        settings={settings}
      />
    </div>
  );
}
