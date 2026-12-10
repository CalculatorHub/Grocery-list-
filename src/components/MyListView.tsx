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
  const [isEditingBudget, setIsEditingBudget] = useState(false);

  const isLive = Boolean(activeSharedList);
  const isLiveOwner = Boolean(
    activeSharedList && currentUserId && activeSharedList.ownerId === currentUserId
  );
  const canDeleteItems = !isLive || isLiveOwner;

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

  const filteredItems = useMemo(() => {
    if (filter === 'pending') return items.filter((i) => !i.purchased);
    if (filter === 'purchased') return items.filter((i) => i.purchased);
    return items;
  }, [items, filter]);

  const monthTitle = formatMonthLabel(monthKey, lang);

  // SVG Donut Ring geometry
  const ringRadius = 32;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringValue = monthlyBudget > 0 ? stats.budgetPercent : stats.completion;
  const ringOffset = ringCircumference - (ringValue / 100) * ringCircumference;

  return (
    <div className="flex flex-col gap-5 pb-16">
      {/* Live vs Local List Switcher (shown when user has joined/created live lists) */}
      {(savedLiveLists.length > 0 || activeSharedList) && (
        <div className="rounded-2xl bg-[#ECF9F1] dark:bg-[#13251B] border border-[#BFE4CE] dark:border-[#244432] p-3 flex flex-wrap items-center justify-between gap-2 shadow-xs">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#0F764A] dark:text-[#44C783]">
            <Users className="w-4 h-4" aria-hidden="true" />
            <span>
              {activeSharedList
                ? lang === 'te'
                  ? `లైవ్ ఫ్యామిలీ లిస్ట్: ${activeSharedList.title}`
                  : `Live Family Sync: ${activeSharedList.title}`
                : lang === 'te'
                ? 'ఆఫ్‌లైన్ ఫోన్ జాబితా (Local)'
                : 'Offline Device List (Local)'}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={onSelectLocalList}
              className={`min-h-[34px] px-3 rounded-xl text-xs font-semibold transition-colors ${
                !activeSharedList
                  ? 'bg-[#0F764A] text-white dark:bg-[#2EA066] dark:text-[#07160E]'
                  : 'bg-white dark:bg-[#1A2C22] text-[#142018] dark:text-[#E7EFE9] border border-slate-200/80 dark:border-[#2A4033]'
              }`}
            >
              {lang === 'te' ? 'నా ఫోన్ జాబితా' : 'Local Month'}
            </button>
            {savedLiveLists.map((l) => (
              <button
                key={l.listId}
                type="button"
                onClick={() => onSelectLiveList(l.listId)}
                className={`min-h-[34px] px-3 rounded-xl text-xs font-semibold transition-colors max-w-[180px] truncate ${
                  activeSharedList?.id === l.listId
                    ? 'bg-[#0F764A] text-white dark:bg-[#2EA066] dark:text-[#07160E]'
                    : 'bg-white dark:bg-[#1A2C22] text-[#142018] dark:text-[#E7EFE9] border border-slate-200/80 dark:border-[#2A4033]'
                }`}
              >
                {l.title}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Top Monthly Budget & Completion Dashboard Card */}
      <section className="rounded-2xl bg-white dark:bg-[#131F18] border border-slate-200/80 dark:border-[#23352A] p-4 sm:p-6 flex flex-col gap-4 shadow-[0_4px_18px_rgba(15,118,74,0.05)]">
        {/* Month Selector Header */}
        <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-[#203027]">
          {!isLive ? (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onChangeMonth(-1)}
                aria-label={lang === 'te' ? 'గత నెల' : 'Previous month'}
                className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl bg-[#F7FAF8] dark:bg-[#1A2A21] border border-[#DCE8E0] dark:border-[#24372C] text-[#17251E] dark:text-[#E7EFE9] hover:bg-[#E6F7ED]"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <div className="px-1">
                <p className="text-[11px] font-semibold text-[#526658] dark:text-[#96AB9C]">
                  {lang === 'te' ? 'నెలవారీ జాబితా' : 'Monthly Planner'}
                </p>
                <h2 className="text-base sm:text-lg font-bold text-[#17251E] dark:text-[#E7EFE9]">
                  {monthTitle}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => onChangeMonth(1)}
                aria-label={lang === 'te' ? 'తదుపరి నెల' : 'Next month'}
                className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl bg-[#F7FAF8] dark:bg-[#1A2A21] border border-[#DCE8E0] dark:border-[#24372C] text-[#17251E] dark:text-[#E7EFE9] hover:bg-[#E6F7ED]"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <div>
              <p className="text-xs font-semibold text-[#087849] dark:text-[#44C783]">
                {lang === 'te' ? 'రియల్-టైమ్ ఫ్యామిలీ చెక్‌లిస్ట్' : 'Real-Time Shared Family Checklist'}
              </p>
              <h2 className="text-lg font-bold text-[#17251E] dark:text-[#E7EFE9]">
                {activeSharedList?.title}
              </h2>
            </div>
          )}

          <button
            type="button"
            disabled={items.length === 0}
            onClick={onStartShopping}
            className="min-h-[40px] px-3.5 rounded-xl bg-[#E6F7ED] dark:bg-[#193827] text-[#087849] dark:text-[#44C783] border border-[#B7E7CA] dark:border-[#2A593F] text-xs font-bold inline-flex items-center gap-1.5 hover:bg-[#D5F0DF] disabled:opacity-45 whitespace-nowrap"
          >
            <Play className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
            <span>{lang === 'te' ? 'షాపింగ్ మోడ్' : 'Start Shopping'}</span>
          </button>
        </div>

        {/* Circular Progress Ring + Monthly Budget + Edit CTA */}
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-4 min-w-0">
            {/* Circular SVG Donut */}
            <div className="relative w-20 h-20 shrink-0 flex items-center justify-center">
              <svg viewBox="0 0 80 80" className="w-full h-full -rotate-90" aria-hidden="true">
                <circle
                  cx="40"
                  cy="40"
                  r={ringRadius}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="8"
                  className="text-[#E6F7ED] dark:text-[#1D3326]"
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
                      ? 'text-[#DC2626] dark:text-[#F87171] transition-all duration-300'
                      : 'text-[#087849] dark:text-[#34B373] transition-all duration-300'
                  }
                />
              </svg>
              <span className="absolute text-sm font-extrabold font-mono tabular-nums text-[#17251E] dark:text-[#E7EFE9]">
                {ringValue}%
              </span>
            </div>

            <div className="min-w-0">
              <p className="text-xs font-semibold text-[#526658] dark:text-[#96AB9C]">
                {lang === 'te' ? 'నెలవారీ బడ్జెట్' : 'Monthly Budget'}
              </p>

              {isEditingBudget ? (
                <div className="flex items-center gap-1.5 mt-1">
                  <div className="relative flex items-center">
                    <span className="absolute left-2.5 font-mono text-sm font-bold text-[#087849]">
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
                      className="w-28 min-h-[38px] pl-6 pr-2 rounded-xl bg-[#F7FAF8] dark:bg-[#1A2A21] border border-[#087849] font-mono text-sm font-bold tabular-nums text-[#17251E] dark:text-[#E7EFE9] focus:outline-none"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsEditingBudget(false)}
                    className="min-h-[38px] px-3 rounded-xl bg-[#087849] text-white text-xs font-bold"
                  >
                    {lang === 'te' ? 'సేవ్' : 'Done'}
                  </button>
                </div>
              ) : (
                <p className="text-2xl sm:text-3xl font-extrabold font-mono tabular-nums text-[#17251E] dark:text-[#E7EFE9] leading-tight mt-0.5">
                  ₹{monthlyBudget.toLocaleString('en-IN')}
                </p>
              )}
            </div>
          </div>

          {!isEditingBudget && (!isLive || isLiveOwner) && (
            <button
              type="button"
              onClick={() => setIsEditingBudget(true)}
              className="min-h-[38px] px-3.5 rounded-xl bg-[#087849] hover:bg-[#06623B] text-white dark:bg-[#2EA066] dark:text-[#07160E] text-xs font-semibold inline-flex items-center gap-1.5 shadow-xs shrink-0"
            >
              <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{lang === 'te' ? 'మార్చు' : 'Edit'}</span>
            </button>
          )}
        </div>

        {/* Spent vs Remaining Bar */}
        <div className="flex flex-col gap-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-[#4B5E51] dark:text-[#96AB9C] tabular-nums">
            <span>
              {lang === 'te' ? 'అంచనా ఖర్చు: ' : 'Spent: '}
              <strong className="text-[#17251E] dark:text-[#E7EFE9] font-mono">
                ₹{stats.totalSpend.toLocaleString('en-IN')}
              </strong>
            </span>
            {monthlyBudget > 0 && (
              <span
                className={
                  stats.remainingBudget < 0
                    ? 'text-[#B42318] dark:text-[#F08B8B]'
                    : 'text-[#087849] dark:text-[#44C783]'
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
          <div className="h-2.5 w-full rounded-full bg-[#E6F7ED] dark:bg-[#1E3126] overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-300 ${
                stats.remainingBudget < 0 && monthlyBudget > 0
                  ? 'bg-[#DC2626] dark:bg-[#F87171]'
                  : 'bg-[#087849] dark:bg-[#34B373]'
              }`}
              style={{ width: `${ringValue}%` }}
            />
          </div>
        </div>

        {/* Compact 4-Stat Summary Row */}
        <div className="grid grid-cols-4 gap-2 pt-3 border-t border-[#EEF4F0] dark:border-[#203027] text-center sm:text-left">
          <div className="rounded-xl bg-[#F7FAF8] dark:bg-[#16241C] px-2.5 py-2">
            <p className="text-[11px] text-[#526658] dark:text-[#96AB9C] truncate">
              {lang === 'te' ? 'మొత్తం' : 'Total'}
            </p>
            <p className="text-base sm:text-lg font-bold font-mono tabular-nums text-[#17251E] dark:text-[#E7EFE9]">
              {stats.total}
            </p>
          </div>
          <div className="rounded-xl bg-[#E6F7ED] dark:bg-[#173022] px-2.5 py-2">
            <p className="text-[11px] text-[#087849] dark:text-[#7CDDA8] truncate">
              {lang === 'te' ? 'కొన్నవి' : 'Done'}
            </p>
            <p className="text-base sm:text-lg font-bold font-mono tabular-nums text-[#087849] dark:text-[#44C783]">
              {stats.purchasedCount}
            </p>
          </div>
          <div className="rounded-xl bg-[#F7FAF8] dark:bg-[#16241C] px-2.5 py-2">
            <p className="text-[11px] text-[#526658] dark:text-[#96AB9C] truncate">
              {lang === 'te' ? 'మిగిలినవి' : 'Pending'}
            </p>
            <p className="text-base sm:text-lg font-bold font-mono tabular-nums text-[#17251E] dark:text-[#E7EFE9]">
              {stats.pendingCount}
            </p>
          </div>
          <div className="rounded-xl bg-[#F7FAF8] dark:bg-[#16241C] px-2.5 py-2">
            <p className="text-[11px] text-[#526658] dark:text-[#96AB9C] truncate">
              {lang === 'te' ? 'పూర్తి' : 'List %'}
            </p>
            <p className="text-base sm:text-lg font-bold font-mono tabular-nums text-[#087849] dark:text-[#44C783]">
              {stats.completion}%
            </p>
          </div>
        </div>
      </section>

      {/* Filter Tabs + Bulk Actions Row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label={lang === 'te' ? 'జాబితా ఫిల్టర్' : 'List filter'}
          className="grid grid-cols-3 sm:inline-flex items-center p-1 rounded-2xl bg-slate-100/90 dark:bg-[#15231B] border border-slate-200/80 dark:border-[#23352A] w-full sm:w-auto gap-1"
        >
          {(
            [
              { id: 'all', te: `అన్నీ (${stats.total})`, en: `All Items (${stats.total})` },
              { id: 'pending', te: `మిగిలినవి (${stats.pendingCount})`, en: `Pending (${stats.pendingCount})` },
              { id: 'purchased', te: `కొన్నవి (${stats.purchasedCount})`, en: `Purchased (${stats.purchasedCount})` },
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
                className={`min-h-[38px] px-3.5 rounded-xl text-xs font-semibold transition-all duration-150 whitespace-nowrap tabular-nums ${
                  active
                    ? 'bg-white dark:bg-[#1E3628] text-[#0F764A] dark:text-[#44C783] shadow-xs ring-1 ring-slate-200/70 dark:ring-[#2E543E]'
                    : 'text-[#526658] dark:text-[#96AB9C] hover:text-[#142018] dark:hover:text-[#E7EFE9]'
                }`}
              >
                {lang === 'te' ? tab.te : tab.en}
              </button>
            );
          })}
        </div>

        {/* Bulk Checklist Actions */}
        {items.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            {stats.pendingCount > 0 && (
              <button
                type="button"
                onClick={onMarkAllPurchased}
                className="min-h-[38px] px-3 rounded-xl bg-[#E6F7ED] dark:bg-[#193827] text-[#087849] dark:text-[#44C783] text-xs font-semibold inline-flex items-center gap-1.5 hover:opacity-90 whitespace-nowrap"
              >
                <CheckCheck className="w-4 h-4" aria-hidden="true" />
                <span>{lang === 'te' ? 'అన్నీ కొన్నట్లు మార్క్' : 'Mark All Purchased'}</span>
              </button>
            )}

            {stats.purchasedCount > 0 && (
              <button
                type="button"
                onClick={onUnmarkAll}
                className="min-h-[38px] px-3 rounded-xl bg-white dark:bg-[#1A2A21] border border-[#DCE8E0] dark:border-[#2A4033] text-[#17251E] dark:text-[#E7EFE9] text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-[#F2F7F4] whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{lang === 'te' ? 'అన్‌మార్క్ అన్నీ' : 'Unmark All'}</span>
              </button>
            )}

            {stats.purchasedCount > 0 && canDeleteItems && (
              <button
                type="button"
                onClick={() => setConfirmClearOpen(true)}
                className="min-h-[38px] px-3 rounded-xl text-xs font-semibold text-[#B42318] dark:text-[#F08B8B] border border-[#F5C7C4] dark:border-[#4B2323] bg-white dark:bg-transparent hover:bg-[#FDF0F0] dark:hover:bg-[#2B1717] whitespace-nowrap"
              >
                {lang === 'te' ? 'కొన్నవి తొలగించు' : 'Clear Purchased'}
              </button>
            )}
          </div>
        )}
      </div>

      {/* Inline Confirmation Dialog for Clear Purchased */}
      {confirmClearOpen && (
        <div
          role="alertdialog"
          aria-labelledby="confirm-clear-title"
          className="rounded-2xl bg-[#FFF5F5] dark:bg-[#2A1616] border border-[#F2C6C3] dark:border-[#592B2B] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <p id="confirm-clear-title" className="text-sm font-semibold text-[#8C1D18] dark:text-[#F8B4B4]">
            {lang === 'te'
              ? `కొనుగోలు చేసిన ${stats.purchasedCount} ఐటమ్స్‌ను జాబితా నుండి తొలగించాలా?`
              : `Remove all ${stats.purchasedCount} purchased items from this list?`}
          </p>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setConfirmClearOpen(false)}
              className="min-h-[40px] px-4 rounded-xl bg-white dark:bg-[#1A2A21] border border-[#DCE8E0] dark:border-[#2A4033] text-xs font-semibold text-[#17251E] dark:text-[#E7EFE9]"
            >
              {lang === 'te' ? 'రద్దు' : 'Cancel'}
            </button>
            <button
              type="button"
              onClick={() => {
                onClearPurchased();
                setConfirmClearOpen(false);
              }}
              className="min-h-[40px] px-4 rounded-xl bg-[#B42318] text-white text-xs font-semibold"
            >
              {lang === 'te' ? 'అవును, తొలగించు' : 'Yes, Clear Purchased'}
            </button>
          </div>
        </div>
      )}

      {/* Checklist Item Cards */}
      {items.length === 0 ? (
        <div className="rounded-2xl bg-white dark:bg-[#131F18] border border-slate-200/80 dark:border-[#23352A] py-12 px-6 text-center flex flex-col items-center gap-4 shadow-[0_2px_12px_rgba(15,118,74,0.04)]">
          <div className="w-14 h-14 rounded-2xl bg-[#E8F6EE] dark:bg-[#193325] text-[#0F764A] dark:text-[#44C783] flex items-center justify-center">
            <ShoppingBasket className="w-7 h-7" aria-hidden="true" />
          </div>
          <div className="max-w-md">
            <h3 className="text-lg font-bold text-[#142018] dark:text-[#E7EFE9]">
              {lang === 'te'
                ? `${monthTitle} జాబితా ఖాళీగా ఉంది`
                : `Your ${monthTitle} list is empty`}
            </h3>
            <p className="text-sm text-[#526658] dark:text-[#96AB9C] mt-1 leading-relaxed">
              {lang === 'te'
                ? 'కేటగిరీల నుండి సరుకులు ఎంచుకోండి లేదా మీ స్వంత ఐటమ్ చేర్చండి.'
                : 'Pick groceries from Categories or add your own custom item.'}
            </p>
          </div>
          <div className="flex flex-col items-center gap-2.5 pt-1">
            <button
              type="button"
              onClick={onBrowseCategories}
              className="min-h-[44px] px-6 rounded-xl bg-[#0F764A] hover:bg-[#0B5D3A] text-white dark:bg-[#2EA066] dark:text-[#07160E] text-sm font-semibold shadow-xs transition-all duration-150 active:scale-[0.98]"
            >
              {lang === 'te' ? 'కేటగిరీలు చూడండి' : 'Browse Categories'}
            </button>
            <button
              type="button"
              onClick={onOpenCustomModal}
              className="min-h-[36px] px-3 rounded-lg text-xs sm:text-sm font-semibold text-[#0F764A] dark:text-[#44C783] hover:underline underline-offset-4 transition-colors"
            >
              {lang === 'te' ? '+ కొత్త ఐటమ్' : '+ Add Custom Item'}
            </button>
          </div>
        </div>
      ) : filteredItems.length === 0 ? (
        <div className="rounded-2xl bg-white dark:bg-[#131F18] border border-slate-200/80 dark:border-[#23352A] py-12 px-6 text-center shadow-xs">
          <p className="text-sm font-medium text-[#526658] dark:text-[#96AB9C]">
            {filter === 'pending'
              ? lang === 'te'
                ? 'కొనాల్సిన సరుకులు అన్నీ పూర్తయ్యాయి!'
                : 'All items have been marked purchased!'
              : lang === 'te'
              ? 'ఇంకా ఏ సరుకులూ కొనుగోలు చేసినట్లు గుర్తించలేదు.'
              : 'No purchased items yet.'}
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-2.5">
          {filteredItems.map((item) => {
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
                className={`rounded-2xl border p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-all duration-150 shadow-[0_2px_10px_rgba(15,118,74,0.03)] ${
                  item.purchased
                    ? 'bg-[#ECF9F1] border-[#BFE4CE] dark:bg-[#142C1E] dark:border-[#274B36]'
                    : 'bg-white border-slate-200/80 dark:bg-[#131F18] dark:border-[#23352A] hover:border-[#9AD7B4] dark:hover:border-[#34694D]'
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
                        ? `${item.te || item.en} కొన్నట్లు గుర్తించు`
                        : `Mark ${item.en || item.te} as purchased`
                    }
                    onClick={() => onTogglePurchased(item.id)}
                    className="min-w-[44px] min-h-[44px] -ml-1.5 flex items-center justify-center shrink-0 rounded-xl focus:outline-none focus-visible:ring-2 focus-visible:ring-[#087849]"
                  >
                    <span
                      className={`w-6 h-6 rounded-lg border-2 flex items-center justify-center transition-colors ${
                        item.purchased
                          ? 'bg-[#087849] border-[#087849] text-white dark:bg-[#2EA066] dark:border-[#2EA066] dark:text-[#07160E]'
                          : 'bg-white dark:bg-[#1A2A21] border-[#96AB9C] dark:border-[#3E5948]'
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
                          ? 'line-through text-[#4D6B57] dark:text-[#7DA38B]'
                          : 'text-[#17251E] dark:text-[#E7EFE9]'
                      }`}
                    >
                      {lang === 'te' ? item.te || item.en : item.en || item.te}
                    </p>
                    <div className="flex flex-wrap items-center gap-1.5 text-xs text-[#526658] dark:text-[#96AB9C] mt-0.5 truncate">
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

                {/* Quantity Stepper (- / select / +) + Price + Delete */}
                <div className="flex items-center justify-between sm:justify-end gap-2 pl-9 sm:pl-0 shrink-0">
                  {/* Stepper Container */}
                  <div className="inline-flex items-center rounded-xl bg-[#F7FAF8] dark:bg-[#1A2A21] border border-[#DCE8E0] dark:border-[#2A4033] p-0.5">
                    <button
                      type="button"
                      disabled={currentUnitIndex <= 0}
                      aria-label={`Decrease quantity for ${item.en || item.te}`}
                      onClick={() => {
                        if (currentUnitIndex > 0) {
                          onUpdateQty(item.id, unitList[currentUnitIndex - 1]);
                        }
                      }}
                      className="w-8 h-9 rounded-lg inline-flex items-center justify-center text-[#17251E] dark:text-[#E7EFE9] hover:bg-[#E6F7ED] dark:hover:bg-[#22392B] disabled:opacity-35 transition-colors"
                    >
                      <Minus className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>

                    <select
                      aria-label={`Quantity for ${item.en || item.te}`}
                      value={item.qty}
                      onChange={(e) => onUpdateQty(item.id, e.target.value)}
                      className="h-9 max-w-[92px] bg-transparent font-mono text-xs font-semibold text-center text-[#17251E] dark:text-[#E7EFE9] px-1 focus:outline-none"
                    >
                      {unitList.map((u) => (
                        <option key={u} value={u} className="bg-white dark:bg-[#131F18]">
                          {u}
                        </option>
                      ))}
                    </select>

                    <button
                      type="button"
                      disabled={currentUnitIndex >= unitList.length - 1}
                      aria-label={`Increase quantity for ${item.en || item.te}`}
                      onClick={() => {
                        if (currentUnitIndex < unitList.length - 1) {
                          onUpdateQty(item.id, unitList[currentUnitIndex + 1]);
                        }
                      }}
                      className="w-8 h-9 rounded-lg inline-flex items-center justify-center text-[#087849] dark:text-[#44C783] hover:bg-[#E6F7ED] dark:hover:bg-[#22392B] disabled:opacity-35 transition-colors"
                    >
                      <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>

                  {/* Price Input */}
                  <div className="relative flex items-center">
                    <span
                      className="absolute left-2.5 text-xs font-mono font-bold text-[#087849] dark:text-[#44C783] pointer-events-none"
                      aria-hidden="true"
                    >
                      ₹
                    </span>
                    <input
                      type="number"
                      min={0}
                      max={10000000}
                      aria-label={`Price in rupees for ${item.en || item.te}`}
                      value={item.price === 0 ? '' : item.price}
                      placeholder="0"
                      onChange={(e) => {
                        const raw = e.target.value;
                        const num = raw === '' ? 0 : Number(raw);
                        if (Number.isFinite(num) && num >= 0 && num <= 10000000) {
                          onUpdatePrice(item.id, num);
                        }
                      }}
                      className="w-[74px] min-h-[42px] pl-6 pr-2 rounded-xl bg-[#F7FAF8] dark:bg-[#1A2A21] border border-[#DCE8E0] dark:border-[#2A4033] font-mono text-xs font-bold tabular-nums text-[#17251E] dark:text-[#E7EFE9] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#087849]"
                    />
                  </div>

                  {canDeleteItems && (
                    <button
                      type="button"
                      onClick={() => onDeleteItem(item.id)}
                      aria-label={
                        lang === 'te'
                          ? `${item.te || item.en} తొలగించు`
                          : `Remove ${item.en || item.te}`
                      }
                      className="min-w-[40px] min-h-[42px] flex items-center justify-center rounded-xl text-[#D94A4A] dark:text-[#F88F8F] hover:bg-[#FEF2F2] dark:hover:bg-[#2B1717] transition-colors"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Share / WhatsApp / PDF Bottom Action Strip (only shown when list has items) */}
      {items.length > 0 && (
        <div className="grid grid-cols-3 gap-2.5 pt-1">
          <button
            type="button"
            onClick={onOpenShareModal}
            className="min-h-[44px] px-3 rounded-xl bg-white dark:bg-[#131F18] border border-slate-200/80 dark:border-[#2A4937] text-[#142018] dark:text-[#E7EFE9] text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 hover:bg-[#F2F8F4] dark:hover:bg-[#1A2C22] shadow-xs transition-colors whitespace-nowrap"
          >
            <Share2 className="w-4 h-4 text-[#0F764A] dark:text-[#44C783]" aria-hidden="true" />
            <span>{lang === 'te' ? 'షేర్' : 'Share'}</span>
          </button>

          <button
            type="button"
            onClick={onQuickWhatsApp}
            className="min-h-[44px] px-3 rounded-xl bg-[#15803D] hover:bg-[#166534] text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 shadow-xs transition-colors whitespace-nowrap"
          >
            <MessageCircle className="w-4 h-4" aria-hidden="true" />
            <span>WhatsApp</span>
          </button>

          <button
            type="button"
            onClick={onQuickDownloadPdf}
            className="min-h-[44px] px-3 rounded-xl bg-white dark:bg-[#131F18] border border-slate-200/80 dark:border-[#2A4033] text-[#142018] dark:text-[#E7EFE9] text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 hover:bg-[#F2F8F4] dark:hover:bg-[#1A2C22] shadow-xs transition-colors whitespace-nowrap"
          >
            <FileDown className="w-4 h-4 text-[#D94A4A] dark:text-[#F88F8F]" aria-hidden="true" />
            <span>PDF</span>
          </button>
        </div>
      )}

      {/* Primary Floating "+ Add Item" Button above Bottom Navigation */}
      <button
        type="button"
        onClick={onOpenCustomModal}
        className="fixed bottom-[calc(4.9rem+env(safe-area-inset-bottom))] right-4 sm:right-8 z-30 min-h-[48px] px-5 rounded-full bg-[#0F764A] hover:bg-[#0B5D3A] text-white dark:bg-[#2EA066] dark:text-[#07160E] text-sm font-bold inline-flex items-center gap-2 shadow-[0_8px_24px_rgba(15,118,74,0.32)] transition-transform duration-150 active:scale-95"
      >
        <Plus className="w-4 h-4 stroke-[2.8]" aria-hidden="true" />
        <span>{lang === 'te' ? 'ఐటమ్ చేర్చండి' : 'Add Item'}</span>
      </button>
    </div>
  );
}
