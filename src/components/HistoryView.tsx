import { useEffect, useMemo, useState } from 'react';
import { ArrowRight, Calendar, CheckCircle2, History as HistoryIcon, Plus, ShoppingBag } from 'lucide-react';
import { fetchAllUserCloudLists } from '../services/apiClient';
import { UserAccountProfile } from '../types/appSecurity';
import { GroceryItem, LanguageCode } from '../types/grocery';
import { appLogger } from '../utils/logger';
import {
  formatMonthLabel,
  listLocalMonthSummaries,
  saveMonthlyBudget,
  saveStoredItems,
} from '../utils/storage';

interface HistoryViewProps {
  lang: LanguageCode;
  user: UserAccountProfile | null;
  accountScopeId: string | null;
  onOpenMonthInList: (monthKey: string) => void;
  onReAddItem: (te: string, en: string, qty: string, price: number, category: string) => boolean;
  onGoToHome: () => void;
}

type HistorySection = 'lists' | 'purchased';

export function HistoryView({
  lang,
  user,
  accountScopeId,
  onOpenMonthInList,
  onReAddItem,
  onGoToHome,
}: HistoryViewProps) {
  const [section, setSection] = useState<HistorySection>('lists');
  const [cloudLists, setCloudLists] = useState<
    Record<string, { items: GroceryItem[]; monthlyBudget: number; updatedAt: string }>
  >({});
  const [loadingCloud, setLoadingCloud] = useState(false);

  useEffect(() => {
    if (!user) {
      setCloudLists({});
      return;
    }
    let cancelled = false;
    setLoadingCloud(true);
    void fetchAllUserCloudLists()
      .then((res) => {
        if (!cancelled) {
          setCloudLists(res.lists || {});
          Object.entries(res.lists || {}).forEach(([mk, rec]) => {
            if (Array.isArray(rec.items) && rec.items.length > 0) {
              saveStoredItems(mk, rec.items, user.id);
              saveMonthlyBudget(mk, rec.monthlyBudget, user.id);
            }
          });
        }
      })
      .catch((err) => {
        appLogger.warn('History', 'Cloud history fetch failed, using local summaries', {
          error: err,
        });
      })
      .finally(() => {
        if (!cancelled) setLoadingCloud(false);
      });

    return () => {
      cancelled = true;
    };
  }, [user]);

  const monthSummaries = useMemo(() => {
    const local = listLocalMonthSummaries(accountScopeId);
    const mergedMap = new Map<
      string,
      {
        monthKey: string;
        items: GroceryItem[];
        monthlyBudget: number;
        purchasedCount: number;
        totalEstimatedCost: number;
      }
    >();

    local.forEach((l) => mergedMap.set(l.monthKey, l));

    if (user) {
      Object.entries(cloudLists).forEach(([mk, rec]) => {
        const items = rec.items || [];
        if (items.length === 0 && !mergedMap.has(mk)) return;
        mergedMap.set(mk, {
          monthKey: mk,
          items,
          monthlyBudget: rec.monthlyBudget ?? 5000,
          purchasedCount: items.filter((i) => i.purchased).length,
          totalEstimatedCost: items.reduce((sum, i) => sum + (Number(i.price) || 0), 0),
        });
      });
    }

    return Array.from(mergedMap.values()).sort((a, b) => b.monthKey.localeCompare(a.monthKey));
  }, [accountScopeId, cloudLists, user]);

  const purchasedHistoryMonths = useMemo(
    () =>
      monthSummaries
        .map((m) => ({
          ...m,
          purchasedItems: m.items.filter((i) => i.purchased),
        }))
        .filter((m) => m.purchasedItems.length > 0),
    [monthSummaries]
  );

  return (
    <div className="flex flex-col gap-3.5 sm:gap-4">
      {/* Header & iOS Segmented Control */}
      <section className="ios-glass rounded-[24px] p-4 sm:p-5 flex flex-col gap-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="w-10 h-10 rounded-[12px] bg-[#16A34A]/14 dark:bg-[#28C75E]/22 text-[#157A33] dark:text-[#5CE087] inline-flex items-center justify-center shrink-0">
              <HistoryIcon className="w-5 h-5" aria-hidden="true" />
            </span>
            <div>
              <h2 className="text-base sm:text-lg font-bold text-[#0E1525] dark:text-[#F6F8FC]">
                {lang === 'te' ? 'చరిత్ర' : 'History'}
              </h2>
              <p className="text-xs text-[#465066] dark:text-[#B4BDD0]">
                {lang === 'te'
                  ? 'మీ నెలవారీ జాబితాలు & కొనుగోలు చేసిన వస్తువులు'
                  : 'Saved monthly lists & purchased items'}
              </p>
            </div>
          </div>
        </div>

        <div
          role="tablist"
          aria-label={lang === 'te' ? 'చరిత్ర విభాగాలు' : 'History sections'}
          className="grid grid-cols-2 gap-1 p-1 rounded-[14px] ios-segmented"
        >
          <button
            type="button"
            role="tab"
            aria-selected={section === 'lists'}
            onClick={() => setSection('lists')}
            className={`min-h-[44px] px-3 rounded-[10px] text-xs font-semibold transition-all ${
              section === 'lists'
                ? 'bg-white dark:bg-[#2C2C32] text-[#0E1525] dark:text-[#F6F8FC] shadow-[0_2px_8px_rgba(0,0,0,0.08)]'
                : 'text-[#465066] dark:text-[#B4BDD0]'
            }`}
          >
            {lang === 'te' ? 'నెలవారీ జాబితాలు' : 'Monthly Lists'}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={section === 'purchased'}
            onClick={() => setSection('purchased')}
            className={`min-h-[44px] px-3 rounded-[10px] text-xs font-semibold transition-all ${
              section === 'purchased'
                ? 'bg-white dark:bg-[#2C2C32] text-[#0E1525] dark:text-[#F6F8FC] shadow-[0_2px_8px_rgba(0,0,0,0.08)]'
                : 'text-[#465066] dark:text-[#B4BDD0]'
            }`}
          >
            {lang === 'te' ? 'కొనుగోలు చేసినవి' : 'Purchased Items'}
          </button>
        </div>
      </section>

      {/* Loading Skeleton */}
      {loadingCloud && monthSummaries.length === 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3" aria-busy="true">
          {[1, 2].map((n) => (
            <div
              key={n}
              className="ios-glass rounded-[22px] p-4 flex flex-col gap-3 animate-pulse"
            >
              <div className="h-4 w-1/2 rounded bg-black/10 dark:bg-white/10" />
              <div className="h-3 w-3/4 rounded bg-black/10 dark:bg-white/10" />
              <div className="h-9 w-28 rounded-full bg-black/10 dark:bg-white/10" />
            </div>
          ))}
        </div>
      )}

      {/* Monthly Lists Section */}
      {section === 'lists' && !loadingCloud && monthSummaries.length === 0 ? (
        <div className="ios-glass rounded-[26px] py-12 px-6 text-center flex flex-col items-center gap-4">
          <span className="w-14 h-14 rounded-[18px] bg-[#16A34A]/14 dark:bg-[#28C75E]/22 text-[#157A33] dark:text-[#5CE087] inline-flex items-center justify-center">
            <Calendar className="w-7 h-7" aria-hidden="true" />
          </span>
          <div className="max-w-sm">
            <h3 className="text-base sm:text-lg font-bold text-[#0E1525] dark:text-[#F6F8FC]">
              {lang === 'te' ? 'ఇంకా జాబితా చరిత్ర లేదు' : 'No saved grocery lists yet'}
            </h3>
            <p className="text-xs sm:text-sm text-[#465066] dark:text-[#B4BDD0] mt-1">
              {lang === 'te'
                ? 'హోమ్ నుండి సరుకులు జోడించినప్పుడు మీ నెలవారీ జాబితాలు ఇక్కడ కనిపిస్తాయి.'
                : 'Once you add items to a monthly list, your past and current lists appear here.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onGoToHome}
            className="min-h-[44px] px-5 rounded-full ios-btn-primary text-sm font-semibold"
          >
            {lang === 'te' ? 'హోమ్‌కు వెళ్ళండి' : 'Go to Home'}
          </button>
        </div>
      ) : section === 'lists' ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {monthSummaries.map((m) => {
            const pct =
              m.items.length > 0 ? Math.round((m.purchasedCount / m.items.length) * 100) : 0;
            return (
              <div
                key={m.monthKey}
                className="ios-glass rounded-[22px] p-4 flex flex-col gap-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-base font-bold text-[#0E1525] dark:text-[#F6F8FC]">
                      {formatMonthLabel(m.monthKey, lang)}
                    </h3>
                    <p className="text-xs text-[#465066] dark:text-[#B4BDD0] mt-0.5 tabular-nums">
                      {lang === 'te'
                        ? `${m.purchasedCount} / ${m.items.length} కొనుగోలు చేసినవి`
                        : `${m.purchasedCount} of ${m.items.length} purchased`}
                    </p>
                  </div>
                  <span className="font-mono tabular-nums text-sm font-bold text-[#157A33] dark:text-[#5CE087]">
                    ₹{m.totalEstimatedCost.toLocaleString('en-IN')}
                  </span>
                </div>

                <div className="h-2 w-full rounded-full bg-black/[0.06] dark:bg-white/[0.1] overflow-hidden">
                  <div
                    className="h-full rounded-full bg-[#34C759] dark:bg-[#30D158]"
                    style={{ width: `${pct}%` }}
                  />
                </div>

                <button
                  type="button"
                  onClick={() => onOpenMonthInList(m.monthKey)}
                  className="min-h-[44px] px-4 rounded-full ios-btn-glass text-[#157A33] dark:text-[#5CE087] text-xs font-semibold inline-flex items-center justify-center gap-1.5 self-start hover:border-[#16883B]/40"
                >
                  <span>{lang === 'te' ? 'నా సరుకుల జాబితాలో తెరువు' : 'Open in My List'}</span>
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            );
          })}
        </div>
      ) : null}

      {/* Purchased Items History Section */}
      {section === 'purchased' && !loadingCloud && purchasedHistoryMonths.length === 0 ? (
        <div className="ios-glass rounded-[26px] py-12 px-6 text-center flex flex-col items-center gap-3">
          <span className="w-14 h-14 rounded-[18px] bg-[#34C759]/16 dark:bg-[#30D158]/22 text-[#166A2D] dark:text-[#6EE792] inline-flex items-center justify-center">
            <ShoppingBag className="w-7 h-7" aria-hidden="true" />
          </span>
          <div className="max-w-sm">
            <h3 className="text-base font-bold text-[#0E1525] dark:text-[#F6F8FC]">
              {lang === 'te' ? 'కొనుగోలు చరిత్ర ఇంకా ఖాళీగా ఉంది' : 'No purchased items yet'}
            </h3>
            <p className="text-xs sm:text-sm text-[#465066] dark:text-[#B4BDD0] mt-1">
              {lang === 'te'
                ? 'మీరు జాబితాలో కొనుగోలు చేసిన వస్తువులు ఇక్కడ భద్రపరచబడతాయి.'
                : 'Items you mark as purchased will appear here for quick re-ordering.'}
            </p>
          </div>
        </div>
      ) : section === 'purchased' ? (
        <div className="flex flex-col gap-3">
          {purchasedHistoryMonths.map((m) => (
            <div
              key={`hist-${m.monthKey}`}
              className="ios-glass rounded-[22px] p-4 flex flex-col gap-3"
            >
              <div className="flex items-center justify-between border-b border-black/[0.06] dark:border-white/[0.08] pb-2.5">
                <span className="text-sm font-bold text-[#157A33] dark:text-[#5CE087]">
                  {formatMonthLabel(m.monthKey, lang)}
                </span>
                <span className="text-xs font-semibold text-[#465066] dark:text-[#B4BDD0] inline-flex items-center gap-1 tabular-nums">
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#166A2D] dark:text-[#6EE792]" />
                  {m.purchasedItems.length}{' '}
                  {lang === 'te' ? 'కొనుగోలు చేసినవి' : 'Purchased'}
                </span>
              </div>

              <ul className="divide-y divide-black/[0.06] dark:divide-white/[0.08]">
                {m.purchasedItems.map((item) => (
                  <li
                    key={item.id}
                    className="py-2.5 flex items-center justify-between gap-3 text-xs sm:text-sm"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold text-[#0E1525] dark:text-[#F6F8FC] break-words leading-snug">
                        {lang === 'te' ? item.te || item.en : item.en || item.te}
                      </p>
                      <p className="text-xs text-[#465066] dark:text-[#B4BDD0] tabular-nums break-words mt-0.5">
                        {item.qty}
                        {item.price > 0 ? ` · ₹${item.price.toLocaleString('en-IN')}` : ''}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        onReAddItem(item.te, item.en, item.qty, item.price || 0, item.cat)
                      }
                      className="min-h-[44px] px-3.5 rounded-full ios-btn-glass text-[#157A33] dark:text-[#5CE087] text-xs font-semibold inline-flex items-center gap-1 shrink-0 hover:border-[#16883B]/40"
                    >
                      <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{lang === 'te' ? 'మళ్లీ జోడించు' : 'Re-add'}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}
