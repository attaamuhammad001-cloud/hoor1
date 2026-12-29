import { useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { CheckCircle2, Clock, Download, ShieldCheck, X, XCircle } from 'lucide-react';
import { formatDateTime, formatPKR, HOOR_LOGO_PATH } from '../lib/api';
import type { PublicSettings, User, WithdrawalRecord } from '../types';
import { CrescentStarMark, Icon3DBank, Icon3DWithdraw } from './Icons3D';
import { MorphButton } from './MorphButton';
import type { MorphButtonStatus } from './MorphButton';

/** Play a pleasant synthesized Pakistani-vault chime sound via Web Audio API (no external file needed) */
export function playReceiptChime() {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const notes = [
      { freq: 587.33, start: 0, dur: 0.24, gain: 0.12 }, // D5
      { freq: 880.0, start: 0.08, dur: 0.28, gain: 0.13 }, // A5
      { freq: 1174.66, start: 0.16, dur: 0.48, gain: 0.14 }, // D6
    ];

    for (const n of notes) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(n.freq, now + n.start);
      g.gain.setValueAtTime(0.0001, now + n.start);
      g.gain.exponentialRampToValueAtTime(n.gain, now + n.start + 0.025);
      g.gain.exponentialRampToValueAtTime(0.0001, now + n.start + n.dur);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(now + n.start);
      osc.stop(now + n.start + n.dur + 0.03);
    }

    // Close context cleanly after chime finishes
    window.setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 900);
  } catch {
    // Audio playback blocked or unavailable — fail silently
  }
}

function receiptCode(w: WithdrawalRecord): string {
  return `HRW-${String(w.id).padStart(6, '0')}`;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

async function renderReceiptToBlob(
  w: WithdrawalRecord,
  siteName: string,
  logoUrl: string,
  userName?: string,
): Promise<Blob | null> {
  const W = 1080;
  const H = 1520;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  // Background daylight gradient
  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, '#EDF5FF');
  bg.addColorStop(0.5, '#F8FBFF');
  bg.addColorStop(1, '#E6F6EE');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // Subtle ambient circles
  ctx.fillStyle = 'rgba(0, 168, 89, 0.08)';
  ctx.beginPath();
  ctx.arc(140, 200, 260, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(11, 64, 156, 0.08)';
  ctx.beginPath();
  ctx.arc(960, 1340, 280, 0, Math.PI * 2);
  ctx.fill();

  // Outer emerald-royal-gold gradient frame
  const cardX = 64;
  const cardY = 64;
  const cardW = W - 128;
  const cardH = H - 128;

  const frameGrad = ctx.createLinearGradient(cardX, cardY, cardX + cardW, cardY + cardH);
  frameGrad.addColorStop(0, '#00A859');
  frameGrad.addColorStop(0.5, '#1B6DE2');
  frameGrad.addColorStop(1, '#F0B323');
  ctx.fillStyle = frameGrad;
  drawRoundedRect(ctx, cardX - 6, cardY - 6, cardW + 12, cardH + 12, 48);
  ctx.fill();

  // Inner white card
  ctx.save();
  drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 42);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.clip();

  // Top Royal-Emerald header band
  const headH = 340;
  const headGrad = ctx.createLinearGradient(cardX, cardY, cardX + cardW, cardY + headH);
  headGrad.addColorStop(0, '#062458');
  headGrad.addColorStop(0.55, '#0B409C');
  headGrad.addColorStop(1, '#007A43');
  ctx.fillStyle = headGrad;
  ctx.fillRect(cardX, cardY, cardW, headH);

  // Heritage bar across top edge
  ctx.fillStyle = '#00A859';
  ctx.fillRect(cardX, cardY, cardW * 0.34, 14);
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(cardX + cardW * 0.34, cardY, cardW * 0.08, 14);
  ctx.fillStyle = '#0B409C';
  ctx.fillRect(cardX + cardW * 0.42, cardY, cardW * 0.36, 14);
  ctx.fillStyle = '#F0B323';
  ctx.fillRect(cardX + cardW * 0.78, cardY, cardW * 0.22, 14);

  // Gold logo halo + image
  const logo = await loadImage(logoUrl || HOOR_LOGO_PATH);
  const logoSize = 112;
  const logoX = W / 2 - logoSize / 2;
  const logoY = cardY + 52;
  ctx.fillStyle = '#F5C542';
  drawRoundedRect(ctx, logoX - 6, logoY - 6, logoSize + 12, logoSize + 12, 28);
  ctx.fill();
  if (logo) {
    ctx.save();
    drawRoundedRect(ctx, logoX, logoY, logoSize, logoSize, 22);
    ctx.clip();
    ctx.drawImage(logo, logoX, logoY, logoSize, logoSize);
    ctx.restore();
  } else {
    ctx.fillStyle = '#FFFFFF';
    drawRoundedRect(ctx, logoX, logoY, logoSize, logoSize, 22);
    ctx.fill();
  }

  // Site name & subtitle
  ctx.textAlign = 'center';
  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 46px system-ui, -apple-system, sans-serif';
  ctx.fillText(siteName, W / 2, logoY + logoSize + 62);

  ctx.fillStyle = '#FFE374';
  ctx.font = '600 24px system-ui, -apple-system, sans-serif';
  ctx.fillText('OFFICIAL WITHDRAWAL RECEIPT', W / 2, logoY + logoSize + 102);

  // Receipt reference & status stamp
  const statusText = w.status.toUpperCase();
  const statusBg =
    w.status === 'approved' ? '#00A859' : w.status === 'rejected' ? '#E11D48' : '#D97706';

  ctx.fillStyle = '#F4F8FE';
  drawRoundedRect(ctx, cardX + 56, cardY + headH + 40, cardW - 112, 128, 28);
  ctx.fill();
  ctx.strokeStyle = 'rgba(11,64,156,0.14)';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.textAlign = 'left';
  ctx.fillStyle = '#546E94';
  ctx.font = '600 20px system-ui, sans-serif';
  ctx.fillText('Receipt Reference', cardX + 92, cardY + headH + 86);
  ctx.fillStyle = '#0A1F44';
  ctx.font = 'bold 34px monospace';
  ctx.fillText(receiptCode(w), cardX + 92, cardY + headH + 132);

  ctx.fillStyle = statusBg;
  drawRoundedRect(ctx, cardX + cardW - 296, cardY + headH + 74, 204, 60, 30);
  ctx.fill();
  ctx.textAlign = 'center';
  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 24px system-ui, sans-serif';
  ctx.fillText(statusText, cardX + cardW - 194, cardY + headH + 113);

  // Prominent Net Payable Amount card
  const netY = cardY + headH + 206;
  const netGrad = ctx.createLinearGradient(cardX + 56, netY, cardX + cardW - 56, netY + 170);
  netGrad.addColorStop(0, '#00A859');
  netGrad.addColorStop(1, '#045F36');
  ctx.fillStyle = netGrad;
  drawRoundedRect(ctx, cardX + 56, netY, cardW - 112, 168, 30);
  ctx.fill();

  ctx.textAlign = 'center';
  ctx.fillStyle = '#D1FAE5';
  ctx.font = '600 22px system-ui, sans-serif';
  ctx.fillText('Net Payout Amount', W / 2, netY + 56);
  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 64px system-ui, sans-serif';
  ctx.fillText(formatPKR(w.net_amount), W / 2, netY + 126);

  // Details list
  const rows: Array<[string, string, string?]> = [
    ['Account Holder', w.account_title || userName || '—'],
    ['Payment Method', w.method_name || '—'],
    ['Account Number', w.account_number || '—'],
    ['Requested Amount', formatPKR(w.requested_amount)],
    [`Tax Deducted (${w.tax_percent}%)`, `-${formatPKR(w.tax_amount)}`, '#E11D48'],
    ['Date & Time', formatDateTime(w.created_at)],
  ];
  if (w.reviewed_at) {
    rows.push(['Reviewed At', formatDateTime(w.reviewed_at)]);
  }
  if (w.admin_note) {
    rows.push(['Note', w.admin_note.slice(0, 44), '#BE123C']);
  }

  let ry = netY + 230;
  for (let i = 0; i < rows.length; i += 1) {
    const [label, value, color] = rows[i];
    ctx.textAlign = 'left';
    ctx.fillStyle = '#546E94';
    ctx.font = '600 24px system-ui, sans-serif';
    ctx.fillText(label, cardX + 76, ry);

    ctx.textAlign = 'right';
    ctx.fillStyle = color || '#0A1F44';
    ctx.font = 'bold 26px system-ui, sans-serif';
    ctx.fillText(value, cardX + cardW - 76, ry);

    if (i < rows.length - 1) {
      ctx.strokeStyle = 'rgba(11, 64, 156, 0.1)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(cardX + 76, ry + 26);
      ctx.lineTo(cardX + cardW - 76, ry + 26);
      ctx.stroke();
    }
    ry += 74;
  }

  // Dashed divider & verification footer
  const footY = cardY + cardH - 170;
  ctx.setLineDash([12, 10]);
  ctx.strokeStyle = 'rgba(226, 174, 34, 0.7)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(cardX + 56, footY);
  ctx.lineTo(cardX + cardW - 56, footY);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.textAlign = 'center';
  ctx.fillStyle = '#045F36';
  ctx.font = 'bold 24px system-ui, sans-serif';
  ctx.fillText(`Verified Electronic Receipt · ${siteName}`, W / 2, footY + 62);
  ctx.fillStyle = '#546E94';
  ctx.font = '500 20px system-ui, sans-serif';
  ctx.fillText('Generated securely inside your member account.', W / 2, footY + 102);

  ctx.restore();

  return await new Promise<Blob | null>((resolve) => {
    canvas.toBlob((blob) => resolve(blob), 'image/png', 1);
  });
}

export function WithdrawalReceiptModal({
  withdrawal,
  settings,
  user,
  onClose,
  notify,
}: {
  withdrawal: WithdrawalRecord | null;
  settings?: PublicSettings;
  user?: User;
  onClose: () => void;
  notify: (msg: string, type?: 'success' | 'error') => void;
}) {
  const [saveStatus, setSaveStatus] = useState<MorphButtonStatus>('idle');

  const siteName = settings?.site_name || 'HOOR-2027';
  const logoUrl = settings?.site_logo_url || HOOR_LOGO_PATH;

  const handleSaveToGallery = async () => {
    if (!withdrawal || saveStatus === 'loading' || saveStatus === 'success') return;
    setSaveStatus('loading');
    try {
      const blob = await renderReceiptToBlob(withdrawal, siteName, logoUrl, user?.full_name);
      if (!blob) throw new Error('Could not generate receipt image.');

      const filename = `${siteName.replace(/\s+/g, '-')}-Receipt-${withdrawal.id}.png`;
      const file = new File([blob], filename, { type: 'image/png' });

      // Prefer native Share sheet on supported phones (saves directly to Photos/Gallery)
      let shared = false;
      if (typeof navigator !== 'undefined' && typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] })) {
        try {
          await navigator.share({
            files: [file],
            title: `${siteName} Withdrawal Receipt`,
            text: `Receipt ${receiptCode(withdrawal)} — ${formatPKR(withdrawal.net_amount)}`,
          });
          shared = true;
        } catch (err: any) {
          if (err?.name === 'AbortError') {
            setSaveStatus('idle');
            return;
          }
        }
      }

      if (!shared) {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        window.setTimeout(() => URL.revokeObjectURL(url), 1500);
      }

      playReceiptChime();
      setSaveStatus('success');
      notify('Receipt saved to your device!', 'success');
      window.setTimeout(() => setSaveStatus('idle'), 950);
    } catch (err: any) {
      setSaveStatus('error');
      notify(err?.message || 'Failed to save receipt.', 'error');
      window.setTimeout(() => setSaveStatus('idle'), 500);
    }
  };

  if (typeof document === 'undefined') return null;

  return createPortal(
    <AnimatePresence>
      {withdrawal && (
        <div className="fixed inset-0 z-[160] flex items-center justify-center p-3 sm:p-5">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="absolute inset-0 bg-[#051B42]/70"
          />

          <motion.div
            initial={{ opacity: 0, scale: 0.88, y: 24 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.92, y: 16 }}
            transition={{ type: 'spring', stiffness: 360, damping: 28 }}
            className="relative z-10 max-h-[92vh] w-full max-w-md overflow-y-auto rounded-[2rem] bg-gradient-to-br from-[#00A859] via-[#1B6DE2] to-[#F0B323] p-[2px] shadow-2xl"
          >
            <div className="overflow-hidden rounded-[1.9rem] bg-white">
              {/* Header Band */}
              <div className="relative overflow-hidden bg-gradient-to-br from-[#062458] via-[#0B409C] to-[#007A43] px-5 pb-5 pt-4 text-center text-white">
                <div className="hoor-lattice pointer-events-none absolute inset-0 opacity-40" />
                <button
                  type="button"
                  data-no-morph="true"
                  onClick={onClose}
                  aria-label="Close"
                  className="absolute right-3 top-3 z-20 flex h-9 w-9 items-center justify-center rounded-xl bg-white/15 text-white backdrop-blur-md transition hover:bg-white/25"
                >
                  <X className="h-4 w-4" />
                </button>

                <div className="relative z-10 mx-auto mb-2.5 h-16 w-16 rounded-2xl bg-gradient-to-tr from-amber-300 via-yellow-200 to-emerald-300 p-0.5 shadow-xl">
                  <img
                    src={logoUrl}
                    alt={siteName}
                    referrerPolicy="no-referrer"
                    className="h-full w-full rounded-[0.88rem] bg-white object-cover"
                  />
                </div>
                <h2 className="relative z-10 text-xl font-extrabold tracking-tight text-white">
                  {siteName}
                </h2>
                <p className="relative z-10 mt-0.5 flex items-center justify-center gap-1.5 text-[11px] font-bold tracking-wider text-amber-200 uppercase">
                  <CrescentStarMark size={13} />
                  <span>Withdrawal Receipt</span>
                </p>
              </div>

              <div className="space-y-4 p-5">
                {/* Reference + Status */}
                <div className="flex items-center justify-between gap-2 rounded-2xl border border-[#0B409C]/12 bg-[#F5F9FF] px-3.5 py-2.5">
                  <div>
                    <p className="text-[10px] font-bold text-[#546E94]">Receipt No.</p>
                    <p className="font-mono text-sm font-extrabold text-[#0A1F44]">
                      {receiptCode(withdrawal)}
                    </p>
                  </div>
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-extrabold capitalize ${
                      withdrawal.status === 'approved'
                        ? 'bg-emerald-100 text-emerald-800'
                        : withdrawal.status === 'rejected'
                          ? 'bg-rose-100 text-rose-700'
                          : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {withdrawal.status === 'approved' ? (
                      <CheckCircle2 className="h-3.5 w-3.5" />
                    ) : withdrawal.status === 'rejected' ? (
                      <XCircle className="h-3.5 w-3.5" />
                    ) : (
                      <Clock className="h-3.5 w-3.5" />
                    )}
                    {withdrawal.status}
                  </span>
                </div>

                {/* Net Payout Highlight */}
                <div className="hoor-sheen relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#00A859] to-[#045F36] p-4 text-center text-white shadow-lg">
                  <div className="relative z-10">
                    <p className="text-[11px] font-bold text-emerald-100">Net Payout Amount</p>
                    <p className="tabular-nums mt-0.5 text-3xl font-extrabold tracking-tight text-white">
                      {formatPKR(withdrawal.net_amount)}
                    </p>
                  </div>
                </div>

                {/* Receipt Details */}
                <div className="space-y-2.5 rounded-2xl border border-[#0B409C]/10 bg-white p-3.5 text-xs">
                  <div className="flex items-center justify-between gap-2 border-b border-[#0B409C]/8 pb-2">
                    <span className="flex items-center gap-1.5 font-semibold text-[#546E94]">
                      <Icon3DWithdraw size={22} className="!rounded-md" />
                      Account Holder
                    </span>
                    <span className="text-right font-extrabold text-[#0A1F44]">
                      {withdrawal.account_title}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2 border-b border-[#0B409C]/8 pb-2">
                    <span className="flex items-center gap-1.5 font-semibold text-[#546E94]">
                      <Icon3DBank size={22} className="!rounded-md" />
                      Method
                    </span>
                    <span className="font-extrabold text-[#0B409C]">{withdrawal.method_name}</span>
                  </div>
                  <div className="flex items-center justify-between gap-2 border-b border-[#0B409C]/8 pb-2">
                    <span className="font-semibold text-[#546E94]">Account Number</span>
                    <span className="tabular-nums font-mono font-extrabold text-[#0A1F44]">
                      {withdrawal.account_number}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2 border-b border-[#0B409C]/8 pb-2">
                    <span className="font-semibold text-[#546E94]">Requested</span>
                    <span className="tabular-nums font-extrabold text-[#0A1F44]">
                      {formatPKR(withdrawal.requested_amount)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2 border-b border-[#0B409C]/8 pb-2">
                    <span className="font-semibold text-[#546E94]">
                      Tax ({withdrawal.tax_percent}%)
                    </span>
                    <span className="tabular-nums font-extrabold text-rose-600">
                      -{formatPKR(withdrawal.tax_amount)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-[#546E94]">Date &amp; Time</span>
                    <span className="text-right font-bold text-[#0A1F44]">
                      {formatDateTime(withdrawal.created_at)}
                    </span>
                  </div>
                  {withdrawal.admin_note && (
                    <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 font-semibold text-rose-700">
                      Note: {withdrawal.admin_note}
                    </div>
                  )}
                </div>

                {/* Verified seal */}
                <div className="flex items-center justify-center gap-1.5 border-t border-dashed border-amber-300 pt-3 text-[11px] font-bold text-emerald-700">
                  <ShieldCheck className="h-4 w-4" />
                  <span>Official Electronic Receipt · {siteName}</span>
                </div>

                {/* Save to Gallery Action */}
                <MorphButton
                  status={saveStatus}
                  variant="emerald"
                  onClick={() => void handleSaveToGallery()}
                  heightClass="h-[52px]"
                >
                  <Download className="h-4 w-4" />
                  <span>Save Receipt to Gallery</span>
                </MorphButton>
              </div>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
