import { memo, useCallback, useMemo, useState } from 'react';
import { Check, Plus, Search, X } from 'lucide-react';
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

const CATALOG_BY_ID_MAP = new Map<string, CatalogCategory>(
  CATALOG.map((cat) => [cat.id, cat])
);
const CATALOG_BY_EN_MAP = new Map<string, CatalogCategory>(
  CATALOG.map((cat) => [cat.en.toLocaleLowerCase(), cat])
);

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

interface CatalogProductRowProps {
  category: CatalogCategory;
  item: CatalogCategory['items'][number];
  prefix: string;
  lang: LanguageCode;
  existingQty?: string;
  selectedQty?: string;
  onQtyChange: (itemKey: string, value: string) => void;
  onAddItem: (te: string, en: string, qty: string, price: number, category: string) => boolean;
  onClearQty: (itemKey: string) => void;
  onValidationError: (message: string) => void;
}

const CatalogProductRow = memo(function CatalogProductRow({
  category,
  item,
  prefix,
  lang,
  existingQty,
  selectedQty,
  onQtyChange,
  onAddItem,
  onClearQty,
  onValidationError,
}: CatalogProductRowProps) {
  const itemKey = `${category.id}::${item.en}`;
  const currentQty = selectedQty ?? item.defaultQty;
  const options = getQuantityOptions(category.unitType, item.defaultQty);
  const selectId = `${prefix}-qty-${category.id}-${item.en.replace(/[^a-zA-Z0-9]/g, '-')}`;
  const visual = getItemVisual(category, item.en);

  return (
    <div className="group rounded-2xl bg-white dark:bg-[#1D2922] border border-[#E5EAE6] dark:border-[#344239] p-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 sm:gap-3 hover:border-[#16834A]/50 dark:hover:border-[#42B875]/60 transition-colors">
      <div className="flex items-start sm:items-center gap-3 min-w-0 flex-1">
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
          <p className="text-sm sm:text-[15px] font-semibold text-[#202B24] dark:text-[#F4F7F4] leading-snug break-words">
            {lang === 'te' ? item.te : item.en}
          </p>
          <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-[#5E6B63] dark:text-[#AAB7AE] mt-0.5">
            <span className="break-words">{lang === 'te' ? item.en : item.te}</span>
            {item.estPrice ? (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono font-semibold text-[#16834A] dark:text-[#42B875] tabular-nums shrink-0">
                  ₹{item.estPrice}
                </span>
              </>
            ) : null}
            {existingQty && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono text-[#219653] dark:text-[#42B875] font-semibold shrink-0 inline-flex items-center gap-0.5">
                  <Check className="w-3 h-3" aria-hidden="true" />
                  {existingQty}
                </span>
              </>
            )}
          </div>
        </div>
      </div>

      <div className="flex items-center justify-end sm:justify-start gap-2 shrink-0 pl-[60px] sm:pl-0">
        <select
          id={selectId}
          aria-label={lang === 'te' ? `${item.te} పరిమాణం` : `Quantity for ${item.en}`}
          value={currentQty}
          onChange={(e) => onQtyChange(itemKey, e.target.value)}
          className="min-h-[44px] flex-1 sm:flex-initial sm:max-w-[110px] rounded-xl bg-[#F7F9F7] dark:bg-[#121A16] border border-[#E5EAE6] dark:border-[#344239] font-mono text-xs font-medium px-2.5 text-[#202B24] dark:text-[#F4F7F4] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#16834A]"
        >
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
                lang === 'te' ? 'పరిమాణం ఎంచుకోండి' : 'Please select a quantity.'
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
              onClearQty(itemKey);
            }
          }}
          className={`min-h-[44px] px-3.5 rounded-xl font-semibold text-xs sm:text-sm transition-colors whitespace-nowrap shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#16834A] ${
            existingQty
              ? 'bg-[#E8F5EC] text-[#105C37] border border-[#16834A]/25 hover:bg-[#d8eedf] dark:bg-[#121A16] dark:text-[#42B875] dark:border-[#344239]'
              : 'bg-[#16834A] hover:bg-[#105C37] text-white dark:bg-[#42B875] dark:text-[#0C1B12]'
          }`}
        >
          {existingQty
            ? lang === 'te'
              ? 'మార్చు'
              : 'Update'
            : lang === 'te'
            ? '+ జోడించు'
            : '+ Add'}
        </button>
      </div>
    </div>
  );
});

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
    () => (selectedCategoryId ? CATALOG_BY_ID_MAP.get(selectedCategoryId) : undefined),
    [selectedCategoryId]
  );

  const normalizedQuery = searchQuery.trim().toLocaleLowerCase();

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
      const cat = CATALOG_BY_ID_MAP.get(pick.catId);
      const found = cat?.items.find((i) => i.en === pick.en);
      if (cat && found) {
        resolved.push({ category: cat, item: found });
      }
    }
    return resolved;
  }, []);

  const recentlyPurchasedItems = useMemo(() => {
    return items.filter((i) => i.purchased).slice(0, 6);
  }, [items]);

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
    return priorityIds
      .map((id) => CATALOG_BY_ID_MAP.get(id))
      .filter((c): c is CatalogCategory => Boolean(c));
  }, [showAllCategories]);

  const handleQtyChange = useCallback((itemKey: string, value: string) => {
    setSelectedQuantities((prev) => ({ ...prev, [itemKey]: value }));
  }, []);

  const handleClearQty = useCallback((itemKey: string) => {
    setSelectedQuantities((prev) => {
      if (!(itemKey in prev)) return prev;
      const next = { ...prev };
      delete next[itemKey];
      return next;
    });
  }, []);

  return (
    <div className="flex flex-col gap-5">
      {/* Clean Search Bar */}
      <div className="relative">
        <Search
          className="w-4 h-4 text-[#16834A] dark:text-[#42B875] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none"
          aria-hidden="true"
        />
        <input
          id="cat-search"
          type="search"
          value={searchQuery}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder={
            lang === 'te'
              ? 'సరుకులు వెతకండి... (బియ్యం, కందిపప్పు, పాలు)'
              : 'Search groceries... (Rice, Milk, Oil, Dal)'
          }
          aria-label={lang === 'te' ? 'సరుకులు వెతకండి' : 'Search groceries'}
          className="w-full min-h-[46px] pl-11 pr-10 rounded-2xl bg-white dark:bg-[#1D2922] border border-[#E5EAE6] dark:border-[#344239] text-[#202B24] dark:text-[#F4F7F4] placeholder:text-[#78847C] dark:placeholder:text-[#AAB7AE] text-sm focus:outline-none focus:border-[#16834A] dark:focus:border-[#42B875] transition-colors"
        />
        {searchQuery && (
          <button
            type="button"
            onClick={() => onSearchChange('')}
            aria-label={lang === 'te' ? 'శోధన క్లియర్' : 'Clear search'}
            className="absolute right-2 top-1/2 -translate-y-1/2 min-w-[36px] min-h-[36px] rounded-xl inline-flex items-center justify-center text-[#5E6B63] dark:text-[#AAB7AE] hover:bg-[#E8F5EC] dark:hover:bg-[#121A16]"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        )}
      </div>

      {/* Inline Search Results when user types a query */}
      {normalizedQuery ? (
        <section className="flex flex-col gap-3">
          <p className="text-xs sm:text-sm font-semibold text-[#5E6B63] dark:text-[#AAB7AE] tabular-nums">
            {lang === 'te'
              ? `"${searchQuery}" కోసం ${searchResults.length} ఫలితాలు`
              : `${searchResults.length} results for "${searchQuery}"`}
          </p>

          {searchResults.length === 0 ? (
            <div className="rounded-2xl bg-white dark:bg-[#1D2922] border border-[#E5EAE6] dark:border-[#344239] py-10 px-6 text-center flex flex-col items-center gap-3">
              <p className="text-sm sm:text-base font-semibold text-[#202B24] dark:text-[#F4F7F4]">
                {lang === 'te'
                  ? 'ఈ పేరుతో సరుకులు కనుగొనబడలేదు.'
                  : 'No matching groceries found.'}
              </p>
              <button
                type="button"
                onClick={onOpenCustomModal}
                className="min-h-[42px] px-5 rounded-xl bg-[#FF9F43] hover:bg-[#f29132] text-[#202B24] text-sm font-bold"
              >
                {lang === 'te' ? '+ వస్తువు జోడించండి' : '+ Add Item'}
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {searchResults.map(({ category, item }) => {
                const itemKey = `${category.id}::${item.en}`;
                const existingItem = activeListMap.get(
                  `${category.en}::${item.en.toLocaleLowerCase()}`
                );
                return (
                  <CatalogProductRow
                    key={`search-${itemKey}`}
                    category={category}
                    item={item}
                    prefix="search"
                    lang={lang}
                    existingQty={existingItem?.qty}
                    selectedQty={selectedQuantities[itemKey]}
                    onQtyChange={handleQtyChange}
                    onAddItem={onAddItem}
                    onClearQty={handleClearQty}
                    onValidationError={onValidationError}
                  />
                );
              })}
            </div>
          )}
        </section>
      ) : (
        <>
          {/* Inline Categories Grid directly on Home Screen */}
          <section className="flex flex-col gap-3">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-base sm:text-lg font-bold tracking-tight text-[#202B24] dark:text-[#F4F7F4]">
                {lang === 'te' ? 'సరుకుల కేటగిరీలు' : 'Grocery Categories'}
              </h2>
              <button
                type="button"
                onClick={() => setShowAllCategories((prev) => !prev)}
                className="min-h-[34px] px-2.5 rounded-xl text-xs sm:text-sm font-semibold text-[#16834A] dark:text-[#42B875] hover:bg-[#E8F5EC] dark:hover:bg-[#1D2922] inline-flex items-center gap-1 transition-colors"
              >
                <span>
                  {showAllCategories
                    ? lang === 'te'
                      ? 'తక్కువ చూపు'
                      : 'Show Less'
                    : lang === 'te'
                    ? 'అన్నీ చూడండి'
                    : 'See All'}
                </span>
              </button>
            </div>

            <div className="grid grid-cols-4 sm:grid-cols-5 md:grid-cols-6 lg:grid-cols-8 gap-2.5 sm:gap-3">
              {visibleCategories.map((cat) => {
                const isSelected = cat.id === selectedCategoryId;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => onSelectCategory(isSelected ? null : cat.id)}
                    className={`group flex flex-col items-center text-center gap-1.5 rounded-2xl p-1.5 transition-all duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#16834A] border ${
                      isSelected
                        ? 'bg-[#E8F5EC] dark:bg-[#23382C] border-[#16834A] dark:border-[#42B875]'
                        : 'bg-transparent border-transparent hover:bg-[#E8F5EC]/60 dark:hover:bg-[#1D2922]/70'
                    }`}
                  >
                    <CategoryVisual
                      categoryId={cat.id}
                      imageUrl={cat.imageUrl}
                      alt={cat.imageAlt}
                      lang={lang}
                      className={
                        isSelected
                          ? 'border-[#16834A] dark:border-[#42B875]'
                          : ''
                      }
                    />
                    <div className="w-full px-0.5">
                      <p
                        className={`text-[11px] sm:text-xs font-semibold leading-tight line-clamp-2 ${
                          isSelected
                            ? 'text-[#105C37] dark:text-[#42B875]'
                            : 'text-[#202B24] dark:text-[#F4F7F4]'
                        }`}
                      >
                        {lang === 'te' ? cat.te : cat.en}
                      </p>
                    </div>
                  </button>
                );
              })}

              {!showAllCategories && (
                <button
                  type="button"
                  onClick={() => setShowAllCategories(true)}
                  className="group flex flex-col items-center text-center gap-1.5 rounded-2xl p-1.5 border border-transparent hover:bg-[#E8F5EC]/60 dark:hover:bg-[#1D2922]/70 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#16834A]"
                >
                  <div className="aspect-square w-full rounded-2xl bg-[#E8F5EC] dark:bg-[#1D2922] border border-[#E5EAE6] dark:border-[#344239] flex items-center justify-center">
                    <div className="grid grid-cols-2 gap-1.5" aria-hidden="true">
                      <span className="w-2.5 h-2.5 rounded-full bg-[#16834A] dark:bg-[#42B875]" />
                      <span className="w-2.5 h-2.5 rounded-full bg-[#16834A] dark:bg-[#42B875]" />
                      <span className="w-2.5 h-2.5 rounded-full bg-[#16834A] dark:bg-[#42B875]" />
                      <span className="w-2.5 h-2.5 rounded-full bg-[#16834A] dark:bg-[#42B875]" />
                    </div>
                  </div>
                  <p className="text-[11px] sm:text-xs font-semibold text-[#16834A] dark:text-[#42B875] leading-tight">
                    {lang === 'te' ? `మరిన్ని (+${CATALOG.length - 7})` : `More (+${CATALOG.length - 7})`}
                  </p>
                </button>
              )}
            </div>
          </section>

          {/* Inline Selected Category Products Panel (remains inside Home screen) */}
          {activeCategory && (
            <section
              aria-label={lang === 'te' ? activeCategory.te : activeCategory.en}
              className="rounded-2xl bg-[#E8F5EC]/65 dark:bg-[#1D2922] border border-[#E5EAE6] dark:border-[#344239] p-4 sm:p-5 flex flex-col gap-4"
            >
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-12 h-12 shrink-0">
                    <CategoryVisual
                      categoryId={activeCategory.id}
                      imageUrl={activeCategory.imageUrl}
                      alt={activeCategory.imageAlt}
                      lang={lang}
                      className="rounded-xl"
                    />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-base sm:text-lg font-bold text-[#202B24] dark:text-[#F4F7F4] break-words leading-snug">
                      {lang === 'te' ? activeCategory.te : activeCategory.en}
                    </h3>
                    <p className="text-xs text-[#5E6B63] dark:text-[#AAB7AE] tabular-nums">
                      {activeCategory.items.length}{' '}
                      {lang === 'te' ? 'రకాల సరుకులు' : 'items available'}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={onOpenCustomModal}
                    className="min-h-[42px] px-3 rounded-xl bg-[#FF9F43] hover:bg-[#f29132] text-[#202B24] text-xs font-bold inline-flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{lang === 'te' ? 'జోడించు' : 'Custom'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onSelectCategory(null)}
                    aria-label={lang === 'te' ? 'మూసివేయండి' : 'Close category'}
                    className="min-w-[42px] min-h-[42px] rounded-xl bg-white dark:bg-[#121A16] border border-[#E5EAE6] dark:border-[#344239] text-[#5E6B63] dark:text-[#AAB7AE] inline-flex items-center justify-center hover:text-[#202B24]"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {activeCategory.items.map((item) => {
                  const itemKey = `${activeCategory.id}::${item.en}`;
                  const existingItem = activeListMap.get(
                    `${activeCategory.en}::${item.en.toLocaleLowerCase()}`
                  );
                  return (
                    <CatalogProductRow
                      key={`inline-cat-${itemKey}`}
                      category={activeCategory}
                      item={item}
                      prefix="inline-cat"
                      lang={lang}
                      existingQty={existingItem?.qty}
                      selectedQty={selectedQuantities[itemKey]}
                      onQtyChange={handleQtyChange}
                      onAddItem={onAddItem}
                      onClearQty={handleClearQty}
                      onValidationError={onValidationError}
                    />
                  );
                })}
              </div>
            </section>
          )}

          {/* Popular Items Showcase */}
          <section className="flex flex-col gap-3">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-base sm:text-lg font-bold tracking-tight text-[#202B24] dark:text-[#F4F7F4]">
                {lang === 'te' ? 'ప్రముఖ సరుకులు' : 'Popular Items'}
              </h2>
              {!activeCategory && (
                <button
                  type="button"
                  onClick={() => onSelectCategory('fruits-veggies')}
                  className="min-h-[34px] px-2.5 rounded-xl text-xs sm:text-sm font-semibold text-[#16834A] dark:text-[#42B875] hover:bg-[#E8F5EC] dark:hover:bg-[#1D2922] transition-colors"
                >
                  {lang === 'te' ? 'అన్నీ చూడండి' : 'Browse All'}
                </button>
              )}
            </div>

            <div className="flex gap-3 overflow-x-auto no-scrollbar pb-1 snap-x">
              {popularCatalogItems.map(({ category, item }) => {
                const existing = activeListMap.get(
                  `${category.en}::${item.en.toLocaleLowerCase()}`
                );
                const visual = getItemVisual(category, item.en);
                return (
                  <div
                    key={`pop-${category.id}-${item.en}`}
                    className="group snap-start w-[162px] sm:w-[172px] shrink-0 rounded-2xl bg-white dark:bg-[#1D2922] border border-[#E5EAE6] dark:border-[#344239] p-2.5 flex flex-col gap-2 hover:border-[#16834A]/50 dark:hover:border-[#42B875]/60 transition-colors"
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
                        <p className="text-xs sm:text-[13px] font-semibold text-[#202B24] dark:text-[#F4F7F4] leading-snug line-clamp-2 break-words min-h-[2.25rem]">
                          {lang === 'te' ? item.te : item.en}
                        </p>
                        <p className="text-[11px] text-[#5E6B63] dark:text-[#AAB7AE] break-words mt-0.5">
                          {item.defaultQty}
                        </p>
                      </div>
                      <div className="flex items-center justify-between gap-2 pt-0.5">
                        <span className="font-mono text-[13px] font-bold text-[#202B24] dark:text-[#F4F7F4] tabular-nums">
                          ₹{item.estPrice || 0}
                        </span>
                        <button
                          type="button"
                          aria-label={
                            lang === 'te'
                              ? `${item.te} జాబితాలో చేర్చండి`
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
                          className={`min-w-[44px] min-h-[44px] rounded-xl inline-flex items-center justify-center transition-colors active:scale-95 ${
                            existing
                              ? 'bg-[#E8F5EC] text-[#105C37] border border-[#16834A]/25 dark:bg-[#121A16] dark:text-[#42B875]'
                              : 'bg-[#16834A] text-white hover:bg-[#105C37] dark:bg-[#42B875] dark:text-[#0C1B12]'
                          }`}
                        >
                          {existing ? (
                            <Check className="w-4 h-4 stroke-[2.6]" aria-hidden="true" />
                          ) : (
                            <Plus className="w-4 h-4 stroke-[2.6]" aria-hidden="true" />
                          )}
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Recently Purchased Quick Re-add */}
          {recentlyPurchasedItems.length > 0 && (
            <section className="flex flex-col gap-3">
              <div className="flex items-center justify-between gap-3">
                <h2 className="text-base sm:text-lg font-bold tracking-tight text-[#202B24] dark:text-[#F4F7F4]">
                  {lang === 'te' ? 'ఇటీవల కొనుగోలు చేసినవి' : 'Recently Purchased'}
                </h2>
                <span className="text-xs font-semibold text-[#16834A] dark:text-[#42B875] tabular-nums">
                  {recentlyPurchasedItems.length}{' '}
                  {lang === 'te' ? 'వస్తువులు' : 'items'}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5">
                {recentlyPurchasedItems.map((item) => {
                  const matchedCat = CATALOG_BY_EN_MAP.get(item.cat.toLocaleLowerCase());
                  const visual = matchedCat
                    ? getItemVisual(matchedCat, item.en)
                    : { imageUrl: undefined, itemVisualId: undefined, alt: item.en || item.te };
                  return (
                    <div
                      key={`recent-${item.id}`}
                      className="rounded-2xl bg-white dark:bg-[#1D2922] border border-[#E5EAE6] dark:border-[#344239] p-3 flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-2.5 min-w-0 flex-1">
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
                        <div className="min-w-0 flex-1">
                          <p className="text-xs sm:text-sm font-semibold text-[#202B24] dark:text-[#F4F7F4] break-words leading-snug">
                            {lang === 'te' ? item.te || item.en : item.en || item.te}
                          </p>
                          <p className="text-[11px] text-[#5E6B63] dark:text-[#AAB7AE] tabular-nums break-words mt-0.5">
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
                        className="min-h-[44px] px-3.5 rounded-xl bg-[#E8F5EC] hover:bg-[#d8eedf] text-[#105C37] dark:bg-[#121A16] dark:text-[#42B875] text-xs font-semibold shrink-0 transition-colors active:scale-95"
                      >
                        {lang === 'te' ? '+ మళ్లీ' : '+ Re-add'}
                      </button>
                    </div>
                  );
                })}
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}
