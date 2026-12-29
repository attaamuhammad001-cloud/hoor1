import type { ReactNode } from 'react';
import {
  HOOR_ICON_BANK_IMG,
  HOOR_ICON_DEPOSIT_IMG,
  HOOR_ICON_HISTORY_IMG,
  HOOR_ICON_HOME_IMG,
  HOOR_ICON_MORE_IMG,
  HOOR_ICON_PLANS_IMG,
  HOOR_ICON_PROMO_IMG,
  HOOR_ICON_REFER_IMG,
  HOOR_ICON_SUPPORT_IMG,
  HOOR_ICON_TROPHY_IMG,
  HOOR_ICON_WITHDRAW_IMG,
} from '../lib/api';
import { useCachedIcon } from '../lib/iconCache';

type IconProps = {
  size?: number;
  className?: string;
};

/** Crisp white-framed AI-generated 3D Pakistani NFT icon tile with localStorage cache */
function AIImageIcon({
  src,
  alt,
  size = 48,
  borderColor = 'rgba(11, 64, 156, 0.14)',
  className = '',
  rounded = 'rounded-2xl',
}: {
  src: string;
  alt: string;
  size?: number;
  borderColor?: string;
  className?: string;
  rounded?: string;
}) {
  const cachedSrc = useCachedIcon(src);
  return (
    <div
      style={{ width: size, height: size, borderColor }}
      className={`relative inline-flex shrink-0 items-center justify-center overflow-hidden ${rounded} border bg-white shadow-[0_8px_18px_-10px_rgba(10,31,68,0.28),inset_0_1px_0_rgba(255,255,255,1)] ${className}`}
    >
      <img
        src={cachedSrc}
        alt={alt}
        loading="eager"
        decoding="async"
        referrerPolicy="no-referrer"
        className="h-full w-full object-cover"
      />
    </div>
  );
}

/** Glossy 3D Pakistani NFT medallion tile for secondary system badges */
function GlossyTile({
  size = 44,
  className = '',
  gradient,
  border,
  children,
}: {
  size?: number;
  className?: string;
  gradient: string;
  border: string;
  children: ReactNode;
}) {
  return (
    <div
      style={{ width: size, height: size, background: gradient, borderColor: border }}
      className={`relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-2xl border shadow-[0_8px_18px_-8px_rgba(11,64,156,0.34),inset_0_1px_1px_rgba(255,255,255,0.68)] ${className}`}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-1/2 bg-gradient-to-b from-white/40 via-white/10 to-transparent"
      />
      <div className="relative z-10 flex items-center justify-center">{children}</div>
    </div>
  );
}

/** 11 Bespoke AI-Generated 3D Glossy Pakistani NFT Icons */
export function Icon3DDeposit({ size = 48, className = '' }: IconProps) {
  return <AIImageIcon src={HOOR_ICON_DEPOSIT_IMG} alt="Deposit" size={size} borderColor="rgba(0, 142, 75, 0.28)" className={className} />;
}

export function Icon3DWithdraw({ size = 48, className = '' }: IconProps) {
  return <AIImageIcon src={HOOR_ICON_WITHDRAW_IMG} alt="Withdraw" size={size} borderColor="rgba(226, 174, 34, 0.36)" className={className} />;
}

export function Icon3DPlans({ size = 48, className = '' }: IconProps) {
  return <AIImageIcon src={HOOR_ICON_PLANS_IMG} alt="Plans" size={size} borderColor="rgba(11, 64, 156, 0.24)" className={className} />;
}

export function Icon3DRefer({ size = 48, className = '' }: IconProps) {
  return <AIImageIcon src={HOOR_ICON_REFER_IMG} alt="Refer & Team" size={size} borderColor="rgba(0, 142, 75, 0.26)" className={className} />;
}

export function Icon3DPromo({ size = 48, className = '' }: IconProps) {
  return <AIImageIcon src={HOOR_ICON_PROMO_IMG} alt="Promo Code" size={size} borderColor="rgba(226, 174, 34, 0.38)" className={className} />;
}

export function Icon3DHome({ size = 48, className = '' }: IconProps) {
  return <AIImageIcon src={HOOR_ICON_HOME_IMG} alt="Home" size={size} borderColor="rgba(0, 142, 75, 0.22)" rounded={size <= 32 ? 'rounded-xl' : 'rounded-2xl'} className={className} />;
}

export function Icon3DHistory({ size = 48, className = '' }: IconProps) {
  return <AIImageIcon src={HOOR_ICON_HISTORY_IMG} alt="History" size={size} borderColor="rgba(11, 64, 156, 0.22)" className={className} />;
}

export function Icon3DMore({ size = 48, className = '' }: IconProps) {
  return <AIImageIcon src={HOOR_ICON_MORE_IMG} alt="More" size={size} borderColor="rgba(11, 64, 156, 0.2)" rounded={size <= 32 ? 'rounded-xl' : 'rounded-2xl'} className={className} />;
}

export function Icon3DBank({ size = 48, className = '' }: IconProps) {
  return <AIImageIcon src={HOOR_ICON_BANK_IMG} alt="Bank Account" size={size} borderColor="rgba(11, 64, 156, 0.24)" className={className} />;
}

export function Icon3DHeadset({ size = 48, className = '' }: IconProps) {
  return <AIImageIcon src={HOOR_ICON_SUPPORT_IMG} alt="Support" size={size} borderColor="rgba(0, 142, 75, 0.24)" className={className} />;
}

export function Icon3DTrophy({ size = 48, className = '' }: IconProps) {
  return <AIImageIcon src={HOOR_ICON_TROPHY_IMG} alt="Achievement" size={size} borderColor="rgba(226, 174, 34, 0.42)" className={className} />;
}

export function Icon3DCrown({ size = 40, className = '' }: IconProps) {
  return (
    <GlossyTile
      size={size}
      className={className}
      gradient="linear-gradient(145deg, #1b6de2 0%, #0b409c 100%)"
      border="rgba(245, 197, 66, 0.8)"
    >
      <svg width={size * 0.66} height={size * 0.66} viewBox="0 0 48 48" fill="none">
        <path d="M8 34L6 16L17 24L24 10L31 24L42 16L40 34H8Z" fill="#FFE374" stroke="#072C6D" strokeWidth="1.5" strokeLinejoin="round" />
        <rect x="8" y="34" width="32" height="5.5" rx="2.5" fill="#F5C542" />
        <circle cx="24" cy="26" r="3" fill="#00A859" />
      </svg>
    </GlossyTile>
  );
}

export function Icon3DShield({ size = 40, className = '' }: IconProps) {
  return (
    <GlossyTile
      size={size}
      className={className}
      gradient="linear-gradient(145deg, #00a859 0%, #0b409c 100%)"
      border="rgba(245, 197, 66, 0.8)"
    >
      <svg width={size * 0.64} height={size * 0.64} viewBox="0 0 48 48" fill="none">
        <path d="M24 5L40 12V24C40 34 33 40.5 24 44C15 40.5 8 34 8 24V12L24 5Z" fill="#FFFFFF" stroke="#F5C542" strokeWidth="3" />
        <path d="M17.5 24.5L22 29L31.5 19" stroke="#008E4B" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </GlossyTile>
  );
}

export function Icon3DLogout({ size = 42, className = '' }: IconProps) {
  return (
    <GlossyTile
      size={size}
      className={className}
      gradient="linear-gradient(145deg, #e11d48 0%, #9f1239 100%)"
      border="rgba(254, 205, 211, 0.8)"
    >
      <svg width={size * 0.62} height={size * 0.62} viewBox="0 0 48 48" fill="none">
        <path d="M22 10H13C10.8 10 9 11.8 9 14V34C9 36.2 10.8 38 13 38H22" stroke="#FFFFFF" strokeWidth="3.5" strokeLinecap="round" />
        <path d="M20 24H39M39 24L32 17M39 24L32 31" stroke="#FFE374" strokeWidth="3.8" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </GlossyTile>
  );
}

export function CrescentStarMark({ size = 20, className = '' }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" className={className} aria-hidden="true">
      <path d="M20.8 5.5A11 11 0 1 0 25.5 22.8A8.6 8.6 0 1 1 20.8 5.5Z" fill="#008E4B" />
      <path d="M22.5 8.5L23.7 11.5L27 11.7L24.5 13.8L25.3 17L22.5 15.2L19.7 17L20.5 13.8L18 11.7L21.3 11.5L22.5 8.5Z" fill="#E8AD1E" />
    </svg>
  );
}
