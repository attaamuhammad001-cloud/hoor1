import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { CheckCircle2, Crown, Edit3, ExternalLink, MessageCircle, Plus, RefreshCw, Search, Trash2, XCircle } from 'lucide-react';
import { api, formatDateOnly, formatDateTime, formatPKR, HOOR_PLAN_FALLBACK } from '../../lib/api';
import type { PaymentMethod, Plan, WhatsAppRewardRecord } from '../../types';
import { NftAvatar } from '../../components/NftAvatar';
import {
  CopyButton,
  ImgBBUploadInput,
  LoadingSkeleton,
  ModalSheet,
  StatusIndicator,
} from '../../components/UI';

type NotifyFn = (msg: string, type?: 'success' | 'error') => void;

/** E) PLANS MANAGEMENT */
export function AdminPlansTab({ notify }: { notify: NotifyFn }) {
  const [plans, setPlans] = useState<Plan[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Plan | null>(null);

  const [name, setName] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [price, setPrice] = useState('');
  const [dailyEarning, setDailyEarning] = useState('');
  const [durationDays, setDurationDays] = useState('');
  const [firstEarningType, setFirstEarningType] = useState<'instant' | 'after_24h'>('after_24h');
  const [isActive, setIsActive] = useState(true);
  const [saving, setSaving] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const res = await api<{ plans: Plan[] }>('/api/admin/plans');
      setPlans(res.plans || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const openCreate = () => {
    setEditing(null);
    setName('');
    setImageUrl('');
    setPrice('');
    setDailyEarning('');
    setDurationDays('');
    setFirstEarningType('after_24h');
    setIsActive(true);
    setModalOpen(true);
  };

  const openEdit = (p: Plan) => {
    setEditing(p);
    setName(p.name);
    setImageUrl(p.image_url || '');
    setPrice(String(p.price));
    setDailyEarning(String(p.daily_earning));
    setDurationDays(String(p.duration_days));
    setFirstEarningType(p.first_earning_type);
    setIsActive(Boolean(p.is_active));
    setModalOpen(true);
  };

  const totalReturnCalc =
    Number(dailyEarning || 0) > 0 && Number(durationDays || 0) > 0
      ? Number(dailyEarning) * Number(durationDays)
      : 0;

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        name: name.trim(),
        image_url: imageUrl.trim(),
        price: Number(price),
        daily_earning: Number(dailyEarning),
        duration_days: Number(durationDays),
        first_earning_type: firstEarningType,
        is_active: isActive,
      };
      if (editing) {
        await api(`/api/admin/plans/${editing.id}`, { method: 'PUT', body: JSON.stringify(payload) });
        notify('Plan updated.', 'success');
      } else {
        await api('/api/admin/plans', { method: 'POST', body: JSON.stringify(payload) });
        notify('Investment plan created.', 'success');
      }
      setModalOpen(false);
      await load();
    } catch (err: any) {
      notify(err.message || 'Could not save plan.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: number) => {
    try {
      await api(`/api/admin/plans/${id}`, { method: 'DELETE' });
      notify('Plan deleted.', 'success');
      await load();
    } catch (err: any) {
      notify(err.message || 'Could not delete plan.', 'error');
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-extrabold text-[#0A1F44]">Plans Management</h2>
          <p className="text-xs text-[#4C6488]">Create plans with Instant or After 24 Hours first earning timing</p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="hoor-btn-emerald inline-flex min-h-[42px] items-center gap-1.5 rounded-xl px-4 text-xs font-bold"
        >
          <Plus className="h-4 w-4" />
          <span>Add New Plan</span>
        </button>
      </div>

      {loading ? (
        <LoadingSkeleton rows={3} />
      ) : plans.length === 0 ? (
        <div className="hoor-glass rounded-3xl p-10 text-center text-sm text-[#4C6488]">
          No investment plans created yet. Click “Add New Plan” to create your first plan.
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {plans.map((p) => (
            <div key={p.id} className="hoor-glass flex flex-col overflow-hidden rounded-3xl">
              <div className="relative h-44 w-full overflow-hidden bg-[#EDF4FC]">
                <img
                  src={p.image_url || HOOR_PLAN_FALLBACK}
                  alt={p.name}
                  referrerPolicy="no-referrer"
                  onError={(e) => {
                    (e.currentTarget as HTMLImageElement).src = HOOR_PLAN_FALLBACK;
                  }}
                  className="h-full w-full object-cover"
                />
                <div className="absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-[#0A1F44]/85 via-[#0A1F44]/40 to-transparent" />
                <div className="absolute bottom-2.5 left-4 right-4 flex items-center justify-between gap-2">
                  <span className="truncate font-extrabold text-white">{p.name}</span>
                  <span className="rounded-lg bg-white/95 px-2 py-0.5">
                    <StatusIndicator status={p.is_active ? 'active' : 'inactive'} />
                  </span>
                </div>
              </div>
              <div className="flex flex-1 flex-col justify-between space-y-3 p-4 text-xs">
                <div className="grid grid-cols-2 gap-2.5 rounded-2xl border border-[#0B409C]/10 bg-[#F5F9FF] p-3 tabular-nums">
                  <div>
                    <p className="text-[#546E94]">Price</p>
                    <p className="font-extrabold text-[#0A1F44]">{formatPKR(p.price)}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-[#546E94]">Daily Earning</p>
                    <p className="font-extrabold text-emerald-700">{formatPKR(p.daily_earning)}</p>
                  </div>
                  <div>
                    <p className="text-[#546E94]">Duration</p>
                    <p className="font-extrabold text-[#0A1F44]">{p.duration_days} Days</p>
                  </div>
                  <div className="text-right">
                    <p className="text-[#546E94]">Total Return</p>
                    <p className="font-extrabold text-amber-700">{formatPKR(p.total_return)}</p>
                  </div>
                </div>
                <p className="text-[#4C6488]">
                  First Earning:{' '}
                  <strong className="text-[#0B409C]">
                    {p.first_earning_type === 'instant' ? 'Instant' : 'After 24 Hours'}
                  </strong>
                </p>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => openEdit(p)}
                    className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-[#0B409C]/20 bg-[#EDF4FC] font-bold text-[#0B409C] transition hover:border-emerald-500 hover:bg-emerald-50 hover:text-emerald-700"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                    <span>Edit</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDelete(p.id)}
                    className="inline-flex min-h-[38px] items-center justify-center rounded-xl border border-rose-200 bg-rose-50 px-3 text-rose-600 transition hover:bg-rose-100"
                    aria-label="Delete plan"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      <ModalSheet open={modalOpen} onClose={() => setModalOpen(false)} title={editing ? 'Edit Plan' : 'Create Investment Plan'}>
        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-bold text-[#0A1F44]">Plan Name</label>
            <input type="text" required value={name} onChange={(e) => setName(e.target.value)} className="hoor-input h-11 w-full rounded-xl px-3.5 text-sm" placeholder="e.g. Emerald Crown Plan" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-[#0A1F44]">Plan NFT Image (ImgBB)</label>
            <ImgBBUploadInput value={imageUrl} onChange={setImageUrl} label="Upload Plan Artwork" onNotify={notify} />
          </div>
          <div className="grid grid-cols-3 gap-2.5">
            <div>
              <label className="mb-1 block text-xs font-bold text-[#0A1F44]">Price (PKR)</label>
              <input type="number" min="1" required value={price} onChange={(e) => setPrice(e.target.value)} className="hoor-input tabular-nums h-11 w-full rounded-xl px-3 text-sm" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-[#0A1F44]">Daily Earning</label>
              <input type="number" min="1" required value={dailyEarning} onChange={(e) => setDailyEarning(e.target.value)} className="hoor-input tabular-nums h-11 w-full rounded-xl px-3 text-sm" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-[#0A1F44]">Days</label>
              <input type="number" min="1" required value={durationDays} onChange={(e) => setDurationDays(e.target.value)} className="hoor-input tabular-nums h-11 w-full rounded-xl px-3 text-sm" />
            </div>
          </div>

          <div className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-xs tabular-nums text-amber-800">
            Auto-calculated Total Return: <strong>{formatPKR(totalReturnCalc)}</strong>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-bold text-[#0A1F44]">First Earning Timing</label>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setFirstEarningType('instant')}
                className={`min-h-[44px] rounded-xl border text-xs font-bold transition ${
                  firstEarningType === 'instant'
                    ? 'border-emerald-600 bg-emerald-600 text-white shadow-sm'
                    : 'border-[#0B409C]/15 bg-[#F4F8FD] text-[#4C6488]'
                }`}
              >
                Instant on Activation
              </button>
              <button
                type="button"
                onClick={() => setFirstEarningType('after_24h')}
                className={`min-h-[44px] rounded-xl border text-xs font-bold transition ${
                  firstEarningType === 'after_24h'
                    ? 'border-emerald-600 bg-emerald-600 text-white shadow-sm'
                    : 'border-[#0B409C]/15 bg-[#F4F8FD] text-[#4C6488]'
                }`}
              >
                After 24 Hours
              </button>
            </div>
          </div>

          <label className="flex items-center gap-2 text-xs font-semibold text-[#0A1F44]">
            <input type="checkbox" checked={isActive} onChange={(e) => setIsActive(e.target.checked)} className="h-4 w-4 accent-emerald-600" />
            <span>Active (visible to users)</span>
          </label>

          <button type="submit" disabled={saving} className="hoor-btn-emerald min-h-[48px] w-full rounded-2xl text-sm font-bold disabled:opacity-60">
            {saving ? 'Saving…' : editing ? 'Save Plan Changes' : 'Create Plan'}
          </button>
        </form>
      </ModalSheet>
    </div>
  );
}

/** F) DEDICATED TEAM LEADER PLAN PAGE (ZERO UPLINE COMMISSION) */
export function AdminTeamLeaderTab({ notify }: { notify: NotifyFn }) {
  const [phone, setPhone] = useState('');
  const [searching, setSearching] = useState(false);
  const [found, setFound] = useState<any | null>(null);
  const [plans, setPlans] = useState<Plan[]>([]);
  const [selectedPlanId, setSelectedPlanId] = useState<number>(0);
  const [activating, setActivating] = useState(false);

  useEffect(() => {
    void (async () => {
      const res = await api<{ plans: Plan[] }>('/api/admin/plans');
      setPlans(res.plans || []);
      if (res.plans?.length) setSelectedPlanId(res.plans[0].id);
    })();
  }, []);

  const handleSearch = async (e: FormEvent) => {
    e.preventDefault();
    if (!phone.trim()) return;
    setSearching(true);
    setFound(null);
    try {
      const res = await api<any>(`/api/admin/users/by-phone/${encodeURIComponent(phone.trim())}`);
      setFound(res);
    } catch (err: any) {
      notify(err.message || 'User not found.', 'error');
    } finally {
      setSearching(false);
    }
  };

  const handleActivate = async () => {
    if (!found?.user?.mobile || !selectedPlanId) return;
    setActivating(true);
    try {
      const res = await api<{ message: string }>('/api/admin/team-leader-plan', {
        method: 'POST',
        body: JSON.stringify({
          mobile: found.user.mobile,
          plan_id: selectedPlanId,
        }),
      });
      notify(res.message, 'success');
      const refreshed = await api<any>(`/api/admin/users/by-phone/${encodeURIComponent(found.user.mobile)}`);
      setFound(refreshed);
    } catch (err: any) {
      notify(err.message || 'Activation failed.', 'error');
    } finally {
      setActivating(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div className="flex items-center gap-3">
        <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-amber-300 bg-amber-50 text-amber-600 shadow-sm">
          <Crown className="h-6 w-6" />
        </div>
        <div>
          <h2 className="text-xl font-extrabold text-[#0A1F44]">Team Leader Plan</h2>
          <p className="text-xs text-[#4C6488]">
            Direct admin plan activation — <strong className="text-amber-700">0% upline commission</strong>, no Deposit Balance deducted.
          </p>
        </div>
      </div>

      <form onSubmit={handleSearch} className="hoor-glass flex flex-wrap gap-3 rounded-3xl p-5">
        <div className="relative min-w-[200px] flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#546E94]" />
          <input
            type="tel"
            required
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="Enter user mobile number (e.g. 03001234567)"
            className="hoor-input tabular-nums h-12 w-full rounded-xl pl-10 pr-4 text-sm"
          />
        </div>
        <button
          type="submit"
          disabled={searching}
          className="hoor-btn-emerald min-h-[48px] rounded-xl px-6 text-sm font-bold disabled:opacity-60"
        >
          {searching ? 'Finding…' : 'Lookup User'}
        </button>
      </form>

      {found && (
        <div className="hoor-glass-gold space-y-5 rounded-3xl p-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <NftAvatar seed={found.user.avatar_seed} name={found.user.full_name} size={60} />
              <div>
                <h3 className="text-lg font-extrabold text-[#0A1F44]">{found.user.full_name}</h3>
                <div className="mt-1 flex flex-wrap items-center gap-2 text-xs">
                  <span className="tabular-nums font-mono font-semibold text-[#0A1F44]">{found.user.mobile}</span>
                  <CopyButton value={found.user.mobile} compact label="Copy" />
                  <span className="font-mono font-bold text-[#0B409C]">{found.user.refer_code}</span>
                </div>
                <p className="mt-1 text-xs text-[#546E94]">Joined {formatDateOnly(found.user.created_at)}</p>
              </div>
            </div>
            <div className="space-y-0.5 text-right text-xs tabular-nums">
              <p className="text-[#4C6488]">Deposit: <strong className="text-emerald-700">{formatPKR(found.user.deposit_balance)}</strong></p>
              <p className="text-[#4C6488]">Wallet: <strong className="text-amber-700">{formatPKR(found.user.wallet_balance)}</strong></p>
              <p className="text-[#4C6488]">Active Plans: <strong className="text-[#0A1F44]">{found.active_plans.length}</strong></p>
            </div>
          </div>

          <div className="space-y-3 border-t border-amber-200 pt-4">
            <label className="block text-sm font-extrabold text-[#0A1F44]">Select Plan to Grant</label>
            {plans.length === 0 ? (
              <p className="text-xs text-amber-700">Create at least one plan in Plans Management first.</p>
            ) : (
              <>
                <select
                  value={selectedPlanId}
                  onChange={(e) => setSelectedPlanId(Number(e.target.value))}
                  className="hoor-input h-12 w-full rounded-xl bg-white px-4 text-sm"
                >
                  {plans.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} — {formatPKR(p.price)} (Daily {formatPKR(p.daily_earning)} × {p.duration_days} days, {p.first_earning_type === 'instant' ? 'Instant' : 'After 24h'})
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={activating}
                  onClick={() => void handleActivate()}
                  className="hoor-btn-gold min-h-[50px] w-full rounded-2xl text-sm font-extrabold disabled:opacity-55"
                >
                  {activating ? 'Activating…' : 'Activate Team Leader Plan (0% Upline Commission)'}
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

/** G) PROMO CODES MANAGEMENT */
export function AdminPromosTab({ notify }: { notify: NotifyFn }) {
  const [codes, setCodes] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [code, setCode] = useState('');
  const [reward, setReward] = useState('');
  const [maxUses, setMaxUses] = useState('100');
  const [expiresAt, setExpiresAt] = useState('');
  const [oneTime, setOneTime] = useState(true);
  const [saving, setSaving] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const res = await api<{ promo_codes: any[] }>('/api/admin/promo-codes');
      setCodes(res.promo_codes || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api('/api/admin/promo-codes', {
        method: 'POST',
        body: JSON.stringify({
          code: code.trim().toUpperCase(),
          reward_amount: Number(reward),
          max_uses: Number(maxUses),
          expires_at: expiresAt || null,
          one_time_per_user: oneTime,
          is_active: true,
        }),
      });
      notify('Promo code created!', 'success');
      setCode('');
      setReward('');
      setExpiresAt('');
      await load();
    } catch (err: any) {
      notify(err.message || 'Could not create promo code.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (item: any) => {
    await api(`/api/admin/promo-codes/${item.id}`, {
      method: 'PUT',
      body: JSON.stringify({ ...item, is_active: !item.is_active }),
    });
    await load();
  };

  const removeCode = async (id: number) => {
    await api(`/api/admin/promo-codes/${id}`, { method: 'DELETE' });
    notify('Promo code deleted.', 'success');
    await load();
  };

  return (
    <div className="space-y-5">
      <h2 className="text-xl font-extrabold text-[#0A1F44]">Promo Codes Management</h2>

      <form onSubmit={handleCreate} className="hoor-glass space-y-4 rounded-3xl p-5">
        <p className="text-sm font-extrabold text-[#0B409C]">Create New Promo Code</p>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <input type="text" required value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="CODE (e.g. HOOR500)" className="hoor-input h-11 rounded-xl px-3.5 font-mono text-sm uppercase" />
          <input type="number" min="1" required value={reward} onChange={(e) => setReward(e.target.value)} placeholder="Reward (PKR)" className="hoor-input tabular-nums h-11 rounded-xl px-3.5 text-sm" />
          <input type="number" min="1" required value={maxUses} onChange={(e) => setMaxUses(e.target.value)} placeholder="Max Uses" className="hoor-input tabular-nums h-11 rounded-xl px-3.5 text-sm" />
          <input type="datetime-local" value={expiresAt} onChange={(e) => setExpiresAt(e.target.value)} className="hoor-input h-11 rounded-xl px-3 text-xs" />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <label className="flex items-center gap-2 text-xs font-semibold text-[#0A1F44]">
            <input type="checkbox" checked={oneTime} onChange={(e) => setOneTime(e.target.checked)} className="h-4 w-4 accent-emerald-600" />
            <span>One-time per user</span>
          </label>
          <button type="submit" disabled={saving} className="hoor-btn-emerald min-h-[42px] rounded-xl px-6 text-xs font-bold disabled:opacity-60">
            {saving ? 'Creating…' : 'Create Promo Code'}
          </button>
        </div>
      </form>

      <div className="hoor-glass overflow-hidden rounded-3xl">
        {loading ? (
          <div className="p-4"><LoadingSkeleton rows={2} /></div>
        ) : codes.length === 0 ? (
          <div className="p-8 text-center text-sm text-[#4C6488]">No promo codes yet.</div>
        ) : (
          <div className="divide-y divide-[#0B409C]/8">
            {codes.map((c) => (
              <div key={c.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 text-xs">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-base font-extrabold text-[#0B409C]">{c.code}</span>
                    <CopyButton value={c.code} compact label="Copy" />
                    <StatusIndicator status={c.is_active ? 'active' : 'inactive'} />
                  </div>
                  <p className="mt-1 tabular-nums text-[#4C6488]">
                    Reward: <strong className="text-emerald-700">{formatPKR(c.reward_amount)}</strong> · Used {c.used_count}/{c.max_uses}
                    {c.expires_at ? ` · Expires ${formatDateOnly(c.expires_at)}` : ' · No expiry'}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void toggleActive(c)}
                    className="rounded-xl border border-[#0B409C]/20 bg-[#EDF4FC] px-3 py-2 font-bold text-[#0B409C] transition hover:bg-emerald-50 hover:text-emerald-700"
                  >
                    {c.is_active ? 'Disable' : 'Enable'}
                  </button>
                  <button
                    type="button"
                    onClick={() => void removeCode(c.id)}
                    className="rounded-xl border border-rose-200 bg-rose-50 p-2 text-rose-600 transition hover:bg-rose-100"
                    aria-label="Delete promo"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

/** H1) DEDICATED DEPOSIT METHODS PAGE */
export function AdminDepositMethodsTab({ notify }: { notify: NotifyFn }) {
  const [methods, setMethods] = useState<PaymentMethod[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [mName, setMName] = useState('');
  const [mAccNum, setMAccNum] = useState('');
  const [mHolder, setMHolder] = useState('');
  const [mLogo, setMLogo] = useState('');
  const [saving, setSaving] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const res = await api<{ deposit_methods: PaymentMethod[] }>('/api/admin/payment-methods');
      setMethods(res.deposit_methods || []);
    } catch (err: any) {
      notify(err.message || 'Could not load deposit methods.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const addMethod = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api('/api/admin/payment-methods', {
        method: 'POST',
        body: JSON.stringify({
          type: 'deposit',
          name: mName.trim(),
          account_number: mAccNum.trim(),
          account_holder_name: mHolder.trim() || null,
          logo_url: mLogo.trim(),
          is_active: true,
        }),
      });
      notify('Deposit method added.', 'success');
      setModalOpen(false);
      setMName('');
      setMAccNum('');
      setMHolder('');
      setMLogo('');
      await load();
    } catch (err: any) {
      notify(err.message || 'Could not add deposit method.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const deleteMethod = async (id: number) => {
    await api(`/api/admin/payment-methods/${id}`, { method: 'DELETE' });
    notify('Deposit method deleted.', 'success');
    await load();
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-extrabold text-[#0A1F44]">Deposit Methods</h2>
          <p className="text-xs text-[#4C6488]">
            Manage receiving accounts shown to users on the Deposit page. Holder name is optional.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="hoor-btn-emerald inline-flex min-h-[42px] items-center gap-1.5 rounded-xl px-4 text-xs font-extrabold"
        >
          <Plus className="h-4 w-4" />
          <span>Add Deposit Method</span>
        </button>
      </div>

      {loading ? (
        <LoadingSkeleton rows={3} />
      ) : methods.length === 0 ? (
        <div className="hoor-glass rounded-3xl p-10 text-center text-sm text-[#4C6488]">
          No deposit methods added yet (e.g. JazzCash, Easypaisa, Bank Transfer).
        </div>
      ) : (
        <div className="grid gap-3.5 sm:grid-cols-2">
          {methods.map((m) => (
            <div key={m.id} className="hoor-glass flex items-center justify-between gap-3 rounded-3xl p-4">
              <div className="flex min-w-0 items-center gap-3.5">
                {m.logo_url ? (
                  <img
                    src={m.logo_url}
                    alt={m.name}
                    referrerPolicy="no-referrer"
                    className="h-12 w-12 shrink-0 rounded-2xl border border-[#0B409C]/12 bg-white object-contain p-1 shadow-sm"
                  />
                ) : (
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#EDF4FC] text-xs font-extrabold text-[#0B409C]">
                    {m.name.slice(0, 2).toUpperCase()}
                  </div>
                )}
                <div className="min-w-0 text-xs">
                  <p className="truncate text-sm font-extrabold text-[#0A1F44]">{m.name}</p>
                  <p className="font-mono font-bold text-[#0B409C]">{m.account_number}</p>
                  {m.account_holder_name && <p className="truncate text-[#4C6488]">{m.account_holder_name}</p>}
                </div>
              </div>
              <button
                type="button"
                onClick={() => void deleteMethod(m.id)}
                className="rounded-xl border border-rose-200 bg-rose-50 p-2.5 text-rose-600 transition hover:bg-rose-100"
                aria-label="Delete deposit method"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>
      )}

      <ModalSheet open={modalOpen} onClose={() => setModalOpen(false)} title="Add Deposit Method">
        <form onSubmit={addMethod} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-bold text-[#0A1F44]">Method Name</label>
            <input type="text" required value={mName} onChange={(e) => setMName(e.target.value)} placeholder="e.g. JazzCash, Easypaisa" className="hoor-input h-11 w-full rounded-xl px-3.5 text-sm" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-[#0A1F44]">Account Number</label>
            <input type="text" required value={mAccNum} onChange={(e) => setMAccNum(e.target.value)} placeholder="03001234567" className="hoor-input tabular-nums h-11 w-full rounded-xl px-3.5 text-sm" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-[#0A1F44]">Account Holder Name (Optional)</label>
            <input type="text" value={mHolder} onChange={(e) => setMHolder(e.target.value)} placeholder="Leave blank to hide on deposit page" className="hoor-input h-11 w-full rounded-xl px-3.5 text-sm" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-[#0A1F44]">Method Logo (ImgBB)</label>
            <ImgBBUploadInput value={mLogo} onChange={setMLogo} label="Upload Method Logo" onNotify={notify} />
          </div>
          <button type="submit" disabled={saving} className="hoor-btn-emerald min-h-[48px] w-full rounded-2xl text-sm font-extrabold disabled:opacity-60">
            {saving ? 'Saving…' : 'Add Deposit Method'}
          </button>
        </form>
      </ModalSheet>
    </div>
  );
}

/** H2) DEDICATED WITHDRAWAL METHODS PAGE */
export function AdminWithdrawalMethodsTab({ notify }: { notify: NotifyFn }) {
  const [methods, setMethods] = useState<PaymentMethod[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [mName, setMName] = useState('');
  const [mLogo, setMLogo] = useState('');
  const [saving, setSaving] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const res = await api<{ withdrawal_methods: PaymentMethod[] }>('/api/admin/payment-methods');
      setMethods(res.withdrawal_methods || []);
    } catch (err: any) {
      notify(err.message || 'Could not load withdrawal methods.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const addMethod = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api('/api/admin/payment-methods', {
        method: 'POST',
        body: JSON.stringify({
          type: 'withdrawal',
          name: mName.trim(),
          account_number: null,
          account_holder_name: null,
          logo_url: mLogo.trim(),
          is_active: true,
        }),
      });
      notify('Withdrawal method added.', 'success');
      setModalOpen(false);
      setMName('');
      setMLogo('');
      await load();
    } catch (err: any) {
      notify(err.message || 'Could not add withdrawal method.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const deleteMethod = async (id: number) => {
    await api(`/api/admin/payment-methods/${id}`, { method: 'DELETE' });
    notify('Withdrawal method deleted.', 'success');
    await load();
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-extrabold text-[#0A1F44]">Withdrawal Methods</h2>
          <p className="text-xs text-[#4C6488]">
            Users select from these channels when binding their payout account.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="hoor-btn-gold inline-flex min-h-[42px] items-center gap-1.5 rounded-xl px-4 text-xs font-extrabold"
        >
          <Plus className="h-4 w-4" />
          <span>Add Withdrawal Method</span>
        </button>
      </div>

      {loading ? (
        <LoadingSkeleton rows={3} />
      ) : methods.length === 0 ? (
        <div className="hoor-glass rounded-3xl p-10 text-center text-sm text-[#4C6488]">
          No withdrawal methods added yet (e.g. JazzCash, Easypaisa, SadaPay).
        </div>
      ) : (
        <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
          {methods.map((m) => (
            <div key={m.id} className="hoor-glass flex items-center justify-between gap-3 rounded-3xl p-4">
              <div className="flex min-w-0 items-center gap-3.5">
                {m.logo_url ? (
                  <img
                    src={m.logo_url}
                    alt={m.name}
                    referrerPolicy="no-referrer"
                    className="h-12 w-12 shrink-0 rounded-2xl border border-[#0B409C]/12 bg-white object-contain p-1 shadow-sm"
                  />
                ) : (
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#EDF4FC] text-xs font-extrabold text-[#0B409C]">
                    {m.name.slice(0, 2).toUpperCase()}
                  </div>
                )}
                <p className="truncate text-sm font-extrabold text-[#0A1F44]">{m.name}</p>
              </div>
              <button
                type="button"
                onClick={() => void deleteMethod(m.id)}
                className="rounded-xl border border-rose-200 bg-rose-50 p-2.5 text-rose-600 transition hover:bg-rose-100"
                aria-label="Delete withdrawal method"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>
      )}

      <ModalSheet open={modalOpen} onClose={() => setModalOpen(false)} title="Add Withdrawal Method">
        <form onSubmit={addMethod} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-bold text-[#0A1F44]">Method Name</label>
            <input type="text" required value={mName} onChange={(e) => setMName(e.target.value)} placeholder="e.g. JazzCash, Easypaisa, NayaPay" className="hoor-input h-11 w-full rounded-xl px-3.5 text-sm" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-[#0A1F44]">Method Logo (ImgBB)</label>
            <ImgBBUploadInput value={mLogo} onChange={setMLogo} label="Upload Method Logo" onNotify={notify} />
          </div>
          <button type="submit" disabled={saving} className="hoor-btn-gold min-h-[48px] w-full rounded-2xl text-sm font-extrabold disabled:opacity-60">
            {saving ? 'Saving…' : 'Add Withdrawal Method'}
          </button>
        </form>
      </ModalSheet>
    </div>
  );
}

/** I) PLATFORM SETTINGS (Streamlined — Payment Methods moved to separate sidebar pages!) */
export function AdminSettingsTab({
  notify,
  onSettingsChanged,
}: {
  notify: NotifyFn;
  onSettingsChanged: () => void;
}) {
  const [settings, setSettings] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const res = await api<{ settings: Record<string, string> }>('/api/admin/settings');
      setSettings(res.settings || {});
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const saveSettings = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api('/api/admin/settings', {
        method: 'PUT',
        body: JSON.stringify(settings),
      });
      notify('Settings saved successfully!', 'success');
      onSettingsChanged();
    } catch (err: any) {
      notify(err.message || 'Could not save settings.', 'error');
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <LoadingSkeleton rows={4} />;

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-extrabold text-[#0A1F44]">Platform Settings</h2>
        <p className="text-xs text-[#4C6488]">
          Configure platform name, ImgBB key, rules, withdrawal tax, and referral rates.
        </p>
      </div>

      <form onSubmit={saveSettings} className="hoor-glass space-y-5 rounded-3xl p-5 sm:p-6">
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-bold text-[#0A1F44]">Website Name</label>
            <input type="text" value={settings.site_name || ''} onChange={(e) => setSettings({ ...settings, site_name: e.target.value })} className="hoor-input h-11 w-full rounded-xl px-3.5 text-sm" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-amber-700">ImgBB API Key (For All Image Uploads)</label>
            <input type="text" value={settings.imgbb_api_key || ''} onChange={(e) => setSettings({ ...settings, imgbb_api_key: e.target.value })} placeholder="Paste your ImgBB API key" className="hoor-input h-11 w-full rounded-xl px-3.5 font-mono text-xs" />
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-bold text-[#0A1F44]">Quick Deposit Amounts (comma separated)</label>
            <input type="text" value={settings.quick_amounts || ''} onChange={(e) => setSettings({ ...settings, quick_amounts: e.target.value })} placeholder="500,1000,2000,5000,10000" className="hoor-input tabular-nums h-11 w-full rounded-xl px-3.5 text-sm" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-bold text-[#0A1F44]">Min Withdrawal</label>
              <input type="number" min="1" value={settings.min_withdrawal || '300'} onChange={(e) => setSettings({ ...settings, min_withdrawal: e.target.value })} className="hoor-input tabular-nums h-11 w-full rounded-xl px-3.5 text-sm" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-rose-600">Withdrawal Tax (%)</label>
              <input type="number" min="0" max="90" step="0.1" value={settings.withdrawal_tax_percent || '0'} onChange={(e) => setSettings({ ...settings, withdrawal_tax_percent: e.target.value })} className="hoor-input tabular-nums h-11 w-full rounded-xl px-3.5 text-sm" />
            </div>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-3">
          <div>
            <label className="mb-1 block text-xs font-bold text-[#0A1F44]">Level 1 Ref (%)</label>
            <input type="number" min="0" step="0.1" value={settings.referral_l1_percent || '10'} onChange={(e) => setSettings({ ...settings, referral_l1_percent: e.target.value })} className="hoor-input tabular-nums h-11 w-full rounded-xl px-3 text-sm" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-[#0A1F44]">Level 2 Ref (%)</label>
            <input type="number" min="0" step="0.1" value={settings.referral_l2_percent || '2'} onChange={(e) => setSettings({ ...settings, referral_l2_percent: e.target.value })} className="hoor-input tabular-nums h-11 w-full rounded-xl px-3 text-sm" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-[#0A1F44]">Level 3 Ref (%)</label>
            <input type="number" min="0" step="0.1" value={settings.referral_l3_percent || '1'} onChange={(e) => setSettings({ ...settings, referral_l3_percent: e.target.value })} className="hoor-input tabular-nums h-11 w-full rounded-xl px-3 text-sm" />
          </div>
        </div>

        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-4 space-y-4">
          <div className="flex items-center gap-2">
            <MessageCircle className="h-4 w-4 text-emerald-700" />
            <p className="text-sm font-extrabold text-emerald-900">Free PKR &amp; WhatsApp Channel Reward</p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-bold text-[#0A1F44]">Free Reward Amount (PKR)</label>
              <input
                type="number"
                min="0"
                step="1"
                value={settings.free_reward_amount ?? '50'}
                onChange={(e) => setSettings({ ...settings, free_reward_amount: e.target.value })}
                placeholder="50"
                className="hoor-input tabular-nums h-11 w-full rounded-xl bg-white px-3.5 text-sm"
              />
              <p className="mt-1 text-[11px] text-[#4C6488]">Shown on Dashboard as “گیٹ فری Rs X”.</p>
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-[#0A1F44]">WhatsApp Channel Link</label>
              <input
                type="text"
                inputMode="url"
                value={settings.whatsapp_channel_url || ''}
                onChange={(e) => setSettings({ ...settings, whatsapp_channel_url: e.target.value })}
                placeholder="https://whatsapp.com/channel/..."
                className="hoor-input h-11 w-full rounded-xl bg-white px-3.5 text-xs"
              />
              <p className="mt-1 text-[11px] text-[#4C6488]">Opened from Dashboard, Reward modal &amp; Welcome popup.</p>
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-amber-200 bg-amber-50/50 p-4 space-y-4">
          <div>
            <p className="text-sm font-extrabold text-amber-900">Company Certificates (Quick Actions → Certificates)</p>
            <p className="text-[11px] text-[#4C6488]">Upload up to 2 official certificates displayed in the user Certificates popup.</p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2 rounded-2xl border border-white bg-white/90 p-3">
              <label className="block text-xs font-bold text-[#0A1F44]">Certificate 1</label>
              <ImgBBUploadInput
                value={settings.certificate_1_url || ''}
                onChange={(url) => setSettings({ ...settings, certificate_1_url: url })}
                label="Upload Certificate 1"
                onNotify={notify}
              />
              {settings.certificate_1_url && (
                <button
                  type="button"
                  onClick={() => setSettings({ ...settings, certificate_1_url: '' })}
                  className="text-[11px] font-bold text-rose-600 hover:underline"
                >
                  Remove Certificate 1
                </button>
              )}
            </div>
            <div className="space-y-2 rounded-2xl border border-white bg-white/90 p-3">
              <label className="block text-xs font-bold text-[#0A1F44]">Certificate 2</label>
              <ImgBBUploadInput
                value={settings.certificate_2_url || ''}
                onChange={(url) => setSettings({ ...settings, certificate_2_url: url })}
                label="Upload Certificate 2"
                onNotify={notify}
              />
              {settings.certificate_2_url && (
                <button
                  type="button"
                  onClick={() => setSettings({ ...settings, certificate_2_url: '' })}
                  className="text-[11px] font-bold text-rose-600 hover:underline"
                >
                  Remove Certificate 2
                </button>
              )}
            </div>
          </div>
        </div>

        <div>
          <label className="mb-1 block text-xs font-bold text-[#0A1F44]">Withdrawal Rules (one numbered rule per line)</label>
          <textarea rows={4} value={settings.withdrawal_rules || ''} onChange={(e) => setSettings({ ...settings, withdrawal_rules: e.target.value })} className="hoor-input w-full rounded-xl p-3.5 text-sm" />
        </div>

        <div>
          <label className="mb-1 block text-xs font-bold text-[#0A1F44]">Support / Help Contact Info</label>
          <textarea rows={2} value={settings.support_info || ''} onChange={(e) => setSettings({ ...settings, support_info: e.target.value })} placeholder="WhatsApp number, Telegram channel, or support email" className="hoor-input w-full rounded-xl p-3.5 text-sm" />
        </div>

        <button type="submit" disabled={saving} className="hoor-btn-emerald min-h-[48px] rounded-2xl px-8 text-sm font-extrabold disabled:opacity-60">
          {saving ? 'Saving Settings…' : 'Save Platform Settings'}
        </button>
      </form>
    </div>
  );
}

/** J) WHATSAPP SCREENSHOTS REVIEW PAGE (ONE-TIME FREE PKR CLAIM) */
export function AdminWhatsAppScreenshotsTab({
  notify,
  onPendingChange,
}: {
  notify: NotifyFn;
  onPendingChange: () => void;
}) {
  const [filter, setFilter] = useState<'pending' | 'approved' | 'rejected' | 'all'>('pending');
  const [items, setItems] = useState<WhatsAppRewardRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [rejectTarget, setRejectTarget] = useState<WhatsAppRewardRecord | null>(null);
  const [rejectNote, setRejectNote] = useState('');

  const load = async (status: string = filter) => {
    setLoading(true);
    try {
      const res = await api<{ rewards: WhatsAppRewardRecord[] }>(
        `/api/admin/whatsapp-rewards?status=${encodeURIComponent(status)}`,
      );
      setItems(res.rewards || []);
    } catch (err: any) {
      notify(err.message || 'Could not load WhatsApp screenshots.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load(filter);
  }, [filter]);

  const handleApprove = async (item: WhatsAppRewardRecord) => {
    setBusyId(item.id);
    try {
      const res = await api<{ message: string }>(
        `/api/admin/whatsapp-rewards/${item.id}/approve`,
        { method: 'POST' },
      );
      notify(res.message || `Approved +${formatPKR(item.reward_amount)}!`, 'success');
      onPendingChange();
      await load(filter);
    } catch (err: any) {
      notify(err.message || 'Could not approve screenshot.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleReject = async (e: FormEvent) => {
    e.preventDefault();
    if (!rejectTarget) return;
    setBusyId(rejectTarget.id);
    try {
      const res = await api<{ message: string }>(
        `/api/admin/whatsapp-rewards/${rejectTarget.id}/reject`,
        {
          method: 'POST',
          body: JSON.stringify({ admin_note: rejectNote.trim() }),
        },
      );
      notify(res.message || 'Submission rejected.', 'success');
      setRejectTarget(null);
      setRejectNote('');
      onPendingChange();
      await load(filter);
    } catch (err: any) {
      notify(err.message || 'Could not reject submission.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-extrabold text-[#0A1F44]">WhatsApp Screenshots</h2>
          <p className="text-xs text-[#4C6488]">
            Review channel follow proofs. Approving instantly adds Free PKR reward to user&apos;s Wallet Balance.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex flex-wrap gap-1.5 rounded-2xl border border-[#0B409C]/12 bg-white p-1">
            {(['pending', 'approved', 'rejected', 'all'] as const).map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setFilter(s)}
                className={`rounded-xl px-3 py-1.5 text-xs font-extrabold capitalize transition ${
                  filter === s
                    ? 'bg-gradient-to-r from-[#00A859] to-[#0B409C] text-white shadow-sm'
                    : 'text-[#4C6488] hover:bg-[#F0F6FD] hover:text-[#0A1F44]'
                }`}
              >
                {s}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => void load(filter)}
            className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[#0B409C]/15 bg-white text-[#0B409C] shadow-sm transition hover:border-emerald-500 hover:bg-emerald-50"
            aria-label="Refresh screenshots"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {loading ? (
        <LoadingSkeleton rows={3} />
      ) : items.length === 0 ? (
        <div className="hoor-glass rounded-3xl p-10 text-center text-sm text-[#4C6488]">
          No {filter === 'all' ? '' : filter} WhatsApp screenshot submissions found.
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {items.map((item) => (
            <div key={item.id} className="hoor-glass flex flex-col gap-3 rounded-3xl p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-extrabold text-[#0A1F44]">
                    {item.full_name || `User #${item.user_id}`}
                  </p>
                  <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-[#546E94]">
                    <span className="tabular-nums font-mono font-semibold text-[#0B409C]">{item.mobile}</span>
                    {item.refer_code && <span className="font-mono text-[11px]">{item.refer_code}</span>}
                  </div>
                  <p className="mt-1 text-[11px] text-[#546E94]">
                    Submitted: {formatDateTime(item.created_at)}
                  </p>
                </div>
                <div className="shrink-0 text-right">
                  <StatusIndicator status={item.status} />
                  <p className="tabular-nums mt-1 text-sm font-extrabold text-emerald-700">
                    +{formatPKR(item.reward_amount)}
                  </p>
                </div>
              </div>

              {/* Clickable Screenshot Proof Preview */}
              <button
                type="button"
                data-no-morph="true"
                onClick={() => setPreviewUrl(item.screenshot_url)}
                className="group relative overflow-hidden rounded-2xl border border-[#0B409C]/15 bg-[#F4F8FD]"
              >
                <img
                  src={item.screenshot_url}
                  alt={`WhatsApp proof by ${item.full_name || item.user_id}`}
                  referrerPolicy="no-referrer"
                  className="max-h-60 w-full object-contain bg-[#EDF4FC] transition group-hover:scale-[1.02]"
                />
                <span className="absolute bottom-2 right-2 inline-flex items-center gap-1 rounded-lg bg-[#0A1F44]/80 px-2.5 py-1 text-[10px] font-bold text-white">
                  <ExternalLink className="h-3 w-3" />
                  Tap to Zoom
                </span>
              </button>

              {item.admin_note && (
                <p className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                  <strong>Note:</strong> {item.admin_note}
                </p>
              )}

              {item.status === 'pending' && (
                <div className="flex gap-2.5 pt-1">
                  <button
                    type="button"
                    disabled={busyId === item.id}
                    onClick={() => void handleApprove(item)}
                    className="hoor-btn-emerald inline-flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-extrabold disabled:opacity-60"
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    <span>{busyId === item.id ? 'Approving…' : `Approve (+${formatPKR(item.reward_amount)})`}</span>
                  </button>
                  <button
                    type="button"
                    disabled={busyId === item.id}
                    onClick={() => {
                      setRejectTarget(item);
                      setRejectNote('');
                    }}
                    className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-4 text-xs font-extrabold text-rose-700 transition hover:bg-rose-100 disabled:opacity-60"
                  >
                    <XCircle className="h-4 w-4" />
                    <span>Reject</span>
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Full-Size Screenshot Preview */}
      <ModalSheet
        open={Boolean(previewUrl)}
        onClose={() => setPreviewUrl(null)}
        title="WhatsApp Follow Screenshot"
      >
        {previewUrl && (
          <div className="space-y-3">
            <img
              src={previewUrl}
              alt="WhatsApp Screenshot Full Size"
              referrerPolicy="no-referrer"
              className="max-h-[72vh] w-full rounded-2xl border border-[#0B409C]/15 bg-[#F4F8FD] object-contain"
            />
            <a
              href={previewUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-[#0B409C]/20 bg-[#EDF4FC] py-2.5 text-xs font-extrabold text-[#0B409C]"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              Open Full Image in New Tab
            </a>
          </div>
        )}
      </ModalSheet>

      {/* Reject Reason Modal */}
      <ModalSheet
        open={Boolean(rejectTarget)}
        onClose={() => setRejectTarget(null)}
        title="Reject Screenshot Proof"
      >
        {rejectTarget && (
          <form onSubmit={handleReject} className="space-y-4">
            <p className="text-xs text-[#4C6488]">
              Rejecting <strong>{rejectTarget.full_name}</strong> ({rejectTarget.mobile}) allows them to upload a valid screenshot again.
            </p>
            <div>
              <label className="mb-1 block text-xs font-bold text-[#0A1F44]">Reason / Note (Optional)</label>
              <textarea
                rows={3}
                value={rejectNote}
                onChange={(e) => setRejectNote(e.target.value)}
                placeholder="e.g. Channel follow not visible in screenshot."
                className="hoor-input w-full rounded-xl p-3 text-sm"
              />
            </div>
            <button
              type="submit"
              disabled={busyId === rejectTarget.id}
              className="min-h-[44px] w-full rounded-xl bg-rose-600 text-xs font-extrabold text-white transition hover:bg-rose-700 disabled:opacity-60"
            >
              {busyId === rejectTarget.id ? 'Rejecting…' : 'Confirm Reject'}
            </button>
          </form>
        )}
      </ModalSheet>
    </div>
  );
}
