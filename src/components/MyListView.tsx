import { useMemo, useState } from 'react';
import {
  Check,
  CheckCheck,
  ChevronLeft,
  ChevronRight,
  FileDown,
  MessageCircle,
  Play,
  Plus,
  RotateCcw,
  Share2,
  ShoppingBasket,
  Trash2,
  Users,
} from 'lucide-react';
import { ALL_UNIT_OPTIONS } from '../data/catalog';
import {
  GroceryItem,
  LanguageCode,
  ListFilter,
  SharedListDoc,
} from '../types/grocery';
import { formatMonthLabel } from '../utils/storage';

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
    return { total, purchasedCount, pendingCount, totalSpend, completion, remainingBudget };
  }, [items, monthlyBudget]);

  const filteredItems = useMemo(() => {
    if (filter === 'pending') return items.filter((i) => !i.purchased);
    if (filter === 'purchased') return items.filter((i) => i.purchased);
    return items;
  }, [items, filter]);

  const monthTitle = formatMonthLabel(monthKey, lang);

  return (
    <div className="flex flex-col gap-5">
      {/* Live vs Local List Switcher (shown when user has joined/created live lists) */}
      {(savedLiveLists.length > 0 || activeSharedList) && (
        <div className="rounded-2xl bg-[#f4fbf6] dark:bg-[#13251b] border border-[#cde6d5] dark:border-[#244432] p-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#146c43] dark:text-[#44c783]">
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
              className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold transition-colors ${
                !activeSharedList
                  ? 'bg-[#146c43] text-white dark:bg-[#2ea066] dark:text-[#07160e]'
                  : 'bg-white dark:bg-[#1a2c22] text-[#142018] dark:text-[#e7efe9] border border-[#dce5dd] dark:border-[#2a4033]'
              }`}
            >
              {lang === 'te' ? 'నా ఫోన్ జాబితా' : 'Local Month'}
            </button>
            {savedLiveLists.map((l) => (
              <button
                key={l.listId}
                type="button"
                onClick={() => onSelectLiveList(l.listId)}
                className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold transition-colors max-w-[180px] truncate ${
                  activeSharedList?.id === l.listId
                    ? 'bg-[#146c43] text-white dark:bg-[#2ea066] dark:text-[#07160e]'
                    : 'bg-white dark:bg-[#1a2c22] text-[#142018] dark:text-[#e7efe9] border border-[#dce5dd] dark:border-[#2a4033]'
                }`}
              >
                {l.title}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Top Purchase Summary Dashboard */}
      <section className="rounded-2xl bg-[#f7faf7] dark:bg-[#131f18] border border-[#dce5dd] dark:border-[#23352a] p-4 sm:p-5 flex flex-col gap-4">
        {/* Month Switcher + Budget Input */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          {!isLive ? (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onChangeMonth(-1)}
                aria-label={lang === 'te' ? 'గత నెల' : 'Previous month'}
                className="min-w-[42px] min-h-[42px] flex items-center justify-center rounded-xl bg-white dark:bg-[#1a2a21] border border-[#d6e0d8] dark:border-[#24372c] text-[#142018] dark:text-[#e7efe9] hover:bg-[#edf3ee]"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
              <div className="px-2">
                <p className="text-[11px] font-semibold text-[#526658] dark:text-[#96ab9c]">
                  {lang === 'te' ? 'నెలవారీ జాబితా' : 'Monthly List'}
                </p>
                <h2 className="text-base sm:text-lg font-bold text-[#142018] dark:text-[#e7efe9]">
                  {monthTitle}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => onChangeMonth(1)}
                aria-label={lang === 'te' ? 'తదుపరి నెల' : 'Next month'}
                className="min-w-[42px] min-h-[42px] flex items-center justify-center rounded-xl bg-white dark:bg-[#1a2a21] border border-[#d6e0d8] dark:border-[#24372c] text-[#142018] dark:text-[#e7efe9] hover:bg-[#edf3ee]"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
            </div>
          ) : (
            <div>
              <p className="text-xs font-semibold text-[#146c43] dark:text-[#44c783]">
                {lang === 'te' ? 'రియల్-టైమ్ ఫ్యామిలీ చెక్‌లిస్ట్' : 'Real-Time Shared Family Checklist'}
              </p>
              <h2 className="text-lg font-bold text-[#142018] dark:text-[#e7efe9]">
                {activeSharedList?.title}
              </h2>
            </div>
          )}

          {/* Monthly Budget Control */}
          <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#526658] dark:text-[#96ab9c]">
            <span>{lang === 'te' ? 'నెలవారీ బడ్జెట్:' : 'Monthly Budget:'}</span>
            <div className="relative flex items-center">
              <span className="absolute left-2.5 font-mono text-xs text-[#526658] dark:text-[#96ab9c]">
                ₹
              </span>
              <input
                type="number"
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
                className="w-28 min-h-[40px] pl-6 pr-2.5 rounded-xl bg-white dark:bg-[#1a2a21] border border-[#d6e0d8] dark:border-[#2a4033] font-mono text-sm font-bold tabular-nums text-[#142018] dark:text-[#e7efe9] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#146c43]"
              />
            </div>
          </label>
        </div>

        {/* 5-Metric Summary Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 pt-3 border-t border-[#e2ebe4] dark:border-[#203027]">
          <div>
            <p className="text-xs text-[#526658] dark:text-[#96ab9c]">
              {lang === 'te' ? 'మొత్తం (Total)' : 'Total Items'}
            </p>
            <p className="text-lg sm:text-xl font-bold font-mono tabular-nums text-[#142018] dark:text-[#e7efe9]">
              {stats.total}
            </p>
          </div>
          <div>
            <p className="text-xs text-[#526658] dark:text-[#96ab9c]">
              {lang === 'te' ? 'కొన్నవి (Done)' : 'Purchased'}
            </p>
            <p className="text-lg sm:text-xl font-bold font-mono tabular-nums text-[#146c43] dark:text-[#44c783]">
              {stats.purchasedCount}
            </p>
          </div>
          <div>
            <p className="text-xs text-[#526658] dark:text-[#96ab9c]">
              {lang === 'te' ? 'మిగిలినవి (Pending)' : 'Pending'}
            </p>
            <p className="text-lg sm:text-xl font-bold font-mono tabular-nums text-[#142018] dark:text-[#e7efe9]">
              {stats.pendingCount}
            </p>
          </div>
          <div>
            <p className="text-xs text-[#526658] dark:text-[#96ab9c]">
              {lang === 'te' ? 'పూర్తయినది' : 'Completion'}
            </p>
            <p className="text-lg sm:text-xl font-bold font-mono tabular-nums text-[#146c43] dark:text-[#44c783]">
              {stats.completion}%
            </p>
          </div>
          <div className="col-span-2 sm:col-span-1">
            <p className="text-xs text-[#526658] dark:text-[#96ab9c]">
              {lang === 'te' ? 'అంచనా ఖర్చు' : 'Estimated Cost'}
            </p>
            <p className="text-lg sm:text-xl font-bold font-mono tabular-nums text-[#142018] dark:text-[#e7efe9]">
              ₹{stats.totalSpend.toLocaleString('en-IN')}
            </p>
            {monthlyBudget > 0 && (
              <p
                className={`text-[11px] font-mono tabular-nums ${
                  stats.remainingBudget < 0
                    ? 'text-[#b42318] dark:text-[#f08b8b]'
                    : 'text-[#526658] dark:text-[#96ab9c]'
                }`}
              >
                {lang === 'te' ? 'మిగిలిన బడ్జెట్: ' : 'Remaining: '}
                {stats.remainingBudget < 0 ? '-' : ''}₹
                {Math.abs(stats.remainingBudget).toLocaleString('en-IN')}
              </p>
            )}
          </div>
        </div>

        {/* Progress Bar */}
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between text-xs font-semibold text-[#4b5e51] dark:text-[#96ab9c] tabular-nums">
            <span>
              {lang === 'te'
                ? `కొన్నవి: ${stats.purchasedCount} / ${stats.total}`
                : `Purchased: ${stats.purchasedCount} / ${stats.total}`}
            </span>
            <span className="font-mono text-[#146c43] dark:text-[#44c783]">
              {stats.completion}%
            </span>
          </div>
          <div className="h-2.5 w-full rounded-full bg-[#e2ece4] dark:bg-[#1e3126] overflow-hidden">
            <div
              className="h-full rounded-full bg-[#146c43] dark:bg-[#34b373] transition-all duration-200"
              style={{ width: `${stats.completion}%` }}
            />
          </div>
        </div>

        {/* Primary Action Buttons: Start Shopping, Share List, Download PDF, WhatsApp */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-1">
          <button
            type="button"
            disabled={items.length === 0}
            onClick={onStartShopping}
            className="min-h-[48px] px-3.5 rounded-xl bg-[#146c43] text-white dark:bg-[#2ea066] dark:text-[#07160e] text-sm font-bold inline-flex items-center justify-center gap-2 hover:opacity-95 disabled:opacity-45 whitespace-nowrap"
          >
            <Play className="w-4 h-4 fill-current" aria-hidden="true" />
            <span>{lang === 'te' ? 'షాపింగ్ మోడ్' : 'Start Shopping'}</span>
          </button>

          <button
            type="button"
            onClick={onOpenShareModal}
            className="min-h-[48px] px-3.5 rounded-xl bg-white dark:bg-[#1a2a21] border border-[#b9d4c2] dark:border-[#2a4937] text-[#146c43] dark:text-[#44c783] text-sm font-bold inline-flex items-center justify-center gap-2 hover:bg-[#edf5ef] dark:hover:bg-[#20352a] whitespace-nowrap"
          >
            <Share2 className="w-4 h-4" aria-hidden="true" />
            <span>{lang === 'te' ? 'షేర్ లిస్ట్' : 'Share List'}</span>
          </button>

          <button
            type="button"
            disabled={items.length === 0}
            onClick={onQuickDownloadPdf}
            className="min-h-[48px] px-3.5 rounded-xl bg-white dark:bg-[#1a2a21] border border-[#d6e0d8] dark:border-[#2a4033] text-[#142018] dark:text-[#e7efe9] text-sm font-semibold inline-flex items-center justify-center gap-2 hover:bg-[#edf3ee] disabled:opacity-45 whitespace-nowrap"
          >
            <FileDown className="w-4 h-4 text-[#146c43] dark:text-[#44c783]" aria-hidden="true" />
            <span>{lang === 'te' ? 'PDF డౌన్‌లోడ్' : 'Download PDF'}</span>
          </button>

          <button
            type="button"
            disabled={items.length === 0}
            onClick={onQuickWhatsApp}
            className="min-h-[48px] px-3.5 rounded-xl bg-[#1f8b4d] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 hover:opacity-95 disabled:opacity-45 whitespace-nowrap"
          >
            <MessageCircle className="w-4 h-4" aria-hidden="true" />
            <span>WhatsApp</span>
          </button>
        </div>
      </section>

      {/* Filter Tabs + Bulk Actions Row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label={lang === 'te' ? 'జాబితా ఫిల్టర్' : 'List filter'}
          className="inline-flex items-center p-1 rounded-xl bg-[#e9efe9] dark:bg-[#16241c] border border-[#d6e0d8] dark:border-[#23352a] self-start"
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
                className={`min-h-[40px] px-3 rounded-lg text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-white dark:bg-[#23372b] text-[#142018] dark:text-[#e7efe9] shadow-xs'
                    : 'text-[#4b5e51] dark:text-[#96ab9c] hover:text-[#142018]'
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
                className="min-h-[40px] px-3 rounded-xl bg-[#e8f6ee] dark:bg-[#193827] text-[#146c43] dark:text-[#44c783] text-xs font-semibold inline-flex items-center gap-1.5 hover:opacity-90 whitespace-nowrap"
              >
                <CheckCheck className="w-4 h-4" aria-hidden="true" />
                <span>{lang === 'te' ? 'అన్నీ కొన్నట్లు మార్క్' : 'Mark All Purchased'}</span>
              </button>
            )}

            {stats.purchasedCount > 0 && (
              <button
                type="button"
                onClick={onUnmarkAll}
                className="min-h-[40px] px-3 rounded-xl bg-[#f4f7f4] dark:bg-[#1a2a21] border border-[#dce5dd] dark:border-[#2a4033] text-[#142018] dark:text-[#e7efe9] text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-[#e8f0ea] whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{lang === 'te' ? 'అన్‌మార్క్ అన్నీ' : 'Unmark All'}</span>
              </button>
            )}

            {stats.purchasedCount > 0 && canDeleteItems && (
              <button
                type="button"
                onClick={() => setConfirmClearOpen(true)}
                className="min-h-[40px] px-3 rounded-xl text-xs font-semibold text-[#b42318] dark:text-[#f08b8b] border border-[#f5c7c4] dark:border-[#4b2323] hover:bg-[#fdf0f0] dark:hover:bg-[#2b1717] whitespace-nowrap"
              >
                {lang === 'te' ? 'కొన్నవి తొలగించు' : 'Clear Purchased'}
              </button>
            )}

            <button
              type="button"
              onClick={onOpenCustomModal}
              className="min-h-[40px] px-3 rounded-xl bg-[#146c43] text-white dark:bg-[#2ea066] dark:text-[#07160e] text-xs font-semibold inline-flex items-center gap-1 whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{lang === 'te' ? 'కొత్త ఐటమ్' : 'Add Item'}</span>
            </button>
          </div>
        )}
      </div>

      {/* Inline Confirmation Dialog for Clear Purchased */}
      {confirmClearOpen && (
        <div
          role="alertdialog"
          aria-labelledby="confirm-clear-title"
          className="rounded-2xl bg-[#fff5f5] dark:bg-[#2a1616] border border-[#f2c6c3] dark:border-[#592b2b] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <p id="confirm-clear-title" className="text-sm font-semibold text-[#8c1d18] dark:text-[#f8b4b4]">
            {lang === 'te'
              ? `కొనుగోలు చేసిన ${stats.purchasedCount} ఐటమ్స్‌ను జాబితా నుండి తొలగించాలా?`
              : `Remove all ${stats.purchasedCount} purchased items from this list?`}
          </p>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setConfirmClearOpen(false)}
              className="min-h-[40px] px-4 rounded-xl bg-white dark:bg-[#1a2a21] border border-[#dce5dd] dark:border-[#2a4033] text-xs font-semibold text-[#142018] dark:text-[#e7efe9]"
            >
              {lang === 'te' ? 'రద్దు' : 'Cancel'}
            </button>
            <button
              type="button"
              onClick={() => {
                onClearPurchased();
                setConfirmClearOpen(false);
              }}
              className="min-h-[40px] px-4 rounded-xl bg-[#b42318] text-white text-xs font-semibold"
            >
              {lang === 'te' ? 'అవును, తొలగించు' : 'Yes, Clear Purchased'}
            </button>
          </div>
        </div>
      )}

      {/* Checklist Items */}
      {items.length === 0 ? (
        <div className="rounded-2xl bg-[#f8faf8] dark:bg-[#131f18] border border-[#dce5dd] dark:border-[#23352a] py-14 px-6 text-center flex flex-col items-center gap-4">
          <div className="w-14 h-14 rounded-2xl bg-[#eaf4ee] dark:bg-[#193325] text-[#146c43] dark:text-[#44c783] flex items-center justify-center">
            <ShoppingBasket className="w-7 h-7" aria-hidden="true" />
          </div>
          <div className="max-w-md">
            <h3 className="text-lg font-bold text-[#142018] dark:text-[#e7efe9]">
              {lang === 'te'
                ? `${monthTitle} జాబితా ఖాళీగా ఉంది`
                : `Your ${monthTitle} list is empty`}
            </h3>
            <p className="text-sm text-[#526658] dark:text-[#96ab9c] mt-1">
              {lang === 'te'
                ? 'కేటగిరీల నుండి సరుకులు ఎంచుకోండి, కొత్త ఐటమ్ జోడించండి లేదా షేర్ చేసిన జాబితాను దిగుమతి చేసుకోండి.'
                : 'Pick groceries from Categories, add a custom item, or import a shared list.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
            <button
              type="button"
              onClick={onBrowseCategories}
              className="min-h-[46px] px-5 rounded-xl bg-[#146c43] text-white dark:bg-[#2ea066] dark:text-[#07160e] text-sm font-semibold hover:opacity-95"
            >
              {lang === 'te' ? 'కేటగిరీలు చూడండి' : 'Browse Categories'}
            </button>
            <button
              type="button"
              onClick={onOpenCustomModal}
              className="min-h-[46px] px-5 rounded-xl bg-white dark:bg-[#1a2a21] border border-[#d6e0d8] dark:border-[#2a4033] text-[#142018] dark:text-[#e7efe9] text-sm font-semibold hover:bg-[#edf3ee]"
            >
              {lang === 'te' ? '+ కొత్త ఐటమ్' : '+ Add Custom Item'}
            </button>
          </div>
        </div>
      ) : filteredItems.length === 0 ? (
        <div className="rounded-2xl bg-[#f8faf8] dark:bg-[#131f18] border border-[#dce5dd] dark:border-[#23352a] py-12 px-6 text-center">
          <p className="text-sm font-medium text-[#526658] dark:text-[#96ab9c]">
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
        <div className="rounded-2xl bg-white dark:bg-[#131f18] border border-[#dce5dd] dark:border-[#23352a] divide-y divide-[#e8efe9] dark:divide-[#1f3026] overflow-hidden">
          {filteredItems.map((item) => {
            const unitList = ALL_UNIT_OPTIONS.includes(item.qty)
              ? ALL_UNIT_OPTIONS
              : [item.qty, ...ALL_UNIT_OPTIONS];

            return (
              <div
                key={item.id}
                className={`p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors ${
                  item.purchased
                    ? 'bg-[#e8f7ee] dark:bg-[#142c1e]'
                    : 'bg-white dark:bg-[#131f18]'
                }`}
              >
                {/* Large Checkbox + Bilingual Name */}
                <div className="flex items-start sm:items-center gap-3 min-w-0 flex-1">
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
                    className="min-w-[46px] min-h-[46px] -m-1.5 flex items-center justify-center shrink-0 rounded-xl focus:outline-none focus-visible:ring-2 focus-visible:ring-[#146c43]"
                  >
                    <span
                      className={`w-7 h-7 rounded-lg border-2 flex items-center justify-center transition-colors ${
                        item.purchased
                          ? 'bg-[#146c43] border-[#146c43] text-white dark:bg-[#2ea066] dark:border-[#2ea066] dark:text-[#07160e]'
                          : 'bg-white dark:bg-[#1a2a21] border-[#96ab9c] dark:border-[#3e5948]'
                      }`}
                    >
                      {item.purchased && <Check className="w-5 h-5 stroke-[3]" />}
                    </span>
                  </button>

                  <div className="min-w-0 flex-1">
                    <p
                      className={`text-[15px] sm:text-base font-semibold leading-snug ${
                        item.purchased
                          ? 'line-through text-[#4d6b57] dark:text-[#7da38b]'
                          : 'text-[#142018] dark:text-[#e7efe9]'
                      }`}
                    >
                      {lang === 'te' ? item.te || item.en : item.en || item.te}
                    </p>
                    <div className="flex flex-wrap items-center gap-1.5 text-xs text-[#526658] dark:text-[#96ab9c] mt-0.5">
                      {item.te && item.en && item.te !== item.en && (
                        <>
                          <span>{lang === 'te' ? item.en : item.te}</span>
                          <span aria-hidden="true">·</span>
                        </>
                      )}
                      <span>{item.cat}</span>
                      {item.updatedByName && isLive && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{item.updatedByName}</span>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                {/* Quantity Dropdown + Price + Optional Delete */}
                <div className="flex items-center justify-end gap-2 pl-10 sm:pl-0 shrink-0">
                  <select
                    aria-label={`Quantity for ${item.en || item.te}`}
                    value={item.qty}
                    onChange={(e) => onUpdateQty(item.id, e.target.value)}
                    className="min-h-[44px] max-w-[112px] rounded-lg bg-white dark:bg-[#1a2a21] border border-[#d6e0d8] dark:border-[#2a4033] font-mono text-xs font-medium text-[#142018] dark:text-[#e7efe9] px-2.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#146c43]"
                  >
                    {unitList.map((u) => (
                      <option key={u} value={u}>
                        {u}
                      </option>
                    ))}
                  </select>

                  <div className="relative flex items-center">
                    <span
                      className="absolute left-2.5 text-xs font-mono text-[#526658] dark:text-[#96ab9c] pointer-events-none"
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
                      className="w-[82px] min-h-[44px] pl-6 pr-2 rounded-lg bg-white dark:bg-[#1a2a21] border border-[#d6e0d8] dark:border-[#2a4033] font-mono text-xs tabular-nums text-[#142018] dark:text-[#e7efe9] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#146c43]"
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
                      className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-[#6a7d70] dark:text-[#8ea395] hover:text-[#b42318] dark:hover:text-[#f88f8f] hover:bg-[#fdf0f0] dark:hover:bg-[#2b1717] transition-colors"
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
    </div>
  );
}
