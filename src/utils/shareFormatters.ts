import { GroceryItem, LanguageCode } from '../types/grocery';
import { formatMonthLabel } from './storage';

const CATEGORY_EMOJI: Array<[RegExp, string]> = [
  [/veg|fruit|produce/i, '🥬'],
  [/dairy|milk|egg|meat|fish/i, '🥛'],
  [/bakery|bread|cake|batter/i, '🍞'],
  [/oil|ghee|masala|spice/i, '🫙'],
  [/atta|rice|dal|grain|pulse/i, '🌾'],
  [/dry|cereal/i, '🥜'],
  [/kitchen|clean|household/i, '🧼'],
  [/beverage|tea|coffee|drink/i, '☕'],
  [/snack|namkeen|chip|biscuit|cookie|sweet|chocolate|ice/i, '🍪'],
  [/sauce|spread|gourmet|frozen|instant/i, '🥫'],
];

function getCategoryEmoji(cat: string): string {
  for (const [pattern, emoji] of CATEGORY_EMOJI) {
    if (pattern.test(cat)) return emoji;
  }
  return '🛒';
}

export function formatShareableGroceryText(
  items: GroceryItem[],
  monthKey: string,
  lang: LanguageCode,
  monthlyBudget: number,
  shareUrl?: string
): string {
  const monthLabel = formatMonthLabel(monthKey, lang);
  const titleLine =
    lang === 'te'
      ? '🛒 మన కిరాణా – నా సరుకుల జాబితా'
      : '🛒 Mana Grocery – My Grocery List';

  const grouped = new Map<string, GroceryItem[]>();
  for (const item of items) {
    const key = item.cat || 'Other';
    const list = grouped.get(key) || [];
    list.push(item);
    grouped.set(key, list);
  }

  const sections: string[] = [];
  for (const [category, catItems] of grouped.entries()) {
    const emoji = getCategoryEmoji(category);
    const lines = catItems.map((item) => {
      const box = item.purchased ? '☑' : '☐';
      const name =
        lang === 'te'
          ? item.te && item.en && item.te !== item.en
            ? `${item.te} (${item.en})`
            : item.te || item.en
          : item.en || item.te;
      const statusLabel = item.purchased
        ? lang === 'te'
          ? 'కొనుగోలు చేసినవి'
          : 'Purchased'
        : lang === 'te'
        ? 'కొనవలసినవి'
        : 'Pending';
      const priceSuffix = item.price > 0 ? ` — ₹${item.price}` : '';
      return `${box} ${name} – ${item.qty}${priceSuffix} [${statusLabel}]`;
    });
    sections.push(`${emoji} ${category}:\n${lines.join('\n')}`);
  }

  const totalItems = items.length;
  const purchasedCount = items.filter((i) => i.purchased).length;
  const pendingCount = totalItems - purchasedCount;
  const totalSpend = items.reduce((sum, i) => sum + (Number(i.price) || 0), 0);
  const remainingBudget = monthlyBudget - totalSpend;

  const footerLines: string[] = [];
  if (totalSpend > 0) {
    footerLines.push(
      lang === 'te'
        ? `💰 అంచనా మొత్తం: ₹${totalSpend.toLocaleString('en-IN')}`
        : `💰 Estimated Total: ₹${totalSpend.toLocaleString('en-IN')}`
    );
  }
  if (monthlyBudget > 0) {
    footerLines.push(
      lang === 'te'
        ? `📊 నెలవారీ బడ్జెట్: ₹${monthlyBudget.toLocaleString('en-IN')} | మిగిలినది: ₹${remainingBudget.toLocaleString('en-IN')}`
        : `📊 Monthly Budget: ₹${monthlyBudget.toLocaleString('en-IN')} | Remaining: ₹${remainingBudget.toLocaleString('en-IN')}`
    );
  }
  footerLines.push(
    lang === 'te'
      ? `✅ కొనుగోలు చేసినవి: ${purchasedCount} | ⏳ కొనవలసినవి: ${pendingCount} (మొత్తం: ${totalItems})`
      : `✅ Purchased: ${purchasedCount} | ⏳ Pending: ${pendingCount} (Total: ${totalItems})`
  );

  if (shareUrl) {
    footerLines.push(
      lang === 'te'
        ? `🔗 లైవ్ ఫ్యామిలీ లింక్: ${shareUrl}`
        : `🔗 Live Family List: ${shareUrl}`
    );
  }

  return [titleLine, `📅 ${monthLabel}`, '', ...sections, '', ...footerLines].join('\n');
}

export function buildWhatsAppShareUrl(message: string): string {
  return `https://wa.me/?text=${encodeURIComponent(message)}`;
}
