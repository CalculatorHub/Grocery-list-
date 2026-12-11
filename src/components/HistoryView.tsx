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
    <div className="flex flex-col gap-5">
      {/* Header & Section Toggle */}
      <section className="rounded-2xl bg-white dark:bg-[#1D2922] border border-[#E5EAE6] dark:border-[#344239] p-4 sm:p-5 flex flex-col gap-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="w-10 h-10 rounded-xl bg-[#E8F5EC] dark:bg-[#121A16] text-[#16834A] dark:text-[#42B875] inline-flex items-center justify-center shrink-0">
              <HistoryIcon className="w-5 h-5" aria-hidden="true" />
            </span>
            <div>
              <h2 className="text-base sm:text-lg font-bold text-[#202B24] dark:text-[#F4F7F4]">
                {lang === 'te' ? 'చరిత్ర' : 'History'}
              </h2>
              <p className="text-xs text-[#5E6B63] dark:text-[#AAB7AE]">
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
          className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[#F7F9F7] dark:bg-[#121A16] border border-[#E5EAE6] dark:border-[#344239]"
        >
          <button
            type="button"
            role="tab"
            aria-selected={section === 'lists'}
            onClick={() => setSection('lists')}
            className={`min-h-[44px] px-3 rounded-lg text-xs font-semibold transition-colors ${
              section === 'lists'
                ? 'bg-white dark:bg-[#1D2922] text-[#16834A] dark:text-[#42B875] border border-[#E5EAE6] dark:border-[#344239]'
                : 'text-[#5E6B63] dark:text-[#AAB7AE]'
            }`}
          >
            {lang === 'te' ? 'నెలవారీ జాబితాలు' : 'Monthly Lists'}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={section === 'purchased'}
            onClick={() => setSection('purchased')}
            className={`min-h-[44px] px-3 rounded-lg text-xs font-semibold transition-colors ${
              section === 'purchased'
                ? 'bg-white dark:bg-[#1D2922] text-[#16834A] dark:text-[#42B875] border border-[#E5EAE6] dark:border-[#344239]'
                : 'text-[#5E6B63] dark:text-[#AAB7AE]'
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
              className="rounded-2xl bg-white dark:bg-[#1D2922] border border-[#E5EAE6] dark:border-[#344239] p-4 flex flex-col gap-3 animate-pulse"
            >
              <div className="h-4 w-1/2 rounded bg-[#E8F5EC] dark:bg-[#121A16]" />
              <div className="h-3 w-3/4 rounded bg-[#E8F5EC] dark:bg-[#121A16]" />
              <div className="h-9 w-28 rounded-xl bg-[#E8F5EC] dark:bg-[#121A16]" />
            </div>
          ))}
        </div>
      )}

      {/* Monthly Lists Section */}
      {section === 'lists' && !loadingCloud && monthSummaries.length === 0 ? (
        <div className="rounded-2xl bg-white dark:bg-[#1D2922] border border-[#E5EAE6] dark:border-[#344239] py-12 px-6 text-center flex flex-col items-center gap-4">
          <span className="w-14 h-14 rounded-2xl bg-[#E8F5EC] dark:bg-[#121A16] text-[#16834A] dark:text-[#42B875] inline-flex items-center justify-center">
            <Calendar className="w-7 h-7" aria-hidden="true" />
          </span>
          <div className="max-w-sm">
            <h3 className="text-base sm:text-lg font-bold text-[#202B24] dark:text-[#F4F7F4]">
              {lang === 'te' ? 'ఇంకా జాబితా చరిత్ర లేదు' : 'No saved grocery lists yet'}
            </h3>
            <p className="text-xs sm:text-sm text-[#5E6B63] dark:text-[#AAB7AE] mt-1">
              {lang === 'te'
                ? 'హోమ్ నుండి సరుకులు జోడించినప్పుడు మీ నెలవారీ జాబితాలు ఇక్కడ కనిపిస్తాయి.'
                : 'Once you add items to a monthly list, your past and current lists appear here.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onGoToHome}
            className="min-h-[42px] px-5 rounded-xl bg-[#16834A] hover:bg-[#105C37] text-white dark:bg-[#42B875] dark:text-[#0C1B12] text-sm font-semibold"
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
                className="rounded-2xl bg-white dark:bg-[#1D2922] border border-[#E5EAE6] dark:border-[#344239] p-4 flex flex-col gap-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-base font-bold text-[#202B24] dark:text-[#F4F7F4]">
                      {formatMonthLabel(m.monthKey, lang)}
                    </h3>
                    <p className="text-xs text-[#5E6B63] dark:text-[#AAB7AE] mt-0.5 tabular-nums">
                      {lang === 'te'
                        ? `${m.purchasedCount} / ${m.items.length} కొనుగోలు చేసినవి`
                        : `${m.purchasedCount} of ${m.items.length} purchased`}
                    </p>
                  </div>
                  <span className="font-mono tabular-nums text-sm font-bold text-[#16834A] dark:text-[#42B875]">
                    ₹{m.totalEstimatedCost.toLocaleString('en-IN')}
                  </span>
                </div>

                <div className="h-2 w-full rounded-full bg-[#E8F5EC] dark:bg-[#121A16] overflow-hidden">
                  <div
                    className="h-full rounded-full bg-[#219653] dark:bg-[#42B875]"
                    style={{ width: `${pct}%` }}
                  />
                </div>

                <button
                  type="button"
                  onClick={() => onOpenMonthInList(m.monthKey)}
                  className="min-h-[44px] px-4 rounded-xl bg-[#E8F5EC] hover:bg-[#d8eedf] dark:bg-[#121A16] dark:hover:bg-[#24342B] text-[#105C37] dark:text-[#42B875] text-xs font-semibold inline-flex items-center justify-center gap-1.5 self-start"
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
        <div className="rounded-2xl bg-white dark:bg-[#1D2922] border border-[#E5EAE6] dark:border-[#344239] py-12 px-6 text-center flex flex-col items-center gap-3">
          <span className="w-14 h-14 rounded-2xl bg-[#E8F5EC] dark:bg-[#121A16] text-[#219653] dark:text-[#42B875] inline-flex items-center justify-center">
            <ShoppingBag className="w-7 h-7" aria-hidden="true" />
          </span>
          <div className="max-w-sm">
            <h3 className="text-base font-bold text-[#202B24] dark:text-[#F4F7F4]">
              {lang === 'te' ? 'కొనుగోలు చరిత్ర ఇంకా ఖాళీగా ఉంది' : 'No purchased items yet'}
            </h3>
            <p className="text-xs sm:text-sm text-[#5E6B63] dark:text-[#AAB7AE] mt-1">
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
              className="rounded-2xl bg-white dark:bg-[#1D2922] border border-[#E5EAE6] dark:border-[#344239] p-4 flex flex-col gap-3"
            >
              <div className="flex items-center justify-between border-b border-[#E5EAE6] dark:border-[#344239] pb-2.5">
                <span className="text-sm font-bold text-[#16834A] dark:text-[#42B875]">
                  {formatMonthLabel(m.monthKey, lang)}
                </span>
                <span className="text-xs font-semibold text-[#5E6B63] dark:text-[#AAB7AE] inline-flex items-center gap-1 tabular-nums">
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#219653] dark:text-[#42B875]" />
                  {m.purchasedItems.length}{' '}
                  {lang === 'te' ? 'కొనుగోలు చేసినవి' : 'Purchased'}
                </span>
              </div>

              <ul className="divide-y divide-[#E5EAE6] dark:divide-[#344239]">
                {m.purchasedItems.map((item) => (
                  <li
                    key={item.id}
                    className="py-2.5 flex items-center justify-between gap-3 text-xs sm:text-sm"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold text-[#202B24] dark:text-[#F4F7F4] break-words leading-snug">
                        {lang === 'te' ? item.te || item.en : item.en || item.te}
                      </p>
                      <p className="text-xs text-[#5E6B63] dark:text-[#AAB7AE] tabular-nums break-words mt-0.5">
                        {item.qty}
                        {item.price > 0 ? ` · ₹${item.price.toLocaleString('en-IN')}` : ''}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        onReAddItem(item.te, item.en, item.qty, item.price || 0, item.cat)
                      }
                      className="min-h-[44px] px-3.5 rounded-xl bg-[#E8F5EC] hover:bg-[#d8eedf] dark:bg-[#121A16] dark:hover:bg-[#24342B] text-[#105C37] dark:text-[#42B875] text-xs font-semibold inline-flex items-center gap-1 shrink-0"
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
