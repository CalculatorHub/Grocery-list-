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
    <div className="flex flex-col gap-5">
      {/* Friendly Welcome Section */}
      <section className="ios-glass rounded-[26px] p-4 sm:p-6">
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4">
          <div className="min-w-0 flex-1 flex flex-col gap-2.5">
            <div>
              <p className="text-xs font-semibold text-[#005EC4] dark:text-[#5CB0FF]">
                {formatMonthLabel(monthKey, lang)}
              </p>
              <h1 className="text-2xl sm:text-[30px] font-bold tracking-tight text-[#111827] dark:text-[#F5F5F7] mt-0.5 leading-tight">
                {lang === 'te'
                  ? firstName
                    ? `నమస్కారం, ${firstName}!`
                    : 'నమస్కారం! మన కిరాణా'
                  : firstName
                  ? `Hello, ${firstName}!`
                  : 'Welcome to Mana Grocery'}
              </h1>
              <p className="text-xs sm:text-sm text-[#5A6070] dark:text-[#A1A7B5] mt-1 leading-relaxed">
                {lang === 'te'
                  ? 'మీ రోజువారీ సరుకుల జాబితా, ఎంతో సులభం.'
                  : 'Your daily grocery list, made easy.'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                onClick={onOpenCustomModal}
                className="min-h-[44px] px-4 rounded-full ios-btn-primary text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 transition-transform active:scale-[0.97] whitespace-nowrap"
              >
                <Plus className="w-4 h-4 stroke-[2.5]" aria-hidden="true" />
                <span>{lang === 'te' ? 'వస్తువు జోడించండి' : 'Add Item'}</span>
              </button>

              <button
                type="button"
                onClick={onGoToList}
                className="min-h-[44px] px-4 rounded-full ios-btn-glass text-[#005EC4] dark:text-[#5CB0FF] text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 hover:border-[#007AFF]/40 transition-all active:scale-[0.97] whitespace-nowrap"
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

          <div className="w-full sm:w-44 md:w-48 h-32 shrink-0 rounded-[20px] overflow-hidden border border-white/80 dark:border-white/[0.14] bg-white/50 dark:bg-white/[0.06] shadow-[0_8px_22px_rgba(15,23,42,0.08)] flex items-center justify-center">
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
              <ShoppingBasket className="w-12 h-12 text-[#007AFF] dark:text-[#5CB0FF]" aria-hidden="true" />
            )}
          </div>
        </div>
      </section>

      {/* Three Compact Glass Shopping Summary Cards */}
      <section aria-label={lang === 'te' ? 'షాపింగ్ సారాంశం' : 'Shopping Summary'}>
        <div className="grid grid-cols-3 gap-2.5 sm:gap-3.5">
          <button
            type="button"
            onClick={onGoToList}
            className="text-left ios-glass rounded-[22px] hover:border-[#007AFF]/45 dark:hover:border-[#0A84FF]/55 p-3.5 sm:p-4 flex flex-col gap-2 transition-all active:scale-[0.98]"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="w-8 h-8 rounded-[10px] bg-[#007AFF]/14 dark:bg-[#0A84FF]/22 text-[#005EC4] dark:text-[#5CB0FF] inline-flex items-center justify-center shrink-0">
                <ShoppingBasket className="w-4 h-4" aria-hidden="true" />
              </span>
              <span className="text-xl sm:text-2xl font-bold font-mono tabular-nums text-[#111827] dark:text-[#F5F5F7]">
                {totalCount}
              </span>
            </div>
            <p className="text-xs font-semibold text-[#5A6070] dark:text-[#A1A7B5] leading-tight">
              {lang === 'te' ? 'మొత్తం వస్తువులు' : 'Total Items'}
            </p>
          </button>

          <button
            type="button"
            onClick={onGoToList}
            className="text-left ios-glass rounded-[22px] hover:border-[#34C759]/50 dark:hover:border-[#30D158]/55 p-3.5 sm:p-4 flex flex-col gap-2 transition-all active:scale-[0.98]"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="w-8 h-8 rounded-[10px] bg-[#34C759]/16 dark:bg-[#30D158]/22 text-[#1F7A34] dark:text-[#30D158] inline-flex items-center justify-center shrink-0">
                <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
              </span>
              <span className="text-xl sm:text-2xl font-bold font-mono tabular-nums text-[#1F7A34] dark:text-[#30D158]">
                {purchasedCount}
              </span>
            </div>
            <p className="text-xs font-semibold text-[#5A6070] dark:text-[#A1A7B5] leading-tight">
              {lang === 'te' ? 'కొనుగోలు చేసినవి' : 'Purchased'}
            </p>
          </button>

          <button
            type="button"
            onClick={onGoToList}
            className="text-left ios-glass rounded-[22px] hover:border-[#FF9500]/50 dark:hover:border-[#FF9F0A]/55 p-3.5 sm:p-4 flex flex-col gap-2 transition-all active:scale-[0.98]"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="w-8 h-8 rounded-[10px] bg-[#FF9500]/16 dark:bg-[#FF9F0A]/22 text-[#B25000] dark:text-[#FF9F0A] inline-flex items-center justify-center shrink-0">
                <Clock className="w-4 h-4" aria-hidden="true" />
              </span>
              <span className="text-xl sm:text-2xl font-bold font-mono tabular-nums text-[#111827] dark:text-[#F5F5F7]">
                {pendingCount}
              </span>
            </div>
            <p className="text-xs font-semibold text-[#5A6070] dark:text-[#A1A7B5] leading-tight">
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
