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
    <div className="flex flex-col gap-5">
      {/* Compact Fresh Grocery Hero Card */}
      {!isDrilledIn && (
        <section className="rounded-2xl bg-gradient-to-br from-[#ECF9F1] via-[#E2F5EA] to-[#D1EEDF] dark:from-[#13261B] dark:via-[#162C20] dark:to-[#1B3728] border border-[#BFE4CE] dark:border-[#284C37] p-4 sm:p-5 shadow-[0_4px_18px_rgba(15,118,74,0.06)] overflow-hidden">
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3.5 sm:gap-5">
            <div className="min-w-0 flex-1 flex flex-col gap-2">
              <div>
                <h2 className="text-lg sm:text-xl font-extrabold tracking-tight text-[#112219] dark:text-[#EBF3EE] leading-snug text-balance">
                  {lang === 'te'
                    ? 'తాజా & ఆరోగ్యకరమైన సరుకులు'
                    : 'Fresh & Healthy Groceries'}
                </h2>
                <p className="text-xs sm:text-sm font-medium text-[#2F4F3D] dark:text-[#A4C6B1] mt-0.5 leading-relaxed">
                  {lang === 'te'
                    ? 'మీ నెలవారీ కిరాణా జాబితాను సులభంగా సిద్ధం చేసుకోండి'
                    : 'Planned with care for your kitchen & family'}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-0.5">
                <button
                  type="button"
                  onClick={() => onSelectCategory('fruits-veggies')}
                  className="min-h-[40px] px-4 rounded-xl bg-[#0F764A] hover:bg-[#0B5D3A] text-white dark:bg-[#2EA066] dark:text-[#07160E] text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 shadow-xs transition-all duration-150 active:scale-[0.98] whitespace-nowrap"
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

            <div className="w-full sm:w-40 md:w-44 h-28 sm:h-30 shrink-0 rounded-xl overflow-hidden border border-white/85 dark:border-[#2D553F] shadow-xs bg-white/70 dark:bg-[#13241B]">
              <img
                src="/src/assets/images/hero_fresh_basket_1796622972654.jpg"
                alt="Fresh vegetables woven basket"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
          </div>
        </section>
      )}

      {/* Full Search + Unified Categories + Popular + Recently Purchased */}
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
            <h2 className="text-base sm:text-lg font-bold tracking-tight text-[#142018] dark:text-[#E7EFE9]">
              {lang === 'te' ? 'నా తాజా జాబితా (My Recent List)' : 'My Recent List'}
            </h2>
            <button
              type="button"
              onClick={onGoToList}
              className="min-h-[34px] px-2.5 rounded-xl text-xs sm:text-sm font-semibold text-[#0F764A] dark:text-[#44C783] hover:bg-[#E8F6EE] dark:hover:bg-[#183022] transition-colors"
            >
              {lang === 'te' ? 'అన్నీ చూడండి →' : 'View All →'}
            </button>
          </div>

          <button
            type="button"
            onClick={onGoToList}
            className="w-full text-left rounded-2xl bg-white dark:bg-[#131F18] border border-slate-200/80 dark:border-[#23352A] hover:border-[#9AD7B4] dark:hover:border-[#34694D] p-4 flex items-center justify-between gap-3 shadow-[0_2px_10px_rgba(15,118,74,0.04)] hover:shadow-[0_6px_18px_rgba(15,118,74,0.08)] hover:-translate-y-0.5 active:scale-[0.99] transition-all duration-150"
          >
            <div className="flex items-center gap-3.5 min-w-0">
              <span className="w-11 h-11 rounded-xl bg-[#E8F6EE] dark:bg-[#193827] text-[#0F764A] dark:text-[#44C783] inline-flex items-center justify-center shrink-0">
                <Calendar className="w-5 h-5" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="text-sm sm:text-base font-bold text-[#142018] dark:text-[#E7EFE9] truncate">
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
