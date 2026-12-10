import { useMemo, useState } from 'react';
import { ArrowLeft, Plus, Search, X } from 'lucide-react';
import { CATALOG, getQuantityOptions } from '../data/catalog';
import { CatalogCategory, GroceryItem, LanguageCode } from '../types/grocery';
import { CategoryVisual, PopularItemVisualId } from './CategoryVisual';

const ITEM_SPECIFIC_VISUALS: Record<
  string,
  { imageUrl?: string; itemVisualId?: PopularItemVisualId; alt?: string }
> = {
  Tomatoes: {
    imageUrl: '/src/assets/images/pop_tomatoes_1796918551941.jpg',
    alt: 'Fresh ripe red tomatoes',
  },
  Onions: {
    imageUrl: '/src/assets/images/pop_onions_1796918551180.jpg',
    alt: 'Fresh Indian red onions',
  },
  Milk: {
    imageUrl: '/src/assets/images/pop_milk_1796918552333.jpg',
    alt: 'Fresh whole milk bottle and dairy pouch',
  },
  Eggs: {
    imageUrl: '/src/assets/images/pop_eggs_1796918552459.jpg',
    alt: 'Fresh brown and white farm eggs in carton',
  },
  'Sona Masoori Rice': {
    imageUrl: '/src/assets/images/pop_rice_1796918553189.jpg',
    alt: 'Bowl of Sona Masoori white rice grains',
  },
  'Toor Dal': {
    imageUrl: '/src/assets/images/pop_toor_dal_1796918553016.jpg',
    alt: 'Bowl of golden yellow Toor Dal lentils',
  },
  'Sunflower Cooking Oil': {
    itemVisualId: 'sunflower-oil',
    alt: 'Golden sunflower cooking oil bottle',
  },
  'Bread Loaf': {
    itemVisualId: 'bread-loaf',
    alt: 'Freshly sliced golden bread loaf',
  },
};

function getItemVisual(category: CatalogCategory, itemEn: string) {
  const custom = ITEM_SPECIFIC_VISUALS[itemEn];
  if (custom) {
    return {
      imageUrl: custom.imageUrl ?? category.imageUrl,
      itemVisualId: custom.itemVisualId,
      alt: custom.alt || itemEn,
    };
  }
  return {
    imageUrl: category.imageUrl,
    itemVisualId: undefined,
    alt: category.imageAlt,
  };
}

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
  const [showAllCategories, setShowAllCategories] = useState(false);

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

  // Curated Popular Items drawn directly from existing CATALOG data
  const popularCatalogItems = useMemo(() => {
    const picks: Array<{ catId: string; en: string }> = [
      { catId: 'fruits-veggies', en: 'Tomatoes' },
      { catId: 'fruits-veggies', en: 'Onions' },
      { catId: 'dairy', en: 'Milk' },
      { catId: 'eggs-meat-fish', en: 'Eggs' },
      { catId: 'atta-rice-dal', en: 'Sona Masoori Rice' },
      { catId: 'atta-rice-dal', en: 'Toor Dal' },
      { catId: 'oil-ghee-masala', en: 'Sunflower Cooking Oil' },
      { catId: 'bakery-batters', en: 'Bread Loaf' },
    ];
    const resolved: Array<{ category: CatalogCategory; item: CatalogCategory['items'][number] }> = [];
    for (const pick of picks) {
      const cat = CATALOG.find((c) => c.id === pick.catId);
      const found = cat?.items.find((i) => i.en === pick.en);
      if (cat && found) {
        resolved.push({ category: cat, item: found });
      }
    }
    return resolved;
  }, []);

  // Recently Purchased items derived from user's real items list
  const recentlyPurchasedItems = useMemo(() => {
    return items.filter((i) => i.purchased).slice(0, 8);
  }, [items]);

  // Ordered featured categories for unified 4-column grid (no duplicates)
  const visibleCategories = useMemo(() => {
    if (showAllCategories) return CATALOG;
    const priorityIds = [
      'fruits-veggies',
      'dairy',
      'bakery-batters',
      'atta-rice-dal',
      'oil-ghee-masala',
      'beverages',
      'kitchen-must-haves',
    ];
    const priorityCats = priorityIds
      .map((id) => CATALOG.find((c) => c.id === id))
      .filter((c): c is CatalogCategory => Boolean(c));
    return priorityCats;
  }, [showAllCategories]);

  const handleQtyChange = (itemKey: string, value: string) => {
    setSelectedQuantities((prev) => ({ ...prev, [itemKey]: value }));
  };

  // ---------------------------------------------------------
  // 1. SEARCH RESULTS VIEW (when user searches in Categories)
  // ---------------------------------------------------------
  if (normalizedQuery) {
    return (
      <div className="flex flex-col gap-5">
        {/* Keep search bar accessible while filtering */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
          <div className="relative flex-1">
            <Search
              className="w-4 h-4 text-[#087849] dark:text-[#44C783] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none"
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
              className="w-full min-h-[48px] pl-11 pr-10 rounded-2xl bg-white dark:bg-[#131F18] border border-[#DCE8E0] dark:border-[#24372C] text-[#17251E] dark:text-[#E7EFE9] placeholder:text-[#748B7D] text-sm shadow-xs focus:outline-none focus:border-[#087849] focus:ring-2 focus:ring-[#087849]/15"
            />
            <button
              type="button"
              onClick={() => onSearchChange('')}
              aria-label={lang === 'te' ? 'క్లియర్' : 'Clear search'}
              className="absolute right-2 top-1/2 -translate-y-1/2 min-w-[36px] min-h-[36px] rounded-xl inline-flex items-center justify-center text-[#526658] hover:bg-[#E6F7ED] dark:hover:bg-[#1B3325]"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="flex items-center justify-between gap-3">
          <p className="text-sm font-semibold text-[#526658] dark:text-[#96AB9C] tabular-nums">
            {lang === 'te'
              ? `"${searchQuery}" కోసం ${searchResults.length} ఫలితాలు`
              : `${searchResults.length} results for "${searchQuery}"`}
          </p>
        </div>

        {searchResults.length === 0 ? (
          <div className="rounded-3xl bg-white dark:bg-[#131F18] border border-[#DCE8E0] dark:border-[#24372C] py-12 px-6 text-center flex flex-col items-center gap-4 shadow-xs">
            <p className="text-base font-semibold text-[#4B5E51] dark:text-[#9DB2A3]">
              {lang === 'te'
                ? 'సరుకులు కనుగొనబడలేదు. / No items found.'
                : 'No items found. / సరుకులు కనుగొనబడలేదు.'}
            </p>
            <button
              type="button"
              onClick={onOpenCustomModal}
              className="min-h-[46px] px-5 rounded-2xl bg-[#087849] text-white dark:bg-[#2EA066] dark:text-[#07160E] text-sm font-semibold hover:opacity-95 shadow-xs"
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
              const visual = getItemVisual(category, item.en);

              return (
                <div
                  key={itemKey}
                  className="group rounded-2xl bg-white dark:bg-[#131F18] border border-slate-200/80 dark:border-[#23352A] p-3.5 sm:p-4 flex items-center justify-between gap-3 shadow-[0_2px_8px_rgba(15,118,74,0.04)] hover:border-[#9AD7B4] dark:hover:border-[#34694D] hover:-translate-y-0.5 transition-all duration-150"
                >
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <div className="w-12 h-12 shrink-0">
                      <CategoryVisual
                        categoryId={category.id}
                        imageUrl={visual.imageUrl}
                        itemVisualId={visual.itemVisualId}
                        alt={visual.alt}
                        lang={lang}
                        className="rounded-xl"
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-[15px] font-semibold text-[#17251E] dark:text-[#E7EFE9] leading-snug truncate">
                        {lang === 'te' ? item.te : item.en}
                      </p>
                      <div className="flex items-center gap-1.5 text-xs text-[#526658] dark:text-[#96AB9C] mt-0.5 truncate">
                        <span className="truncate">{lang === 'te' ? item.en : item.te}</span>
                        {item.estPrice ? (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono font-semibold text-[#087849] dark:text-[#44C783] tabular-nums shrink-0">
                              ₹{item.estPrice}
                            </span>
                          </>
                        ) : null}
                        {existingItem && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono text-[#087849] dark:text-[#44C783] font-semibold shrink-0">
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
                      className={`min-h-[44px] max-w-[114px] rounded-xl bg-[#F7FAF8] dark:bg-[#1A2A21] border border-[#DCE8E0] dark:border-[#2A4033] font-mono text-xs font-medium px-2.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#087849] ${
                        currentQty
                          ? 'text-[#17251E] dark:text-[#E7EFE9]'
                          : 'text-[#526658] dark:text-[#96AB9C]'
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
                      className={`min-h-[44px] px-3.5 rounded-xl font-semibold text-xs sm:text-sm transition-colors whitespace-nowrap shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#087849] ${
                        existingItem
                          ? 'bg-[#E6F7ED] text-[#087849] border border-[#B7E7CA] hover:bg-[#D5F2E0] dark:bg-[#193827] dark:text-[#5AD694] dark:border-[#2A593F]'
                          : 'bg-[#087849] text-white hover:bg-[#06623B] dark:bg-[#2EA066] dark:text-[#07160E]'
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
            className="min-h-[44px] px-3.5 -ml-1 rounded-xl bg-white dark:bg-[#131F18] border border-[#DCE8E0] dark:border-[#24372C] text-sm font-semibold text-[#17251E] dark:text-[#E7EFE9] hover:bg-[#E6F7ED] dark:hover:bg-[#1A2B22] inline-flex items-center gap-2 transition-colors shadow-xs"
          >
            <ArrowLeft className="w-4 h-4 text-[#087849] dark:text-[#44C783]" aria-hidden="true" />
            <span>{lang === 'te' ? 'అన్ని కేటగిరీలు' : 'All Categories'}</span>
          </button>

          <button
            type="button"
            onClick={onOpenCustomModal}
            className="min-h-[44px] px-4 rounded-xl bg-[#087849] text-white dark:bg-[#2EA066] dark:text-[#07160E] text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 hover:opacity-95 whitespace-nowrap shadow-xs"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>{lang === 'te' ? 'కొత్త ఐటమ్' : 'Add Custom'}</span>
          </button>
        </div>

        {/* Category Hero Header */}
        <div className="rounded-3xl bg-gradient-to-r from-[#E6F7ED] to-[#F4FAF6] dark:from-[#13251B] dark:to-[#172C20] border border-[#C7E9D5] dark:border-[#233D2E] p-4 sm:p-5 flex items-center gap-4 shadow-xs">
          <div className="w-20 h-20 sm:w-24 sm:h-24 shrink-0">
            <CategoryVisual
              categoryId={activeCategory.id}
              imageUrl={activeCategory.imageUrl}
              alt={activeCategory.imageAlt}
              lang={lang}
            />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold tracking-wide text-[#087849] dark:text-[#44C783]">
              {lang === 'te' ? activeCategory.en : activeCategory.te}
            </p>
            <h2 className="text-xl sm:text-2xl font-bold text-[#17251E] dark:text-[#E7EFE9] mt-0.5 leading-snug">
              {lang === 'te' ? activeCategory.te : activeCategory.en}
            </h2>
            <p className="text-xs text-[#526658] dark:text-[#96AB9C] mt-1 tabular-nums">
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
                    ? 'bg-[#087849] text-white dark:bg-[#2EA066] dark:text-[#07160E] shadow-xs'
                    : 'bg-white dark:bg-[#16241C] text-[#28392E] dark:text-[#D5E3D9] border border-[#DCE8E0] dark:border-[#24372C] hover:bg-[#E6F7ED] dark:hover:bg-[#1E3126]'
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
            const visual = getItemVisual(activeCategory, item.en);

            return (
              <div
                key={itemKey}
                className="group rounded-2xl bg-white dark:bg-[#131F18] border border-slate-200/80 dark:border-[#23352A] p-3.5 sm:p-4 flex items-center justify-between gap-3 shadow-[0_2px_8px_rgba(15,118,74,0.04)] hover:border-[#9AD7B4] dark:hover:border-[#34694D] hover:-translate-y-0.5 transition-all duration-150"
              >
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  <div className="w-11 h-11 shrink-0 hidden sm:block">
                    <CategoryVisual
                      categoryId={activeCategory.id}
                      imageUrl={visual.imageUrl}
                      itemVisualId={visual.itemVisualId}
                      alt={visual.alt}
                      lang={lang}
                      className="rounded-xl"
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-[15px] font-semibold text-[#17251E] dark:text-[#E7EFE9] leading-snug truncate">
                      {lang === 'te' ? item.te : item.en}
                    </p>
                    <div className="flex items-center gap-1.5 text-xs text-[#526658] dark:text-[#96AB9C] mt-0.5 truncate">
                      <span className="truncate">{lang === 'te' ? item.en : item.te}</span>
                      {item.estPrice ? (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono font-semibold text-[#087849] dark:text-[#44C783] tabular-nums shrink-0">
                            ₹{item.estPrice}
                          </span>
                        </>
                      ) : null}
                      {existingItem && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono text-[#087849] dark:text-[#44C783] font-semibold shrink-0">
                            {lang === 'te'
                              ? `లిస్ట్‌లో: ${existingItem.qty}`
                              : `In list: ${existingItem.qty}`}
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
                    className={`min-h-[44px] max-w-[116px] rounded-xl bg-[#F7FAF8] dark:bg-[#1A2A21] border border-[#DCE8E0] dark:border-[#2A4033] font-mono text-xs font-medium px-2.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#087849] ${
                      currentQty
                        ? 'text-[#17251E] dark:text-[#E7EFE9]'
                        : 'text-[#526658] dark:text-[#96AB9C]'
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
                    className={`min-h-[44px] px-4 rounded-xl font-semibold text-sm transition-colors whitespace-nowrap shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#087849] ${
                      existingItem
                        ? 'bg-[#E6F7ED] text-[#087849] border border-[#B7E7CA] hover:bg-[#D5F2E0] dark:bg-[#193827] dark:text-[#5AD694] dark:border-[#2A593F]'
                        : 'bg-[#087849] text-white hover:bg-[#06623B] dark:bg-[#2EA066] dark:text-[#07160E]'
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
  // 3. MAIN UNIFIED HOME CATALOG SECTIONS (NO DUPLICATES)
  // ---------------------------------------------------------
  return (
    <div className="flex flex-col gap-5">
      {/* Clean Search Bar (single focused entry without duplicate Add Custom CTA) */}
      <div className="relative">
        <Search
          className="w-4 h-4 text-[#0F764A] dark:text-[#44C783] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none"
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
              : 'Search groceries... (Rice, Milk, Oil, Dal)'
          }
          aria-label={lang === 'te' ? 'సరుకులు వెతకండి' : 'Search groceries'}
          className="w-full min-h-[46px] pl-11 pr-4 rounded-xl bg-white dark:bg-[#131F18] border border-slate-200/80 dark:border-[#24372C] text-[#142018] dark:text-[#E7EFE9] placeholder:text-[#748B7D] dark:placeholder:text-[#7F9687] text-sm shadow-[0_2px_8px_rgba(15,118,74,0.04)] focus:outline-none focus:border-[#0F764A] focus:ring-3 focus:ring-[#0F764A]/15 dark:focus:border-[#34B373] dark:focus:ring-[#34B373]/20 transition-all"
        />
      </div>

      {/* Unified Categories Grid */}
      <section className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-base sm:text-lg font-bold tracking-tight text-[#142018] dark:text-[#E7EFE9]">
            {lang === 'te' ? 'కేటగిరీలు (Categories)' : 'Categories'}
          </h2>
          <button
            type="button"
            onClick={() => setShowAllCategories((prev) => !prev)}
            className="min-h-[34px] px-2.5 rounded-xl text-xs sm:text-sm font-semibold text-[#0F764A] dark:text-[#44C783] hover:bg-[#E8F6EE] dark:hover:bg-[#183022] inline-flex items-center gap-1 transition-colors"
          >
            <span>
              {showAllCategories
                ? lang === 'te'
                  ? 'తక్కువ చూపు'
                  : 'Show Less'
                : lang === 'te'
                ? 'అన్నీ చూడండి →'
                : 'See All →'}
            </span>
          </button>
        </div>

        <div className="grid grid-cols-4 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8 gap-2.5 sm:gap-3.5">
          {visibleCategories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => onSelectCategory(cat.id)}
              className="group flex flex-col items-center text-center gap-1.5 rounded-2xl p-1 -m-1 hover:-translate-y-0.5 active:scale-[0.97] transition-all duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0F764A]"
            >
              <CategoryVisual
                categoryId={cat.id}
                imageUrl={cat.imageUrl}
                alt={cat.imageAlt}
                lang={lang}
              />
              <div className="w-full px-0.5">
                <p className="text-[11px] sm:text-xs font-semibold text-[#142018] dark:text-[#E7EFE9] leading-tight line-clamp-2">
                  {lang === 'te' ? cat.te : cat.en}
                </p>
                <p className="text-[10px] text-[#526658] dark:text-[#96AB9C] leading-tight mt-0.5 line-clamp-1 hidden sm:block">
                  {lang === 'te' ? cat.en : cat.te}
                </p>
              </div>
            </button>
          ))}

          {!showAllCategories && (
            <button
              type="button"
              onClick={() => setShowAllCategories(true)}
              className="group flex flex-col items-center text-center gap-1.5 rounded-2xl p-1 -m-1 hover:-translate-y-0.5 active:scale-[0.97] transition-all duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0F764A]"
            >
              <div className="aspect-square w-full rounded-2xl bg-[#E8F6EE] dark:bg-[#162C20] border border-[#C3E7D1] dark:border-[#284C37] flex items-center justify-center shadow-[0_2px_10px_rgba(15,118,74,0.04)] group-hover:bg-[#D5F0DF] transition-colors">
                <div className="grid grid-cols-2 gap-1.5" aria-hidden="true">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#0F764A] dark:bg-[#44C783]" />
                  <span className="w-2.5 h-2.5 rounded-full bg-[#0F764A] dark:bg-[#44C783]" />
                  <span className="w-2.5 h-2.5 rounded-full bg-[#0F764A] dark:bg-[#44C783]" />
                  <span className="w-2.5 h-2.5 rounded-full bg-[#0F764A] dark:bg-[#44C783]" />
                </div>
              </div>
              <p className="text-[11px] sm:text-xs font-semibold text-[#0F764A] dark:text-[#44C783] leading-tight">
                {lang === 'te' ? `మరిన్ని (+${CATALOG.length - 7})` : `More (+${CATALOG.length - 7})`}
              </p>
            </button>
          )}
        </div>
      </section>

      {/* Popular Items Horizontal Showcase with Distinct Product Visuals */}
      <section className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-base sm:text-lg font-bold tracking-tight text-[#142018] dark:text-[#E7EFE9]">
            {lang === 'te' ? 'ప్రముఖ సరుకులు (Popular Items)' : 'Popular Items'}
          </h2>
          <button
            type="button"
            onClick={() => onSelectCategory('fruits-veggies')}
            className="min-h-[34px] px-2.5 rounded-xl text-xs sm:text-sm font-semibold text-[#0F764A] dark:text-[#44C783] hover:bg-[#E8F6EE] dark:hover:bg-[#183022] transition-colors"
          >
            {lang === 'te' ? 'అన్నీ చూడండి →' : 'See All →'}
          </button>
        </div>

        <div className="flex gap-3 overflow-x-auto no-scrollbar pb-1.5 snap-x">
          {popularCatalogItems.map(({ category, item }) => {
            const existing = activeListMap.get(
              `${category.en}::${item.en.toLocaleLowerCase()}`
            );
            const visual = getItemVisual(category, item.en);
            return (
              <div
                key={`pop-${category.id}-${item.en}`}
                className="group snap-start w-[148px] sm:w-[166px] shrink-0 rounded-2xl bg-white dark:bg-[#131F18] border border-slate-200/80 dark:border-[#23352A] p-2.5 flex flex-col gap-2 shadow-[0_2px_10px_rgba(15,118,74,0.04)] hover:shadow-[0_6px_18px_rgba(15,118,74,0.09)] hover:border-[#9AD7B4] dark:hover:border-[#34694D] hover:-translate-y-0.5 transition-all duration-150"
              >
                <button
                  type="button"
                  onClick={() => onSelectCategory(category.id)}
                  className="w-full text-left focus:outline-none rounded-xl"
                >
                  <CategoryVisual
                    categoryId={category.id}
                    imageUrl={visual.imageUrl}
                    itemVisualId={visual.itemVisualId}
                    alt={visual.alt}
                    lang={lang}
                    className="rounded-xl"
                  />
                </button>
                <div className="min-w-0 flex-1 flex flex-col justify-between gap-1.5 px-0.5">
                  <div>
                    <p className="text-xs sm:text-[13px] font-semibold text-[#142018] dark:text-[#E7EFE9] truncate">
                      {lang === 'te' ? item.te : item.en}
                    </p>
                    <p className="text-[11px] text-[#526658] dark:text-[#96AB9C] truncate mt-0.5">
                      {item.defaultQty}
                    </p>
                  </div>
                  <div className="flex items-center justify-between gap-2 pt-0.5">
                    <span className="font-mono text-[13px] font-bold text-[#142018] dark:text-[#E7EFE9] tabular-nums">
                      ₹{item.estPrice || 0}
                    </span>
                    <button
                      type="button"
                      aria-label={
                        lang === 'te'
                          ? `${item.te} లిస్ట్‌లో చేర్చండి`
                          : `Add ${item.en} to list`
                      }
                      onClick={() =>
                        onAddItem(
                          item.te,
                          item.en,
                          item.defaultQty,
                          item.estPrice || 0,
                          category.en
                        )
                      }
                      className={`w-9 h-9 rounded-xl inline-flex items-center justify-center transition-all duration-150 shadow-xs active:scale-95 ${
                        existing
                          ? 'bg-[#E8F6EE] text-[#0F764A] border border-[#96DFB5] dark:bg-[#1A3828] dark:text-[#44C783]'
                          : 'bg-[#0F764A] text-white hover:bg-[#0B5D3A] dark:bg-[#2EA066] dark:text-[#07160E]'
                      }`}
                    >
                      <Plus className="w-4 h-4 stroke-[2.6]" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Recently Purchased Items Section (shown when user has purchased items) */}
      {recentlyPurchasedItems.length > 0 && (
        <section className="flex flex-col gap-3">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-base sm:text-lg font-bold tracking-tight text-[#142018] dark:text-[#E7EFE9]">
              {lang === 'te' ? 'ఇటీవల కొన్న సరుకులు (Recently Purchased)' : 'Recently Purchased'}
            </h2>
            <span className="text-xs font-semibold text-[#0F764A] dark:text-[#44C783] tabular-nums">
              {recentlyPurchasedItems.length} {lang === 'te' ? 'కొన్నవి' : 'items'}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5">
            {recentlyPurchasedItems.map((item) => {
              const matchedCat = CATALOG.find(
                (c) => c.en.toLocaleLowerCase() === item.cat.toLocaleLowerCase()
              );
              const visual = matchedCat
                ? getItemVisual(matchedCat, item.en)
                : { imageUrl: undefined, itemVisualId: undefined, alt: item.en || item.te };
              return (
                <div
                  key={`recent-${item.id}`}
                  className="group rounded-2xl bg-white dark:bg-[#131F18] border border-slate-200/80 dark:border-[#23352A] hover:border-[#9AD7B4] dark:hover:border-[#34694D] p-3 flex items-center justify-between gap-3 shadow-[0_2px_8px_rgba(15,118,74,0.03)] hover:-translate-y-0.5 transition-all duration-150"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-10 h-10 shrink-0">
                      <CategoryVisual
                        categoryId={matchedCat?.id || 'fruits-veggies'}
                        imageUrl={visual.imageUrl}
                        itemVisualId={visual.itemVisualId}
                        alt={visual.alt}
                        lang={lang}
                        className="rounded-xl"
                      />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs sm:text-sm font-semibold text-[#142018] dark:text-[#E7EFE9] truncate">
                        {lang === 'te' ? item.te || item.en : item.en || item.te}
                      </p>
                      <p className="text-[11px] text-[#526658] dark:text-[#96AB9C] tabular-nums truncate">
                        {item.qty}
                        {item.price > 0 ? ` · ₹${item.price}` : ''}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      onAddItem(item.te, item.en, item.qty, item.price || 0, item.cat)
                    }
                    className="min-h-[36px] px-3 rounded-xl bg-[#E8F6EE] hover:bg-[#D4F1DF] text-[#0F764A] dark:bg-[#193827] dark:text-[#44C783] text-xs font-semibold shrink-0 transition-colors active:scale-95"
                  >
                    {lang === 'te' ? '+ మళ్లీ' : '+ Re-add'}
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
