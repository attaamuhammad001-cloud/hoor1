import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { ArrowRight, CalendarDays, Clock, Crown, Flame, Sparkles, TrendingUp, Wallet, Zap } from 'lucide-react';
import { api, formatPKR, HOOR_PLAN_FALLBACK } from '../lib/api';
import type { AppRoute, Plan, User } from '../types';
import { CrescentStarMark, Icon3DDeposit, Icon3DPlans, Icon3DTrophy } from '../components/Icons3D';
import { LoadingSkeleton, ModalSheet } from '../components/UI';

export function PlansPage({
  user,
  onUserUpdate,
  onNavigate,
  notify,
}: {
  user: User;
  onUserUpdate: (u: User) => void;
  onNavigate: (route: AppRoute) => void;
  notify: (msg: string, type?: 'success' | 'error') => void;
}) {
  const [plans, setPlans] = useState<Plan[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<'all' | 'instant' | 'after_24h'>('all');
  const [selectedPlan, setSelectedPlan] = useState<Plan | null>(null);
  const [activating, setActivating] = useState(false);

  const loadPlans = async () => {
    setLoading(true);
    try {
      const res = await api<{ plans: Plan[] }>('/api/plans');
      setPlans(res.plans || []);
    } catch (err: any) {
      notify(err.message || 'Could not load plans.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadPlans();
  }, []);

  const handleActivate = async () => {
    if (!selectedPlan) return;
    setActivating(true);
    try {
      const res = await api<{ user: User; instant_earning_credited: number }>(
        `/api/plans/${selectedPlan.id}/activate`,
        { method: 'POST' },
      );
      onUserUpdate(res.user);
      const instantNote =
        res.instant_earning_credited > 0
          ? ` First earning of ${formatPKR(res.instant_earning_credited)} credited instantly to your Wallet Balance!`
          : ' Your first earning will be credited after 24 hours.';
      notify(`${selectedPlan.name} activated!${instantNote}`, 'success');
      setSelectedPlan(null);
      onNavigate('dashboard');
    } catch (err: any) {
      notify(err.message || 'Could not activate plan.', 'error');
    } finally {
      setActivating(false);
    }
  };

  const filteredPlans = plans.filter((p) => {
    if (filter === 'all') return true;
    return p.first_earning_type === filter;
  });

  const instantCount = plans.filter((p) => p.first_earning_type === 'instant').length;
  const cycleCount = plans.filter((p) => p.first_earning_type !== 'instant').length;

  return (
    <div className="space-y-4 pb-10 sm:space-y-5">
      {/* 1. 3D Royal-Emerald-Gold Header Showcase */}
      <motion.div
        initial={{ opacity: 0, y: 12, scale: 0.985 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
        className="overflow-hidden rounded-[2rem] border-b-[6px] border-b-[#051B42] bg-gradient-to-br from-[#00C86B] via-[#1B6DE2] to-[#F0B323] p-[2.5px] shadow-[0_22px_48px_-20px_rgba(10,31,68,0.42)]"
      >
        <div className="hoor-sheen relative overflow-hidden rounded-[1.82rem] bg-gradient-to-br from-[#062458] via-[#0B409C] to-[#007A43] p-4 text-white sm:px-6 sm:py-5">
          <div aria-hidden="true" className="hoor-lattice pointer-events-none absolute inset-0 opacity-35" />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-12 -top-12 h-48 w-48 rounded-full bg-[radial-gradient(circle,rgba(252,211,77,0.28)_0%,transparent_70%)]"
          />

          <div className="relative z-10 flex flex-wrap items-center justify-between gap-3.5">
            <div className="flex items-center gap-3.5">
              <div className="rounded-2xl border-b-[3px] border-b-amber-500 ring-2 ring-amber-300/80 shadow-lg">
                <Icon3DPlans size={50} />
              </div>
              <div>
                <p className="inline-flex items-center gap-1 text-[11px] font-extrabold text-amber-200">
                  <CrescentStarMark size={13} />
                  <span>Premium NFT Vaults</span>
                </p>
                <h1 className="text-xl font-extrabold tracking-tight text-white sm:text-2xl">
                  Investment Plans
                </h1>
                <p className="text-[11px] text-sky-100/90 sm:text-xs">
                  Daily guaranteed PKR payouts · Instant &amp; 24h cycles
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => onNavigate('deposit')}
              className="flex items-center gap-2.5 rounded-2xl border border-white/30 border-b-[4px] border-b-emerald-900/50 bg-white/15 px-3.5 py-2 text-left transition hover:bg-white/22 active:translate-y-0.5"
            >
              <Icon3DDeposit size={34} className="!rounded-xl !border-amber-200/80" />
              <div>
                <p className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wide text-amber-200">
                  <Wallet className="h-3 w-3" />
                  <span>Deposit Balance</span>
                </p>
                <p className="tabular-nums text-sm font-extrabold text-white sm:text-base">
                  {formatPKR(user.deposit_balance)}
                </p>
              </div>
            </button>
          </div>
        </div>
      </motion.div>

      {/* 2. Sleek Cycle Filter Switcher */}
      {plans.length > 0 && (
        <div className="grid grid-cols-3 gap-2 rounded-2xl border border-white border-b-[4px] border-b-[#0B409C]/15 bg-white/95 p-1.5 shadow-[0_12px_28px_-16px_rgba(10,31,68,0.2)]">
          {[
            { key: 'all' as const, label: `All (${plans.length})`, icon: <Crown className="h-3.5 w-3.5" /> },
            { key: 'instant' as const, label: `Instant (${instantCount})`, icon: <Zap className="h-3.5 w-3.5" /> },
            { key: 'after_24h' as const, label: `24h (${cycleCount})`, icon: <Clock className="h-3.5 w-3.5" /> },
          ].map((item) => {
            const active = filter === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setFilter(item.key)}
                className={`inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl px-2 text-xs font-extrabold transition ${
                  active
                    ? 'border-b-[3px] border-b-[#045F36] bg-gradient-to-r from-[#00A859] via-[#0B66B8] to-[#0B409C] text-white shadow-sm'
                    : 'text-[#476082] hover:bg-[#F0F6FD] hover:text-[#0A1F44]'
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      )}

      {/* 3. Redesigned 3D Collectible NFT Plan Cards */}
      {loading ? (
        <LoadingSkeleton rows={3} />
      ) : filteredPlans.length === 0 ? (
        <div className="rounded-[2rem] border border-white border-b-[5px] border-b-[#0B409C]/15 bg-white/97 p-10 text-center shadow-lg">
          <img
            src={HOOR_PLAN_FALLBACK}
            alt=""
            referrerPolicy="no-referrer"
            className="mx-auto mb-4 h-36 w-48 rounded-3xl border-2 border-amber-300/70 object-cover shadow-md"
          />
          <h2 className="text-lg font-extrabold text-[#0A1F44]">
            {plans.length === 0 ? 'No Plans Published Yet' : 'No Plans in This Category'}
          </h2>
          <p className="mx-auto mt-1 max-w-sm text-sm text-[#4C6488]">
            {plans.length === 0
              ? 'Once the administrator creates investment plans in the Admin Panel, they will appear here automatically.'
              : 'Switch back to All to explore every available NFT investment vault.'}
          </p>
        </div>
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {filteredPlans.map((plan, idx) => {
            const canAfford = user.deposit_balance >= plan.price;
            const shortfall = Math.max(0, plan.price - user.deposit_balance);
            const roiPct = plan.price > 0 ? Math.round((plan.total_return / plan.price) * 100) : 0;
            const netProfit = Math.max(0, plan.total_return - plan.price);
            const isInstant = plan.first_earning_type === 'instant';

            return (
              <motion.article
                key={plan.id}
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.28, delay: idx * 0.04 }}
                whileHover={{ y: -5 }}
                className="group relative flex flex-col overflow-hidden rounded-[2rem] border-2 border-white border-b-[7px] border-b-[#0B409C]/25 bg-gradient-to-b from-white via-[#F9FCFF] to-[#F1F7FD] p-2.5 shadow-[0_22px_46px_-22px_rgba(10,31,68,0.34)] transition-all hover:border-amber-300 hover:border-b-[#027A44]"
              >
                {/* Top Metallic Accent Hairline */}
                <div className="hoor-heritage-bar absolute inset-x-6 top-0 h-1 rounded-b-full opacity-95" />

                {/* 3D Framed NFT Artwork Showcase */}
                <div className="relative mt-0.5 aspect-[16/10] w-full overflow-hidden rounded-[1.5rem] border border-[#0B409C]/15 bg-[#08204B] shadow-[inset_0_2px_8px_rgba(0,0,0,0.2)]">
                  <img
                    src={plan.image_url || HOOR_PLAN_FALLBACK}
                    alt={plan.name}
                    referrerPolicy="no-referrer"
                    onError={(e) => {
                      (e.currentTarget as HTMLImageElement).src = HOOR_PLAN_FALLBACK;
                    }}
                    className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#041433]/92 via-[#041433]/20 to-transparent" />

                  {/* Top Badges: Cycle Type + Gold 3D ROI Tag */}
                  <div className="absolute left-2.5 right-2.5 top-2.5 flex items-center justify-between gap-2">
                    <span
                      className={`inline-flex items-center gap-1 rounded-xl border border-white/35 px-2.5 py-1 text-[10.5px] font-extrabold shadow-md ${
                        isInstant
                          ? 'bg-gradient-to-r from-[#00A859] to-[#027A44] text-white'
                          : 'bg-[#07265C]/90 text-sky-100'
                      }`}
                    >
                      {isInstant ? (
                        <>
                          <Zap className="h-3 w-3 text-amber-300" />
                          <span>Instant Income</span>
                        </>
                      ) : (
                        <>
                          <Clock className="h-3 w-3 text-emerald-300" />
                          <span>24h Cycle</span>
                        </>
                      )}
                    </span>

                    <span className="inline-flex items-center gap-1 rounded-xl border-b-[2px] border-b-[#9A6503] bg-gradient-to-r from-[#FFE374] via-[#F5C542] to-[#E6A619] px-2.5 py-1 font-mono text-[10.5px] font-extrabold text-[#0A1F44] shadow-md tabular-nums">
                      <Flame className="h-3 w-3 text-[#B84A00]" />
                      <span>{roiPct}% ROI</span>
                    </span>
                  </div>

                  {/* Bottom Title + Days Pill */}
                  <div className="absolute bottom-2.5 left-3 right-3 flex items-end justify-between gap-2">
                    <div className="min-w-0">
                      <p className="flex items-center gap-1 text-[10px] font-bold text-amber-200/95">
                        <Sparkles className="h-3 w-3" />
                        <span>NFT Vault #{String(idx + 1).padStart(2, '0')}</span>
                      </p>
                      <h2 className="truncate text-lg font-extrabold leading-tight text-white drop-shadow">
                        {plan.name}
                      </h2>
                    </div>
                    <span className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-amber-300/45 bg-[#041433]/75 px-2.5 py-1 font-mono text-[11px] font-extrabold text-amber-200 tabular-nums">
                      <CalendarDays className="h-3 w-3" />
                      {plan.duration_days}d
                    </span>
                  </div>
                </div>

                {/* 3D Price & Daily Profit Split Deck */}
                <div className="flex flex-1 flex-col px-1.5 pb-1.5 pt-3">
                  <div className="grid grid-cols-2 gap-2">
                    <div className="rounded-2xl border border-[#0B409C]/12 border-b-[4px] border-b-[#0B409C]/25 bg-gradient-to-b from-white to-[#EEF5FE] p-2.5 text-center shadow-sm">
                      <p className="text-[10px] font-extrabold uppercase tracking-wide text-[#546E94]">
                        Plan Price
                      </p>
                      <p className="tabular-nums mt-0.5 text-base font-extrabold text-[#0A1F44] sm:text-lg">
                        {formatPKR(plan.price)}
                      </p>
                    </div>
                    <div className="rounded-2xl border border-emerald-200 border-b-[4px] border-b-emerald-500 bg-gradient-to-b from-white to-emerald-50/90 p-2.5 text-center shadow-sm">
                      <p className="text-[10px] font-extrabold uppercase tracking-wide text-emerald-800">
                        Daily Profit
                      </p>
                      <p className="tabular-nums mt-0.5 text-base font-extrabold text-emerald-700 sm:text-lg">
                        {formatPKR(plan.daily_earning)}
                      </p>
                    </div>
                  </div>

                  {/* 3D Extruded Total Return Gold Bar */}
                  <div className="mt-2.5 flex items-center justify-between gap-2 rounded-2xl border border-amber-300 border-b-[4px] border-b-amber-500 bg-gradient-to-r from-[#FFF9E3] via-white to-[#E9FBF2] px-3 py-2 shadow-sm">
                    <div className="flex items-center gap-2">
                      <Icon3DTrophy size={30} className="!rounded-lg" />
                      <div>
                        <p className="text-[10px] font-bold text-[#6C5214]">Total Return</p>
                        <p className="tabular-nums flex items-center gap-0.5 text-[10px] font-extrabold text-emerald-700">
                          <TrendingUp className="h-3 w-3" />
                          +{formatPKR(netProfit)} profit
                        </p>
                      </div>
                    </div>
                    <span className="tabular-nums text-base font-extrabold text-[#A56A00] sm:text-lg">
                      {formatPKR(plan.total_return)}
                    </span>
                  </div>

                  {/* Compact Meta Row */}
                  <div className="mt-2 flex items-center justify-between px-1 text-[10.5px] font-bold text-[#546E94]">
                    <span>Duration: <strong className="text-[#0A1F44]">{plan.duration_days} Days</strong></span>
                    <span className={canAfford ? 'text-emerald-700' : 'text-[#0B409C]'}>
                      {canAfford ? 'Ready to Activate' : `Need ${formatPKR(shortfall)} more`}
                    </span>
                  </div>

                  {/* 3D Tactile Action Button */}
                  <button
                    type="button"
                    onClick={() => setSelectedPlan(plan)}
                    className={`hoor-sheen mt-3 flex h-[48px] w-full items-center justify-center gap-2 rounded-2xl border-b-[4px] px-4 text-sm font-extrabold transition active:translate-y-[2px] ${
                      canAfford
                        ? 'hoor-btn-emerald border-b-[#034426]'
                        : 'hoor-btn-royal border-b-[#051B42]'
                    }`}
                  >
                    <span>{canAfford ? 'Activate Plan Now' : 'View & Deposit'}</span>
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </div>
              </motion.article>
            );
          })}
        </div>
      )}

      {/* Confirmation Modal (portaled directly to document.body above bottom nav!) */}
      <ModalSheet
        open={Boolean(selectedPlan)}
        onClose={() => setSelectedPlan(null)}
        title={selectedPlan ? `Confirm ${selectedPlan.name}` : 'Activate Plan'}
      >
        {selectedPlan && (
          <div className="space-y-4">
            <div className="flex items-center gap-3.5 border-b border-[#0B409C]/10 pb-3.5">
              <img
                src={selectedPlan.image_url || HOOR_PLAN_FALLBACK}
                alt={selectedPlan.name}
                referrerPolicy="no-referrer"
                onError={(e) => {
                  (e.currentTarget as HTMLImageElement).src = HOOR_PLAN_FALLBACK;
                }}
                className="h-16 w-16 shrink-0 rounded-2xl border-2 border-amber-300/80 object-cover shadow-md"
              />
              <div className="min-w-0">
                <p className="truncate text-base font-extrabold text-[#0A1F44]">{selectedPlan.name}</p>
                <p className="text-xs font-semibold text-[#4C6488] tabular-nums">
                  {formatPKR(selectedPlan.daily_earning)} daily × {selectedPlan.duration_days} days ={' '}
                  {formatPKR(selectedPlan.total_return)}
                </p>
              </div>
            </div>

            <div className="space-y-2.5 rounded-2xl border border-[#0B409C]/10 bg-[#F6FAFF] p-3.5 text-sm">
              <div className="flex justify-between">
                <span className="text-[#546E94]">Plan Price</span>
                <span className="tabular-nums font-extrabold text-[#0A1F44]">
                  {formatPKR(selectedPlan.price)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#546E94]">Your Deposit Balance</span>
                <span className="tabular-nums font-extrabold text-emerald-700">
                  {formatPKR(user.deposit_balance)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#546E94]">First Earning</span>
                <span className="font-bold text-[#0B409C]">
                  {selectedPlan.first_earning_type === 'instant' ? 'Instant' : 'After 24 Hours'}
                </span>
              </div>
            </div>

            {user.deposit_balance < selectedPlan.price ? (
              <div className="space-y-3 pt-1">
                <div className="rounded-2xl border border-amber-300 bg-amber-50 p-3 text-xs font-medium text-amber-900">
                  Insufficient Deposit Balance. You need{' '}
                  <strong className="tabular-nums">
                    {formatPKR(selectedPlan.price - user.deposit_balance)}
                  </strong>{' '}
                  more to activate this plan. Please deposit first.
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedPlan(null);
                    onNavigate('deposit');
                  }}
                  className="hoor-btn-gold h-[48px] w-full rounded-2xl border-b-[4px] border-b-[#9A6503] text-sm font-extrabold"
                >
                  Go to Deposit Page
                </button>
              </div>
            ) : (
              <button
                type="button"
                disabled={activating}
                onClick={() => void handleActivate()}
                className="hoor-btn-emerald h-[50px] w-full rounded-2xl border-b-[4px] border-b-[#034426] text-sm font-extrabold disabled:opacity-60"
              >
                {activating ? 'Activating…' : `Confirm & Pay ${formatPKR(selectedPlan.price)}`}
              </button>
            )}
          </div>
        )}
      </ModalSheet>
    </div>
  );
}
