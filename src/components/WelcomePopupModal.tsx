import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { BellRing, Gift, MessageCircle, ShieldCheck, TrendingUp, Users, Wallet, X, Zap } from 'lucide-react';
import { formatPKR, HOOR_LOGO_PATH } from '../lib/api';
import type { PublicSettings } from '../types';
import { CrescentStarMark } from './Icons3D';

export function WelcomePopupModal({
  open,
  onClose,
  onOpenReward,
  settings,
}: {
  open: boolean;
  onClose: () => void;
  onOpenReward: () => void;
  settings: PublicSettings;
}) {
  const minDeposit = Number(settings.min_deposit || settings.quick_amounts?.[0] || 500);
  const minWithdrawal = Number(settings.min_withdrawal || 300);
  const minInvest = Number(settings.min_plan_price || minDeposit);
  const freeReward = Number(settings.free_reward_amount ?? 50);

  if (typeof document === 'undefined') return null;

  return createPortal(
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-[170] flex items-center justify-center p-3 [perspective:1100px] sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          {/* Crisp dark translucent backdrop (zero heavy blur for 60fps!) */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={onClose}
            className="absolute inset-0 bg-[#041433]/72"
          />

          {/* 3D Floating Notification Card — Single Screen, Zero Scroll! */}
          <motion.div
            initial={{ opacity: 0, scale: 0.84, y: 28, rotateX: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0, rotateX: 0 }}
            exit={{ opacity: 0, scale: 0.9, y: 16, rotateX: -8 }}
            transition={{ type: 'spring', stiffness: 360, damping: 24 }}
            dir="rtl"
            className="relative z-10 w-full max-w-[390px] pt-7"
          >
            {/* Floating 3D Logo Crest Medallion above top edge */}
            <div className="pointer-events-none absolute left-1/2 top-0 z-30 -translate-x-1/2">
              <motion.div
                animate={{ y: [0, -4, 0] }}
                transition={{ duration: 2.8, repeat: Infinity, ease: 'easeInOut' }}
                className="relative flex h-16 w-16 items-center justify-center rounded-[1.35rem] border-[3px] border-amber-300 bg-gradient-to-br from-[#00C86B] via-[#0B409C] to-[#F0B323] p-0.5 shadow-[0_14px_26px_-6px_rgba(4,20,51,0.6),0_5px_0_#9A6503,inset_0_2px_2px_rgba(255,255,255,0.75)]"
              >
                <img
                  src={settings.site_logo_url || HOOR_LOGO_PATH}
                  alt={settings.site_name}
                  referrerPolicy="no-referrer"
                  className="h-full w-full rounded-[1.1rem] object-cover"
                />
                <span className="absolute -bottom-1 -right-1 flex h-6 w-6 items-center justify-center rounded-full border-2 border-white bg-gradient-to-br from-amber-300 to-amber-500 text-[#0A1F44] shadow">
                  <BellRing className="h-3 w-3" />
                </span>
              </motion.div>
            </div>

            {/* 3D Extruded Outer Frame */}
            <div className="rounded-[2rem] border-2 border-white/95 border-b-[7px] border-b-[#051B42] bg-gradient-to-br from-[#00A859] via-[#1B6DE2] to-[#F0B323] p-[2.5px] shadow-[0_30px_60px_-14px_rgba(4,20,51,0.72),0_12px_24px_-10px_rgba(0,168,89,0.42)]">
              <div className="overflow-hidden rounded-[1.82rem] bg-gradient-to-b from-white via-[#F6FAFF] to-[#EEF7F2] text-right">
                {/* Compact 3D Glossy Header */}
                <div className="relative overflow-hidden bg-gradient-to-br from-[#05204D] via-[#0B409C] to-[#007A43] px-4 pb-3.5 pt-10 text-center text-white shadow-[inset_0_-4px_10px_rgba(0,0,0,0.22)]">
                  <div aria-hidden="true" className="hoor-lattice pointer-events-none absolute inset-0 opacity-35" />
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-0 top-0 h-1/2 bg-gradient-to-b from-white/18 to-transparent"
                  />

                  <button
                    type="button"
                    data-no-morph="true"
                    onClick={onClose}
                    aria-label="Close popup"
                    className="absolute left-3 top-3 z-20 flex h-8 w-8 items-center justify-center rounded-xl border border-white/35 border-b-[3px] border-b-white/20 bg-white/18 text-white shadow transition hover:bg-white/30 active:translate-y-0.5"
                  >
                    <X className="h-4 w-4" />
                  </button>

                  <div className="relative z-10">
                    <p className="inline-flex items-center gap-1 rounded-full border border-amber-300/45 bg-white/12 px-2.5 py-0.5 text-[10px] font-extrabold text-amber-200 shadow-inner">
                      <CrescentStarMark size={12} />
                      <span>آفیشل نوٹیفیکیشن</span>
                    </p>
                    <h2 className="mt-1 text-lg font-extrabold leading-tight tracking-tight text-white drop-shadow">
                      خوش آمدید · {settings.site_name}
                    </h2>
                    <p className="mt-0.5 text-[11px] font-medium text-sky-100/95">
                      بااعتماد پاکستانی این ایف ٹی انویسٹمنٹ پلیٹ فارم
                    </p>
                  </div>
                </div>

                {/* Tight, Zero-Scroll 3D Content Body */}
                <div className="space-y-2.5 p-3.5">
                  {/* 2×2 3D Raised Stat Tiles */}
                  <div className="grid grid-cols-2 gap-2">
                    <div className="rounded-2xl border border-emerald-200 border-b-[4px] border-b-emerald-500 bg-gradient-to-b from-white to-emerald-50/90 px-2.5 py-2 text-center shadow-[0_6px_12px_-6px_rgba(0,168,89,0.35),inset_0_1px_0_#fff]">
                      <div className="mx-auto mb-0.5 flex h-6 w-6 items-center justify-center rounded-lg bg-gradient-to-br from-emerald-400 to-emerald-600 text-white shadow-sm">
                        <Wallet className="h-3.5 w-3.5" />
                      </div>
                      <p className="text-[10px] font-bold text-emerald-900">منیمم ڈپازٹ</p>
                      <p className="tabular-nums text-sm font-extrabold leading-tight text-emerald-700">
                        {formatPKR(minDeposit)}
                      </p>
                    </div>

                    <div className="rounded-2xl border border-amber-200 border-b-[4px] border-b-amber-500 bg-gradient-to-b from-white to-amber-50/90 px-2.5 py-2 text-center shadow-[0_6px_12px_-6px_rgba(217,155,18,0.35),inset_0_1px_0_#fff]">
                      <div className="mx-auto mb-0.5 flex h-6 w-6 items-center justify-center rounded-lg bg-gradient-to-br from-amber-300 to-amber-500 text-[#0A1F44] shadow-sm">
                        <ShieldCheck className="h-3.5 w-3.5" />
                      </div>
                      <p className="text-[10px] font-bold text-amber-900">منیمم ودڈرا</p>
                      <p className="tabular-nums text-sm font-extrabold leading-tight text-[#A56A00]">
                        {formatPKR(minWithdrawal)}
                      </p>
                    </div>

                    <div className="rounded-2xl border border-sky-200 border-b-[4px] border-b-[#0B409C] bg-gradient-to-b from-white to-sky-50/90 px-2.5 py-2 text-center shadow-[0_6px_12px_-6px_rgba(11,64,156,0.3),inset_0_1px_0_#fff]">
                      <div className="mx-auto mb-0.5 flex h-6 w-6 items-center justify-center rounded-lg bg-gradient-to-br from-[#2B7DF0] to-[#0B409C] text-white shadow-sm">
                        <TrendingUp className="h-3.5 w-3.5" />
                      </div>
                      <p className="text-[10px] font-bold text-[#0B409C]">منیمم انویسٹمنٹ</p>
                      <p className="tabular-nums text-sm font-extrabold leading-tight text-[#0B409C]">
                        {formatPKR(minInvest)}
                      </p>
                    </div>

                    <div className="rounded-2xl border border-emerald-300 border-b-[4px] border-b-[#027A44] bg-gradient-to-b from-[#F4FFF9] to-[#DDF9EA] px-2.5 py-2 text-center shadow-[0_6px_12px_-6px_rgba(0,142,75,0.4),inset_0_1px_0_#fff]">
                      <div className="mx-auto mb-0.5 flex h-6 w-6 items-center justify-center rounded-lg bg-gradient-to-br from-[#00C86B] to-[#045F36] text-white shadow-sm">
                        <Gift className="h-3.5 w-3.5" />
                      </div>
                      <p className="text-[10px] font-bold text-emerald-950">مفت انعام</p>
                      <p className="tabular-nums text-sm font-extrabold leading-tight text-emerald-700">
                        {formatPKR(freeReward)}
                      </p>
                    </div>
                  </div>

                  {/* 3D Instant Income Strip */}
                  <div className="flex items-center gap-2.5 rounded-2xl border border-amber-300 border-b-[4px] border-b-amber-500/80 bg-gradient-to-l from-amber-50 via-white to-emerald-50 px-3 py-2 shadow-[0_6px_12px_-6px_rgba(217,155,18,0.28)]">
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border-b-[3px] border-b-amber-600 bg-gradient-to-br from-[#FFE374] to-[#E6A619] text-[#0A1F44] shadow-sm">
                      <Zap className="h-4 w-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-[11.5px] font-extrabold leading-snug text-[#0A1F44]">
                        پہلی انکم اسی وقت والٹ میں ملے گی!
                      </p>
                      <p className="truncate text-[10px] font-semibold text-[#476082]">
                        انسٹنٹ پلان ایکٹیو کرتے ہی پہلا منافع فوراً شامل ہوتا ہے
                      </p>
                    </div>
                  </div>

                  {/* 3D 3-Level Commission Dock */}
                  <div className="rounded-2xl border border-[#0B409C]/15 border-b-[4px] border-b-[#0B409C]/30 bg-gradient-to-b from-[#F4F8FF] to-[#E9F1FC] px-3 py-2 shadow-inner">
                    <p className="mb-1.5 flex items-center justify-center gap-1 text-[10.5px] font-extrabold text-[#0B409C]">
                      <Users className="h-3.5 w-3.5 text-emerald-600" />
                      <span>3 لیول ٹیم کمیشن (ریئل ٹائم ریٹ)</span>
                    </p>
                    <div className="grid grid-cols-3 gap-1.5 text-center tabular-nums">
                      <div className="rounded-xl border border-emerald-200 border-b-[3px] border-b-emerald-500 bg-white py-1 shadow-sm">
                        <span className="block text-[9.5px] font-bold text-[#546E94]">لیول 1</span>
                        <span className="text-xs font-extrabold text-emerald-700">{settings.referral_l1_percent}%</span>
                      </div>
                      <div className="rounded-xl border border-sky-200 border-b-[3px] border-b-[#0B409C] bg-white py-1 shadow-sm">
                        <span className="block text-[9.5px] font-bold text-[#546E94]">لیول 2</span>
                        <span className="text-xs font-extrabold text-[#0B409C]">{settings.referral_l2_percent}%</span>
                      </div>
                      <div className="rounded-xl border border-amber-200 border-b-[3px] border-b-amber-500 bg-white py-1 shadow-sm">
                        <span className="block text-[9.5px] font-bold text-[#546E94]">لیول 3</span>
                        <span className="text-xs font-extrabold text-[#A56A00]">{settings.referral_l3_percent}%</span>
                      </div>
                    </div>
                  </div>

                  {/* 3D Tactile Buttons: WhatsApp Follow + Close Side-by-Side / Stacked Tight */}
                  <div className="space-y-1.5 pt-0.5">
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenReward();
                      }}
                      className="flex h-[46px] w-full items-center justify-center gap-2 rounded-2xl border-t border-white/40 border-b-[4px] border-b-[#095328] bg-gradient-to-b from-[#25C163] to-[#0E7C3A] px-3 text-[13px] font-extrabold text-white shadow-[0_10px_20px_-8px_rgba(14,124,58,0.65)] transition hover:brightness-105 active:translate-y-[2px]"
                    >
                      <MessageCircle className="h-4 w-4 shrink-0" />
                      <span>واٹس ایپ فالو · گیٹ فری {formatPKR(freeReward)}</span>
                    </button>

                    <button
                      type="button"
                      onClick={onClose}
                      className="h-[38px] w-full rounded-xl border border-[#0B409C]/20 border-b-[3px] border-b-[#0B409C]/35 bg-gradient-to-b from-white to-[#EAF2FC] text-xs font-extrabold text-[#0B409C] shadow-sm transition hover:bg-sky-50 active:translate-y-[1px]"
                    >
                      بند کریں
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
