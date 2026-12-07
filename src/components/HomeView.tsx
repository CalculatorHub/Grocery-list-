import { ArrowRight, Calendar, ChevronRight } from 'lucide-react';
import { GroceryItem, LanguageCode } from '../types/grocery';
import { formatMonthLabel } from '../utils/storage';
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
    <div className="flex flex-col gap-6">
      {/* Attractive Promotional Grocery Banner Card */}
      {!isDrilledIn && (
        <section className="rounded-3xl bg-gradient-to-br from-[#E6F7ED] via-[#DCF4E5] to-[#C8EAD6] dark:from-[#13261B] dark:via-[#172E21] dark:to-[#1E3B2B] border border-[#C3E7D1] dark:border-[#284C37] p-4 sm:p-6 shadow-[0_6px_22px_rgba(8,120,73,0.08)] overflow-hidden">
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4">
            <div className="min-w-0 flex-1 flex flex-col gap-2.5">
              <div>
                <h2 className="text-lg sm:text-2xl font-extrabold tracking-tight text-[#17251E] dark:text-[#E7EFE9] leading-snug">
                  {lang === 'te'
                    ? 'తాజా & ఆరోగ్యకరమైన సరుకులు'
                    : 'Fresh & Healthy Groceries'}
                </h2>
                <p className="text-xs sm:text-sm font-medium text-[#3B5948] dark:text-[#A4C6B1] mt-1">
                  {lang === 'te'
                    ? 'మీ నెలవారీ కిరాణా జాబితాను సులభంగా సిద్ధం చేసుకోండి'
                    : 'Planned with care for your kitchen & family'}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => onSelectCategory('fruits-veggies')}
                  className="min-h-[42px] px-4 rounded-xl bg-[#087849] hover:bg-[#06623B] text-white dark:bg-[#2EA066] dark:text-[#07160E] text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 shadow-xs transition-all whitespace-nowrap"
                >
                  <span>{lang === 'te' ? 'ఇప్పుడే చూడండి' : 'Shop Now'}</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </button>

                <PWAInstallButton
                  lang={lang}
                  apkDownloadUrl={apkDownloadUrl}
                  apkSha256={apkSha256}
                  onNotify={onValidationError}
                />
              </div>
            </div>

            <div className="w-full sm:w-44 md:w-52 h-32 sm:h-36 shrink-0 rounded-2xl overflow-hidden border border-white/80 dark:border-[#2D553F] shadow-sm bg-white/60 dark:bg-[#13241B]">
              <img
                src="/src/assets/images/hero_fresh_basket_1796622972654.jpg"
                alt="Fresh vegetables woven basket"
                className="w-full h-full object-cover"
              />
            </div>
          </div>
        </section>
      )}

      {/* Full Search + Unified 4-Column Categories + Popular + Recently Purchased */}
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

      {/* My Recent List Summary Card */}
      {!isDrilledIn && (
        <section className="flex flex-col gap-2.5">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-base sm:text-lg font-bold tracking-tight text-[#17251E] dark:text-[#E7EFE9]">
              {lang === 'te' ? 'నా తాజా జాబితా (My Recent List)' : 'My Recent List'}
            </h2>
            <button
              type="button"
              onClick={onGoToList}
              className="min-h-[34px] px-2.5 rounded-lg text-xs sm:text-sm font-semibold text-[#087849] dark:text-[#44C783] hover:bg-[#E6F7ED] dark:hover:bg-[#183022]"
            >
              {lang === 'te' ? 'అన్నీ చూడండి →' : 'View All →'}
            </button>
          </div>

          <button
            type="button"
            onClick={onGoToList}
            className="w-full text-left rounded-2xl bg-white dark:bg-[#131F18] border border-[#DCE8E0] dark:border-[#23352A] hover:border-[#9AD7B4] p-4 flex items-center justify-between gap-3 shadow-[0_2px_10px_rgba(8,120,73,0.05)] transition-all"
          >
            <div className="flex items-center gap-3.5 min-w-0">
              <span className="w-11 h-11 rounded-2xl bg-[#E6F7ED] dark:bg-[#193827] text-[#087849] dark:text-[#44C783] inline-flex items-center justify-center shrink-0">
                <Calendar className="w-5 h-5" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="text-sm sm:text-base font-bold text-[#17251E] dark:text-[#E7EFE9] truncate">
                  {formatMonthLabel(monthKey, lang)}
                </p>
                <p className="text-xs text-[#526658] dark:text-[#96AB9C] mt-0.5 tabular-nums truncate">
                  {lang === 'te'
                    ? `₹${totalSpend.toLocaleString('en-IN')} అంచనా · ${items.length} సరుకులు (${pendingCount} కొనాల్సినవి)`
                    : `₹${totalSpend.toLocaleString('en-IN')} Est. · ${items.length} Items (${pendingCount} Pending)`}
                </p>
              </div>
            </div>
            <ChevronRight className="w-5 h-5 text-[#526658] dark:text-[#96AB9C] shrink-0" aria-hidden="true" />
          </button>
        </section>
      )}
    </div>
  );
}
