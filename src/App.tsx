import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, User } from 'firebase/auth';
import { useRegisterSW } from 'virtual:pwa-register/react';
import {
  Home,
  Languages,
  ListChecks,
  Moon,
  Plus,
  Search,
  ShieldCheck,
  Sun,
  WifiOff,
} from 'lucide-react';
import { CustomItemModal } from './components/CustomItemModal';
import { HomeView } from './components/HomeView';
import { MyListView } from './components/MyListView';
import { PrintableSheet } from './components/PrintableSheet';
import { SecurityAccountModal } from './components/SecurityAccountModal';
import { ShareListModal } from './components/ShareListModal';
import { ShoppingModeView } from './components/ShoppingModeView';
import { UpdateSystemModal } from './components/UpdateSystemModal';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import { auth, googleProvider } from './firebase';
import {
  checkApplicationVersion,
  fetchCurrentSession,
  fetchUserCloudList,
  logoutCurrentSession,
  registerInactivityHandler,
  reportDeviceVersion,
  saveUserCloudList,
  sendSessionHeartbeat,
} from './services/apiClient';
import {
  dispatchAppNotification,
  getLocalNotificationPrefs,
  hasAlreadyNotified,
  markEventNotified,
  saveLocalNotificationPrefs,
} from './services/pushNotifications';
import {
  CLIENT_APP_VERSION,
  NotificationPrefs,
  SecurityUser,
  VersionCheckResult,
} from './types/appSecurity';
import {
  addSharedItem,
  createInviteToken,
  createLiveSharedList,
  deleteSharedItem,
  joinSharedListByInvite,
  loadUserSharedLists,
  removeSharedMember,
  subscribeToSharedList,
  subscribeToSharedMembers,
  updateSharedItemFields,
  updateSharedListSettings,
} from './services/familySync';
import {
  ActiveTab,
  GroceryItem,
  LanguageCode,
  SharedListDoc,
  SharedListMemberDoc,
} from './types/grocery';
import { generateGroceryPdf, triggerBlobDownload } from './utils/pdfExport';
import { buildWhatsAppShareUrl, formatShareableGroceryText } from './utils/shareFormatters';
import {
  createUniqueId,
  formatMonthLabel,
  getCurrentMonthKey,
  getDarkModePreference,
  getLanguagePreference,
  getMonthlyBudget,
  getStoredItems,
  saveDarkModePreference,
  saveLanguagePreference,
  saveMonthlyBudget,
  saveStoredItems,
  shiftMonthKey,
} from './utils/storage';

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('home');
  const [selectedCategoryId, setSelectedCategoryId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [monthKey, setMonthKey] = useState<string>(() => getCurrentMonthKey());
  const [monthlyBudget, setMonthlyBudget] = useState<number>(() =>
    getMonthlyBudget(getCurrentMonthKey())
  );
  const [lang, setLang] = useState<LanguageCode>(() => getLanguagePreference());
  const [isDark, setIsDark] = useState<boolean>(() => getDarkModePreference());
  const [localItems, setLocalItems] = useState<GroceryItem[]>([]);
  const [isCustomModalOpen, setIsCustomModalOpen] = useState<boolean>(false);
  const [isShareModalOpen, setIsShareModalOpen] = useState<boolean>(false);
  const [isSecurityModalOpen, setIsSecurityModalOpen] = useState<boolean>(false);
  const [isShoppingMode, setIsShoppingMode] = useState<boolean>(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // PWA Service Worker, Version Check & Push Notification state
  const [versionInfo, setVersionInfo] = useState<VersionCheckResult | null>(null);
  const [dismissedUpdateVersion, setDismissedUpdateVersion] = useState<string | null>(null);
  const [isUpdatingApp, setIsUpdatingApp] = useState<boolean>(false);
  const [notificationPrefs, setNotificationPrefs] = useState<NotificationPrefs>(() =>
    getLocalNotificationPrefs()
  );

  // Backend Security Account & Inactivity state
  const [securityUser, setSecurityUser] = useState<SecurityUser | null>(null);
  const [activeDevicesCount, setActiveDevicesCount] = useState<number>(1);
  const lastActivityRef = useRef<number>(Date.now());
  const lastHeartbeatRef = useRef<number>(0);

  const {
    needRefresh: [swNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegistered(registration) {
      if (registration) {
        setInterval(() => {
          void registration.update();
        }, 60 * 60 * 1000);
      }
    },
  });

  // Firebase Auth & Live Family Sync state
  const [authReady, setAuthReady] = useState<boolean>(false);
  const [user, setUser] = useState<User | null>(null);
  const [savedLiveLists, setSavedLiveLists] = useState<
    Array<{ listId: string; title: string; role: 'owner' | 'editor' }>
  >([]);
  const [activeSharedListId, setActiveSharedListId] = useState<string | null>(null);
  const [activeSharedList, setActiveSharedList] = useState<SharedListDoc | null>(null);
  const [liveItems, setLiveItems] = useState<GroceryItem[]>([]);
  const [sharedMembers, setSharedMembers] = useState<SharedListMemberDoc[]>([]);
  const [pendingInvite, setPendingInvite] = useState<{ listId: string; code: string } | null>(
    () => {
      try {
        const params = new URLSearchParams(window.location.search);
        const listId = params.get('shareList');
        const code = params.get('code');
        if (listId && code) return { listId, code };
      } catch {
        // ignore URL parse error
      }
      return null;
    }
  );
  const [isBusySync, setIsBusySync] = useState<boolean>(false);

  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = useCallback((message: string) => {
    setToastMessage(message);
    if (toastTimerRef.current) {
      clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = setTimeout(() => {
      setToastMessage(null);
    }, 2600);
  }, []);

  useEffect(() => {
    document.documentElement.lang = lang === 'te' ? 'te' : 'en';
    saveLanguagePreference(lang);
  }, [lang]);

  useEffect(() => {
    if (isDark) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
    saveDarkModePreference(isDark);
  }, [isDark]);

  // Load local items & budget whenever monthKey changes
  useEffect(() => {
    const result = getStoredItems(monthKey);
    setLocalItems(result.items);
    setMonthlyBudget(getMonthlyBudget(monthKey));
    if (result.error) {
      showToast('లిస్ట్ లోడ్ చేయలేకపోయాము. / Unable to load list.');
    }
  }, [monthKey, showToast]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) {
        clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const handleCheckUpdatesNow = useCallback(async () => {
    try {
      const info = await checkApplicationVersion(CLIENT_APP_VERSION);
      setVersionInfo(info);

      // Dispatch push notifications for new version / mandatory / announcements
      if (info.isMandatory) {
        const key = `mandatory:${info.latestVersion}`;
        if (!hasAlreadyNotified(key)) {
          markEventNotified(key);
          void dispatchAppNotification(
            `Security Update Required (v${info.latestVersion})`,
            info.mandatoryReason || 'Please update Mana Grocery immediately.'
          );
        }
      } else if (info.updateAvailable && notificationPrefs.updates) {
        const key = `optional:${info.latestVersion}`;
        if (!hasAlreadyNotified(key)) {
          markEventNotified(key);
          void dispatchAppNotification(
            `New Mana Grocery Update (v${info.latestVersion})`,
            info.releaseNotesEn || 'Tap to update for new features and security fixes.'
          );
        }
      }

      if (info.announcementTitle && info.announcementBody && notificationPrefs.announcements) {
        const key = `announce:${info.announcementTitle}:${info.publishedAt}`;
        if (!hasAlreadyNotified(key)) {
          markEventNotified(key);
          void dispatchAppNotification(info.announcementTitle, info.announcementBody);
        }
      }
    } catch {
      // Offline or unreachable; handled gracefully
    }
  }, [notificationPrefs.announcements, notificationPrefs.updates]);

  const isOnline = useOnlineStatus(() => {
    void handleCheckUpdatesNow();
  });

  // Startup: report anonymous device version, check successful update, check server version & session
  useEffect(() => {
    try {
      let deviceId = localStorage.getItem('manaGrocery_device_id');
      if (!deviceId) {
        deviceId = createUniqueId();
        localStorage.setItem('manaGrocery_device_id', deviceId);
      }
      const isStandalone =
        window.matchMedia('(display-mode: standalone)').matches ||
        (window.navigator as unknown as { standalone?: boolean }).standalone === true;
      const platform = isStandalone ? 'pwa-standalone' : 'web';
      void reportDeviceVersion(deviceId, CLIENT_APP_VERSION, platform).catch(() => {});

      const prevVer = localStorage.getItem('manaGrocery_last_version');
      if (prevVer && prevVer !== CLIENT_APP_VERSION) {
        showToast(
          lang === 'te'
            ? `యాప్ v${CLIENT_APP_VERSION} కి విజయవంతంగా అప్‌డేట్ అయింది!`
            : `Mana Grocery updated to v${CLIENT_APP_VERSION}!`
        );
        void dispatchAppNotification(
          'Application Updated Successfully',
          `Mana Grocery is now running v${CLIENT_APP_VERSION}. Your saved grocery lists are intact.`
        );
      }
      localStorage.setItem('manaGrocery_last_version', CLIENT_APP_VERSION);
    } catch {
      // ignore storage errors
    }

    void handleCheckUpdatesNow();
    void fetchCurrentSession()
      .then((res) => {
        setSecurityUser(res.user);
        setActiveDevicesCount(res.activeDevicesCount);
        setNotificationPrefs(res.user.notificationPrefs);
        saveLocalNotificationPrefs(res.user.notificationPrefs);
      })
      .catch(() => {
        // Not logged in
      });
  }, [handleCheckUpdatesNow, lang, showToast]);

  // Register inactivity logout callback & monitor activity while signed into Security Account
  useEffect(() => {
    registerInactivityHandler((reason) => {
      setSecurityUser(null);
      showToast(reason);
    });
  }, [showToast]);

  useEffect(() => {
    if (!securityUser) return;

    const markActive = () => {
      const now = Date.now();
      lastActivityRef.current = now;
      if (now - lastHeartbeatRef.current > 120_000) {
        lastHeartbeatRef.current = now;
        void sendSessionHeartbeat().catch(() => {});
      }
    };

    const events = ['pointerdown', 'keydown', 'touchstart', 'scroll'] as const;
    events.forEach((ev) => window.addEventListener(ev, markActive, { passive: true }));

    const timer = setInterval(() => {
      const limitMs = Math.max(1, securityUser.inactivityTimeoutMinutes) * 60 * 1000;
      if (Date.now() - lastActivityRef.current >= limitMs) {
        void logoutCurrentSession().finally(() => {
          setSecurityUser(null);
          showToast(
            lang === 'te'
              ? 'నిష్క్రియ సమయం ముగిసినందున ఆటోమేటిక్ లాగ్ అవుట్ అయ్యారు.'
              : 'Automatically logged out due to inactivity.'
          );
        });
      }
    }, 15_000);

    return () => {
      events.forEach((ev) => window.removeEventListener(ev, markActive));
      clearInterval(timer);
    };
  }, [lang, securityUser, showToast]);

  // Protected cloud list merge/restore on login or month change (preserves all local lists)
  useEffect(() => {
    if (!securityUser || activeSharedList) return;
    let cancelled = false;

    void fetchUserCloudList(monthKey)
      .then(({ record }) => {
        if (cancelled || !record) return;
        const currentLocal = getStoredItems(monthKey).items;
        if (currentLocal.length === 0 && record.items.length > 0) {
          saveStoredItems(monthKey, record.items);
          saveMonthlyBudget(monthKey, record.monthlyBudget);
          setLocalItems(record.items);
          setMonthlyBudget(record.monthlyBudget);
        }
      })
      .catch(() => {
        // Ignore offline error
      });

    return () => {
      cancelled = true;
    };
  }, [activeSharedList, monthKey, securityUser]);

  const handleUpdateNow = useCallback(async () => {
    setIsUpdatingApp(true);
    try {
      if (swNeedRefresh) {
        await updateServiceWorker(true);
      } else if ('serviceWorker' in navigator) {
        const reg = await navigator.serviceWorker.getRegistration();
        await reg?.update();
      }
      await handleCheckUpdatesNow();
      window.location.reload();
    } catch {
      window.location.reload();
    } finally {
      setIsUpdatingApp(false);
    }
  }, [handleCheckUpdatesNow, swNeedRefresh, updateServiceWorker]);

  // Auth listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setAuthReady(true);
      if (!currentUser) {
        setSavedLiveLists([]);
        setActiveSharedListId(null);
        setActiveSharedList(null);
        setLiveItems([]);
        setSharedMembers([]);
      }
    });
    return unsub;
  }, []);

  // Load user's saved live lists after sign-in + handle pending URL invite
  useEffect(() => {
    if (!authReady || !user) return;
    let cancelled = false;

    const init = async () => {
      try {
        if (pendingInvite) {
          setIsBusySync(true);
          const joined = await joinSharedListByInvite(
            pendingInvite.listId,
            pendingInvite.code
          );
          if (!cancelled) {
            setActiveSharedListId(pendingInvite.listId);
            setActiveTab('list');
            setPendingInvite(null);
            window.history.replaceState({}, '', window.location.pathname);
            showToast(`Joined family checklist: ${joined.title}`);
          }
        }
        const lists = await loadUserSharedLists(user.uid);
        if (!cancelled) {
          setSavedLiveLists(lists);
        }
      } catch (error) {
        console.error('Live sync init error:', error);
        if (!cancelled) {
          showToast('Invite link invalid, expired, or access denied.');
          setPendingInvite(null);
        }
      } finally {
        if (!cancelled) setIsBusySync(false);
      }
    };

    void init();
    return () => {
      cancelled = true;
    };
  }, [authReady, user, pendingInvite, showToast]);

  // Subscribe to active live shared list
  useEffect(() => {
    if (!authReady || !user || !activeSharedListId) {
      setActiveSharedList(null);
      setLiveItems([]);
      setSharedMembers([]);
      return;
    }

    const unsubListAndItems = subscribeToSharedList(
      activeSharedListId,
      (listDoc) => {
        setActiveSharedList(listDoc);
        if (!listDoc) {
          showToast('Shared list is unavailable or deleted.');
          setActiveSharedListId(null);
        }
      },
      (items) => {
        setLiveItems(items);
      },
      () => {
        showToast('Access revoked or invite link expired.');
        setActiveSharedListId(null);
      }
    );

    return unsubListAndItems;
  }, [authReady, user, activeSharedListId, showToast]);

  // Subscribe to members list only if current user is owner
  useEffect(() => {
    if (!authReady || !user || !activeSharedList || activeSharedList.ownerId !== user.uid) {
      setSharedMembers([]);
      return;
    }
    return subscribeToSharedMembers(activeSharedList.id, setSharedMembers);
  }, [authReady, user, activeSharedList]);

  // Effective active items & budget (Live Family List OR Local Monthly List)
  const items = activeSharedList ? liveItems : localItems;
  const effectiveBudget = activeSharedList ? activeSharedList.monthlyBudget : monthlyBudget;
  const effectiveMonthKey = activeSharedList ? activeSharedList.monthKey || monthKey : monthKey;

  const persistLocalItems = useCallback(
    (nextItems: GroceryItem[]): boolean => {
      const ok = saveStoredItems(monthKey, nextItems);
      if (!ok) {
        showToast('సేవ్ చేయలేకపోయాము! / Unable to save. Check storage.');
        return false;
      }
      setLocalItems(nextItems);
      if (securityUser) {
        void saveUserCloudList(monthKey, nextItems, monthlyBudget).catch(() => {});
      }
      return true;
    },
    [monthKey, monthlyBudget, securityUser, showToast]
  );

  const handleUpdateBudget = useCallback(
    (nextBudget: number) => {
      if (activeSharedList) {
        if (user && activeSharedList.ownerId === user.uid) {
          void updateSharedListSettings(activeSharedList.id, { monthlyBudget: nextBudget });
        }
        return;
      }
      setMonthlyBudget(nextBudget);
      saveMonthlyBudget(monthKey, nextBudget);
      if (securityUser) {
        void saveUserCloudList(monthKey, localItems, nextBudget).catch(() => {});
      }
    },
    [activeSharedList, localItems, monthKey, securityUser, user]
  );

  const handleAddOrUpdateItem = useCallback(
    (te: string, en: string, qty: string, price: number, category: string): boolean => {
      if (activeSharedList && user) {
        const existing = liveItems.find(
          (i) =>
            i.en &&
            i.en.toLocaleLowerCase() === en.toLocaleLowerCase() &&
            i.cat === category &&
            !i.purchased
        );
        if (existing) {
          void updateSharedItemFields(activeSharedList.id, existing.id, {
            qty,
            price: Number(price) || existing.price || 0,
          });
          showToast(
            lang === 'te' ? `${te} పరిమాణం నవీకరించబడింది!` : `${en} quantity updated!`
          );
          return true;
        }
        void addSharedItem(activeSharedList.id, {
          te,
          en,
          qty,
          price: Number(price) || 0,
          purchased: false,
          cat: category,
        });
        showToast(
          lang === 'te' ? `${te} (${qty}) లిస్ట్‌లో చేర్చబడింది!` : `${en} (${qty}) added to list!`
        );
        return true;
      }

      const current = getStoredItems(monthKey).items;
      const existingIndex = current.findIndex(
        (item) =>
          item.en &&
          item.en.toLocaleLowerCase() === en.toLocaleLowerCase() &&
          item.cat === category &&
          !item.purchased
      );

      if (existingIndex !== -1) {
        const existing = current[existingIndex];
        const nextItems = [...current];
        nextItems[existingIndex] = {
          ...existing,
          qty,
          price: Number(price) || existing.price || 0,
        };

        if (persistLocalItems(nextItems)) {
          showToast(
            lang === 'te'
              ? `${te} పరిమాణం నవీకరించబడింది!`
              : `${en} quantity updated!`
          );
          return true;
        }
        return false;
      }

      const newItem: GroceryItem = {
        id: createUniqueId(),
        te,
        en,
        qty,
        price: Number(price) || 0,
        purchased: false,
        cat: category,
        createdAt: new Date().toISOString(),
      };

      const nextItems = [newItem, ...current];
      if (persistLocalItems(nextItems)) {
        showToast(
          lang === 'te'
            ? `${te} (${qty}) లిస్ట్‌లో చేర్చబడింది!`
            : `${en} (${qty}) added to list!`
        );
        return true;
      }
      return false;
    },
    [activeSharedList, lang, liveItems, monthKey, persistLocalItems, showToast, user]
  );

  const handleTogglePurchased = useCallback(
    (id: string) => {
      if (activeSharedList) {
        const target = liveItems.find((i) => i.id === id);
        if (target) {
          void updateSharedItemFields(activeSharedList.id, id, {
            purchased: !target.purchased,
          });
        }
        return;
      }
      const nextItems = localItems.map((item) =>
        item.id === id ? { ...item, purchased: !item.purchased } : item
      );
      persistLocalItems(nextItems);
    },
    [activeSharedList, liveItems, localItems, persistLocalItems]
  );

  const handleUpdateQty = useCallback(
    (id: string, qty: string) => {
      if (activeSharedList) {
        void updateSharedItemFields(activeSharedList.id, id, { qty });
        showToast(lang === 'te' ? 'పరిమాణం మార్చబడింది' : 'Quantity updated');
        return;
      }
      const nextItems = localItems.map((item) =>
        item.id === id ? { ...item, qty } : item
      );
      if (persistLocalItems(nextItems)) {
        showToast(lang === 'te' ? 'పరిమాణం మార్చబడింది' : 'Quantity updated');
      }
    },
    [activeSharedList, lang, localItems, persistLocalItems, showToast]
  );

  const handleUpdatePrice = useCallback(
    (id: string, price: number) => {
      if (activeSharedList) {
        void updateSharedItemFields(activeSharedList.id, id, { price });
        return;
      }
      const nextItems = localItems.map((item) =>
        item.id === id ? { ...item, price } : item
      );
      persistLocalItems(nextItems);
    },
    [activeSharedList, localItems, persistLocalItems]
  );

  const handleDeleteItem = useCallback(
    (id: string) => {
      if (activeSharedList) {
        void deleteSharedItem(activeSharedList.id, id);
        showToast(lang === 'te' ? 'ఐటమ్ తొలగించబడింది' : 'Item removed');
        return;
      }
      const target = localItems.find((item) => item.id === id);
      const nextItems = localItems.filter((item) => item.id !== id);
      if (persistLocalItems(nextItems) && target) {
        showToast(
          lang === 'te'
            ? `${target.te || target.en} తొలగించబడింది`
            : `${target.en || target.te} removed`
        );
      }
    },
    [activeSharedList, lang, localItems, persistLocalItems, showToast]
  );

  const handleMarkAllPurchased = useCallback(() => {
    if (activeSharedList) {
      liveItems
        .filter((i) => !i.purchased)
        .forEach((i) => {
          void updateSharedItemFields(activeSharedList.id, i.id, { purchased: true });
        });
      showToast(lang === 'te' ? 'అన్నీ కొన్నట్లు గుర్తించబడ్డాయి' : 'All items marked purchased');
      return;
    }
    const nextItems = localItems.map((i) => ({ ...i, purchased: true }));
    if (persistLocalItems(nextItems)) {
      showToast(lang === 'te' ? 'అన్నీ కొన్నట్లు గుర్తించబడ్డాయి' : 'All items marked purchased');
    }
  }, [activeSharedList, lang, liveItems, localItems, persistLocalItems, showToast]);

  const handleUnmarkAll = useCallback(() => {
    if (activeSharedList) {
      liveItems
        .filter((i) => i.purchased)
        .forEach((i) => {
          void updateSharedItemFields(activeSharedList.id, i.id, { purchased: false });
        });
      showToast(lang === 'te' ? 'అన్నీ అన్‌మార్క్ చేయబడ్డాయి' : 'All items unmarked');
      return;
    }
    const nextItems = localItems.map((i) => ({ ...i, purchased: false }));
    if (persistLocalItems(nextItems)) {
      showToast(lang === 'te' ? 'అన్నీ అన్‌మార్క్ చేయబడ్డాయి' : 'All items unmarked');
    }
  }, [activeSharedList, lang, liveItems, localItems, persistLocalItems, showToast]);

  const handleClearPurchased = useCallback(() => {
    if (activeSharedList) {
      liveItems
        .filter((i) => i.purchased)
        .forEach((i) => {
          void deleteSharedItem(activeSharedList.id, i.id);
        });
      showToast(lang === 'te' ? 'కొన్న ఐటమ్స్ తొలగించబడ్డాయి' : 'Cleared purchased items');
      return;
    }
    const nextItems = localItems.filter((item) => !item.purchased);
    if (persistLocalItems(nextItems)) {
      showToast(lang === 'te' ? 'కొన్న ఐటమ్స్ తొలగించబడ్డాయి' : 'Cleared purchased items');
    }
  }, [activeSharedList, lang, liveItems, localItems, persistLocalItems, showToast]);

  const handleImportItems = useCallback(
    (imported: GroceryItem[]) => {
      if (activeSharedList) {
        imported.forEach((item) => {
          void addSharedItem(activeSharedList.id, item);
        });
        showToast(
          lang === 'te'
            ? `${imported.length} సరుకులు దిగుమతి చేయబడ్డాయి!`
            : `Imported ${imported.length} items!`
        );
        return;
      }
      const nextItems = [...imported, ...localItems];
      if (persistLocalItems(nextItems)) {
        showToast(
          lang === 'te'
            ? `${imported.length} సరుకులు దిగుమతి చేయబడ్డాయి!`
            : `Imported ${imported.length} items!`
        );
      }
    },
    [activeSharedList, lang, localItems, persistLocalItems, showToast]
  );

  const handleQuickDownloadPdf = useCallback(async () => {
    try {
      const result = await generateGroceryPdf({
        mode: 'checklist',
        items,
        monthKey: effectiveMonthKey,
        monthlyBudget: effectiveBudget,
        lang,
        listTitle: activeSharedList?.title,
      });
      triggerBlobDownload(result.blob, result.fileName);
      showToast(
        lang === 'te'
          ? `PDF డౌన్‌లోడ్ అయింది: ${result.fileName}`
          : `Downloaded ${result.fileName}`
      );
    } catch {
      showToast(lang === 'te' ? 'PDF రూపొందించలేకపోయాము' : 'Failed to generate PDF');
    }
  }, [activeSharedList, effectiveBudget, effectiveMonthKey, items, lang, showToast]);

  const handleQuickWhatsApp = useCallback(() => {
    const shareUrl =
      activeSharedList && activeSharedList.shareEnabled
        ? `${window.location.origin}?shareList=${activeSharedList.id}&code=${activeSharedList.inviteCode}`
        : undefined;
    const msg = formatShareableGroceryText(
      items,
      effectiveMonthKey,
      lang,
      effectiveBudget,
      shareUrl
    );
    const link = document.createElement('a');
    link.href = buildWhatsAppShareUrl(msg);
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    document.body.appendChild(link);
    link.click();
    link.remove();
    void navigator.clipboard?.writeText(msg).catch(() => {});
  }, [activeSharedList, effectiveBudget, effectiveMonthKey, items, lang]);

  // Firebase Auth & Sync Handlers
  const handleSignInGoogle = async () => {
    setIsBusySync(true);
    try {
      await signInWithPopup(auth, googleProvider);
      showToast(lang === 'te' ? 'Google సైన్ ఇన్ పూర్తయింది!' : 'Signed in with Google!');
    } catch (error) {
      console.error('Sign in failed:', error);
      showToast(lang === 'te' ? 'సైన్ ఇన్ విఫలమైంది' : 'Google sign-in failed or cancelled.');
    } finally {
      setIsBusySync(false);
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
    showToast(lang === 'te' ? 'సైన్ అవుట్ అయ్యారు' : 'Signed out');
  };

  const handleCreateLiveList = async (expiresInDays: number | null) => {
    if (!user) return;
    setIsBusySync(true);
    try {
      const title = `${formatMonthLabel(monthKey, lang)} — Family Grocery`;
      const created = await createLiveSharedList({
        title,
        monthKey,
        monthlyBudget,
        items: localItems,
        expiresInDays,
      });
      const updated = await loadUserSharedLists(user.uid);
      setSavedLiveLists(updated);
      setActiveSharedListId(created.listId);
      showToast(
        lang === 'te'
          ? 'లైవ్ ఫ్యామిలీ చెక్‌లిస్ట్ సిద్ధమైంది!'
          : 'Live family checklist created!'
      );
    } catch (error) {
      console.error('Create live list failed:', error);
      showToast('Failed to create live shared list.');
    } finally {
      setIsBusySync(false);
    }
  };

  const handleJoinByLinkInput = async (rawUrlOrId: string) => {
    if (!user) return;
    setIsBusySync(true);
    try {
      let listId = rawUrlOrId;
      let code = '';
      if (rawUrlOrId.includes('shareList=')) {
        const parsed = new URL(rawUrlOrId, window.location.origin);
        listId = parsed.searchParams.get('shareList') || '';
        code = parsed.searchParams.get('code') || '';
      }
      if (!listId || !code) {
        showToast('Invalid invite link. Needs ?shareList=...&code=...');
        return;
      }
      const joined = await joinSharedListByInvite(listId, code);
      const updated = await loadUserSharedLists(user.uid);
      setSavedLiveLists(updated);
      setActiveSharedListId(listId);
      setActiveTab('list');
      showToast(`Joined: ${joined.title}`);
    } catch (error) {
      console.error('Join failed:', error);
      showToast('Unable to join: invite link may be expired or paused.');
    } finally {
      setIsBusySync(false);
    }
  };

  const handleQuickSearchJump = () => {
    setActiveTab('home');
    setSelectedCategoryId(null);
    setTimeout(() => {
      document.getElementById('cat-search')?.focus();
    }, 60);
  };

  const pendingCount = items.filter((i) => !i.purchased).length;

  const pageHeading = useMemo(() => {
    switch (activeTab) {
      case 'home':
        return lang === 'te' ? 'హోమ్ · మన సరుకుల జాబితా' : 'Home · Mana Grocery';
      case 'list':
        return lang === 'te' ? 'నా జాబితా (My List)' : 'My List';
    }
  }, [activeTab, lang]);

  // Distraction-Free Shopping Mode
  if (isShoppingMode) {
    return (
      <>
        <ShoppingModeView
          lang={lang}
          items={items}
          onTogglePurchased={handleTogglePurchased}
          onExit={() => setIsShoppingMode(false)}
        />
        {toastMessage && (
          <div
            role="status"
            aria-live="polite"
            className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 max-w-[90vw] px-5 py-3 rounded-xl bg-[#142018] text-white dark:bg-[#e7efe9] dark:text-[#0c1410] text-sm font-medium shadow-lg text-center"
          >
            {toastMessage}
          </div>
        )}
      </>
    );
  }

  return (
    <>
      <div className="no-print min-h-screen flex flex-col bg-white dark:bg-[#0c1410] text-[#142018] dark:text-[#e7efe9]">
        {/* Top Header */}
        <header className="sticky top-0 z-30 h-14 md:h-16 bg-white/95 dark:bg-[#0f1914]/95 backdrop-blur-md border-b border-[#e5ebe6] dark:border-[#203027]">
          <div className="max-w-5xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-6">
            {/* Brand Logo + Name */}
            <button
              type="button"
              onClick={() => {
                setActiveTab('home');
                setSelectedCategoryId(null);
                setSearchQuery('');
              }}
              className="inline-flex items-center gap-2 text-base sm:text-lg font-bold tracking-tight text-[#146c43] dark:text-[#44c783] whitespace-nowrap shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#146c43] rounded-lg"
            >
              <span className="w-7 h-7 rounded-lg bg-[#146c43] text-white dark:bg-[#2ea066] dark:text-[#07160e] inline-flex items-center justify-center shrink-0">
                <svg
                  viewBox="0 0 24 24"
                  className="w-4 h-4"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.3"
                  aria-hidden="true"
                >
                  <path d="M6 8h12l-1.5 11h-9L6 8Z" />
                  <path d="M9 8V6a3 3 0 0 1 6 0v2" />
                </svg>
              </span>
              <span>{lang === 'te' ? 'మన సరుకులు' : 'Mana Grocery'}</span>
            </button>

            {/* Right Slot: Search + Add Custom */}
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleQuickSearchJump}
                aria-label={lang === 'te' ? 'సరుకులు వెతకండి' : 'Search groceries'}
                className="min-w-[40px] min-h-[40px] rounded-xl text-[#142018] dark:text-[#e7efe9] hover:bg-[#f2f6f3] dark:hover:bg-[#1a2b22] inline-flex items-center justify-center transition-colors"
              >
                <Search className="w-5 h-5" aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={() => setIsCustomModalOpen(true)}
                className="min-h-[40px] px-3.5 rounded-xl bg-[#146c43] text-white dark:bg-[#2ea066] dark:text-[#07160e] text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 hover:opacity-95 transition-opacity whitespace-nowrap shrink-0"
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
                <span>{lang === 'te' ? 'కొత్త ఐటమ్' : 'Add Custom'}</span>
              </button>
            </div>
          </div>
        </header>

        {/* Main Workspace */}
        <main className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 pt-4 pb-24 flex flex-col gap-5">
          {/* Page Heading + Language + Theme + Auth Toolbar */}
          <section className="flex flex-wrap items-center justify-between gap-3 border-b border-[#eef2ee] dark:border-[#1f3026] pb-3.5">
            <div className="min-w-0">
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#142018] dark:text-[#e7efe9] truncate">
                {pageHeading}
              </h1>
              <p className="text-xs text-[#526658] dark:text-[#96ab9c] mt-0.5 tabular-nums truncate">
                {activeSharedList
                  ? activeSharedList.title
                  : formatMonthLabel(monthKey, lang)}{' '}
                ·{' '}
                {lang === 'te'
                  ? `${items.length} సరుకులు (${pendingCount} కొనాల్సినవి)`
                  : `${items.length} items (${pendingCount} pending)`}
              </p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setIsSecurityModalOpen(true)}
                aria-label={lang === 'te' ? 'భద్రత, అప్‌డేట్లు & ఖాతా' : 'Security, Updates & Account'}
                className="relative min-w-[40px] min-h-[40px] px-2.5 rounded-xl bg-[#f5f7f5] dark:bg-[#131f18] border border-[#dce5dd] dark:border-[#24372c] text-[#142018] dark:text-[#e7efe9] inline-flex items-center justify-center gap-1.5 hover:bg-[#eaf2ec] dark:hover:bg-[#1b2c22] transition-colors shrink-0"
              >
                <ShieldCheck
                  className={`w-4 h-4 ${
                    securityUser
                      ? 'text-[#146c43] dark:text-[#44c783]'
                      : 'text-[#4b5e51] dark:text-[#96ab9c]'
                  }`}
                  aria-hidden="true"
                />
                {(versionInfo?.updateAvailable || swNeedRefresh) && (
                  <span
                    className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-[#e11d48]"
                    aria-hidden="true"
                  />
                )}
              </button>

              <button
                type="button"
                onClick={() => setLang((prev) => (prev === 'te' ? 'en' : 'te'))}
                aria-label="Toggle language between Telugu and English"
                className="min-h-[40px] px-3 rounded-xl bg-[#f5f7f5] dark:bg-[#131f18] border border-[#dce5dd] dark:border-[#24372c] text-xs font-semibold text-[#142018] dark:text-[#e7efe9] inline-flex items-center gap-1.5 hover:bg-[#eaf2ec] dark:hover:bg-[#1b2c22] transition-colors whitespace-nowrap shrink-0"
              >
                <Languages className="w-4 h-4 text-[#146c43] dark:text-[#44c783]" aria-hidden="true" />
                <span id="lang-toggle-label">
                  {lang === 'te' ? 'తెలుగు / EN' : 'EN / తెలుగు'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setIsDark((prev) => !prev)}
                aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
                className="min-w-[40px] min-h-[40px] rounded-xl bg-[#f5f7f5] dark:bg-[#131f18] border border-[#dce5dd] dark:border-[#24372c] text-[#142018] dark:text-[#e7efe9] inline-flex items-center justify-center hover:bg-[#eaf2ec] dark:hover:bg-[#1b2c22] transition-colors shrink-0"
              >
                {isDark ? (
                  <Sun className="w-4 h-4 text-[#f0c24d]" aria-hidden="true" />
                ) : (
                  <Moon className="w-4 h-4 text-[#4b5e51]" aria-hidden="true" />
                )}
              </button>
            </div>
          </section>

          {/* Offline Mode Banner */}
          {!isOnline && (
            <div className="rounded-xl bg-[#fffbeb] dark:bg-[#2a210f] border border-[#fde68a] dark:border-[#5c471b] px-3.5 py-2.5 flex items-center gap-2 text-xs font-semibold text-[#92400e] dark:text-[#fcd34d]">
              <WifiOff className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>
                {lang === 'te'
                  ? 'ఆఫ్‌లైన్ మోడ్ — మీ సేవ్ చేసిన సరుకుల జాబితా అందుబాటులో ఉంది. ఇంటర్నెట్ వచ్చినప్పుడు అప్‌డేట్లు తనిఖీ చేయబడతాయి.'
                  : 'Offline Mode — Your saved grocery lists remain available. Updates will check automatically when back online.'}
              </span>
            </div>
          )}

          {/* Optional Update Notification Banner & Mandatory Security Update Screen */}
          <UpdateSystemModal
            lang={lang}
            versionInfo={versionInfo}
            swUpdateReady={swNeedRefresh}
            dismissedVersion={dismissedUpdateVersion}
            isUpdating={isUpdatingApp}
            onUpdateNow={handleUpdateNow}
            onRemindLater={(ver) => setDismissedUpdateVersion(ver)}
          />

          {/* Pending Invite Banner if signed out */}
          {pendingInvite && !user && (
            <div className="rounded-2xl bg-[#e8f6ee] dark:bg-[#142b1e] border border-[#b9d9c6] dark:border-[#2a593f] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <p className="text-sm font-semibold text-[#146c43] dark:text-[#44c783]">
                {lang === 'te'
                  ? 'కుటుంబ సభ్యుల లైవ్ కిరాణా జాబితాలో చేరడానికి Google తో సైన్ ఇన్ చేయండి.'
                  : 'Sign in with Google to open and sync the shared family grocery checklist.'}
              </p>
              <button
                type="button"
                onClick={() => void handleSignInGoogle()}
                className="min-h-[42px] px-4 rounded-xl bg-[#146c43] text-white text-xs font-bold shrink-0"
              >
                Sign in with Google
              </button>
            </div>
          )}

          {/* Active Tab Screen */}
          {activeTab === 'home' && (
            <HomeView
              lang={lang}
              monthKey={effectiveMonthKey}
              items={items}
              selectedCategoryId={selectedCategoryId}
              searchQuery={searchQuery}
              apkDownloadUrl={versionInfo?.apkDownloadUrl}
              apkSha256={versionInfo?.apkSha256}
              onSelectCategory={setSelectedCategoryId}
              onSearchChange={setSearchQuery}
              onGoToList={() => setActiveTab('list')}
              onAddItem={(te, en, qty, price, category) =>
                handleAddOrUpdateItem(te, en, qty, price, category)
              }
              onOpenCustomModal={() => setIsCustomModalOpen(true)}
              onValidationError={showToast}
            />
          )}

          {activeTab === 'list' && (
            <MyListView
              lang={lang}
              monthKey={effectiveMonthKey}
              monthlyBudget={effectiveBudget}
              items={items}
              activeSharedList={activeSharedList}
              currentUserId={user?.uid || null}
              savedLiveLists={savedLiveLists}
              onSelectLocalList={() => setActiveSharedListId(null)}
              onSelectLiveList={(id) => setActiveSharedListId(id)}
              onChangeMonth={(delta) => setMonthKey((prev) => shiftMonthKey(prev, delta))}
              onUpdateBudget={handleUpdateBudget}
              onTogglePurchased={handleTogglePurchased}
              onUpdateQty={handleUpdateQty}
              onUpdatePrice={handleUpdatePrice}
              onDeleteItem={handleDeleteItem}
              onMarkAllPurchased={handleMarkAllPurchased}
              onUnmarkAll={handleUnmarkAll}
              onClearPurchased={handleClearPurchased}
              onStartShopping={() => setIsShoppingMode(true)}
              onOpenShareModal={() => setIsShareModalOpen(true)}
              onQuickDownloadPdf={() => void handleQuickDownloadPdf()}
              onQuickWhatsApp={handleQuickWhatsApp}
              onBrowseCategories={() => {
                setSelectedCategoryId(null);
                setSearchQuery('');
                setActiveTab('home');
              }}
              onOpenCustomModal={() => setIsCustomModalOpen(true)}
            />
          )}
        </main>

        {/* Fixed 2-Option Bottom Navigation (Home – హోమ్, My List – నా జాబితా) */}
        <nav
          aria-label={lang === 'te' ? 'బాటమ్ నావిగేషన్' : 'Bottom navigation'}
          className="fixed bottom-0 left-0 right-0 z-40 w-full bg-white/95 dark:bg-[#0f1914]/95 backdrop-blur-md border-t border-[#dce5dd] dark:border-[#203027] shadow-[0_-4px_16px_rgba(20,32,24,0.05)]"
        >
          <div className="w-full grid grid-cols-2 items-stretch gap-2 px-2.5 py-2">
            {(
              [
                { id: 'home', label: 'Home – హోమ్', Icon: Home },
                { id: 'list', label: 'My List – నా జాబితా', Icon: ListChecks },
              ] as const
            ).map(({ id, label, Icon }) => {
              const active = activeTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  aria-current={active ? 'page' : undefined}
                  onClick={() => {
                    setActiveTab(id);
                    if (id === 'home') {
                      setSelectedCategoryId(null);
                      setSearchQuery('');
                    }
                  }}
                  className={`min-h-[48px] w-full rounded-xl flex items-center justify-center gap-2 px-3 py-2 text-xs sm:text-sm font-semibold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#146c43] ${
                    active
                      ? 'bg-[#dcfce7] text-[#146c43] border border-[#bbf7d0] dark:bg-[#193827] dark:text-[#44c783] dark:border-[#2a593f]'
                      : 'text-[#526658] dark:text-[#96ab9c] hover:bg-[#f4f8f5] dark:hover:bg-[#16251d]'
                  }`}
                >
                  <Icon className="w-5 h-5 shrink-0" aria-hidden="true" />
                  <span className="truncate">
                    {id === 'list' && items.length > 0
                      ? `${label} (${items.length})`
                      : label}
                  </span>
                </button>
              );
            })}
          </div>
        </nav>

        {/* Custom Grocery Modal */}
        <CustomItemModal
          isOpen={isCustomModalOpen}
          lang={lang}
          onClose={() => setIsCustomModalOpen(false)}
          onSave={(te, en, qty, price) =>
            handleAddOrUpdateItem(te, en, qty, price, 'Custom')
          }
          onValidationError={showToast}
        />

        {/* Share, PDF, WhatsApp, Live Sync & Import Modal */}
        <ShareListModal
          isOpen={isShareModalOpen}
          lang={lang}
          monthKey={effectiveMonthKey}
          monthlyBudget={effectiveBudget}
          items={items}
          user={user}
          activeSharedList={activeSharedList}
          sharedMembers={sharedMembers}
          isBusySync={isBusySync}
          onClose={() => setIsShareModalOpen(false)}
          onNotify={showToast}
          onImportItems={handleImportItems}
          onSignInGoogle={handleSignInGoogle}
          onSignOut={handleSignOut}
          onCreateLiveList={handleCreateLiveList}
          onToggleLiveShare={async (enabled) => {
            if (!activeSharedList) return;
            await updateSharedListSettings(activeSharedList.id, { shareEnabled: enabled });
            showToast(enabled ? 'Share link activated' : 'Share link paused');
          }}
          onUpdateLiveExpiry={async (days) => {
            if (!activeSharedList) return;
            await updateSharedListSettings(activeSharedList.id, { expiresInDays: days });
            showToast(`Link extended for ${days} days`);
          }}
          onRegenerateInvite={async () => {
            if (!activeSharedList) return;
            await updateSharedListSettings(activeSharedList.id, {
              inviteCode: createInviteToken(),
            });
            showToast('Invite code reset. Old links will no longer grant access.');
          }}
          onRemoveMember={async (memberUid) => {
            if (!activeSharedList) return;
            await removeSharedMember(activeSharedList.id, memberUid);
            showToast('Family member removed');
          }}
          onJoinByLinkInput={handleJoinByLinkInput}
        />

        {/* Security Account, Push Notifications & Admin Release Management Modal */}
        <SecurityAccountModal
          isOpen={isSecurityModalOpen}
          lang={lang}
          securityUser={securityUser}
          activeDevicesCount={activeDevicesCount}
          notificationPrefs={notificationPrefs}
          versionInfo={versionInfo}
          onClose={() => setIsSecurityModalOpen(false)}
          onAuthSuccess={(u) => {
            setSecurityUser(u);
            lastActivityRef.current = Date.now();
            setNotificationPrefs(u.notificationPrefs);
            saveLocalNotificationPrefs(u.notificationPrefs);
          }}
          onLoggedOut={() => {
            setSecurityUser(null);
            setActiveDevicesCount(1);
          }}
          onRefreshSession={async () => {
            try {
              const res = await fetchCurrentSession();
              setSecurityUser(res.user);
              setActiveDevicesCount(res.activeDevicesCount);
            } catch {
              setSecurityUser(null);
            }
          }}
          onUpdateLocalNotifyPrefs={(prefs) => {
            setNotificationPrefs(prefs);
            saveLocalNotificationPrefs(prefs);
          }}
          onSyncListToCloud={async () => {
            if (!securityUser) return;
            await saveUserCloudList(monthKey, localItems, monthlyBudget);
            showToast(
              lang === 'te'
                ? 'మీ జాబితా సురక్షితంగా బ్యాకప్ చేయబడింది!'
                : 'Current month list backed up to your secure account!'
            );
          }}
          onCheckUpdatesNow={handleCheckUpdatesNow}
          onNotify={showToast}
        />

        {/* Toast Notification */}
        {toastMessage && (
          <div
            id="toast"
            role="status"
            aria-live="polite"
            className="fixed bottom-20 left-1/2 -translate-x-1/2 z-50 max-w-[90vw] px-5 py-3 rounded-xl bg-[#142018] text-white dark:bg-[#e7efe9] dark:text-[#0c1410] text-sm font-medium shadow-lg text-center"
          >
            {toastMessage}
          </div>
        )}
      </div>

      {/* Print-only A4 Sheet */}
      <PrintableSheet
        items={items}
        monthKey={effectiveMonthKey}
        monthlyBudget={effectiveBudget}
        lang={lang}
        listTitle={activeSharedList?.title}
      />
    </>
  );
}
