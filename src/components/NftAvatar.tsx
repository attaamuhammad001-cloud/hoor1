/**
 * Deterministic procedural NFT-style avatar rendered purely in HTML/CSS.
 * Each user receives a unique Pakistani emerald, royal blue, gold, and sky collectible DP.
 */
function hashString(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

const PALETTES = [
  ['#00b860', '#0a3a8a', '#f5c542'],
  ['#047857', '#0284c7', '#fde068'],
  ['#0e7490', '#065f46', '#f5c542'],
  ['#1d4ed8', '#059669', '#fef08a'],
  ['#065f46', '#1e3a8a', '#38bdf8'],
  ['#0f766e', '#172554', '#facc15'],
];

export function NftAvatar({
  seed,
  name,
  size = 56,
  className = '',
}: {
  seed: string;
  name?: string;
  size?: number;
  className?: string;
}) {
  const hash = hashString(seed || name || 'HOOR2027');
  const [c1, c2, c3] = PALETTES[hash % PALETTES.length];
  const angle = (hash % 360);
  const motif = hash % 3;
  const initials = (name || 'H')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');

  return (
    <div
      style={{
        width: size,
        height: size,
        background: `linear-gradient(${angle}deg, ${c1} 0%, ${c2} 62%, #041026 100%)`,
        borderColor: `${c3}88`,
      }}
      className={`relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-2xl border-2 shadow-[0_10px_24px_-8px_rgba(0,0,0,0.7),inset_0_2px_4px_rgba(255,255,255,0.35)] ${className}`}
      aria-label={name || 'User NFT Avatar'}
    >
      {/* Ambient crystal glow */}
      <div
        aria-hidden="true"
        style={{
          background: `radial-gradient(circle at 25% 20%, ${c3}88 0%, transparent 55%), radial-gradient(circle at 80% 85%, ${c1}aa 0%, transparent 50%)`,
        }}
        className="pointer-events-none absolute inset-0"
      />
      {/* Geometric NFT facet */}
      <svg
        viewBox="0 0 64 64"
        className="pointer-events-none absolute inset-0 h-full w-full opacity-55"
        aria-hidden="true"
      >
        {motif === 0 && (
          <>
            <polygon points="32,6 56,22 46,56 18,56 8,22" fill="none" stroke={c3} strokeWidth="2.2" />
            <polygon points="32,14 48,26 42,48 22,48 16,26" fill={c3} fillOpacity="0.16" />
          </>
        )}
        {motif === 1 && (
          <>
            <circle cx="32" cy="32" r="22" fill="none" stroke={c3} strokeWidth="2" strokeDasharray="6 4" />
            <path d="M32 10 A16 16 0 1 0 46 40 A12 12 0 1 1 32 10 Z" fill={c3} fillOpacity="0.35" />
          </>
        )}
        {motif === 2 && (
          <>
            <path d="M32 8L52 32L32 56L12 32Z" fill={c3} fillOpacity="0.18" stroke={c3} strokeWidth="2" />
            <circle cx="32" cy="32" r="10" fill="none" stroke="#FFFFFF" strokeOpacity="0.45" strokeWidth="1.5" />
          </>
        )}
      </svg>
      {/* Top glossy glass reflection */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[44%] bg-gradient-to-b from-white/35 via-white/10 to-transparent"
      />
      <span
        style={{ fontSize: Math.max(12, Math.round(size * 0.34)) }}
        className="relative z-10 font-bold tracking-wide text-white drop-shadow-[0_2px_6px_rgba(0,0,0,0.65)]"
      >
        {initials || 'H'}
      </span>
      {/* Subtle gold crown apex */}
      <span
        aria-hidden="true"
        style={{
          width: Math.max(12, Math.round(size * 0.28)),
          height: Math.max(6, Math.round(size * 0.14)),
          background: `linear-gradient(135deg, #fff5b8 0%, ${c3} 100%)`,
          clipPath: 'polygon(0% 100%, 10% 15%, 35% 55%, 50% 0%, 65% 55%, 90% 15%, 100% 100%)',
        }}
        className="absolute top-[7%] z-10 opacity-90 shadow-sm"
      />
    </div>
  );
}
