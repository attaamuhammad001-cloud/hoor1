import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowLeft, ArrowRight, CheckCircle2, ChevronRight } from 'lucide-react';
import { api, formatPKR } from '../lib/api';
import type { AppRoute, PaymentMethod, PublicSettings } from '../types';
import { Icon3DBank, Icon3DDeposit } from '../components/Icons3D';
import { CopyButton, ImgBBUploadInput, LoadingSkeleton } from '../components/UI';

export function DepositPage({
  settings,
  onNavigate,
  notify,
}: {
  settings: PublicSettings;
  onNavigate: (route: AppRoute) => void;
  notify: (msg: string, type?: 'success' | 'error') => void;
}) {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [amountInput, setAmountInput] = useState('');
  const [methods, setMethods] = useState<PaymentMethod[]>([]);
  const [loadingMethods, setLoadingMethods] = useState(true);
  const [selectedMethod, setSelectedMethod] = useState<PaymentMethod | null>(null);
  const [screenshotUrl, setScreenshotUrl] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const numericAmount = Number(amountInput);
  const quickAmounts =
    settings.quick_amounts && settings.quick_amounts.length > 0
      ? settings.quick_amounts
      : [500, 1000, 2000, 5000, 10000, 25000];

  useEffect(() => {
    void (async () => {
      try {
        const res = await api<{ methods: PaymentMethod[] }>('/api/payment-methods/deposit');
        setMethods(res.methods || []);
      } catch (err: any) {
        notify(err.message || 'Could not load deposit methods.', 'error');
      } finally {
        setLoadingMethods(false);
      }
    })();
  }, []);

  const handleNextStep1 = () => {
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      notify('Please enter or select a valid deposit amount.', 'error');
      return;
    }
    setStep(2);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleNextStep2 = () => {
    if (!selectedMethod) {
      notify('Please select a payment method to continue.', 'error');
      return;
    }
    setStep(3);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSubmit = async () => {
    if (!selectedMethod) return;
    if (!screenshotUrl) {
      notify('Please upload your payment screenshot before submitting.', 'error');
      return;
    }
    setSubmitting(true);
    try {
      const res = await api<{ message: string }>('/api/deposits', {
        method: 'POST',
        body: JSON.stringify({
          amount: numericAmount,
          method_id: selectedMethod.id,
          screenshot_url: screenshotUrl,
        }),
      });
      notify(res.message || 'Deposit submitted successfully!', 'success');
      setSubmitted(true);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err: any) {
      notify(err.message || 'Could not submit deposit request.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  if (submitted) {
    return (
      <motion.div
        initial={{ opacity: 0, scale: 0.96 }}
        animate={{ opacity: 1, scale: 1 }}
        className="hoor-glass-gold mx-auto max-w-lg overflow-hidden rounded-3xl text-center"
      >
        <div className="hoor-heritage-bar h-1.5 w-full" />
        <div className="p-8">
          <div className="relative mx-auto mb-4 flex h-20 w-20 items-center justify-center">
            <motion.span
              initial={{ scale: 0.7, opacity: 0.9 }}
              animate={{ scale: 1.65, opacity: 0 }}
              transition={{ duration: 1.4, repeat: Infinity, ease: 'easeOut' }}
              className="pointer-events-none absolute inset-0 rounded-full border-2 border-emerald-400"
            />
            <div className="relative flex h-20 w-20 items-center justify-center rounded-full border-2 border-emerald-400 bg-emerald-50 text-emerald-600 shadow-md">
              <CheckCircle2 className="h-10 w-10" />
            </div>
          </div>
          <h2 className="text-2xl font-extrabold text-[#0A1F44]">Deposit Request Submitted</h2>
          <p className="mt-2 text-sm leading-relaxed text-[#4C6488]">
            Your request for{' '}
            <strong className="tabular-nums text-[#0B409C]">{formatPKR(numericAmount)}</strong> via{' '}
            <strong className="text-[#0A1F44]">{selectedMethod?.name}</strong> is pending admin review. Once approved, it will be added to your Deposit Balance.
          </p>
          <div className="mt-6 flex flex-col gap-3 sm:flex-row">
            <button
              type="button"
              onClick={() => onNavigate('deposit-history')}
              className="hoor-btn-emerald min-h-[48px] flex-1 rounded-2xl text-sm font-extrabold"
            >
              View Deposit History
            </button>
            <button
              type="button"
              onClick={() => onNavigate('dashboard')}
              className="min-h-[48px] flex-1 rounded-2xl border border-[#0B409C]/20 bg-[#EDF4FC] text-sm font-bold text-[#0B409C] transition hover:bg-sky-100"
            >
              Back to Dashboard
            </button>
          </div>
        </div>
      </motion.div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl space-y-5 pb-12">
      {/* Signature Royal-Emerald-Gold Deposit Vault Header */}
      <motion.div
        initial={{ opacity: 0, y: 14, scale: 0.985 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.36, ease: [0.16, 1, 0.3, 1] }}
        className="overflow-hidden rounded-[2rem] bg-gradient-to-br from-[#00A859] via-[#1B6DE2] to-[#F0B323] p-[2.5px] shadow-[0_24px_54px_-22px_rgba(10,31,68,0.36)]"
      >
        <div className="hoor-sheen relative overflow-hidden rounded-[1.86rem] bg-gradient-to-br from-[#062458] via-[#0B409C] to-[#007A43] p-4 text-white sm:p-5">
          <div aria-hidden="true" className="hoor-lattice pointer-events-none absolute inset-0 opacity-40" />
          <div className="relative z-10 flex items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <button
                type="button"
                data-no-morph="true"
                onClick={() => onNavigate('dashboard')}
                aria-label="Go back"
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-white/25 bg-white/15 text-white transition hover:bg-white/25"
              >
                <ArrowLeft className="h-5 w-5" />
              </button>
              <Icon3DDeposit size={48} className="!border-amber-200/80 shadow-lg" />
              <div className="min-w-0">
                <h1 className="truncate text-lg font-extrabold tracking-tight text-white sm:text-2xl">
                  Add Deposit
                </h1>
                <p className="truncate text-xs text-sky-100/90">
                  Step {step} of 3 · Credits to Deposit Balance
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('deposit-history')}
              className="inline-flex min-h-[40px] shrink-0 items-center gap-1 whitespace-nowrap rounded-xl border border-amber-300/60 bg-white/15 px-3.5 text-xs font-extrabold text-amber-100 transition hover:bg-white/25"
            >
              <span>History</span>
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>

          {/* Step Progress Track */}
          <div className="relative z-10 mt-4 grid grid-cols-3 gap-2.5">
            {[
              { num: 1, label: 'Amount' },
              { num: 2, label: 'Method' },
              { num: 3, label: 'Proof' },
            ].map((item) => {
              const active = step >= item.num;
              return (
                <div key={item.num} className="space-y-1">
                  <div
                    className={`h-2 rounded-full transition-all duration-300 ${
                      active
                        ? 'bg-gradient-to-r from-[#4ADE80] via-[#FFE374] to-white shadow-[0_0_10px_rgba(255,227,116,0.5)]'
                        : 'bg-white/20'
                    }`}
                  />
                  <p className={`text-[11px] font-bold ${active ? 'text-amber-200' : 'text-sky-100/70'}`}>
                    {item.num}. {item.label}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      </motion.div>

      <AnimatePresence mode="wait">
        {step === 1 && (
          <motion.section
            key="step1"
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -20 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            className="hoor-glass space-y-6 overflow-hidden rounded-3xl"
          >
            <div className="hoor-heritage-bar h-1 w-full" />
            <div className="space-y-6 px-5 pb-6 sm:px-6">
              <div>
                <label className="mb-2 block text-sm font-extrabold text-[#0A1F44]">
                  Enter Deposit Amount (PKR)
                </label>
                <div className="relative">
                  <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-base font-extrabold text-emerald-700">
                    Rs
                  </span>
                  <input
                    type="number"
                    min="1"
                    inputMode="numeric"
                    value={amountInput}
                    onChange={(e) => setAmountInput(e.target.value)}
                    placeholder="0"
                    className="hoor-input tabular-nums h-14 w-full rounded-2xl pl-12 pr-4 text-2xl font-extrabold"
                  />
                </div>
              </div>

              <div>
                <p className="mb-3 text-xs font-bold text-[#4C6488]">Quick Amounts</p>
                <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-4">
                  {quickAmounts.map((amt) => {
                    const selected = Number(amountInput) === amt;
                    return (
                      <motion.button
                        key={amt}
                        type="button"
                        whileTap={{ scale: 0.94 }}
                        onClick={() => setAmountInput(String(amt))}
                        className={`min-h-[46px] rounded-2xl border px-3 text-xs font-extrabold tabular-nums transition-all sm:text-sm ${
                          selected
                            ? 'border-amber-400 bg-gradient-to-r from-[#00A859] to-[#0B409C] text-white shadow-[0_8px_18px_-6px_rgba(0,142,75,0.55)]'
                            : 'border-[#0B409C]/15 bg-[#F4F8FD] text-[#0A1F44] hover:border-emerald-500 hover:bg-emerald-50'
                        }`}
                      >
                        {formatPKR(amt)}
                      </motion.button>
                    );
                  })}
                </div>
              </div>

              <button
                type="button"
                onClick={handleNextStep1}
                className="hoor-btn-emerald mb-2 flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl text-sm font-extrabold"
              >
                <span>Next: Select Method</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </motion.section>
        )}

        {step === 2 && (
          <motion.section
            key="step2"
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -20 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            className="hoor-glass space-y-5 overflow-hidden rounded-3xl"
          >
            <div className="hoor-heritage-bar h-1 w-full" />
            <div className="space-y-5 px-5 pb-6 sm:px-6">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-extrabold text-[#0A1F44]">Choose Deposit Method</h2>
                <span className="tabular-nums text-sm font-extrabold text-emerald-700">
                  {formatPKR(numericAmount)}
                </span>
              </div>

              {loadingMethods ? (
                <LoadingSkeleton rows={2} />
              ) : methods.length === 0 ? (
                <div className="rounded-2xl border border-amber-300 bg-amber-50 p-5 text-center text-sm font-medium text-amber-900">
                  No deposit methods have been configured yet. Please add JazzCash, Easypaisa, or other methods from Admin Panel → Settings.
                </div>
              ) : (
                <div className="grid gap-3 sm:grid-cols-2">
                  {methods.map((method) => {
                    const isSelected = selectedMethod?.id === method.id;
                    return (
                      <motion.button
                        key={method.id}
                        type="button"
                        whileHover={{ y: -2, scale: 1.01 }}
                        whileTap={{ scale: 0.97 }}
                        onClick={() => setSelectedMethod(method)}
                        className={`flex min-h-[76px] items-center gap-3.5 rounded-2xl border-2 p-4 text-left transition-all ${
                          isSelected
                            ? 'border-emerald-500 bg-emerald-50/70 shadow-[0_8px_20px_-10px_rgba(0,142,75,0.45)]'
                            : 'border-[#0B409C]/12 bg-[#F8FBFF] hover:border-[#0B409C]/35'
                        }`}
                      >
                        {method.logo_url ? (
                          <img
                            src={method.logo_url}
                            alt={method.name}
                            referrerPolicy="no-referrer"
                            className="h-12 w-12 shrink-0 rounded-xl border border-[#0B409C]/12 bg-white object-contain p-1"
                          />
                        ) : (
                          <Icon3DBank size={48} />
                        )}
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-extrabold text-[#0A1F44]">{method.name}</p>
                          <p className="text-xs font-medium text-[#546E94]">
                            {isSelected ? 'Selected' : 'Tap to select'}
                          </p>
                        </div>
                      </motion.button>
                    );
                  })}
                </div>
              )}

              <div className="mb-2 flex gap-3">
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="inline-flex min-h-[52px] items-center justify-center gap-1.5 rounded-2xl border border-[#0B409C]/18 bg-[#EDF4FC] px-5 text-sm font-bold text-[#0B409C] transition hover:bg-sky-100"
                >
                  <ArrowLeft className="h-4 w-4" />
                  <span>Back</span>
                </button>
                <button
                  type="button"
                  onClick={handleNextStep2}
                  disabled={methods.length === 0}
                  className="hoor-btn-emerald flex min-h-[52px] flex-1 items-center justify-center gap-2 rounded-2xl text-sm font-extrabold disabled:opacity-50"
                >
                  <span>Next: Payment Details</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          </motion.section>
        )}

        {step === 3 && selectedMethod && (
          <motion.section
            key="step3"
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -20 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            className="hoor-glass space-y-5 overflow-hidden rounded-3xl"
          >
            <div className="hoor-heritage-bar h-1 w-full" />
            <div className="space-y-5 px-5 pb-6 sm:px-6">
              <div className="hoor-sheen relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#0B409C] via-[#0E4EAD] to-[#007A43] p-5 text-white shadow-lg">
                <div aria-hidden="true" className="hoor-lattice pointer-events-none absolute inset-0 opacity-55" />
                <div className="relative z-10 flex items-center gap-3.5">
                  {selectedMethod.logo_url ? (
                    <img
                      src={selectedMethod.logo_url}
                      alt={selectedMethod.name}
                      referrerPolicy="no-referrer"
                      className="h-14 w-14 shrink-0 rounded-2xl border-2 border-white/60 bg-white object-contain p-1.5"
                    />
                  ) : (
                    <Icon3DBank size={52} />
                  )}
                  <div>
                    <p className="text-xs font-medium text-amber-200">Send Exact Amount</p>
                    <p className="tabular-nums text-2xl font-extrabold text-white">
                      {formatPKR(numericAmount)}
                    </p>
                    <p className="text-xs text-sky-100">via {selectedMethod.name}</p>
                  </div>
                </div>

                <div className="relative z-10 mt-4 space-y-3 border-t border-white/20 pt-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-[11px] font-medium text-sky-100/80">Account Number</p>
                      <p className="tabular-nums font-mono text-lg font-extrabold text-white">
                        {selectedMethod.account_number || '—'}
                      </p>
                    </div>
                    <CopyButton
                      value={selectedMethod.account_number}
                      label="Copy Number"
                      className="!border-white/40 !bg-white !text-[#0B409C]"
                    />
                  </div>

                  {/* STRICT RULE: Show account holder name ONLY if admin set it */}
                  {selectedMethod.account_holder_name && selectedMethod.account_holder_name.trim() !== '' && (
                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/15 pt-3">
                      <div>
                        <p className="text-[11px] font-medium text-sky-100/80">Account Holder Name</p>
                        <p className="text-sm font-extrabold text-amber-200">
                          {selectedMethod.account_holder_name}
                        </p>
                      </div>
                      <CopyButton
                        value={selectedMethod.account_holder_name}
                        compact
                        label="Copy"
                        className="!border-white/40 !bg-white !text-[#0B409C]"
                      />
                    </div>
                  )}
                </div>
              </div>

              <div>
                <p className="mb-2 text-sm font-extrabold text-[#0A1F44]">Upload Payment Screenshot</p>
                <ImgBBUploadInput
                  value={screenshotUrl}
                  onChange={setScreenshotUrl}
                  label="Upload Payment Screenshot"
                  onNotify={notify}
                />
              </div>

              {/* Generous bottom clearance ensures Submit button stays cleanly above mobile bottom nav */}
              <div className="mb-4 flex gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => setStep(2)}
                  className="inline-flex min-h-[52px] items-center justify-center gap-1.5 rounded-2xl border border-[#0B409C]/18 bg-[#EDF4FC] px-5 text-sm font-bold text-[#0B409C] transition hover:bg-sky-100"
                >
                  <ArrowLeft className="h-4 w-4" />
                  <span>Back</span>
                </button>
                <button
                  type="button"
                  disabled={submitting || !screenshotUrl}
                  onClick={() => void handleSubmit()}
                  className="hoor-btn-emerald flex min-h-[52px] flex-1 items-center justify-center gap-2 rounded-2xl text-sm font-extrabold disabled:opacity-50"
                >
                  <span>{submitting ? 'Submitting…' : 'Submit Deposit Request'}</span>
                </button>
              </div>
            </div>
          </motion.section>
        )}
      </AnimatePresence>
    </div>
  );
}
