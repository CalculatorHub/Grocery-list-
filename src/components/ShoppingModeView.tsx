import { useMemo, useState } from 'react';
import { Check, LogOut } from 'lucide-react';
import { GroceryItem, LanguageCode } from '../types/grocery';
import { AppFooter } from './AppFooter';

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
    return [...base].sort((a, b) => Number(a.purchased) - Number(b.purchased));
  }, [items, showPendingOnly]);

  return (
    <div className="min-h-screen bg-[#F7F9F7] dark:bg-[#121A16] text-[#202B24] dark:text-[#F4F7F4] flex flex-col">
      <header className="sticky top-0 z-30 bg-white dark:bg-[#1D2922] border-b border-[#E5EAE6] dark:border-[#344239] px-4 py-3.5">
        <div className="max-w-3xl mx-auto flex flex-col gap-3">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h1 className="text-lg sm:text-xl font-bold text-[#16834A] dark:text-[#42B875]">
                {lang === 'te' ? 'షాపింగ్ మోడ్' : 'Shopping Mode'}
              </h1>
              <p className="text-xs sm:text-sm text-[#5E6B63] dark:text-[#AAB7AE] tabular-nums">
                {lang === 'te'
                  ? `కొనుగోలు చేసినవి: ${purchasedCount} / ${total} · కొనవలసినవి: ${pendingCount}`
                  : `Purchased: ${purchasedCount} / ${total} · Pending: ${pendingCount}`}
              </p>
            </div>

            <button
              type="button"
              onClick={onExit}
              className="min-h-[44px] px-4 rounded-xl bg-[#F7F9F7] dark:bg-[#121A16] border border-[#E5EAE6] dark:border-[#344239] text-sm font-bold text-[#202B24] dark:text-[#F4F7F4] inline-flex items-center gap-2 hover:bg-[#E8F5EC] dark:hover:bg-[#24342B] whitespace-nowrap shrink-0"
            >
              <LogOut className="w-4 h-4" aria-hidden="true" />
              <span>{lang === 'te' ? 'బయటకు వెళ్ళు' : 'Exit'}</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="flex-1 min-w-[140px] flex flex-col gap-1">
              <div className="h-3 w-full rounded-full bg-[#E8F5EC] dark:bg-[#121A16] overflow-hidden">
                <div
                  className="h-full rounded-full bg-[#219653] dark:bg-[#42B875] transition-all duration-200"
                  style={{ width: `${progress}%` }}
                />
              </div>
            </div>
            <span className="font-mono text-sm font-bold tabular-nums text-[#16834A] dark:text-[#42B875] shrink-0">
              {progress}%
            </span>
            <button
              type="button"
              onClick={() => setShowPendingOnly((prev) => !prev)}
              className={`min-h-[44px] px-3.5 rounded-xl text-xs font-bold border transition-colors whitespace-nowrap shrink-0 ${
                showPendingOnly
                  ? 'bg-[#16834A] text-white border-[#16834A] dark:bg-[#42B875] dark:text-[#0C1B12]'
                  : 'bg-white dark:bg-[#121A16] text-[#202B24] dark:text-[#F4F7F4] border-[#E5EAE6] dark:border-[#344239]'
              }`}
            >
              {showPendingOnly
                ? lang === 'te'
                  ? 'అన్నీ చూపు'
                  : 'Show All'
                : lang === 'te'
                ? 'కొనవలసినవి మాత్రమే'
                : 'Pending Only'}
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-3xl w-full mx-auto px-4 py-5 flex flex-col gap-3">
        {visibleItems.length === 0 ? (
          <div className="rounded-2xl bg-white dark:bg-[#1D2922] border border-[#E5EAE6] dark:border-[#344239] p-10 text-center flex flex-col items-center gap-3">
            <p className="text-lg font-bold text-[#16834A] dark:text-[#42B875]">
              {lang === 'te'
                ? 'అన్ని సరుకులూ కొనుగోలు పూర్తయ్యాయి!'
                : 'All grocery items are marked purchased!'}
            </p>
            <button
              type="button"
              onClick={onExit}
              className="min-h-[46px] px-6 rounded-xl bg-[#16834A] text-white dark:bg-[#42B875] dark:text-[#0C1B12] text-sm font-bold"
            >
              {lang === 'te' ? 'నా సరుకుల జాబితాకు వెళ్ళండి' : 'Return to My Grocery List'}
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
              className={`w-full text-left rounded-2xl border p-4 sm:p-5 flex items-center gap-3.5 sm:gap-4 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#16834A] ${
                item.purchased
                  ? 'bg-[#E8F5EC] dark:bg-[#192D22] border-[#B8E2C8] dark:border-[#2C543E]'
                  : 'bg-white dark:bg-[#1D2922] border-[#E5EAE6] dark:border-[#344239] active:scale-[0.99]'
              }`}
            >
              <span
                className={`w-9 h-9 rounded-xl border-2 flex items-center justify-center shrink-0 transition-all duration-150 ${
                  item.purchased
                    ? 'animate-check-pop bg-[#219653] border-[#219653] text-white dark:bg-[#42B875] dark:border-[#42B875] dark:text-[#0C1B12]'
                    : 'bg-white dark:bg-[#121A16] border-[#78847C] dark:border-[#AAB7AE]'
                }`}
              >
                {item.purchased && <Check className="w-6 h-6 stroke-[3]" />}
              </span>

              <div className="min-w-0 flex-1">
                <p
                  className={`text-base sm:text-xl font-bold leading-snug break-words ${
                    item.purchased
                      ? 'line-through text-[#5E6B63] dark:text-[#AAB7AE]'
                      : 'text-[#202B24] dark:text-[#F4F7F4]'
                  }`}
                >
                  {lang === 'te' ? item.te || item.en : item.en || item.te}
                </p>
                {item.te && item.en && item.te !== item.en && (
                  <p className="text-xs sm:text-sm text-[#5E6B63] dark:text-[#AAB7AE] mt-0.5 break-words">
                    {lang === 'te' ? item.en : item.te}
                  </p>
                )}
              </div>

              <div className="text-right shrink-0">
                <span className="inline-block font-mono text-base sm:text-lg font-bold text-[#16834A] dark:text-[#42B875] tabular-nums">
                  {item.qty}
                </span>
                {item.price > 0 && (
                  <span className="block font-mono text-xs text-[#5E6B63] dark:text-[#AAB7AE] tabular-nums mt-0.5">
                    ₹{item.price.toLocaleString('en-IN')}
                  </span>
                )}
              </div>
            </button>
          ))
        )}
      </main>
      <AppFooter className="mt-4" />
    </div>
  );
}
