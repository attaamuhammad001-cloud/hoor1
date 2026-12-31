import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { motion } from 'framer-motion';
import {
  ArrowDownLeft,
  ArrowLeft,
  ArrowUpRight,
  CheckCircle2,
  Clock,
  ExternalLink,
  Gift,
  MessageCircle,
  Radio,
  Receipt,
  ZoomIn,
} from 'lucide-react';
import { api, formatCountdown, formatDateTime, formatPKR, HOOR_PLAN_FALLBACK } from '../lib/api';
import type {
  AppRoute,
  DepositRecord,
  PaymentMethod,
  PublicSettings,
  TransactionRecord,
  User,
  UserPlan,
  WithdrawalRecord,
} from '../types';
import { CrescentStarMark, Icon3DBank, Icon3DHeadset, Icon3DHistory, Icon3DPromo } from '../components/Icons3D';
import { CopyButton, LoadingSkeleton, ModalSheet, StatusIndicator } from '../components/UI';
import { MorphButton } from '../components/MorphButton';
import type { MorphButtonStatus } from '../components/MorphButton';
import { playReceiptChime, WithdrawalReceiptModal } from '../components/WithdrawalReceiptModal';

function PageHeader({
  title,
  subtitle,
  onBack,
  icon,
}: {
  title: string;
  subtitle: string;
  onBack: () => void;
  icon?: React.ReactNode;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 14, scale: 0.985 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.36, ease: [0.16, 1, 0.3, 1] }}
      className="overflow-hidden rounded-[2rem] bg-gradient-to-br from-[#00A859] via-[#1B6DE2] to-[#F0B323] p-[2.5px] shadow-[0_24px_54px_-22px_rgba(10,31,68,0.36)]"
    >
      <div className="hoor-sheen relative overflow-hidden rounded-[1.86rem] bg-gradient-to-br from-[#062458] via-[#0B409C] to-[#007A43] p-4 text-white sm:p-5">
        <div aria-hidden="true" className="hoor-lattice pointer-events-none absolute inset-0 opacity-40" />
        <div className="relative z-10 flex items-center gap-3">
          <button
            type="button"
            data-no-morph="true"
            onClick={onBack}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-white/25 bg-white/15 text-white transition hover:bg-white/25"
            aria-label="Go back"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>
          <div className="shrink-0">{icon || <Icon3DHistory size={44} className="!border-amber-200/80 shadow-lg" />}</div>
          <div className="min-w-0">
            <p className="flex items-center gap-1 text-[11px] font-bold text-amber-200">
              <CrescentStarMark size={13} />
              <span>HOOR-2027</span>
            </p>
            <h1 className="truncate text-lg font-extrabold tracking-tight text-white sm:text-xl">{title}</h1>
            <p className="truncate text-xs text-sky-100/90">{subtitle}</p>
          </div>
        </div>
      </div>
    </motion.div>
  );
}

/** SEPARATE PAGE: Transaction History */
export function TransactionHistoryPage({ onNavigate }: { onNavigate: (route: AppRoute) => void }) {
  const [rows, setRows] = useState<TransactionRecord[]>([]);
  const [filter, setFilter] = useState('all');
  const [loading, setLoading] = useState(true);

  const load = async (t: string) => {
    setLoading(true);
    try {
      const res = await api<{ transactions: TransactionRecord[] }>(
        `/api/transactions/my?type=${encodeURIComponent(t)}`,
      );
      setRows(res.transactions || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load(filter);
  }, [filter]);

  const filters = [
    { key: 'all', label: 'All' },
    { key: 'deposit', label: 'Deposits' },
    { key: 'plan_earning', label: 'Earnings' },
    { key: 'referral_commission', label: 'Commissions' },
    { key: 'promo_reward', label: 'Promo' },
    { key: 'withdrawal', label: 'Withdrawals' },
    { key: 'lucky_draw', label: 'Lucky Draw' },
    { key: 'plan_activation', label: 'Plans' },
  ];

  const creditedTotal = rows.reduce(
    (sum, tx) => (tx.direction === 'credit' ? sum + Number(tx.amount || 0) : sum),
    0,
  );
  const debitedTotal = rows.reduce(
    (sum, tx) => (tx.direction === 'debit' ? sum + Number(tx.amount || 0) : sum),
    0,
  );

  return (
    <div className="space-y-5 pb-6">
      <PageHeader
        title="Transaction History"
        subtitle="Every credit and debit recorded on your account"
        onBack={() => onNavigate('more')}
      />

      <div className="grid grid-cols-3 gap-2.5 sm:gap-3">
        <div className="rounded-2xl border border-[#0B409C]/12 bg-white p-3.5 shadow-[0_12px_28px_-18px_rgba(10,31,68,0.18)]">
          <p className="text-[11px] font-bold text-[#546E94]">Entries</p>
          <p className="mt-1 tabular-nums text-base font-extrabold text-[#0A1F44] sm:text-lg">
            {rows.length}
          </p>
        </div>
        <div className="rounded-2xl border border-emerald-200/80 bg-emerald-50/75 p-3.5 shadow-[0_12px_28px_-18px_rgba(0,168,89,0.2)]">
          <p className="text-[11px] font-bold text-emerald-700">Credited</p>
          <p className="mt-1 truncate tabular-nums text-base font-extrabold text-emerald-800 sm:text-lg">
            {formatPKR(creditedTotal)}
          </p>
        </div>
        <div className="rounded-2xl border border-[#0B409C]/15 bg-[#F4F8FF] p-3.5 shadow-[0_12px_28px_-18px_rgba(11,64,156,0.18)]">
          <p className="text-[11px] font-bold text-[#0B409C]">Debited</p>
          <p className="mt-1 truncate tabular-nums text-base font-extrabold text-[#0A1F44] sm:text-lg">
            {formatPKR(debitedTotal)}
          </p>
        </div>
      </div>

      <div className="flex gap-2 overflow-x-auto pb-1">
        {filters.map((f) => (
          <button
            key={f.key}
            type="button"
            onClick={() => setFilter(f.key)}
            className={`min-h-[38px] shrink-0 whitespace-nowrap rounded-xl border px-3.5 text-xs font-bold transition ${
              filter === f.key
                ? 'border-emerald-600 bg-emerald-600 text-white shadow-sm'
                : 'border-[#0B409C]/15 bg-white text-[#314E78] hover:border-emerald-500'
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="rounded-3xl border border-[#0B409C]/12 bg-white p-4">
          <LoadingSkeleton rows={4} />
        </div>
      ) : rows.length === 0 ? (
        <div className="rounded-3xl border border-[#0B409C]/12 bg-white p-10 text-center text-sm font-medium text-[#546E94]">
          No transactions found.
        </div>
      ) : (
        <div className="space-y-3">
          {rows.map((tx, idx) => {
            const isCredit = tx.direction === 'credit';
            return (
              <motion.div
                key={tx.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.22, delay: Math.min(idx * 0.02, 0.25) }}
                className="rounded-2xl border border-[#0B409C]/12 bg-white p-4 shadow-[0_12px_28px_-18px_rgba(10,31,68,0.16)] transition hover:border-[#0B409C]/25 sm:p-4.5"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 items-start gap-3">
                    <div
                      className={`mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                        isCredit
                          ? 'bg-emerald-50 text-emerald-700'
                          : 'bg-[#EEF4FF] text-[#0B409C]'
                      }`}
                    >
                      {isCredit ? (
                        <ArrowDownLeft className="h-5 w-5" />
                      ) : (
                        <ArrowUpRight className="h-5 w-5" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-extrabold leading-snug text-[#0A1F44]">
                        {tx.description}
                      </p>
                      <p className="mt-1 text-xs font-medium text-[#546E94]">
                        {formatDateTime(tx.created_at)} ·{' '}
                        <span className="capitalize">{tx.balance_type} balance</span>
                      </p>
                    </div>
                  </div>
                  <div className="shrink-0 text-right">
                    <p
                      className={`tabular-nums text-sm font-extrabold sm:text-base ${
                        isCredit ? 'text-emerald-700' : 'text-[#0B409C]'
                      }`}
                    >
                      {isCredit ? '+' : '-'}
                      {formatPKR(tx.amount)}
                    </p>
                    <div className="mt-1 flex justify-end">
                      <StatusIndicator status={tx.status} />
                    </div>
                  </div>
                </div>

                {tx.type === 'withdrawal' && tx.meta && (
                  <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 rounded-xl bg-amber-50/85 px-3 py-2 text-xs tabular-nums text-[#314E78]">
                    <span>
                      Requested: <strong className="text-[#0A1F44]">{formatPKR(tx.meta.requested_amount)}</strong>
                    </span>
                    <span className="text-rose-700">
                      Tax ({tx.meta.tax_percent}%): <strong>-{formatPKR(tx.meta.tax_amount)}</strong>
                    </span>
                    <span className="text-emerald-700">
                      Net Amount: <strong>{formatPKR(tx.meta.net_amount)}</strong>
                    </span>
                  </div>
                )}
              </motion.div>
            );
          })}
        </div>
      )}
    </div>
  );
}

/** SEPARATE PAGE: Deposit History */
export function DepositHistoryPage({ onNavigate }: { onNavigate: (route: AppRoute) => void }) {
  const [rows, setRows] = useState<DepositRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  useEffect(() => {
    void (async () => {
      try {
        const res = await api<{ deposits: DepositRecord[] }>('/api/deposits/my');
        setRows(res.deposits || []);
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const approvedTotal = rows.reduce(
    (sum, d) => (d.status === 'approved' ? sum + Number(d.amount || 0) : sum),
    0,
  );
  const pendingCount = rows.filter((d) => d.status === 'pending').length;

  return (
    <div className="space-y-5 pb-6">
      <PageHeader
        title="Deposit History"
        subtitle="All submitted deposits and approval statuses"
        onBack={() => onNavigate('more')}
      />

      <div className="grid grid-cols-3 gap-2.5 sm:gap-3">
        <div className="rounded-2xl border border-[#0B409C]/12 bg-white p-3.5 shadow-[0_12px_28px_-18px_rgba(10,31,68,0.18)]">
          <p className="text-[11px] font-bold text-[#546E94]">Submitted</p>
          <p className="mt-1 tabular-nums text-base font-extrabold text-[#0A1F44] sm:text-lg">
            {rows.length}
          </p>
        </div>
        <div className="rounded-2xl border border-emerald-200/80 bg-emerald-50/75 p-3.5 shadow-[0_12px_28px_-18px_rgba(0,168,89,0.2)]">
          <p className="text-[11px] font-bold text-emerald-700">Approved</p>
          <p className="mt-1 truncate tabular-nums text-base font-extrabold text-emerald-800 sm:text-lg">
            {formatPKR(approvedTotal)}
          </p>
        </div>
        <div className="rounded-2xl border border-amber-200 bg-amber-50/75 p-3.5 shadow-[0_12px_28px_-18px_rgba(240,179,35,0.2)]">
          <p className="text-[11px] font-bold text-amber-800">Pending</p>
          <p className="mt-1 tabular-nums text-base font-extrabold text-amber-900 sm:text-lg">
            {pendingCount}
          </p>
        </div>
      </div>

      {loading ? (
        <div className="rounded-3xl border border-[#0B409C]/12 bg-white p-4">
          <LoadingSkeleton rows={3} />
        </div>
      ) : rows.length === 0 ? (
        <div className="rounded-3xl border border-[#0B409C]/12 bg-white p-10 text-center text-sm font-medium text-[#546E94]">
          No deposits yet.
        </div>
      ) : (
        <div className="grid gap-3.5 sm:grid-cols-2">
          {rows.map((d, idx) => (
            <motion.div
              key={d.id}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.24, delay: Math.min(idx * 0.03, 0.24) }}
              className="flex flex-col justify-between gap-3 rounded-3xl border border-[#0B409C]/12 bg-white p-4 shadow-[0_14px_32px_-18px_rgba(10,31,68,0.18)] transition hover:border-[#0B409C]/25"
            >
              <div className="flex items-start gap-3.5">
                <button
                  type="button"
                  onClick={() => setPreviewUrl(d.screenshot_url)}
                  className="group relative h-16 w-16 shrink-0 overflow-hidden rounded-2xl bg-[#F4F8FF]"
                  aria-label="Preview payment screenshot"
                >
                  <img
                    src={d.screenshot_url}
                    alt="Payment screenshot"
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                  />
                  <span className="absolute inset-0 flex items-center justify-center bg-[#062458]/35 text-white opacity-0 transition group-hover:opacity-100">
                    <ZoomIn className="h-4 w-4" />
                  </span>
                </button>
                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-2">
                    <p className="tabular-nums text-base font-extrabold text-[#0A1F44]">
                      {formatPKR(d.amount)}
                    </p>
                    <StatusIndicator status={d.status} />
                  </div>
                  <p className="mt-1 truncate text-xs font-semibold text-[#314E78]">
                    {d.method_name}
                  </p>
                  <p className="mt-0.5 text-[11px] font-medium text-[#546E94]">
                    {formatDateTime(d.created_at)}
                  </p>
                </div>
              </div>

              {d.admin_note && (
                <div className="rounded-xl bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">
                  Admin Note: {d.admin_note}
                </div>
              )}

              <button
                type="button"
                onClick={() => setPreviewUrl(d.screenshot_url)}
                className="flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-xl bg-[#F4F8FF] px-3 text-xs font-extrabold text-[#0B409C] transition hover:bg-[#E8F0FF]"
              >
                <ZoomIn className="h-3.5 w-3.5" />
                <span>View Payment Proof</span>
              </button>
            </motion.div>
          ))}
        </div>
      )}

      <ModalSheet open={Boolean(previewUrl)} onClose={() => setPreviewUrl(null)} title="Deposit Screenshot">
        {previewUrl && (
          <img
            src={previewUrl}
            alt="Full payment proof"
            referrerPolicy="no-referrer"
            className="mx-auto max-h-[68vh] w-auto rounded-2xl object-contain"
          />
        )}
      </ModalSheet>
    </div>
  );
}

/** SEPARATE PAGE: Withdrawal History with Official Receipt Generator */
export function WithdrawalHistoryPage({
  user,
  settings,
  onNavigate,
  notify,
}: {
  user?: User;
  settings?: PublicSettings;
  onNavigate: (route: AppRoute) => void;
  notify?: (msg: string, type?: 'success' | 'error') => void;
}) {
  const [rows, setRows] = useState<WithdrawalRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeReceipt, setActiveReceipt] = useState<WithdrawalRecord | null>(null);
  const [receiptBtnMap, setReceiptBtnMap] = useState<Record<number, MorphButtonStatus>>({});

  useEffect(() => {
    void (async () => {
      try {
        const res = await api<{ withdrawals: WithdrawalRecord[] }>('/api/withdrawals/my');
        setRows(res.withdrawals || []);
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const handleOpenReceipt = async (w: WithdrawalRecord) => {
    setReceiptBtnMap((prev) => ({ ...prev, [w.id]: 'loading' }));
    await new Promise((r) => window.setTimeout(r, 420));
    playReceiptChime();
    setReceiptBtnMap((prev) => ({ ...prev, [w.id]: 'success' }));
    await new Promise((r) => window.setTimeout(r, 420));
    setActiveReceipt(w);
    setReceiptBtnMap((prev) => ({ ...prev, [w.id]: 'idle' }));
  };

  const approvedNetTotal = rows.reduce(
    (sum, w) => (w.status === 'approved' ? sum + Number(w.net_amount || 0) : sum),
    0,
  );
  const pendingCount = rows.filter((w) => w.status === 'pending').length;

  return (
    <div className="space-y-5 pb-6">
      <PageHeader
        title="Withdrawal History"
        subtitle="Generate official payout receipts & save to gallery"
        onBack={() => onNavigate('more')}
      />

      <div className="grid grid-cols-3 gap-2.5 sm:gap-3">
        <div className="rounded-2xl border border-[#0B409C]/12 bg-white p-3.5 shadow-[0_12px_28px_-18px_rgba(10,31,68,0.18)]">
          <p className="text-[11px] font-bold text-[#546E94]">Requests</p>
          <p className="mt-1 tabular-nums text-base font-extrabold text-[#0A1F44] sm:text-lg">
            {rows.length}
          </p>
        </div>
        <div className="rounded-2xl border border-emerald-200/80 bg-emerald-50/75 p-3.5 shadow-[0_12px_28px_-18px_rgba(0,168,89,0.2)]">
          <p className="text-[11px] font-bold text-emerald-700">Paid Net</p>
          <p className="mt-1 truncate tabular-nums text-base font-extrabold text-emerald-800 sm:text-lg">
            {formatPKR(approvedNetTotal)}
          </p>
        </div>
        <div className="rounded-2xl border border-amber-200 bg-amber-50/75 p-3.5 shadow-[0_12px_28px_-18px_rgba(240,179,35,0.2)]">
          <p className="text-[11px] font-bold text-amber-800">Pending</p>
          <p className="mt-1 tabular-nums text-base font-extrabold text-amber-900 sm:text-lg">
            {pendingCount}
          </p>
        </div>
      </div>

      <div className="space-y-3.5">
        {loading ? (
          <div className="rounded-3xl border border-[#0B409C]/12 bg-white p-4">
            <LoadingSkeleton rows={3} />
          </div>
        ) : rows.length === 0 ? (
          <div className="rounded-3xl border border-[#0B409C]/12 bg-white p-10 text-center text-sm font-medium text-[#546E94]">
            No withdrawals yet.
          </div>
        ) : (
          rows.map((w, idx) => (
            <motion.div
              key={w.id}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.26, delay: Math.min(idx * 0.035, 0.25) }}
              className="space-y-3.5 rounded-3xl border border-[#0B409C]/12 bg-white p-4 shadow-[0_14px_34px_-18px_rgba(10,31,68,0.18)] transition hover:border-[#0B409C]/25 sm:p-5"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-sm font-extrabold text-[#0A1F44]">
                    {w.method_name} · {w.account_title}
                  </p>
                  <p className="mt-0.5 tabular-nums font-mono text-xs font-bold text-[#0B409C]">
                    {w.account_number}
                  </p>
                  <p className="mt-0.5 text-[11px] font-medium text-[#546E94]">
                    {formatDateTime(w.created_at)}
                  </p>
                </div>
                <StatusIndicator status={w.status} />
              </div>

              <div className="grid grid-cols-3 divide-x divide-[#0B409C]/10 rounded-2xl bg-[#F6FAFF] py-2.5 text-xs tabular-nums">
                <div className="px-3">
                  <p className="text-[11px] font-semibold text-[#546E94]">Requested</p>
                  <p className="mt-0.5 text-sm font-extrabold text-[#0A1F44]">
                    {formatPKR(w.requested_amount)}
                  </p>
                </div>
                <div className="px-3">
                  <p className="text-[11px] font-semibold text-[#546E94]">Tax ({w.tax_percent}%)</p>
                  <p className="mt-0.5 text-sm font-extrabold text-rose-600">
                    -{formatPKR(w.tax_amount)}
                  </p>
                </div>
                <div className="px-3 text-right">
                  <p className="text-[11px] font-semibold text-[#546E94]">Net Payout</p>
                  <p className="mt-0.5 text-sm font-extrabold text-emerald-700">
                    {formatPKR(w.net_amount)}
                  </p>
                </div>
              </div>

              {w.admin_note && (
                <div className="rounded-xl bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">
                  Admin Note: {w.admin_note}
                </div>
              )}

              <MorphButton
                status={receiptBtnMap[w.id] || 'idle'}
                variant="royal"
                heightClass="h-[46px]"
                onClick={() => void handleOpenReceipt(w)}
              >
                <Receipt className="h-4 w-4 text-amber-300" />
                <span className="text-xs font-extrabold sm:text-sm">Generate Official Receipt</span>
              </MorphButton>
            </motion.div>
          ))
        )}
      </div>

      <WithdrawalReceiptModal
        withdrawal={activeReceipt}
        settings={settings}
        user={user}
        onClose={() => setActiveReceipt(null)}
        notify={notify || (() => {})}
      />
    </div>
  );
}

/** SEPARATE PAGE: My Active Plans */
export function MyPlansPage({ onNavigate }: { onNavigate: (route: AppRoute) => void }) {
  const [plans, setPlans] = useState<UserPlan[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    void (async () => {
      try {
        const res = await api<{ plans: UserPlan[] }>('/api/my-plans');
        setPlans(res.plans || []);
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  return (
    <div className="space-y-5 pb-6">
      <PageHeader
        title="My Active Plans"
        subtitle="Track daily earnings and completion progress"
        onBack={() => onNavigate('more')}
      />
      {loading ? (
        <LoadingSkeleton rows={3} />
      ) : plans.length === 0 ? (
        <div className="hoor-glass rounded-3xl p-10 text-center">
          <p className="text-sm font-bold text-[#0A1F44]">You have no activated plans yet.</p>
          <button
            type="button"
            onClick={() => onNavigate('plans')}
            className="hoor-btn-emerald mt-4 min-h-[44px] rounded-xl px-5 text-xs font-bold"
          >
            Explore Investment Plans
          </button>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {plans.map((p, idx) => {
            const pct = Math.min(100, Math.round((Number(p.days_paid) / Math.max(1, Number(p.duration_days))) * 100));
            return (
              <motion.div
                key={p.id}
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.3, delay: idx * 0.05 }}
                whileHover={{ y: -3 }}
                className="hoor-glass space-y-3.5 rounded-3xl p-5"
              >
                <div className="flex items-start gap-3">
                  <img
                    src={p.plan_image_url || HOOR_PLAN_FALLBACK}
                    alt={p.plan_name}
                    referrerPolicy="no-referrer"
                    onError={(e) => {
                      (e.currentTarget as HTMLImageElement).src = HOOR_PLAN_FALLBACK;
                    }}
                    className="h-14 w-14 rounded-xl border border-amber-300/60 object-cover"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="truncate text-base font-extrabold text-[#0A1F44]">{p.plan_name}</h3>
                      <StatusIndicator status={p.status} />
                    </div>
                    <p className="text-xs text-[#546E94] tabular-nums">
                      Invested {formatPKR(p.price)} · Daily {formatPKR(p.daily_earning)}
                    </p>
                    <p className="mt-1 flex items-center gap-1 text-xs font-bold text-[#0B409C]">
                      <Clock className="h-3.5 w-3.5" />
                      <span>Next: {formatCountdown(p.next_earning_at)}</span>
                    </p>
                  </div>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#E5EEF9]">
                  <motion.div
                    initial={{ width: 0 }}
                    animate={{ width: `${pct}%` }}
                    transition={{ duration: 0.75, ease: [0.16, 1, 0.3, 1] }}
                    className="hoor-progress-shimmer relative h-full overflow-hidden rounded-full bg-gradient-to-r from-[#00A859] via-[#1B6DE2] to-[#F0B323]"
                  />
                </div>
                <div className="flex justify-between text-xs font-bold tabular-nums text-[#4C6488]">
                  <span>Earned: <strong className="text-emerald-700">{formatPKR(p.total_earned)}</strong></span>
                  <span>{p.days_paid}/{p.duration_days} days ({pct}%)</span>
                </div>
              </motion.div>
            );
          })}
        </div>
      )}
    </div>
  );
}

/** SEPARATE PAGE: Promo Code */
export function PromoCodePage({
  onNavigate,
  onUserUpdate,
  notify,
}: {
  onNavigate: (route: AppRoute) => void;
  onUserUpdate: (u: User) => void;
  notify: (msg: string, type?: 'success' | 'error') => void;
}) {
  const [code, setCode] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [successMsg, setSuccessMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [history, setHistory] = useState<Array<{ id: number; code: string; reward_amount: number; redeemed_at: string }>>([]);

  const loadHistory = async () => {
    const res = await api<{ redemptions: typeof history }>('/api/promo/my-redemptions');
    setHistory(res.redemptions || []);
  };

  useEffect(() => {
    void loadHistory();
  }, []);

  const handleRedeem = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');
    setSubmitting(true);
    try {
      const res = await api<{ message: string; reward_amount: number }>('/api/promo/redeem', {
        method: 'POST',
        body: JSON.stringify({ code: code.trim() }),
      });
      setSuccessMsg(res.message);
      notify(res.message, 'success');
      setCode('');
      const me = await api<{ user: User }>('/api/auth/me');
      onUserUpdate(me.user);
      await loadHistory();
    } catch (err: any) {
      setErrorMsg(err.message || 'Could not redeem promo code.');
      notify(err.message || 'Could not redeem promo code.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-xl space-y-5 pb-6">
      <PageHeader
        title="Promo Code"
        subtitle="Claim bonus rewards straight to your Wallet Balance"
        onBack={() => onNavigate('more')}
      />

      <motion.section
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        className="hoor-glass-gold overflow-hidden rounded-3xl text-center"
      >
        <div className="hoor-heritage-bar h-1 w-full" />
        <div className="p-6">
          <div className="mx-auto mb-3 inline-flex">
            <Icon3DPromo size={76} />
          </div>
          <h2 className="text-xl font-extrabold text-[#0A1F44]">Redeem Reward Code</h2>
          <p className="mt-1 text-xs text-[#546E94]">
            Enter a valid promo code below to instantly credit your Wallet Balance.
          </p>

          <form onSubmit={handleRedeem} className="mt-5 space-y-4">
            <input
              type="text"
              required
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              placeholder="ENTER PROMO CODE"
              className="hoor-input h-14 w-full rounded-2xl px-4 text-center font-mono text-lg font-extrabold tracking-widest uppercase"
            />
            <button
              type="submit"
              disabled={submitting}
              className="hoor-btn-gold flex min-h-[50px] w-full items-center justify-center gap-2 rounded-2xl text-sm font-extrabold disabled:opacity-60"
            >
              <Gift className="h-4 w-4" />
              <span>{submitting ? 'Checking Code…' : 'Claim Reward'}</span>
            </button>
          </form>

        {successMsg && (
          <motion.div
            initial={{ opacity: 0, scale: 0.94 }}
            animate={{ opacity: 1, scale: 1 }}
            className="mt-4 flex items-center justify-center gap-2 rounded-2xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm font-bold text-emerald-800"
          >
            <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />
            <span>{successMsg}</span>
          </motion.div>
        )}

        {errorMsg && (
          <div className="mt-4 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-700">
            {errorMsg}
          </div>
        )}
        </div>
      </motion.section>

      <section className="hoor-glass overflow-hidden rounded-3xl">
        <div className="border-b border-[#0B409C]/10 bg-[#F6FAFF] px-5 py-3.5 text-sm font-extrabold text-[#0A1F44]">
          Claimed Rewards
        </div>
        {history.length === 0 ? (
          <div className="p-6 text-center text-xs text-[#546E94]">No promo codes redeemed yet.</div>
        ) : (
          <div className="divide-y divide-[#0B409C]/10">
            {history.map((item) => (
              <div key={item.id} className="flex items-center justify-between px-5 py-3.5">
                <div>
                  <p className="font-mono text-sm font-extrabold text-[#0B409C]">{item.code}</p>
                  <p className="text-xs text-[#546E94]">{formatDateTime(item.redeemed_at)}</p>
                </div>
                <span className="tabular-nums text-sm font-extrabold text-emerald-700">
                  +{formatPKR(item.reward_amount)}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

/** SEPARATE PAGE: Bind Withdrawal Account */
export function BindAccountPage({
  user,
  onNavigate,
  onUserUpdate,
  notify,
}: {
  user: User;
  onNavigate: (route: AppRoute) => void;
  onUserUpdate: (u: User) => void;
  notify: (msg: string, type?: 'success' | 'error') => void;
}) {
  const [methods, setMethods] = useState<PaymentMethod[]>([]);
  const [methodId, setMethodId] = useState<number>(user.withdraw_method_id || 0);
  const [number, setNumber] = useState(user.withdraw_account_number || '');
  const [title, setTitle] = useState(user.withdraw_account_title || '');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    void (async () => {
      try {
        const res = await api<{ methods: PaymentMethod[] }>('/api/payment-methods/withdrawal');
        setMethods(res.methods || []);
        if (!user.withdraw_method_id && res.methods.length > 0) {
          setMethodId(res.methods[0].id);
        }
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await api<{ user: User; message: string }>('/api/withdrawals/bind-account', {
        method: 'POST',
        body: JSON.stringify({
          method_id: methodId,
          account_number: number.trim(),
          account_title: title.trim(),
        }),
      });
      onUserUpdate(res.user);
      notify(res.message, 'success');
      if (!user.withdraw_account_number) {
        onNavigate('withdraw');
      }
    } catch (err: any) {
      notify(err.message || 'Could not save account.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto max-w-xl space-y-5 pb-36">
      <PageHeader
        title="Bind Withdrawal Account"
        subtitle="Select your payout method and save your account details"
        onBack={() => onNavigate('more')}
      />
      <motion.div
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.32, delay: 0.05 }}
        className="rounded-[2rem] border border-white/95 bg-white/97 p-6 shadow-[0_18px_42px_-20px_rgba(10,31,68,0.22)]"
      >
        {loading ? (
          <LoadingSkeleton rows={3} />
        ) : methods.length === 0 ? (
          <p className="text-sm font-medium text-amber-800">
            No withdrawal methods have been configured by the Administrator yet.
          </p>
        ) : (
          <form onSubmit={handleSave} className="space-y-5">
            <div className="grid grid-cols-2 gap-3">
              {methods.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setMethodId(m.id)}
                  className={`flex min-h-[64px] items-center gap-2.5 rounded-2xl border-2 p-3 text-left transition ${
                    methodId === m.id
                      ? 'border-emerald-500 bg-emerald-50'
                      : 'border-[#0B409C]/12 bg-[#F8FBFF] hover:border-[#0B409C]/35'
                  }`}
                >
                  {m.logo_url ? (
                    <img
                      src={m.logo_url}
                      alt={m.name}
                      referrerPolicy="no-referrer"
                      className="h-10 w-10 rounded-lg border border-[#0B409C]/10 bg-white object-contain p-1"
                    />
                  ) : (
                    <Icon3DBank size={38} />
                  )}
                  <span className="truncate text-xs font-extrabold text-[#0A1F44]">{m.name}</span>
                </button>
              ))}
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-bold text-[#0A1F44]">Account Number</label>
              <input
                type="text"
                required
                value={number}
                onChange={(e) => setNumber(e.target.value)}
                placeholder="Enter payout account number"
                className="hoor-input tabular-nums h-12 w-full rounded-xl px-4 text-sm"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-bold text-[#0A1F44]">Account Title</label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Full account holder name"
                className="hoor-input h-12 w-full rounded-xl px-4 text-sm"
              />
            </div>
            <button
              type="submit"
              disabled={saving}
              className="hoor-btn-emerald min-h-[48px] w-full rounded-2xl text-sm font-extrabold disabled:opacity-60"
            >
              {saving ? 'Saving…' : 'Save Withdrawal Account'}
            </button>
          </form>
        )}
      </motion.div>
    </div>
  );
}

/** SEPARATE PAGE: Support / Help */
export function SupportPage({
  settings,
  onNavigate,
  onOpenLiveChat,
}: {
  settings: PublicSettings;
  onNavigate: (route: AppRoute) => void;
  onOpenLiveChat?: () => void;
}) {
  const channelUrl = (settings.whatsapp_channel_url || '').trim();

  return (
    <div className="mx-auto max-w-xl space-y-5 pb-6">
      <PageHeader
        title="Support & Help"
        subtitle="Choose Live Support or our official WhatsApp Channel"
        onBack={() => onNavigate('more')}
        icon={<Icon3DHeadset size={44} className="!border-amber-200/80 shadow-lg" />}
      />

      <div className="grid gap-3.5 sm:grid-cols-2">
        <motion.button
          type="button"
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.28 }}
          onClick={() => {
            if (onOpenLiveChat) {
              onOpenLiveChat();
            } else {
              onNavigate('live-chat');
            }
          }}
          className="group flex flex-col justify-between rounded-3xl border border-[#008069]/25 bg-white p-5 text-left shadow-[0_14px_34px_-18px_rgba(0,128,105,0.28)] transition hover:-translate-y-0.5 hover:border-[#008069]"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#E7F8F3] text-[#008069]">
              <MessageCircle className="h-6 w-6" />
            </div>
            <span className="rounded-full bg-[#E7F8F3] px-2.5 py-1 text-[11px] font-extrabold text-[#008069]">
              Instant Chat
            </span>
          </div>
          <div className="mt-4">
            <h2 className="text-base font-extrabold text-[#0A1F44]">Live Support</h2>
            <p className="mt-1 text-xs leading-relaxed text-[#546E94]">
              Direct message & photo support with Admin team plus official Status updates.
            </p>
          </div>
          <span className="mt-4 inline-flex items-center gap-1.5 text-xs font-extrabold text-[#008069] group-hover:underline">
            <span>Open Live Support</span>
            <ArrowUpRight className="h-4 w-4" />
          </span>
        </motion.button>

        {channelUrl ? (
          <motion.a
            href={channelUrl}
            target="_blank"
            rel="noopener noreferrer"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.28, delay: 0.05 }}
            className="group flex flex-col justify-between rounded-3xl border border-emerald-500/25 bg-white p-5 text-left shadow-[0_14px_34px_-18px_rgba(0,168,89,0.25)] transition hover:-translate-y-0.5 hover:border-emerald-600"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-700">
                <Radio className="h-6 w-6" />
              </div>
              <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-extrabold text-emerald-700">
                Official Channel
              </span>
            </div>
            <div className="mt-4">
              <h2 className="text-base font-extrabold text-[#0A1F44]">WhatsApp Channel</h2>
              <p className="mt-1 text-xs leading-relaxed text-[#546E94]">
                Follow official {settings.site_name} announcements, payout alerts, and news.
              </p>
            </div>
            <span className="mt-4 inline-flex items-center gap-1.5 text-xs font-extrabold text-emerald-700 group-hover:underline">
              <span>Join WhatsApp Channel</span>
              <ExternalLink className="h-3.5 w-3.5" />
            </span>
          </motion.a>
        ) : (
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.28, delay: 0.05 }}
            className="flex flex-col justify-between rounded-3xl border border-[#0B409C]/12 bg-[#F8FBFF] p-5 text-left opacity-80"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-500">
                <Radio className="h-6 w-6" />
              </div>
              <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-bold text-slate-500">
                Unavailable
              </span>
            </div>
            <div className="mt-4">
              <h2 className="text-base font-extrabold text-[#0A1F44]">WhatsApp Channel</h2>
              <p className="mt-1 text-xs leading-relaxed text-[#546E94]">
                Channel link has not been added by the Administrator yet.
              </p>
            </div>
          </motion.div>
        )}
      </div>

      {settings.support_info && (
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.28, delay: 0.1 }}
          className="rounded-3xl border border-[#0B409C]/12 bg-white p-5 shadow-[0_14px_34px_-18px_rgba(10,31,68,0.16)]"
        >
          <div className="flex items-center justify-between gap-3">
            <h3 className="text-sm font-extrabold text-[#0A1F44]">Additional Support Details</h3>
            <CopyButton value={settings.support_info} label="Copy Info" />
          </div>
          <p className="mt-3 whitespace-pre-line rounded-2xl bg-[#F6FAFF] p-4 text-sm font-medium text-[#0A1F44]">
            {settings.support_info}
          </p>
        </motion.div>
      )}
    </div>
  );
}
