import { useMemo, useState } from 'react';
import { ArrowLeft, Plus, Search, X } from 'lucide-react';
import { CATALOG, CATEGORY_SECTIONS, getQuantityOptions } from '../data/catalog';
import { CatalogCategory, GroceryItem, LanguageCode } from '../types/grocery';
import { CategoryVisual } from './CategoryVisual';

interface CategoriesViewProps {
  lang: LanguageCode;
  items: GroceryItem[];
  selectedCategoryId: string | null;
  searchQuery: string;
  onSelectCategory: (id: string | null) => void;
  onSearchChange: (q: string) => void;
  onAddItem: (te: string, en: string, qty: string, price: number, category: string) => boolean;
  onOpenCustomModal: () => void;
  onValidationError: (message: string) => void;
}

export function CategoriesView({
  lang,
  items,
  selectedCategoryId,
  searchQuery,
  onSelectCategory,
  onSearchChange,
  onAddItem,
  onOpenCustomModal,
  onValidationError,
}: CategoriesViewProps) {
  const [selectedQuantities, setSelectedQuantities] = useState<Record<string, string>>({});

  const activeListMap = useMemo(() => {
    const map = new Map<string, GroceryItem>();
    for (const item of items) {
      if (!item.purchased && item.en) {
        map.set(`${item.cat}::${item.en.toLocaleLowerCase()}`, item);
      }
    }
    return map;
  }, [items]);

  const activeCategory: CatalogCategory | undefined = useMemo(
    () => CATALOG.find((c) => c.id === selectedCategoryId),
    [selectedCategoryId]
  );

  const normalizedQuery = searchQuery.trim().toLocaleLowerCase();

  // Search across all categories and items when searchQuery is non-empty
  const searchResults = useMemo(() => {
    if (!normalizedQuery) return [];
    const results: Array<{ category: CatalogCategory; item: CatalogCategory['items'][number] }> = [];
    for (const cat of CATALOG) {
      for (const item of cat.items) {
        if (
          item.te.toLocaleLowerCase().includes(normalizedQuery) ||
          item.en.toLocaleLowerCase().includes(normalizedQuery) ||
          cat.te.toLocaleLowerCase().includes(normalizedQuery) ||
          cat.en.toLocaleLowerCase().includes(normalizedQuery)
        ) {
          results.push({ category: cat, item });
        }
      }
    }
    return results;
  }, [normalizedQuery]);

  const handleQtyChange = (itemKey: string, value: string) => {
    setSelectedQuantities((prev) => ({ ...prev, [itemKey]: value }));
  };

  // ---------------------------------------------------------
  // 1. SEARCH RESULTS VIEW (when user searches in Categories)
  // ---------------------------------------------------------
  if (normalizedQuery) {
    return (
      <div className="flex flex-col gap-5">
        <div className="flex items-center justify-between gap-3">
          <p className="text-sm font-medium text-[#526658] dark:text-[#96ab9c] tabular-nums">
            {lang === 'te'
              ? `"${searchQuery}" కోసం ${searchResults.length} ఫలితాలు`
              : `${searchResults.length} results for "${searchQuery}"`}
          </p>
          <button
            type="button"
            onClick={() => onSearchChange('')}
            className="min-h-[40px] px-3 rounded-lg text-xs font-semibold text-[#146c43] dark:text-[#44c783] hover:bg-[#edf5ef] dark:hover:bg-[#1a2b22] inline-flex items-center gap-1"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{lang === 'te' ? 'క్లియర్' : 'Clear'}</span>
          </button>
        </div>

        {searchResults.length === 0 ? (
          <div className="rounded-2xl bg-[#f8faf8] dark:bg-[#131f18] border border-[#dce5dd] dark:border-[#24372c] py-12 px-6 text-center flex flex-col items-center gap-4">
            <p className="text-base font-medium text-[#4b5e51] dark:text-[#9db2a3]">
              {lang === 'te'
                ? 'సరుకులు కనుగొనబడలేదు. / No items found.'
                : 'No items found. / సరుకులు కనుగొనబడలేదు.'}
            </p>
            <button
              type="button"
              onClick={onOpenCustomModal}
              className="min-h-[44px] px-5 rounded-xl bg-[#146c43] text-white dark:bg-[#2ea066] dark:text-[#07160e] text-sm font-semibold hover:opacity-95"
            >
              {lang === 'te' ? '+ కొత్త ఐటమ్ చేర్చండి' : '+ Add Custom Item'}
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {searchResults.map(({ category, item }) => {
              const itemKey = `${category.id}::${item.en}`;
              const existingItem = activeListMap.get(
                `${category.en}::${item.en.toLocaleLowerCase()}`
              );
              const currentQty = selectedQuantities[itemKey] || '';
              const options = getQuantityOptions(category.unitType, item.defaultQty);
              const selectId = `search-qty-${category.id}-${item.en.replace(/[^a-zA-Z0-9]/g, '-')}`;

              return (
                <div
                  key={itemKey}
                  className="rounded-xl bg-white dark:bg-[#131f18] border border-[#dce5dd] dark:border-[#23352a] p-3.5 sm:p-4 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <div className="w-12 h-12 shrink-0">
                      <CategoryVisual
                        categoryId={category.id}
                        imageUrl={category.imageUrl}
                        alt={category.imageAlt}
                        lang={lang}
                        className="rounded-xl"
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-[15px] font-semibold text-[#142018] dark:text-[#e7efe9] leading-snug truncate">
                        {lang === 'te' ? item.te : item.en}
                      </p>
                      <div className="flex items-center gap-1.5 text-xs text-[#526658] dark:text-[#96ab9c] mt-0.5 truncate">
                        <span className="truncate">{lang === 'te' ? item.en : item.te}</span>
                        {item.estPrice ? (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono tabular-nums shrink-0">₹{item.estPrice}</span>
                          </>
                        ) : null}
                        {existingItem && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono text-[#146c43] dark:text-[#44c783] font-medium shrink-0">
                              {existingItem.qty}
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <select
                      id={selectId}
                      aria-label={`Quantity for ${item.en}`}
                      value={currentQty}
                      onChange={(e) => handleQtyChange(itemKey, e.target.value)}
                      className={`min-h-[44px] max-w-[116px] rounded-lg bg-[#f4f7f4] dark:bg-[#1a2a21] border border-[#d6e0d8] dark:border-[#2a4033] font-mono text-xs font-medium px-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#146c43] ${
                        currentQty
                          ? 'text-[#142018] dark:text-[#e7efe9]'
                          : 'text-[#526658] dark:text-[#96ab9c]'
                      }`}
                    >
                      <option value="">{lang === 'te' ? 'ఎంచుకోండి' : 'Select'}</option>
                      {options.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>

                    <button
                      type="button"
                      onClick={() => {
                        if (!currentQty) {
                          onValidationError(
                            lang === 'te'
                              ? 'దయచేసి పరిమాణం ఎంచుకోండి / Please select quantity.'
                              : 'Please select a quantity first.'
                          );
                          document.getElementById(selectId)?.focus();
                          return;
                        }
                        const ok = onAddItem(
                          item.te,
                          item.en,
                          currentQty,
                          item.estPrice || 0,
                          category.en
                        );
                        if (ok) {
                          setSelectedQuantities((prev) => ({ ...prev, [itemKey]: '' }));
                        }
                      }}
                      className={`min-h-[44px] px-3.5 rounded-xl font-semibold text-xs sm:text-sm transition-colors whitespace-nowrap shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#146c43] ${
                        existingItem
                          ? 'bg-[#e7f3ec] text-[#146c43] border border-[#b9d9c6] hover:bg-[#d9ede1] dark:bg-[#193827] dark:text-[#5ad694] dark:border-[#2a593f]'
                          : 'bg-[#146c43] text-white hover:bg-[#115a38] dark:bg-[#2ea066] dark:text-[#07160e]'
                      }`}
                    >
                      {existingItem
                        ? lang === 'te'
                          ? 'మార్చు'
                          : 'Update'
                        : lang === 'te'
                        ? '+ యాడ్'
                        : '+ Add'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  // ---------------------------------------------------------
  // 2. CATEGORY DRILL-DOWN ITEMS VIEW (when a card is clicked)
  // ---------------------------------------------------------
  if (activeCategory) {
    return (
      <div className="flex flex-col gap-5">
        {/* Back Row & Add Custom */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => onSelectCategory(null)}
            className="min-h-[44px] px-3.5 -ml-2 rounded-xl text-sm font-semibold text-[#142018] dark:text-[#e7efe9] hover:bg-[#edf3ee] dark:hover:bg-[#1a2b22] inline-flex items-center gap-2 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            <span>{lang === 'te' ? 'అన్ని కేటగిరీలు' : 'All Categories'}</span>
          </button>

          <button
            type="button"
            onClick={onOpenCustomModal}
            className="min-h-[44px] px-4 rounded-xl bg-white dark:bg-[#131f18] text-[#146c43] dark:text-[#44c783] border border-[#b9d4c2] dark:border-[#2a4937] text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 hover:bg-[#edf5ef] dark:hover:bg-[#1a2b22] whitespace-nowrap"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>{lang === 'te' ? 'కొత్త ఐటమ్' : 'Add Custom'}</span>
          </button>
        </div>

        {/* Category Hero Header */}
        <div className="rounded-2xl bg-[#f8faf8] dark:bg-[#131f18] border border-[#dce5dd] dark:border-[#23352a] p-4 flex items-center gap-4">
          <div className="w-20 h-20 sm:w-24 sm:h-24 shrink-0">
            <CategoryVisual
              categoryId={activeCategory.id}
              imageUrl={activeCategory.imageUrl}
              alt={activeCategory.imageAlt}
              lang={lang}
            />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold tracking-wide text-[#146c43] dark:text-[#44c783]">
              {lang === 'te' ? activeCategory.en : activeCategory.te}
            </p>
            <h2 className="text-xl sm:text-2xl font-bold text-[#142018] dark:text-[#e7efe9] mt-0.5 leading-snug">
              {lang === 'te' ? activeCategory.te : activeCategory.en}
            </h2>
            <p className="text-xs text-[#526658] dark:text-[#96ab9c] mt-1 tabular-nums">
              {activeCategory.items.length}{' '}
              {lang === 'te' ? 'రకాల సరుకులు' : 'grocery items available'}
            </p>
          </div>
        </div>

        {/* Quick Category Switcher Strip */}
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
          {CATALOG.map((cat) => {
            const active = cat.id === activeCategory.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => onSelectCategory(cat.id)}
                className={`min-h-[40px] px-3.5 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                  active
                    ? 'bg-[#146c43] text-white dark:bg-[#2ea066] dark:text-[#07160e]'
                    : 'bg-[#f4f7f4] dark:bg-[#16241c] text-[#28392e] dark:text-[#d5e3d9] border border-[#dce5dd] dark:border-[#24372c] hover:bg-[#e8f0ea] dark:hover:bg-[#1e3126]'
                }`}
              >
                {lang === 'te' ? cat.te : cat.en}
              </button>
            );
          })}
        </div>

        {/* Category Items Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {activeCategory.items.map((item) => {
            const itemKey = `${activeCategory.id}::${item.en}`;
            const existingItem = activeListMap.get(
              `${activeCategory.en}::${item.en.toLocaleLowerCase()}`
            );
            const currentQty = selectedQuantities[itemKey] || '';
            const options = getQuantityOptions(activeCategory.unitType, item.defaultQty);
            const selectId = `qty-select-${activeCategory.id}-${item.en.replace(/[^a-zA-Z0-9]/g, '-')}`;

            return (
              <div
                key={itemKey}
                className="rounded-xl bg-white dark:bg-[#131f18] border border-[#dce5dd] dark:border-[#23352a] p-4 flex items-center justify-between gap-3"
              >
                <div className="min-w-0 flex-1">
                  <p className="text-[15px] font-semibold text-[#142018] dark:text-[#e7efe9] leading-snug truncate">
                    {lang === 'te' ? item.te : item.en}
                  </p>
                  <div className="flex items-center gap-1.5 text-xs text-[#526658] dark:text-[#96ab9c] mt-0.5 truncate">
                    <span className="truncate">
                      {lang === 'te' ? item.en : item.te}
                    </span>
                    {item.estPrice ? (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums shrink-0">
                          ₹{item.estPrice}
                        </span>
                      </>
                    ) : null}
                    {existingItem && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono text-[#146c43] dark:text-[#44c783] font-medium shrink-0">
                          {lang === 'te'
                            ? `లిస్ట్‌లో: ${existingItem.qty}`
                            : `In list: ${existingItem.qty}`}
                        </span>
                      </>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <select
                    id={selectId}
                    aria-label={`Quantity for ${item.en}`}
                    value={currentQty}
                    onChange={(e) => handleQtyChange(itemKey, e.target.value)}
                    className={`min-h-[44px] max-w-[118px] rounded-lg bg-[#f4f7f4] dark:bg-[#1a2a21] border border-[#d6e0d8] dark:border-[#2a4033] font-mono text-xs font-medium px-2.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#146c43] ${
                      currentQty
                        ? 'text-[#142018] dark:text-[#e7efe9]'
                        : 'text-[#526658] dark:text-[#96ab9c]'
                    }`}
                  >
                    <option value="">{lang === 'te' ? 'ఎంచుకోండి' : 'Select'}</option>
                    {options.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>

                  <button
                    type="button"
                    onClick={() => {
                      if (!currentQty) {
                        onValidationError(
                          lang === 'te'
                            ? 'దయచేసి పరిమాణం ఎంచుకోండి / Please select quantity.'
                            : 'Please select a quantity first.'
                        );
                        document.getElementById(selectId)?.focus();
                        return;
                      }
                      const ok = onAddItem(
                        item.te,
                        item.en,
                        currentQty,
                        item.estPrice || 0,
                        activeCategory.en
                      );
                      if (ok) {
                        setSelectedQuantities((prev) => ({ ...prev, [itemKey]: '' }));
                      }
                    }}
                    className={`min-h-[44px] px-4 rounded-xl font-semibold text-sm transition-colors whitespace-nowrap shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#146c43] ${
                      existingItem
                        ? 'bg-[#e7f3ec] text-[#146c43] border border-[#b9d9c6] hover:bg-[#d9ede1] dark:bg-[#193827] dark:text-[#5ad694] dark:border-[#2a593f] dark:hover:bg-[#204531]'
                        : 'bg-[#146c43] text-white hover:bg-[#115a38] dark:bg-[#2ea066] dark:text-[#07160e] dark:hover:bg-[#38b575]'
                    }`}
                  >
                    {existingItem
                      ? lang === 'te'
                        ? 'మార్చు'
                        : 'Update'
                      : lang === 'te'
                      ? '+ యాడ్'
                      : '+ Add'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  // ---------------------------------------------------------
  // 3. MAIN 3-SECTION STOREFRONT CATEGORY GRID (4 PER ROW)
  // ---------------------------------------------------------
  return (
    <div className="flex flex-col gap-7">
      {/* Inline quick search bar on desktop/tablet + Custom item trigger */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
        <div className="relative flex-1">
          <Search
            className="w-4 h-4 text-[#526658] dark:text-[#96ab9c] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            id="cat-search"
            type="search"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder={
              lang === 'te'
                ? 'సరుకులు వెతకండి... (Rice, కందిపప్పు, నూనె, Milk)'
                : 'Search groceries... (Rice, కందిపప్పు, Oil, Milk)'
            }
            aria-label={lang === 'te' ? 'సరుకులు వెతకండి' : 'Search groceries'}
            className="w-full min-h-[46px] pl-10 pr-4 rounded-xl bg-[#f5f7f5] dark:bg-[#131f18] border border-[#dce5dd] dark:border-[#24372c] text-[#142018] dark:text-[#e7efe9] placeholder:text-[#687d6e] dark:placeholder:text-[#7f9687] text-[15px] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#146c43]"
          />
        </div>

        <button
          type="button"
          onClick={onOpenCustomModal}
          className="inline-flex items-center justify-center gap-2 min-h-[46px] px-4 rounded-xl bg-white dark:bg-[#131f18] text-[#146c43] dark:text-[#44c783] border border-[#b9d4c2] dark:border-[#2a4937] hover:bg-[#edf5ef] dark:hover:bg-[#1a2b22] font-semibold text-sm transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" aria-hidden="true" />
          <span>{lang === 'te' ? 'కొత్త ఐటమ్ చేర్చండి' : 'Add Custom Item'}</span>
        </button>
      </div>

      {/* Three Category Sections: FRESH, GROCERY & KITCHEN, SNACKS & DRINKS */}
      {CATEGORY_SECTIONS.map((section) => {
        const sectionCategories = CATALOG.filter((c) => c.section === section.id);
        return (
          <section key={section.id} className="flex flex-col gap-3.5">
            <div className="flex items-baseline justify-between gap-3">
              <h2 className="text-base sm:text-lg font-bold tracking-tight text-[#142018] dark:text-[#e7efe9]">
                {lang === 'te' ? `${section.te} · ${section.en}` : section.en}
              </h2>
              <span className="text-xs font-medium text-[#526658] dark:text-[#96ab9c] shrink-0">
                {lang === 'te' ? section.en : section.te}
              </span>
            </div>

            {/* 4 cards per row on mobile >=360px and desktop, 2 columns on ultra-narrow <360px */}
            <div className="grid grid-cols-2 min-[360px]:grid-cols-4 gap-2.5 sm:gap-5">
              {sectionCategories.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => onSelectCategory(cat.id)}
                  className="group flex flex-col items-center text-center gap-2 rounded-2xl p-1 -m-1 hover:bg-[#f6faf7] dark:hover:bg-[#121e17] transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#146c43]"
                >
                  <CategoryVisual
                    categoryId={cat.id}
                    imageUrl={cat.imageUrl}
                    alt={cat.imageAlt}
                    lang={lang}
                  />
                  <div className="w-full px-0.5">
                    <p className="text-[11px] sm:text-[13px] font-semibold text-[#142018] dark:text-[#e7efe9] leading-tight line-clamp-2">
                      {lang === 'te' ? cat.te : cat.en}
                    </p>
                    <p className="text-[10px] sm:text-xs text-[#526658] dark:text-[#96ab9c] leading-tight mt-0.5 line-clamp-1">
                      {lang === 'te' ? cat.en : cat.te}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
}
