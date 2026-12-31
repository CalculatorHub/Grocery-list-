import { memo, useMemo, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCheck,
  ChevronLeft,
  ChevronRight,
  FileDown,
  Loader2,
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
  X,
} from 'lucide-react';
import { ALL_UNIT_OPTIONS, CATALOG } from '../data/catalog';
import {
  CatalogCategory,
  GroceryItem,
  LanguageCode,
  ListFilter,
  SharedListDoc,
} from '../types/grocery';
import { formatMonthLabel } from '../utils/storage';
import { CategoryVisual } from './CategoryVisual';

const CATALOG_BY_EN_MAP = new Map<string, CatalogCategory>(
  CATALOG.map((cat) => [cat.en.toLocaleLowerCase(), cat])
);

interface MyListViewProps {
  lang: LanguageCode;
  monthKey: string;
  monthlyBudget: number;
  items: GroceryItem[];
  activeSharedList: SharedListDoc | null;
  currentUserId: string | null;
  savedLiveLists: Array<{ listId: string; title: string; role: 'owner' | 'editor' }>;
  isSyncingSharedList?: boolean;
  sharedListNotice?: { type: 'error' | 'info'; message: string } | null;
  onDismissSharedNotice?: () => void;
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

interface GroceryItemRowProps {
  item: GroceryItem;
  lang: LanguageCode;
  isLive: boolean;
  canEditDetails: boolean;
  canDeleteItems: boolean;
  onTogglePurchased: (id: string) => void;
  onUpdateQty: (id: string, qty: string) => void;
  onUpdatePrice: (id: string, price: number) => void;
  onEditItem: (item: GroceryItem) => void;
  onAskDelete: (item: GroceryItem) => void;
}

const GroceryItemRow = memo(function GroceryItemRow({
  item,
  lang,
  isLive,
  canEditDetails,
  canDeleteItems,
  onTogglePurchased,
  onUpdateQty,
  onUpdatePrice,
  onEditItem,
  onAskDelete,
}: GroceryItemRowProps) {
  const unitList = ALL_UNIT_OPTIONS.includes(item.qty)
    ? ALL_UNIT_OPTIONS
    : [item.qty, ...ALL_UNIT_OPTIONS];
  const currentUnitIndex = unitList.indexOf(item.qty);
  const matchedCat = CATALOG_BY_EN_MAP.get((item.cat || '').toLocaleLowerCase());
  const primaryName = lang === 'te' ? item.te || item.en : item.en || item.te;
  const secondaryName =
    item.te && item.en && item.te !== item.en ? (lang === 'te' ? item.en : item.te) : '';

  return (
    <div
      className={`rounded-[20px] border p-3 sm:p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3 transition-all duration-150 ${
        item.purchased
          ? 'bg-[#34C759]/10 dark:bg-[#30D158]/14 border-[#34C759]/25 dark:border-[#30D158]/30 backdrop-blur-lg'
          : 'ios-glass hover:border-[#16883B]/45 dark:hover:border-[#5CE087]/45'
      }`}
    >
      {/* Checkbox + Category Thumbnail + Full Bilingual Name & Metadata */}
      <div className="flex items-start sm:items-center gap-3 min-w-0 flex-1">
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
          className="min-w-[44px] min-h-[44px] -ml-1.5 flex items-center justify-center shrink-0 rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-[#189942] dark:focus-visible:ring-[#5CE087]"
        >
          <span
            className={`w-6 h-6 rounded-full border-2 flex items-center justify-center transition-all duration-150 ${
              item.purchased
                ? 'animate-check-pop bg-[#34C759] border-[#34C759] text-white dark:bg-[#30D158] dark:border-[#30D158] dark:text-[#05060A]'
                : 'bg-white/80 dark:bg-white/[0.08] border-[#8E8E93] dark:border-[#A1A7B5]'
            }`}
          >
            {item.purchased && <Check className="w-3.5 h-3.5 stroke-[3]" />}
          </span>
        </button>

        <div className="w-11 h-11 shrink-0 mt-0.5 sm:mt-0">
          <CategoryVisual
            categoryId={matchedCat?.id || 'fruits-veggies'}
            imageUrl={matchedCat?.imageUrl}
            alt={item.en || item.te}
            lang={lang}
            className="rounded-[12px]"
          />
        </div>

        <div className="min-w-0 flex-1">
          <p
            className={`text-[15px] font-semibold leading-snug break-words whitespace-normal ${
              item.purchased
                ? 'line-through text-[#465066] dark:text-[#B4BDD0]'
                : 'text-[#0E1525] dark:text-[#F6F8FC]'
            }`}
          >
            {primaryName}
          </p>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#465066] dark:text-[#B4BDD0] mt-1 leading-relaxed break-words whitespace-normal">
            {secondaryName && <span className="break-words">{secondaryName}</span>}
            {secondaryName && <span aria-hidden="true">·</span>}
            <span className="break-words">{item.cat}</span>
            {isLive && (
              <>
                <span aria-hidden="true">·</span>
                <span
                  className={
                    item.purchased
                      ? 'font-semibold text-[#166A2D] dark:text-[#6EE792]'
                      : 'font-semibold text-[#8E4400] dark:text-[#FFD07A]'
                  }
                >
                  {item.purchased
                    ? lang === 'te'
                      ? 'కొనుగోలు చేసినవి'
                      : 'Purchased'
                    : lang === 'te'
                    ? 'కొనవలసినవి'
                    : 'Pending'}
                </span>
              </>
            )}
            {item.updatedByName && isLive && (
              <>
                <span aria-hidden="true">·</span>
                <span className="break-words">
                  {lang === 'te' ? `నవీకరణ: ${item.updatedByName}` : `Updated by ${item.updatedByName}`}
                </span>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Quantity Stepper + Price + Edit + Delete */}
      <div className="flex flex-wrap items-center justify-between sm:justify-end gap-2 pl-9 sm:pl-0 shrink-0">
        <div className="inline-flex items-center rounded-full ios-glass-input p-0.5">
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
            className="w-9 h-9 rounded-full inline-flex items-center justify-center text-[#0E1525] dark:text-[#F6F8FC] hover:bg-black/[0.06] dark:hover:bg-white/[0.1] disabled:opacity-35 transition-colors"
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
            className="h-9 max-w-[104px] bg-transparent font-mono text-xs font-semibold text-center text-[#0E1525] dark:text-[#F6F8FC] px-1.5 py-2 focus:outline-none cursor-pointer"
          >
            {unitList.map((u) => (
              <option key={u} value={u} className="bg-white dark:bg-[#1C1C1E]">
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
            className="w-9 h-9 rounded-full inline-flex items-center justify-center text-[#157A33] dark:text-[#5CE087] hover:bg-[#16A34A]/12 disabled:opacity-35 transition-colors"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>

        <div className="relative flex items-center">
          <span
            className="absolute left-3 text-xs font-mono font-bold text-[#157A33] dark:text-[#5CE087] pointer-events-none"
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
            className="w-[78px] min-h-[42px] pl-6 pr-2.5 rounded-full ios-glass-input font-mono text-xs font-bold tabular-nums text-[#0E1525] dark:text-[#F6F8FC] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#189942] dark:focus-visible:ring-[#5CE087]"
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
              className="min-w-[42px] min-h-[42px] flex items-center justify-center rounded-full text-[#157A33] dark:text-[#5CE087] hover:bg-[#16A34A]/12 transition-colors"
            >
              <Pencil className="w-4 h-4" />
            </button>
          )}

          {canDeleteItems && (
            <button
              type="button"
              onClick={() => onAskDelete(item)}
              aria-label={
                lang === 'te'
                  ? `${item.te || item.en} తొలగించు`
                  : `Remove ${item.en || item.te}`
              }
              className="min-w-[42px] min-h-[42px] flex items-center justify-center rounded-full text-[#B80F1E] dark:text-[#FF8A82] hover:bg-[#FF3B30]/12 transition-colors"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
});

export function MyListView({
  lang,
  monthKey,
  monthlyBudget,
  items,
  activeSharedList,
  currentUserId,
  savedLiveLists,
  isSyncingSharedList = false,
  sharedListNotice = null,
  onDismissSharedNotice,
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

  return (
    <div className="flex flex-col gap-5 pb-28">
      {/* Shared List Recovery / Revoked / Expired Notice */}
      {sharedListNotice && (
        <div
          role="status"
          className={`rounded-[20px] backdrop-blur-xl border p-4 flex items-start justify-between gap-3 text-xs sm:text-sm ${
            sharedListNotice.type === 'error'
              ? 'ios-badge-danger border backdrop-blur-md'
              : 'ios-glass-tint text-[#157A33] dark:text-[#5CE087]'
          }`}
        >
          <div className="flex items-start gap-2.5 min-w-0">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            <div className="space-y-1">
              <p className="font-semibold break-words">{sharedListNotice.message}</p>
              {!isLive && (
                <p className="text-xs opacity-85">
                  {lang === 'te'
                    ? 'మీ వ్యక్తిగత జాబితా సురక్షితంగా తెరవబడింది.'
                    : 'Switched safely to your personal monthly list.'}
                </p>
              )}
            </div>
          </div>
          {onDismissSharedNotice && (
            <button
              type="button"
              onClick={onDismissSharedNotice}
              aria-label={lang === 'te' ? 'సందేశాన్ని మూసివేయండి' : 'Dismiss notice'}
              className="min-w-[40px] min-h-[40px] rounded-full inline-flex items-center justify-center shrink-0 hover:bg-black/5 dark:hover:bg-white/10"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      )}

      {/* Live vs Local List Switcher + Permissions Clarity */}
      {(savedLiveLists.length > 0 || activeSharedList) && (
        <div className="ios-glass-tint rounded-[22px] p-3.5 sm:p-4 flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#157A33] dark:text-[#5CE087] min-w-0">
              <Users className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span className="break-words">
                {activeSharedList
                  ? lang === 'te'
                    ? `లైవ్ ఫ్యామిలీ లిస్ట్: ${activeSharedList.title}`
                    : `Live Family Sync: ${activeSharedList.title}`
                  : lang === 'te'
                  ? 'వ్యక్తిగత నెలవారీ జాబితా'
                  : 'Personal Monthly List'}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={onSelectLocalList}
                className={`min-h-[40px] px-3.5 rounded-full text-xs font-semibold transition-all ${
                  !activeSharedList
                    ? 'ios-btn-primary'
                    : 'ios-btn-glass text-[#0E1525] dark:text-[#F6F8FC]'
                }`}
              >
                {lang === 'te' ? 'నా జాబితా' : 'My List'}
              </button>
              {savedLiveLists.map((l) => (
                <button
                  key={l.listId}
                  type="button"
                  onClick={() => onSelectLiveList(l.listId)}
                  className={`min-h-[40px] px-3.5 rounded-full text-xs font-semibold transition-all text-left break-words ${
                    activeSharedList?.id === l.listId
                      ? 'ios-btn-primary'
                      : 'ios-btn-glass text-[#0E1525] dark:text-[#F6F8FC]'
                  }`}
                >
                  {l.title} ({l.role === 'owner' ? (lang === 'te' ? 'యజమాని' : 'Owner') : lang === 'te' ? 'ఎడిటర్' : 'Editor'})
                </button>
              ))}
            </div>
          </div>

          {activeSharedList && (
            <div className="pt-2.5 border-t border-[#16A34A]/20 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-[#157A33] dark:text-[#B4BDD0]">
              <p className="leading-relaxed break-words">
                <strong className="text-[#157A33] dark:text-[#5CE087]">
                  {isLiveOwner
                    ? lang === 'te'
                      ? 'యజమాని యాక్సెస్'
                      : 'Owner Access'
                    : lang === 'te'
                    ? 'కుటుంబ సభ్యుని యాక్సెస్'
                    : 'Family Editor Access'}
                </strong>
                {' · '}
                {activeSharedList.shareEnabled
                  ? lang === 'te'
                    ? 'లైవ్ షేర్ సక్రియంగా ఉంది'
                    : 'Live share active'
                  : lang === 'te'
                  ? 'షేర్ లింక్ తాత్కాలికంగా నిలిపివేయబడింది'
                  : 'Share link paused'}
                {activeSharedList.expiresAt &&
                  ` · ${
                    lang === 'te' ? 'గడువు:' : 'Expires'
                  } ${activeSharedList.expiresAt.toLocaleDateString('en-IN')}`}
                <span className="block sm:inline sm:ml-2 opacity-90">
                  {isLiveOwner
                    ? lang === 'te'
                      ? 'మీరు వస్తువులను జోడించవచ్చు, మార్చవచ్చు, తొలగించవచ్చు మరియు షేరింగ్‌ను నియంత్రించవచ్చు.'
                      : 'You can add, edit, delete items, update budget, and manage family members.'
                    : lang === 'te'
                    ? 'మీరు కొత్త వస్తువులను జోడించవచ్చు, పరిమాణం/ధర మార్చవచ్చు మరియు కొన్నట్లు గుర్తించవచ్చు.'
                    : 'You can add items, update quantities/prices, and mark purchased. Item names & deletions are owner-only.'}
                </span>
              </p>
            </div>
          )}
        </div>
      )}

      {isSyncingSharedList && (
        <div
          role="status"
          className="ios-glass rounded-[20px] p-4 flex items-center gap-2.5 text-xs font-semibold text-[#157A33] dark:text-[#5CE087]"
        >
          <Loader2 className="w-4 h-4 animate-spin shrink-0" aria-hidden="true" />
          <span>
            {lang === 'te'
              ? 'కుటుంబ జాబితా సింక్ అవుతోంది...'
              : 'Syncing shared family grocery list...'}
          </span>
        </div>
      )}

      {/* List Header, Progress & Summary Card */}
      <section className="ios-glass rounded-[26px] p-4 sm:p-6 flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-black/[0.06] dark:border-white/[0.08]">
          {!isLive ? (
            <div className="flex items-center gap-2 min-w-0">
              <button
                type="button"
                onClick={() => onChangeMonth(-1)}
                aria-label={lang === 'te' ? 'గత నెల' : 'Previous month'}
                className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full ios-btn-glass text-[#0E1525] dark:text-[#F6F8FC] hover:border-[#16883B]/40 shrink-0"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <div className="px-1 min-w-0">
                <p className="text-xs font-semibold text-[#465066] dark:text-[#B4BDD0]">
                  {lang === 'te' ? 'నా సరుకుల జాబితా' : 'My Grocery List'}
                </p>
                <h2 className="text-base sm:text-lg font-bold text-[#0E1525] dark:text-[#F6F8FC] break-words">
                  {listTitle}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => onChangeMonth(1)}
                aria-label={lang === 'te' ? 'తదుపరి నెల' : 'Next month'}
                className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full ios-btn-glass text-[#0E1525] dark:text-[#F6F8FC] hover:border-[#16883B]/40 shrink-0"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-[#157A33] dark:text-[#5CE087]">
                {lang === 'te' ? 'లైవ్ ఫ్యామిలీ జాబితా' : 'Live Family Grocery List'}
              </p>
              <h2 className="text-base sm:text-lg font-bold text-[#0E1525] dark:text-[#F6F8FC] break-words">
                {activeSharedList?.title}
              </h2>
            </div>
          )}

          <button
            type="button"
            disabled={items.length === 0}
            onClick={onStartShopping}
            className="min-h-[44px] px-4 rounded-full ios-btn-glass text-[#157A33] dark:text-[#5CE087] text-xs font-bold inline-flex items-center gap-1.5 hover:border-[#16883B]/45 disabled:opacity-45 whitespace-nowrap shrink-0"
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
                  className="text-black/[0.08] dark:text-white/[0.12]"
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
                      ? 'text-[#FF3B30] transition-all duration-300'
                      : 'text-[#16A34A] dark:text-[#28C75E] transition-all duration-300'
                  }
                />
              </svg>
              <span className="absolute text-sm font-extrabold font-mono tabular-nums text-[#0E1525] dark:text-[#F6F8FC]">
                {ringValue}%
              </span>
            </div>

            <div className="min-w-0">
              <p className="text-xs font-semibold text-[#465066] dark:text-[#B4BDD0]">
                {lang === 'te' ? 'నెలవారీ బడ్జెట్' : 'Monthly Budget'}
              </p>

              {isEditingBudget ? (
                <div className="flex items-center gap-1.5 mt-1">
                  <div className="relative flex items-center">
                    <span className="absolute left-3 font-mono text-sm font-bold text-[#157A33] dark:text-[#5CE087]">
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
                      className="w-28 min-h-[44px] pl-6 pr-2 rounded-[14px] ios-glass-input border-[#16A34A] font-mono text-sm font-bold tabular-nums text-[#0E1525] dark:text-[#F6F8FC] focus:outline-none"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsEditingBudget(false)}
                    className="min-h-[44px] px-4 rounded-full ios-btn-primary text-xs font-bold"
                  >
                    {lang === 'te' ? 'సేవ్' : 'Done'}
                  </button>
                </div>
              ) : (
                <p className="text-2xl sm:text-3xl font-extrabold font-mono tabular-nums text-[#0E1525] dark:text-[#F6F8FC] leading-tight mt-0.5">
                  ₹{monthlyBudget.toLocaleString('en-IN')}
                </p>
              )}
            </div>
          </div>

          {!isEditingBudget && (!isLive || isLiveOwner) && (
            <button
              type="button"
              onClick={() => setIsEditingBudget(true)}
              className="min-h-[44px] px-4 rounded-full ios-btn-primary text-xs font-semibold inline-flex items-center gap-1.5 shrink-0"
            >
              <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{lang === 'te' ? 'మార్చు' : 'Edit'}</span>
            </button>
          )}
        </div>

        {/* Completion Progress Bar */}
        <div className="flex flex-col gap-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-[#465066] dark:text-[#B4BDD0] tabular-nums">
            <span>
              {lang === 'te' ? 'అంచనా ఖర్చు: ' : 'Estimated Total: '}
              <strong className="text-[#0E1525] dark:text-[#F6F8FC] font-mono">
                ₹{stats.totalSpend.toLocaleString('en-IN')}
              </strong>
            </span>
            {monthlyBudget > 0 && (
              <span
                className={
                  stats.remainingBudget < 0
                    ? 'text-[#B80F1E] dark:text-[#FF8A82]'
                    : 'text-[#166A2D] dark:text-[#6EE792]'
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
          <div className="h-2.5 w-full rounded-full bg-black/[0.06] dark:bg-white/[0.1] overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-300 ${
                stats.remainingBudget < 0 && monthlyBudget > 0
                  ? 'bg-[#FF3B30]'
                  : 'bg-[#34C759] dark:bg-[#30D158]'
              }`}
              style={{ width: `${stats.completion}%` }}
            />
          </div>
        </div>

        {/* Clean 2x2 Mobile / 4-Col Desktop Summary Row */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-3 border-t border-black/[0.06] dark:border-white/[0.08] text-left">
          <div className="rounded-[16px] bg-white/55 dark:bg-white/[0.06] px-3 py-2.5">
            <p className="text-xs font-medium text-[#465066] dark:text-[#B4BDD0] leading-tight">
              {lang === 'te' ? 'మొత్తం' : 'Total'}
            </p>
            <p className="text-base sm:text-lg font-bold font-mono tabular-nums text-[#0E1525] dark:text-[#F6F8FC] mt-0.5">
              {stats.total}
            </p>
          </div>
          <div className="rounded-[16px] bg-[#34C759]/12 dark:bg-[#30D158]/14 px-3 py-2.5">
            <p className="text-xs font-medium text-[#166A2D] dark:text-[#6EE792] leading-tight">
              {lang === 'te' ? 'కొనుగోలు చేసినవి' : 'Purchased'}
            </p>
            <p className="text-base sm:text-lg font-bold font-mono tabular-nums text-[#166A2D] dark:text-[#6EE792] mt-0.5">
              {stats.purchasedCount}
            </p>
          </div>
          <div className="rounded-[16px] bg-[#FF9500]/12 dark:bg-[#FF9F0A]/14 px-3 py-2.5">
            <p className="text-xs font-medium text-[#9A4800] dark:text-[#FFD07A] leading-tight">
              {lang === 'te' ? 'కొనవలసినవి' : 'Pending'}
            </p>
            <p className="text-base sm:text-lg font-bold font-mono tabular-nums text-[#0E1525] dark:text-[#F6F8FC] mt-0.5">
              {stats.pendingCount}
            </p>
          </div>
          <div className="rounded-[16px] bg-[#16A34A]/10 dark:bg-[#28C75E]/14 px-3 py-2.5">
            <p className="text-xs font-medium text-[#157A33] dark:text-[#5CE087] leading-tight">
              {lang === 'te' ? 'పూర్తి' : 'Progress'}
            </p>
            <p className="text-base sm:text-lg font-bold font-mono tabular-nums text-[#157A33] dark:text-[#5CE087] mt-0.5">
              {stats.completion}%
            </p>
          </div>
        </div>
      </section>

      {/* Filter Tabs (iOS Segmented Control) + Bulk Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label={lang === 'te' ? 'జాబితా ఫిల్టర్' : 'List filter'}
          className="grid grid-cols-3 sm:inline-flex items-center p-1 rounded-[16px] ios-segmented w-full sm:w-auto gap-1"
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
                te: `కొన్నవి (${stats.purchasedCount})`,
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
                className={`min-h-[44px] px-2.5 sm:px-3.5 rounded-[12px] text-xs font-semibold transition-all tabular-nums leading-tight ${
                  active
                    ? 'bg-white dark:bg-[#2C2C32] text-[#0E1525] dark:text-[#F6F8FC] shadow-[0_2px_8px_rgba(0,0,0,0.08)]'
                    : 'text-[#465066] dark:text-[#B4BDD0] hover:text-[#0E1525] dark:hover:text-white'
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
                className="min-h-[44px] px-3.5 rounded-full ios-btn-glass text-[#157A33] dark:text-[#5CE087] text-xs font-semibold inline-flex items-center gap-1.5 hover:border-[#16883B]/40 whitespace-nowrap"
              >
                <CheckCheck className="w-4 h-4" aria-hidden="true" />
                <span>{lang === 'te' ? 'అన్నీ కొన్నట్లు గుర్తించు' : 'Mark All Purchased'}</span>
              </button>
            )}

            {stats.purchasedCount > 0 && (
              <button
                type="button"
                onClick={onUnmarkAll}
                className="min-h-[44px] px-3.5 rounded-full ios-btn-glass text-[#0E1525] dark:text-[#F6F8FC] text-xs font-semibold inline-flex items-center gap-1.5 hover:border-[#16883B]/40 whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{lang === 'te' ? 'అన్‌మార్క్' : 'Unmark All'}</span>
              </button>
            )}

            {stats.purchasedCount > 0 && canDeleteItems && (
              <button
                type="button"
                onClick={() => setConfirmClearOpen(true)}
                className="min-h-[44px] px-3.5 rounded-full text-xs font-semibold text-[#B80F1E] dark:text-[#FF8A82] border border-[#FF3B30]/35 bg-[#FF3B30]/10 hover:bg-[#FF3B30]/18 whitespace-nowrap"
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
          className="ios-glass rounded-[22px] border border-[#FF3B30]/40 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <p
            id="confirm-delete-item-title"
            className="text-sm font-semibold text-[#0E1525] dark:text-[#F6F8FC] break-words"
          >
            {lang === 'te'
              ? `"${confirmDeleteItem.te || confirmDeleteItem.en}" ను జాబితా నుండి తొలగించాలా?`
              : `Delete "${confirmDeleteItem.en || confirmDeleteItem.te}" from your list?`}
          </p>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setConfirmDeleteItem(null)}
              className="min-h-[44px] px-4 rounded-full ios-btn-glass text-xs font-semibold text-[#0E1525] dark:text-[#F6F8FC]"
            >
              {lang === 'te' ? 'రద్దు' : 'Cancel'}
            </button>
            <button
              type="button"
              onClick={() => {
                onDeleteItem(confirmDeleteItem.id);
                setConfirmDeleteItem(null);
              }}
              className="min-h-[44px] px-4 rounded-full bg-[#FF3B30] hover:bg-[#D70015] text-white text-xs font-bold"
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
          className="ios-glass rounded-[22px] border border-[#FF3B30]/40 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <p id="confirm-clear-title" className="text-sm font-semibold text-[#B80F1E] dark:text-[#FF8A82] break-words">
            {lang === 'te'
              ? `కొనుగోలు చేసిన ${stats.purchasedCount} వస్తువులను జాబితా నుండి తొలగించాలా?`
              : `Remove all ${stats.purchasedCount} purchased items from this list?`}
          </p>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setConfirmClearOpen(false)}
              className="min-h-[44px] px-4 rounded-full ios-btn-glass text-xs font-semibold text-[#0E1525] dark:text-[#F6F8FC]"
            >
              {lang === 'te' ? 'రద్దు' : 'Cancel'}
            </button>
            <button
              type="button"
              onClick={() => {
                onClearPurchased();
                setConfirmClearOpen(false);
              }}
              className="min-h-[44px] px-4 rounded-full bg-[#FF3B30] hover:bg-[#D70015] text-white text-xs font-bold"
            >
              {lang === 'te' ? 'అవును, తొలగించు' : 'Yes, Clear Completed'}
            </button>
          </div>
        </div>
      )}

      {/* Checklist Sections: Separated Pending and Purchased */}
      {items.length === 0 ? (
        <div className="ios-glass rounded-[26px] py-12 px-6 text-center flex flex-col items-center gap-4">
          <div className="w-14 h-14 rounded-[18px] bg-[#16A34A]/14 dark:bg-[#28C75E]/22 text-[#157A33] dark:text-[#5CE087] flex items-center justify-center">
            <ShoppingBasket className="w-7 h-7" aria-hidden="true" />
          </div>
          <div className="max-w-md">
            <h3 className="text-lg font-bold text-[#0E1525] dark:text-[#F6F8FC]">
              {isLive
                ? lang === 'te'
                  ? 'ఈ షేర్ చేసిన జాబితాలో ప్రస్తుతం వస్తువులు లేవు'
                  : 'This shared family list currently has no items'
                : lang === 'te'
                ? `${monthTitle} జాబితా ఖాళీగా ఉంది`
                : `Your ${monthTitle} list is empty`}
            </h3>
            <p className="text-sm text-[#465066] dark:text-[#B4BDD0] mt-1 leading-relaxed">
              {isLive
                ? lang === 'te'
                  ? 'కుటుంబ సభ్యులు వస్తువులను జోడించినప్పుడు అవి ఇక్కడ లైవ్‌లో కనిపిస్తాయి.'
                  : 'Add grocery items below or browse categories—updates sync live with family members.'
                : lang === 'te'
                ? 'కేటగిరీల నుండి సరుకులు ఎంచుకోండి లేదా కొత్త వస్తువును జోడించండి.'
                : 'Browse categories on Home or add your own grocery items.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
            <button
              type="button"
              onClick={onBrowseCategories}
              className="min-h-[44px] px-5 rounded-full ios-btn-primary text-sm font-semibold transition-all"
            >
              {lang === 'te' ? 'కేటగిరీలు చూడండి' : 'Browse Categories'}
            </button>
            <button
              type="button"
              onClick={onOpenCustomModal}
              className="min-h-[44px] px-5 rounded-full ios-btn-glass text-[#157A33] dark:text-[#5CE087] text-sm font-semibold transition-all hover:border-[#16883B]/40"
            >
              {lang === 'te' ? '+ వస్తువు జోడించండి' : '+ Add Item'}
            </button>
          </div>
        </div>
      ) : filter === 'pending' ? (
        pendingItems.length === 0 ? (
          <div className="ios-glass rounded-[22px] py-10 px-6 text-center">
            <p className="text-sm font-semibold text-[#166A2D] dark:text-[#6EE792]">
              {lang === 'te'
                ? 'కొనవలసిన సరుకులు అన్నీ పూర్తయ్యాయి!'
                : 'All grocery items have been purchased!'}
            </p>
          </div>
        ) : (
          <div className="flex flex-col gap-2.5">
            {pendingItems.map((item) => (
              <GroceryItemRow
                key={item.id}
                item={item}
                lang={lang}
                isLive={isLive}
                canEditDetails={canEditDetails}
                canDeleteItems={canDeleteItems}
                onTogglePurchased={onTogglePurchased}
                onUpdateQty={onUpdateQty}
                onUpdatePrice={onUpdatePrice}
                onEditItem={onEditItem}
                onAskDelete={setConfirmDeleteItem}
              />
            ))}
          </div>
        )
      ) : filter === 'purchased' ? (
        purchasedItems.length === 0 ? (
          <div className="ios-glass rounded-[22px] py-10 px-6 text-center">
            <p className="text-sm font-medium text-[#465066] dark:text-[#B4BDD0]">
              {lang === 'te'
                ? 'ఇంకా ఏ వస్తువునూ కొనుగోలు చేసినట్లు గుర్తించలేదు.'
                : 'No purchased items yet.'}
            </p>
          </div>
        ) : (
          <div className="flex flex-col gap-2.5">
            {purchasedItems.map((item) => (
              <GroceryItemRow
                key={item.id}
                item={item}
                lang={lang}
                isLive={isLive}
                canEditDetails={canEditDetails}
                canDeleteItems={canDeleteItems}
                onTogglePurchased={onTogglePurchased}
                onUpdateQty={onUpdateQty}
                onUpdatePrice={onUpdatePrice}
                onEditItem={onEditItem}
                onAskDelete={setConfirmDeleteItem}
              />
            ))}
          </div>
        )
      ) : (
        <div className="flex flex-col gap-5">
          {pendingItems.length > 0 && (
            <section className="flex flex-col gap-2.5">
              <div className="flex items-center justify-between px-1">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#465066] dark:text-[#B4BDD0]">
                  {lang === 'te' ? 'కొనవలసినవి' : 'Pending'} ({pendingItems.length})
                </h3>
              </div>
              <div className="flex flex-col gap-2.5">
                {pendingItems.map((item) => (
                  <GroceryItemRow
                    key={item.id}
                    item={item}
                    lang={lang}
                    isLive={isLive}
                    canEditDetails={canEditDetails}
                    canDeleteItems={canDeleteItems}
                    onTogglePurchased={onTogglePurchased}
                    onUpdateQty={onUpdateQty}
                    onUpdatePrice={onUpdatePrice}
                    onEditItem={onEditItem}
                    onAskDelete={setConfirmDeleteItem}
                  />
                ))}
              </div>
            </section>
          )}

          {purchasedItems.length > 0 && (
            <section className="flex flex-col gap-2.5">
              <div className="flex items-center justify-between px-1">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#166A2D] dark:text-[#6EE792]">
                  {lang === 'te' ? 'కొనుగోలు చేసినవి' : 'Purchased'} ({purchasedItems.length})
                </h3>
              </div>
              <div className="flex flex-col gap-2.5">
                {purchasedItems.map((item) => (
                  <GroceryItemRow
                    key={item.id}
                    item={item}
                    lang={lang}
                    isLive={isLive}
                    canEditDetails={canEditDetails}
                    canDeleteItems={canDeleteItems}
                    onTogglePurchased={onTogglePurchased}
                    onUpdateQty={onUpdateQty}
                    onUpdatePrice={onUpdatePrice}
                    onEditItem={onEditItem}
                    onAskDelete={setConfirmDeleteItem}
                  />
                ))}
              </div>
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
            className="min-h-[44px] px-2.5 sm:px-3 rounded-full ios-btn-glass text-[#0E1525] dark:text-[#F6F8FC] text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 hover:border-[#16883B]/40 transition-all"
          >
            <Share2 className="w-4 h-4 text-[#157A33] dark:text-[#5CE087] shrink-0" aria-hidden="true" />
            <span>{lang === 'te' ? 'షేర్' : 'Share'}</span>
          </button>

          <button
            type="button"
            onClick={onQuickWhatsApp}
            className="min-h-[44px] px-2.5 sm:px-3 rounded-full ios-btn-primary text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 transition-all whitespace-nowrap"
          >
            <MessageCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>WhatsApp</span>
          </button>

          <button
            type="button"
            onClick={onQuickDownloadPdf}
            className="min-h-[44px] px-2.5 sm:px-3 rounded-full ios-btn-glass text-[#0E1525] dark:text-[#F6F8FC] text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 hover:border-[#FF3B30]/40 transition-all whitespace-nowrap"
          >
            <FileDown className="w-4 h-4 text-[#B80F1E] dark:text-[#FF8A82] shrink-0" aria-hidden="true" />
            <span>PDF</span>
          </button>
        </div>
      )}

      {/* Primary Floating Liquid Glass Add Item Button */}
      <button
        type="button"
        onClick={onOpenCustomModal}
        className="fixed bottom-[calc(5.85rem+env(safe-area-inset-bottom))] right-4 sm:right-8 z-30 min-h-[48px] px-5 rounded-full ios-btn-primary text-sm font-bold inline-flex items-center gap-2 transition-transform duration-150 active:scale-95"
      >
        <Plus className="w-4 h-4 stroke-[2.8]" aria-hidden="true" />
        <span>{lang === 'te' ? 'వస్తువు జోడించండి' : 'Add Item'}</span>
      </button>
    </div>
  );
}
