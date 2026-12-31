import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, User } from 'firebase/auth';
import { useRegisterSW } from 'virtual:pwa-register/react';
import {
  History as HistoryIcon,
  Home,
  Languages,
  ListChecks,
  Moon,
  Sun,
  User as UserIcon,
  WifiOff,
} from 'lucide-react';
import { AdminDashboardView } from './components/AdminDashboardView';
import { AppFooter } from './components/AppFooter';
import { BrandLogo } from './components/BrandLogo';
import { CustomItemModal } from './components/CustomItemModal';
import { HistoryView } from './components/HistoryView';
import { HomeView } from './components/HomeView';
import { MyListView } from './components/MyListView';
import { PrintableSheet } from './components/PrintableSheet';
import { ProfileView } from './components/ProfileView';
import { ShareListModal } from './components/ShareListModal';
import { ShoppingModeView } from './components/ShoppingModeView';
import { UpdateSystemModal } from './components/UpdateSystemModal';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import { auth, googleProvider } from './firebase';
import {
  checkApplicationVersion,
  checkinDeviceTelemetry,
  fetchCurrentSession,
  fetchUserCloudList,
  isAuthRejectionError,
  logoutCurrentSession,
  recordUserActivity,
  registerInactivityHandler,
  reportAppDownload,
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
  UserAccountProfile,
  VersionCheckResult,
  VersionCheckStatus,
} from './types/appSecurity';
import { detectClientDeviceDetails, getOrCreateDeviceId } from './utils/deviceDetection';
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
import { appLogger } from './utils/logger';
import { buildWhatsAppShareUrl, formatShareableGroceryText } from './utils/shareFormatters';
import {
  clearTemporaryUserCaches,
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
  const [resetToken, setResetToken] = useState<string | null>(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      return params.get('resetToken');
    } catch {
      return null;
    }
  });
  const [activeTab, setActiveTab] = useState<ActiveTab>(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      if (params.get('resetToken')) return 'profile';
      const savedTab = sessionStorage.getItem('manaGrocery_activeTab');
      if (
        savedTab === 'home' ||
        savedTab === 'list' ||
        savedTab === 'history' ||
        savedTab === 'profile'
      ) {
        return savedTab;
      }
    } catch {
      // ignore
    }
    return 'home';
  });

  useEffect(() => {
    try {
      sessionStorage.setItem('manaGrocery_activeTab', activeTab);
    } catch {
      // ignore storage errors
    }
  }, [activeTab]);
  const [selectedCategoryId, setSelectedCategoryId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [monthKey, setMonthKey] = useState<string>(() => getCurrentMonthKey());
  const [monthlyBudget, setMonthlyBudget] = useState<number>(() =>
    getMonthlyBudget(getCurrentMonthKey(), null)
  );
  const [lang, setLang] = useState<LanguageCode>(() => getLanguagePreference());
  const [isDark, setIsDark] = useState<boolean>(() => getDarkModePreference());
  const [localItems, setLocalItems] = useState<GroceryItem[]>([]);
  const [isCustomModalOpen, setIsCustomModalOpen] = useState<boolean>(false);
  const [editingItem, setEditingItem] = useState<GroceryItem | null>(null);
  const [isShareModalOpen, setIsShareModalOpen] = useState<boolean>(false);
  const [isAdminRoute, setIsAdminRoute] = useState<boolean>(() => {
    const p = window.location.pathname;
    return p === '/admin' || p.startsWith('/admin/');
  });
  const [isShoppingMode, setIsShoppingMode] = useState<boolean>(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // PWA Service Worker, Version Check & Push Notification state
  const [versionInfo, setVersionInfo] = useState<VersionCheckResult | null>(null);
  const [versionCheckStatus, setVersionCheckStatus] = useState<VersionCheckStatus>('idle');
  const [versionCheckError, setVersionCheckError] = useState<string | null>(null);
  const [dismissedUpdateVersion, setDismissedUpdateVersion] = useState<string | null>(null);
  const [isUpdatingApp, setIsUpdatingApp] = useState<boolean>(false);
  const [notificationPrefs, setNotificationPrefs] = useState<NotificationPrefs>(() =>
    getLocalNotificationPrefs()
  );

  // Authenticated User Account state & Startup Session Validation gate
  const [accountUser, setAccountUser] = useState<UserAccountProfile | null>(null);
  const [sessionChecked, setSessionChecked] = useState<boolean>(false);
  const [sessionPendingOffline, setSessionPendingOffline] = useState<boolean>(false);
  const accountUserRef = useRef<UserAccountProfile | null>(null);
  const sessionPendingOfflineRef = useRef<boolean>(false);
  const loggedOutLockRef = useRef<boolean>(false);
  const lastHeartbeatRef = useRef<number>(0);
  const sessionValidationInFlightRef = useRef<Promise<void> | null>(null);
  const versionCheckInFlightRef = useRef<Promise<void> | null>(null);
  const upgradedFromVersionRef = useRef<string | null>(null);
  const didCheckStartupUpgradeRef = useRef<boolean>(false);

  useEffect(() => {
    accountUserRef.current = accountUser;
    if (accountUser) {
      loggedOutLockRef.current = false;
    }
  }, [accountUser]);

  useEffect(() => {
    sessionPendingOfflineRef.current = sessionPendingOffline;
  }, [sessionPendingOffline]);

  useEffect(() => {
    const handlePop = (ev: PopStateEvent) => {
      const p = window.location.pathname;
      setIsAdminRoute(p === '/admin' || p.startsWith('/admin/'));
      // Prevent back navigation from restoring authenticated/protected state after logout
      if (!accountUserRef.current && (loggedOutLockRef.current || ev.state?.mgAuth === 'authenticated')) {
        setIsShoppingMode(false);
        setIsShareModalOpen(false);
        setIsCustomModalOpen(false);
        setEditingItem(null);
        setActiveTab('profile');
        window.history.pushState({ mgAuth: 'logged_out', tab: 'profile' }, '', '/');
      }
    };
    window.addEventListener('popstate', handlePop);
    return () => window.removeEventListener('popstate', handlePop);
  }, []);

  const swRegistrationRef = useRef<ServiceWorkerRegistration | null>(null);
  const lastResumeCheckRef = useRef<number>(0);

  const {
    needRefresh: [swNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegistered(registration) {
      if (registration) {
        swRegistrationRef.current = registration;
        void registration.update();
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
  const [isSyncingSharedList, setIsSyncingSharedList] = useState<boolean>(false);
  const [sharedListNotice, setSharedListNotice] = useState<{
    type: 'error' | 'info';
    message: string;
  } | null>(null);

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

  // Load isolated local items & budget whenever monthKey or signed-in user changes
  const accountScopeId = accountUser?.id || null;
  useEffect(() => {
    const result = getStoredItems(monthKey, accountScopeId);
    setLocalItems(result.items);
    setMonthlyBudget(getMonthlyBudget(monthKey, accountScopeId));
    if (result.error) {
      showToast('లిస్ట్ లోడ్ చేయలేకపోయాము. / Unable to load list.');
    }
  }, [accountScopeId, monthKey, showToast]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) {
        clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const handleCheckUpdatesNow = useCallback(async () => {
    if (versionCheckInFlightRef.current) {
      return versionCheckInFlightRef.current;
    }

    const run = (async () => {
      setVersionCheckStatus('checking');
      setVersionCheckError(null);
      try {
        if ('serviceWorker' in navigator) {
          const reg = swRegistrationRef.current || (await navigator.serviceWorker.getRegistration());
          void reg?.update().catch(() => {});
        }

        const info = await checkApplicationVersion(CLIENT_APP_VERSION);
        setVersionInfo(info);
        setVersionCheckStatus(info.updateAvailable ? 'update_available' : 'up_to_date');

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
      } catch (err) {
        setVersionCheckStatus('error');
        setVersionCheckError(
          err instanceof Error && err.message
            ? err.message
            : 'Update check failed. Please try again.'
        );
        appLogger.warn('Updates', 'Version check request failed', { error: err });
      } finally {
        versionCheckInFlightRef.current = null;
      }
    })();

    versionCheckInFlightRef.current = run;
    return run;
  }, [notificationPrefs.announcements, notificationPrefs.updates]);

  const validateUserSession = useCallback(
    async (opts: { retryTransient?: boolean; background?: boolean } = {}) => {
      if (isAdminRoute) return;
      if (sessionValidationInFlightRef.current) {
        return sessionValidationInFlightRef.current;
      }

      const run = (async () => {
        const maxAttempts = opts.retryTransient ? 2 : 1;
        for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
          try {
            const res = await fetchCurrentSession();
            accountUserRef.current = res.user;
            setAccountUser(res.user);
            setNotificationPrefs(res.user.notificationPrefs);
            saveLocalNotificationPrefs(res.user.notificationPrefs);
            setSessionPendingOffline(false);
            setSessionChecked(true);
            if (upgradedFromVersionRef.current) {
              const prevVer = upgradedFromVersionRef.current;
              upgradedFromVersionRef.current = null;
              void recordUserActivity({
                type: 'version_updated',
                action: 'App version updated',
                details: `Updated app from v${prevVer} to v${CLIENT_APP_VERSION}`,
                appVersion: CLIENT_APP_VERSION,
              }).catch(() => {});
            }
            return;
          } catch (err) {
            if (isAuthRejectionError(err)) {
              // Server explicitly rejected/expired/revoked session -> clear active user
              accountUserRef.current = null;
              setAccountUser(null);
              setSessionPendingOffline(false);
              setSessionChecked(true);
              return;
            }
            // Network / transient backend error: never immediately wipe valid session state
            const canRetry =
              attempt + 1 < maxAttempts &&
              (typeof navigator === 'undefined' || navigator.onLine !== false);
            if (canRetry) {
              await new Promise((r) => setTimeout(r, 700));
              continue;
            }
            setSessionPendingOffline(true);
            setSessionChecked(true);
            return;
          }
        }
      })().finally(() => {
        sessionValidationInFlightRef.current = null;
        if (!opts.background) {
          void checkinDeviceTelemetry(CLIENT_APP_VERSION).catch(() => {});
        }
      });

      sessionValidationInFlightRef.current = run;
      return run;
    },
    [isAdminRoute]
  );

  const isOnline = useOnlineStatus(() => {
    void handleCheckUpdatesNow();
    if (!isAdminRoute) {
      void validateUserSession({ retryTransient: true, background: true });
    }
  });

  // Startup: check successful update, fetch session, report version & device telemetry
  useEffect(() => {
    if (!didCheckStartupUpgradeRef.current) {
      didCheckStartupUpgradeRef.current = true;
      try {
        const prevVer = localStorage.getItem('manaGrocery_last_version');
        if (prevVer && prevVer !== CLIENT_APP_VERSION) {
          upgradedFromVersionRef.current = prevVer;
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
    }

    if (isAdminRoute) return;

    void handleCheckUpdatesNow();
    void validateUserSession({ retryTransient: true });
  }, [handleCheckUpdatesNow, isAdminRoute, lang, showToast, validateUserSession]);

  // Check for live updates & re-validate session silently whenever user switches apps or resumes
  useEffect(() => {
    if (isAdminRoute) return;
    const triggerResumeCheck = () => {
      if (document.visibilityState === 'hidden') return;
      const now = Date.now();
      if (now - lastResumeCheckRef.current < 30_000) return;
      lastResumeCheckRef.current = now;
      void swRegistrationRef.current?.update();
      void handleCheckUpdatesNow();
      if (accountUserRef.current || sessionPendingOfflineRef.current) {
        void validateUserSession({ background: true });
      }
    };
    document.addEventListener('visibilitychange', triggerResumeCheck);
    window.addEventListener('focus', triggerResumeCheck);
    return () => {
      document.removeEventListener('visibilitychange', triggerResumeCheck);
      window.removeEventListener('focus', triggerResumeCheck);
    };
  }, [handleCheckUpdatesNow, isAdminRoute, validateUserSession]);

  // Register server invalidation callback & lightweight heartbeat while signed in
  useEffect(() => {
    registerInactivityHandler((reason) => {
      accountUserRef.current = null;
      setAccountUser(null);
      setSessionPendingOffline(false);
      showToast(reason);
    });
  }, [showToast]);

  useEffect(() => {
    if (!accountUser || isAdminRoute) return;

    const markActive = () => {
      const now = Date.now();
      if (now - lastHeartbeatRef.current > 180_000) {
        lastHeartbeatRef.current = now;
        void sendSessionHeartbeat().catch(() => {});
      }
    };

    const events = ['pointerdown', 'keydown', 'touchstart'] as const;
    events.forEach((ev) => window.addEventListener(ev, markActive, { passive: true }));
    return () => {
      events.forEach((ev) => window.removeEventListener(ev, markActive));
    };
  }, [accountUser, isAdminRoute]);

  // Protected cloud list restore/sync scoped strictly to the signed-in user
  useEffect(() => {
    if (!accountUser || activeSharedList || isAdminRoute) return;
    let cancelled = false;

    void fetchUserCloudList(monthKey)
      .then(({ record }) => {
        if (cancelled || !record) return;
        const currentLocal = getStoredItems(monthKey, accountUser.id).items;
        if (currentLocal.length === 0 && record.items.length > 0) {
          saveStoredItems(monthKey, record.items, accountUser.id);
          saveMonthlyBudget(monthKey, record.monthlyBudget, accountUser.id);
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
  }, [accountUser, activeSharedList, isAdminRoute, monthKey]);

  const handleUpdateNow = useCallback(async () => {
    setIsUpdatingApp(true);
    try {
      const device = detectClientDeviceDetails();
      const isAndroidWebView = device.installStatus === 'Android WebView';

      if (isAndroidWebView && versionInfo?.apkDownloadUrl) {
        void reportAppDownload(getOrCreateDeviceId(), 'apk', CLIENT_APP_VERSION).catch(() => {});
        const link = document.createElement('a');
        link.href = versionInfo.apkDownloadUrl;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        document.body.appendChild(link);
        link.click();
        link.remove();
        showToast(
          lang === 'te'
            ? 'APK డౌన్‌లోడ్ ప్రారంభమైంది. దయచేసి ఇన్‌స్టాల్ చేయండి.'
            : 'Opening Android APK download. Follow the installer prompt to update.'
        );
        return;
      }

      if ('serviceWorker' in navigator) {
        const reg = swRegistrationRef.current || (await navigator.serviceWorker.getRegistration());
        await reg?.update().catch(() => {});
        if (swNeedRefresh || reg?.waiting) {
          await updateServiceWorker(true);
        }
      }
      if ('caches' in window) {
        const cacheKeys = await caches.keys().catch(() => []);
        await Promise.all(
          cacheKeys
            .filter((key) => !key.includes('user-data'))
            .map((key) => caches.delete(key).catch(() => false))
        );
      }
      window.location.reload();
    } catch {
      window.location.reload();
    } finally {
      setIsUpdatingApp(false);
    }
  }, [lang, showToast, swNeedRefresh, updateServiceWorker, versionInfo?.apkDownloadUrl]);

  const handleUserLogout = useCallback(async () => {
    const prevUserId = accountUserRef.current?.id || null;
    await logoutCurrentSession();

    // Clear temporary user caches without deleting database records
    clearTemporaryUserCaches(prevUserId);
    accountUserRef.current = null;
    loggedOutLockRef.current = true;
    setAccountUser(null);

    // Clear Firebase live sync state if active
    setSavedLiveLists([]);
    setActiveSharedListId(null);
    setActiveSharedList(null);
    setLiveItems([]);
    setSharedMembers([]);
    if (auth?.currentUser) {
      await signOut(auth).catch(() => {});
    }

    // Reset temporary UI state & reload guest list scope cleanly
    setIsShoppingMode(false);
    setIsShareModalOpen(false);
    setIsCustomModalOpen(false);
    setEditingItem(null);
    setDismissedUpdateVersion(null);
    const guestResult = getStoredItems(monthKey, null);
    setLocalItems(guestResult.items);
    setMonthlyBudget(getMonthlyBudget(monthKey, null));

    // Redirect to Login screen and prevent browser Back from reopening authenticated view
    setActiveTab('profile');
    window.history.replaceState({ mgAuth: 'logged_out', tab: 'profile' }, '', '/');
    window.history.pushState({ mgAuth: 'logged_out', tab: 'profile', locked: true }, '', '/');
  }, [monthKey]);

  // Auth listener
  useEffect(() => {
    if (!auth) {
      setAuthReady(true);
      return;
    }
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
          setIsSyncingSharedList(true);
          setSharedListNotice(null);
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
        appLogger.warn('SharedList', 'Failed joining or loading shared lists', { error });
        if (!cancelled) {
          const msg =
            lang === 'te'
              ? 'ఈ షేర్ చేసిన జాబితా లింక్ గడువు ముగిసింది, ఆపివేయబడింది లేదా అందుబాటులో లేదు.'
              : 'This shared list invite link is invalid, expired, paused, or access was removed.';
          setSharedListNotice({ type: 'error', message: msg });
          showToast(msg);
          setPendingInvite(null);
        }
      } finally {
        if (!cancelled) {
          setIsBusySync(false);
          setIsSyncingSharedList(false);
        }
      }
    };

    void init();
    return () => {
      cancelled = true;
    };
  }, [authReady, lang, user, pendingInvite, showToast]);

  // Subscribe to active live shared list
  useEffect(() => {
    if (!authReady || !user || !activeSharedListId) {
      setActiveSharedList(null);
      setLiveItems([]);
      setSharedMembers([]);
      setIsSyncingSharedList(false);
      return;
    }

    setIsSyncingSharedList(true);
    const unsubListAndItems = subscribeToSharedList(
      activeSharedListId,
      (listDoc) => {
        setIsSyncingSharedList(false);
        setActiveSharedList(listDoc);
        if (!listDoc) {
          const msg =
            lang === 'te'
              ? 'ఈ షేర్ చేసిన జాబితా తొలగించబడింది లేదా ప్రస్తుతం అందుబాటులో లేదు.'
              : 'This shared grocery list was deleted or is no longer available.';
          setSharedListNotice({ type: 'error', message: msg });
          showToast(msg);
          setActiveSharedListId(null);
        }
      },
      (syncedItems) => {
        setIsSyncingSharedList(false);
        setLiveItems(syncedItems);
      },
      (err) => {
        setIsSyncingSharedList(false);
        appLogger.warn('SharedList', 'Shared list subscription access denied or expired', {
          error: err,
        });
        const msg =
          lang === 'te'
            ? 'షేర్ చేసిన జాబితా యాక్సెస్ రద్దు చేయబడింది లేదా లింక్ గడువు ముగిసింది.'
            : 'Access to this shared list was revoked, paused, or expired.';
        setSharedListNotice({ type: 'error', message: msg });
        showToast(msg);
        setActiveSharedListId(null);
      }
    );

    return unsubListAndItems;
  }, [authReady, lang, user, activeSharedListId, showToast]);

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
      const ok = saveStoredItems(monthKey, nextItems, accountScopeId);
      if (!ok) {
        showToast('సేవ్ చేయలేకపోయాము! / Unable to save. Check storage.');
        return false;
      }
      setLocalItems(nextItems);
      if (accountUser) {
        void saveUserCloudList(monthKey, nextItems, monthlyBudget).catch(() => {});
      }
      return true;
    },
    [accountScopeId, accountUser, monthKey, monthlyBudget, showToast]
  );

  const handleUpdateBudget = useCallback(
    (nextBudget: number) => {
      if (activeSharedList) {
        if (user && activeSharedList.ownerId === user.uid) {
          void updateSharedListSettings(activeSharedList.id, { monthlyBudget: nextBudget }).catch(
            (err) => {
              appLogger.warn('SharedList', 'Failed updating shared budget', { error: err });
              showToast(
                lang === 'te' ? 'షేర్ బడ్జెట్ అప్‌డేట్ కాలేదు' : 'Unable to update shared budget.'
              );
            }
          );
        }
        return;
      }
      setMonthlyBudget(nextBudget);
      saveMonthlyBudget(monthKey, nextBudget, accountScopeId);
      if (accountUser) {
        void saveUserCloudList(monthKey, localItems, nextBudget).catch(() => {});
      }
    },
    [accountScopeId, accountUser, activeSharedList, lang, localItems, monthKey, showToast, user]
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
          }).catch((err) => {
            appLogger.warn('SharedList', 'Failed updating shared item quantity', { error: err });
            showToast(
              lang === 'te' ? 'షేర్ ఐటమ్ అప్‌డేట్ కాలేదు' : 'Unable to sync item update.'
            );
          });
          void recordUserActivity({
            type: 'item_edited',
            action: 'Shared grocery item edited',
            details: `Updated "${en || te}" (${qty}) in shared list`,
            monthKey: effectiveMonthKey,
          }).catch(() => {});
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
        }).catch((err) => {
          appLogger.warn('SharedList', 'Failed adding item to shared list', { error: err });
          showToast(lang === 'te' ? 'షేర్ జాబితాకు చేర్చలేకపోయాము' : 'Unable to add shared item.');
        });
        void recordUserActivity({
          type: 'item_added',
          action: 'Shared grocery item added',
          details: `Added "${en || te}" (${qty}) to shared list`,
          monthKey: effectiveMonthKey,
        }).catch(() => {});
        showToast(
          lang === 'te' ? `${te} (${qty}) లిస్ట్‌లో చేర్చబడింది!` : `${en} (${qty}) added to list!`
        );
        return true;
      }

      const current = getStoredItems(monthKey, accountScopeId).items;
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
    [accountScopeId, activeSharedList, effectiveMonthKey, lang, liveItems, monthKey, persistLocalItems, showToast, user]
  );

  const handleSaveModalItem = useCallback(
    (
      te: string,
      en: string,
      qty: string,
      price: number,
      category: string,
      editingId?: string
    ): boolean => {
      if (!editingId) {
        return handleAddOrUpdateItem(te, en, qty, price, category);
      }

      if (activeSharedList && user) {
        void updateSharedItemFields(activeSharedList.id, editingId, {
          te,
          en,
          qty,
          price: Number(price) || 0,
          cat: category,
        }).catch((err) => {
          appLogger.warn('SharedList', 'Failed updating shared item details', { error: err });
          showToast(lang === 'te' ? 'ఐటమ్ అప్‌డేట్ కాలేదు' : 'Unable to save shared item.');
        });
        void recordUserActivity({
          type: 'item_edited',
          action: 'Shared grocery item edited',
          details: `Updated "${en || te}" (${qty}) in shared list`,
          monthKey: effectiveMonthKey,
        }).catch(() => {});
        showToast(lang === 'te' ? `${te || en} నవీకరించబడింది!` : `${en || te} updated!`);
        return true;
      }

      const nextItems = localItems.map((item) =>
        item.id === editingId
          ? {
              ...item,
              te,
              en,
              qty,
              price: Number(price) || 0,
              cat: category,
            }
          : item
      );
      if (persistLocalItems(nextItems)) {
        showToast(lang === 'te' ? `${te || en} నవీకరించబడింది!` : `${en || te} updated!`);
        return true;
      }
      return false;
    },
    [
      activeSharedList,
      effectiveMonthKey,
      handleAddOrUpdateItem,
      lang,
      localItems,
      persistLocalItems,
      showToast,
      user,
    ]
  );

  const handleTogglePurchased = useCallback(
    (id: string) => {
      if (activeSharedList) {
        const target = liveItems.find((i) => i.id === id);
        if (target) {
          const nextPurchased = !target.purchased;
          void updateSharedItemFields(activeSharedList.id, id, {
            purchased: nextPurchased,
          }).catch((err) => {
            appLogger.warn('SharedList', 'Failed toggling purchased flag', { error: err });
            showToast(lang === 'te' ? 'స్థితి మార్చలేకపోయాము' : 'Unable to sync status.');
          });
          void recordUserActivity({
            type: 'item_purchased',
            action: nextPurchased ? 'Item marked as purchased' : 'Purchase status updated',
            details: `${nextPurchased ? 'Marked' : 'Unmarked'} "${target.en || target.te}" in shared list`,
            monthKey: effectiveMonthKey,
          }).catch(() => {});
        }
        return;
      }
      const nextItems = localItems.map((item) =>
        item.id === id ? { ...item, purchased: !item.purchased } : item
      );
      persistLocalItems(nextItems);
    },
    [activeSharedList, effectiveMonthKey, lang, liveItems, localItems, persistLocalItems, showToast]
  );

  const handleUpdateQty = useCallback(
    (id: string, qty: string) => {
      if (activeSharedList) {
        const target = liveItems.find((i) => i.id === id);
        void updateSharedItemFields(activeSharedList.id, id, { qty }).catch((err) => {
          appLogger.warn('SharedList', 'Failed updating shared quantity', { error: err });
          showToast(lang === 'te' ? 'పరిమాణం సింక్ కాలేదు' : 'Unable to sync quantity.');
        });
        void recordUserActivity({
          type: 'item_edited',
          action: 'Grocery item edited',
          details: `Updated quantity for "${target?.en || target?.te || 'item'}" to ${qty}`,
          monthKey: effectiveMonthKey,
        }).catch(() => {});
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
    [activeSharedList, effectiveMonthKey, lang, liveItems, localItems, persistLocalItems, showToast]
  );

  const handleUpdatePrice = useCallback(
    (id: string, price: number) => {
      if (activeSharedList) {
        const target = liveItems.find((i) => i.id === id);
        void updateSharedItemFields(activeSharedList.id, id, { price }).catch((err) => {
          appLogger.warn('SharedList', 'Failed updating shared item price', { error: err });
          showToast(lang === 'te' ? 'ధర సింక్ కాలేదు' : 'Unable to sync price.');
        });
        void recordUserActivity({
          type: 'item_edited',
          action: 'Grocery item edited',
          details: `Updated price for "${target?.en || target?.te || 'item'}" to ₹${price}`,
          monthKey: effectiveMonthKey,
        }).catch(() => {});
        return;
      }
      const nextItems = localItems.map((item) =>
        item.id === id ? { ...item, price } : item
      );
      persistLocalItems(nextItems);
    },
    [activeSharedList, effectiveMonthKey, lang, liveItems, localItems, persistLocalItems, showToast]
  );

  const handleDeleteItem = useCallback(
    (id: string) => {
      if (activeSharedList) {
        const target = liveItems.find((i) => i.id === id);
        void deleteSharedItem(activeSharedList.id, id)
          .then(() => {
            showToast(lang === 'te' ? 'ఐటమ్ తొలగించబడింది' : 'Item removed');
          })
          .catch((err) => {
            appLogger.warn('SharedList', 'Failed deleting shared item', { error: err });
            showToast(
              lang === 'te'
                ? 'యజమాని మాత్రమే వస్తువులను తొలగించగలరు'
                : 'Unable to delete item. Only the list owner can delete items.'
            );
          });
        void recordUserActivity({
          type: 'item_deleted',
          action: 'Grocery item deleted',
          details: `Deleted "${target?.en || target?.te || 'item'}" from shared list`,
          monthKey: effectiveMonthKey,
        }).catch(() => {});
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
    [activeSharedList, effectiveMonthKey, lang, liveItems, localItems, persistLocalItems, showToast]
  );

  const handleMarkAllPurchased = useCallback(() => {
    if (activeSharedList) {
      void Promise.all(
        liveItems
          .filter((i) => !i.purchased)
          .map((i) => updateSharedItemFields(activeSharedList.id, i.id, { purchased: true }))
      )
        .then(() => {
          showToast(lang === 'te' ? 'అన్నీ కొన్నట్లు గుర్తించబడ్డాయి' : 'All items marked purchased');
        })
        .catch((err) => {
          appLogger.warn('SharedList', 'Batch mark purchased failed', { error: err });
          showToast(lang === 'te' ? 'సింక్ లోపం' : 'Some items could not be updated.');
        });
      return;
    }
    const nextItems = localItems.map((i) => ({ ...i, purchased: true }));
    if (persistLocalItems(nextItems)) {
      showToast(lang === 'te' ? 'అన్నీ కొన్నట్లు గుర్తించబడ్డాయి' : 'All items marked purchased');
    }
  }, [activeSharedList, lang, liveItems, localItems, persistLocalItems, showToast]);

  const handleUnmarkAll = useCallback(() => {
    if (activeSharedList) {
      void Promise.all(
        liveItems
          .filter((i) => i.purchased)
          .map((i) => updateSharedItemFields(activeSharedList.id, i.id, { purchased: false }))
      )
        .then(() => {
          showToast(lang === 'te' ? 'అన్నీ అన్‌మార్క్ చేయబడ్డాయి' : 'All items unmarked');
        })
        .catch((err) => {
          appLogger.warn('SharedList', 'Batch unmark failed', { error: err });
          showToast(lang === 'te' ? 'సింక్ లోపం' : 'Some items could not be updated.');
        });
      return;
    }
    const nextItems = localItems.map((i) => ({ ...i, purchased: false }));
    if (persistLocalItems(nextItems)) {
      showToast(lang === 'te' ? 'అన్నీ అన్‌మార్క్ చేయబడ్డాయి' : 'All items unmarked');
    }
  }, [activeSharedList, lang, liveItems, localItems, persistLocalItems, showToast]);

  const handleClearPurchased = useCallback(() => {
    if (activeSharedList) {
      void Promise.all(
        liveItems.filter((i) => i.purchased).map((i) => deleteSharedItem(activeSharedList.id, i.id))
      )
        .then(() => {
          showToast(lang === 'te' ? 'కొన్న ఐటమ్స్ తొలగించబడ్డాయి' : 'Cleared purchased items');
        })
        .catch((err) => {
          appLogger.warn('SharedList', 'Clear completed shared items failed', { error: err });
          showToast(lang === 'te' ? 'కొన్నవి తొలగించలేకపోయాము' : 'Unable to clear items.');
        });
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
        void Promise.all(imported.map((item) => addSharedItem(activeSharedList.id, item)))
          .then(() => {
            showToast(
              lang === 'te'
                ? `${imported.length} సరుకులు దిగుమతి చేయబడ్డాయి!`
                : `Imported ${imported.length} items!`
            );
          })
          .catch((err) => {
            appLogger.warn('SharedList', 'Import to shared list failed', { error: err });
            showToast(lang === 'te' ? 'దిగుమతి విఫలమైంది' : 'Unable to import items.');
          });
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
      void recordUserActivity({
        type: 'pdf_exported',
        action: 'PDF exported',
        details: `Downloaded Shopping Checklist PDF (${result.fileName}) with ${items.length} item(s)`,
        monthKey: effectiveMonthKey,
      }).catch(() => {});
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
    void recordUserActivity({
      type: 'list_shared',
      action: 'List shared',
      details: `Shared ${effectiveMonthKey} grocery list (${items.length} item(s)) via WhatsApp`,
      monthKey: effectiveMonthKey,
    }).catch(() => {});
  }, [activeSharedList, effectiveBudget, effectiveMonthKey, items, lang]);

  // Firebase Auth & Sync Handlers
  const handleSignInGoogle = async () => {
    if (!auth || !googleProvider) {
      showToast(
        lang === 'te'
          ? 'Firebase సెటప్ చేయబడలేదు (VITE_FIREBASE_API_KEY అవసరం).'
          : 'Google Sign-In is not configured (VITE_FIREBASE_API_KEY missing).'
      );
      return;
    }
    setIsBusySync(true);
    try {
      await signInWithPopup(auth, googleProvider);
      showToast(lang === 'te' ? 'Google సైన్ ఇన్ పూర్తయింది!' : 'Signed in with Google!');
    } catch (error) {
      appLogger.warn('Auth', 'Google sign-in failed or cancelled', { error });
      showToast(lang === 'te' ? 'సైన్ ఇన్ విఫలమైంది' : 'Google sign-in failed or cancelled.');
    } finally {
      setIsBusySync(false);
    }
  };

  const handleSignOut = async () => {
    if (auth) {
      await signOut(auth);
    }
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
      setSharedListNotice(null);
      setActiveSharedListId(created.listId);
      void recordUserActivity({
        type: 'list_created',
        action: 'Live family list created',
        details: `Created live shared family grocery list "${title}"`,
        monthKey,
      }).catch(() => {});
      showToast(
        lang === 'te'
          ? 'లైవ్ ఫ్యామిలీ చెక్‌లిస్ట్ సిద్ధమైంది!'
          : 'Live family checklist created!'
      );
    } catch (error) {
      appLogger.error('SharedList', 'Create live shared list failed', { error });
      showToast('Failed to create live shared list.');
    } finally {
      setIsBusySync(false);
    }
  };

  const handleJoinByLinkInput = async (rawUrlOrId: string) => {
    if (!user) return;
    setIsBusySync(true);
    setSharedListNotice(null);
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
      appLogger.warn('SharedList', 'Join by invite link failed', { error });
      const msg =
        lang === 'te'
          ? 'ఇన్వైట్ లింక్ గడువు ముగిసింది, ఆపివేయబడింది లేదా చెల్లదు.'
          : 'Unable to join: invite link may be invalid, expired, or paused.';
      setSharedListNotice({ type: 'error', message: msg });
      showToast(msg);
    } finally {
      setIsBusySync(false);
    }
  };

  const pendingCount = items.filter((i) => !i.purchased).length;

  const pageHeading = useMemo(() => {
    switch (activeTab) {
      case 'home':
        return lang === 'te' ? 'హోమ్' : 'Home';
      case 'list':
        return lang === 'te' ? 'నా సరుకుల జాబితా' : 'My Grocery List';
      case 'history':
        return lang === 'te' ? 'చరిత్ర' : 'History';
      case 'profile':
        return lang === 'te' ? 'ప్రొఫైల్' : 'Profile';
    }
  }, [activeTab, lang]);

  const handleToggleLanguage = useCallback(() => {
    setLang((prev) => {
      const next = prev === 'te' ? 'en' : 'te';
      void recordUserActivity({
        type: 'language_changed',
        action: 'Language preference changed',
        details: `Switched display language from ${prev === 'te' ? 'Telugu' : 'English'} to ${
          next === 'te' ? 'Telugu' : 'English'
        }`,
      }).catch(() => {});
      return next;
    });
  }, []);

  const handleOpenAdminAccess = useCallback(() => {
    window.history.pushState({}, '', '/admin');
    setIsAdminRoute(true);
  }, []);

  const handleExitAdmin = useCallback(() => {
    window.history.pushState({}, '', '/');
    setIsAdminRoute(false);
  }, []);

  // Dedicated Admin Dashboard Experience (/admin) — completely isolated from normal users
  if (isAdminRoute) {
    return <AdminDashboardView onExitAdmin={handleExitAdmin} />;
  }

  // Startup Session Validation Loading Screen (prevents flashing login page before verification)
  if (!sessionChecked) {
    return (
      <div
        role="status"
        aria-live="polite"
        className="ios-ambient-bg min-h-screen flex flex-col text-[#0E1525] dark:text-[#F6F8FC]"
      >
        <div className="flex-1 flex flex-col items-center justify-center gap-5 p-6">
          <BrandLogo size="xl" />
          <div className="flex items-center gap-2.5 text-sm font-semibold text-[#0E1525] dark:text-[#F6F8FC]">
            <span
              className="w-4 h-4 rounded-full border-2 border-[#16A34A] dark:border-[#28C75E] border-t-transparent animate-spin"
              aria-hidden="true"
            />
            <span>
              {lang === 'te' ? 'మీ ఖాతా సెషన్‌ను పరిశీలిస్తున్నాము...' : 'Checking your session...'}
            </span>
          </div>
          <div className="w-full max-w-sm space-y-2.5 mt-2" aria-hidden="true">
            <div className="h-14 rounded-[20px] ios-glass animate-pulse" />
            <div className="grid grid-cols-3 gap-2">
              <div className="h-16 rounded-[16px] ios-glass animate-pulse" />
              <div className="h-16 rounded-[16px] ios-glass animate-pulse" />
              <div className="h-16 rounded-[16px] ios-glass animate-pulse" />
            </div>
          </div>
        </div>
        <AppFooter />
      </div>
    );
  }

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
            className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 max-w-[90vw] px-5 py-3 rounded-full bg-[#1C1C1E]/88 dark:bg-white/90 text-white dark:text-[#0E1525] backdrop-blur-xl border border-white/15 dark:border-black/10 text-sm font-medium shadow-xl text-center"
          >
            {toastMessage}
          </div>
        )}
      </>
    );
  }

  return (
    <>
      <div className="no-print ios-ambient-bg min-h-screen flex flex-col text-[#0E1525] dark:text-[#F6F8FC]">
        {/* Slim Sticky Frosted Liquid Glass Header */}
        <header className="sticky top-0 z-30 h-14 ios-glass-header">
          <div className="max-w-5xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-3">
            {/* Brand Logo + Name */}
            <button
              type="button"
              onClick={() => {
                setActiveTab('home');
                setSelectedCategoryId(null);
                setSearchQuery('');
              }}
              className="inline-flex items-center gap-2.5 text-base sm:text-lg font-bold tracking-tight text-[#0E1525] dark:text-[#F6F8FC] whitespace-nowrap shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#189942] dark:focus-visible:ring-[#5CE087] rounded-xl"
            >
              <BrandLogo size="sm" />
              <span>{lang === 'te' ? 'మన కిరాణా' : 'Mana Grocery'}</span>
            </button>

            {/* Right Slot: Language Toggle + Dark Mode Toggle */}
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleToggleLanguage}
                aria-label="Toggle language between Telugu and English"
                className="min-h-[38px] px-3 rounded-full ios-btn-glass text-xs font-semibold text-[#0E1525] dark:text-[#F6F8FC] inline-flex items-center gap-1.5 hover:border-[#16883B]/40 dark:hover:border-[#5CE087]/45 transition-all whitespace-nowrap shrink-0 active:scale-[0.97]"
              >
                <Languages className="w-3.5 h-3.5 text-[#16A34A] dark:text-[#5CE087]" aria-hidden="true" />
                <span id="lang-toggle-label">
                  {lang === 'te' ? 'తెలుగు / EN' : 'English / తెలుగు'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setIsDark((prev) => !prev)}
                aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
                className="min-w-[38px] min-h-[38px] rounded-full ios-btn-glass text-[#0E1525] dark:text-[#F6F8FC] inline-flex items-center justify-center hover:border-[#16883B]/40 dark:hover:border-[#5CE087]/45 transition-all shrink-0 active:scale-[0.97]"
              >
                {isDark ? (
                  <Sun className="w-4 h-4 text-[#FF9F0A]" aria-hidden="true" />
                ) : (
                  <Moon className="w-4 h-4 text-[#157A33] dark:text-[#5CE087]" aria-hidden="true" />
                )}
              </button>
            </div>
          </div>
        </header>

        {/* Main Workspace */}
        <main className="flex-1 max-w-5xl w-full mx-auto px-3.5 sm:px-6 pt-3 sm:pt-4 pb-6 flex flex-col gap-3.5">
          {/* Contextual Screen Title (skipped on Home & Profile since they render dedicated headers) */}
          {activeTab !== 'home' && activeTab !== 'profile' && (
            <section className="flex items-center justify-between gap-3 border-b border-black/[0.06] dark:border-white/[0.08] pb-3">
              <div className="min-w-0">
                <h1 className="text-2xl sm:text-[28px] font-bold tracking-tight text-[#0E1525] dark:text-[#F6F8FC] break-words leading-tight">
                  {pageHeading}
                </h1>
                <p className="text-xs sm:text-[13px] text-[#465066] dark:text-[#B4BDD0] mt-0.5 tabular-nums break-words">
                  {activeSharedList
                    ? activeSharedList.title
                    : formatMonthLabel(monthKey, lang)}{' '}
                  ·{' '}
                  {lang === 'te'
                    ? `${items.length} వస్తువులు (${pendingCount} కొనవలసినవి)`
                    : `${items.length} items (${pendingCount} pending)`}
                </p>
              </div>
            </section>
          )}

          {/* Offline Mode / Pending Session Revalidation Banner */}
          {(!isOnline || (sessionPendingOffline && !accountUser)) && (
            <div className="rounded-[20px] bg-[#FF9500]/12 dark:bg-[#FF9F0A]/18 backdrop-blur-xl border border-[#FF9500]/30 dark:border-[#FF9F0A]/35 px-4 py-3 flex items-center justify-between gap-2 text-xs font-semibold text-[#8A4A00] dark:text-[#FFD48A]">
              <div className="flex items-center gap-2">
                <WifiOff className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>
                  {!isOnline
                    ? lang === 'te'
                      ? 'ఆఫ్‌లైన్ మోడ్ — మీ సేవ్ చేసిన సరుకుల జాబితా అందుబాటులో ఉంది. ఇంటర్నెట్ వచ్చినప్పుడు సెషన్ & అప్‌డేట్లు తనిఖీ చేయబడతాయి.'
                      : 'Offline Mode — Your saved grocery lists remain available. Your session will re-verify automatically when back online.'
                    : lang === 'te'
                    ? 'నెట్‌వర్క్ సమస్య కారణంగా సెషన్ తనిఖీ పెండింగ్‌లో ఉంది. మళ్లీ ప్రయత్నించండి.'
                    : 'Connection interrupted while verifying your session. Retry when ready.'}
                </span>
              </div>
              {isOnline && sessionPendingOffline && !accountUser && (
                <button
                  type="button"
                  onClick={() => void validateUserSession({ retryTransient: true })}
                  className="shrink-0 px-3 py-1.5 rounded-full bg-[#C93400] dark:bg-[#FF9F0A] text-white dark:text-[#0E1525] text-xs font-bold hover:opacity-90"
                >
                  {lang === 'te' ? 'మళ్లీ ప్రయత్నించండి' : 'Retry'}
                </button>
              )}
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
            <div className="rounded-[22px] ios-glass-tint p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <p className="text-sm font-semibold text-[#157A33] dark:text-[#5CE087]">
                {lang === 'te'
                  ? 'కుటుంబ సభ్యుల లైవ్ కిరాణా జాబితాలో చేరడానికి Google తో సైన్ ఇన్ చేయండి.'
                  : 'Sign in with Google to open and sync the shared family grocery checklist.'}
              </p>
              <button
                type="button"
                onClick={() => void handleSignInGoogle()}
                className="min-h-[44px] px-4 rounded-full ios-btn-primary text-xs font-bold shrink-0"
              >
                Sign in with Google
              </button>
            </div>
          )}

          {/* Global Shared List Error / Notice when user lands outside My List */}
          {sharedListNotice && activeTab !== 'list' && (
            <div
              role="status"
              className={`rounded-[20px] backdrop-blur-xl border p-3.5 flex items-start justify-between gap-3 text-xs sm:text-sm ${
                sharedListNotice.type === 'error'
                  ? 'ios-badge-danger border backdrop-blur-md'
                  : 'ios-glass-tint text-[#157A33] dark:text-[#5CE087]'
              }`}
            >
              <p className="font-medium leading-relaxed break-words">{sharedListNotice.message}</p>
              <button
                type="button"
                onClick={() => setSharedListNotice(null)}
                className="min-h-[36px] px-3 rounded-full font-semibold shrink-0 hover:bg-black/5 dark:hover:bg-white/10"
              >
                {lang === 'te' ? 'సరే' : 'Dismiss'}
              </button>
            </div>
          )}

          {/* Active Tab Screen */}
          {activeTab === 'home' && (
            <HomeView
              lang={lang}
              monthKey={effectiveMonthKey}
              items={items}
              userName={accountUser?.name}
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
              onOpenCustomModal={() => {
                setEditingItem(null);
                setIsCustomModalOpen(true);
              }}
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
              isSyncingSharedList={isSyncingSharedList}
              sharedListNotice={sharedListNotice}
              onDismissSharedNotice={() => setSharedListNotice(null)}
              onSelectLocalList={() => {
                setSharedListNotice(null);
                setActiveSharedListId(null);
              }}
              onSelectLiveList={(id) => {
                setSharedListNotice(null);
                setActiveSharedListId(id);
              }}
              onChangeMonth={(delta) => setMonthKey((prev) => shiftMonthKey(prev, delta))}
              onUpdateBudget={handleUpdateBudget}
              onTogglePurchased={handleTogglePurchased}
              onUpdateQty={handleUpdateQty}
              onUpdatePrice={handleUpdatePrice}
              onEditItem={(item) => {
                setEditingItem(item);
                setIsCustomModalOpen(true);
              }}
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
              onOpenCustomModal={() => {
                setEditingItem(null);
                setIsCustomModalOpen(true);
              }}
            />
          )}

          {activeTab === 'history' && (
            <HistoryView
              lang={lang}
              user={accountUser}
              accountScopeId={accountScopeId}
              onOpenMonthInList={(mk) => {
                setMonthKey(mk);
                setActiveSharedListId(null);
                setActiveTab('list');
              }}
              onReAddItem={(te, en, qty, price, category) =>
                handleAddOrUpdateItem(te, en, qty, price, category)
              }
              onGoToHome={() => {
                setSelectedCategoryId(null);
                setSearchQuery('');
                setActiveTab('home');
              }}
            />
          )}

          {activeTab === 'profile' && (
            <ProfileView
              lang={lang}
              isDark={isDark}
              user={accountUser}
              versionInfo={versionInfo}
              versionCheckStatus={versionCheckStatus}
              versionCheckError={versionCheckError}
              isUpdatingApp={isUpdatingApp}
              swNeedRefresh={swNeedRefresh}
              notificationPrefs={notificationPrefs}
              resetToken={resetToken}
              onClearResetToken={() => {
                setResetToken(null);
                window.history.replaceState({}, '', window.location.pathname);
              }}
              onUserChanged={(nextUser) => {
                accountUserRef.current = nextUser;
                setAccountUser(nextUser);
                if (nextUser) {
                  loggedOutLockRef.current = false;
                  setNotificationPrefs(nextUser.notificationPrefs);
                  saveLocalNotificationPrefs(nextUser.notificationPrefs);
                  window.history.replaceState({ mgAuth: 'authenticated', tab: 'profile' }, '', '/');
                }
              }}
              onLogoutUser={handleUserLogout}
              onPrefsChanged={(prefs) => {
                setNotificationPrefs(prefs);
                saveLocalNotificationPrefs(prefs);
              }}
              onToggleLang={handleToggleLanguage}
              onToggleDark={() => setIsDark((prev) => !prev)}
              onOpenAdminAccess={handleOpenAdminAccess}
              onCheckUpdates={handleCheckUpdatesNow}
              onUpdateAppNow={handleUpdateNow}
              onNotify={showToast}
            />
          )}
        </main>

        <AppFooter className="mb-[calc(5.2rem+env(safe-area-inset-bottom))]" />

        {/* Floating iPhone Liquid Glass Bottom Dock */}
        <nav
          aria-label={lang === 'te' ? 'బాటమ్ నావిగేషన్' : 'Bottom navigation'}
          className="fixed bottom-0 left-0 right-0 z-40 pointer-events-none px-3 sm:px-6 pb-[max(0.6rem,env(safe-area-inset-bottom))]"
        >
          <div className="pointer-events-auto ios-glass-dock max-w-md sm:max-w-xl mx-auto w-full rounded-[28px] p-1.5 grid grid-cols-4 items-stretch gap-1">
            {(
              [
                { id: 'home', label: lang === 'te' ? 'హోమ్' : 'Home', Icon: Home },
                {
                  id: 'list',
                  label: lang === 'te' ? 'నా జాబితా' : 'My List',
                  Icon: ListChecks,
                },
                { id: 'history', label: lang === 'te' ? 'చరిత్ర' : 'History', Icon: HistoryIcon },
                { id: 'profile', label: lang === 'te' ? 'ప్రొఫైల్' : 'Profile', Icon: UserIcon },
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
                  className={`min-h-[48px] w-full rounded-[22px] flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1.5 px-1 sm:px-2.5 py-1.5 text-xs sm:text-xs font-semibold transition-all duration-150 active:scale-[0.96] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#189942] dark:focus-visible:ring-[#5CE087] ${
                    active
                      ? 'bg-[#189942]/14 text-[#157A33] shadow-[0_2px_10px_rgba(22,136,59,0.12),inset_0_1px_0_rgba(255,255,255,0.75)] dark:bg-[#24B856]/26 dark:text-[#86EFAC] dark:shadow-[0_2px_12px_rgba(36,184,86,0.20),inset_0_1px_0_rgba(255,255,255,0.22)]'
                      : 'text-[#465066] dark:text-[#B4BDD0] hover:bg-black/[0.04] dark:hover:bg-white/[0.06]'
                  }`}
                >
                  <span className="relative inline-flex shrink-0">
                    <Icon className="w-[18px] h-[18px] shrink-0" aria-hidden="true" />
                    {id === 'list' && items.length > 0 && (
                      <span
                        className="pointer-events-none absolute -top-2 -right-3.5 min-w-[16px] h-4 px-1 rounded-full bg-[#16A34A] text-white dark:bg-[#28C75E] text-[10px] font-bold inline-flex items-center justify-center tabular-nums shadow-sm"
                        aria-hidden="true"
                      >
                        {items.length > 99 ? '99+' : items.length}
                      </span>
                    )}
                    {id === 'profile' && (versionInfo?.updateAvailable || swNeedRefresh) && (
                      <span
                        className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-[#FF3B30]"
                        aria-hidden="true"
                      />
                    )}
                  </span>
                  <span className="max-w-full leading-tight text-center break-words">{label}</span>
                </button>
              );
            })}
          </div>
        </nav>

        {/* Add / Edit Grocery Item Modal */}
        <CustomItemModal
          isOpen={isCustomModalOpen}
          lang={lang}
          editingItem={editingItem}
          onClose={() => {
            setIsCustomModalOpen(false);
            setEditingItem(null);
          }}
          onSave={handleSaveModalItem}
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
            try {
              await updateSharedListSettings(activeSharedList.id, { shareEnabled: enabled });
              showToast(enabled ? 'Share link activated' : 'Share link paused');
            } catch (err) {
              appLogger.warn('SharedList', 'Toggle share state failed', { error: err });
              showToast('Unable to update share link settings.');
            }
          }}
          onUpdateLiveExpiry={async (days) => {
            if (!activeSharedList) return;
            try {
              await updateSharedListSettings(activeSharedList.id, { expiresInDays: days });
              showToast(`Link extended for ${days} days`);
            } catch (err) {
              appLogger.warn('SharedList', 'Extend invite expiry failed', { error: err });
              showToast('Unable to extend link expiration.');
            }
          }}
          onRegenerateInvite={async () => {
            if (!activeSharedList) return;
            try {
              await updateSharedListSettings(activeSharedList.id, {
                inviteCode: createInviteToken(),
              });
              showToast('Invite code reset. Old links will no longer grant access.');
            } catch (err) {
              appLogger.warn('SharedList', 'Reset invite code failed', { error: err });
              showToast('Unable to reset invite code.');
            }
          }}
          onRemoveMember={async (memberUid) => {
            if (!activeSharedList) return;
            try {
              await removeSharedMember(activeSharedList.id, memberUid);
              showToast('Family member removed');
            } catch (err) {
              appLogger.warn('SharedList', 'Remove member failed', { error: err });
              showToast('Unable to remove family member.');
            }
          }}
          onJoinByLinkInput={handleJoinByLinkInput}
        />

        {/* Toast Notification */}
        {toastMessage && (
          <div
            id="toast"
            role="status"
            aria-live="polite"
            className="fixed bottom-[calc(6rem+env(safe-area-inset-bottom))] left-1/2 -translate-x-1/2 z-50 max-w-[90vw] px-5 py-3 rounded-full bg-[#1C1C1E]/88 dark:bg-white/92 text-white dark:text-[#0E1525] backdrop-blur-xl border border-white/15 dark:border-black/10 text-sm font-medium shadow-xl text-center"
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
