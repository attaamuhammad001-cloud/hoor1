import type { ReactNode } from 'react';
import { motion } from 'framer-motion';
import { ChevronRight } from 'lucide-react';
import { formatDateOnly } from '../lib/api';
import type { AppRoute, User } from '../types';
import {
  Icon3DBank,
  Icon3DCrown,
  Icon3DDeposit,
  Icon3DHeadset,
  Icon3DHistory,
  Icon3DLogout,
  Icon3DPlans,
  Icon3DPromo,
  Icon3DRefer,
  Icon3DShield,
  Icon3DWithdraw,
} from '../components/Icons3D';
import { NftAvatar } from '../components/NftAvatar';
import { CopyButton } from '../components/UI';

export function MorePage({
  user,
  onNavigate,
  onLogout,
}: {
  user: User;
  onNavigate: (route: AppRoute) => void;
  onLogout: () => void;
}) {
  const menuItems: Array<{
    route: AppRoute;
    label: string;
    subtitle: string;
    icon: ReactNode;
  }> = [
    { route: 'lucky-draw', label: '3D Lucky Draw', subtitle: 'Gold, Laptop, Mobile & Washer · Rs 100/ticket', icon: <Icon3DCrown size={44} /> },
    { route: 'tx-history', label: 'Transaction History', subtitle: 'All credits, debits, earnings & taxes', icon: <Icon3DHistory size={44} /> },
    { route: 'deposit-history', label: 'Deposit History', subtitle: 'Track deposit requests & screenshots', icon: <Icon3DDeposit size={44} /> },
    { route: 'withdraw-history', label: 'Withdrawal History', subtitle: 'Payouts, tax deducted & net amounts', icon: <Icon3DWithdraw size={44} /> },
    { route: 'promo', label: 'Promo Code', subtitle: 'Redeem bonus codes to Wallet Balance', icon: <Icon3DPromo size={44} /> },
    { route: 'my-plans', label: 'My Active Plans', subtitle: 'Daily earnings & completion progress', icon: <Icon3DPlans size={44} /> },
    { route: 'team', label: 'Refer / Team', subtitle: '3-level referrals & team details', icon: <Icon3DRefer size={44} /> },
    { route: 'bind-account', label: 'Bind Withdrawal Account', subtitle: 'Manage your payout account details', icon: <Icon3DBank size={44} /> },
    { route: 'support', label: 'Support / Help', subtitle: 'Get assistance with your account', icon: <Icon3DHeadset size={44} /> },
  ];

  return (
    <div className="mx-auto max-w-2xl space-y-5 pb-8">
      {/* Signature Royal-Emerald-Gold Profile Hero Card */}
      <motion.section
        initial={{ opacity: 0, y: 14, scale: 0.985 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.36, ease: [0.16, 1, 0.3, 1] }}
        className="overflow-hidden rounded-[2rem] bg-gradient-to-br from-[#00A859] via-[#1B6DE2] to-[#F0B323] p-[2.5px] shadow-[0_24px_54px_-22px_rgba(10,31,68,0.38)]"
      >
        <div className="hoor-sheen relative overflow-hidden rounded-[1.86rem] bg-gradient-to-br from-[#062458] via-[#0B409C] to-[#007A43] p-5 text-white sm:p-6">
          <div aria-hidden="true" className="hoor-lattice pointer-events-none absolute inset-0 opacity-40" />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-10 -top-10 h-44 w-44 rounded-full bg-[radial-gradient(circle,rgba(252,211,77,0.26)_0%,rgba(252,211,77,0)_70%)]"
          />
          <div className="relative z-10 flex flex-wrap items-center gap-4">
            <div className="relative shrink-0">
              <div className="hoor-avatar-ring absolute -inset-1.5 rounded-[1.6rem] bg-conic from-emerald-400 via-amber-300 to-sky-400 opacity-90" />
              <div className="relative rounded-[1.35rem] bg-white p-0.5 shadow-xl">
                <NftAvatar seed={user.avatar_seed} name={user.full_name} size={72} />
              </div>
            </div>
            <div className="min-w-0 flex-1">
              <h1 className="truncate text-xl font-extrabold text-white sm:text-2xl">{user.full_name}</h1>
              <p className="tabular-nums mt-0.5 text-sm font-semibold text-sky-100">{user.mobile}</p>
              <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-sky-100/90">
                <span>
                  Code: <strong className="rounded-md bg-white/15 px-1.5 py-0.5 font-mono text-amber-200">{user.refer_code}</strong>
                </span>
                <CopyButton
                  value={user.refer_code}
                  compact
                  label="Copy"
                  className="!border-white/30 !bg-white/95 !text-[#0B409C]"
                />
                <span aria-hidden="true">·</span>
                <span>Joined {formatDateOnly(user.created_at)}</span>
              </div>
            </div>
          </div>
        </div>
      </motion.section>

      {user.role === 'admin' && (
        <button
          type="button"
          onClick={() => onNavigate('admin')}
          className="hoor-sheen relative flex w-full items-center justify-between gap-3 overflow-hidden rounded-3xl border border-amber-300/45 bg-gradient-to-r from-[#0B409C] via-[#0F52B8] to-[#007A43] p-4 text-left text-white shadow-lg transition hover:scale-[1.01]"
        >
          <div aria-hidden="true" className="hoor-lattice pointer-events-none absolute inset-0 opacity-50" />
          <div className="relative z-10 flex items-center gap-3.5">
            <Icon3DShield size={44} />
            <div>
              <p className="text-sm font-extrabold text-amber-200">Open Admin Panel</p>
              <p className="text-xs text-sky-100/90">Sidebar dashboard for users, deposits, withdrawals &amp; settings</p>
            </div>
          </div>
          <ChevronRight className="relative z-10 h-5 w-5 text-amber-200" />
        </button>
      )}

      {/* Clean White Menu List with All AI-Generated 3D Icons */}
      <motion.section
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.34, delay: 0.08 }}
        className="hoor-glass overflow-hidden rounded-[2rem]"
      >
        <div className="hoor-heritage-bar h-1 w-full" />
        <div className="divide-y divide-[#0B409C]/8">
        {menuItems.map((item, idx) => (
          <motion.button
            key={item.route}
            type="button"
            initial={{ opacity: 0, x: -12 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.25, delay: 0.03 * idx }}
            whileHover={{ x: 4 }}
            whileTap={{ scale: 0.985 }}
            onClick={() => onNavigate(item.route)}
            className="group flex min-h-[70px] w-full items-center justify-between gap-3 px-4 py-3 text-left transition hover:bg-gradient-to-r hover:from-[#F3F8FF] hover:to-emerald-50/40 sm:px-5"
          >
            <div className="flex min-w-0 items-center gap-3.5">
              <div className="transition-transform duration-200 group-hover:scale-105 group-hover:-rotate-3">
                {item.icon}
              </div>
              <div className="min-w-0">
                <p className="truncate text-sm font-extrabold text-[#0A1F44]">{item.label}</p>
                <p className="truncate text-xs text-[#546E94]">{item.subtitle}</p>
              </div>
            </div>
            <ChevronRight className="h-4 w-4 shrink-0 text-[#7C93B5] transition-transform duration-200 group-hover:translate-x-1 group-hover:text-emerald-700" />
          </motion.button>
        ))}

        <button
          type="button"
          onClick={onLogout}
          className="flex min-h-[70px] w-full items-center justify-between gap-3 px-4 py-3 text-left transition hover:bg-rose-50 sm:px-5"
        >
          <div className="flex items-center gap-3.5">
            <Icon3DLogout size={44} />
            <div>
              <p className="text-sm font-extrabold text-rose-700">Logout</p>
              <p className="text-xs text-rose-600/80">Sign out from your account</p>
            </div>
          </div>
          <ChevronRight className="h-4 w-4 shrink-0 text-rose-500" />
        </button>
        </div>
      </motion.section>
    </div>
  );
}
