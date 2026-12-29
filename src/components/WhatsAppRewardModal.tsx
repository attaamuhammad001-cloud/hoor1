import { useEffect, useRef, useState } from 'react';
import type { ChangeEvent } from 'react';
import { motion } from 'framer-motion';
import { CheckCircle2, Clock, ExternalLink, MessageCircle, Upload, XCircle } from 'lucide-react';
import { api, formatPKR, uploadImageToImgBB } from '../lib/api';
import type { PublicSettings, WhatsAppRewardRecord } from '../types';
import { CrescentStarMark, Icon3DPromo } from './Icons3D';
import { LoadingSkeleton, ModalSheet } from './UI';

export function WhatsAppRewardModal({
  open,
  onClose,
  settings,
  notify,
  onStatusChange,
}: {
  open: boolean;
  onClose: () => void;
  settings: PublicSettings;
  notify: (msg: string, type?: 'success' | 'error') => void;
  onStatusChange?: (status: 'none' | 'pending' | 'approved' | 'rejected') => void;
}) {
  const [loading, setLoading] = useState(true);
  const [rewardAmount, setRewardAmount] = useState<number>(settings.free_reward_amount ?? 50);
  const [channelUrl, setChannelUrl] = useState<string>(settings.whatsapp_channel_url || '');
  const [claimed, setClaimed] = useState(false);
  const [submission, setSubmission] = useState<WhatsAppRewardRecord | null>(null);
  const [uploading, setUploading] = useState(false);
  const [justSubmitted, setJustSubmitted] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const loadStatus = async () => {
    setLoading(true);
    try {
      const res = await api<{
        reward_amount: number;
        whatsapp_channel_url: string;
        claimed: boolean;
        submission: WhatsAppRewardRecord | null;
      }>('/api/whatsapp-reward/my');
      setRewardAmount(Number(res.reward_amount ?? settings.free_reward_amount ?? 50));
      setChannelUrl(res.whatsapp_channel_url || settings.whatsapp_channel_url || '');
      setClaimed(Boolean(res.claimed));
      setSubmission(res.submission || null);
      const liveStatus = res.claimed
        ? 'approved'
        : (res.submission?.status || 'none');
      onStatusChange?.(liveStatus);
    } catch {
      // keep settings fallback
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (open) {
      setJustSubmitted(false);
      void loadStatus();
    }
  }, [open]);

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      // 1. Upload screenshot to ImgBB
      const url = await uploadImageToImgBB(file);
      // 2. AUTO-SUBMIT immediately upon upload completion!
      const res = await api<{ message: string; submission: WhatsAppRewardRecord }>(
        '/api/whatsapp-reward/submit',
        {
          method: 'POST',
          body: JSON.stringify({ screenshot_url: url }),
        },
      );
      setSubmission(res.submission);
      setJustSubmitted(true);
      onStatusChange?.('pending');
      notify('سبمٹ ہو گیا! ایڈمن تصدیق کے بعد رقم شامل ہو جائے گی۔', 'success');
    } catch (err: any) {
      const msg = String(err?.message || '');
      if (msg.toLowerCase().includes('imgbb') || msg.toLowerCase().includes('not configured')) {
        notify('ایڈمن نے ابھی امیج اپلوڈ سیٹنگز مکمل نہیں کیں۔ براہِ کرم تھوڑی دیر بعد کوشش کریں۔', 'error');
      } else {
        notify(msg || 'اسکرین شاٹ اپلوڈ نہیں ہو سکا۔ دوبارہ کوشش کریں۔', 'error');
      }
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const isPending = submission?.status === 'pending';
  const isApproved = claimed || submission?.status === 'approved';
  const isRejected = submission?.status === 'rejected';
  const canUpload = !isPending && !isApproved;

  return (
    <ModalSheet open={open} onClose={onClose} title={`گیٹ فری ${formatPKR(rewardAmount)}`}>
      {loading ? (
        <LoadingSkeleton rows={3} />
      ) : (
        <div className="space-y-4 text-right" dir="rtl">
          {/* Urdu Reward Hero */}
          <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#00A859] via-[#027A44] to-[#0B409C] p-4 text-white shadow-md">
            <div aria-hidden="true" className="hoor-lattice pointer-events-none absolute inset-0 opacity-35" />
            <div className="relative z-10 flex items-center gap-3">
              <Icon3DPromo size={52} className="shrink-0 !border-amber-200/80" />
              <div className="min-w-0 flex-1">
                <p className="flex items-center gap-1 text-[11px] font-bold text-amber-200">
                  <CrescentStarMark size={13} />
                  <span>خصوصی مفت انعام</span>
                </p>
                <p className="text-lg font-extrabold leading-snug">
                  گیٹ فری {formatPKR(rewardAmount)}
                </p>
                <p className="mt-0.5 text-xs leading-relaxed text-emerald-50/95">
                  ہمارا واٹس ایپ چینل فالو کریں، اسکرین شاٹ اپلوڈ کریں اور مفت انعام حاصل کریں۔ (ایک اکاؤنٹ پر صرف ایک بار)
                </p>
              </div>
            </div>
          </div>

          {/* Step 1: WhatsApp Channel Button (ALWAYS works, even after claim!) */}
          {channelUrl ? (
            <a
              href={channelUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex min-h-[52px] w-full items-center justify-center gap-2.5 rounded-2xl border-2 border-emerald-200 bg-gradient-to-r from-[#1FA855] to-[#0E7C3A] px-4 text-sm font-extrabold text-white shadow-[0_10px_22px_-10px_rgba(31,168,85,0.65)] transition hover:brightness-105"
            >
              <MessageCircle className="h-5 w-5 shrink-0" />
              <span>واٹس ایپ چینل کھولیں اور فالو کریں</span>
              <ExternalLink className="h-4 w-4 shrink-0" />
            </a>
          ) : (
            <button
              type="button"
              onClick={() => notify('ایڈمن نے ابھی واٹس ایپ چینل کا لنک سیٹ نہیں کیا۔', 'error')}
              className="flex min-h-[52px] w-full items-center justify-center gap-2.5 rounded-2xl border-2 border-emerald-200 bg-gradient-to-r from-[#1FA855] to-[#0E7C3A] px-4 text-sm font-extrabold text-white shadow-[0_10px_22px_-10px_rgba(31,168,85,0.65)] transition hover:brightness-105"
            >
              <MessageCircle className="h-5 w-5 shrink-0" />
              <span>واٹس ایپ چینل کھولیں اور فالو کریں</span>
              <ExternalLink className="h-4 w-4 shrink-0" />
            </button>
          )}

          {/* Status Views */}
          {isApproved ? (
            <motion.div
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              className="rounded-2xl border-2 border-emerald-300 bg-emerald-50 p-4 text-center"
            >
              <CheckCircle2 className="mx-auto mb-2 h-10 w-10 text-emerald-600" />
              <p className="text-sm font-extrabold text-emerald-800">
                مبارک ہو! آپ کو {formatPKR(submission?.reward_amount ?? rewardAmount)} مل چکے ہیں
              </p>
              <p className="mt-1 text-xs font-semibold leading-relaxed text-emerald-700/90">
                یہ انعام ایک اکاؤنٹ پر صرف ایک دفعہ کلیم ہو سکتا ہے۔ آپ اوپر دیے گئے بٹن سے واٹس ایپ چینل دوبارہ کھول سکتے ہیں۔
              </p>
            </motion.div>
          ) : isPending ? (
            <motion.div
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              className="space-y-3 rounded-2xl border-2 border-amber-300 bg-amber-50 p-4 text-center"
            >
              <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-amber-100 text-amber-700">
                {justSubmitted ? <CheckCircle2 className="h-6 w-6 text-emerald-600" /> : <Clock className="h-6 w-6" />}
              </div>
              <div>
                <p className="text-sm font-extrabold text-[#0A1F44]">
                  {justSubmitted ? 'سبمٹ ہو گیا!' : 'سبمٹڈ — تصدیق زیر التوا ہے'}
                </p>
                <p className="mt-1 text-xs font-medium leading-relaxed text-amber-900">
                  آپ کا اسکرین شاٹ موصول ہو چکا ہے۔ ایڈمن چیک کر کے منظور کرے گا اور {formatPKR(submission?.reward_amount ?? rewardAmount)} آپ کے والٹ بیلنس میں شامل ہو جائیں گے۔
                </p>
              </div>
              {submission?.screenshot_url && (
                <img
                  src={submission.screenshot_url}
                  alt="Uploaded WhatsApp proof"
                  referrerPolicy="no-referrer"
                  className="mx-auto max-h-40 rounded-xl border border-amber-200 object-contain shadow-sm"
                />
              )}
            </motion.div>
          ) : (
            <div className="space-y-3">
              {isRejected && (
                <div className="flex items-start gap-2 rounded-2xl border border-rose-200 bg-rose-50 p-3 text-xs font-semibold text-rose-800">
                  <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                  <div>
                    <p className="font-extrabold">پچھلا اسکرین شاٹ مسترد کر دیا گیا تھا۔</p>
                    {submission?.admin_note && <p className="mt-0.5">وجہ: {submission.admin_note}</p>}
                  </div>
                </div>
              )}

              {canUpload && (
                <>
                  <input
                    ref={fileRef}
                    type="file"
                    accept="image/*"
                    onChange={handleFileChange}
                    className="hidden"
                  />
                  <button
                    type="button"
                    disabled={uploading}
                    onClick={() => fileRef.current?.click()}
                    className="flex min-h-[120px] w-full flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-emerald-500/45 bg-emerald-50/55 px-4 py-5 text-center transition hover:bg-emerald-50 disabled:opacity-65"
                  >
                    <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white text-emerald-700 shadow-sm">
                      <Upload className={`h-6 w-6 ${uploading ? 'animate-bounce' : ''}`} />
                    </div>
                    <p className="text-sm font-extrabold text-[#0A1F44]">
                      {uploading
                        ? 'اپلوڈ اور آٹو سبمٹ ہو رہا ہے…'
                        : 'اسکرین شاٹ اپلوڈ کریں (آٹو سبمٹ)'}
                    </p>
                    <p className="text-xs font-medium leading-relaxed text-[#4C6488]">
                      چینل فالو کر کے اسکرین شاٹ سلیکٹ کریں، اپلوڈ ہوتے ہی خود بخود سبمٹ ہو جائے گا
                    </p>
                  </button>
                </>
              )}
            </div>
          )}

          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] w-full rounded-2xl border border-[#0B409C]/18 bg-[#EEF5FC] text-xs font-extrabold text-[#0B409C] transition hover:bg-sky-100"
          >
            بند کریں
          </button>
        </div>
      )}
    </ModalSheet>
  );
}
