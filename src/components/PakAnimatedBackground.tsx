import {
  HOOR_ICON_DEPOSIT_IMG,
  HOOR_ICON_PLANS_IMG,
  HOOR_ICON_PROMO_IMG,
  HOOR_ICON_REFER_IMG,
  HOOR_ICON_WITHDRAW_IMG,
  HOOR_PAK_NFT_VIBRANT_BG,
} from '../lib/api';

const FLOATING_3D_ICONS: Array<{
  src: string;
  top: string;
  left: string;
  size: number;
  delay: string;
  duration: string;
  tilt: string;
  hideMobile?: boolean;
}> = [
  { src: HOOR_ICON_DEPOSIT_IMG, top: '14%', left: '2.5%', size: 50, delay: '0s', duration: '12s', tilt: '-6deg' },
  { src: HOOR_ICON_PLANS_IMG, top: '16%', left: '89%', size: 52, delay: '-3s', duration: '14s', tilt: '6deg' },
  { src: HOOR_ICON_WITHDRAW_IMG, top: '48%', left: '90%', size: 50, delay: '-1.5s', duration: '11s', tilt: '-6deg', hideMobile: true },
  { src: HOOR_ICON_REFER_IMG, top: '72%', left: '3%', size: 48, delay: '-5s', duration: '13s', tilt: '-5deg', hideMobile: true },
  { src: HOOR_ICON_PROMO_IMG, top: '76%', left: '88%', size: 50, delay: '-4s', duration: '12.5s', tilt: '7deg' },
];

const FLOATING_EMBLEMS: Array<{
  left: string;
  top: string;
  size: number;
  delay: string;
  duration: string;
  kind: 'crescent' | 'crown' | 'diamond' | 'pakflag';
  hideMobile?: boolean;
}> = [
  { left: '16%', top: '9%', size: 38, delay: '0s', duration: '10s', kind: 'crown' },
  { left: '79%', top: '10%', size: 40, delay: '-2.2s', duration: '11s', kind: 'crescent' },
  { left: '7%', top: '58%', size: 34, delay: '-4s', duration: '12s', kind: 'diamond', hideMobile: true },
  { left: '84%', top: '56%', size: 38, delay: '-1s', duration: '10.5s', kind: 'crown', hideMobile: true },
  { left: '19%', top: '82%', size: 36, delay: '-3s', duration: '11.5s', kind: 'pakflag' },
  { left: '72%', top: '80%', size: 36, delay: '-5.5s', duration: '12s', kind: 'diamond' },
];

const TWINKLE_STARS: Array<{
  left: string;
  top: string;
  size: number;
  delay: string;
  duration: string;
  color: string;
}> = [
  { left: '11%', top: '15%', size: 15, delay: '0s', duration: '4.5s', color: '#E8AD1E' },
  { left: '34%', top: '7%', size: 13, delay: '-1.4s', duration: '4s', color: '#00A859' },
  { left: '66%', top: '11%', size: 16, delay: '-2.2s', duration: '5s', color: '#F5C542' },
  { left: '84%', top: '26%', size: 13, delay: '-0.8s', duration: '4.6s', color: '#00A859' },
];

/**
 * Silky 60 FPS GPU-friendly animated Pakistani + NFT daylight background.
 * Zero heavy blur filters and zero moving backdrop-blur layers so mobile devices
 * stay butter-smooth while keeping Minar-e-Pakistan, Faisal Mosque, Badshahi Mosque,
 * Mughal mandala, Pakistan flag ribbon, floating 3D icons, crowns & crescent-stars vivid.
 */
export function PakAnimatedBackground() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-[#DFF0FF] [contain:strict]"
      style={{ transform: 'translateZ(0)' }}
    >
      {/* 1. Crisp Panoramic Pakistani + NFT Daylight Artwork (no per-frame zoom repaint!) */}
      <img
        src={HOOR_PAK_NFT_VIBRANT_BG}
        alt=""
        decoding="async"
        referrerPolicy="no-referrer"
        className="h-full w-full object-cover object-center opacity-92"
      />

      {/* 2. Light Luminous Scrim */}
      <div className="absolute inset-0 bg-gradient-to-b from-white/28 via-[#EDF6FF]/18 to-[#D8F3E5]/34" />

      {/* 3. Soft Pure-Gradient Aurora Glows (zero blur filter = zero GPU stall!) */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at 10% 10%, rgba(0,168,89,0.22) 0%, rgba(0,168,89,0) 42%), radial-gradient(circle at 90% 14%, rgba(27,109,226,0.20) 0%, rgba(11,64,156,0) 44%), radial-gradient(circle at 50% 92%, rgba(240,179,35,0.22) 0%, rgba(240,179,35,0) 46%)',
        }}
      />

      {/* 4. Subtle Waving Pakistan Flag Silk Ribbon Along Upper Horizon */}
      <div
        className="hoor-flag-ribbon-wave absolute -left-[8%] top-0 h-24 w-[116%]"
        style={{
          background:
            'linear-gradient(95deg, rgba(255,255,255,0.42) 0%, rgba(255,255,255,0.48) 14%, rgba(0,168,89,0.24) 30%, rgba(0,122,67,0.2) 55%, rgba(240,179,35,0.2) 78%, rgba(27,109,226,0.16) 100%)',
          clipPath: 'polygon(0 0, 100% 0, 100% 58%, 74% 88%, 48% 54%, 22% 86%, 0 60%)',
        }}
      />

      {/* 5. Slow-Rotating Mughal Islamic Geometric Mandala (pure hairline SVG, transform-only) */}
      <svg
        viewBox="0 0 360 360"
        fill="none"
        className="hoor-mandala-spin absolute left-1/2 top-[34%] h-[360px] w-[360px] opacity-24 sm:h-[500px] sm:w-[500px]"
      >
        <g stroke="#008E4B" strokeWidth="1.2">
          <circle cx="180" cy="180" r="168" strokeDasharray="6 6" />
          <circle cx="180" cy="180" r="134" stroke="#E0A319" strokeWidth="1.5" />
          <circle cx="180" cy="180" r="96" stroke="#0B409C" strokeOpacity="0.65" />
          <rect x="105" y="105" width="150" height="150" stroke="#00A859" strokeOpacity="0.5" />
          <rect x="105" y="105" width="150" height="150" transform="rotate(45 180 180)" stroke="#D49611" strokeOpacity="0.55" />
        </g>
        <path
          d="M192 142A39 39 0 1 0 208 205A30 30 0 1 1 192 142Z"
          fill="#008E4B"
          fillOpacity="0.16"
        />
        <path
          d="M196 156L199.5 166L210 166.5L201.5 173L204.5 183L196 177L187.5 183L190.5 173L182 166.5L192.5 166L196 156Z"
          fill="#E8AD1E"
          fillOpacity="0.34"
        />
      </svg>

      {/* 6. Crisp Pakistani Heritage Geometric Lattice (static texture = zero repaint) */}
      <div className="hoor-lattice-gold absolute inset-0 opacity-90" />

      {/* 7. Pakistani Heritage Skyline Silhouette (Minar-e-Pakistan · Badshahi · Faisal Mosque) */}
      <div className="absolute inset-x-0 bottom-0 h-[180px] opacity-28 sm:h-[230px]">
        <svg
          viewBox="0 0 1440 240"
          preserveAspectRatio="xMidYMax slice"
          className="h-full w-full"
          fill="none"
        >
          <defs>
            <linearGradient id="pakSkylineEmerald" x1="0" y1="0" x2="1440" y2="240" gradientUnits="userSpaceOnUse">
              <stop stopColor="#007A43" stopOpacity="0.8" />
              <stop offset="0.5" stopColor="#0B409C" stopOpacity="0.68" />
              <stop offset="1" stopColor="#008E4B" stopOpacity="0.8" />
            </linearGradient>
          </defs>
          <path
            d="M0 198 Q180 175 360 194 T720 186 T1080 194 T1440 180 L1440 240 L0 240 Z"
            fill="url(#pakSkylineEmerald)"
            opacity="0.35"
          />
          {/* Left: Minar-e-Pakistan */}
          <g fill="url(#pakSkylineEmerald)">
            <path d="M128 240 L154 200 L166 200 L192 240 Z" />
            <rect x="150" y="186" width="20" height="16" rx="4" />
            <path d="M153 186 L157 52 L160 28 L163 52 L167 186 Z" />
            <ellipse cx="160" cy="86" rx="11" ry="4" />
            <ellipse cx="160" cy="126" rx="13" ry="4.5" />
            <circle cx="160" cy="24" r="3.5" fill="#F0B323" />
          </g>
          {/* Center: Badshahi Mosque */}
          <g fill="url(#pakSkylineEmerald)">
            <rect x="460" y="196" width="12" height="44" />
            <circle cx="466" cy="194" r="6" fill="#F0B323" />
            <rect x="520" y="206" width="170" height="34" />
            <path d="M535 206 C535 172 575 172 575 206 Z" />
            <path d="M580 206 C580 156 630 156 630 206 Z" />
            <path d="M635 206 C635 172 675 172 675 206 Z" />
            <rect x="738" y="196" width="12" height="44" />
            <circle cx="744" cy="194" r="6" fill="#F0B323" />
          </g>
          {/* Right: Faisal Mosque */}
          <g fill="url(#pakSkylineEmerald)">
            <rect x="1090" y="96" width="7" height="144" />
            <rect x="1138" y="108" width="6" height="132" />
            <polygon points="1165,240 1235,112 1305,240" />
            <polygon points="1192,240 1235,142 1278,240" fill="#FFFFFF" opacity="0.25" />
            <rect x="1326" y="108" width="6" height="132" />
            <rect x="1372" y="96" width="7" height="144" />
            <circle cx="1235" cy="108" r="4" fill="#F0B323" />
          </g>
        </svg>
      </div>

      {/* 8. Twinkling Heritage Stars (opacity-only compositor animation) */}
      {TWINKLE_STARS.map((s, idx) => (
        <div
          key={`st-${idx}`}
          style={{
            left: s.left,
            top: s.top,
            width: s.size,
            height: s.size,
            animationDelay: s.delay,
            animationDuration: s.duration,
          }}
          className="hoor-star-twinkle absolute"
        >
          <svg width={s.size} height={s.size} viewBox="0 0 24 24" fill="none">
            <path
              d="M12 2L14.8 8.8L22 9.4L16.5 14.1L18.2 21.2L12 17.4L5.8 21.2L7.5 14.1L2 9.4L9.2 8.8L12 2Z"
              fill={s.color}
              fillOpacity="0.9"
            />
          </svg>
        </div>
      ))}

      {/* 9. Floating 3D Pakistani NFT Icons (crisp solid frosted frames, ZERO backdrop-blur!) */}
      {FLOATING_3D_ICONS.map((item, idx) => (
        <div
          key={idx}
          style={{
            top: item.top,
            left: item.left,
            width: item.size,
            height: item.size,
            animationDelay: item.delay,
            animationDuration: item.duration,
            ['--hoor-tilt' as string]: item.tilt,
          }}
          className={`hoor-float-3d-icon absolute items-center justify-center rounded-2xl border-2 border-amber-200/90 bg-white/90 p-1 shadow-[0_10px_22px_-8px_rgba(11,64,156,0.34)] ${
            item.hideMobile ? 'hidden md:flex' : 'flex opacity-90 sm:opacity-95'
          }`}
        >
          <img
            src={item.src}
            alt=""
            decoding="async"
            referrerPolicy="no-referrer"
            className="h-full w-full rounded-xl object-cover"
          />
        </div>
      ))}

      {/* 10. Floating Pakistani & NFT Emblems (ZERO backdrop-blur, ZERO drop-shadow filter!) */}
      {FLOATING_EMBLEMS.map((e, idx) => (
        <div
          key={`em-${idx}`}
          style={{
            left: e.left,
            top: e.top,
            width: e.size,
            height: e.size,
            animationDelay: e.delay,
            animationDuration: e.duration,
          }}
          className={`hoor-emblem-bob absolute items-center justify-center ${
            e.hideMobile ? 'hidden sm:flex' : 'flex'
          }`}
        >
          {e.kind === 'crescent' && (
            <div className="flex h-full w-full items-center justify-center rounded-full border-2 border-amber-300/85 bg-white/90 shadow-[0_8px_18px_-6px_rgba(0,142,75,0.4)]">
              <svg width={e.size * 0.72} height={e.size * 0.72} viewBox="0 0 32 32" fill="none">
                <path d="M20.8 5.5A11 11 0 1 0 25.5 22.8A8.6 8.6 0 1 1 20.8 5.5Z" fill="#008E4B" />
                <path d="M22.5 8.5L23.7 11.5L27 11.7L24.5 13.8L25.3 17L22.5 15.2L19.7 17L20.5 13.8L18 11.7L21.3 11.5L22.5 8.5Z" fill="#E8AD1E" />
              </svg>
            </div>
          )}

          {e.kind === 'crown' && (
            <div className="flex h-full w-full items-center justify-center rounded-2xl border-2 border-amber-300/90 bg-gradient-to-br from-amber-50 to-white shadow-[0_8px_18px_-8px_rgba(217,155,18,0.45)]">
              <svg width={e.size * 0.68} height={e.size * 0.68} viewBox="0 0 48 48" fill="none">
                <path d="M7 35L5 15L16.5 24L24 9L31.5 24L43 15L41 35H7Z" fill="#F5C542" stroke="#9A6503" strokeWidth="2" strokeLinejoin="round" />
                <rect x="8" y="35" width="32" height="5.5" rx="2.5" fill="#00A859" />
                <circle cx="24" cy="26" r="3" fill="#0B409C" />
              </svg>
            </div>
          )}

          {e.kind === 'diamond' && (
            <div className="hoor-prism-spin flex h-full w-full items-center justify-center">
              <svg width={e.size} height={e.size} viewBox="0 0 40 40" fill="none">
                <polygon points="20,2 36,15 20,38 4,15" fill="url(#nftGemGrad)" stroke="#FFFFFF" strokeWidth="1.8" />
                <polygon points="20,2 28,15 20,38 12,15" fill="rgba(255,255,255,0.3)" />
                <line x1="4" y1="15" x2="36" y2="15" stroke="rgba(255,255,255,0.8)" strokeWidth="1.4" />
                <defs>
                  <linearGradient id="nftGemGrad" x1="4" y1="2" x2="36" y2="38" gradientUnits="userSpaceOnUse">
                    <stop stopColor="#4ADE80" stopOpacity="0.92" />
                    <stop offset="0.5" stopColor="#38BDF8" stopOpacity="0.9" />
                    <stop offset="1" stopColor="#FACC15" stopOpacity="0.94" />
                  </linearGradient>
                </defs>
              </svg>
            </div>
          )}

          {e.kind === 'pakflag' && (
            <div className="flex h-[70%] w-full overflow-hidden rounded-lg border-2 border-white shadow-[0_8px_18px_-6px_rgba(0,122,67,0.46)]">
              <div className="h-full w-[28%] bg-white" />
              <div className="flex h-full w-[72%] items-center justify-center bg-[#007A43]">
                <svg width={e.size * 0.42} height={e.size * 0.42} viewBox="0 0 24 24" fill="none">
                  <path d="M15.5 4.2A8 8 0 1 0 18.8 16.8A6.3 6.3 0 1 1 15.5 4.2Z" fill="#FFFFFF" />
                  <path d="M16.8 6.4L17.6 8.6L19.9 8.8L18.1 10.2L18.6 12.4L16.8 11.2L15 12.4L15.5 10.2L13.7 8.8L16 8.6L16.8 6.4Z" fill="#FFE374" />
                </svg>
              </div>
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
