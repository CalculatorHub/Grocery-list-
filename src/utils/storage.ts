import { GroceryItem, LanguageCode } from '../types/grocery';

export function getCurrentMonthKey(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  return `${year}-${month}`;
}

export function getMonthlyStorageKey(monthStr: string = getCurrentMonthKey()): string {
  return `manaGrocery_${monthStr}`;
}

export function getMonthlyBudgetKey(monthStr: string = getCurrentMonthKey()): string {
  return `manaGrocery_budget_${monthStr}`;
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
  if (typeof window !== 'undefined' && window.crypto && typeof window.crypto.randomUUID === 'function') {
    return window.crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export interface StorageReadResult {
  items: GroceryItem[];
  error: boolean;
}

export function getStoredItems(monthStr: string): StorageReadResult {
  const key = getMonthlyStorageKey(monthStr);
  try {
    let raw = localStorage.getItem(key);

    if (!raw && monthStr === '2026-12') {
      const legacyRaw = localStorage.getItem('manaGrocery_dec2026');
      if (legacyRaw) {
        const legacyParsed = JSON.parse(legacyRaw);
        if (Array.isArray(legacyParsed)) {
          localStorage.setItem(key, JSON.stringify(legacyParsed));
          raw = legacyRaw;
        }
      }
    }

    if (!raw) return { items: [], error: false };
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      throw new Error('Invalid grocery data');
    }

    const sanitized: GroceryItem[] = parsed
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

    return { items: sanitized, error: false };
  } catch (error) {
    console.error('Unable to read grocery list:', error);
    return { items: [], error: true };
  }
}

export function saveStoredItems(monthStr: string, items: GroceryItem[]): boolean {
  try {
    localStorage.setItem(getMonthlyStorageKey(monthStr), JSON.stringify(items));
    return true;
  } catch (error) {
    console.error('Unable to save grocery list:', error);
    return false;
  }
}

export function getMonthlyBudget(monthStr: string): number {
  try {
    const raw = localStorage.getItem(getMonthlyBudgetKey(monthStr));
    if (!raw) return 5000;
    const parsed = Number(raw);
    return Number.isFinite(parsed) && parsed >= 0 ? parsed : 5000;
  } catch {
    return 5000;
  }
}

export function saveMonthlyBudget(monthStr: string, budget: number): void {
  try {
    const safe = Number.isFinite(budget) && budget >= 0 ? Math.min(10000000, budget) : 0;
    localStorage.setItem(getMonthlyBudgetKey(monthStr), String(safe));
  } catch {
    // Ignore storage write error
  }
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
    // Skip summary / header lines
    if (
      line.startsWith('🛒') ||
      line.startsWith('📅') ||
      line.startsWith('💰') ||
      line.startsWith('Progress:') ||
      line.startsWith('Total Est')
    ) {
      continue;
    }

    // Category header like "🥬 Vegetables:" or "🌾 Groceries:"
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

    // Extract optional trailing price like "— ₹120" or "- ₹120"
    let price = 0;
    let withoutPrice = cleaned;
    const priceMatch = cleaned.match(/[—–-]\s*₹\s*([\d,]+(?:\.\d+)?)\s*$/);
    if (priceMatch) {
      price = Number(priceMatch[1].replace(/,/g, '')) || 0;
      withoutPrice = cleaned.slice(0, priceMatch.index).trim();
    }

    // Split name & qty by last em-dash / en-dash / hyphen
    const parts = withoutPrice.split(/\s*[—–-]\s*/);
    let namePart = withoutPrice;
    let qty = '1 kg';
    if (parts.length >= 2) {
      qty = parts[parts.length - 1].trim() || '1 kg';
      namePart = parts.slice(0, parts.length - 1).join(' - ').trim();
    }

    // Check bilingual format "Telugu (English)" or "English (Telugu)"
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
