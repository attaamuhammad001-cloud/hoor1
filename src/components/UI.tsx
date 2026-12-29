import { useEffect, useRef, useState } from 'react';
import type { ChangeEvent, ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Check, Copy, Upload, X, AlertCircle, CheckCircle2, Clock, XCircle } from 'lucide-react';
import { formatPKR, uploadImageToImgBB } from '../lib/api';

/** Smooth animated PKR number counter */
export function AnimatedPKR({ value, className = '' }: { value: number; className?: string }) {
  const [display, setDisplay] = useState(value);
  const prevRef = useRef(value);

  useEffect(() => {
    const start = prevRef.current;
    const end = Number(value || 0);
    if (start === end) return;
    const duration = 600;
    const t0 = performance.now();
    let raf = 0;

    const tick = (now: number) => {
      const p = Math.min(1, (now - t0) / duration);
      const eased = 1 - Math.pow(1 - p, 3);
      setDisplay(start + (end - start) * eased);
      if (p < 1) {
        raf = requestAnimationFrame(tick);
      } else {
        prevRef.current = end;
        setDisplay(end);
      }
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value]);

  return <span className={`tabular-nums ${className}`}>{formatPKR(display)}</span>;
}

/** One-click copy button with animated check confirmation */
export function CopyButton({
  value,
  label,
  className = '',
  compact = false,
}: {
  value: string | number | null | undefined;
  label?: string;
  className?: string;
  compact?: boolean;
}) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    if (value === null || value === undefined || value === '') return;
    const str = String(value);
    try {
      await navigator.clipboard.writeText(str);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = str;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        void handleCopy();
      }}
      title={copied ? 'Copied' : `Copy ${label || String(value ?? '').slice(0, 18)}`}
      className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border transition-all active:scale-95 ${
        copied
          ? 'border-emerald-500 bg-emerald-50 text-emerald-700'
          : 'border-[#0B409C]/20 bg-[#EDF4FC] text-[#0B409C] hover:border-emerald-500/50 hover:bg-emerald-50 hover:text-emerald-700'
      } ${compact ? 'px-2 py-1 text-[11px] font-semibold' : 'min-h-[38px] px-3.5 py-1.5 text-xs font-bold'} ${className}`}
    >
      {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
      <span>{copied ? 'Copied' : label || 'Copy'}</span>
    </button>
  );
}

/** Clean unboxed status label with explicit icon */
export function StatusIndicator({ status }: { status: string }) {
  const s = String(status || '').toLowerCase();
  if (s === 'approved' || s === 'completed' || s === 'active') {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-bold capitalize text-emerald-700">
        <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
        {s}
      </span>
    );
  }
  if (s === 'pending') {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-bold capitalize text-amber-600">
        <Clock className="h-3.5 w-3.5 shrink-0" />
        {s}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 text-xs font-bold capitalize text-rose-600">
      <XCircle className="h-3.5 w-3.5 shrink-0" />
      {s || 'inactive'}
    </span>
  );
}

/** Light shimmer loading skeleton */
export function LoadingSkeleton({ rows = 3 }: { rows?: number }) {
  return (
    <div className="space-y-3">
      {Array.from({ length: rows }).map((_, idx) => (
        <div key={idx} className="hoor-shimmer h-20 w-full rounded-2xl border border-[#0B409C]/10" />
      ))}
    </div>
  );
}

/**
 * Reusable Animated Modal / Bottom Sheet.
 * Fixed z-[100] + generous safe bottom padding so action buttons NEVER overlap the mobile bottom nav!
 */
export function ModalSheet({
  open,
  onClose,
  title,
  maxWidth = 'max-w-lg',
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  maxWidth?: string;
  children: ReactNode;
}) {
  if (typeof document === 'undefined') return null;

  return createPortal(
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-[150] flex items-end justify-center p-0 sm:items-center sm:p-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="absolute inset-0 bg-[#0A1F44]/64"
          />
          <motion.div
            initial={{ opacity: 0, y: 40, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 36, scale: 0.97 }}
            transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
            className={`relative z-10 flex max-h-[90dvh] w-full flex-col overflow-hidden rounded-t-3xl border border-[#0B409C]/15 bg-white shadow-[0_-10px_44px_rgba(10,31,68,0.28)] sm:rounded-3xl ${maxWidth}`}
          >
            <div className="flex shrink-0 items-center justify-between border-b border-[#0B409C]/10 bg-gradient-to-r from-[#f7fbff] to-[#f1faf6] px-5 py-4">
              <h3 className="truncate pr-4 text-lg font-extrabold text-[#0A1F44]">{title}</h3>
              <button
                type="button"
                data-no-morph="true"
                onClick={onClose}
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#0B409C]/15 bg-white text-[#0A1F44] transition hover:border-emerald-500 hover:bg-emerald-50"
                aria-label="Close"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="overflow-y-auto px-5 pb-[max(2rem,env(safe-area-inset-bottom))] pt-5 sm:pb-6">{children}</div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body,
  );
}

/** ImgBB Image Uploader (bright theme) */
export function ImgBBUploadInput({
  value,
  onChange,
  label = 'Upload Image',
  onNotify,
}: {
  value: string;
  onChange: (url: string) => void;
  label?: string;
  onNotify?: (msg: string, type?: 'success' | 'error') => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');

  const handleFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    setUploading(true);
    try {
      const url = await uploadImageToImgBB(file);
      onChange(url);
      onNotify?.('Image uploaded successfully!', 'success');
    } catch (err: any) {
      const msg = err?.message || 'Image upload failed.';
      setError(msg);
      onNotify?.(msg, 'error');
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  return (
    <div className="space-y-2.5">
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        onChange={handleFile}
        className="hidden"
      />
      <button
        type="button"
        disabled={uploading}
        onClick={() => inputRef.current?.click()}
        className="flex min-h-[112px] w-full flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-[#0B409C]/25 bg-[#F4F8FD] px-4 py-4 text-center transition hover:border-emerald-500 hover:bg-emerald-50/60 disabled:opacity-60"
      >
        {value ? (
          <div className="flex w-full items-center gap-3">
            <img
              src={value}
              alt="Uploaded preview"
              referrerPolicy="no-referrer"
              className="h-20 w-20 shrink-0 rounded-xl border border-[#0B409C]/15 object-cover shadow-sm"
            />
            <div className="min-w-0 flex-1 text-left">
              <p className="truncate text-sm font-bold text-emerald-700">Image uploaded</p>
              <p className="truncate text-xs text-[#4C6488]">Tap to choose a different image</p>
            </div>
            <Upload className="h-5 w-5 shrink-0 text-[#0B409C]" />
          </div>
        ) : (
          <>
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-emerald-500/30 bg-emerald-50 text-emerald-700">
              <Upload className={`h-5 w-5 ${uploading ? 'animate-bounce' : ''}`} />
            </div>
            <div>
              <p className="text-sm font-bold text-[#0A1F44]">
                {uploading ? 'Uploading to ImgBB…' : label}
              </p>
              <p className="text-xs text-[#546E94]">Tap to open gallery or select an image file (max 5 MB)</p>
            </div>
          </>
        )}
      </button>
      {error && (
        <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
          <span>{error}</span>
        </div>
      )}
    </div>
  );
}

export type ToastItem = { id: number; message: string; type: 'success' | 'error' };

export function ToastStack({ toasts, onDismiss }: { toasts: ToastItem[]; onDismiss: (id: number) => void }) {
  if (typeof document === 'undefined') return null;

  return createPortal(
    <div className="pointer-events-none fixed inset-x-0 top-4 z-[200] flex flex-col items-center gap-2 px-4 sm:items-end sm:px-6">
      <AnimatePresence>
        {toasts.map((t) => (
          <motion.div
            key={t.id}
            initial={{ opacity: 0, y: -16, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -12, scale: 0.95 }}
            className={`pointer-events-auto flex max-w-md items-center gap-2.5 rounded-2xl border px-4 py-3 text-sm font-semibold shadow-xl ${
              t.type === 'success'
                ? 'border-emerald-300 bg-white text-emerald-800'
                : 'border-rose-300 bg-white text-rose-700'
            }`}
          >
            {t.type === 'success' ? (
              <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />
            ) : (
              <AlertCircle className="h-5 w-5 shrink-0 text-rose-600" />
            )}
            <span className="flex-1">{t.message}</span>
            <button
              type="button"
              data-no-morph="true"
              onClick={() => onDismiss(t.id)}
              className="rounded-lg p-1 text-slate-400 hover:text-slate-700"
              aria-label="Dismiss notification"
            >
              <X className="h-4 w-4" />
            </button>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>,
    document.body,
  );
}
