import { useEffect, useState } from 'react';
import {
  Ban,
  CheckCircle2,
  Database,
  ExternalLink,
  Eye,
  LogIn,
  MessageSquareOff,
  Minus,
  Plus,
  Search,
  ShieldCheck,
  Users,
  XCircle,
} from 'lucide-react';
import { api, formatDateOnly, formatDateTime, formatPKR } from '../../lib/api';
import type { DepositRecord, User, WithdrawalRecord } from '../../types';
import { Icon3DBank } from '../../components/Icons3D';
import { NftAvatar } from '../../components/NftAvatar';
import { CopyButton, LoadingSkeleton, ModalSheet, StatusIndicator } from '../../components/UI';

type NotifyFn = (msg: string, type?: 'success' | 'error') => void;

/** A) ACCOUNTING OVERVIEW */
export function AdminOverviewTab({ notify }: { notify: NotifyFn }) {
  const [stats, setStats] = useState<Record<string, any> | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    void (async () => {
      try {
        const res = await api<Record<string, any>>('/api/admin/overview');
        setStats(res);
      } catch (err: any) {
        notify(err.message || 'Could not load overview metrics.', 'error');
      } finally {
        setLoading(false);
      }
    })();
  }, [notify]);

  if (loading || !stats) return <LoadingSkeleton rows={4} />;

  const cards = [
    { label: 'Total Users', value: String(stats.total_users), accent: 'text-[#0A1F44]', bar: 'from-[#0B409C] to-[#1B6DE2]' },
    { label: 'Approved Deposits', value: formatPKR(stats.total_deposits_approved), accent: 'text-emerald-700', bar: 'from-[#00A859] to-[#027A44]' },
    { label: `Pending Deposits (${stats.pending_deposits_count})`, value: formatPKR(stats.total_deposits_pending), accent: 'text-amber-600', bar: 'from-[#F0B323] to-[#CF8F0D]' },
    { label: 'Approved Withdrawals', value: formatPKR(stats.total_withdrawals_approved), accent: 'text-[#0B409C]', bar: 'from-[#1B6DE2] to-[#0B409C]' },
    { label: 'Net Withdrawals Paid', value: formatPKR(stats.total_withdrawals_net_paid), accent: 'text-emerald-700', bar: 'from-[#00A859] to-[#045F36]' },
    { label: `Pending Withdrawals (${stats.pending_withdrawals_count})`, value: formatPKR(stats.total_withdrawals_pending), accent: 'text-amber-600', bar: 'from-[#F0B323] to-[#B87A05]' },
    { label: 'Active Plans', value: String(stats.total_active_plans), accent: 'text-[#0A1F44]', bar: 'from-[#0B409C] to-[#00A859]' },
    { label: 'Total Plan Investment', value: formatPKR(stats.total_plan_investment), accent: 'text-amber-700', bar: 'from-[#F0B323] to-[#CF8F0D]' },
    { label: 'Total Earnings Paid', value: formatPKR(stats.total_earnings_paid), accent: 'text-emerald-700', bar: 'from-[#00A859] to-[#027A44]' },
    { label: 'Referral Commission Paid', value: formatPKR(stats.total_referral_commission_paid), accent: 'text-[#0B409C]', bar: 'from-[#1B6DE2] to-[#0B409C]' },
    { label: "Today's Deposits", value: formatPKR(stats.today_deposits), accent: 'text-emerald-700', bar: 'from-[#00A859] to-[#045F36]' },
    { label: "Today's Withdrawals", value: formatPKR(stats.today_withdrawals), accent: 'text-amber-700', bar: 'from-[#F0B323] to-[#CF8F0D]' },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-extrabold text-[#0A1F44]">Accounting Overview</h2>
          <p className="text-xs text-[#4C6488]">
            Real-time totals calculated directly from the database ledger
          </p>
        </div>
        <div className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-700">
          <Database className="h-3.5 w-3.5" />
          <span>DB: {String(stats.db_driver || 'mysql').toUpperCase()}</span>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map((c) => (
          <div key={c.label} className="hoor-glass relative overflow-hidden rounded-2xl p-4 transition hover:-translate-y-0.5">
            <div className={`h-1 w-10 rounded-full bg-gradient-to-r ${c.bar}`} />
            <p className="mt-3 text-xs font-semibold text-[#546E94]">{c.label}</p>
            <p className={`tabular-nums mt-1.5 text-2xl font-extrabold ${c.accent}`}>{c.value}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

/** B) USERS MANAGEMENT — Redesigned Cards + 10/page + Ban/Unban + Dedicated Team Popup + Simplified Balance Adjust */
export function AdminUsersTab({
  notify,
  onLoginAs,
}: {
  notify: NotifyFn;
  onLoginAs: (userId: number) => Promise<void>;
}) {
  const [users, setUsers] = useState<User[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalUsers, setTotalUsers] = useState(0);
  const [search, setSearch] = useState('');
  const [searchInput, setSearchInput] = useState('');
  const [loading, setLoading] = useState(true);

  const [detailOpen, setDetailOpen] = useState(false);
  const [detailData, setDetailData] = useState<any | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);

  const [teamOpen, setTeamOpen] = useState(false);
  const [teamData, setTeamData] = useState<any | null>(null);
  const [loadingTeam, setLoadingTeam] = useState(false);
  const [banBusyId, setBanBusyId] = useState<number | null>(null);
  const [chatBusyId, setChatBusyId] = useState<number | null>(null);

  // Simplified Balance Adjustment (NO reason field required!)
  const [adjBalanceType, setAdjBalanceType] = useState<'deposit' | 'wallet'>('deposit');
  const [adjAmount, setAdjAmount] = useState('');
  const [adjusting, setAdjusting] = useState(false);

  const loadUsers = async (p = page, q = search) => {
    setLoading(true);
    try {
      const res = await api<{
        users: User[];
        pagination: { page: number; per_page: number; total: number; total_pages: number };
      }>(`/api/admin/users?page=${p}&search=${encodeURIComponent(q)}`);
      setUsers(res.users || []);
      setPage(res.pagination.page);
      setTotalPages(res.pagination.total_pages);
      setTotalUsers(res.pagination.total);
    } catch (err: any) {
      notify(err.message || 'Could not load users.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadUsers(page, search);
  }, [page, search]);

  const openUserDetail = async (userId: number) => {
    setDetailOpen(true);
    setLoadingDetail(true);
    setDetailData(null);
    setAdjAmount('');
    try {
      const data = await api<any>(`/api/admin/users/${userId}`);
      setDetailData(data);
    } catch (err: any) {
      notify(err.message || 'Failed to load user details.', 'error');
      setDetailOpen(false);
    } finally {
      setLoadingDetail(false);
    }
  };

  const openUserTeam = async (userId: number) => {
    setTeamOpen(true);
    setLoadingTeam(true);
    setTeamData(null);
    try {
      const data = await api<any>(`/api/admin/users/${userId}`);
      setTeamData(data);
    } catch (err: any) {
      notify(err.message || 'Failed to load user team.', 'error');
      setTeamOpen(false);
    } finally {
      setLoadingTeam(false);
    }
  };

  const handleAdjustBalance = async (direction: 'add' | 'subtract') => {
    if (!detailData?.user?.id) return;
    const amt = Number(adjAmount);
    if (!Number.isFinite(amt) || amt <= 0) {
      notify('Please enter a valid amount greater than 0.', 'error');
      return;
    }
    setAdjusting(true);
    try {
      await api(`/api/admin/users/${detailData.user.id}/adjust-balance`, {
        method: 'POST',
        body: JSON.stringify({
          balance_type: adjBalanceType,
          direction,
          amount: amt,
        }),
      });
      notify(
        `${direction === 'add' ? 'Added' : 'Deducted'} ${formatPKR(amt)} ${
          adjBalanceType === 'wallet' ? 'Wallet Balance' : 'Deposit Balance'
        }.`,
        'success',
      );
      setAdjAmount('');
      const fresh = await api<any>(`/api/admin/users/${detailData.user.id}`);
      setDetailData(fresh);
      await loadUsers(page, search);
    } catch (err: any) {
      notify(err.message || 'Could not adjust balance.', 'error');
    } finally {
      setAdjusting(false);
    }
  };

  const handleToggleBan = async (targetUser: { id: number; full_name: string; is_banned?: boolean }) => {
    const currentlyBanned = Boolean(targetUser.is_banned);
    const endpoint = currentlyBanned
      ? `/api/admin/users/${targetUser.id}/unban`
      : `/api/admin/users/${targetUser.id}/ban`;
    setBanBusyId(targetUser.id);
    try {
      const res = await api<{ message: string; is_banned: boolean }>(endpoint, { method: 'POST' });
      notify(res.message, 'success');
      await loadUsers(page, search);
      if (detailOpen && detailData?.user?.id === targetUser.id) {
        const fresh = await api<any>(`/api/admin/users/${targetUser.id}`);
        setDetailData(fresh);
      }
      if (teamOpen && teamData?.user?.id) {
        const freshTeam = await api<any>(`/api/admin/users/${teamData.user.id}`);
        setTeamData(freshTeam);
      }
    } catch (err: any) {
      notify(err.message || 'Could not update user status.', 'error');
    } finally {
      setBanBusyId(null);
    }
  };

  const handleToggleChatBlock = async (targetUser: { id: number; full_name: string; is_chat_blocked?: boolean }) => {
    const currentlyBlocked = Boolean(targetUser.is_chat_blocked);
    const endpoint = currentlyBlocked
      ? `/api/admin/users/${targetUser.id}/chat-unblock`
      : `/api/admin/users/${targetUser.id}/chat-block`;
    setChatBusyId(targetUser.id);
    try {
      const res = await api<{ message: string; is_chat_blocked: boolean }>(endpoint, { method: 'POST' });
      notify(res.message, 'success');
      await loadUsers(page, search);
      if (detailOpen && detailData?.user?.id === targetUser.id) {
        const fresh = await api<any>(`/api/admin/users/${targetUser.id}`);
        setDetailData(fresh);
      }
    } catch (err: any) {
      notify(err.message || 'Could not update chat block status.', 'error');
    } finally {
      setChatBusyId(null);
    }
  };

  const pageNumbers = Array.from({ length: totalPages }, (_, i) => i + 1);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-extrabold text-[#0A1F44]">Users Management</h2>
          <p className="text-xs text-[#4C6488]">
            10 users per page · Total {totalUsers.toLocaleString('en-PK')} users
          </p>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            setPage(1);
            setSearch(searchInput.trim());
          }}
          className="flex w-full gap-2 sm:w-auto"
        >
          <div className="relative flex-1 sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#546E94]" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search name, phone, code"
              className="hoor-input h-10 w-full rounded-xl pl-9 pr-3 text-xs"
            />
          </div>
          <button
            type="submit"
            className="hoor-btn-emerald min-h-[40px] rounded-xl px-4 text-xs font-bold whitespace-nowrap"
          >
            Search
          </button>
        </form>
      </div>

      {/* Redesigned Rich User Cards Grid */}
      {loading ? (
        <LoadingSkeleton rows={4} />
      ) : users.length === 0 ? (
        <div className="hoor-glass rounded-3xl p-10 text-center text-sm text-[#4C6488]">
          No matching users found.
        </div>
      ) : (
        <div className="grid gap-3.5 md:grid-cols-2">
          {users.map((u) => {
            const banned = Boolean(u.is_banned);
            return (
              <div
                key={u.id}
                className={`hoor-glass relative flex flex-col justify-between overflow-hidden rounded-3xl p-4 transition sm:p-5 ${
                  banned ? 'border-rose-300 bg-rose-50/45' : ''
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <NftAvatar seed={u.avatar_seed} name={u.full_name} size={48} />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <p className="truncate text-sm font-extrabold text-[#0A1F44]">{u.full_name}</p>
                        {u.role === 'admin' && (
                          <span className="rounded-md bg-amber-100 px-1.5 py-0.5 text-[10px] font-extrabold text-amber-800">
                            Admin
                          </span>
                        )}
                        {banned && (
                          <span className="inline-flex items-center gap-0.5 rounded-md bg-rose-600 px-1.5 py-0.5 text-[10px] font-extrabold text-white">
                            <Ban className="h-2.5 w-2.5" />
                            Banned
                          </span>
                        )}
                        {Boolean(u.is_chat_blocked) && (
                          <span className="inline-flex items-center gap-0.5 rounded-md bg-amber-600 px-1.5 py-0.5 text-[10px] font-extrabold text-white">
                            <MessageSquareOff className="h-2.5 w-2.5" />
                            Chat Blocked
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-[#546E94]">Joined {formatDateOnly(u.created_at)}</p>
                    </div>
                  </div>
                </div>

                {/* Mobile & Refer Code */}
                <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 rounded-2xl border border-[#0B409C]/10 bg-[#F5F9FF] px-3 py-2 text-xs">
                  <div className="flex items-center gap-1.5">
                    <span className="tabular-nums font-mono font-bold text-[#0A1F44]">{u.mobile}</span>
                    <CopyButton value={u.mobile} compact label="Copy" />
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="font-mono font-extrabold text-[#0B409C]">{u.refer_code}</span>
                    <CopyButton value={u.refer_code} compact label="Copy" />
                  </div>
                </div>

                {/* Balances */}
                <div className="mt-3 grid grid-cols-2 gap-2.5 text-xs">
                  <div className="rounded-2xl border border-emerald-200/80 bg-emerald-50/75 px-3 py-2">
                    <p className="text-[10px] font-bold text-emerald-800/80">Deposit Balance</p>
                    <p className="tabular-nums mt-0.5 text-sm font-extrabold text-emerald-700">
                      {formatPKR(u.deposit_balance)}
                    </p>
                  </div>
                  <div className="rounded-2xl border border-amber-200/80 bg-amber-50/75 px-3 py-2">
                    <p className="text-[10px] font-bold text-amber-800/80">Wallet Balance</p>
                    <p className="tabular-nums mt-0.5 text-sm font-extrabold text-[#B87A05]">
                      {formatPKR(u.wallet_balance)}
                    </p>
                  </div>
                </div>

                {/* 3 Clear Action Buttons: Details | Team | Login As */}
                <div className="mt-3.5 grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => void openUserDetail(u.id)}
                    className="inline-flex min-h-[38px] items-center justify-center gap-1 rounded-xl border border-[#0B409C]/20 bg-[#EDF4FC] px-2 text-[11px] font-extrabold text-[#0B409C] transition hover:border-emerald-500 hover:bg-emerald-50 hover:text-emerald-700"
                  >
                    <Eye className="h-3.5 w-3.5" />
                    <span>Details</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void openUserTeam(u.id)}
                    className="inline-flex min-h-[38px] items-center justify-center gap-1 rounded-xl border border-emerald-300 bg-emerald-50 px-2 text-[11px] font-extrabold text-emerald-800 transition hover:bg-emerald-100"
                  >
                    <Users className="h-3.5 w-3.5" />
                    <span>Team</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void onLoginAs(u.id)}
                    className="hoor-btn-gold inline-flex min-h-[38px] items-center justify-center gap-1 rounded-xl px-2 text-[11px] font-extrabold"
                  >
                    <LogIn className="h-3.5 w-3.5" />
                    <span>Login As</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Numbered Pagination (10 per page) */}
      {totalPages > 1 && (
        <div className="flex flex-wrap items-center justify-center gap-1.5">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            className="min-h-[38px] rounded-xl border border-[#0B409C]/15 bg-white px-3 text-xs font-bold text-[#0A1F44] shadow-sm transition hover:border-emerald-500 disabled:opacity-40"
          >
            Prev
          </button>
          {pageNumbers.map((num) => (
            <button
              key={num}
              type="button"
              onClick={() => setPage(num)}
              className={`min-h-[38px] min-w-[38px] rounded-xl border text-xs font-bold tabular-nums transition ${
                page === num
                  ? 'border-emerald-600 bg-emerald-600 text-white shadow-sm'
                  : 'border-[#0B409C]/15 bg-white text-[#0A1F44] hover:border-emerald-400'
              }`}
            >
              {num}
            </button>
          ))}
          <button
            type="button"
            disabled={page >= totalPages}
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            className="min-h-[38px] rounded-xl border border-[#0B409C]/15 bg-white px-3 text-xs font-bold text-[#0A1F44] shadow-sm transition hover:border-emerald-500 disabled:opacity-40"
          >
            Next
          </button>
        </div>
      )}

      {/* User Full Detail Modal (with Ban/Unban + Simplified Balance Adjustment — NO Reason Field!) */}
      <ModalSheet
        open={detailOpen}
        onClose={() => setDetailOpen(false)}
        title={detailData?.user ? `${detailData.user.full_name} — Account Details` : 'User Details'}
        maxWidth="max-w-3xl"
      >
        {loadingDetail || !detailData ? (
          <LoadingSkeleton rows={4} />
        ) : (
          <div className="space-y-5 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3.5">
                <NftAvatar seed={detailData.user.avatar_seed} name={detailData.user.full_name} size={58} />
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-lg font-extrabold text-[#0A1F44]">{detailData.user.full_name}</h3>
                    {detailData.user.is_banned && (
                      <span className="inline-flex items-center gap-1 rounded-md bg-rose-600 px-2 py-0.5 text-[10px] font-extrabold text-white">
                        <Ban className="h-3 w-3" />
                        Banned
                      </span>
                    )}
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-2">
                    <span className="tabular-nums font-mono font-semibold text-[#0A1F44]">
                      {detailData.user.mobile}
                    </span>
                    <CopyButton value={detailData.user.mobile} compact label="Copy" />
                    <span className="font-mono font-bold text-[#0B409C]">
                      {detailData.user.refer_code}
                    </span>
                    <CopyButton value={detailData.user.refer_code} compact label="Copy" />
                  </div>
                  <p className="mt-1 text-[#546E94]">
                    Joined {formatDateTime(detailData.user.created_at)}
                    {detailData.upline && (
                      <>
                        {' · '}Upline: <strong className="text-[#0A1F44]">{detailData.upline.full_name}</strong> ({detailData.upline.mobile})
                      </>
                    )}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {detailData.user.role !== 'admin' && (
                  <>
                    <button
                      type="button"
                      disabled={chatBusyId === detailData.user.id}
                      onClick={() => void handleToggleChatBlock(detailData.user)}
                      className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-3.5 text-xs font-extrabold transition disabled:opacity-50 ${
                        detailData.user.is_chat_blocked
                          ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                          : 'border border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100'
                      }`}
                    >
                      <MessageSquareOff className="h-4 w-4" />
                      <span>{detailData.user.is_chat_blocked ? 'Unblock Chat' : 'Block Chat'}</span>
                    </button>
                    <button
                      type="button"
                      disabled={banBusyId === detailData.user.id}
                      onClick={() => void handleToggleBan(detailData.user)}
                      className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-3.5 text-xs font-extrabold transition disabled:opacity-50 ${
                        detailData.user.is_banned
                          ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                          : 'border border-rose-300 bg-rose-50 text-rose-700 hover:bg-rose-100'
                      }`}
                    >
                      {detailData.user.is_banned ? (
                        <>
                          <ShieldCheck className="h-4 w-4" />
                          <span>Unban User</span>
                        </>
                      ) : (
                        <>
                          <Ban className="h-4 w-4" />
                          <span>Ban User</span>
                        </>
                      )}
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={() => void onLoginAs(detailData.user.id)}
                  className="hoor-btn-gold inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-4 text-xs font-extrabold"
                >
                  <LogIn className="h-4 w-4" />
                  <span>Login As</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-3">
                <p className="font-medium text-emerald-800/80">Deposit Balance</p>
                <p className="tabular-nums mt-1 text-base font-extrabold text-emerald-700">
                  {formatPKR(detailData.user.deposit_balance)}
                </p>
              </div>
              <div className="rounded-2xl border border-amber-200 bg-amber-50 p-3">
                <p className="font-medium text-amber-800/80">Wallet Balance</p>
                <p className="tabular-nums mt-1 text-base font-extrabold text-amber-700">
                  {formatPKR(detailData.user.wallet_balance)}
                </p>
              </div>
              <div className="rounded-2xl border border-[#0B409C]/12 bg-[#F4F8FD] p-3">
                <p className="font-medium text-[#4C6488]">Total Deposits</p>
                <p className="tabular-nums mt-1 text-base font-extrabold text-[#0A1F44]">
                  {formatPKR(detailData.totals.total_deposits)}
                </p>
              </div>
              <div className="rounded-2xl border border-[#0B409C]/12 bg-[#F4F8FD] p-3">
                <p className="font-medium text-[#4C6488]">Total Withdrawals</p>
                <p className="tabular-nums mt-1 text-base font-extrabold text-[#0A1F44]">
                  {formatPKR(detailData.totals.total_withdrawals)}
                </p>
              </div>
              <div className="rounded-2xl border border-[#0B409C]/12 bg-[#F4F8FD] p-3">
                <p className="font-medium text-[#4C6488]">Plan Earnings</p>
                <p className="tabular-nums mt-1 text-sm font-extrabold text-emerald-700">
                  {formatPKR(detailData.totals.total_plan_earnings)}
                </p>
              </div>
              <div className="rounded-2xl border border-[#0B409C]/12 bg-[#F4F8FD] p-3">
                <p className="font-medium text-[#4C6488]">Referral Comm.</p>
                <p className="tabular-nums mt-1 text-sm font-extrabold text-[#0B409C]">
                  {formatPKR(detailData.totals.total_referral_commission)}
                </p>
              </div>
              <div className="rounded-2xl border border-[#0B409C]/12 bg-[#F4F8FD] p-3">
                <p className="font-medium text-[#4C6488]">Promo Rewards</p>
                <p className="tabular-nums mt-1 text-sm font-extrabold text-amber-700">
                  {formatPKR(detailData.totals.total_promo_rewards)}
                </p>
              </div>
              <div className="rounded-2xl border border-[#0B409C]/12 bg-[#F4F8FD] p-3">
                <p className="font-medium text-[#4C6488]">Downline Team</p>
                <p className="tabular-nums mt-1 text-sm font-extrabold text-[#0A1F44]">
                  {detailData.team.counts.total} (L1:{detailData.team.counts[1]} · L2:{detailData.team.counts[2]} · L3:{detailData.team.counts[3]})
                </p>
              </div>
            </div>

            {detailData.user.withdraw_account_number && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#0B409C]/15 bg-[#F4F8FD] p-3.5">
                <div>
                  <p className="text-[#4C6488]">Bound Withdrawal Account</p>
                  <p className="font-bold text-[#0A1F44]">
                    {detailData.user.withdraw_method_name} · {detailData.user.withdraw_account_title} ·{' '}
                    <span className="font-mono text-[#0B409C]">{detailData.user.withdraw_account_number}</span>
                  </p>
                </div>
                <CopyButton value={detailData.user.withdraw_account_number} compact label="Copy Number" />
              </div>
            )}

            {/* SIMPLIFIED Balance Adjustment: Select Wallet + Amount + Add / Deduct (NO reason field!) */}
            <div className="space-y-3 rounded-2xl border border-amber-300 bg-amber-50/70 p-4">
              <p className="text-sm font-extrabold text-[#0A1F44]">Adjust Balance</p>
              <div className="grid gap-2.5 sm:grid-cols-2">
                <select
                  value={adjBalanceType}
                  onChange={(e) => setAdjBalanceType(e.target.value as 'deposit' | 'wallet')}
                  className="hoor-input h-11 rounded-xl bg-white px-3 text-xs font-bold"
                >
                  <option value="deposit">Deposit Balance</option>
                  <option value="wallet">Wallet Balance</option>
                </select>
                <input
                  type="number"
                  min="1"
                  value={adjAmount}
                  onChange={(e) => setAdjAmount(e.target.value)}
                  placeholder="Enter amount (PKR)"
                  className="hoor-input tabular-nums h-11 rounded-xl bg-white px-3 text-sm font-bold"
                />
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  disabled={adjusting}
                  onClick={() => void handleAdjustBalance('add')}
                  className="hoor-btn-emerald inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl text-xs font-extrabold disabled:opacity-50"
                >
                  <Plus className="h-4 w-4" />
                  <span>Add (+)</span>
                </button>
                <button
                  type="button"
                  disabled={adjusting}
                  onClick={() => void handleAdjustBalance('subtract')}
                  className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border-2 border-rose-300 bg-rose-50 text-xs font-extrabold text-rose-700 transition hover:bg-rose-100 disabled:opacity-50"
                >
                  <Minus className="h-4 w-4" />
                  <span>Deduct (-)</span>
                </button>
              </div>
            </div>

            {/* Active & Expired Plans */}
            <div className="space-y-2">
              <p className="font-extrabold text-[#0A1F44]">
                Plans ({detailData.active_plans.length} active · {detailData.expired_plans.length} completed)
              </p>
              {[...detailData.active_plans, ...detailData.expired_plans].length === 0 ? (
                <p className="text-[#546E94]">No plans yet.</p>
              ) : (
                <div className="space-y-1.5">
                  {[...detailData.active_plans, ...detailData.expired_plans].map((p: any) => (
                    <div key={p.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#0B409C]/10 bg-[#F7FAFE] px-3 py-2">
                      <div>
                        <span className="font-bold text-[#0A1F44]">{p.plan_name}</span>{' '}
                        <span className="text-[#546E94]">
                          ({p.activation_source === 'team_leader' ? 'Team Leader Plan' : 'User Activated'})
                        </span>
                      </div>
                      <div className="flex items-center gap-3 tabular-nums">
                        <span className="font-bold text-emerald-700">Earned {formatPKR(p.total_earned)}</span>
                        <span className="text-[#4C6488]">{p.days_paid}/{p.duration_days}d</span>
                        <StatusIndicator status={p.status} />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </ModalSheet>

      {/* Dedicated Team Popup Modal (opened from `Team` button on user card) */}
      <ModalSheet
        open={teamOpen}
        onClose={() => setTeamOpen(false)}
        title={teamData?.user ? `${teamData.user.full_name} — Downline Team` : 'User Team'}
        maxWidth="max-w-3xl"
      >
        {loadingTeam || !teamData ? (
          <LoadingSkeleton rows={4} />
        ) : (
          <div className="space-y-5 text-xs">
            <div className="grid grid-cols-3 gap-2.5 text-center">
              {([1, 2, 3] as const).map((lvl) => (
                <div key={lvl} className="rounded-2xl border border-[#0B409C]/12 bg-[#F4F8FD] p-3">
                  <p className="font-bold text-[#546E94]">Level {lvl}</p>
                  <p className="tabular-nums mt-0.5 text-xl font-extrabold text-[#0B409C]">
                    {teamData.team.counts[lvl]}
                  </p>
                  <p className="tabular-nums text-[11px] font-bold text-emerald-700">
                    {formatPKR(teamData.team.commissionByLevel[lvl])}
                  </p>
                </div>
              ))}
            </div>

            {teamData.team.counts.total === 0 ? (
              <div className="rounded-2xl border border-[#0B409C]/10 bg-[#F7FAFE] p-8 text-center text-sm text-[#546E94]">
                This user has no downline team members yet.
              </div>
            ) : (
              <div className="space-y-4">
                {([1, 2, 3] as const).map((lvl) => {
                  const list: any[] = teamData.team.levels[lvl] || [];
                  if (list.length === 0) return null;
                  return (
                    <div key={lvl} className="space-y-2">
                      <p className="text-sm font-extrabold text-[#0B409C]">
                        Level {lvl} ({list.length})
                      </p>
                      <div className="space-y-2">
                        {list.map((m) => (
                          <div
                            key={m.id}
                            className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl border p-3 ${
                              m.is_banned
                                ? 'border-rose-300 bg-rose-50/70'
                                : 'border-[#0B409C]/12 bg-[#F7FAFE]'
                            }`}
                          >
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="text-sm font-extrabold text-[#0A1F44]">{m.full_name}</span>
                                {m.is_banned && (
                                  <span className="inline-flex items-center gap-0.5 rounded bg-rose-600 px-1.5 py-0.5 text-[10px] font-extrabold text-white">
                                    <Ban className="h-2.5 w-2.5" />
                                    Banned
                                  </span>
                                )}
                              </div>
                              <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-[#4C6488]">
                                <span className="tabular-nums font-mono font-bold text-[#0A1F44]">{m.mobile}</span>
                                <CopyButton value={m.mobile} compact label="Copy" />
                                <span>·</span>
                                <span className="tabular-nums font-bold text-emerald-700">
                                  Dep {formatPKR(m.total_deposit)}
                                </span>
                                <span>·</span>
                                <span>{m.active_plans_count} active plan{m.active_plans_count === 1 ? '' : 's'}</span>
                              </div>
                            </div>

                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                disabled={banBusyId === m.id}
                                onClick={() => void handleToggleBan(m)}
                                className={`inline-flex min-h-[34px] items-center gap-1 rounded-lg px-2.5 text-[11px] font-extrabold transition disabled:opacity-50 ${
                                  m.is_banned
                                    ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                                    : 'border border-rose-300 bg-white text-rose-700 hover:bg-rose-50'
                                }`}
                              >
                                {m.is_banned ? (
                                  <>
                                    <ShieldCheck className="h-3.5 w-3.5" />
                                    <span>Unban</span>
                                  </>
                                ) : (
                                  <>
                                    <Ban className="h-3.5 w-3.5" />
                                    <span>Ban</span>
                                  </>
                                )}
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setTeamOpen(false);
                                  void onLoginAs(m.id);
                                }}
                                className="hoor-btn-gold inline-flex min-h-[34px] items-center gap-1 rounded-lg px-2.5 text-[11px] font-extrabold"
                              >
                                <LogIn className="h-3.5 w-3.5" />
                                <span>Login As</span>
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </ModalSheet>
    </div>
  );
}

/** C) DEPOSITS MANAGEMENT */
export function AdminDepositsTab({
  notify,
  onPendingChange,
}: {
  notify: NotifyFn;
  onPendingChange?: () => void;
}) {
  const [rows, setRows] = useState<DepositRecord[]>([]);
  const [filter, setFilter] = useState('pending');
  const [loading, setLoading] = useState(true);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [actingId, setActingId] = useState<number | null>(null);

  const load = async (status = filter) => {
    setLoading(true);
    try {
      const res = await api<{ deposits: DepositRecord[] }>(`/api/admin/deposits?status=${status}`);
      setRows(res.deposits || []);
    } catch (err: any) {
      notify(err.message || 'Could not load deposits.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load(filter);
  }, [filter]);

  const act = async (id: number, action: 'approve' | 'reject') => {
    setActingId(id);
    try {
      const res = await api<{ message: string }>(`/api/admin/deposits/${id}/${action}`, {
        method: 'POST',
        body: JSON.stringify({}),
      });
      notify(res.message, 'success');
      await load(filter);
      onPendingChange?.();
    } catch (err: any) {
      notify(err.message || 'Action failed.', 'error');
    } finally {
      setActingId(null);
    }
  };

  const totalAmount = rows.reduce((s, r) => s + Number(r.amount || 0), 0);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-extrabold text-[#0A1F44]">Deposits Management</h2>
          <p className="tabular-nums text-xs text-[#4C6488]">
            {rows.length} record{rows.length === 1 ? '' : 's'} · Total {formatPKR(totalAmount)}
          </p>
        </div>
        <div className="flex gap-1 rounded-xl border border-[#0B409C]/12 bg-[#EDF4FC] p-1">
          {['pending', 'approved', 'rejected', 'all'].map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setFilter(s)}
              className={`min-h-[34px] rounded-lg px-3 text-xs font-bold capitalize transition ${
                filter === s
                  ? 'bg-emerald-600 text-white shadow-sm'
                  : 'text-[#4C6488] hover:text-[#0A1F44]'
              }`}
            >
              {s}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <LoadingSkeleton rows={3} />
      ) : rows.length === 0 ? (
        <div className="hoor-glass rounded-3xl p-10 text-center text-sm text-[#4C6488]">
          No {filter === 'all' ? '' : filter} deposits found.
        </div>
      ) : (
        <div className="space-y-3">
          {rows.map((d) => (
            <div key={d.id} className="hoor-glass flex flex-wrap items-center justify-between gap-4 rounded-3xl p-4 sm:p-5">
              <div className="flex items-start gap-3.5">
                <button
                  type="button"
                  onClick={() => setPreviewUrl(d.screenshot_url)}
                  className="relative h-20 w-20 shrink-0 overflow-hidden rounded-2xl border border-[#0B409C]/20 bg-[#EDF4FC] shadow-sm transition hover:scale-[1.03]"
                >
                  <img
                    src={d.screenshot_url}
                    alt="Deposit screenshot"
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                </button>
                <div className="space-y-1 text-xs">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-base font-extrabold text-[#0A1F44]">{d.full_name}</span>
                    <StatusIndicator status={d.status} />
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="tabular-nums font-mono font-semibold text-[#0A1F44]">{d.mobile}</span>
                    <CopyButton value={d.mobile} compact label="Copy" />
                    <span className="tabular-nums font-extrabold text-emerald-700">{formatPKR(d.amount)}</span>
                    <CopyButton value={d.amount} compact label="Copy Amt" />
                  </div>
                  <p className="text-[#546E94]">
                    {d.method_name} · {formatDateTime(d.created_at)}
                  </p>
                  <button
                    type="button"
                    onClick={() => setPreviewUrl(d.screenshot_url)}
                    className="inline-flex items-center gap-1 font-bold text-[#0B409C] hover:underline"
                  >
                    <span>Open full screenshot</span>
                    <ExternalLink className="h-3 w-3" />
                  </button>
                </div>
              </div>

              {d.status === 'pending' && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={actingId === d.id}
                    onClick={() => void act(d.id, 'approve')}
                    className="hoor-btn-emerald inline-flex min-h-[42px] items-center gap-1.5 rounded-xl px-4 text-xs font-bold disabled:opacity-50"
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    <span>Approve</span>
                  </button>
                  <button
                    type="button"
                    disabled={actingId === d.id}
                    onClick={() => void act(d.id, 'reject')}
                    className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-rose-300 bg-rose-50 px-4 text-xs font-bold text-rose-700 transition hover:bg-rose-100 disabled:opacity-50"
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

      <ModalSheet open={Boolean(previewUrl)} onClose={() => setPreviewUrl(null)} title="Deposit Screenshot" maxWidth="max-w-2xl">
        {previewUrl && (
          <img
            src={previewUrl}
            alt="Full deposit proof"
            referrerPolicy="no-referrer"
            className="mx-auto max-h-[75vh] w-auto rounded-2xl border border-[#0B409C]/15 object-contain shadow-sm"
          />
        )}
      </ModalSheet>
    </div>
  );
}

/** D) WITHDRAWALS MANAGEMENT — STRICT ORDER: User Name, Method Logo + Name, Holder Name FIRST, Number SECOND, Net Payable ONLY THIRD! */
export function AdminWithdrawalsTab({
  notify,
  onLoginAs,
  onPendingChange,
}: {
  notify: NotifyFn;
  onLoginAs: (userId: number) => Promise<void>;
  onPendingChange?: () => void;
}) {
  const [rows, setRows] = useState<WithdrawalRecord[]>([]);
  const [filter, setFilter] = useState('pending');
  const [loading, setLoading] = useState(true);
  const [actingId, setActingId] = useState<number | null>(null);

  const load = async (status = filter) => {
    setLoading(true);
    try {
      const res = await api<{ withdrawals: WithdrawalRecord[] }>(`/api/admin/withdrawals?status=${status}`);
      setRows(res.withdrawals || []);
    } catch (err: any) {
      notify(err.message || 'Could not load withdrawals.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load(filter);
  }, [filter]);

  const act = async (id: number, action: 'approve' | 'reject') => {
    setActingId(id);
    try {
      const res = await api<{ message: string }>(`/api/admin/withdrawals/${id}/${action}`, {
        method: 'POST',
        body: JSON.stringify({}),
      });
      notify(res.message, 'success');
      await load(filter);
      onPendingChange?.();
    } catch (err: any) {
      notify(err.message || 'Action failed.', 'error');
    } finally {
      setActingId(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-extrabold text-[#0A1F44]">Withdrawals Management</h2>
          <p className="text-xs text-[#4C6488]">
            {rows.length} request{rows.length === 1 ? '' : 's'} shown
          </p>
        </div>
        <div className="flex gap-1 rounded-xl border border-[#0B409C]/12 bg-[#EDF4FC] p-1">
          {['pending', 'approved', 'rejected', 'all'].map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setFilter(s)}
              className={`min-h-[34px] rounded-lg px-3 text-xs font-bold capitalize transition ${
                filter === s
                  ? 'bg-emerald-600 text-white shadow-sm'
                  : 'text-[#4C6488] hover:text-[#0A1F44]'
              }`}
            >
              {s}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <LoadingSkeleton rows={3} />
      ) : rows.length === 0 ? (
        <div className="hoor-glass rounded-3xl p-10 text-center text-sm text-[#4C6488]">
          No {filter === 'all' ? '' : filter} withdrawals found.
        </div>
      ) : (
        <div className="grid gap-3.5 md:grid-cols-2">
          {rows.map((w) => (
            <div key={w.id} className="hoor-glass flex flex-col justify-between space-y-4 rounded-3xl p-4 sm:p-5">
              {/* Header: User Name + Status + Login As */}
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="truncate text-base font-extrabold text-[#0A1F44]">
                      {w.full_name}
                    </span>
                    <StatusIndicator status={w.status} />
                  </div>
                  <p className="mt-0.5 text-[11px] text-[#546E94]">{formatDateTime(w.created_at)}</p>
                </div>
                <button
                  type="button"
                  onClick={() => void onLoginAs(w.user_id)}
                  className="hoor-btn-gold inline-flex min-h-[34px] shrink-0 items-center gap-1 rounded-xl px-3 text-[11px] font-extrabold"
                >
                  <LogIn className="h-3.5 w-3.5" />
                  <span>Login As</span>
                </button>
              </div>

              {/* Method Logo + Method Name */}
              <div className="flex items-center gap-3 rounded-2xl border border-[#0B409C]/10 bg-[#F4F8FD] px-3.5 py-2.5">
                {w.method_logo_url ? (
                  <img
                    src={w.method_logo_url}
                    alt={w.method_name}
                    referrerPolicy="no-referrer"
                    className="h-10 w-10 shrink-0 rounded-xl border border-[#0B409C]/10 bg-white object-contain p-1"
                  />
                ) : (
                  <Icon3DBank size={38} className="!rounded-xl" />
                )}
                <p className="truncate text-sm font-extrabold text-[#0A1F44]">{w.method_name}</p>
              </div>

              {/* STRICT ORDER: 1) Holder Name, 2) Payment Number, 3) Net Payable Amount ONLY! */}
              <div className="space-y-2.5 text-xs">
                <div className="flex items-center justify-between gap-2 rounded-xl border border-[#0B409C]/10 bg-white px-3.5 py-2.5">
                  <div className="min-w-0">
                    <p className="text-[10px] font-bold uppercase tracking-wide text-[#546E94]">
                      Account Holder Name
                    </p>
                    <p className="truncate text-sm font-extrabold text-[#0A1F44]">
                      {w.account_title}
                    </p>
                  </div>
                  <CopyButton value={w.account_title} compact label="Copy" />
                </div>

                <div className="flex items-center justify-between gap-2 rounded-xl border border-[#0B409C]/10 bg-white px-3.5 py-2.5">
                  <div className="min-w-0">
                    <p className="text-[10px] font-bold uppercase tracking-wide text-[#546E94]">
                      Payment Number
                    </p>
                    <p className="tabular-nums truncate font-mono text-sm font-extrabold text-[#0B409C]">
                      {w.account_number}
                    </p>
                  </div>
                  <CopyButton value={w.account_number} compact label="Copy" />
                </div>

                <div className="flex items-center justify-between gap-2 rounded-2xl border-2 border-emerald-300 bg-gradient-to-r from-emerald-50 to-sky-50 px-3.5 py-3">
                  <div>
                    <p className="text-[10px] font-extrabold uppercase tracking-wide text-emerald-800">
                      Net Payable Amount
                    </p>
                    <p className="tabular-nums text-xl font-extrabold text-emerald-700">
                      {formatPKR(w.net_amount)}
                    </p>
                  </div>
                  <CopyButton value={w.net_amount} compact label="Copy" />
                </div>
              </div>

              {w.status === 'pending' && (
                <div className="grid grid-cols-2 gap-2.5 pt-1">
                  <button
                    type="button"
                    disabled={actingId === w.id}
                    onClick={() => void act(w.id, 'approve')}
                    className="hoor-btn-emerald inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-extrabold disabled:opacity-50"
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    <span>Approve / Paid</span>
                  </button>
                  <button
                    type="button"
                    disabled={actingId === w.id}
                    onClick={() => void act(w.id, 'reject')}
                    className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-rose-300 bg-rose-50 px-3 text-xs font-extrabold text-rose-700 transition hover:bg-rose-100 disabled:opacity-50"
                  >
                    <XCircle className="h-4 w-4" />
                    <span>Reject &amp; Refund</span>
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
