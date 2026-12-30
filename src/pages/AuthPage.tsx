import { useEffect, useMemo, useRef, useState } from 'react';
import type { FormEvent, ReactNode } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Ban,
  Check,
  CheckCircle2,
  Eye,
  EyeOff,
  Phone,
  ShieldCheck,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  api,
  HOOR_LOGO_PATH,
  setAuthToken,
} from '../lib/api';
import type { ApiError } from '../lib/api';
import type { PublicSettings, User } from '../types';
import {
  CrescentStarMark,
  Icon3DBank,
  Icon3DCrown,
  Icon3DDeposit,
  Icon3DHome,
  Icon3DPlans,
  Icon3DPromo,
  Icon3DRefer,
  Icon3DShield,
  Icon3DTrophy,
  Icon3DWithdraw,
} from '../components/Icons3D';
import { MorphButton } from '../components/MorphButton';
import type { MorphButtonStatus } from '../components/MorphButton';
import { PakAnimatedBackground } from '../components/PakAnimatedBackground';

const REF_STORAGE_KEY = 'hoor_silent_ref_code';
const LOGIN_VOICE_URL =
  '/assets/aistudio/ElevenLabs_2026-12-30T08_04_15_Roger_-_Laid-Back__Casual__Resonant_pre_s50_sim75_v4_47c512a6.mp3';
const REGISTER_VOICE_URL =
  '/assets/aistudio/ElevenLabs_2026-12-30T08_01_49_Roger_-_Laid-Back__Casual__Resonant_pre_s50_sim75_v4_33ecbd9a.mp3';

function getPasswordStrength(pw: string): { score: number; label: string; color: string; bar: string } {
  if (!pw) return { score: 0, label: '', color: 'text-[#6A82A6]', bar: 'bg-[#DCE8F6]' };
  let score = 0;
  if (pw.length >= 6) score += 1;
  if (pw.length >= 8) score += 1;
  if (/[A-Z]/.test(pw) || /[0-9]/.test(pw)) score += 1;
  if (/[^A-Za-z0-9]/.test(pw)) score += 1;
  if (score <= 1) return { score: 1, label: 'Weak', color: 'text-rose-600', bar: 'bg-rose-500' };
  if (score === 2) return { score: 2, label: 'Fair', color: 'text-amber-600', bar: 'bg-amber-500' };
  if (score === 3) return { score: 3, label: 'Good', color: 'text-sky-700', bar: 'bg-sky-600' };
  return { score: 4, label: 'Strong', color: 'text-emerald-700', bar: 'bg-emerald-600' };
}

type StepDef = {
  id: number;
  label: string;
  title: string;
  subtitle: string;
  icon: ReactNode;
};

export function AuthPage({
  settings,
  onSuccess,
  notify,
  initialBannedMessage,
  onClearBannedMessage,
}: {
  settings: PublicSettings;
  onSuccess: (user: User) => void;
  notify: (msg: string, type?: 'success' | 'error') => void;
  initialBannedMessage?: string;
  onClearBannedMessage?: () => void;
}) {
  // Capture ?ref= silently into state + sessionStorage — NEVER display a referral field on UI!
  const [silentRefCode, setSilentRefCode] = useState<string>(() => {
    try {
      const fromUrl = new URLSearchParams(window.location.search).get('ref');
      if (fromUrl && fromUrl.trim()) {
        const clean = fromUrl.trim().toUpperCase();
        sessionStorage.setItem(REF_STORAGE_KEY, clean);
        return clean;
      }
      return sessionStorage.getItem(REF_STORAGE_KEY) || '';
    } catch {
      return '';
    }
  });

  const [mode, setMode] = useState<'login' | 'register'>(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('ref') ? 'register' : 'login';
  });
  const [step, setStep] = useState<number>(1);
  const [direction, setDirection] = useState<number>(1);

  const [fullName, setFullName] = useState('');
  const [mobile, setMobile] = useState('');
  const [password, setPassword] = useState('');

  const [showPass, setShowPass] = useState(false);
  const [btnStatus, setBtnStatus] = useState<MorphButtonStatus>('idle');
  const [error, setError] = useState('');
  const [bannedModalMsg, setBannedModalMsg] = useState<string>(initialBannedMessage || '');
  const [voiceMuted, setVoiceMuted] = useState(false);
  const voiceAudioRef = useRef<HTMLAudioElement | null>(null);
  const voiceMutedRef = useRef(voiceMuted);
  voiceMutedRef.current = voiceMuted;
  const modeRef = useRef(mode);
  modeRef.current = mode;

  useEffect(() => {
    if (initialBannedMessage) {
      setBannedModalMsg(initialBannedMessage);
    }
  }, [initialBannedMessage]);

  useEffect(() => {
    try {
      const ref = new URLSearchParams(window.location.search).get('ref');
      if (ref && ref.trim()) {
        const clean = ref.trim().toUpperCase();
        setSilentRefCode(clean);
        sessionStorage.setItem(REF_STORAGE_KEY, clean);
        setMode('register');
        setStep(1);
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  // Play real Urdu MP3 voice guide matching current mode (Login vs Sign Up)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const targetSrc = mode === 'register' ? REGISTER_VOICE_URL : LOGIN_VOICE_URL;

    if (!voiceAudioRef.current) {
      voiceAudioRef.current = new Audio();
      voiceAudioRef.current.preload = 'auto';
    }
    const audio = voiceAudioRef.current;
    audio.pause();
    audio.currentTime = 0;

    if (voiceMuted) {
      return;
    }

    audio.src = targetSrc;
    let gestureRetryAttached = false;

    const removeGestureListeners = () => {
      if (!gestureRetryAttached) return;
      gestureRetryAttached = false;
      window.removeEventListener('pointerdown', retryPlayOnGesture);
      window.removeEventListener('keydown', retryPlayOnGesture);
    };

    const retryPlayOnGesture = () => {
      removeGestureListeners();
      if (voiceMutedRef.current || !voiceAudioRef.current) return;
      const desired = modeRef.current === 'register' ? REGISTER_VOICE_URL : LOGIN_VOICE_URL;
      if (voiceAudioRef.current.src.indexOf(desired) === -1) {
        voiceAudioRef.current.src = desired;
      }
      voiceAudioRef.current.currentTime = 0;
      void voiceAudioRef.current.play().catch(() => {});
    };

    const playPromise = audio.play();
    if (playPromise && typeof playPromise.catch === 'function') {
      playPromise.catch(() => {
        gestureRetryAttached = true;
        window.addEventListener('pointerdown', retryPlayOnGesture, { once: true });
        window.addEventListener('keydown', retryPlayOnGesture, { once: true });
      });
    }

    return () => {
      removeGestureListeners();
      audio.pause();
    };
  }, [mode, voiceMuted]);

  useEffect(() => {
    return () => {
      if (voiceAudioRef.current) {
        voiceAudioRef.current.pause();
        voiceAudioRef.current.src = '';
        voiceAudioRef.current = null;
      }
    };
  }, []);

  const strength = useMemo(() => getPasswordStrength(password), [password]);
  const mobileValid = mobile.replace(/\D/g, '').length >= 10;

  const loginSteps: StepDef[] = [
    {
      id: 1,
      label: 'Mobile',
      title: 'Verify Your Number',
      subtitle: 'Enter your registered Pakistani mobile number to continue.',
      icon: <Icon3DBank size={50} className="shadow-md" />,
    },
    {
      id: 2,
      label: 'Password',
      title: 'Enter Your Password',
      subtitle: 'Unlock your PKR wallets, active plans, and team dashboard.',
      icon: <Icon3DShield size={50} className="shadow-md" />,
    },
  ];

  // STRICT: Sign Up = 2 Steps ONLY (Name & Mobile -> Password once -> Create Account). No Confirm Password, No Referral field!
  const registerSteps: StepDef[] = [
    {
      id: 1,
      label: 'Details',
      title: 'Your Name & Number',
      subtitle: 'Enter your full name and mobile number to begin.',
      icon: <Icon3DRefer size={50} className="shadow-md" />,
    },
    {
      id: 2,
      label: 'Password',
      title: 'Set Your Password',
      subtitle: 'Enter a password once and create your account instantly.',
      icon: <Icon3DShield size={50} className="shadow-md" />,
    },
  ];

  const steps = mode === 'login' ? loginSteps : registerSteps;
  const totalSteps = steps.length;
  const activeStepDef = steps[step - 1] || steps[0];

  const triggerError = (msg: string) => {
    setError(msg);
    setBtnStatus('error');
    window.setTimeout(() => setBtnStatus('idle'), 460);
  };

  const switchMode = (next: 'login' | 'register') => {
    if (next === mode || btnStatus === 'loading' || btnStatus === 'success') return;
    setDirection(next === 'register' ? 1 : -1);
    setMode(next);
    setStep(1);
    setError('');
    setBtnStatus('idle');
  };

  const goBack = () => {
    if (step <= 1 || btnStatus === 'loading' || btnStatus === 'success') return;
    setDirection(-1);
    setError('');
    setStep(1);
  };

  const advanceStepWithMorph = async () => {
    setError('');
    setBtnStatus('loading');
    await new Promise((r) => window.setTimeout(r, 360));
    setBtnStatus('success');
    await new Promise((r) => window.setTimeout(r, 400));
    setDirection(1);
    setStep(2);
    setBtnStatus('idle');
  };

  const closeBannedModal = () => {
    setBannedModalMsg('');
    onClearBannedMessage?.();
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (btnStatus === 'loading' || btnStatus === 'success') return;
    setError('');

    // --- LOGIN 2-STEP FLOW ---
    if (mode === 'login') {
      if (step === 1) {
        if (!mobileValid) {
          triggerError('Please enter a valid mobile number (at least 10 digits).');
          return;
        }
        await advanceStepWithMorph();
        return;
      }

      if (!password.trim()) {
        triggerError('Please enter your account password.');
        return;
      }

      setBtnStatus('loading');
      const started = Date.now();
      try {
        const res = await api<{ user: User; token: string }>('/api/auth/login', {
          method: 'POST',
          body: JSON.stringify({
            mobile: mobile.trim(),
            password,
          }),
        });
        const elapsed = Date.now() - started;
        if (elapsed < 400) await new Promise((r) => window.setTimeout(r, 400 - elapsed));
        setBtnStatus('success');
        await new Promise((r) => window.setTimeout(r, 560));
        setAuthToken(res.token);
        notify(`Welcome back, ${res.user.full_name}!`, 'success');
        onSuccess(res.user);
      } catch (err) {
        const apiErr = err as ApiError;
        const msg = apiErr?.message || 'Invalid mobile number or password.';
        if (apiErr?.banned) {
          setBtnStatus('idle');
          setBannedModalMsg(msg);
        } else {
          triggerError(msg);
        }
      }
      return;
    }

    // --- REGISTER 2-STEP FLOW (NO Confirm Password, NO visible Referral Code field) ---
    if (step === 1) {
      if (fullName.trim().length < 2) {
        triggerError('Please enter your full name (at least 2 characters).');
        return;
      }
      if (!mobileValid) {
        triggerError('Please enter a valid mobile number (at least 10 digits).');
        return;
      }
      await advanceStepWithMorph();
      return;
    }

    if (password.length < 6) {
      triggerError('Password must be at least 6 characters long.');
      return;
    }

    setBtnStatus('loading');
    const started = Date.now();
    try {
      const res = await api<{ user: User; token: string }>('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify({
          full_name: fullName.trim(),
          mobile: mobile.trim(),
          password,
          refer_code: silentRefCode || undefined,
        }),
      });
      const elapsed = Date.now() - started;
      if (elapsed < 400) await new Promise((r) => window.setTimeout(r, 400 - elapsed));
      try {
        sessionStorage.removeItem(REF_STORAGE_KEY);
      } catch {
        // ignore
      }
      setBtnStatus('success');
      await new Promise((r) => window.setTimeout(r, 560));
      setAuthToken(res.token);
      notify(
        res.user.role === 'admin'
          ? 'Welcome! Your first account has been created with Admin access.'
          : `Welcome to ${settings.site_name}, ${res.user.full_name}!`,
        'success',
      );
      onSuccess(res.user);
    } catch (err) {
      const apiErr = err as ApiError;
      triggerError(apiErr?.message || 'Registration failed.');
    }
  };

  const logoSrc = settings.site_logo_url || HOOR_LOGO_PATH;
  const progressPct = step === 1 ? 0 : 100;

  return (
    <div className="relative flex min-h-screen w-full flex-col overflow-x-hidden">
      {/* Global Animated Pakistani Daylight Background */}
      <PakAnimatedBackground />

      {/* Top Heritage Accent Stripe */}
      <div className="hoor-heritage-bar relative z-10 h-1.5 w-full shrink-0" />

      {/* Crisp Top Brand Bar */}
      <header className="relative z-10 mx-auto flex w-full max-w-6xl items-center justify-between gap-4 px-4 py-3.5 sm:px-8 sm:py-4">
        <div className="flex shrink-0 items-center gap-2.5">
          <div className="relative">
            <div className="absolute -inset-0.5 rounded-xl bg-gradient-to-tr from-emerald-500 via-amber-400 to-sky-500 opacity-85" />
            <img
              src={logoSrc}
              alt={settings.site_name}
              referrerPolicy="no-referrer"
              className="relative h-10 w-10 rounded-xl border border-amber-200 bg-white object-cover shadow-md"
            />
          </div>
          <span className="hoor-brand-text block whitespace-nowrap text-lg font-extrabold tracking-tight sm:text-xl">
            {settings.site_name}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            data-no-morph="true"
            onClick={() => {
              if (voiceMuted) {
                setVoiceMuted(false);
              } else {
                setVoiceMuted(true);
              }
            }}
            aria-label={voiceMuted ? 'Unmute voice guide' : 'Mute voice guide'}
            className="inline-flex min-h-[42px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-2xl border border-[#0B409C]/15 bg-white/95 px-3 text-xs font-extrabold text-[#0A1F44] shadow-[0_8px_20px_-10px_rgba(10,31,68,0.22)] transition hover:border-emerald-500/50"
          >
            {voiceMuted ? (
              <VolumeX className="h-4 w-4 text-rose-600" />
            ) : (
              <Volume2 className="h-4 w-4 text-emerald-600" />
            )}
            <span className="hidden sm:inline">{voiceMuted ? 'Muted' : 'Voice'}</span>
          </button>

          <button
            type="button"
            onClick={() => switchMode(mode === 'login' ? 'register' : 'login')}
            className="inline-flex min-h-[42px] shrink-0 items-center gap-2 whitespace-nowrap rounded-2xl border border-[#0B409C]/15 bg-white/95 px-4 text-xs font-extrabold text-[#0A1F44] shadow-[0_8px_20px_-10px_rgba(10,31,68,0.22)] transition hover:border-emerald-500/50 hover:text-emerald-700 sm:text-sm"
          >
            <CrescentStarMark size={16} />
            <span>{mode === 'login' ? 'Register' : 'Sign In'}</span>
          </button>
        </div>
      </header>

      {/* Main Centered Experience */}
      <main className="relative z-10 mx-auto flex w-full max-w-5xl flex-1 flex-col items-center justify-center px-3.5 pb-10 pt-1 sm:px-6 sm:pb-12">
        {/* Hero Brand Crest with Orbiting 3D NFT Icons */}
        <motion.div
          initial={{ opacity: 0, y: -12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
          className="relative mb-5 flex flex-col items-center text-center sm:mb-6"
        >
          <div className="relative mb-3 flex items-center justify-center gap-3 sm:gap-5">
            <motion.div
              animate={{ y: [0, -5, 0] }}
              transition={{ duration: 3.4, repeat: Infinity, ease: 'easeInOut' }}
              className="hidden sm:block"
            >
              <Icon3DDeposit size={46} className="-rotate-6 border-2 border-white shadow-xl" />
            </motion.div>

            <div className="hoor-float relative">
              <div
                aria-hidden="true"
                className="absolute -inset-2 rounded-[1.9rem] bg-gradient-to-tr from-emerald-500/50 via-amber-300/60 to-sky-500/50 blur-lg"
              />
              <div className="relative rounded-[1.6rem] bg-gradient-to-br from-emerald-500 via-amber-300 to-[#0B409C] p-[3px] shadow-[0_20px_44px_-14px_rgba(10,31,68,0.34)]">
                <img
                  src={logoSrc}
                  alt={settings.site_name}
                  referrerPolicy="no-referrer"
                  className="h-[72px] w-[72px] rounded-[1.4rem] bg-white object-cover sm:h-20 sm:w-20"
                />
              </div>
            </div>

            <motion.div
              animate={{ y: [0, -6, 0] }}
              transition={{ duration: 3.8, repeat: Infinity, ease: 'easeInOut', delay: 0.4 }}
              className="hidden sm:block"
            >
              <Icon3DPlans size={46} className="rotate-6 border-2 border-white shadow-xl" />
            </motion.div>
          </div>

          <h1 className="text-2xl font-extrabold tracking-tight text-[#0A1F44] sm:text-4xl">
            <span className="hoor-brand-text">{settings.site_name}</span>{' '}
            <span>{mode === 'login' ? 'Member Access' : 'Create Account'}</span>
          </h1>
          <p className="mt-1 flex items-center justify-center gap-1.5 text-xs font-semibold text-[#3C5882] sm:text-sm">
            <CrescentStarMark size={15} />
            <span>Pakistan PKR Platform · Instant Plans · 3-Level Team</span>
          </p>
        </motion.div>

        {/* Rich 2-Step Pakistani NFT Form Vault */}
        <motion.section
          initial={{ opacity: 0, y: 18, scale: 0.985 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
          className="relative w-full max-w-[490px] overflow-hidden rounded-[2.15rem] bg-gradient-to-br from-[#00A859] via-[#1B6DE2] to-[#F0B323] p-[2px] shadow-[0_32px_80px_-28px_rgba(10,31,68,0.34)]"
        >
          <div className="relative overflow-hidden rounded-[2rem] bg-white/98">
            {/* Vibrant Top Royal-Emerald Header Ribbon */}
            <div className="relative overflow-hidden bg-gradient-to-br from-[#062458] via-[#0B409C] to-[#007A43] px-5 pb-5 pt-4 text-white sm:px-7">
              <div className="hoor-lattice pointer-events-none absolute inset-0 opacity-35" />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -right-10 -top-10 h-40 w-40 rounded-full bg-[radial-gradient(circle,rgba(252,211,77,0.28)_0%,rgba(252,211,77,0)_70%)]"
              />

              {/* Mode Switcher with 3D Icons */}
              <div className="relative z-10 grid grid-cols-2 gap-2 rounded-2xl border border-white/20 bg-white/12 p-1.5">
                {(['login', 'register'] as const).map((item) => {
                  const active = mode === item;
                  return (
                    <button
                      key={item}
                      type="button"
                      data-no-morph="true"
                      onClick={() => switchMode(item)}
                      className={`relative z-10 flex min-h-[44px] items-center justify-center gap-2 rounded-xl text-xs font-extrabold tracking-tight transition-colors whitespace-nowrap sm:text-sm ${
                        active ? 'text-[#0A1F44]' : 'text-white/90 hover:text-white'
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="authVaultModeSwitch"
                          transition={{ type: 'spring', stiffness: 450, damping: 32 }}
                          className="absolute inset-0 -z-10 rounded-xl bg-gradient-to-r from-white via-[#F7FBFF] to-[#FFF6D6] shadow-[0_6px_16px_-6px_rgba(0,0,0,0.3)]"
                        />
                      )}
                      {item === 'login' ? (
                        <Icon3DShield size={24} className="rounded-lg !border-white/70" />
                      ) : (
                        <Icon3DCrown size={24} className="rounded-lg !border-amber-200/80" />
                      )}
                      <span>{item === 'login' ? 'Sign In' : 'Sign Up'}</span>
                    </button>
                  );
                })}
              </div>

              {/* Active Step Banner with Dynamic 3D NFT Icon */}
              <div className="relative z-10 mt-4 flex items-center gap-3.5">
                <AnimatePresence mode="wait">
                  <motion.div
                    key={`${mode}-${step}-icon`}
                    initial={{ scale: 0.7, rotate: -10, opacity: 0 }}
                    animate={{ scale: 1, rotate: 0, opacity: 1 }}
                    exit={{ scale: 0.7, rotate: 10, opacity: 0 }}
                    transition={{ type: 'spring', stiffness: 400, damping: 24 }}
                    className="shrink-0 rounded-2xl ring-2 ring-amber-300/80 ring-offset-2 ring-offset-[#083276]"
                  >
                    {activeStepDef.icon}
                  </motion.div>
                </AnimatePresence>

                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 text-[11px] font-bold text-amber-200">
                    <span>
                      Step {step} of {totalSteps}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="text-emerald-300">{activeStepDef.label}</span>
                  </div>
                  <h2 className="truncate text-lg font-extrabold tracking-tight text-white sm:text-xl">
                    {activeStepDef.title}
                  </h2>
                  <p className="mt-0.5 text-xs leading-snug text-sky-100/90">
                    {activeStepDef.subtitle}
                  </p>
                </div>
              </div>

              {/* Interactive 2-Step Progress Tracker */}
              <div className="relative z-10 mt-5 px-4">
                <div className="relative flex items-center justify-between">
                  <div
                    aria-hidden="true"
                    className="absolute left-6 right-6 top-1/2 h-1 -translate-y-1/2 rounded-full bg-white/20"
                  />
                  <motion.div
                    aria-hidden="true"
                    initial={false}
                    animate={{ width: progressPct === 100 ? 'calc(100% - 48px)' : '0%' }}
                    transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
                    className="absolute left-6 top-1/2 h-1 -translate-y-1/2 rounded-full bg-gradient-to-r from-[#4ADE80] via-[#FFE374] to-[#FFFFFF]"
                  />

                  {steps.map((s) => {
                    const completed = step > s.id;
                    const current = step === s.id;
                    return (
                      <button
                        key={s.id}
                        type="button"
                        data-no-morph="true"
                        disabled={!completed}
                        onClick={() => completed && goBack()}
                        className={`relative z-10 flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-extrabold transition ${
                          completed
                            ? 'cursor-pointer bg-emerald-400 text-[#05291A] shadow-md hover:bg-emerald-300'
                            : current
                              ? 'bg-gradient-to-r from-amber-300 to-yellow-200 text-[#0A1F44] shadow-[0_0_16px_rgba(255,227,116,0.65)]'
                              : 'cursor-default bg-white/15 text-sky-100/80'
                        }`}
                      >
                        {completed ? (
                          <Check className="h-3.5 w-3.5 stroke-[3]" />
                        ) : (
                          <span className="tabular-nums">{s.id}</span>
                        )}
                        <span>{s.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* White Elevated Step Form Body */}
            <div className="px-5 pb-6 pt-5 sm:px-7 sm:pb-7 sm:pt-6">
              {!settings.has_users && mode === 'register' && step === 1 && (
                <div className="mb-4 flex items-start gap-2.5 rounded-2xl border border-amber-300 bg-amber-50 px-3.5 py-3 text-xs font-semibold text-amber-900">
                  <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                  <span>
                    First-time setup: the first registered account on {settings.site_name} automatically becomes Administrator.
                  </span>
                </div>
              )}

              <form onSubmit={handleSubmit} noValidate>
                <AnimatePresence mode="wait" custom={direction}>
                  <motion.div
                    key={`${mode}-step-${step}`}
                    custom={direction}
                    initial={{ opacity: 0, x: direction > 0 ? 28 : -28 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: direction > 0 ? -24 : 24 }}
                    transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                    className="space-y-4"
                  >
                    {/* ================= LOGIN STEP 1 ================= */}
                    {mode === 'login' && step === 1 && (
                      <>
                        <div className="space-y-1.5">
                          <label
                            htmlFor="auth-mobile"
                            className="flex items-center justify-between text-xs font-extrabold text-[#0A1F44]"
                          >
                            <span>Mobile Number</span>
                            {mobile.length > 0 && mobileValid && (
                              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700">
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                Valid number
                              </span>
                            )}
                          </label>
                          <div className="group flex h-[58px] items-center gap-2.5 rounded-2xl border-2 border-[#DCE8F6] bg-gradient-to-r from-[#F6FAFF] to-white px-2 transition-all focus-within:border-[#00A859] focus-within:bg-white focus-within:shadow-[0_0_0_4px_rgba(0,168,89,0.14)]">
                            <Icon3DBank size={38} className="rounded-xl" />
                            <div className="flex items-center border-r border-[#D5E3F3] pr-2.5">
                              <CrescentStarMark size={16} />
                              <span className="ml-1 text-xs font-extrabold text-[#0A1F44]">PK</span>
                            </div>
                            <input
                              id="auth-mobile"
                              type="tel"
                              required
                              inputMode="tel"
                              autoComplete="tel"
                              value={mobile}
                              onChange={(e) => setMobile(e.target.value)}
                              placeholder="03001234567"
                              className="tabular-nums h-full w-full bg-transparent pr-2 text-[15px] font-bold tracking-wide text-[#0A1F44] placeholder:font-normal placeholder:tracking-normal placeholder:text-[#869CBB] focus:outline-none"
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-2.5 pt-1">
                          <div className="flex items-center gap-2.5 rounded-2xl border border-emerald-200/80 bg-emerald-50/75 p-2.5">
                            <Icon3DDeposit size={32} className="rounded-xl" />
                            <div className="min-w-0 leading-tight">
                              <p className="text-[11px] font-extrabold text-[#0A1F44]">PKR Wallets</p>
                              <p className="text-[10px] font-medium text-emerald-800">Deposit &amp; Payout</p>
                            </div>
                          </div>
                          <div className="flex items-center gap-2.5 rounded-2xl border border-amber-200/90 bg-amber-50/75 p-2.5">
                            <Icon3DWithdraw size={32} className="rounded-xl" />
                            <div className="min-w-0 leading-tight">
                              <p className="text-[11px] font-extrabold text-[#0A1F44]">Fast Payout</p>
                              <p className="text-[10px] font-medium text-amber-800">With Receipt</p>
                            </div>
                          </div>
                        </div>
                      </>
                    )}

                    {/* ================= LOGIN STEP 2 ================= */}
                    {mode === 'login' && step === 2 && (
                      <>
                        <div className="flex items-center justify-between gap-3 rounded-2xl border border-[#0B409C]/15 bg-gradient-to-r from-[#EEF5FE] via-white to-emerald-50/80 p-3">
                          <div className="flex min-w-0 items-center gap-3">
                            <Icon3DHome size={38} className="rounded-xl" />
                            <div className="min-w-0">
                              <p className="text-[11px] font-semibold text-[#546E94]">Signing in as</p>
                              <p className="tabular-nums truncate text-sm font-extrabold text-[#0A1F44]">
                                {mobile}
                              </p>
                            </div>
                          </div>
                          <button
                            type="button"
                            data-no-morph="true"
                            onClick={goBack}
                            className="shrink-0 rounded-xl border border-[#0B409C]/15 bg-white px-3 py-1.5 text-xs font-extrabold text-[#0B409C] transition hover:bg-[#EAF2FE]"
                          >
                            Change
                          </button>
                        </div>

                        <div className="space-y-1.5">
                          <label htmlFor="auth-pass" className="block text-xs font-extrabold text-[#0A1F44]">
                            Account Password
                          </label>
                          <div className="group flex h-[58px] items-center gap-2.5 rounded-2xl border-2 border-[#DCE8F6] bg-gradient-to-r from-[#F6FAFF] to-white px-2 transition-all focus-within:border-amber-500 focus-within:bg-white focus-within:shadow-[0_0_0_4px_rgba(240,179,35,0.18)]">
                            <Icon3DShield size={38} className="rounded-xl" />
                            <input
                              id="auth-pass"
                              type={showPass ? 'text' : 'password'}
                              required
                              autoComplete="current-password"
                              autoFocus
                              value={password}
                              onChange={(e) => setPassword(e.target.value)}
                              placeholder="Enter your password"
                              className="h-full w-full bg-transparent text-sm font-bold text-[#0A1F44] placeholder:font-normal placeholder:text-[#869CBB] focus:outline-none"
                            />
                            <button
                              type="button"
                              data-no-morph="true"
                              onClick={() => setShowPass((v) => !v)}
                              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-[#546E94] transition hover:bg-[#EAF1FA] hover:text-[#0A1F44]"
                              aria-label={showPass ? 'Hide password' : 'Show password'}
                            >
                              {showPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                            </button>
                          </div>
                        </div>
                      </>
                    )}

                    {/* ================= REGISTER STEP 1: Name & Mobile ONLY ================= */}
                    {mode === 'register' && step === 1 && (
                      <>
                        <div className="space-y-1.5">
                          <label htmlFor="auth-name" className="block text-xs font-extrabold text-[#0A1F44]">
                            Full Name
                          </label>
                          <div className="group flex h-[56px] items-center gap-2.5 rounded-2xl border-2 border-[#DCE8F6] bg-gradient-to-r from-[#F6FAFF] to-white px-2 transition-all focus-within:border-emerald-600 focus-within:bg-white focus-within:shadow-[0_0_0_4px_rgba(0,168,89,0.14)]">
                            <Icon3DRefer size={38} className="rounded-xl" />
                            <input
                              id="auth-name"
                              type="text"
                              required
                              autoComplete="name"
                              value={fullName}
                              onChange={(e) => setFullName(e.target.value)}
                              placeholder="e.g. Muhammad Ali"
                              className="h-full w-full bg-transparent pr-2 text-sm font-bold text-[#0A1F44] placeholder:font-normal placeholder:text-[#869CBB] focus:outline-none"
                            />
                          </div>
                        </div>

                        <div className="space-y-1.5">
                          <label
                            htmlFor="auth-reg-mobile"
                            className="flex items-center justify-between text-xs font-extrabold text-[#0A1F44]"
                          >
                            <span>Mobile Number</span>
                            {mobile.length > 0 && mobileValid && (
                              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700">
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                Ready
                              </span>
                            )}
                          </label>
                          <div className="group flex h-[56px] items-center gap-2.5 rounded-2xl border-2 border-[#DCE8F6] bg-gradient-to-r from-[#F6FAFF] to-white px-2 transition-all focus-within:border-[#0B409C] focus-within:bg-white focus-within:shadow-[0_0_0_4px_rgba(11,64,156,0.12)]">
                            <Icon3DBank size={38} className="rounded-xl" />
                            <div className="flex items-center border-r border-[#D5E3F3] pr-2">
                              <Phone className="h-3.5 w-3.5 text-[#0B409C]" />
                              <span className="ml-1 text-xs font-extrabold text-[#0A1F44]">PK</span>
                            </div>
                            <input
                              id="auth-reg-mobile"
                              type="tel"
                              required
                              inputMode="tel"
                              autoComplete="tel"
                              value={mobile}
                              onChange={(e) => setMobile(e.target.value)}
                              placeholder="03001234567"
                              className="tabular-nums h-full w-full bg-transparent pr-2 text-[15px] font-bold tracking-wide text-[#0A1F44] placeholder:font-normal placeholder:tracking-normal placeholder:text-[#869CBB] focus:outline-none"
                            />
                          </div>
                        </div>
                      </>
                    )}

                    {/* ================= REGISTER STEP 2: Password ONCE -> Account Created! ================= */}
                    {mode === 'register' && step === 2 && (
                      <>
                        <div className="flex items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-gradient-to-r from-emerald-50/90 via-white to-sky-50/90 p-3">
                          <div className="flex min-w-0 items-center gap-3">
                            <Icon3DRefer size={38} className="rounded-xl" />
                            <div className="min-w-0">
                              <p className="truncate text-sm font-extrabold text-[#0A1F44]">{fullName}</p>
                              <p className="tabular-nums text-xs font-bold text-[#0B409C]">{mobile}</p>
                            </div>
                          </div>
                          <button
                            type="button"
                            data-no-morph="true"
                            onClick={goBack}
                            className="shrink-0 rounded-xl border border-[#0B409C]/15 bg-white px-3 py-1.5 text-xs font-extrabold text-[#0B409C] transition hover:bg-[#EAF2FE]"
                          >
                            Edit
                          </button>
                        </div>

                        <div className="space-y-1.5">
                          <label
                            htmlFor="auth-reg-pass"
                            className="flex items-center justify-between text-xs font-extrabold text-[#0A1F44]"
                          >
                            <span>Password</span>
                            {strength.label && (
                              <span className={`text-[11px] font-extrabold ${strength.color}`}>
                                {strength.label}
                              </span>
                            )}
                          </label>
                          <div className="group flex h-[58px] items-center gap-2.5 rounded-2xl border-2 border-[#DCE8F6] bg-gradient-to-r from-[#F6FAFF] to-white px-2 transition-all focus-within:border-emerald-600 focus-within:bg-white focus-within:shadow-[0_0_0_4px_rgba(0,168,89,0.14)]">
                            <Icon3DShield size={38} className="rounded-xl" />
                            <input
                              id="auth-reg-pass"
                              type={showPass ? 'text' : 'password'}
                              required
                              minLength={6}
                              autoComplete="new-password"
                              autoFocus
                              value={password}
                              onChange={(e) => setPassword(e.target.value)}
                              placeholder="Enter password (min 6 chars)"
                              className="h-full w-full bg-transparent text-sm font-bold text-[#0A1F44] placeholder:font-normal placeholder:text-[#869CBB] focus:outline-none"
                            />
                            <button
                              type="button"
                              data-no-morph="true"
                              onClick={() => setShowPass((v) => !v)}
                              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-[#546E94] transition hover:bg-[#EAF1FA] hover:text-[#0A1F44]"
                              aria-label={showPass ? 'Hide password' : 'Show password'}
                            >
                              {showPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                            </button>
                          </div>
                          <div className="grid grid-cols-4 gap-1.5 pt-0.5">
                            {[1, 2, 3, 4].map((idx) => (
                              <div
                                key={idx}
                                className={`h-1.5 rounded-full transition-colors ${
                                  strength.score >= idx ? strength.bar : 'bg-[#E2ECF8]'
                                }`}
                              />
                            ))}
                          </div>
                        </div>
                      </>
                    )}
                  </motion.div>
                </AnimatePresence>

                {error && (
                  <motion.div
                    initial={{ opacity: 0, y: -4 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="mt-4 flex items-start gap-2.5 rounded-2xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-xs font-bold text-rose-700"
                  >
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                    <span>{error}</span>
                  </motion.div>
                )}

                {/* Action Row with Back + MorphButton (Spin Orb -> Verify Icon!) */}
                <div className="mt-5 flex items-center gap-2.5">
                  {step > 1 && (
                    <button
                      type="button"
                      data-no-morph="true"
                      disabled={btnStatus === 'loading' || btnStatus === 'success'}
                      onClick={goBack}
                      aria-label="Previous step"
                      className="flex h-[54px] w-[54px] shrink-0 items-center justify-center rounded-2xl border-2 border-[#DCE8F6] bg-[#F4F8FE] text-[#0A1F44] shadow-sm transition hover:border-[#0B409C]/35 hover:bg-white disabled:opacity-50"
                    >
                      <ArrowLeft className="h-5 w-5" />
                    </button>
                  )}

                  <MorphButton
                    type="submit"
                    status={btnStatus}
                    variant={step === 2 ? 'emerald' : 'royal'}
                    heightClass="h-[54px]"
                  >
                    <span>
                      {mode === 'login'
                        ? step === 1
                          ? 'Continue'
                          : 'Sign In Securely'
                        : step === 1
                          ? 'Next Step'
                          : 'Create Account'}
                    </span>
                    {step === 2 ? (
                      <CheckCircle2 className="h-4.5 w-4.5" />
                    ) : (
                      <ArrowRight className="h-4.5 w-4.5" />
                    )}
                  </MorphButton>
                </div>
              </form>

              {/* Footer Mode Switch */}
              <div className="mt-5 flex items-center justify-center gap-1.5 border-t border-[#E6EEF8] pt-4 text-xs text-[#546E94]">
                <span>
                  {mode === 'login' ? `New to ${settings.site_name}?` : 'Already have an account?'}
                </span>
                <button
                  type="button"
                  data-no-morph="true"
                  onClick={() => switchMode(mode === 'login' ? 'register' : 'login')}
                  className="font-extrabold text-[#0B409C] transition hover:text-emerald-700 hover:underline"
                >
                  {mode === 'login' ? 'Create Account' : 'Sign In'}
                </button>
              </div>
            </div>
          </div>
        </motion.section>

        {/* Rich 3D Pakistani NFT Platform Showcase Grid */}
        <motion.section
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, delay: 0.08, ease: [0.16, 1, 0.3, 1] }}
          className="mt-7 grid w-full max-w-[920px] grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-3.5"
        >
          {[
            {
              icon: <Icon3DDeposit size={42} />,
              title: 'Dual PKR Wallets',
              sub: 'Separate Deposit & Payout',
            },
            {
              icon: <Icon3DPlans size={42} />,
              title: 'Daily Return Plans',
              sub: 'Instant or 24-hour cycle',
            },
            {
              icon: <Icon3DRefer size={42} />,
              title: '3-Level Team',
              sub: `${settings.referral_l1_percent}% · ${settings.referral_l2_percent}% · ${settings.referral_l3_percent}% bonus`,
            },
            {
              icon: <Icon3DWithdraw size={42} />,
              title: 'Official Receipts',
              sub: 'Save payout receipt PNG',
            },
            {
              icon: <Icon3DPromo size={42} />,
              title: 'Promo Rewards',
              sub: 'Redeem bonus gift codes',
            },
            {
              icon: <Icon3DTrophy size={42} />,
              title: 'Pakistani Trust',
              sub: 'Secure & transparent PKR',
            },
          ].map((item) => (
            <div
              key={item.title}
              className="flex items-center gap-3 rounded-2xl border border-white/95 bg-white/88 p-3 shadow-[0_14px_30px_-18px_rgba(10,31,68,0.24)] transition hover:-translate-y-0.5 hover:bg-white sm:p-3.5"
            >
              {item.icon}
              <div className="min-w-0">
                <p className="truncate text-xs font-extrabold text-[#0A1F44] sm:text-sm">
                  {item.title}
                </p>
                <p className="tabular-nums mt-0.5 truncate text-[11px] font-medium text-[#4C6488]">
                  {item.sub}
                </p>
              </div>
            </div>
          ))}
        </motion.section>
      </main>

      {/* Quiet Brand Footer */}
      <footer className="relative z-10 flex items-center justify-center gap-1.5 pb-5 text-xs font-semibold text-[#4C6488]">
        <CrescentStarMark size={14} />
        <span>{settings.site_name} · Pakistan Digital Wealth Platform</span>
      </footer>

      {/* Account Banned Popup Modal */}
      <AnimatePresence>
        {bannedModalMsg && (
          <div className="fixed inset-0 z-[150] flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={closeBannedModal}
              className="absolute inset-0 bg-[#0A1F44]/55 backdrop-blur-sm"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.9, y: 16 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.92, y: 10 }}
              transition={{ type: 'spring', stiffness: 360, damping: 28 }}
              className="relative z-10 w-full max-w-sm overflow-hidden rounded-3xl border-2 border-rose-200 bg-white p-6 text-center shadow-2xl"
            >
              <button
                type="button"
                data-no-morph="true"
                onClick={closeBannedModal}
                aria-label="Close"
                className="absolute right-3 top-3 flex h-9 w-9 items-center justify-center rounded-xl text-[#546E94] hover:bg-rose-50 hover:text-rose-700"
              >
                <X className="h-4 w-4" />
              </button>
              <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-rose-500 to-rose-700 text-white shadow-lg shadow-rose-500/30">
                <Ban className="h-8 w-8" />
              </div>
              <h3 className="text-xl font-extrabold text-[#0A1F44]">Account Banned</h3>
              <p className="mt-2 text-sm leading-relaxed text-[#4C6488]">{bannedModalMsg}</p>
              <button
                type="button"
                onClick={closeBannedModal}
                className="mt-5 min-h-[46px] w-full rounded-xl bg-gradient-to-r from-rose-600 to-rose-700 text-sm font-bold text-white shadow-md transition hover:brightness-105"
              >
                Understood
              </button>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
