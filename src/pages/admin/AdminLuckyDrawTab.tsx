import { useCallback, useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import {
  Clock,
  Crown,
  RefreshCw,
  Save,
  Search,
  Ticket,
  Trophy,
  Users,
} from 'lucide-react';
import { api, formatDateTime, formatPKR } from '../../lib/api';
import { LoadingSkeleton } from '../../components/UI';
import type {
  LuckyDrawConfig,
  LuckyDrawTicket,
  LuckyDrawUserSummary,
} from '../../types';

function toLocalDatetimeInput(sqlDate: string): string {
  const normalized = String(sqlDate || '').replace(' ', 'T');
  const d = new Date(normalized.endsWith('Z') ? normalized : `${normalized}Z`);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function AdminLuckyDrawTab({
  notify,
}: {
  notify: (msg: string, type?: 'success' | 'error') => void;
}) {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [stats, setStats] = useState({
    total_tickets: 0,
    total_revenue: 0,
    total_participants: 0,
  });
  const [summaries, setSummaries] = useState<LuckyDrawUserSummary[]>([]);
  const [tickets, setTickets] = useState<LuckyDrawTicket[]>([]);
  const [search, setSearch] = useState('');
  const [viewMode, setViewMode] = useState<'users' | 'tickets'>('users');

  // Form state
  const [title, setTitle] = useState('Grand 3D Lucky Draw');
  const [ticketPrice, setTicketPrice] = useState('100');
  const [status, setStatus] = useState<'active' | 'announced'>('active');
  const [drawEndsAt, setDrawEndsAt] = useState('');

  const [w1Name, setW1Name] = useState('');
  const [w1Ticket, setW1Ticket] = useState('');
  const [w1Prize, setW1Prize] = useState('24K Gold Collection / Pro Laptop');

  const [w2Name, setW2Name] = useState('');
  const [w2Ticket, setW2Ticket] = useState('');
  const [w2Prize, setW2Prize] = useState('Flagship 5G Smartphone');

  const [w3Name, setW3Name] = useState('');
  const [w3Ticket, setW3Ticket] = useState('');
  const [w3Prize, setW3Prize] = useState('Smart Inverter Washing Machine');

  const hydrateConfig = (cfg: LuckyDrawConfig) => {
    setTitle(cfg.title || 'Grand 3D Lucky Draw');
    setTicketPrice(String(cfg.ticket_price || 100));
    setStatus(cfg.status === 'announced' ? 'announced' : 'active');
    setDrawEndsAt(toLocalDatetimeInput(cfg.draw_ends_at));

    const w1 = cfg.winners[0];
    const w2 = cfg.winners[1];
    const w3 = cfg.winners[2];
    setW1Name(w1?.name || '');
    setW1Ticket(w1?.ticket_code || '');
    setW1Prize(w1?.prize || '24K Gold Collection / Pro Laptop');
    setW2Name(w2?.name || '');
    setW2Ticket(w2?.ticket_code || '');
    setW2Prize(w2?.prize || 'Flagship 5G Smartphone');
    setW3Name(w3?.name || '');
    setW3Ticket(w3?.ticket_code || '');
    setW3Prize(w3?.prize || 'Smart Inverter Washing Machine');
  };

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api<{
        config: LuckyDrawConfig;
        stats: { total_tickets: number; total_revenue: number; total_participants: number };
        user_summaries: LuckyDrawUserSummary[];
        tickets: LuckyDrawTicket[];
      }>('/api/admin/lucky-draw');
      hydrateConfig(res.config);
      setStats(res.stats);
      setSummaries(res.user_summaries || []);
      setTickets(res.tickets || []);
    } catch (err: any) {
      notify(err.message || 'Could not load Lucky Draw data.', 'error');
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleSave = async (e: FormEvent, resetDays?: number) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await api<{ message: string; config: LuckyDrawConfig }>('/api/admin/lucky-draw', {
        method: 'PUT',
        body: JSON.stringify({
          title: title.trim(),
          ticket_price: Number(ticketPrice || 100),
          status,
          draw_ends_at: drawEndsAt ? new Date(drawEndsAt).toISOString() : undefined,
          reset_days: resetDays,
          winner_1_name: w1Name.trim(),
          winner_1_ticket: w1Ticket.trim(),
          winner_1_prize: w1Prize.trim(),
          winner_2_name: w2Name.trim(),
          winner_2_ticket: w2Ticket.trim(),
          winner_2_prize: w2Prize.trim(),
          winner_3_name: w3Name.trim(),
          winner_3_ticket: w3Ticket.trim(),
          winner_3_prize: w3Prize.trim(),
        }),
      });
      hydrateConfig(res.config);
      notify(res.message, 'success');
    } catch (err: any) {
      notify(err.message || 'Could not save Lucky Draw settings.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const applyTicketToWinner = (rank: 1 | 2 | 3, ticketCode: string) => {
    const found = tickets.find((t) => t.ticket_code === ticketCode);
    if (!found) return;
    if (rank === 1) {
      setW1Name(found.full_name || '');
      setW1Ticket(found.ticket_code);
    } else if (rank === 2) {
      setW2Name(found.full_name || '');
      setW2Ticket(found.ticket_code);
    } else {
      setW3Name(found.full_name || '');
      setW3Ticket(found.ticket_code);
    }
  };

  const q = search.trim().toLowerCase();
  const filteredSummaries = summaries.filter(
    (u) =>
      !q ||
      u.full_name.toLowerCase().includes(q) ||
      u.mobile.toLowerCase().includes(q) ||
      u.refer_code.toLowerCase().includes(q),
  );
  const filteredTickets = tickets.filter(
    (t) =>
      !q ||
      t.ticket_code.toLowerCase().includes(q) ||
      (t.full_name || '').toLowerCase().includes(q) ||
      (t.mobile || '').toLowerCase().includes(q),
  );

  if (loading) return <LoadingSkeleton rows={5} />;

  return (
    <div className="space-y-5 pb-8">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-xl font-extrabold text-[#0A1F44]">
            <Trophy className="h-5 w-5 text-amber-500" />
            <span>Lucky Draw Manager</span>
          </h2>
          <p className="text-xs text-[#4C6488]">
            View all purchased tickets, participants, reset 15-day timer, and announce 3 winners.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadData()}
          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#0B409C]/15 bg-white px-3.5 text-xs font-extrabold text-[#0B409C] transition hover:bg-[#F4F8FF]"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          <span>Refresh</span>
        </button>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-2xl border border-[#0B409C]/12 bg-white p-4">
          <p className="flex items-center gap-1.5 text-[11px] font-bold text-[#546E94]">
            <Ticket className="h-3.5 w-3.5 text-[#0B409C]" />
            <span>Total Tickets</span>
          </p>
          <p className="mt-1 tabular-nums text-2xl font-extrabold text-[#0A1F44]">
            {stats.total_tickets}
          </p>
        </div>
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/75 p-4">
          <p className="text-[11px] font-bold text-emerald-700">Ticket Revenue</p>
          <p className="mt-1 truncate tabular-nums text-2xl font-extrabold text-emerald-800">
            {formatPKR(stats.total_revenue)}
          </p>
        </div>
        <div className="rounded-2xl border border-[#0B409C]/12 bg-white p-4">
          <p className="flex items-center gap-1.5 text-[11px] font-bold text-[#546E94]">
            <Users className="h-3.5 w-3.5 text-emerald-600" />
            <span>Participants</span>
          </p>
          <p className="mt-1 tabular-nums text-2xl font-extrabold text-[#0A1F44]">
            {stats.total_participants}
          </p>
        </div>
        <div className="rounded-2xl border border-amber-200 bg-amber-50/80 p-4">
          <p className="flex items-center gap-1.5 text-[11px] font-bold text-amber-800">
            <Clock className="h-3.5 w-3.5" />
            <span>Status</span>
          </p>
          <p className="mt-1 text-base font-extrabold capitalize text-amber-900">
            {status === 'announced' ? 'Winners Announced' : 'Active / Running'}
          </p>
        </div>
      </div>

      {/* Draw Settings + 3 Winners Form */}
      <form
        onSubmit={(e) => void handleSave(e)}
        className="space-y-5 rounded-3xl border border-[#0B409C]/12 bg-white p-5 shadow-xs sm:p-6"
      >
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-bold text-[#0A1F44]">Draw Title</label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="hoor-input h-11 w-full rounded-xl px-3.5 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-[#0A1F44]">Ticket Price (PKR)</label>
            <input
              type="number"
              min="1"
              value={ticketPrice}
              onChange={(e) => setTicketPrice(e.target.value)}
              className="hoor-input h-11 w-full rounded-xl px-3.5 tabular-nums text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-[#0A1F44]">Draw Status</label>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as 'active' | 'announced')}
              className="hoor-input h-11 w-full rounded-xl px-3 text-sm font-bold"
            >
              <option value="active">Active (Accepting Tickets)</option>
              <option value="announced">Winners Announced</option>
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-end gap-3 rounded-2xl bg-[#F4F8FF] p-4">
          <div className="min-w-[220px] flex-1">
            <label className="mb-1 block text-xs font-bold text-[#0A1F44]">
              Draw End Date &amp; Time (Countdown Target)
            </label>
            <input
              type="datetime-local"
              value={drawEndsAt}
              onChange={(e) => setDrawEndsAt(e.target.value)}
              className="hoor-input h-11 w-full rounded-xl bg-white px-3.5 text-sm"
            />
          </div>
          <button
            type="button"
            disabled={saving}
            onClick={(e) => void handleSave(e as unknown as FormEvent, 15)}
            className="min-h-[44px] rounded-xl border border-[#0B409C]/20 bg-white px-4 text-xs font-extrabold text-[#0B409C] transition hover:bg-[#E8F0FF]"
          >
            Reset Timer to +15 Days
          </button>
        </div>

        <div className="space-y-3">
          <h3 className="flex items-center gap-2 text-sm font-extrabold text-[#0A1F44]">
            <Crown className="h-4 w-4 text-amber-500" />
            <span>Announce 3 Winners (Type manually or pick from sold tickets)</span>
          </h3>

          <div className="grid gap-3 lg:grid-cols-3">
            {[
              {
                rank: 1 as const,
                name: w1Name,
                setName: setW1Name,
                ticket: w1Ticket,
                setTicket: setW1Ticket,
                prize: w1Prize,
                setPrize: setW1Prize,
              },
              {
                rank: 2 as const,
                name: w2Name,
                setName: setW2Name,
                ticket: w2Ticket,
                setTicket: setW2Ticket,
                prize: w2Prize,
                setPrize: setW2Prize,
              },
              {
                rank: 3 as const,
                name: w3Name,
                setName: setW3Name,
                ticket: w3Ticket,
                setTicket: setW3Ticket,
                prize: w3Prize,
                setPrize: setW3Prize,
              },
            ].map((slot) => (
              <div
                key={slot.rank}
                className="space-y-2.5 rounded-2xl border border-[#0B409C]/12 bg-[#F8FBFF] p-3.5"
              >
                <p className="text-xs font-extrabold text-[#0B409C]">#{slot.rank} Winner Slot</p>
                {tickets.length > 0 && (
                  <select
                    defaultValue=""
                    onChange={(e) => {
                      if (e.target.value) applyTicketToWinner(slot.rank, e.target.value);
                    }}
                    className="hoor-input h-9 w-full rounded-lg bg-white px-2 text-xs"
                  >
                    <option value="">Quick pick ticket…</option>
                    {tickets.slice(0, 120).map((t) => (
                      <option key={t.id} value={t.ticket_code}>
                        {t.ticket_code} — {t.full_name}
                      </option>
                    ))}
                  </select>
                )}
                <input
                  type="text"
                  value={slot.name}
                  onChange={(e) => slot.setName(e.target.value)}
                  placeholder="Winner full name"
                  className="hoor-input h-10 w-full rounded-xl bg-white px-3 text-xs font-semibold"
                />
                <input
                  type="text"
                  value={slot.ticket}
                  onChange={(e) => slot.setTicket(e.target.value.toUpperCase())}
                  placeholder="Ticket code (e.g. LD-XXXXXX)"
                  className="hoor-input h-10 w-full rounded-xl bg-white px-3 font-mono text-xs font-bold"
                />
                <input
                  type="text"
                  value={slot.prize}
                  onChange={(e) => slot.setPrize(e.target.value)}
                  placeholder="Prize name"
                  className="hoor-input h-10 w-full rounded-xl bg-white px-3 text-xs"
                />
              </div>
            ))}
          </div>
        </div>

        <button
          type="submit"
          disabled={saving}
          className="hoor-btn-emerald flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl text-sm font-extrabold sm:w-auto sm:px-8"
        >
          <Save className="h-4 w-4" />
          <span>{saving ? 'Saving…' : 'Save Winners & Settings'}</span>
        </button>
      </form>

      {/* Participants & All Tickets Viewer */}
      <div className="rounded-3xl border border-[#0B409C]/12 bg-white p-5 shadow-xs">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setViewMode('users')}
              className={`min-h-[38px] rounded-xl px-4 text-xs font-extrabold transition ${
                viewMode === 'users'
                  ? 'bg-[#0B409C] text-white'
                  : 'bg-[#F4F8FF] text-[#314E78] hover:bg-[#E8F0FF]'
              }`}
            >
              By User ({summaries.length})
            </button>
            <button
              type="button"
              onClick={() => setViewMode('tickets')}
              className={`min-h-[38px] rounded-xl px-4 text-xs font-extrabold transition ${
                viewMode === 'tickets'
                  ? 'bg-[#0B409C] text-white'
                  : 'bg-[#F4F8FF] text-[#314E78] hover:bg-[#E8F0FF]'
              }`}
            >
              All Tickets ({tickets.length})
            </button>
          </div>

          <div className="relative min-w-[220px] flex-1 sm:max-w-xs">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#7C93B5]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, mobile or ticket…"
              className="hoor-input h-10 w-full rounded-xl pl-9 pr-3 text-xs"
            />
          </div>
        </div>

        {viewMode === 'users' ? (
          filteredSummaries.length === 0 ? (
            <p className="py-8 text-center text-xs font-semibold text-[#546E94]">
              No participants yet.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[580px] text-left text-xs">
                <thead>
                  <tr className="border-b border-[#0B409C]/10 text-[11px] font-extrabold uppercase text-[#546E94]">
                    <th className="py-2.5 pr-3">User</th>
                    <th className="py-2.5 pr-3">Mobile</th>
                    <th className="py-2.5 pr-3">Tickets Bought</th>
                    <th className="py-2.5 pr-3">Total Spent</th>
                    <th className="py-2.5 pr-3">Win Chance</th>
                    <th className="py-2.5">Last Purchase</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#0B409C]/8 tabular-nums">
                  {filteredSummaries.map((u) => (
                    <tr key={u.user_id} className="hover:bg-[#F8FBFF]">
                      <td className="py-3 pr-3 font-extrabold text-[#0A1F44]">
                        {u.full_name}
                        <span className="ml-1.5 font-mono text-[10px] font-semibold text-[#546E94]">
                          {u.refer_code}
                        </span>
                      </td>
                      <td className="py-3 pr-3 font-semibold text-[#314E78]">{u.mobile}</td>
                      <td className="py-3 pr-3">
                        <span className="rounded-lg bg-amber-50 px-2.5 py-1 font-extrabold text-amber-800">
                          {u.ticket_count}
                        </span>
                      </td>
                      <td className="py-3 pr-3 font-extrabold text-emerald-700">
                        {formatPKR(u.total_spent)}
                      </td>
                      <td className="py-3 pr-3 font-bold text-[#0B409C]">
                        {u.chance_percent.toFixed(2)}%
                      </td>
                      <td className="py-3 text-[#546E94]">{formatDateTime(u.last_purchased_at)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : filteredTickets.length === 0 ? (
          <p className="py-8 text-center text-xs font-semibold text-[#546E94]">
            No tickets sold yet.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[540px] text-left text-xs">
              <thead>
                <tr className="border-b border-[#0B409C]/10 text-[11px] font-extrabold uppercase text-[#546E94]">
                  <th className="py-2.5 pr-3">Ticket Code</th>
                  <th className="py-2.5 pr-3">User</th>
                  <th className="py-2.5 pr-3">Mobile</th>
                  <th className="py-2.5 pr-3">Price</th>
                  <th className="py-2.5">Purchased At</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#0B409C]/8 tabular-nums">
                {filteredTickets.map((t) => (
                  <tr key={t.id} className="hover:bg-[#F8FBFF]">
                    <td className="py-2.5 pr-3 font-mono font-extrabold text-[#0B409C]">
                      {t.ticket_code}
                    </td>
                    <td className="py-2.5 pr-3 font-bold text-[#0A1F44]">{t.full_name}</td>
                    <td className="py-2.5 pr-3 text-[#314E78]">{t.mobile}</td>
                    <td className="py-2.5 pr-3 font-extrabold text-emerald-700">
                      {formatPKR(t.price)}
                    </td>
                    <td className="py-2.5 text-[#546E94]">{formatDateTime(t.created_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
