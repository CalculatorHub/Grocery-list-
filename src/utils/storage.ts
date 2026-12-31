import { GroceryItem, LanguageCode } from '../types/grocery';
import { appLogger } from './logger';

export function getCurrentMonthKey(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  return `${year}-${month}`;
}

function getScopePrefix(userId?: string | null): string {
  return userId ? `manaGrocery_user_${userId}` : 'manaGrocery_guest';
}

export function getMonthlyStorageKey(
  monthStr: string = getCurrentMonthKey(),
  userId?: string | null
): string {
  return `${getScopePrefix(userId)}_${monthStr}`;
}

export function getMonthlyBudgetKey(
  monthStr: string = getCurrentMonthKey(),
  userId?: string | null
): string {
  return `${getScopePrefix(userId)}_budget_${monthStr}`;
}

export function shiftMonthKey(monthStr: string, delta: number): string {
  const [yearStr, monthPart] = monthStr.split('-');
  const year = Number(yearStr) || new Date().getFullYear();
  const monthIndex = (Number(monthPart) || 1) - 1 + delta;
  const target = new Date(year, monthIndex, 1);
  return getCurrentMonthKey(target);
}

const TELUGU_MONTHS = [
  'జనవరి',
  'ఫిబ్రవరి',
  'మార్చి',
  'ఏప్రిల్',
  'మే',
  'జూన్',
  'జులై',
  'ఆగస్టు',
  'సెప్టెంబర్',
  'అక్టోబర్',
  'నవంబర్',
  'డిసెంబర్',
];

const ENGLISH_MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

export function formatMonthLabel(monthStr: string, lang: LanguageCode): string {
  const [yearStr, monthPart] = monthStr.split('-');
  const monthIndex = Math.max(0, Math.min(11, (Number(monthPart) || 1) - 1));
  if (lang === 'te') {
    return `${TELUGU_MONTHS[monthIndex]} ${yearStr}`;
  }
  return `${ENGLISH_MONTHS[monthIndex]} ${yearStr}`;
}

export function createUniqueId(): string {
  if (
    typeof window !== 'undefined' &&
    window.crypto &&
    typeof window.crypto.randomUUID === 'function'
  ) {
    return window.crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export interface StorageReadResult {
  items: GroceryItem[];
  error: boolean;
}

function sanitizeParsedArray(parsed: unknown[]): GroceryItem[] {
  return parsed
    .filter((entry): entry is Record<string, unknown> => Boolean(entry) && typeof entry === 'object')
    .map((entry) => ({
      id: typeof entry.id === 'string' && entry.id ? entry.id : createUniqueId(),
      te: typeof entry.te === 'string' ? entry.te : '',
      en: typeof entry.en === 'string' ? entry.en : '',
      qty: typeof entry.qty === 'string' && entry.qty ? entry.qty : '1 kg',
      price: Number.isFinite(Number(entry.price)) ? Math.max(0, Number(entry.price)) : 0,
      purchased: Boolean(entry.purchased),
      cat: typeof entry.cat === 'string' && entry.cat ? entry.cat : 'Custom',
      createdAt: typeof entry.createdAt === 'string' ? entry.createdAt : undefined,
    }))
    .filter((item) => item.te || item.en);
}

export function getStoredItems(monthStr: string, userId?: string | null): StorageReadResult {
  const key = getMonthlyStorageKey(monthStr, userId);
  try {
    let raw = localStorage.getItem(key);

    // Seamless fallback to legacy pre-scoped keys ONLY in guest mode
    if (!raw && !userId) {
      const legacyRaw = localStorage.getItem(`manaGrocery_${monthStr}`);
      if (legacyRaw) {
        localStorage.setItem(key, legacyRaw);
        raw = legacyRaw;
      } else if (monthStr === '2026-12') {
        const decRaw = localStorage.getItem('manaGrocery_dec2026');
        if (decRaw) {
          localStorage.setItem(key, decRaw);
          raw = decRaw;
        }
      }
    }

    if (!raw) return { items: [], error: false };
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      throw new Error('Invalid grocery data');
    }

    return { items: sanitizeParsedArray(parsed), error: false };
  } catch (error) {
    appLogger.warn('Storage', 'Unable to read grocery list from localStorage', { error });
    return { items: [], error: true };
  }
}

export function saveStoredItems(
  monthStr: string,
  items: GroceryItem[],
  userId?: string | null
): boolean {
  try {
    localStorage.setItem(getMonthlyStorageKey(monthStr, userId), JSON.stringify(items));
    return true;
  } catch (error) {
    appLogger.warn('Storage', 'Unable to save grocery list to localStorage', { error });
    return false;
  }
}

export function getMonthlyBudget(monthStr: string, userId?: string | null): number {
  try {
    const key = getMonthlyBudgetKey(monthStr, userId);
    let raw = localStorage.getItem(key);
    if (!raw && !userId) {
      const legacyBudget = localStorage.getItem(`manaGrocery_budget_${monthStr}`);
      if (legacyBudget) {
        localStorage.setItem(key, legacyBudget);
        raw = legacyBudget;
      }
    }
    if (!raw) return 5000;
    const parsed = Number(raw);
    return Number.isFinite(parsed) && parsed >= 0 ? parsed : 5000;
  } catch {
    return 5000;
  }
}

export function saveMonthlyBudget(
  monthStr: string,
  budget: number,
  userId?: string | null
): void {
  try {
    const safe = Number.isFinite(budget) && budget >= 0 ? Math.min(10000000, budget) : 0;
    localStorage.setItem(getMonthlyBudgetKey(monthStr, userId), String(safe));
  } catch {
    // Ignore storage write error
  }
}

export function clearUserLocalCache(userId: string): void {
  try {
    const prefix = `manaGrocery_user_${userId}_`;
    const toRemove: string[] = [];
    for (let i = 0; i < localStorage.length; i += 1) {
      const k = localStorage.key(i);
      if (k && k.startsWith(prefix)) {
        toRemove.push(k);
      }
    }
    toRemove.forEach((k) => localStorage.removeItem(k));
  } catch {
    // ignore
  }
}

export function clearTemporaryUserCaches(userId?: string | null): void {
  if (userId) {
    clearUserLocalCache(userId);
  }
  try {
    localStorage.removeItem('manaGrocery_notified_ids');
    // Clear any temporary session storage entries created during authenticated flow
    const sessionKeysToRemove: string[] = [];
    for (let i = 0; i < sessionStorage.length; i += 1) {
      const k = sessionStorage.key(i);
      if (k && k.startsWith('manaGrocery_')) {
        sessionKeysToRemove.push(k);
      }
    }
    sessionKeysToRemove.forEach((k) => sessionStorage.removeItem(k));
  } catch {
    // ignore storage errors
  }
}

export interface StoredMonthSummary {
  monthKey: string;
  items: GroceryItem[];
  monthlyBudget: number;
  purchasedCount: number;
  totalEstimatedCost: number;
}

export function listLocalMonthSummaries(userId?: string | null): StoredMonthSummary[] {
  const prefix = `${getScopePrefix(userId)}_`;
  const monthKeys = new Set<string>();
  try {
    for (let i = 0; i < localStorage.length; i += 1) {
      const k = localStorage.key(i);
      if (!k || !k.startsWith(prefix)) continue;
      const tail = k.slice(prefix.length);
      if (/^20\d{2}-(0[1-9]|1[0-2])$/.test(tail)) {
        monthKeys.add(tail);
      }
    }
  } catch {
    // ignore
  }

  return Array.from(monthKeys)
    .sort((a, b) => b.localeCompare(a))
    .map((mk) => {
      const items = getStoredItems(mk, userId).items;
      const monthlyBudget = getMonthlyBudget(mk, userId);
      const purchasedCount = items.filter((it) => it.purchased).length;
      const totalEstimatedCost = items.reduce((acc, it) => acc + (Number(it.price) || 0), 0);
      return {
        monthKey: mk,
        items,
        monthlyBudget,
        purchasedCount,
        totalEstimatedCost,
      };
    })
    .filter((entry) => entry.items.length > 0);
}

export function getDarkModePreference(): boolean {
  try {
    return localStorage.getItem('manaGrocery_dark') === 'true';
  } catch {
    return false;
  }
}

export function saveDarkModePreference(isDark: boolean): void {
  try {
    localStorage.setItem('manaGrocery_dark', String(isDark));
  } catch {
    // Ignore storage write error
  }
}

export function getLanguagePreference(): LanguageCode {
  try {
    return localStorage.getItem('manaGrocery_lang') === 'en' ? 'en' : 'te';
  } catch {
    return 'te';
  }
}

export function saveLanguagePreference(lang: LanguageCode): void {
  try {
    localStorage.setItem('manaGrocery_lang', lang);
  } catch {
    // Ignore storage write error
  }
}

/**
 * Parses shared Mana Grocery WhatsApp/text lines (or plain "Name - Qty" lines)
 * into GroceryItem objects for simple Method A import.
 */
export function parseImportedGroceryText(rawText: string): GroceryItem[] {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  let currentCat = 'Imported';
  const imported: GroceryItem[] = [];

  for (const line of lines) {
    if (
      line.startsWith('🛒') ||
      line.startsWith('📅') ||
      line.startsWith('💰') ||
      line.startsWith('Progress:') ||
      line.startsWith('Total Est')
    ) {
      continue;
    }

    if (line.endsWith(':') && !line.includes('–') && !line.includes('—')) {
      currentCat = line.replace(/^[^\p{L}\p{N}]+/u, '').replace(/:$/, '').trim() || 'Imported';
      continue;
    }

    const isPurchased = line.startsWith('☑') || line.startsWith('[✓]') || line.startsWith('[x]');
    const cleaned = line
      .replace(/^[☐☑✓]\s*/u, '')
      .replace(/^\[[✓x\s]?\]\s*/i, '')
      .replace(/^\d+\.\s*/, '')
      .trim();

    if (!cleaned) continue;

    let price = 0;
    let withoutPrice = cleaned;
    const priceMatch = cleaned.match(/[—–-]\s*₹\s*([\d,]+(?:\.\d+)?)\s*$/);
    if (priceMatch) {
      price = Number(priceMatch[1].replace(/,/g, '')) || 0;
      withoutPrice = cleaned.slice(0, priceMatch.index).trim();
    }

    const parts = withoutPrice.split(/\s*[—–-]\s*/);
    let namePart = withoutPrice;
    let qty = '1 kg';
    if (parts.length >= 2) {
      qty = parts[parts.length - 1].trim() || '1 kg';
      namePart = parts.slice(0, parts.length - 1).join(' - ').trim();
    }

    let te = namePart;
    let en = namePart;
    const parenMatch = namePart.match(/^(.+?)\s*\(([^)]+)\)\s*$/);
    if (parenMatch) {
      const first = parenMatch[1].trim();
      const second = parenMatch[2].trim();
      const hasTeluguFirst = /[\u0C00-\u0C7F]/.test(first);
      if (hasTeluguFirst) {
        te = first;
        en = second;
      } else {
        en = first;
        te = second;
      }
    }

    if (!te && !en) continue;

    imported.push({
      id: createUniqueId(),
      te,
      en,
      qty: qty.slice(0, 40),
      price: Number.isFinite(price) && price >= 0 ? price : 0,
      purchased: isPurchased,
      cat: currentCat.slice(0, 80),
      createdAt: new Date().toISOString(),
    });
  }

  return imported;
}
