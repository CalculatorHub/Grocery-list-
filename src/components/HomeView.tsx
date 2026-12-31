import { useState } from 'react';
import { ArrowRight, CheckCircle2, Clock, Plus, ShoppingBasket } from 'lucide-react';
import { GroceryItem, LanguageCode } from '../types/grocery';
import { formatMonthLabel } from '../utils/storage';
import { CategoriesView } from './CategoriesView';
import { PWAInstallButton } from './PWAInstallButton';

interface HomeViewProps {
  lang: LanguageCode;
  monthKey: string;
  items: GroceryItem[];
  userName?: string | null;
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
  userName,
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
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const totalCount = items.length;
  const purchasedCount = items.filter((i) => i.purchased).length;
  const pendingCount = totalCount - purchasedCount;
  const firstName = userName?.trim().split(/\s+/)[0] || '';

  return (
    <div className="flex flex-col gap-3.5 sm:gap-4.5">
      {/* Compact Welcome Hero — keeps summary, search, and categories higher above the fold */}
      <section className="ios-glass rounded-[24px] p-3.5 sm:p-5">
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 sm:gap-4">
          <div className="min-w-0 flex-1 flex flex-col gap-2">
            <div>
              <p className="text-xs font-semibold text-[#157A33] dark:text-[#5CE087]">
                {formatMonthLabel(monthKey, lang)}
              </p>
              <h1 className="text-[22px] sm:text-[28px] font-bold tracking-tight text-[#0E1525] dark:text-[#F6F8FC] mt-0.5 leading-tight">
                {lang === 'te'
                  ? firstName
                    ? `నమస్కారం, ${firstName}!`
                    : 'నమస్కారం! మన కిరాణా'
                  : firstName
                  ? `Hello, ${firstName}!`
                  : 'Welcome to Mana Grocery'}
              </h1>
              <p className="text-xs sm:text-sm text-[#465066] dark:text-[#B4BDD0] mt-0.5 leading-relaxed">
                {lang === 'te'
                  ? 'మీ రోజువారీ సరుకుల జాబితా, ఎంతో సులభం.'
                  : 'Your daily grocery list, made easy.'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-0.5">
              <button
                type="button"
                onClick={onOpenCustomModal}
                className="min-h-[44px] px-4 rounded-full ios-btn-primary text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 active:scale-[0.97] whitespace-nowrap focus:outline-none focus-visible:ring-2 focus-visible:ring-[#189942] dark:focus-visible:ring-[#5CE087] focus-visible:ring-offset-2 focus-visible:ring-offset-transparent"
              >
                <Plus className="w-4 h-4 stroke-[2.5]" aria-hidden="true" />
                <span>{lang === 'te' ? 'వస్తువు జోడించండి' : 'Add Item'}</span>
              </button>

              <button
                type="button"
                onClick={onGoToList}
                className="min-h-[44px] px-4 rounded-full ios-btn-glass text-[#157A33] dark:text-[#5CE087] text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 active:scale-[0.97] whitespace-nowrap focus:outline-none focus-visible:ring-2 focus-visible:ring-[#189942] dark:focus-visible:ring-[#5CE087]"
              >
                <span>{lang === 'te' ? 'నా సరుకుల జాబితా' : 'My Grocery List'}</span>
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </button>

              <PWAInstallButton
                lang={lang}
                apkDownloadUrl={apkDownloadUrl}
                apkSha256={apkSha256}
                onNotify={onValidationError}
              />
            </div>
          </div>

          <div className="w-full sm:w-44 md:w-48 h-24 sm:h-28 shrink-0 rounded-[18px] overflow-hidden border border-white/85 dark:border-white/[0.16] bg-white/55 dark:bg-white/[0.06] shadow-[0_8px_22px_rgba(14,21,37,0.10)] flex items-center justify-center">
            {!heroImgFailed ? (
              <img
                src="/src/assets/images/hero_fresh_basket_1796622972654.jpg"
                alt={lang === 'te' ? 'తాజా కూరగాయల బుట్ట' : 'Fresh groceries in a woven basket'}
                decoding="async"
                referrerPolicy="no-referrer"
                onError={() => setHeroImgFailed(true)}
                className="w-full h-full object-cover"
              />
            ) : (
              <ShoppingBasket className="w-10 h-10 text-[#16883B] dark:text-[#5CE087]" aria-hidden="true" />
            )}
          </div>
        </div>
      </section>

      {/* Three Compact Glass Shopping Summary Cards */}
      <section aria-label={lang === 'te' ? 'షాపింగ్ సారాంశం' : 'Shopping Summary'}>
        <div className="grid grid-cols-3 gap-2 sm:gap-3">
          <button
            type="button"
            onClick={onGoToList}
            className="text-left ios-glass ios-glass-hover rounded-[20px] p-2.5 sm:p-3.5 flex flex-col gap-1.5 active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#189942] dark:focus-visible:ring-[#5CE087]"
          >
            <div className="flex items-center justify-between gap-1.5">
              <span className="w-7 h-7 sm:w-8 sm:h-8 rounded-[10px] bg-[#189942]/14 dark:bg-[#24B856]/22 text-[#157A33] dark:text-[#5CE087] inline-flex items-center justify-center shrink-0">
                <ShoppingBasket className="w-3.5 h-3.5 sm:w-4 sm:h-4" aria-hidden="true" />
              </span>
              <span className="text-lg sm:text-2xl font-bold font-mono tabular-nums text-[#0E1525] dark:text-[#F6F8FC]">
                {totalCount}
              </span>
            </div>
            <p className="text-xs font-semibold text-[#465066] dark:text-[#B4BDD0] leading-tight">
              {lang === 'te' ? 'మొత్తం వస్తువులు' : 'Total Items'}
            </p>
          </button>

          <button
            type="button"
            onClick={onGoToList}
            className="text-left ios-glass ios-glass-hover rounded-[20px] hover:!border-[#34C759]/50 dark:hover:!border-[#30D158]/55 p-2.5 sm:p-3.5 flex flex-col gap-1.5 active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#34C759] dark:focus-visible:ring-[#30D158]"
          >
            <div className="flex items-center justify-between gap-1.5">
              <span className="w-7 h-7 sm:w-8 sm:h-8 rounded-[10px] bg-[#34C759]/16 dark:bg-[#30D158]/22 text-[#166A2D] dark:text-[#6EE792] inline-flex items-center justify-center shrink-0">
                <CheckCircle2 className="w-3.5 h-3.5 sm:w-4 sm:h-4" aria-hidden="true" />
              </span>
              <span className="text-lg sm:text-2xl font-bold font-mono tabular-nums text-[#166A2D] dark:text-[#6EE792]">
                {purchasedCount}
              </span>
            </div>
            <p className="text-xs font-semibold text-[#465066] dark:text-[#B4BDD0] leading-tight">
              {lang === 'te' ? 'కొనుగోలు చేసినవి' : 'Purchased'}
            </p>
          </button>

          <button
            type="button"
            onClick={onGoToList}
            className="text-left ios-glass ios-glass-hover rounded-[20px] hover:!border-[#FF9500]/50 dark:hover:!border-[#FF9F0A]/55 p-2.5 sm:p-3.5 flex flex-col gap-1.5 active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FF9500] dark:focus-visible:ring-[#FF9F0A]"
          >
            <div className="flex items-center justify-between gap-1.5">
              <span className="w-7 h-7 sm:w-8 sm:h-8 rounded-[10px] bg-[#FF9500]/16 dark:bg-[#FF9F0A]/22 text-[#8E4400] dark:text-[#FFD07A] inline-flex items-center justify-center shrink-0">
                <Clock className="w-3.5 h-3.5 sm:w-4 sm:h-4" aria-hidden="true" />
              </span>
              <span className="text-lg sm:text-2xl font-bold font-mono tabular-nums text-[#0E1525] dark:text-[#F6F8FC]">
                {pendingCount}
              </span>
            </div>
            <p className="text-xs font-semibold text-[#465066] dark:text-[#B4BDD0] leading-tight">
              {lang === 'te' ? 'కొనవలసినవి' : 'Pending'}
            </p>
          </button>
        </div>
      </section>

      {/* Search, Inline Grocery Categories, Popular Items & Quick Re-Add */}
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
