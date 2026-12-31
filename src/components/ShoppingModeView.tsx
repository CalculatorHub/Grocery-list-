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
    <div className="ios-ambient-bg min-h-screen text-[#0E1525] dark:text-[#F6F8FC] flex flex-col">
      <header className="sticky top-0 z-30 ios-glass-header px-4 py-3.5">
        <div className="max-w-3xl mx-auto flex flex-col gap-3">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h1 className="text-lg sm:text-xl font-bold text-[#157A33] dark:text-[#5CE087]">
                {lang === 'te' ? 'షాపింగ్ మోడ్' : 'Shopping Mode'}
              </h1>
              <p className="text-xs sm:text-sm text-[#465066] dark:text-[#B4BDD0] tabular-nums">
                {lang === 'te'
                  ? `కొనుగోలు చేసినవి: ${purchasedCount} / ${total} · కొనవలసినవి: ${pendingCount}`
                  : `Purchased: ${purchasedCount} / ${total} · Pending: ${pendingCount}`}
              </p>
            </div>

            <button
              type="button"
              onClick={onExit}
              className="min-h-[44px] px-4 rounded-full ios-btn-glass text-sm font-bold text-[#0E1525] dark:text-[#F6F8FC] inline-flex items-center gap-2 hover:border-[#16883B]/40 whitespace-nowrap shrink-0"
            >
              <LogOut className="w-4 h-4" aria-hidden="true" />
              <span>{lang === 'te' ? 'బయటకు వెళ్ళు' : 'Exit'}</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="flex-1 min-w-[140px] flex flex-col gap-1">
              <div className="h-3 w-full rounded-full bg-black/[0.06] dark:bg-white/[0.1] overflow-hidden">
                <div
                  className="h-full rounded-full bg-[#34C759] dark:bg-[#30D158] transition-all duration-200"
                  style={{ width: `${progress}%` }}
                />
              </div>
            </div>
            <span className="font-mono text-sm font-bold tabular-nums text-[#157A33] dark:text-[#5CE087] shrink-0">
              {progress}%
            </span>
            <button
              type="button"
              onClick={() => setShowPendingOnly((prev) => !prev)}
              className={`min-h-[44px] px-4 rounded-full text-xs font-bold transition-all whitespace-nowrap shrink-0 ${
                showPendingOnly
                  ? 'ios-btn-primary'
                  : 'ios-btn-glass text-[#0E1525] dark:text-[#F6F8FC]'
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

      <main className="flex-1 max-w-3xl w-full mx-auto px-3.5 sm:px-4 py-4 flex flex-col gap-2.5">
        {visibleItems.length === 0 ? (
          <div className="ios-glass rounded-[26px] p-10 text-center flex flex-col items-center gap-3">
            <p className="text-lg font-bold text-[#166A2D] dark:text-[#6EE792]">
              {lang === 'te'
                ? 'అన్ని సరుకులూ కొనుగోలు పూర్తయ్యాయి!'
                : 'All grocery items are marked purchased!'}
            </p>
            <button
              type="button"
              onClick={onExit}
              className="min-h-[46px] px-6 rounded-full ios-btn-primary text-sm font-bold"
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
              className={`w-full text-left rounded-[22px] border p-4 sm:p-5 flex items-center gap-3.5 sm:gap-4 transition-all active:scale-[0.99] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#189942] dark:focus-visible:ring-[#5CE087] ${
                item.purchased
                  ? 'bg-[#34C759]/14 dark:bg-[#30D158]/18 border-[#34C759]/35 dark:border-[#30D158]/40 backdrop-blur-lg'
                  : 'ios-glass'
              }`}
            >
              <span
                className={`w-9 h-9 rounded-full border-2 flex items-center justify-center shrink-0 transition-all duration-150 ${
                  item.purchased
                    ? 'animate-check-pop bg-[#34C759] border-[#34C759] text-white dark:bg-[#30D158] dark:border-[#30D158] dark:text-[#051B0C]'
                    : 'bg-white/80 dark:bg-white/[0.08] border-[#8E8E93] dark:border-[#A1A7B5]'
                }`}
              >
                {item.purchased && <Check className="w-5 h-5 stroke-[3]" />}
              </span>

              <div className="min-w-0 flex-1">
                <p
                  className={`text-base sm:text-xl font-bold leading-snug break-words ${
                    item.purchased
                      ? 'line-through text-[#465066] dark:text-[#B4BDD0]'
                      : 'text-[#0E1525] dark:text-[#F6F8FC]'
                  }`}
                >
                  {lang === 'te' ? item.te || item.en : item.en || item.te}
                </p>
                {item.te && item.en && item.te !== item.en && (
                  <p className="text-xs sm:text-sm text-[#465066] dark:text-[#B4BDD0] mt-0.5 break-words">
                    {lang === 'te' ? item.en : item.te}
                  </p>
                )}
              </div>

              <div className="text-right shrink-0">
                <span className="inline-block font-mono text-base sm:text-lg font-bold text-[#157A33] dark:text-[#5CE087] tabular-nums">
                  {item.qty}
                </span>
                {item.price > 0 && (
                  <span className="block font-mono text-xs text-[#465066] dark:text-[#B4BDD0] tabular-nums mt-0.5">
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
