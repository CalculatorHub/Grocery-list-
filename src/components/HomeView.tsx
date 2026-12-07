import { ArrowRight } from 'lucide-react';
import { GroceryItem, LanguageCode } from '../types/grocery';
import { CategoriesView } from './CategoriesView';
import { PWAInstallButton } from './PWAInstallButton';

interface HomeViewProps {
  lang: LanguageCode;
  monthKey: string;
  items: GroceryItem[];
  selectedCategoryId: string | null;
  searchQuery: string;
  apkDownloadUrl?: string;
  apkSha256?: string;
  onSelectCategory: (categoryId: string | null) => void;
  onSearchChange: (q: string) => void;
  onGoToList: () => void;
  onAddItem: (te: string, en: string, qty: string, price: number, category: string) => boolean;
  onOpenCustomModal: () => void;
  onValidationError: (message: string) => void;
}

export function HomeView({
  lang,
  monthKey,
  items,
  selectedCategoryId,
  searchQuery,
  apkDownloadUrl,
  apkSha256,
  onSelectCategory,
  onSearchChange,
  onGoToList,
  onAddItem,
  onOpenCustomModal,
  onValidationError,
}: HomeViewProps) {
  const isDrilledIn = Boolean(selectedCategoryId || searchQuery.trim());
  const totalSpend = items.reduce((s, i) => s + (Number(i.price) || 0), 0);
  const pendingCount = items.filter((i) => !i.purchased).length;

  return (
    <div className="flex flex-col gap-7">
      {/* Monthly Basket Summary Hero Card (shown on main Home overview) */}
      {!isDrilledIn && (
        <section className="rounded-2xl bg-[#f3f8f4] dark:bg-[#131f18] border border-[#dce5dd] dark:border-[#23352a] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="min-w-0">
            <p className="text-sm font-medium text-[#425749] dark:text-[#b2c7b9] tabular-nums">
              {lang === 'te'
                ? `${items.length} సరుకులు జాబితాలో ఉన్నాయి · ${pendingCount} కొనాల్సినవి · అంచనా ₹${totalSpend.toLocaleString('en-IN')}`
                : `${items.length} items in list · ${pendingCount} remaining · Est. ₹${totalSpend.toLocaleString('en-IN')}`}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <PWAInstallButton
              lang={lang}
              apkDownloadUrl={apkDownloadUrl}
              apkSha256={apkSha256}
              onNotify={onValidationError}
            />
            <button
              type="button"
              onClick={onGoToList}
              className="min-h-[44px] px-4 rounded-xl bg-[#146c43] text-white dark:bg-[#2ea066] dark:text-[#07160e] text-sm font-semibold inline-flex items-center justify-center gap-1.5 hover:opacity-95 whitespace-nowrap shrink-0"
            >
              <span>{lang === 'te' ? 'నా జాబితా చూడండి' : 'Open My List'}</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </section>
      )}

      {/* Full Search + 16-Category Grid + Category Items Drill-Down */}
      <CategoriesView
        lang={lang}
        items={items}
        selectedCategoryId={selectedCategoryId}
        searchQuery={searchQuery}
        onSelectCategory={onSelectCategory}
        onSearchChange={onSearchChange}
        onAddItem={onAddItem}
        onOpenCustomModal={onOpenCustomModal}
        onValidationError={onValidationError}
      />
    </div>
  );
}
