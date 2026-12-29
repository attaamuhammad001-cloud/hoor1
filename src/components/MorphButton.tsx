import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Check } from 'lucide-react';

export type MorphButtonStatus = 'idle' | 'loading' | 'success' | 'error';

type MorphVariant = 'emerald' | 'royal' | 'gold' | 'ghost';

const VARIANT_CLASSES: Record<MorphVariant, string> = {
  emerald: 'hoor-btn-emerald hoor-sheen',
  royal: 'hoor-btn-royal hoor-sheen',
  gold: 'hoor-btn-gold hoor-sheen',
  ghost:
    'border border-[#0B409C]/15 bg-white text-[#0A1F44] shadow-sm hover:border-emerald-500/40 hover:bg-[#F5FAFF]',
};

/**
 * Interactive action button that squeezes into a spinning orb ("gol gol ghumey")
 * and morphs into an animated Verify Checkmark badge when the action completes.
 */
export function MorphButton({
  status = 'idle',
  variant = 'emerald',
  type = 'button',
  disabled = false,
  onClick,
  children,
  className = '',
  heightClass = 'h-[54px]',
}: {
  status?: MorphButtonStatus;
  variant?: MorphVariant;
  type?: 'button' | 'submit' | 'reset';
  disabled?: boolean;
  onClick?: () => void;
  children: ReactNode;
  className?: string;
  heightClass?: string;
}) {
  const isOrb = status === 'loading' || status === 'success';
  const isSuccess = status === 'success';

  const orbSize = 54;

  return (
    <div className={`flex w-full justify-center ${className}`}>
      <motion.button
        type={type}
        disabled={disabled || isOrb}
        onClick={onClick}
        data-no-morph="true"
        initial={false}
        animate={
          status === 'error'
            ? {
                width: '100%',
                borderRadius: 18,
                x: [0, -7, 7, -5, 5, 0],
              }
            : isOrb
              ? {
                  width: orbSize,
                  borderRadius: 999,
                  x: 0,
                  scale: isSuccess ? [0.92, 1.12, 1] : 1,
                }
              : {
                  width: '100%',
                  borderRadius: 18,
                  x: 0,
                  scale: 1,
                }
        }
        transition={
          status === 'error'
            ? { duration: 0.36, ease: 'easeOut' }
            : isSuccess
              ? { type: 'spring', stiffness: 420, damping: 22 }
              : { type: 'spring', stiffness: 360, damping: 28 }
        }
        whileTap={!disabled && !isOrb ? { scale: 0.96 } : undefined}
        className={`relative flex ${heightClass} shrink-0 items-center justify-center overflow-hidden text-[15px] font-extrabold tracking-tight disabled:cursor-not-allowed ${
          isSuccess
            ? '!bg-gradient-to-br from-[#00C86B] via-[#00A859] to-[#027A44] text-white shadow-[0_12px_28px_-6px_rgba(0,168,89,0.7),0_0_0_4px_rgba(0,200,107,0.28)]'
            : status === 'loading'
              ? '!bg-gradient-to-br from-[#0B409C] via-[#0B66B8] to-[#00A859] text-white shadow-[0_12px_30px_-6px_rgba(11,64,156,0.65),0_0_0_4px_rgba(240,179,35,0.26)]'
              : `${VARIANT_CLASSES[variant]} ${disabled ? 'opacity-55' : ''}`
        }`}
      >
        <AnimatePresence mode="wait" initial={false}>
          {status === 'loading' ? (
            <motion.span
              key="loading"
              initial={{ opacity: 0, scale: 0.4, rotate: -90 }}
              animate={{ opacity: 1, scale: 1, rotate: 0 }}
              exit={{ opacity: 0, scale: 0.4, rotate: 90 }}
              transition={{ duration: 0.16 }}
              className="relative flex h-9 w-9 items-center justify-center"
              aria-label="Processing"
            >
              <span className="hoor-orb-ring absolute inset-0 rounded-full" />
              <span className="hoor-orb-ring-inner absolute inset-1.5 rounded-full" />
              <span className="h-2.5 w-2.5 rounded-full bg-amber-300 shadow-[0_0_10px_rgba(255,227,116,0.9)]" />
            </motion.span>
          ) : status === 'success' ? (
            <motion.span
              key="success"
              initial={{ opacity: 0, scale: 0.3, rotate: -45 }}
              animate={{ opacity: 1, scale: 1, rotate: 0 }}
              exit={{ opacity: 0, scale: 0.5 }}
              transition={{ type: 'spring', stiffness: 460, damping: 20 }}
              className="relative flex h-10 w-10 items-center justify-center"
              aria-label="Verified"
            >
              <motion.span
                initial={{ scale: 0.6, opacity: 0.8 }}
                animate={{ scale: 1.9, opacity: 0 }}
                transition={{ duration: 0.55, ease: 'easeOut' }}
                className="pointer-events-none absolute inset-0 rounded-full border-2 border-white"
              />
              <Check className="h-7 w-7 stroke-[3.4] text-white drop-shadow" />
            </motion.span>
          ) : (
            <motion.span
              key="idle"
              initial={{ opacity: 0, scale: 0.88 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.72 }}
              transition={{ duration: 0.15 }}
              className="flex w-full items-center justify-center gap-2 whitespace-nowrap px-5"
            >
              {children}
            </motion.span>
          )}
        </AnimatePresence>
      </motion.button>
    </div>
  );
}

/**
 * Global button press morph engine.
 * Works purely via CSS data-attributes & pseudo-elements so React DOM reconciliation is never touched.
 * Every eligible button squeezes smoothly into a spinning circular orb and flashes a green Verify Checkmark.
 */
export function useGlobalButtonMorph() {
  useEffect(() => {
    const timers = new WeakMap<HTMLElement, number[]>();

    const clearTimers = (el: HTMLElement) => {
      const list = timers.get(el);
      if (list) {
        list.forEach((id) => window.clearTimeout(id));
        timers.delete(el);
      }
    };

    const handleClick = (ev: MouseEvent) => {
      const target = ev.target as HTMLElement | null;
      if (!target) return;
      const btn = target.closest('button') as HTMLButtonElement | null;
      if (!btn || btn.disabled) return;
      if (btn.getAttribute('data-no-morph') === 'true') return;
      if (btn.closest('[data-no-morph="true"]')) return;
      // Skip only explicit opt-outs (mobile nav tabs, password eyes, modal close icons)
      const rect = btn.getBoundingClientRect();
      if (rect.width < 42 || rect.height < 28) return;

      const aria = (btn.getAttribute('aria-label') || '').toLowerCase();
      if (aria.includes('hide password') || aria.includes('show password') || aria === 'close' || aria.includes('close ')) {
        return;
      }

      clearTimers(btn);
      btn.setAttribute('data-hoor-morph', 'spin');

      const t1 = window.setTimeout(() => {
        if (!btn.isConnected) return;
        btn.setAttribute('data-hoor-morph', 'done');
      }, 360);

      const t2 = window.setTimeout(() => {
        if (!btn.isConnected) return;
        btn.removeAttribute('data-hoor-morph');
      }, 860);

      timers.set(btn, [t1, t2]);
    };

    document.addEventListener('click', handleClick, true);
    return () => {
      document.removeEventListener('click', handleClick, true);
    };
  }, []);
}

/** Tiny hook for running quick step transitions with visible orb spin -> verify check */
export function useMorphAction() {
  const [status, setStatus] = useState<MorphButtonStatus>('idle');

  const run = async (fn: () => Promise<boolean | void> | boolean | void, spinMs = 380, doneMs = 420) => {
    if (status === 'loading' || status === 'success') return false;
    setStatus('loading');
    const started = Date.now();
    try {
      const ok = await fn();
      if (ok === false) {
        setStatus('error');
        window.setTimeout(() => setStatus('idle'), 450);
        return false;
      }
      const elapsed = Date.now() - started;
      if (elapsed < spinMs) {
        await new Promise((r) => window.setTimeout(r, spinMs - elapsed));
      }
      setStatus('success');
      await new Promise((r) => window.setTimeout(r, doneMs));
      setStatus('idle');
      return true;
    } catch {
      setStatus('error');
      window.setTimeout(() => setStatus('idle'), 450);
      return false;
    }
  };

  return { status, setStatus, run };
}
