import { useMemo, useState } from 'react';
import {
  Check,
  CheckCheck,
  ChevronLeft,
  ChevronRight,
  FileDown,
  MessageCircle,
  Minus,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  Share2,
  ShoppingBasket,
  Trash2,
  Users,
} from 'lucide-react';
import { ALL_UNIT_OPTIONS, CATALOG } from '../data/catalog';
import {
  GroceryItem,
  LanguageCode,
  ListFilter,
  SharedListDoc,
} from '../types/grocery';
import { formatMonthLabel } from '../utils/storage';
import { CategoryVisual } from './CategoryVisual';

interface MyListViewProps {
  lang: LanguageCode;
  monthKey: string;
  monthlyBudget: number;
  items: GroceryItem[];
  activeSharedList: SharedListDoc | null;
  currentUserId: string | null;
  savedLiveLists: Array<{ listId: string; title: string; role: 'owner' | 'editor' }>;
  onSelectLocalList: () => void;
  onSelectLiveList: (listId: string) => void;
  onChangeMonth: (delta: number) => void;
  onUpdateBudget: (budget: number) => void;
  onTogglePurchased: (id: string) => void;
  onUpdateQty: (id: string, qty: string) => void;
  onUpdatePrice: (id: string, price: number) => void;
  onEditItem: (item: GroceryItem) => void;
  onDeleteItem: (id: string) => void;
  onMarkAllPurchased: () => void;
  onUnmarkAll: () => void;
  onClearPurchased: () => void;
  onStartShopping: () => void;
  onOpenShareModal: () => void;
  onQuickDownloadPdf: () => void;
  onQuickWhatsApp: () => void;
  onBrowseCategories: () => void;
  onOpenCustomModal: () => void;
}

export function MyListView({
  lang,
  monthKey,
  monthlyBudget,
  items,
  activeSharedList,
  currentUserId,
  savedLiveLists,
  onSelectLocalList,
  onSelectLiveList,
  onChangeMonth,
  onUpdateBudget,
  onTogglePurchased,
  onUpdateQty,
  onUpdatePrice,
  onEditItem,
  onDeleteItem,
  onMarkAllPurchased,
  onUnmarkAll,
  onClearPurchased,
  onStartShopping,
  onOpenShareModal,
  onQuickDownloadPdf,
  onQuickWhatsApp,
  onBrowseCategories,
  onOpenCustomModal,
}: MyListViewProps) {
  const [filter, setFilter] = useState<ListFilter>('all');
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);
  const [confirmDeleteItem, setConfirmDeleteItem] = useState<GroceryItem | null>(null);
  const [isEditingBudget, setIsEditingBudget] = useState(false);

  const isLive = Boolean(activeSharedList);
  const isLiveOwner = Boolean(
    activeSharedList && currentUserId && activeSharedList.ownerId === currentUserId
  );
  const canDeleteItems = !isLive || isLiveOwner;
  const canEditDetails = !isLive || isLiveOwner;

  const stats = useMemo(() => {
    const total = items.length;
    const purchasedCount = items.filter((i) => i.purchased).length;
    const pendingCount = total - purchasedCount;
    const totalSpend = items.reduce((sum, i) => sum + (Number(i.price) || 0), 0);
    const completion = total > 0 ? Math.round((purchasedCount / total) * 100) : 0;
    const remainingBudget = monthlyBudget - totalSpend;
    const budgetPercent =
      monthlyBudget > 0 ? Math.min(100, Math.round((totalSpend / monthlyBudget) * 100)) : completion;
    return {
      total,
      purchasedCount,
      pendingCount,
      totalSpend,
      completion,
      remainingBudget,
      budgetPercent,
    };
  }, [items, monthlyBudget]);

  const pendingItems = useMemo(() => items.filter((i) => !i.purchased), [items]);
  const purchasedItems = useMemo(() => items.filter((i) => i.purchased), [items]);

  const monthTitle = formatMonthLabel(monthKey, lang);
  const listTitle = activeSharedList?.title || monthTitle;

  const ringRadius = 32;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringValue = monthlyBudget > 0 ? stats.budgetPercent : stats.completion;
  const ringOffset = ringCircumference - (ringValue / 100) * ringCircumference;

  const renderItemRow = (item: GroceryItem) => {
    const unitList = ALL_UNIT_OPTIONS.includes(item.qty)
      ? ALL_UNIT_OPTIONS
      : [item.qty, ...ALL_UNIT_OPTIONS];
    const currentUnitIndex = unitList.indexOf(item.qty);
    const matchedCat = CATALOG.find(
      (c) => c.en.toLocaleLowerCase() === item.cat.toLocaleLowerCase()
    );

    return (
      <div
        key={item.id}
        className={`rounded-2xl border p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors duration-150 ${
          item.purchased
            ? 'bg-[#E8F5EC] border-[#B8E2C8] dark:bg-[#192D22] dark:border-[#2C543E]'
            : 'bg-white border-[#E5EAE6] dark:bg-[#1D2922] dark:border-[#344239] hover:border-[#16834A]/50 dark:hover:border-[#42B875]/60'
        }`}
      >
        {/* Checkbox + Category Thumbnail + Bilingual Name */}
        <div className="flex items-center gap-3 min-w-0 flex-1">
          <button
            type="button"
            role="checkbox"
            aria-checked={item.purchased}
            aria-label={
              lang === 'te'
                ? `${item.te || item.en} కొనుగోలు చేసినట్లు గుర్తించు`
                : `Mark ${item.en || item.te} as purchased`
            }
            onClick={() => onTogglePurchased(item.id)}
            className="min-w-[44px] min-h-[44px] -ml-1.5 flex items-center justify-center shrink-0 rounded-xl focus:outline-none focus-visible:ring-2 focus-visible:ring-[#16834A]"
          >
            <span
              className={`w-6 h-6 rounded-lg border-2 flex items-center justify-center transition-all duration-150 ${
                item.purchased
                  ? 'animate-check-pop bg-[#219653] border-[#219653] text-white dark:bg-[#42B875] dark:border-[#42B875] dark:text-[#0C1B12]'
                  : 'bg-white dark:bg-[#121A16] border-[#78847C] dark:border-[#AAB7AE]'
              }`}
            >
              {item.purchased && <Check className="w-4 h-4 stroke-[3]" />}
            </span>
          </button>

          <div className="w-11 h-11 shrink-0">
            <CategoryVisual
              categoryId={matchedCat?.id || 'fruits-veggies'}
              imageUrl={matchedCat?.imageUrl}
              alt={item.en || item.te}
              lang={lang}
              className="rounded-xl"
            />
          </div>

          <div className="min-w-0 flex-1">
            <p
              className={`text-[15px] font-semibold leading-snug truncate ${
                item.purchased
                  ? 'line-through text-[#5E6B63] dark:text-[#AAB7AE]'
                  : 'text-[#202B24] dark:text-[#F4F7F4]'
              }`}
            >
              {lang === 'te' ? item.te || item.en : item.en || item.te}
            </p>
            <div className="flex flex-wrap items-center gap-1.5 text-xs text-[#5E6B63] dark:text-[#AAB7AE] mt-0.5 truncate">
              {item.te && item.en && item.te !== item.en && (
                <>
                  <span className="truncate">{lang === 'te' ? item.en : item.te}</span>
                  <span aria-hidden="true">·</span>
                </>
              )}
              <span className="truncate">{item.cat}</span>
              {item.updatedByName && isLive && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{item.updatedByName}</span>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Quantity Stepper + Price + Edit + Delete */}
        <div className="flex flex-wrap items-center justify-between sm:justify-end gap-2 pl-9 sm:pl-0 shrink-0">
          <div className="inline-flex items-center rounded-xl bg-[#F7F9F7] dark:bg-[#121A16] border border-[#E5EAE6] dark:border-[#344239] p-0.5">
            <button
              type="button"
              disabled={currentUnitIndex <= 0}
              aria-label={
                lang === 'te'
                  ? `${item.te || item.en} పరిమాణం తగ్గించు`
                  : `Decrease quantity for ${item.en || item.te}`
              }
              onClick={() => {
                if (currentUnitIndex > 0) {
                  onUpdateQty(item.id, unitList[currentUnitIndex - 1]);
                }
              }}
              className="w-8 h-9 rounded-lg inline-flex items-center justify-center text-[#202B24] dark:text-[#F4F7F4] hover:bg-[#E8F5EC] dark:hover:bg-[#1D2922] disabled:opacity-35 transition-colors"
            >
              <Minus className="w-3.5 h-3.5" aria-hidden="true" />
            </button>

            <select
              aria-label={
                lang === 'te'
                  ? `${item.te || item.en} పరిమాణం`
                  : `Quantity for ${item.en || item.te}`
              }
              value={item.qty}
              onChange={(e) => onUpdateQty(item.id, e.target.value)}
              className="h-9 max-w-[92px] bg-transparent font-mono text-xs font-semibold text-center text-[#202B24] dark:text-[#F4F7F4] px-1 focus:outline-none"
            >
              {unitList.map((u) => (
                <option key={u} value={u} className="bg-white dark:bg-[#1D2922]">
                  {u}
                </option>
              ))}
            </select>

            <button
              type="button"
              disabled={currentUnitIndex >= unitList.length - 1}
              aria-label={
                lang === 'te'
                  ? `${item.te || item.en} పరిమాణం పెంచు`
                  : `Increase quantity for ${item.en || item.te}`
              }
              onClick={() => {
                if (currentUnitIndex < unitList.length - 1) {
                  onUpdateQty(item.id, unitList[currentUnitIndex + 1]);
                }
              }}
              className="w-8 h-9 rounded-lg inline-flex items-center justify-center text-[#16834A] dark:text-[#42B875] hover:bg-[#E8F5EC] dark:hover:bg-[#1D2922] disabled:opacity-35 transition-colors"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>

          <div className="relative flex items-center">
            <span
              className="absolute left-2.5 text-xs font-mono font-bold text-[#16834A] dark:text-[#42B875] pointer-events-none"
              aria-hidden="true"
            >
              ₹
            </span>
            <input
              type="number"
              min={0}
              max={10000000}
              aria-label={
                lang === 'te'
                  ? `${item.te || item.en} ధర`
                  : `Price in rupees for ${item.en || item.te}`
              }
              value={item.price === 0 ? '' : item.price}
              placeholder="0"
              onChange={(e) => {
                const raw = e.target.value;
                const num = raw === '' ? 0 : Number(raw);
                if (Number.isFinite(num) && num >= 0 && num <= 10000000) {
                  onUpdatePrice(item.id, num);
                }
              }}
              className="w-[72px] min-h-[40px] pl-6 pr-2 rounded-xl bg-[#F7F9F7] dark:bg-[#121A16] border border-[#E5EAE6] dark:border-[#344239] font-mono text-xs font-bold tabular-nums text-[#202B24] dark:text-[#F4F7F4] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#16834A]"
            />
          </div>

          <div className="inline-flex items-center gap-1">
            {canEditDetails && (
              <button
                type="button"
                onClick={() => onEditItem(item)}
                aria-label={
                  lang === 'te'
                    ? `${item.te || item.en} సవరించు`
                    : `Edit ${item.en || item.te}`
                }
                className="min-w-[38px] min-h-[40px] flex items-center justify-center rounded-xl text-[#16834A] dark:text-[#42B875] hover:bg-[#E8F5EC] dark:hover:bg-[#121A16] transition-colors"
              >
                <Pencil className="w-4 h-4" />
              </button>
            )}

            {canDeleteItems && (
              <button
                type="button"
                onClick={() => setConfirmDeleteItem(item)}
                aria-label={
                  lang === 'te'
                    ? `${item.te || item.en} తొలగించు`
                    : `Remove ${item.en || item.te}`
                }
                className="min-w-[38px] min-h-[40px] flex items-center justify-center rounded-xl text-[#E54848] dark:text-[#f88f8f] hover:bg-[#E54848]/10 transition-colors"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="flex flex-col gap-5 pb-16">
      {/* Live vs Local List Switcher */}
      {(savedLiveLists.length > 0 || activeSharedList) && (
        <div className="rounded-2xl bg-[#E8F5EC] dark:bg-[#1D2922] border border-[#E5EAE6] dark:border-[#344239] p-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#105C37] dark:text-[#42B875]">
            <Users className="w-4 h-4" aria-hidden="true" />
            <span>
              {activeSharedList
                ? lang === 'te'
                  ? `లైవ్ ఫ్యామిలీ లిస్ట్: ${activeSharedList.title}`
                  : `Live Family Sync: ${activeSharedList.title}`
                : lang === 'te'
                ? 'స్థానిక జాబితా'
                : 'Personal Monthly List'}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={onSelectLocalList}
              className={`min-h-[34px] px-3 rounded-xl text-xs font-semibold transition-colors ${
                !activeSharedList
                  ? 'bg-[#16834A] text-white dark:bg-[#42B875] dark:text-[#0C1B12]'
                  : 'bg-white dark:bg-[#121A16] text-[#202B24] dark:text-[#F4F7F4] border border-[#E5EAE6] dark:border-[#344239]'
              }`}
            >
              {lang === 'te' ? 'నా జాబితా' : 'My List'}
            </button>
            {savedLiveLists.map((l) => (
              <button
                key={l.listId}
                type="button"
                onClick={() => onSelectLiveList(l.listId)}
                className={`min-h-[34px] px-3 rounded-xl text-xs font-semibold transition-colors max-w-[180px] truncate ${
                  activeSharedList?.id === l.listId
                    ? 'bg-[#16834A] text-white dark:bg-[#42B875] dark:text-[#0C1B12]'
                    : 'bg-white dark:bg-[#121A16] text-[#202B24] dark:text-[#F4F7F4] border border-[#E5EAE6] dark:border-[#344239]'
                }`}
              >
                {l.title}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* List Header, Progress & Summary Card */}
      <section className="rounded-2xl bg-white dark:bg-[#1D2922] border border-[#E5EAE6] dark:border-[#344239] p-4 sm:p-6 flex flex-col gap-4">
        <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#E5EAE6] dark:border-[#344239]">
          {!isLive ? (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onChangeMonth(-1)}
                aria-label={lang === 'te' ? 'గత నెల' : 'Previous month'}
                className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl bg-[#F7F9F7] dark:bg-[#121A16] border border-[#E5EAE6] dark:border-[#344239] text-[#202B24] dark:text-[#F4F7F4] hover:bg-[#E8F5EC]"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <div className="px-1">
                <p className="text-[11px] font-semibold text-[#5E6B63] dark:text-[#AAB7AE]">
                  {lang === 'te' ? 'నా సరుకుల జాబితా' : 'My Grocery List'}
                </p>
                <h2 className="text-base sm:text-lg font-bold text-[#202B24] dark:text-[#F4F7F4]">
                  {listTitle}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => onChangeMonth(1)}
                aria-label={lang === 'te' ? 'తదుపరి నెల' : 'Next month'}
                className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl bg-[#F7F9F7] dark:bg-[#121A16] border border-[#E5EAE6] dark:border-[#344239] text-[#202B24] dark:text-[#F4F7F4] hover:bg-[#E8F5EC]"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <div>
              <p className="text-xs font-semibold text-[#16834A] dark:text-[#42B875]">
                {lang === 'te' ? 'లైవ్ ఫ్యామిలీ జాబితా' : 'Live Family Grocery List'}
              </p>
              <h2 className="text-lg font-bold text-[#202B24] dark:text-[#F4F7F4]">
                {activeSharedList?.title}
              </h2>
            </div>
          )}

          <button
            type="button"
            disabled={items.length === 0}
            onClick={onStartShopping}
            className="min-h-[40px] px-3.5 rounded-xl bg-[#E8F5EC] dark:bg-[#121A16] text-[#105C37] dark:text-[#42B875] border border-[#16834A]/20 dark:border-[#344239] text-xs font-bold inline-flex items-center gap-1.5 hover:bg-[#d8eedf] disabled:opacity-45 whitespace-nowrap"
          >
            <Play className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
            <span>{lang === 'te' ? 'షాపింగ్ మోడ్' : 'Shopping Mode'}</span>
          </button>
        </div>

        {/* Circular Progress + Monthly Budget */}
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-4 min-w-0">
            <div className="relative w-20 h-20 shrink-0 flex items-center justify-center">
              <svg viewBox="0 0 80 80" className="w-full h-full -rotate-90" aria-hidden="true">
                <circle
                  cx="40"
                  cy="40"
                  r={ringRadius}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="8"
                  className="text-[#E8F5EC] dark:text-[#121A16]"
                />
                <circle
                  cx="40"
                  cy="40"
                  r={ringRadius}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="8"
                  strokeLinecap="round"
                  strokeDasharray={ringCircumference}
                  strokeDashoffset={ringOffset}
                  className={
                    stats.remainingBudget < 0 && monthlyBudget > 0
                      ? 'text-[#E54848] transition-all duration-300'
                      : 'text-[#16834A] dark:text-[#42B875] transition-all duration-300'
                  }
                />
              </svg>
              <span className="absolute text-sm font-extrabold font-mono tabular-nums text-[#202B24] dark:text-[#F4F7F4]">
                {ringValue}%
              </span>
            </div>

            <div className="min-w-0">
              <p className="text-xs font-semibold text-[#5E6B63] dark:text-[#AAB7AE]">
                {lang === 'te' ? 'నెలవారీ బడ్జెట్' : 'Monthly Budget'}
              </p>

              {isEditingBudget ? (
                <div className="flex items-center gap-1.5 mt-1">
                  <div className="relative flex items-center">
                    <span className="absolute left-2.5 font-mono text-sm font-bold text-[#16834A]">
                      ₹
                    </span>
                    <input
                      type="number"
                      autoFocus
                      min={0}
                      max={10000000}
                      disabled={isLive && !isLiveOwner}
                      value={monthlyBudget === 0 ? '' : monthlyBudget}
                      placeholder="5000"
                      onChange={(e) => {
                        const val = e.target.value === '' ? 0 : Number(e.target.value);
                        if (Number.isFinite(val) && val >= 0 && val <= 10000000) {
                          onUpdateBudget(val);
                        }
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') setIsEditingBudget(false);
                      }}
                      className="w-28 min-h-[38px] pl-6 pr-2 rounded-xl bg-[#F7F9F7] dark:bg-[#121A16] border border-[#16834A] font-mono text-sm font-bold tabular-nums text-[#202B24] dark:text-[#F4F7F4] focus:outline-none"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsEditingBudget(false)}
                    className="min-h-[38px] px-3 rounded-xl bg-[#16834A] text-white dark:bg-[#42B875] dark:text-[#0C1B12] text-xs font-bold"
                  >
                    {lang === 'te' ? 'సేవ్' : 'Done'}
                  </button>
                </div>
              ) : (
                <p className="text-2xl sm:text-3xl font-extrabold font-mono tabular-nums text-[#202B24] dark:text-[#F4F7F4] leading-tight mt-0.5">
                  ₹{monthlyBudget.toLocaleString('en-IN')}
                </p>
              )}
            </div>
          </div>

          {!isEditingBudget && (!isLive || isLiveOwner) && (
            <button
              type="button"
              onClick={() => setIsEditingBudget(true)}
              className="min-h-[38px] px-3.5 rounded-xl bg-[#16834A] hover:bg-[#105C37] text-white dark:bg-[#42B875] dark:text-[#0C1B12] text-xs font-semibold inline-flex items-center gap-1.5 shrink-0"
            >
              <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{lang === 'te' ? 'మార్చు' : 'Edit'}</span>
            </button>
          )}
        </div>

        {/* Completion Progress Bar */}
        <div className="flex flex-col gap-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-[#5E6B63] dark:text-[#AAB7AE] tabular-nums">
            <span>
              {lang === 'te' ? 'అంచనా ఖర్చు: ' : 'Estimated Total: '}
              <strong className="text-[#202B24] dark:text-[#F4F7F4] font-mono">
                ₹{stats.totalSpend.toLocaleString('en-IN')}
              </strong>
            </span>
            {monthlyBudget > 0 && (
              <span
                className={
                  stats.remainingBudget < 0
                    ? 'text-[#E54848]'
                    : 'text-[#219653] dark:text-[#42B875]'
                }
              >
                {lang === 'te' ? 'మిగిలినది: ' : 'Remaining: '}
                <strong className="font-mono">
                  {stats.remainingBudget < 0 ? '-' : ''}₹
                  {Math.abs(stats.remainingBudget).toLocaleString('en-IN')}
                </strong>
              </span>
            )}
          </div>
          <div className="h-2.5 w-full rounded-full bg-[#E8F5EC] dark:bg-[#121A16] overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-300 ${
                stats.remainingBudget < 0 && monthlyBudget > 0
                  ? 'bg-[#E54848]'
                  : 'bg-[#219653] dark:bg-[#42B875]'
              }`}
              style={{ width: `${stats.completion}%` }}
            />
          </div>
        </div>

        {/* Compact 4-Stat Summary Row */}
        <div className="grid grid-cols-4 gap-2 pt-3 border-t border-[#E5EAE6] dark:border-[#344239] text-center sm:text-left">
          <div className="rounded-xl bg-[#F7F9F7] dark:bg-[#121A16] px-2.5 py-2">
            <p className="text-[11px] text-[#5E6B63] dark:text-[#AAB7AE] truncate">
              {lang === 'te' ? 'మొత్తం' : 'Total'}
            </p>
            <p className="text-base sm:text-lg font-bold font-mono tabular-nums text-[#202B24] dark:text-[#F4F7F4]">
              {stats.total}
            </p>
          </div>
          <div className="rounded-xl bg-[#E8F5EC] dark:bg-[#121A16] px-2.5 py-2">
            <p className="text-[11px] text-[#105C37] dark:text-[#42B875] truncate">
              {lang === 'te' ? 'కొనుగోలు చేసినవి' : 'Purchased'}
            </p>
            <p className="text-base sm:text-lg font-bold font-mono tabular-nums text-[#219653] dark:text-[#42B875]">
              {stats.purchasedCount}
            </p>
          </div>
          <div className="rounded-xl bg-[#FF9F43]/15 dark:bg-[#121A16] px-2.5 py-2">
            <p className="text-[11px] text-[#202B24] dark:text-[#FF9F43] truncate">
              {lang === 'te' ? 'కొనవలసినవి' : 'Pending'}
            </p>
            <p className="text-base sm:text-lg font-bold font-mono tabular-nums text-[#202B24] dark:text-[#F4F7F4]">
              {stats.pendingCount}
            </p>
          </div>
          <div className="rounded-xl bg-[#F7F9F7] dark:bg-[#121A16] px-2.5 py-2">
            <p className="text-[11px] text-[#5E6B63] dark:text-[#AAB7AE] truncate">
              {lang === 'te' ? 'పూర్తి' : 'Progress'}
            </p>
            <p className="text-base sm:text-lg font-bold font-mono tabular-nums text-[#16834A] dark:text-[#42B875]">
              {stats.completion}%
            </p>
          </div>
        </div>
      </section>

      {/* Filter Tabs + Bulk Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label={lang === 'te' ? 'జాబితా ఫిల్టర్' : 'List filter'}
          className="grid grid-cols-3 sm:inline-flex items-center p-1 rounded-2xl bg-[#E8F5EC]/70 dark:bg-[#121A16] border border-[#E5EAE6] dark:border-[#344239] w-full sm:w-auto gap-1"
        >
          {(
            [
              { id: 'all', te: `అన్నీ (${stats.total})`, en: `All (${stats.total})` },
              {
                id: 'pending',
                te: `కొనవలసినవి (${stats.pendingCount})`,
                en: `Pending (${stats.pendingCount})`,
              },
              {
                id: 'purchased',
                te: `కొనుగోలు చేసినవి (${stats.purchasedCount})`,
                en: `Purchased (${stats.purchasedCount})`,
              },
            ] as const
          ).map((tab) => {
            const active = filter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setFilter(tab.id)}
                className={`min-h-[38px] px-3 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap tabular-nums ${
                  active
                    ? 'bg-white dark:bg-[#1D2922] text-[#16834A] dark:text-[#42B875] border border-[#E5EAE6] dark:border-[#344239]'
                    : 'text-[#5E6B63] dark:text-[#AAB7AE] hover:text-[#202B24] dark:hover:text-[#F4F7F4]'
                }`}
              >
                {lang === 'te' ? tab.te : tab.en}
              </button>
            );
          })}
        </div>

        {items.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            {stats.pendingCount > 0 && (
              <button
                type="button"
                onClick={onMarkAllPurchased}
                className="min-h-[38px] px-3 rounded-xl bg-[#E8F5EC] dark:bg-[#1D2922] text-[#105C37] dark:text-[#42B875] border border-[#16834A]/20 dark:border-[#344239] text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-[#d8eedf] whitespace-nowrap"
              >
                <CheckCheck className="w-4 h-4" aria-hidden="true" />
                <span>{lang === 'te' ? 'అన్నీ కొన్నట్లు గుర్తించు' : 'Mark All Purchased'}</span>
              </button>
            )}

            {stats.purchasedCount > 0 && (
              <button
                type="button"
                onClick={onUnmarkAll}
                className="min-h-[38px] px-3 rounded-xl bg-white dark:bg-[#1D2922] border border-[#E5EAE6] dark:border-[#344239] text-[#202B24] dark:text-[#F4F7F4] text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-[#E8F5EC] whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{lang === 'te' ? 'అన్‌మార్క్' : 'Unmark All'}</span>
              </button>
            )}

            {stats.purchasedCount > 0 && canDeleteItems && (
              <button
                type="button"
                onClick={() => setConfirmClearOpen(true)}
                className="min-h-[38px] px-3 rounded-xl text-xs font-semibold text-[#E54848] border border-[#E54848]/35 bg-white dark:bg-[#1D2922] hover:bg-[#E54848]/10 whitespace-nowrap"
              >
                {lang === 'te' ? 'కొన్నవి తొలగించండి' : 'Clear Completed'}
              </button>
            )}
          </div>
        )}
      </div>

      {/* Confirmation Dialog: Delete Single Item */}
      {confirmDeleteItem && (
        <div
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="confirm-delete-item-title"
          className="rounded-2xl bg-white dark:bg-[#1D2922] border border-[#E54848]/40 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <p
            id="confirm-delete-item-title"
            className="text-sm font-semibold text-[#202B24] dark:text-[#F4F7F4]"
          >
            {lang === 'te'
              ? `"${confirmDeleteItem.te || confirmDeleteItem.en}" ను జాబితా నుండి తొలగించాలా?`
              : `Delete "${confirmDeleteItem.en || confirmDeleteItem.te}" from your list?`}
          </p>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setConfirmDeleteItem(null)}
              className="min-h-[38px] px-4 rounded-xl bg-[#F7F9F7] dark:bg-[#121A16] border border-[#E5EAE6] dark:border-[#344239] text-xs font-semibold text-[#202B24] dark:text-[#F4F7F4]"
            >
              {lang === 'te' ? 'రద్దు' : 'Cancel'}
            </button>
            <button
              type="button"
              onClick={() => {
                onDeleteItem(confirmDeleteItem.id);
                setConfirmDeleteItem(null);
              }}
              className="min-h-[38px] px-4 rounded-xl bg-[#E54848] text-white text-xs font-bold"
            >
              {lang === 'te' ? 'తొలగించు' : 'Delete'}
            </button>
          </div>
        </div>
      )}

      {/* Confirmation Dialog: Clear Completed Items */}
      {confirmClearOpen && (
        <div
          role="alertdialog"
          aria-labelledby="confirm-clear-title"
          className="rounded-2xl bg-white dark:bg-[#1D2922] border border-[#E54848]/40 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <p id="confirm-clear-title" className="text-sm font-semibold text-[#E54848]">
            {lang === 'te'
              ? `కొనుగోలు చేసిన ${stats.purchasedCount} వస్తువులను జాబితా నుండి తొలగించాలా?`
              : `Remove all ${stats.purchasedCount} purchased items from this list?`}
          </p>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setConfirmClearOpen(false)}
              className="min-h-[38px] px-4 rounded-xl bg-[#F7F9F7] dark:bg-[#121A16] border border-[#E5EAE6] dark:border-[#344239] text-xs font-semibold text-[#202B24] dark:text-[#F4F7F4]"
            >
              {lang === 'te' ? 'రద్దు' : 'Cancel'}
            </button>
            <button
              type="button"
              onClick={() => {
                onClearPurchased();
                setConfirmClearOpen(false);
              }}
              className="min-h-[38px] px-4 rounded-xl bg-[#E54848] text-white text-xs font-bold"
            >
              {lang === 'te' ? 'అవును, తొలగించు' : 'Yes, Clear Completed'}
            </button>
          </div>
        </div>
      )}

      {/* Checklist Sections: Separated Pending and Purchased */}
      {items.length === 0 ? (
        <div className="rounded-2xl bg-white dark:bg-[#1D2922] border border-[#E5EAE6] dark:border-[#344239] py-12 px-6 text-center flex flex-col items-center gap-4">
          <div className="w-14 h-14 rounded-2xl bg-[#E8F5EC] dark:bg-[#121A16] text-[#16834A] dark:text-[#42B875] flex items-center justify-center">
            <ShoppingBasket className="w-7 h-7" aria-hidden="true" />
          </div>
          <div className="max-w-md">
            <h3 className="text-lg font-bold text-[#202B24] dark:text-[#F4F7F4]">
              {lang === 'te'
                ? `${monthTitle} జాబితా ఖాళీగా ఉంది`
                : `Your ${monthTitle} list is empty`}
            </h3>
            <p className="text-sm text-[#5E6B63] dark:text-[#AAB7AE] mt-1 leading-relaxed">
              {lang === 'te'
                ? 'కేటగిరీల నుండి సరుకులు ఎంచుకోండి లేదా కొత్త వస్తువును జోడించండి.'
                : 'Browse categories on Home or add your own grocery items.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
            <button
              type="button"
              onClick={onBrowseCategories}
              className="min-h-[44px] px-5 rounded-xl bg-[#16834A] hover:bg-[#105C37] text-white dark:bg-[#42B875] dark:text-[#0C1B12] text-sm font-semibold transition-colors"
            >
              {lang === 'te' ? 'కేటగిరీలు చూడండి' : 'Browse Categories'}
            </button>
            <button
              type="button"
              onClick={onOpenCustomModal}
              className="min-h-[44px] px-5 rounded-xl bg-[#FF9F43] hover:bg-[#f29132] text-[#202B24] text-sm font-bold transition-colors"
            >
              {lang === 'te' ? '+ వస్తువు జోడించండి' : '+ Add Item'}
            </button>
          </div>
        </div>
      ) : filter === 'pending' ? (
        pendingItems.length === 0 ? (
          <div className="rounded-2xl bg-white dark:bg-[#1D2922] border border-[#E5EAE6] dark:border-[#344239] py-10 px-6 text-center">
            <p className="text-sm font-semibold text-[#219653] dark:text-[#42B875]">
              {lang === 'te'
                ? 'కొనవలసిన సరుకులు అన్నీ పూర్తయ్యాయి!'
                : 'All grocery items have been purchased!'}
            </p>
          </div>
        ) : (
          <div className="flex flex-col gap-2.5">{pendingItems.map(renderItemRow)}</div>
        )
      ) : filter === 'purchased' ? (
        purchasedItems.length === 0 ? (
          <div className="rounded-2xl bg-white dark:bg-[#1D2922] border border-[#E5EAE6] dark:border-[#344239] py-10 px-6 text-center">
            <p className="text-sm font-medium text-[#5E6B63] dark:text-[#AAB7AE]">
              {lang === 'te'
                ? 'ఇంకా ఏ వస్తువునూ కొనుగోలు చేసినట్లు గుర్తించలేదు.'
                : 'No purchased items yet.'}
            </p>
          </div>
        ) : (
          <div className="flex flex-col gap-2.5">{purchasedItems.map(renderItemRow)}</div>
        )
      ) : (
        <div className="flex flex-col gap-5">
          {pendingItems.length > 0 && (
            <section className="flex flex-col gap-2.5">
              <div className="flex items-center justify-between px-1">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#202B24] dark:text-[#F4F7F4]">
                  {lang === 'te' ? 'కొనవలసినవి' : 'Pending'} ({pendingItems.length})
                </h3>
              </div>
              <div className="flex flex-col gap-2.5">{pendingItems.map(renderItemRow)}</div>
            </section>
          )}

          {purchasedItems.length > 0 && (
            <section className="flex flex-col gap-2.5">
              <div className="flex items-center justify-between px-1">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#219653] dark:text-[#42B875]">
                  {lang === 'te' ? 'కొనుగోలు చేసినవి' : 'Purchased'} ({purchasedItems.length})
                </h3>
              </div>
              <div className="flex flex-col gap-2.5">{purchasedItems.map(renderItemRow)}</div>
            </section>
          )}
        </div>
      )}

      {/* Share / WhatsApp / PDF Bottom Action Strip */}
      {items.length > 0 && (
        <div className="grid grid-cols-3 gap-2.5 pt-1">
          <button
            type="button"
            onClick={onOpenShareModal}
            className="min-h-[44px] px-3 rounded-xl bg-white dark:bg-[#1D2922] border border-[#E5EAE6] dark:border-[#344239] text-[#202B24] dark:text-[#F4F7F4] text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 hover:bg-[#E8F5EC] dark:hover:bg-[#24342B] transition-colors whitespace-nowrap"
          >
            <Share2 className="w-4 h-4 text-[#16834A] dark:text-[#42B875]" aria-hidden="true" />
            <span>{lang === 'te' ? 'జాబితాను షేర్ చేయండి' : 'Share List'}</span>
          </button>

          <button
            type="button"
            onClick={onQuickWhatsApp}
            className="min-h-[44px] px-3 rounded-xl bg-[#16834A] hover:bg-[#105C37] text-white dark:bg-[#42B875] dark:text-[#0C1B12] text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
          >
            <MessageCircle className="w-4 h-4" aria-hidden="true" />
            <span>WhatsApp</span>
          </button>

          <button
            type="button"
            onClick={onQuickDownloadPdf}
            className="min-h-[44px] px-3 rounded-xl bg-white dark:bg-[#1D2922] border border-[#E5EAE6] dark:border-[#344239] text-[#202B24] dark:text-[#F4F7F4] text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 hover:bg-[#E8F5EC] dark:hover:bg-[#24342B] transition-colors whitespace-nowrap"
          >
            <FileDown className="w-4 h-4 text-[#E54848]" aria-hidden="true" />
            <span>PDF</span>
          </button>
        </div>
      )}

      {/* Primary Floating Add Item Button (Accent Orange highlight) */}
      <button
        type="button"
        onClick={onOpenCustomModal}
        className="fixed bottom-[calc(4.9rem+env(safe-area-inset-bottom))] right-4 sm:right-8 z-30 min-h-[48px] px-5 rounded-full bg-[#FF9F43] hover:bg-[#f29132] text-[#202B24] text-sm font-bold inline-flex items-center gap-2 shadow-lg transition-transform duration-150 active:scale-95"
      >
        <Plus className="w-4 h-4 stroke-[2.8]" aria-hidden="true" />
        <span>{lang === 'te' ? 'వస్తువు జోడించండి' : 'Add Item'}</span>
      </button>
    </div>
  );
}
