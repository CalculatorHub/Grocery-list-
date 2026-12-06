import { useMemo, useState } from 'react';
import { Check, LogOut } from 'lucide-react';
import { GroceryItem, LanguageCode } from '../types/grocery';

interface ShoppingModeViewProps {
  lang: LanguageCode;
  items: GroceryItem[];
  onTogglePurchased: (id: string) => void;
  onExit: () => void;
}

export function ShoppingModeView({
  lang,
  items,
  onTogglePurchased,
  onExit,
}: ShoppingModeViewProps) {
  const [showPendingOnly, setShowPendingOnly] = useState(false);

  const total = items.length;
  const purchasedCount = items.filter((i) => i.purchased).length;
  const pendingCount = total - purchasedCount;
  const progress = total > 0 ? Math.round((purchasedCount / total) * 100) : 0;

  const visibleItems = useMemo(() => {
    const base = showPendingOnly ? items.filter((i) => !i.purchased) : items;
    // Show pending items first so shoppers see what remains, then purchased items below
    return [...base].sort((a, b) => Number(a.purchased) - Number(b.purchased));
  }, [items, showPendingOnly]);

  return (
    <div className="min-h-screen bg-[#f6f9f6] dark:bg-[#0b130f] text-[#142018] dark:text-[#e7efe9] flex flex-col">
      {/* Focused Shopping Header */}
      <header className="sticky top-0 z-30 bg-white dark:bg-[#101c16] border-b border-[#dce5dd] dark:border-[#22352a] px-4 py-3.5 shadow-xs">
        <div className="max-w-3xl mx-auto flex flex-col gap-3">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h1 className="text-lg sm:text-xl font-bold text-[#146c43] dark:text-[#44c783]">
                {lang === 'te' ? 'షాపింగ్ మోడ్ (Shopping Mode)' : 'Family Shopping Mode'}
              </h1>
              <p className="text-xs sm:text-sm text-[#526658] dark:text-[#96ab9c] tabular-nums">
                {lang === 'te'
                  ? `కొన్నవి: ${purchasedCount} / ${total} · మిగిలినవి: ${pendingCount}`
                  : `Purchased: ${purchasedCount} / ${total} · Pending: ${pendingCount}`}
              </p>
            </div>

            <button
              type="button"
              onClick={onExit}
              className="min-h-[46px] px-4 rounded-xl bg-[#f3f6f4] dark:bg-[#1a2b22] border border-[#d6e0d8] dark:border-[#2a4033] text-sm font-bold text-[#142018] dark:text-[#e7efe9] inline-flex items-center gap-2 hover:bg-[#e6eee9] dark:hover:bg-[#22382c] whitespace-nowrap shrink-0"
            >
              <LogOut className="w-4 h-4" aria-hidden="true" />
              <span>{lang === 'te' ? 'బయటకు వెళ్ళు' : 'Exit Shopping Mode'}</span>
            </button>
          </div>

          {/* Progress Bar + Pending Filter */}
          <div className="flex items-center gap-3">
            <div className="flex-1 flex flex-col gap-1">
              <div className="h-3 w-full rounded-full bg-[#e4ede6] dark:bg-[#1c2e24] overflow-hidden">
                <div
                  className="h-full rounded-full bg-[#146c43] dark:bg-[#34b373] transition-all duration-200"
                  style={{ width: `${progress}%` }}
                />
              </div>
            </div>
            <span className="font-mono text-sm font-bold tabular-nums text-[#146c43] dark:text-[#44c783] shrink-0">
              {progress}%
            </span>
            <button
              type="button"
              onClick={() => setShowPendingOnly((prev) => !prev)}
              className={`min-h-[40px] px-3 rounded-xl text-xs font-bold border transition-colors whitespace-nowrap shrink-0 ${
                showPendingOnly
                  ? 'bg-[#146c43] text-white border-[#146c43] dark:bg-[#2ea066] dark:text-[#07160e]'
                  : 'bg-white dark:bg-[#16241c] text-[#142018] dark:text-[#e7efe9] border-[#d6e0d8] dark:border-[#2a4033]'
              }`}
            >
              {showPendingOnly
                ? lang === 'te'
                  ? 'అన్నీ చూపు'
                  : 'Show All'
                : lang === 'te'
                ? 'మిగిలినవి మాత్రమే'
                : 'Pending Only'}
            </button>
          </div>
        </div>
      </header>

      {/* Large Tap-Friendly Checklist */}
      <main className="flex-1 max-w-3xl w-full mx-auto px-4 py-5 flex flex-col gap-3">
        {visibleItems.length === 0 ? (
          <div className="rounded-2xl bg-white dark:bg-[#131f18] border border-[#dce5dd] dark:border-[#23352a] p-10 text-center flex flex-col items-center gap-3">
            <p className="text-lg font-bold text-[#146c43] dark:text-[#44c783]">
              {lang === 'te'
                ? 'అన్ని సరుకులూ కొనుగోలు పూర్తయ్యాయి!'
                : 'All grocery items are marked purchased!'}
            </p>
            <button
              type="button"
              onClick={onExit}
              className="min-h-[48px] px-6 rounded-xl bg-[#146c43] text-white dark:bg-[#2ea066] dark:text-[#07160e] text-base font-bold"
            >
              {lang === 'te' ? 'నా జాబితాకు వెళ్ళండి' : 'Return to My List'}
            </button>
          </div>
        ) : (
          visibleItems.map((item) => (
            <button
              key={item.id}
              type="button"
              role="checkbox"
              aria-checked={item.purchased}
              onClick={() => onTogglePurchased(item.id)}
              className={`w-full text-left rounded-2xl border p-4 sm:p-5 flex items-center gap-4 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#146c43] ${
                item.purchased
                  ? 'bg-[#e6f6ec] dark:bg-[#142e20] border-[#a7dfc0] dark:border-[#26573b]'
                  : 'bg-white dark:bg-[#131f18] border-[#dce5dd] dark:border-[#23352a] active:scale-[0.99]'
              }`}
            >
              <span
                className={`w-9 h-9 rounded-xl border-2 flex items-center justify-center shrink-0 transition-colors ${
                  item.purchased
                    ? 'bg-[#146c43] border-[#146c43] text-white dark:bg-[#2ea066] dark:border-[#2ea066] dark:text-[#07160e]'
                    : 'bg-white dark:bg-[#1a2a21] border-[#8aa192] dark:border-[#415c4b]'
                }`}
              >
                {item.purchased && <Check className="w-6 h-6 stroke-[3]" />}
              </span>

              <div className="min-w-0 flex-1">
                <p
                  className={`text-lg sm:text-xl font-bold leading-snug ${
                    item.purchased
                      ? 'line-through text-[#4f6d5a] dark:text-[#7da38b]'
                      : 'text-[#142018] dark:text-[#e7efe9]'
                  }`}
                >
                  {lang === 'te' ? item.te || item.en : item.en || item.te}
                </p>
                {item.te && item.en && item.te !== item.en && (
                  <p className="text-sm text-[#526658] dark:text-[#96ab9c] mt-0.5">
                    {lang === 'te' ? item.en : item.te}
                  </p>
                )}
              </div>

              <div className="text-right shrink-0">
                <span className="inline-block font-mono text-base sm:text-lg font-bold text-[#146c43] dark:text-[#44c783] tabular-nums">
                  {item.qty}
                </span>
                {item.price > 0 && (
                  <span className="block font-mono text-xs text-[#526658] dark:text-[#96ab9c] tabular-nums mt-0.5">
                    ₹{item.price.toLocaleString('en-IN')}
                  </span>
                )}
              </div>
            </button>
          ))
        )}
      </main>
    </div>
  );
}
