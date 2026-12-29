import { useEffect, useState } from 'react';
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
  HOOR_LOGO_PATH,
} from './api';

const CACHE_PREFIX = 'hoor_icon_v2_';

const CORE_ICON_URLS = [
  HOOR_LOGO_PATH,
  HOOR_ICON_DEPOSIT_IMG,
  HOOR_ICON_WITHDRAW_IMG,
  HOOR_ICON_PLANS_IMG,
  HOOR_ICON_REFER_IMG,
  HOOR_ICON_PROMO_IMG,
  HOOR_ICON_HOME_IMG,
  HOOR_ICON_HISTORY_IMG,
  HOOR_ICON_MORE_IMG,
  HOOR_ICON_BANK_IMG,
  HOOR_ICON_SUPPORT_IMG,
  HOOR_ICON_TROPHY_IMG,
];

const memoryCache = new Map<string, string>();
const listeners = new Set<() => void>();
let preloadStarted = false;

function notifyListeners(): void {
  listeners.forEach((fn) => fn());
}

function readFromStorage(src: string): string | null {
  if (memoryCache.has(src)) return memoryCache.get(src)!;
  try {
    const cached = localStorage.getItem(CACHE_PREFIX + src);
    if (cached && cached.startsWith('data:image/')) {
      memoryCache.set(src, cached);
      return cached;
    }
  } catch {
    // localStorage may be blocked or full
  }
  return null;
}

function writeToStorage(src: string, dataUrl: string): void {
  memoryCache.set(src, dataUrl);
  try {
    localStorage.setItem(CACHE_PREFIX + src, dataUrl);
  } catch {
    // Gracefully skip if storage quota is full
  }
  notifyListeners();
}

async function cacheIconUrl(src: string): Promise<void> {
  if (readFromStorage(src)) return;
  try {
    const res = await fetch(src, { cache: 'force-cache' });
    if (!res.ok) return;
    const blob = await res.blob();
    // Skip unusually large images to keep localStorage fast & within quota
    if (blob.size > 380 * 1024) return;
    await new Promise<void>((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => {
        if (typeof reader.result === 'string' && reader.result.startsWith('data:image/')) {
          writeToStorage(src, reader.result);
        }
        resolve();
      };
      reader.onerror = () => resolve();
      reader.readAsDataURL(blob);
    });
  } catch {
    // Ignore network error; browser will still load directly from src
  }
}

export function preloadWebsiteIcons(): void {
  if (preloadStarted || typeof window === 'undefined') return;
  preloadStarted = true;

  // Clean up old cache versions silently
  try {
    const keysToRemove: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith('hoor_icon_v1_')) {
        keysToRemove.push(k);
      }
    }
    keysToRemove.forEach((k) => localStorage.removeItem(k));
  } catch {
    // ignore
  }

  // Gradually load & save icons strictly ONE-BY-ONE in the background
  const runSequentialQueue = async () => {
    for (const url of CORE_ICON_URLS) {
      if (readFromStorage(url)) continue;
      await cacheIconUrl(url);
      await new Promise((r) => window.setTimeout(r, 600));
    }
  };

  window.setTimeout(() => {
    if ('requestIdleCallback' in window) {
      (window as any).requestIdleCallback(() => void runSequentialQueue(), { timeout: 3000 });
    } else {
      void runSequentialQueue();
    }
  }, 900);
}

export function useCachedIcon(src: string): string {
  const [resolved, setResolved] = useState<string>(() => readFromStorage(src) || src);

  useEffect(() => {
    const sync = () => {
      const cached = readFromStorage(src);
      if (cached) setResolved(cached);
    };
    sync();
    listeners.add(sync);
    return () => {
      listeners.delete(sync);
    };
  }, [src]);

  return resolved;
}
