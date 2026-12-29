import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Check, ChevronRight, Link2, Users } from 'lucide-react';
import { api, formatDateOnly, formatPKR } from '../lib/api';
import type { TeamMember, TeamPayload } from '../types';
import {
  Icon3DCrown,
  Icon3DDeposit,
  Icon3DPlans,
  Icon3DRefer,
  Icon3DShield,
  Icon3DTrophy,
  Icon3DWithdraw,
} from '../components/Icons3D';
import { NftAvatar } from '../components/NftAvatar';
import { CopyButton, LoadingSkeleton, ModalSheet } from '../components/UI';

export function TeamPage({
  notify,
}: {
  notify: (msg: string, type?: 'success' | 'error') => void;
}) {
  const [data, setData] = useState<TeamPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeLevel, setActiveLevel] = useState<1 | 2 | 3>(1);
  const [selectedMember, setSelectedMember] = useState<TeamMember | null>(null);
  const [linkCopied, setLinkCopied] = useState(false);

  useEffect(() => {
    void (async () => {
      try {
        const res = await api<TeamPayload>('/api/team');
        setData(res);
      } catch (err: any) {
        notify(err.message || 'Could not load team details.', 'error');
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const handleCopyInviteLink = async () => {
    if (!data) return;
    const referLink = `${window.location.origin}/?ref=${encodeURIComponent(data.refer_code)}`;
    try {
      await navigator.clipboard.writeText(referLink);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = referLink;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    setLinkCopied(true);
    notify('Invite link copied!', 'success');
    setTimeout(() => setLinkCopied(false), 2000);
  };

  if (loading || !data) {
    return (
      <div className="space-y-4">
        <LoadingSkeleton rows={4} />
      </div>
    );
  }

  const members = data.levels[activeLevel] || [];

  const levelIcon = (lvl: 1 | 2 | 3) => {
    if (lvl === 1) return <Icon3DTrophy size={38} className="!rounded-xl" />;
    if (lvl === 2) return <Icon3DCrown size={38} className="!rounded-xl" />;
    return <Icon3DShield size={38} className="!rounded-xl" />;
  };

  return (
    <div className="space-y-3.5 pb-6">
      {/* Compact Royal-Emerald-Gold Partner Header */}
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25 }}
        className="overflow-hidden rounded-[1.75rem] bg-gradient-to-br from-[#00A859] via-[#1B6DE2] to-[#F0B323] p-[2px] shadow-[0_16px_36px_-18px_rgba(10,31,68,0.32)]"
      >
        <div className="hoor-sheen relative overflow-hidden rounded-[1.64rem] bg-gradient-to-br from-[#062458] via-[#0B409C] to-[#007A43] px-4 py-3 text-white sm:px-5 sm:py-3.5">
          <div aria-hidden="true" className="hoor-lattice pointer-events-none absolute inset-0 opacity-35" />
          <div className="relative z-10 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <Icon3DRefer size={42} className="!rounded-xl !border-amber-200/80" />
              <div>
                <h1 className="text-lg font-extrabold tracking-tight text-white sm:text-xl">
                  Refer &amp; Team
                </h1>
                <p className="text-[11px] text-sky-100/90">
                  L1 ({data.rates[1]}%) · L2 ({data.rates[2]}%) · L3 ({data.rates[3]}%)
                </p>
              </div>
            </div>
            <div className="text-right tabular-nums">
              <p className="text-[10px] font-bold text-amber-200">Total Earned</p>
              <p className="text-sm font-extrabold text-white sm:text-base">{formatPKR(data.totalCommission)}</p>
            </div>
          </div>
        </div>
      </motion.div>

      {/* Compact Invite Code + Copy Link Card (NO raw URL shown!) */}
      <section className="rounded-[1.75rem] border-2 border-amber-300/75 bg-white/97 p-3.5 shadow-[0_14px_30px_-18px_rgba(217,155,18,0.22)] sm:p-4">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5">
            <Icon3DShield size={32} className="!rounded-lg" />
            <div>
              <p className="text-[10px] font-bold text-[#546E94]">Referral Code · {data.counts.total} Team</p>
              <span className="font-mono text-lg font-extrabold tracking-wider text-[#0B409C]">
                {data.refer_code}
              </span>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <CopyButton value={data.refer_code} compact label="Copy Code" />
            <button
              type="button"
              onClick={() => void handleCopyInviteLink()}
              className="hoor-btn-emerald inline-flex min-h-[38px] items-center gap-1.5 whitespace-nowrap rounded-xl px-3.5 text-xs font-extrabold"
            >
              {linkCopied ? <Check className="h-3.5 w-3.5" /> : <Link2 className="h-3.5 w-3.5" />}
              <span>{linkCopied ? 'Copied!' : 'Copy Link'}</span>
            </button>
          </div>
        </div>
      </section>

      {/* Compact Level Summary Switcher */}
      <div className="grid grid-cols-3 gap-2 sm:gap-3">
        {([1, 2, 3] as const).map((lvl) => {
          const isActive = activeLevel === lvl;
          return (
            <motion.button
              key={lvl}
              type="button"
              whileTap={{ scale: 0.96 }}
              onClick={() => setActiveLevel(lvl)}
              className={`relative overflow-hidden rounded-2xl border-2 p-2.5 text-center transition-all sm:p-3 ${
                isActive
                  ? 'border-emerald-500 bg-gradient-to-br from-emerald-50 via-white to-sky-50 shadow-sm'
                  : 'border-white/95 bg-white/95 hover:border-[#0B409C]/35'
              }`}
            >
              {isActive && (
                <motion.div
                  layoutId="teamLevelUnderline"
                  className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-[#00A859] via-[#1B6DE2] to-[#F0B323]"
                />
              )}
              <div className="flex items-center justify-center gap-1.5">
                {levelIcon(lvl)}
                <div className="text-left">
                  <p className="text-[11px] font-extrabold text-[#0A1F44]">L{lvl} · {data.rates[lvl]}%</p>
                  <p className="tabular-nums text-base font-extrabold leading-tight text-[#0B409C]">
                    {data.counts[lvl]}
                  </p>
                </div>
              </div>
              <p className="tabular-nums mt-1 truncate text-[10px] font-extrabold text-[#B87A05]">
                {formatPKR(data.commissionByLevel[lvl])}
              </p>
            </motion.button>
          );
        })}
      </div>

      {/* Team Member List */}
      <section className="overflow-hidden rounded-[2rem] border border-white/95 bg-white/97 shadow-[0_18px_40px_-20px_rgba(10,31,68,0.2)]">
        <div className="flex items-center justify-between border-b border-[#0B409C]/10 bg-[#F6FAFF] px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            {levelIcon(activeLevel)}
            <h2 className="text-sm font-extrabold text-[#0A1F44] sm:text-base">
              Level {activeLevel} Members ({members.length})
            </h2>
          </div>
          <span className="text-xs font-semibold text-[#546E94]">Tap for full info</span>
        </div>

        <AnimatePresence mode="wait">
          <motion.div
            key={`lvl-list-${activeLevel}`}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.2 }}
          >
            {members.length === 0 ? (
              <div className="flex flex-col items-center justify-center p-10 text-center">
                <Users className="mb-3 h-10 w-10 text-[#0B409C]/30" />
                <p className="text-sm font-extrabold text-[#0A1F44]">No Level {activeLevel} members yet</p>
                <p className="mt-1 max-w-xs text-xs text-[#546E94]">
                  Tap “Copy Invite Link” above to grow your team and unlock daily commissions.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-[#0B409C]/10">
                {members.map((m, idx) => (
                  <motion.button
                    key={m.id}
                    type="button"
                    initial={{ opacity: 0, x: -10 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: idx * 0.03 }}
                    whileHover={{ x: 3 }}
                    onClick={() => setSelectedMember(m)}
                    className="flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left transition hover:bg-[#F4F8FD] sm:px-5"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <NftAvatar seed={m.avatar_seed} name={m.full_name} size={46} />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-extrabold text-[#0A1F44]">{m.full_name}</p>
                        <p className="tabular-nums text-xs text-[#546E94]">
                          {m.mobile} · {formatDateOnly(m.join_date)}
                        </p>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-2 text-right">
                      <div>
                        <p className="tabular-nums text-xs font-extrabold text-emerald-700">
                          {formatPKR(m.total_deposit)}
                        </p>
                        <p className="text-[11px] font-semibold text-[#546E94]">
                          {m.active_plans_count} active
                        </p>
                      </div>
                      <ChevronRight className="h-4 w-4 text-[#7C93B5]" />
                    </div>
                  </motion.button>
                ))}
              </div>
            )}
          </motion.div>
        </AnimatePresence>
      </section>

      {/* Downline User Complete Info Popup with 3D NFT Icons */}
      <ModalSheet
        open={Boolean(selectedMember)}
        onClose={() => setSelectedMember(null)}
        title="Team Member Details"
      >
        {selectedMember && (
          <div className="space-y-5">
            <div className="flex items-center gap-3.5 border-b border-[#0B409C]/10 pb-4">
              <NftAvatar seed={selectedMember.avatar_seed} name={selectedMember.full_name} size={62} />
              <div className="min-w-0 flex-1">
                <h3 className="truncate text-lg font-extrabold text-[#0A1F44]">
                  {selectedMember.full_name}
                </h3>
                <p className="text-xs font-bold text-emerald-700">
                  Level {selectedMember.level} Member · Joined {formatDateOnly(selectedMember.join_date)}
                </p>
                <div className="mt-1.5 flex flex-wrap items-center gap-2">
                  <span className="tabular-nums font-mono text-xs font-bold text-[#0B409C]">
                    {selectedMember.mobile}
                  </span>
                  <CopyButton value={selectedMember.mobile} compact label="Copy" />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 text-sm">
              <div className="flex items-center gap-2.5 rounded-2xl border border-[#0B409C]/10 bg-[#F6FAFF] p-3">
                <Icon3DShield size={32} className="!rounded-lg" />
                <div className="min-w-0">
                  <p className="text-[11px] text-[#546E94]">Refer Code</p>
                  <p className="truncate font-mono text-xs font-extrabold text-[#0B409C]">
                    {selectedMember.refer_code}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2.5 rounded-2xl border border-[#0B409C]/10 bg-[#F6FAFF] p-3">
                <Icon3DRefer size={32} className="!rounded-lg" />
                <div className="min-w-0">
                  <p className="text-[11px] text-[#546E94]">Team Size</p>
                  <p className="tabular-nums font-extrabold text-[#0A1F44]">
                    {selectedMember.direct_team_size}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2.5 rounded-2xl border border-emerald-200/70 bg-emerald-50/70 p-3">
                <Icon3DDeposit size={32} className="!rounded-lg" />
                <div className="min-w-0">
                  <p className="text-[11px] text-emerald-800/80">Total Deposit</p>
                  <p className="tabular-nums truncate font-extrabold text-emerald-700">
                    {formatPKR(selectedMember.total_deposit)}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2.5 rounded-2xl border border-[#0B409C]/10 bg-[#F6FAFF] p-3">
                <Icon3DPlans size={32} className="!rounded-lg" />
                <div className="min-w-0">
                  <p className="text-[11px] text-[#546E94]">Active Plans</p>
                  <p className="tabular-nums truncate text-xs font-extrabold text-[#0A1F44]">
                    {selectedMember.active_plans_count} ({formatPKR(selectedMember.active_invested)})
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2.5 rounded-2xl border border-[#0B409C]/10 bg-[#F6FAFF] p-3">
                <Icon3DWithdraw size={32} className="!rounded-lg" />
                <div className="min-w-0">
                  <p className="text-[11px] text-[#546E94]">Total Earnings</p>
                  <p className="tabular-nums truncate font-extrabold text-[#0B409C]">
                    {formatPKR(selectedMember.total_earnings)}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2.5 rounded-2xl border border-amber-200 bg-amber-50/80 p-3">
                <Icon3DTrophy size={32} className="!rounded-lg" />
                <div className="min-w-0">
                  <p className="text-[11px] text-amber-800/80">Your Commission</p>
                  <p className="tabular-nums truncate font-extrabold text-[#B87A05]">
                    {formatPKR(selectedMember.commission_generated)}
                  </p>
                </div>
              </div>
            </div>
          </div>
        )}
      </ModalSheet>
    </div>
  );
}
