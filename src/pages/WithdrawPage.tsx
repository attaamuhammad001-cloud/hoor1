import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { motion } from 'framer-motion';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  ChevronRight,
  Clock,
  Edit3,
  Receipt,
  ShieldCheck,
} from 'lucide-react';
import { api, formatDateTime, formatPKR } from '../lib/api';
import type { AppRoute, PaymentMethod, PublicSettings, User, WithdrawalRecord } from '../types';
import { CrescentStarMark, Icon3DBank, Icon3DHistory, Icon3DWithdraw } from '../components/Icons3D';
import { AnimatedPKR, LoadingSkeleton, ModalSheet, StatusIndicator } from '../components/UI';
import { MorphButton } from '../components/MorphButton';
import type { MorphButtonStatus } from '../components/MorphButton';
import { playReceiptChime, WithdrawalReceiptModal } from '../components/WithdrawalReceiptModal';

interface WithdrawInfo {
  wallet_balance: number;
  bound_account: {
    method_id: number | null;
    method_name: string;
    account_number: string;
    account_title: string;
  } | null;
  has_active_plan: boolean;
  active_plans_count: number;
  min_withdrawal: number;
  withdrawal_rules: string[];
  methods: PaymentMethod[];
}

export function WithdrawPage({
  user,
  settings,
  onUserUpdate,
  onNavigate,
  notify,
}: {
  user?: User;
  settings?: PublicSettings;
  onUserUpdate: (u: User) => void;
  onNavigate: (route: AppRoute) => void;
  notify: (msg: string, type?: 'success' | 'error') => void;
}) {
  const [info, setInfo] = useState<WithdrawInfo | null>(null);
  const [recentWithdrawals, setRecentWithdrawals] = useState<WithdrawalRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [amount, setAmount] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [bindOpen, setBindOpen] = useState(false);
  const [bindMethodId, setBindMethodId] = useState<number>(0);
  const [bindNumber, setBindNumber] = useState('');
  const [bindTitle, setBindTitle] = useState('');
  const [savingBind, setSavingBind] = useState(false);
  const [activeReceipt, setActiveReceipt] = useState<WithdrawalRecord | null>(null);
  const [receiptBtnMap, setReceiptBtnMap] = useState<Record<number, MorphButtonStatus>>({});

  const handleOpenReceipt = async (w: WithdrawalRecord) => {
    setReceiptBtnMap((prev) => ({ ...prev, [w.id]: 'loading' }));
    await new Promise((r) => window.setTimeout(r, 420));
    playReceiptChime();
    setReceiptBtnMap((prev) => ({ ...prev, [w.id]: 'success' }));
    await new Promise((r) => window.setTimeout(r, 420));
    setActiveReceipt(w);
    setReceiptBtnMap((prev) => ({ ...prev, [w.id]: 'idle' }));
  };

  const loadInfo = async () => {
    setLoading(true);
    try {
      const [data, historyRes] = await Promise.all([
        api<WithdrawInfo>('/api/withdrawals/info'),
        api<{ withdrawals: WithdrawalRecord[] }>('/api/withdrawals/my').catch(() => ({
          withdrawals: [],
        })),
      ]);
      setInfo(data);
      setRecentWithdrawals((historyRes.withdrawals || []).slice(0, 6));
      if (data.bound_account) {
        setBindMethodId(data.bound_account.method_id || data.methods[0]?.id || 0);
        setBindNumber(data.bound_account.account_number);
        setBindTitle(data.bound_account.account_title);
      } else if (data.methods.length > 0) {
        setBindMethodId((prev) => prev || data.methods[0].id);
      }
    } catch (err: any) {
      notify(err.message || 'Could not load withdrawal details.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadInfo();
  }, []);

  const handleSaveBind = async (e: FormEvent) => {
    e.preventDefault();
    if (!bindMethodId) {
      notify('Please select a withdrawal method.', 'error');
      return;
    }
    setSavingBind(true);
    try {
      const res = await api<{ user: User; message: string }>('/api/withdrawals/bind-account', {
        method: 'POST',
        body: JSON.stringify({
          method_id: bindMethodId,
          account_number: bindNumber.trim(),
          account_title: bindTitle.trim(),
        }),
      });
      onUserUpdate(res.user);
      notify(res.message, 'success');
      setBindOpen(false);
      // Immediately reload so first-time user automatically lands on the Withdraw page!
      await loadInfo();
    } catch (err: any) {
      notify(err.message || 'Failed to save withdrawal account.', 'error');
    } finally {
      setSavingBind(false);
    }
  };

  const handleSubmitWithdraw = async (e: FormEvent) => {
    e.preventDefault();
    const numeric = Number(amount);
    if (!Number.isFinite(numeric) || numeric <= 0) {
      notify('Please enter a valid withdrawal amount.', 'error');
      return;
    }
    setSubmitting(true);
    try {
      const res = await api<{ wallet_balance: number; message: string }>('/api/withdrawals', {
        method: 'POST',
        body: JSON.stringify({ amount: numeric }),
      });
      notify(res.message, 'success');
      setAmount('');
      await loadInfo();
      const me = await api<{ user: User }>('/api/auth/me');
      onUserUpdate(me.user);
    } catch (err: any) {
      notify(err.message || 'Withdrawal request failed.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading || !info) {
    return (
      <div className="mx-auto max-w-2xl space-y-5">
        <LoadingSkeleton rows={4} />
      </div>
    );
  }

  // STRICT REQUIREMENT:
  // If user has NOT bound a withdrawal account yet, show ONLY the Bind Account view (nothing else)!
  // Once bound, saving automatically transitions straight into the Withdraw page below.
  if (!info.bound_account) {
    return (
      <div className="mx-auto max-w-xl space-y-5 pb-36">
        <motion.div
          initial={{ opacity: 0, y: 14, scale: 0.985 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.36, ease: [0.16, 1, 0.3, 1] }}
          className="overflow-hidden rounded-[2rem] bg-gradient-to-br from-[#00A859] via-[#1B6DE2] to-[#F0B323] p-[2.5px] shadow-[0_24px_54px_-22px_rgba(10,31,68,0.34)]"
        >
          <div className="hoor-sheen relative overflow-hidden rounded-[1.86rem] bg-gradient-to-br from-[#062458] via-[#0B409C] to-[#007A43] p-4 text-white sm:p-5">
            <div aria-hidden="true" className="hoor-lattice pointer-events-none absolute inset-0 opacity-40" />
            <div className="relative z-10 flex items-center gap-3">
              <button
                type="button"
                data-no-morph="true"
                onClick={() => onNavigate('dashboard')}
                aria-label="Go back"
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-white/25 bg-white/15 text-white transition hover:bg-white/25"
              >
                <ArrowLeft className="h-5 w-5" />
              </button>
              <Icon3DBank size={48} className="!border-amber-200/80 shadow-lg" />
              <div className="min-w-0">
                <p className="flex items-center gap-1 text-[11px] font-bold text-amber-200">
                  <CrescentStarMark size={13} />
                  <span>First-Time Setup</span>
                </p>
                <h1 className="truncate text-lg font-extrabold tracking-tight text-white sm:text-xl">
                  Bind Withdrawal Account
                </h1>
                <p className="truncate text-xs text-sky-100/90">
                  Link your payout account to open withdrawals
                </p>
              </div>
            </div>
          </div>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          className="overflow-hidden rounded-[2rem] bg-gradient-to-br from-[#00A859] via-[#1B6DE2] to-[#F0B323] p-[1.5px] shadow-[0_22px_50px_-24px_rgba(10,31,68,0.24)]"
        >
          <div className="rounded-[1.9rem] bg-white/98">
          <div className="p-5 sm:p-6">
            {info.methods.length === 0 ? (
              <div className="rounded-2xl border border-amber-300 bg-amber-50 p-5 text-center text-sm font-medium text-amber-900">
                No withdrawal methods have been added by the Administrator yet. Please try again later.
              </div>
            ) : (
              <form onSubmit={handleSaveBind} className="space-y-5">
                <div>
                  <label className="mb-2.5 block text-xs font-extrabold text-[#0A1F44]">
                    1. Select Withdrawal Method
                  </label>
                  <div className="grid grid-cols-2 gap-3">
                    {info.methods.map((m) => {
                      const active = bindMethodId === m.id;
                      return (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => setBindMethodId(m.id)}
                          className={`relative flex min-h-[68px] items-center gap-2.5 rounded-2xl border-2 p-3 text-left transition active:scale-[0.98] ${
                            active
                              ? 'border-emerald-500 bg-emerald-50 shadow-[0_8px_20px_-10px_rgba(0,142,75,0.45)]'
                              : 'border-[#0B409C]/12 bg-[#F8FBFF] hover:border-[#0B409C]/35'
                          }`}
                        >
                          {m.logo_url ? (
                            <img
                              src={m.logo_url}
                              alt={m.name}
                              referrerPolicy="no-referrer"
                              className="h-10 w-10 shrink-0 rounded-xl border border-[#0B409C]/10 bg-white object-contain p-1"
                            />
                          ) : (
                            <Icon3DBank size={38} />
                          )}
                          <span className="truncate text-xs font-extrabold text-[#0A1F44]">
                            {m.name}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-extrabold text-[#0A1F44]">
                    2. Account Number
                  </label>
                  <input
                    type="text"
                    required
                    value={bindNumber}
                    onChange={(e) => setBindNumber(e.target.value)}
                    placeholder="e.g. 03001234567"
                    className="hoor-input tabular-nums h-12 w-full rounded-xl px-4 text-sm font-semibold"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-extrabold text-[#0A1F44]">
                    3. Account Holder Name
                  </label>
                  <input
                    type="text"
                    required
                    value={bindTitle}
                    onChange={(e) => setBindTitle(e.target.value)}
                    placeholder="Full account holder name"
                    className="hoor-input h-12 w-full rounded-xl px-4 text-sm font-semibold"
                  />
                </div>

                <button
                  type="submit"
                  disabled={savingBind || !bindMethodId}
                  className="hoor-btn-emerald hoor-sheen mt-2 flex min-h-[54px] w-full items-center justify-center gap-2 rounded-2xl text-sm font-extrabold disabled:opacity-55"
                >
                  <ShieldCheck className="h-4 w-4" />
                  <span>{savingBind ? 'Saving Account…' : 'Save & Continue to Withdraw'}</span>
                </button>
              </form>
            )}
          </div>
          </div>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl space-y-5 pb-36">
      {/* Signature Royal-Emerald-Gold Vault Header */}
      <motion.div
        initial={{ opacity: 0, y: 14, scale: 0.985 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.36, ease: [0.16, 1, 0.3, 1] }}
        className="overflow-hidden rounded-[2rem] bg-gradient-to-br from-[#00A859] via-[#1B6DE2] to-[#F0B323] p-[2.5px] shadow-[0_24px_54px_-22px_rgba(10,31,68,0.36)]"
      >
        <div className="hoor-sheen relative overflow-hidden rounded-[1.86rem] bg-gradient-to-br from-[#062458] via-[#0B409C] to-[#007A43] p-4 text-white sm:p-5">
          <div aria-hidden="true" className="hoor-lattice pointer-events-none absolute inset-0 opacity-40" />
          <div className="relative z-10 flex items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <button
                type="button"
                data-no-morph="true"
                onClick={() => onNavigate('dashboard')}
                aria-label="Go back"
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-white/25 bg-white/15 text-white transition hover:bg-white/25"
              >
                <ArrowLeft className="h-5 w-5" />
              </button>
              <Icon3DWithdraw size={46} className="!border-amber-200/80 shadow-lg" />
              <div className="min-w-0">
                <p className="flex items-center gap-1 text-[11px] font-bold text-amber-200">
                  <CrescentStarMark size={13} />
                  <span>Payout Vault</span>
                </p>
                <h1 className="truncate text-lg font-extrabold tracking-tight text-white sm:text-2xl">
                  Withdraw Funds
                </h1>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('withdraw-history')}
              className="inline-flex min-h-[40px] shrink-0 items-center gap-1 whitespace-nowrap rounded-xl border border-amber-300/60 bg-white/15 px-3.5 text-xs font-extrabold text-amber-100 transition hover:bg-white/25"
            >
              <span>History</span>
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </motion.div>

      {/* ONLY Wallet / Withdrawal Balance shown here (NO tax shown on form — strict rule!) */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        className="hoor-sheen relative overflow-hidden rounded-[2rem] border border-amber-300/60 bg-gradient-to-br from-[#2377EA] via-[#0B409C] to-[#051F4E] p-6 text-white shadow-[0_20px_42px_-16px_rgba(11,64,156,0.65)]"
      >
        <div aria-hidden="true" className="hoor-lattice pointer-events-none absolute inset-0 opacity-65" />
        <div className="relative z-10 flex items-center justify-between gap-4">
          <div>
            <p className="text-xs font-bold tracking-wide text-amber-200">
              Available Wallet Balance
            </p>
            <div className="mt-1.5 text-3xl font-extrabold tracking-tight text-white sm:text-4xl">
              <AnimatedPKR value={info.wallet_balance} />
            </div>
            <p className="mt-1.5 text-xs text-sky-100/90">
              Minimum withdrawal:{' '}
              <strong className="tabular-nums text-white">{formatPKR(info.min_withdrawal)}</strong>
            </p>
          </div>
          <div className="hidden sm:block">
            <Icon3DWithdraw size={64} className="!border-amber-200/80 shadow-lg" />
          </div>
        </div>
      </motion.div>

      {/* Active Plan Requirement Notice */}
      {!info.has_active_plan && (
        <div className="flex flex-col justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50/95 p-4 shadow-sm sm:flex-row sm:items-center">
          <div className="flex items-start gap-2.5 text-sm font-medium text-rose-800">
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
            <span>
              An active investment plan is required to withdraw. Activate at least one plan before requesting a payout.
            </span>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('plans')}
            className="hoor-btn-gold min-h-[40px] shrink-0 whitespace-nowrap rounded-xl px-4 text-xs font-extrabold"
          >
            View Plans
          </button>
        </div>
      )}

      {/* Bound Withdrawal Account Card */}
      <section className="rounded-[1.75rem] border border-white/95 bg-white/97 p-4 shadow-[0_14px_34px_-18px_rgba(10,31,68,0.2)] sm:p-5">
        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3.5">
            <Icon3DBank size={48} />
            <div className="min-w-0">
              <p className="text-[11px] font-bold text-[#546E94]">Bound Payout Account</p>
              <p className="truncate text-sm font-extrabold text-[#0A1F44]">
                {info.bound_account.method_name} · {info.bound_account.account_title}
              </p>
              <p className="tabular-nums font-mono text-xs font-extrabold text-[#0B409C]">
                {info.bound_account.account_number}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setBindOpen(true)}
            className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border border-[#0B409C]/20 bg-[#EDF4FC] px-3.5 text-xs font-extrabold text-[#0B409C] transition hover:border-emerald-500 hover:bg-emerald-50 hover:text-emerald-700"
          >
            <Edit3 className="h-3.5 w-3.5" />
            <span>Change</span>
          </button>
        </div>
      </section>

      {/* Withdrawal Request Form (NO TAX SHOWN HERE — strict business rule!) */}
      <form
        onSubmit={handleSubmitWithdraw}
        className="overflow-hidden rounded-[2rem] border border-white/95 bg-white/97 shadow-[0_18px_42px_-20px_rgba(10,31,68,0.22)]"
      >
        <div className="hoor-heritage-bar h-1 w-full" />
        <div className="space-y-4 p-5 sm:p-6">
          <div>
            <label className="mb-2 block text-sm font-extrabold text-[#0A1F44]">
              Withdrawal Amount (PKR)
            </label>
            <div className="relative">
              <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-base font-extrabold text-[#0B409C]">
                Rs
              </span>
              <input
                type="number"
                min={info.min_withdrawal}
                inputMode="decimal"
                required
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder={`Minimum ${info.min_withdrawal}`}
                className="hoor-input tabular-nums h-14 w-full rounded-2xl pl-12 pr-4 text-2xl font-extrabold"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting || !info.has_active_plan}
            className="hoor-btn-gold hoor-sheen flex min-h-[54px] w-full items-center justify-center gap-2 rounded-2xl text-sm font-extrabold disabled:opacity-45"
          >
            <CheckCircle2 className="h-4 w-4" />
            <span>{submitting ? 'Submitting Request…' : 'Submit Withdrawal Request'}</span>
          </button>
        </div>
      </form>

      {/* Recent Withdrawals Directly on Withdraw Page */}
      <section className="overflow-hidden rounded-[2rem] border border-white/95 bg-white/97 shadow-[0_18px_40px_-20px_rgba(10,31,68,0.2)]">
        <div className="flex items-center justify-between border-b border-[#0B409C]/10 bg-[#F6FAFF] px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <Icon3DHistory size={30} className="!rounded-xl" />
            <h2 className="text-sm font-extrabold text-[#0A1F44] sm:text-base">
              Recent Withdrawals
            </h2>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('withdraw-history')}
            className="text-xs font-extrabold text-[#0B409C] hover:text-emerald-700"
          >
            View All
          </button>
        </div>

        {recentWithdrawals.length === 0 ? (
          <div className="flex flex-col items-center justify-center p-8 text-center">
            <Clock className="mb-2 h-8 w-8 text-[#0B409C]/35" />
            <p className="text-sm font-bold text-[#0A1F44]">No withdrawals yet</p>
            <p className="mt-0.5 text-xs text-[#546E94]">
              Your submitted withdrawal requests will appear here with live status.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-[#0B409C]/10">
            {recentWithdrawals.map((w, idx) => (
              <motion.div
                key={w.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.25, delay: idx * 0.04 }}
                className="space-y-2.5 px-4 py-4 transition hover:bg-[#F5F9FF]/70 sm:px-5"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-extrabold text-[#0A1F44]">
                      {w.method_name} · {w.account_title}
                    </p>
                    <p className="tabular-nums font-mono text-xs font-bold text-[#0B409C]">
                      {w.account_number}
                    </p>
                    <p className="mt-0.5 text-[11px] text-[#546E94]">{formatDateTime(w.created_at)}</p>
                  </div>
                  <StatusIndicator status={w.status} />
                </div>

                <div className="grid grid-cols-3 gap-2 rounded-2xl border border-[#0B409C]/10 bg-[#F6FAFF] p-3 text-xs tabular-nums">
                  <div>
                    <p className="text-[#546E94]">Requested</p>
                    <p className="mt-0.5 font-extrabold text-[#0A1F44]">
                      {formatPKR(w.requested_amount)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[#546E94]">Tax ({w.tax_percent}%)</p>
                    <p className="mt-0.5 font-extrabold text-rose-600">
                      -{formatPKR(w.tax_amount)}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-[#546E94]">Net Payout</p>
                    <p className="mt-0.5 font-extrabold text-emerald-700">
                      {formatPKR(w.net_amount)}
                    </p>
                  </div>
                </div>
                {w.admin_note && (
                  <p className="text-xs font-semibold text-rose-600">Note: {w.admin_note}</p>
                )}

                <MorphButton
                  status={receiptBtnMap[w.id] || 'idle'}
                  variant="royal"
                  heightClass="h-[44px]"
                  onClick={() => void handleOpenReceipt(w)}
                >
                  <Receipt className="h-4 w-4 text-amber-300" />
                  <span className="text-xs font-extrabold">Generate Receipt</span>
                </MorphButton>
              </motion.div>
            ))}
          </div>
        )}
      </section>

      {/* Numbered Withdrawal Rules */}
      <section className="rounded-[2rem] border border-white/95 bg-white/97 p-5 shadow-[0_14px_34px_-18px_rgba(10,31,68,0.18)] sm:p-6">
        <h2 className="mb-3.5 text-base font-extrabold text-[#0A1F44]">Withdrawal Rules</h2>
        <ol className="space-y-3 text-sm text-[#314E78]">
          {info.withdrawal_rules.map((rule, idx) => (
            <li key={idx} className="flex items-start gap-3">
              <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-[#00A859] to-[#0B409C] text-xs font-extrabold tabular-nums text-white shadow-sm">
                {idx + 1}
              </span>
              <span className="leading-relaxed">{rule}</span>
            </li>
          ))}
        </ol>
      </section>

      {/* Edit Bound Account Modal (z-[100]) */}
      <ModalSheet open={bindOpen} onClose={() => setBindOpen(false)} title="Update Withdrawal Account">
        {info.methods.length === 0 ? (
          <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm font-medium text-amber-900">
            No withdrawal methods have been added by the Administrator yet.
          </div>
        ) : (
          <form onSubmit={handleSaveBind} className="space-y-4">
            <div>
              <p className="mb-2 text-xs font-bold text-[#0A1F44]">Select Withdrawal Method</p>
              <div className="grid grid-cols-2 gap-2.5">
                {info.methods.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setBindMethodId(m.id)}
                    className={`flex min-h-[60px] items-center gap-2.5 rounded-2xl border-2 p-3 text-left transition ${
                      bindMethodId === m.id
                        ? 'border-emerald-500 bg-emerald-50'
                        : 'border-[#0B409C]/12 bg-[#F8FBFF] hover:border-[#0B409C]/35'
                    }`}
                  >
                    {m.logo_url ? (
                      <img
                        src={m.logo_url}
                        alt={m.name}
                        referrerPolicy="no-referrer"
                        className="h-9 w-9 rounded-lg border border-[#0B409C]/10 bg-white object-contain p-0.5"
                      />
                    ) : (
                      <Icon3DBank size={36} />
                    )}
                    <span className="truncate text-xs font-extrabold text-[#0A1F44]">{m.name}</span>
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-bold text-[#0A1F44]">Account Number</label>
              <input
                type="text"
                required
                value={bindNumber}
                onChange={(e) => setBindNumber(e.target.value)}
                placeholder="e.g. 03001234567"
                className="hoor-input tabular-nums h-12 w-full rounded-xl px-4 text-sm"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-bold text-[#0A1F44]">Account Title</label>
              <input
                type="text"
                required
                value={bindTitle}
                onChange={(e) => setBindTitle(e.target.value)}
                placeholder="Full account holder name"
                className="hoor-input h-12 w-full rounded-xl px-4 text-sm"
              />
            </div>

            <button
              type="submit"
              disabled={savingBind}
              className="hoor-btn-emerald min-h-[50px] w-full rounded-2xl text-sm font-extrabold disabled:opacity-60"
            >
              {savingBind ? 'Saving…' : 'Save Withdrawal Account'}
            </button>
          </form>
        )}
      </ModalSheet>

      <WithdrawalReceiptModal
        withdrawal={activeReceipt}
        settings={settings}
        user={user}
        onClose={() => setActiveReceipt(null)}
        notify={notify}
      />
    </div>
  );
}
