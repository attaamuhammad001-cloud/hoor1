import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  Crown,
  Minus,
  Plus,
  Sparkles,
  Ticket,
  Trophy,
  Wallet,
} from 'lucide-react';
import { api, formatDateTime, formatPKR } from '../lib/api';
import {
  playBuyTicketSound,
  playLuckyErrorSound,
  playPrizeSelectSound,
  playWinnerFanfareSound,
  playZoomTickSound,
} from '../lib/luckyDrawSounds';
import {
  LUCKY_PRIZES,
  LuckyDraw3DStage,
} from '../components/LuckyDraw3DStage';
import type { LuckyPrizeKey } from '../components/LuckyDraw3DStage';
import { LoadingSkeleton, ModalSheet } from '../components/UI';
import { CrescentStarMark } from '../components/Icons3D';
import type { AppRoute, LuckyDrawConfig, LuckyDrawTicket, User } from '../types';

function parseTargetMs(sqlDate: string | undefined): number {
  if (!sqlDate) return Date.now() + 15 * 24 * 3600 * 1000;
  const normalized = String(sqlDate).replace(' ', 'T');
  const d = new Date(normalized.endsWith('Z') ? normalized : `${normalized}Z`);
  return Number.isNaN(d.getTime()) ? Date.now() + 15 * 24 * 3600 * 1000 : d.getTime();
}

function getCountdownParts(targetMs: number) {
  const diff = Math.max(0, targetMs - Date.now());
  const days = Math.floor(diff / (1000 * 60 * 60 * 24));
  const hours = Math.floor((diff / (1000 * 60 * 60)) % 24);
  const minutes = Math.floor((diff / (1000 * 60)) % 60);
  const seconds = Math.floor((diff / 1000) % 60);
  return { days, hours, minutes, seconds, ended: diff <= 0 };
}

export function LuckyDrawPage({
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
  const [loading, setLoading] = useState(true);
  const [config, setConfig] = useState<LuckyDrawConfig | null>(null);
  const [totalTickets, setTotalTickets] = useState(0);
  const [totalParticipants, setTotalParticipants] = useState(0);
  const [myTicketsCount, setMyTicketsCount] = useState(0);
  const [myChancePercent, setMyChancePercent] = useState(0);
  const [myTickets, setMyTickets] = useState<LuckyDrawTicket[]>([]);
  const [depositBalance, setDepositBalance] = useState(Number(user.deposit_balance || 0));

  const [activePrize, setActivePrize] = useState<LuckyPrizeKey>('gold');
  const [quantity, setQuantity] = useState(1);
  const [buying, setBuying] = useState(false);
  const [justBought, setJustBought] = useState<LuckyDrawTicket[] | null>(null);

  const [tickNow, setTickNow] = useState(Date.now());
  const buySectionRef = useRef<HTMLDivElement | null>(null);
  const fanfarePlayedRef = useRef(false);

  const loadDraw = useCallback(async () => {
    try {
      const res = await api<{
        config: LuckyDrawConfig;
        total_tickets: number;
        total_participants: number;
        my_tickets_count: number;
        my_chance_percent: number;
        deposit_balance: number;
        my_tickets: LuckyDrawTicket[];
      }>('/api/lucky-draw');
      setConfig(res.config);
      setTotalTickets(Number(res.total_tickets || 0));
      setTotalParticipants(Number(res.total_participants || 0));
      setMyTicketsCount(Number(res.my_tickets_count || 0));
      setMyChancePercent(Number(res.my_chance_percent || 0));
      setDepositBalance(Number(res.deposit_balance || 0));
      setMyTickets(res.my_tickets || []);

      if (res.config.status === 'announced' && !fanfarePlayedRef.current) {
        fanfarePlayedRef.current = true;
        playWinnerFanfareSound();
      }
    } catch (err: any) {
      notify(err.message || 'Could not load Lucky Draw.', 'error');
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    void loadDraw();
  }, [loadDraw]);

  useEffect(() => {
    const id = window.setInterval(() => setTickNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const targetMs = useMemo(() => parseTargetMs(config?.draw_ends_at), [config?.draw_ends_at]);
  const countdown = useMemo(() => getCountdownParts(targetMs), [targetMs, tickNow]);

  const ticketPrice = Number(config?.ticket_price || 100);
  const totalCost = ticketPrice * quantity;
  const projectedChance = useMemo(() => {
    const nextTotal = totalTickets + quantity;
    if (nextTotal <= 0) return 100;
    return Math.round(((myTicketsCount + quantity) / nextTotal) * 10000) / 100;
  }, [totalTickets, myTicketsCount, quantity]);

  const activeInfo = LUCKY_PRIZES.find((p) => p.key === activePrize) || LUCKY_PRIZES[0];

  const handleBuy = async () => {
    if (buying) return;
    if (depositBalance < totalCost) {
      playLuckyErrorSound();
      notify(`Insufficient Deposit Balance. Need ${formatPKR(totalCost)}.`, 'error');
      return;
    }
    setBuying(true);
    try {
      const res = await api<{
        message: string;
        user: User;
        purchased_tickets: LuckyDrawTicket[];
        total_tickets: number;
        my_tickets_count: number;
        my_chance_percent: number;
      }>('/api/lucky-draw/buy', {
        method: 'POST',
        body: JSON.stringify({ quantity }),
      });
      playBuyTicketSound();
      onUserUpdate(res.user);
      setDepositBalance(Number(res.user.deposit_balance || 0));
      setTotalTickets(Number(res.total_tickets || 0));
      setMyTicketsCount(Number(res.my_tickets_count || 0));
      setMyChancePercent(Number(res.my_chance_percent || 0));
      setMyTickets((prev) => [...res.purchased_tickets, ...prev]);
      setJustBought(res.purchased_tickets);
      notify(res.message, 'success');
    } catch (err: any) {
      playLuckyErrorSound();
      notify(err.message || 'Could not purchase tickets.', 'error');
    } finally {
      setBuying(false);
    }
  };

  const scrollToBuy = () => {
    playZoomTickSound();
    buySectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  if (loading && !config) {
    return (
      <div className="space-y-4 pb-8">
        <LoadingSkeleton rows={5} />
      </div>
    );
  }

  const isAnnounced = config?.status === 'announced';
  const drawClosed = isAnnounced || countdown.ended;

  return (
    <div className="space-y-5 pb-10">
      {/* 1. Signature Hero Header + Live 15-Day Countdown */}
      <motion.section
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3 }}
        className="overflow-hidden rounded-[2rem] bg-gradient-to-br from-[#F0B323] via-[#00A859] to-[#0B409C] p-[2.5px] shadow-[0_24px_56px_-22px_rgba(6,27,63,0.45)]"
      >
        <div className="hoor-sheen relative overflow-hidden rounded-[1.86rem] bg-gradient-to-br from-[#061B3F] via-[#0B409C] to-[#045236] p-4 text-white sm:p-6">
          <div aria-hidden="true" className="hoor-lattice pointer-events-none absolute inset-0 opacity-35" />
          <div className="relative z-10 flex flex-wrap items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <button
                type="button"
                data-no-morph="true"
                onClick={() => onNavigate('dashboard')}
                aria-label="Back to Dashboard"
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-white/25 bg-white/15 text-white transition hover:bg-white/25"
              >
                <ArrowLeft className="h-5 w-5" />
              </button>
              <div className="min-w-0">
                <p className="flex items-center gap-1.5 text-[11px] font-extrabold text-amber-300">
                  <CrescentStarMark size={14} />
                  <span>{isAnnounced ? 'Winners Announced' : '3 Grand Winners'}</span>
                </p>
                <h1 className="truncate text-lg font-extrabold tracking-tight sm:text-2xl">
                  {config?.title || 'Grand 3D Lucky Draw'}
                </h1>
                <p className="text-xs text-sky-100/90">
                  Ticket {formatPKR(ticketPrice)} · Deducted from Deposit Balance
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 rounded-2xl border border-amber-300/40 bg-white/12 px-3.5 py-2 text-xs font-extrabold">
              <Trophy className="h-4 w-4 text-amber-300" />
              <span className="tabular-nums">{totalTickets} Tickets Sold</span>
            </div>
          </div>

          {/* 15-Day Live Countdown Timer Strip */}
          <div className="relative z-10 mt-4 rounded-2xl border border-white/18 bg-[#051835]/70 p-3.5">
            <div className="mb-2 flex items-center justify-between text-[11px] font-bold text-amber-200">
              <span className="flex items-center gap-1.5">
                <Clock className="h-3.5 w-3.5" />
                <span>
                  {isAnnounced
                    ? 'Draw Completed — Winners Listed Below'
                    : countdown.ended
                      ? 'Timer Finished — Admin Announcing Winners Soon'
                      : 'Time Remaining Until Winner Announcement'}
                </span>
              </span>
              <span className="text-sky-100">{totalParticipants} Participants</span>
            </div>

            <div className="grid grid-cols-4 gap-2 text-center tabular-nums">
              {[
                { label: 'Days', value: countdown.days },
                { label: 'Hours', value: countdown.hours },
                { label: 'Minutes', value: countdown.minutes },
                { label: 'Seconds', value: countdown.seconds },
              ].map((box) => (
                <div
                  key={box.label}
                  className="rounded-xl border border-amber-300/25 bg-white/10 py-2"
                >
                  <p className="text-xl font-extrabold leading-none text-amber-300 sm:text-2xl">
                    {String(box.value).padStart(2, '0')}
                  </p>
                  <p className="mt-1 text-[10px] font-bold uppercase tracking-wider text-sky-100/85">
                    {box.label}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </motion.section>

      {/* 2. Interactive Three.js 3D Prize Showcase */}
      <LuckyDraw3DStage activePrize={activePrize} onSelectPrize={setActivePrize} />

      {/* 3. Prize Selector Cards + Active 3D Model Details */}
      <section className="grid gap-4 lg:grid-cols-12">
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:col-span-7 lg:grid-cols-2">
          {LUCKY_PRIZES.map((prize) => {
            const active = prize.key === activePrize;
            return (
              <button
                key={prize.key}
                type="button"
                data-no-morph="true"
                onClick={() => {
                  playPrizeSelectSound();
                  setActivePrize(prize.key);
                }}
                className={`flex flex-col justify-between rounded-2xl border p-3.5 text-left transition ${
                  active
                    ? 'border-amber-400 bg-gradient-to-br from-[#062458] to-[#0B409C] text-white shadow-lg'
                    : 'border-[#0B409C]/12 bg-white text-[#0A1F44] shadow-xs hover:border-amber-400/70'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`text-[10.5px] font-extrabold uppercase tracking-wide ${
                      active ? 'text-amber-300' : 'text-[#007A43]'
                    }`}
                  >
                    {prize.badge}
                  </span>
                  <span
                    style={{ backgroundColor: prize.accentHex }}
                    className="h-2.5 w-2.5 rounded-full"
                  />
                </div>
                <div className="mt-2.5">
                  <p className="text-sm font-extrabold">{prize.title}</p>
                  <p
                    className={`mt-0.5 text-[11px] font-semibold ${
                      active ? 'text-sky-100' : 'text-[#546E94]'
                    }`}
                  >
                    {prize.valueText}
                  </p>
                </div>
              </button>
            );
          })}
        </div>

        {/* Selected Prize Specification Card */}
        <div className="rounded-3xl border border-[#0B409C]/12 bg-white p-5 shadow-[0_14px_34px_-18px_rgba(10,31,68,0.18)] lg:col-span-5">
          <p className="text-[11px] font-extrabold uppercase tracking-wider text-amber-600">
            Selected 3D Model Details
          </p>
          <h2 className="mt-1 text-lg font-extrabold text-[#0A1F44]">{activeInfo.title}</h2>
          <p className="mt-1.5 text-xs leading-relaxed text-[#4C6488]">{activeInfo.summary}</p>
          <div className="mt-3.5 grid grid-cols-1 gap-1.5 sm:grid-cols-2 lg:grid-cols-1">
            {activeInfo.specs.map((spec) => (
              <div
                key={spec}
                className="flex items-center gap-2 rounded-xl bg-[#F4F8FF] px-3 py-2 text-xs font-bold text-[#0A1F44]"
              >
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                <span>{spec}</span>
              </div>
            ))}
          </div>
          <p className="mt-3 text-[11px] font-semibold text-[#546E94]">
            Drag / swipe left-right on the 3D stage above and pinch or tap + / − to inspect every angle closely.
          </p>
        </div>
      </section>

      {/* 4. Ticket Entry Purchase Card (Rs 100 from Deposit Balance) */}
      <section
        ref={buySectionRef}
        className="overflow-hidden rounded-[2rem] border border-emerald-500/25 bg-white shadow-[0_18px_44px_-20px_rgba(0,122,67,0.28)]"
      >
        <div className="hoor-heritage-bar h-1.5 w-full" />
        <div className="grid gap-5 p-5 sm:p-6 md:grid-cols-12">
          <div className="space-y-3 md:col-span-7">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="flex items-center gap-2 text-lg font-extrabold text-[#0A1F44]">
                  <Ticket className="h-5 w-5 text-emerald-600" />
                  <span>Buy Lucky Draw Tickets</span>
                </h2>
                <p className="mt-0.5 text-xs font-bold text-[#007A43]">
                  Jitne zyada tickets, utna zyada jeetne ka chance!
                </p>
              </div>
              <span className="rounded-xl bg-amber-50 px-3 py-1.5 tabular-nums text-xs font-extrabold text-amber-800">
                {formatPKR(ticketPrice)} / Ticket
              </span>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-[#F4F8FF] px-4 py-3">
              <div className="flex items-center gap-2 text-xs font-bold text-[#314E78]">
                <Wallet className="h-4 w-4 text-[#0B409C]" />
                <span>Deposit Balance:</span>
                <span className="tabular-nums text-sm font-extrabold text-[#0A1F44]">
                  {formatPKR(depositBalance)}
                </span>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('deposit')}
                className="text-xs font-extrabold text-[#007A43] hover:underline"
              >
                + Add Deposit
              </button>
            </div>

            {/* Quick Qty Chips + Stepper */}
            <div className="flex flex-wrap items-center gap-2">
              {[1, 5, 10, 25, 50].map((q) => (
                <button
                  key={q}
                  type="button"
                  data-no-morph="true"
                  onClick={() => {
                    playZoomTickSound();
                    setQuantity(q);
                  }}
                  className={`min-h-[38px] rounded-xl border px-3.5 tabular-nums text-xs font-extrabold transition ${
                    quantity === q
                      ? 'border-[#0B409C] bg-[#0B409C] text-white shadow-xs'
                      : 'border-[#0B409C]/15 bg-white text-[#314E78] hover:border-[#0B409C]'
                  }`}
                >
                  {q}x
                </button>
              ))}
            </div>

            <div className="flex items-center gap-3">
              <button
                type="button"
                data-no-morph="true"
                onClick={() => {
                  playZoomTickSound();
                  setQuantity((q) => Math.max(1, q - 1));
                }}
                aria-label="Decrease tickets"
                className="flex h-12 w-12 items-center justify-center rounded-2xl border border-[#0B409C]/18 bg-[#F4F8FF] text-[#0A1F44] transition hover:bg-[#E8F0FF]"
              >
                <Minus className="h-5 w-5" />
              </button>
              <input
                type="number"
                min={1}
                max={100}
                value={quantity}
                onChange={(e) => {
                  const v = Math.floor(Number(e.target.value));
                  if (Number.isFinite(v)) setQuantity(Math.max(1, Math.min(100, v)));
                }}
                aria-label="Ticket quantity"
                className="hoor-input h-12 flex-1 rounded-2xl text-center tabular-nums text-lg font-extrabold"
              />
              <button
                type="button"
                data-no-morph="true"
                onClick={() => {
                  playZoomTickSound();
                  setQuantity((q) => Math.min(100, q + 1));
                }}
                aria-label="Increase tickets"
                className="flex h-12 w-12 items-center justify-center rounded-2xl border border-[#0B409C]/18 bg-[#F4F8FF] text-[#0A1F44] transition hover:bg-[#E8F0FF]"
              >
                <Plus className="h-5 w-5" />
              </button>
            </div>
          </div>

          {/* Summary & Confirm Button */}
          <div className="flex flex-col justify-between gap-4 rounded-2xl bg-[#F6FAFF] p-4 md:col-span-5">
            <div className="space-y-2.5 text-xs tabular-nums">
              <div className="flex justify-between">
                <span className="font-semibold text-[#546E94]">Your Current Tickets</span>
                <span className="font-extrabold text-[#0A1F44]">{myTicketsCount}</span>
              </div>
              <div className="flex justify-between">
                <span className="font-semibold text-[#546E94]">Current Win Chance</span>
                <span className="font-extrabold text-[#0B409C]">{myChancePercent.toFixed(2)}%</span>
              </div>
              <div className="flex justify-between">
                <span className="font-semibold text-[#546E94]">After This Purchase</span>
                <span className="font-extrabold text-emerald-700">{projectedChance.toFixed(2)}%</span>
              </div>
              <div className="border-t border-[#0B409C]/12 pt-2.5 flex justify-between text-sm">
                <span className="font-extrabold text-[#0A1F44]">Total Cost</span>
                <span className="font-extrabold text-emerald-700">{formatPKR(totalCost)}</span>
              </div>
            </div>

            <button
              type="button"
              disabled={buying || drawClosed}
              onClick={() => void handleBuy()}
              className="hoor-btn-emerald flex min-h-[50px] w-full items-center justify-center gap-2 rounded-2xl text-sm font-extrabold shadow-lg disabled:opacity-55"
            >
              <Sparkles className="h-4 w-4 text-amber-200" />
              <span>
                {drawClosed
                  ? isAnnounced
                    ? 'Draw Closed — Winners Announced'
                    : 'Draw Ended'
                  : buying
                    ? 'Purchasing Tickets…'
                    : myTicketsCount > 0
                      ? `Buy More (${formatPKR(totalCost)})`
                      : `Buy ${quantity} Ticket${quantity > 1 ? 's' : ''} (${formatPKR(totalCost)})`}
              </span>
            </button>
          </div>
        </div>
      </section>

      {/* 5. 3 Grand Winners Section */}
      <section className="space-y-3">
        <div className="flex items-center justify-between px-1">
          <h2 className="flex items-center gap-2 text-base font-extrabold text-[#0A1F44] sm:text-lg">
            <Crown className="h-5 w-5 text-amber-500" />
            <span>3 Grand Draw Winners</span>
          </h2>
          <span className="text-xs font-bold text-[#546E94]">
            {isAnnounced ? 'Official Results' : 'Updated after 15-day timer'}
          </span>
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          {(config?.winners || []).map((w) => {
            const hasName = Boolean(w.name);
            const medalBg =
              w.rank === 1
                ? 'from-amber-400 via-yellow-300 to-amber-500 text-[#0A1F44]'
                : w.rank === 2
                  ? 'from-sky-400 via-blue-500 to-indigo-600 text-white'
                  : 'from-emerald-400 via-emerald-500 to-teal-700 text-white';
            return (
              <div
                key={w.rank}
                className="rounded-3xl border border-[#0B409C]/12 bg-white p-4 shadow-[0_14px_32px_-18px_rgba(10,31,68,0.18)]"
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`rounded-xl bg-gradient-to-r px-3 py-1 text-xs font-extrabold ${medalBg}`}
                  >
                    #{w.rank} Winner
                  </span>
                  <Trophy className="h-4 w-4 text-amber-500" />
                </div>
                <p className="mt-3 text-base font-extrabold text-[#0A1F44]">
                  {hasName ? w.name : 'Announcing Soon'}
                </p>
                <p className="mt-0.5 text-xs font-semibold text-[#546E94]">{w.prize}</p>
                {w.ticket_code && (
                  <p className="mt-2 inline-block rounded-lg bg-[#F4F8FF] px-2.5 py-1 font-mono text-xs font-extrabold text-[#0B409C]">
                    Ticket: {w.ticket_code}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* 6. My Tickets Grid */}
      <section className="rounded-3xl border border-[#0B409C]/12 bg-white p-5 shadow-[0_14px_34px_-18px_rgba(10,31,68,0.16)]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-extrabold text-[#0A1F44]">
              My Lucky Draw Tickets ({myTicketsCount})
            </h2>
            <p className="text-xs text-[#546E94]">
              Every ticket gives you an independent entry into the 3-winner draw.
            </p>
          </div>
          {!drawClosed && (
            <button
              type="button"
              onClick={scrollToBuy}
              className="hoor-btn-gold min-h-[38px] rounded-xl px-4 text-xs font-extrabold"
            >
              + Buy More Tickets
            </button>
          )}
        </div>

        {myTickets.length === 0 ? (
          <div className="mt-4 rounded-2xl bg-[#F6FAFF] p-8 text-center">
            <Ticket className="mx-auto mb-2 h-8 w-8 text-[#0B409C]/40" />
            <p className="text-sm font-bold text-[#0A1F44]">No tickets purchased yet</p>
            <p className="mt-1 text-xs text-[#546E94]">
              Buy your first {formatPKR(ticketPrice)} ticket above to enter the 3D Grand Draw!
            </p>
          </div>
        ) : (
          <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-4">
            {myTickets.map((t) => (
              <div
                key={t.id}
                className="rounded-2xl border border-amber-300/60 bg-gradient-to-br from-amber-50 to-white px-3 py-2.5"
              >
                <p className="font-mono text-xs font-extrabold text-[#0B409C]">{t.ticket_code}</p>
                <p className="mt-0.5 text-[10.5px] font-medium text-[#546E94]">
                  {formatDateTime(t.created_at)}
                </p>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Post-Purchase Celebration Modal with Buy More Button */}
      <ModalSheet
        open={Boolean(justBought)}
        onClose={() => setJustBought(null)}
        title="Tickets Confirmed!"
      >
        {justBought && (
          <div className="space-y-4 text-center">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-700">
              <CheckCircle2 className="h-8 w-8" />
            </div>
            <div>
              <h3 className="text-lg font-extrabold text-[#0A1F44]">
                Mubarak! {justBought.length} Ticket{justBought.length > 1 ? 's' : ''} Activated
              </h3>
              <p className="mt-1 text-xs text-[#546E94]">
                Jitne zyada tickets, utna zyada jeetne ka chance! Your current win chance is{' '}
                <strong className="text-emerald-700">{myChancePercent.toFixed(2)}%</strong>.
              </p>
            </div>
            <div className="grid max-h-48 grid-cols-2 gap-2 overflow-y-auto rounded-2xl bg-[#F6FAFF] p-3">
              {justBought.map((t) => (
                <div
                  key={t.id}
                  className="rounded-xl border border-amber-300/70 bg-white px-2.5 py-2 font-mono text-xs font-extrabold text-[#0B409C]"
                >
                  {t.ticket_code}
                </div>
              ))}
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setJustBought(null)}
                className="min-h-[44px] rounded-xl border border-[#0B409C]/20 bg-white text-xs font-extrabold text-[#0A1F44]"
              >
                Done
              </button>
              <button
                type="button"
                onClick={() => {
                  setJustBought(null);
                  scrollToBuy();
                }}
                className="hoor-btn-emerald min-h-[44px] rounded-xl text-xs font-extrabold"
              >
                Buy More Tickets
              </button>
            </div>
          </div>
        )}
      </ModalSheet>
    </div>
  );
}
