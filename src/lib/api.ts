export const HOOR_LOGO_PATH = '/assets/aistudio/unnamed_ee986d89.jpg';
export const HOOR_AUTH_BG = '/src/assets/images/pak_nft_hero_bg_1798550208735.jpg';
export const HOOR_AUTH_SHOWCASE = '/src/assets/images/hoor_auth_showcase_1798550657598.jpg';
export const HOOR_DEPOSIT_CARD_BG = '/src/assets/images/hoor_deposit_vault_1798547999819.jpg';
export const HOOR_WALLET_CARD_BG = '/src/assets/images/hoor_wallet_crown_1798548000750.jpg';
export const HOOR_PLAN_FALLBACK = '/src/assets/images/hoor_plan_fallback_1798548001201.jpg';
export const HOOR_ICON_DEPOSIT_IMG = '/src/assets/images/pak_icon_deposit_1798550209981.jpg';
export const HOOR_ICON_WITHDRAW_IMG = '/src/assets/images/pak_icon_withdraw_1798550208866.jpg';
export const HOOR_ICON_PLANS_IMG = '/src/assets/images/pak_icon_plans_1798550209613.jpg';
export const HOOR_ICON_REFER_IMG = '/src/assets/images/pak_icon_refer_1798550210661.jpg';
export const HOOR_ICON_PROMO_IMG = '/src/assets/images/pak_icon_promo_1798550210882.jpg';
export const HOOR_ICON_HOME_IMG = '/src/assets/images/pak_icon_home_1798550658962.jpg';
export const HOOR_ICON_HISTORY_IMG = '/src/assets/images/pak_icon_history_1798550658639.jpg';
export const HOOR_ICON_MORE_IMG = '/src/assets/images/pak_icon_more_1798550658408.jpg';
export const HOOR_ICON_BANK_IMG = '/src/assets/images/pak_icon_bank_1798550657317.jpg';
export const HOOR_ICON_SUPPORT_IMG = '/src/assets/images/pak_icon_support_1798550659479.jpg';
export const HOOR_ICON_TROPHY_IMG = '/src/assets/images/pak_icon_nft_trophy_1798557765281.jpg';
export const HOOR_GLOBAL_BG = '/src/assets/images/pak_global_day_bg_1798557765630.jpg';
export const HOOR_PAK_NFT_VIBRANT_BG = '/src/assets/images/pak_nft_vibrant_bg_1798559368705.jpg';
export const HOOR_AUTH_FRESH_BANNER = '/src/assets/images/hoor_auth_fresh_banner_1798557765165.jpg';

// Session Bearer token held in memory (HttpOnly cookie provides persistence across refreshes)
let memoryToken: string | null = null;

export function setAuthToken(token: string | null) {
  memoryToken = token;
}

export function getAuthToken(): string | null {
  return memoryToken;
}

export interface ApiError extends Error {
  status?: number;
  banned?: boolean;
}

export async function api<T = any>(path: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers || {});
  headers.set('X-Requested-With', 'HOOR2027');
  if (memoryToken) {
    headers.set('Authorization', `Bearer ${memoryToken}`);
  }
  const isFormData = typeof FormData !== 'undefined' && options.body instanceof FormData;
  if (!isFormData && options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(path, {
    ...options,
    headers,
    credentials: 'include',
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data?.error || `Request failed (${res.status})`) as ApiError;
    err.status = res.status;
    err.banned = Boolean(data?.banned);
    throw err;
  }
  return data as T;
}

export async function uploadImageToImgBB(file: File): Promise<string> {
  const formData = new FormData();
  formData.append('image', file);
  const res = await api<{ url: string }>('/api/upload', {
    method: 'POST',
    body: formData,
  });
  return res.url;
}

export async function uploadChatPhoto(file: File): Promise<string> {
  const formData = new FormData();
  formData.append('image', file);
  const res = await api<{ url: string }>('/api/chat/upload-photo', {
    method: 'POST',
    body: formData,
  });
  return res.url;
}

export function formatPKR(value: number | string | null | undefined, withDecimals = false): string {
  const num = Number(value || 0);
  if (!Number.isFinite(num)) return 'Rs 0';
  return `Rs ${num.toLocaleString('en-PK', {
    minimumFractionDigits: withDecimals ? 2 : num % 1 !== 0 ? 2 : 0,
    maximumFractionDigits: 2,
  })}`;
}

export function formatDateTime(value: string | null | undefined): string {
  if (!value) return '—';
  const normalized = String(value).replace(' ', 'T');
  const d = new Date(normalized.endsWith('Z') ? normalized : `${normalized}Z`);
  if (Number.isNaN(d.getTime())) return String(value);
  return d.toLocaleString('en-PK', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatDateOnly(value: string | null | undefined): string {
  if (!value) return '—';
  const normalized = String(value).replace(' ', 'T');
  const d = new Date(normalized.endsWith('Z') ? normalized : `${normalized}Z`);
  if (Number.isNaN(d.getTime())) return String(value);
  return d.toLocaleDateString('en-PK', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

export function formatCountdown(targetIso: string | null | undefined): string {
  if (!targetIso) return 'Completed';
  const normalized = String(targetIso).replace(' ', 'T');
  const target = new Date(normalized.endsWith('Z') ? normalized : `${normalized}Z`).getTime();
  if (Number.isNaN(target)) return 'Scheduled';
  const diff = target - Date.now();
  if (diff <= 0) return 'Crediting now';
  const hrs = Math.floor(diff / (1000 * 60 * 60));
  const mins = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
  return `${hrs}h ${mins}m`;
}
