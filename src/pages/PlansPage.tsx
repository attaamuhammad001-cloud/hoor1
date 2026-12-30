import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { ArrowRight, Clock, Layers, TrendingUp, Wallet, Zap } from 'lucide-react';
import { api, formatPKR, HOOR_PLAN_FALLBACK } from '../lib/api';
import type { AppRoute, Plan, User } from '../types';
import { Icon3DDeposit, Icon3DPlans } from '../components/Icons3D';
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
    <div className="space-y-4 pb-10">
      {/* Compact Header Strip */}
      <motion.section
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
        className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#062458] via-[#0B409C] to-[#007A43] p-4 text-white shadow-[0_16px_36px_-18px_rgba(10,31,68,0.45)] sm:px-5 sm:py-4"
      >
        <div className="hoor-heritage-bar absolute inset-x-0 top-0 h-1" />
        <div className="flex flex-wrap items-center justify-between gap-3 pt-0.5">
          <div className="flex items-center gap-3">
            <Icon3DPlans size={44} className="!rounded-xl !border-amber-200/80 shadow" />
            <div>
              <h1 className="text-lg font-extrabold tracking-tight text-white sm:text-xl">
                Investment Plans
              </h1>
              <p className="text-[11px] font-medium text-sky-100/90">
                Daily PKR returns · Instant &amp; 24h cycle vaults
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onNavigate('deposit')}
            className="flex min-h-[44px] items-center gap-2 rounded-2xl border border-white/25 bg-white/14 px-3.5 py-1.5 text-left transition hover:bg-white/22 active:scale-[0.98]"
          >
            <Icon3DDeposit size={28} className="!rounded-lg !border-amber-200/80" />
            <div>
              <p className="flex items-center gap-1 text-[10px] font-bold text-amber-200">
                <Wallet className="h-3 w-3" />
                <span>Deposit Balance</span>
              </p>
              <p className="tabular-nums text-sm font-extrabold text-white">
                {formatPKR(user.deposit_balance)}
              </p>
            </div>
          </button>
        </div>
      </motion.section>

      {/* Segmented Cycle Filter Bar */}
      {plans.length > 0 && (
        <div className="grid grid-cols-3 gap-1.5 rounded-2xl border border-[#0B409C]/10 bg-white/95 p-1.5 shadow-sm">
          {[
            { key: 'all' as const, label: `All (${plans.length})`, icon: <Layers className="h-3.5 w-3.5" /> },
            { key: 'instant' as const, label: `Instant (${instantCount})`, icon: <Zap className="h-3.5 w-3.5" /> },
            { key: 'after_24h' as const, label: `24h (${cycleCount})`, icon: <Clock className="h-3.5 w-3.5" /> },
          ].map((item) => {
            const active = filter === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setFilter(item.key)}
                className={`inline-flex min-h-[40px] items-center justify-center gap-1.5 whitespace-nowrap rounded-xl px-2 text-xs font-extrabold transition ${
                  active
                    ? 'bg-gradient-to-r from-[#00A859] to-[#0B409C] text-white shadow-sm'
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

      {/* Compact Normal-Sized Plan Cards Grid */}
      {loading ? (
        <LoadingSkeleton rows={3} />
      ) : filteredPlans.length === 0 ? (
        <div className="rounded-3xl border border-[#0B409C]/10 bg-white/97 p-8 text-center shadow-sm">
          <img
            src={HOOR_PLAN_FALLBACK}
            alt="Investment plan placeholder"
            referrerPolicy="no-referrer"
            className="mx-auto mb-3 h-24 w-24 rounded-2xl border border-amber-300/70 object-cover shadow"
          />
          <h2 className="text-base font-extrabold text-[#0A1F44]">
            {plans.length === 0 ? 'No Plans Published Yet' : 'No Plans in This Filter'}
          </h2>
          <p className="mx-auto mt-1 max-w-sm text-xs text-[#4C6488]">
            {plans.length === 0
              ? 'Investment plans added from the Admin Panel will appear here automatically.'
              : 'Switch back to All to see every available plan.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {filteredPlans.map((plan, idx) => {
            const canAfford = user.deposit_balance >= plan.price;
            const shortfall = Math.max(0, plan.price - user.deposit_balance);
            const roiPct = plan.price > 0 ? Math.round((plan.total_return / plan.price) * 100) : 0;
            const netProfit = Math.max(0, plan.total_return - plan.price);
            const isInstant = plan.first_earning_type === 'instant';

            return (
              <motion.article
                key={plan.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.2, delay: Math.min(idx * 0.03, 0.18) }}
                className="flex flex-col justify-between rounded-2xl border border-[#0B409C]/12 bg-white p-3.5 shadow-[0_10px_24px_-16px_rgba(10,31,68,0.28)] transition hover:border-emerald-400/70 hover:shadow-[0_14px_28px_-14px_rgba(0,142,75,0.28)]"
              >
                {/* Top Compact Header Row: Thumbnail + Title + Price */}
                <div className="flex items-center gap-3">
                  <img
                    src={plan.image_url || HOOR_PLAN_FALLBACK}
                    alt={plan.name}
                    referrerPolicy="no-referrer"
                    onError={(e) => {
                      (e.currentTarget as HTMLImageElement).src = HOOR_PLAN_FALLBACK;
                    }}
                    className="h-14 w-14 shrink-0 rounded-xl border border-amber-300/70 bg-[#08204B] object-cover shadow-sm"
                  />

                  <div className="min-w-0 flex-1">
                    <h2 className="truncate text-sm font-extrabold text-[#0A1F44]">
                      {plan.name}
                    </h2>
                    <div className="mt-0.5 flex items-center gap-1.5 text-[11px] font-semibold text-[#546E94]">
                      <span className={isInstant ? 'text-emerald-700' : 'text-[#0B409C]'}>
                        {isInstant ? 'Instant' : '24h Cycle'}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">{plan.duration_days} Days</span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums text-[#A56A00]">{roiPct}% ROI</span>
                    </div>
                  </div>

                  <div className="shrink-0 text-right">
                    <p className="text-[10px] font-bold text-[#546E94]">Price</p>
                    <p className="tabular-nums text-sm font-extrabold text-[#0A1F44]">
                      {formatPKR(plan.price)}
                    </p>
                  </div>
                </div>

                {/* Middle Clean 3-Stat Hairline Grid */}
                <div className="mt-3 grid grid-cols-3 divide-x divide-[#0B409C]/10 border-y border-[#0B409C]/10 py-2 text-center">
                  <div className="px-1">
                    <p className="text-[10px] font-semibold text-[#546E94]">Daily</p>
                    <p className="tabular-nums mt-0.5 text-xs font-extrabold text-emerald-700">
                      {formatPKR(plan.daily_earning)}
                    </p>
                  </div>
                  <div className="px-1">
                    <p className="text-[10px] font-semibold text-[#546E94]">Net Profit</p>
                    <p className="tabular-nums mt-0.5 inline-flex items-center justify-center gap-0.5 text-xs font-extrabold text-[#0B409C]">
                      <TrendingUp className="h-3 w-3 shrink-0" />
                      <span>{formatPKR(netProfit)}</span>
                    </p>
                  </div>
                  <div className="px-1">
                    <p className="text-[10px] font-semibold text-[#546E94]">Total Return</p>
                    <p className="tabular-nums mt-0.5 text-xs font-extrabold text-[#A56A00]">
                      {formatPKR(plan.total_return)}
                    </p>
                  </div>
                </div>

                {/* Bottom Action Row */}
                <div className="mt-3 flex items-center justify-between gap-2.5">
                  <span
                    className={`truncate text-[11px] font-bold tabular-nums ${
                      canAfford ? 'text-emerald-700' : 'text-[#546E94]'
                    }`}
                  >
                    {canAfford ? 'Ready to activate' : `Need ${formatPKR(shortfall)}`}
                  </span>

                  <button
                    type="button"
                    onClick={() => setSelectedPlan(plan)}
                    className={`inline-flex min-h-[40px] shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl px-4 text-xs font-extrabold transition active:scale-[0.98] ${
                      canAfford ? 'hoor-btn-emerald' : 'hoor-btn-royal'
                    }`}
                  >
                    <span>{canAfford ? 'Activate' : 'Deposit'}</span>
                    <ArrowRight className="h-3.5 w-3.5" />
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
                className="h-14 w-14 shrink-0 rounded-2xl border-2 border-amber-300/80 object-cover shadow-md"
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
