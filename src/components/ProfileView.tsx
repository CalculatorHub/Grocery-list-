import { ChangeEvent, FormEvent, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Bell,
  Camera,
  CheckCircle2,
  ChevronRight,
  Download,
  Eye,
  EyeOff,
  FileText,
  KeyRound,
  Languages,
  ListChecks,
  Lock,
  LogIn,
  LogOut,
  Mail,
  Moon,
  RefreshCw,
  Settings,
  Shield,
  ShieldCheck,
  ShoppingBag,
  Sun,
  Trash2,
  User as UserIcon,
  UserPlus,
} from 'lucide-react';
import {
  changeUserPassword,
  confirmPasswordReset,
  deleteAccount,
  fetchAllUserCloudLists,
  loginUser,
  registerUser,
  reportAppDownload,
  requestPasswordReset,
  updateUserProfile,
} from '../services/apiClient';
import {
  getNotificationPermissionState,
  isPushNotificationActuallyActive,
  requestBrowserNotificationPermission,
} from '../services/pushNotifications';
import {
  CLIENT_APP_VERSION,
  CLIENT_BUILD_NUMBER,
  CLIENT_COMMIT,
  NotificationPrefs,
  UserAccountProfile,
  VersionCheckResult,
  VersionCheckStatus,
} from '../types/appSecurity';
import { GroceryItem, LanguageCode } from '../types/grocery';
import { detectClientDeviceDetails, getOrCreateDeviceId } from '../utils/deviceDetection';
import {
  formatMonthLabel,
  listLocalMonthSummaries,
  saveMonthlyBudget,
  saveStoredItems,
} from '../utils/storage';

interface ProfileViewProps {
  lang: LanguageCode;
  isDark: boolean;
  user: UserAccountProfile | null;
  versionInfo: VersionCheckResult | null;
  versionCheckStatus: VersionCheckStatus;
  versionCheckError: string | null;
  isUpdatingApp: boolean;
  swNeedRefresh: boolean;
  notificationPrefs: NotificationPrefs;
  resetToken: string | null;
  onClearResetToken: () => void;
  onUserChanged: (user: UserAccountProfile | null) => void;
  onLogoutUser: () => Promise<void>;
  onPrefsChanged: (prefs: NotificationPrefs) => void;
  onOpenMonthInList: (monthKey: string) => void;
  onToggleLang: () => void;
  onToggleDark: () => void;
  onOpenAdminAccess: () => void;
  onCheckUpdates: () => Promise<void>;
  onUpdateAppNow: () => Promise<void>;
  onNotify: (msg: string) => void;
}

type AuthScreenMode = 'login' | 'register' | 'forgot' | 'reset';
type ProfileSubTab =
  | 'overview'
  | 'lists'
  | 'history'
  | 'edit'
  | 'password'
  | 'privacy'
  | 'account_settings';

function getPasswordChecks(pw: string) {
  return {
    minLen: pw.length >= 8,
    upper: /[A-Z]/.test(pw),
    lower: /[a-z]/.test(pw),
    digit: /\d/.test(pw),
    special: /[^A-Za-z0-9]/.test(pw),
  };
}

export function ProfileView({
  lang,
  isDark,
  user,
  versionInfo,
  versionCheckStatus,
  versionCheckError,
  isUpdatingApp,
  swNeedRefresh,
  notificationPrefs,
  resetToken,
  onClearResetToken,
  onUserChanged,
  onLogoutUser,
  onPrefsChanged,
  onOpenMonthInList,
  onToggleLang,
  onToggleDark,
  onOpenAdminAccess,
  onCheckUpdates,
  onUpdateAppNow,
  onNotify,
}: ProfileViewProps) {
  // Auth forms state (when logged out or resetting password)
  const [authMode, setAuthMode] = useState<AuthScreenMode>(resetToken ? 'reset' : 'login');
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showLoginPw, setShowLoginPw] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);

  const [regName, setRegName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regConfirmPassword, setRegConfirmPassword] = useState('');
  const [showRegPw, setShowRegPw] = useState(false);

  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotResult, setForgotResult] = useState<{
    message: string;
  } | null>(null);

  const [activeResetToken, setActiveResetToken] = useState(resetToken || '');
  const [resetNewPw, setResetNewPw] = useState('');
  const [resetConfirmPw, setResetConfirmPw] = useState('');
  const [showResetPw, setShowResetPw] = useState(false);

  // Authenticated Profile state
  const [subTab, setSubTab] = useState<ProfileSubTab>('overview');
  const [editName, setEditName] = useState(user?.name || '');
  const [editAvatarUrl, setEditAvatarUrl] = useState(user?.avatarUrl || '');
  const [curPw, setCurPw] = useState('');
  const [newPw, setNewPw] = useState('');
  const [confirmNewPw, setConfirmNewPw] = useState('');
  const [showChangePw, setShowChangePw] = useState(false);

  const [confirmLogoutOpen, setConfirmLogoutOpen] = useState(false);
  const [logoutError, setLogoutError] = useState<string | null>(null);
  const [logoutBusy, setLogoutBusy] = useState(false);

  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [deletePassword, setDeletePassword] = useState('');

  const [pushPermState, setPushPermState] = useState<NotificationPermission | 'unsupported'>(() =>
    getNotificationPermissionState()
  );

  const [cloudLists, setCloudLists] = useState<
    Record<string, { items: GroceryItem[]; monthlyBudget: number; updatedAt: string }>
  >({});
  const [loadingLists, setLoadingLists] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    if (resetToken) {
      setActiveResetToken(resetToken);
      setAuthMode('reset');
    }
  }, [resetToken]);

  useEffect(() => {
    if (user) {
      setEditName(user.name);
      setEditAvatarUrl(user.avatarUrl || '');
    }
  }, [user]);

  useEffect(() => {
    if (!user) {
      setCloudLists({});
      return;
    }
    let cancelled = false;
    setLoadingLists(true);
    void fetchAllUserCloudLists()
      .then((res) => {
        if (!cancelled) {
          setCloudLists(res.lists || {});
          // Mirror user's cloud lists into their isolated local scope for offline access
          Object.entries(res.lists || {}).forEach(([mk, rec]) => {
            if (Array.isArray(rec.items) && rec.items.length > 0) {
              saveStoredItems(mk, rec.items, user.id);
              saveMonthlyBudget(mk, rec.monthlyBudget, user.id);
            }
          });
        }
      })
      .catch(() => {
        // Offline fallback uses local scoped storage
      })
      .finally(() => {
        if (!cancelled) setLoadingLists(false);
      });
    return () => {
      cancelled = true;
    };
  }, [user]);

  const combinedMonthSummaries = useMemo(() => {
    if (!user) return [];
    const local = listLocalMonthSummaries(user.id);
    const mergedMap = new Map<
      string,
      {
        monthKey: string;
        items: GroceryItem[];
        monthlyBudget: number;
        purchasedCount: number;
        totalEstimatedCost: number;
        updatedAt?: string;
      }
    >();
    local.forEach((l) => mergedMap.set(l.monthKey, l));
    Object.entries(cloudLists).forEach(([mk, rec]) => {
      const items = rec.items || [];
      if (items.length === 0 && !mergedMap.has(mk)) return;
      mergedMap.set(mk, {
        monthKey: mk,
        items,
        monthlyBudget: rec.monthlyBudget ?? 5000,
        purchasedCount: items.filter((i) => i.purchased).length,
        totalEstimatedCost: items.reduce((sum, i) => sum + (Number(i.price) || 0), 0),
        updatedAt: rec.updatedAt,
      });
    });
    return Array.from(mergedMap.values()).sort((a, b) => b.monthKey.localeCompare(a.monthKey));
  }, [cloudLists, user]);

  const shoppingHistoryMonths = useMemo(
    () =>
      combinedMonthSummaries
        .map((m) => ({
          ...m,
          purchasedItems: m.items.filter((i) => i.purchased),
        }))
        .filter((m) => m.purchasedItems.length > 0),
    [combinedMonthSummaries]
  );

  const handleLoginSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    setBusy(true);
    try {
      const res = await loginUser({
        email: loginEmail.trim(),
        password: loginPassword,
        rememberMe,
      });
      onUserChanged(res.user);
      onPrefsChanged(res.user.notificationPrefs);
      setLoginPassword('');
      onNotify(
        lang === 'te' ? `స్వాగతం ${res.user.name}!` : `Welcome back, ${res.user.name}!`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to log in.');
    } finally {
      setBusy(false);
    }
  };

  const handleRegisterSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    const trimmedName = regName.trim();
    const trimmedEmail = regEmail.trim().toLowerCase();
    const emailRegex = /^[a-z0-9._%+\-]+@[a-z0-9.\-]+\.[a-z]{2,}$/;
    const pwChecks = getPasswordChecks(regPassword);

    if (trimmedName.length < 2) {
      setErrorMsg('Full name must be at least 2 characters.');
      return;
    }
    if (!emailRegex.test(trimmedEmail)) {
      setErrorMsg('Invalid email address. Please enter a valid email.');
      return;
    }
    if (
      !pwChecks.minLen ||
      !pwChecks.upper ||
      !pwChecks.lower ||
      !pwChecks.digit ||
      !pwChecks.special
    ) {
      setErrorMsg(
        'Password does not meet requirements. Include 8+ characters, uppercase, lowercase, number, and special character.'
      );
      return;
    }
    if (regPassword !== regConfirmPassword) {
      setErrorMsg('Passwords do not match.');
      return;
    }

    setBusy(true);
    try {
      const res = await registerUser({
        name: trimmedName,
        email: trimmedEmail,
        password: regPassword,
        confirmPassword: regConfirmPassword,
      });
      setSubTab('overview');
      setSuccessMsg(
        lang === 'te'
          ? 'నమోదు విజయవంతమైంది! మీ మన కిరాణా ఖాతా సిద్ధంగా ఉంది.'
          : 'Registration successful! Your Mana Grocery account is ready.'
      );
      onUserChanged(res.user);
      onPrefsChanged(res.user.notificationPrefs);
      setRegPassword('');
      setRegConfirmPassword('');
      onNotify(
        lang === 'te'
          ? 'ఖాతా విజయవంతంగా సృష్టించబడింది!'
          : 'Registration successful! Account created and signed in.'
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to create account.');
    } finally {
      setBusy(false);
    }
  };

  const handleForgotSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setForgotResult(null);
    setBusy(true);
    try {
      const res = await requestPasswordReset(forgotEmail.trim());
      setForgotResult({
        message: res.message,
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to send reset link.');
    } finally {
      setBusy(false);
    }
  };

  const handleResetPasswordSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    if (resetNewPw !== resetConfirmPw) {
      setErrorMsg('New password and confirm password do not match.');
      return;
    }
    setBusy(true);
    try {
      const res = await confirmPasswordReset({
        token: activeResetToken,
        newPassword: resetNewPw,
        confirmPassword: resetConfirmPw,
      });
      setResetNewPw('');
      setResetConfirmPw('');
      setActiveResetToken('');
      onClearResetToken();
      setAuthMode('login');
      setSuccessMsg(res.message);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to reset password.');
    } finally {
      setBusy(false);
    }
  };

  const handleAvatarFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      setErrorMsg('Please select a PNG, JPG, or WebP photo.');
      return;
    }
    if (file.size > 140 * 1024) {
      setErrorMsg('Please choose a profile photo under 140 KB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setEditAvatarUrl(reader.result);
        setErrorMsg(null);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSaveProfile = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    setBusy(true);
    try {
      const res = await updateUserProfile({
        name: editName.trim(),
        avatarUrl: editAvatarUrl,
      });
      onUserChanged(res.user);
      setSuccessMsg(lang === 'te' ? 'ప్రొఫైల్ నవీకరించబడింది!' : 'Profile updated successfully.');
      onNotify(lang === 'te' ? 'ప్రొఫైల్ సేవ్ అయింది' : 'Profile saved');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to update profile.');
    } finally {
      setBusy(false);
    }
  };

  const handleChangePassword = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    if (newPw !== confirmNewPw) {
      setErrorMsg('New password and confirm password do not match.');
      return;
    }
    setBusy(true);
    try {
      const res = await changeUserPassword({
        currentPassword: curPw,
        newPassword: newPw,
        confirmPassword: confirmNewPw,
      });
      setCurPw('');
      setNewPw('');
      setConfirmNewPw('');
      setSuccessMsg(res.message);
      onNotify(lang === 'te' ? 'పాస్‌వర్డ్ మార్చబడింది' : 'Password updated');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to change password.');
    } finally {
      setBusy(false);
    }
  };

  const handleTogglePref = async (key: keyof NotificationPrefs) => {
    setErrorMsg(null);
    const nextValue = key === 'pushEnabled' ? !pushActuallyActive : !notificationPrefs[key];
    const nextPrefs = { ...notificationPrefs, [key]: nextValue };

    if (key === 'pushEnabled') {
      const currentSupport = getNotificationPermissionState();
      setPushPermState(currentSupport);
      if (nextPrefs.pushEnabled) {
        if (currentSupport === 'unsupported') {
          onPrefsChanged({ ...notificationPrefs, pushEnabled: false });
          setErrorMsg('Browser push notifications are not supported on this device or WebView.');
          return;
        }
        if (currentSupport === 'denied') {
          onPrefsChanged({ ...notificationPrefs, pushEnabled: false });
          setErrorMsg(
            'Push notifications are blocked in your browser settings. Enable notification permissions to use push alerts.'
          );
          return;
        }
        const perm = await requestBrowserNotificationPermission();
        setPushPermState(perm);
        if (perm !== 'granted') {
          onPrefsChanged({ ...notificationPrefs, pushEnabled: false });
          setErrorMsg(
            perm === 'unsupported'
              ? 'Push notifications are not supported on this device.'
              : 'Notification permission was not granted.'
          );
          return;
        }
      }
    }

    const prevPrefs = notificationPrefs;
    onPrefsChanged(nextPrefs);
    if (user) {
      try {
        const res = await updateUserProfile({ notificationPrefs: nextPrefs });
        onUserChanged(res.user);
        onNotify(lang === 'te' ? 'సెట్టింగులు సేవ్ అయ్యాయి' : 'Preferences updated');
      } catch (err) {
        onPrefsChanged(prevPrefs);
        setErrorMsg(err instanceof Error ? err.message : 'Unable to save preference right now.');
      }
    }
  };

  const handleConfirmLogout = async () => {
    setLogoutError(null);
    setLogoutBusy(true);
    try {
      await onLogoutUser();
      setConfirmLogoutOpen(false);
      setSubTab('overview');
      setAuthMode('login');
      setCloudLists({});
      setEditName('');
      setEditAvatarUrl('');
      setCurPw('');
      setNewPw('');
      setConfirmNewPw('');
      setDeletePassword('');
      setConfirmDeleteOpen(false);
      setErrorMsg(null);
      setSuccessMsg(null);
      onNotify(lang === 'te' ? 'లాగ్ అవుట్ పూర్తయింది' : 'Logged out successfully.');
    } catch (err) {
      const message =
        err instanceof Error && err.message
          ? err.message
          : 'Logout failed. Please check your connection and try again.';
      setLogoutError(message);
    } finally {
      setLogoutBusy(false);
    }
  };

  const handleDeleteAccountSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setBusy(true);
    try {
      await deleteAccount(deletePassword);
      onUserChanged(null);
      setSubTab('overview');
      setAuthMode('login');
      setConfirmDeleteOpen(false);
      setDeletePassword('');
      onNotify('Your account and personal lists were permanently deleted.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to delete account.');
    } finally {
      setBusy(false);
    }
  };

  const deviceDetails = useMemo(() => detectClientDeviceDetails(), []);
  const isAndroidWebView = deviceDetails.installStatus === 'Android WebView';
  const effectiveUpdateAvailable = Boolean(versionInfo?.updateAvailable || swNeedRefresh);
  const pushActuallyActive = isPushNotificationActuallyActive(notificationPrefs.pushEnabled);

  const renderUpdatesCard = () => {
    const isChecking = versionCheckStatus === 'checking';
    const isError = versionCheckStatus === 'error';
    const hasUpdate = versionCheckStatus === 'update_available' || swNeedRefresh;
    const isUpToDate = versionCheckStatus === 'up_to_date' && !swNeedRefresh;

    const statusBadge = isChecking
      ? {
          text: 'Checking...',
          cls: 'bg-[#FEF3C7] text-[#92400E] dark:bg-[#3A2D11] dark:text-[#FCD34D]',
        }
      : isError
      ? {
          text: 'Check Failed',
          cls: 'bg-[#FEE2E2] text-[#B91C1C] dark:bg-[#421818] dark:text-[#FCA5A5]',
        }
      : hasUpdate
      ? {
          text: 'Update Available',
          cls: 'bg-[#FEF3C7] text-[#B45309] dark:bg-[#3A2D11] dark:text-[#FCD34D]',
        }
      : isUpToDate
      ? {
          text: 'Up to date',
          cls: 'bg-[#DCFCE7] text-[#087849] dark:bg-[#193827] dark:text-[#44C783]',
        }
      : {
          text: 'Not Checked',
          cls: 'bg-[#EEF3EF] text-[#526658] dark:bg-[#1B2C22] dark:text-[#96AB9C]',
        };

    return (
      <div className="rounded-2xl bg-white dark:bg-[#131F18] border border-slate-200/80 dark:border-[#23352A] p-4 sm:p-5 flex flex-col gap-3.5 shadow-[0_2px_12px_rgba(15,118,74,0.04)]">
        <div className="flex items-center justify-between gap-2.5">
          <div className="min-w-0">
            <h3 className="text-sm font-bold text-[#17251E] dark:text-[#E7EFE9] tracking-tight">
              {lang === 'te' ? 'యాప్ అప్‌డేట్లు (Application Updates)' : 'Application Updates'}
            </h3>
            <p className="text-[11px] text-[#526658] dark:text-[#96AB9C] mt-0.5">
              Mana Grocery
            </p>
          </div>
          <span className={`px-2.5 py-1 rounded-lg text-[11px] font-bold shrink-0 ${statusBadge.cls}`}>
            {statusBadge.text}
          </span>
        </div>

        <div className="rounded-xl bg-[#F7FAF8] dark:bg-[#16251C] border border-slate-200/70 dark:border-[#23372B] divide-y divide-slate-200/60 dark:divide-[#213328] text-xs overflow-hidden">
          <div className="px-3.5 py-2.5 flex items-center justify-between gap-2">
            <span className="text-[#526658] dark:text-[#96AB9C]">Installed version</span>
            <strong className="font-mono tabular-nums text-[#17251E] dark:text-[#E7EFE9]">
              v{CLIENT_APP_VERSION}
            </strong>
          </div>
          <div className="px-3.5 py-2.5 flex items-center justify-between gap-2">
            <span className="text-[#526658] dark:text-[#96AB9C]">Latest version</span>
            <strong className="font-mono tabular-nums text-[#0F764A] dark:text-[#44C783]">
              {isChecking
                ? 'Checking...'
                : isError
                ? 'Unavailable'
                : versionInfo?.latestVersion
                ? `v${versionInfo.latestVersion}`
                : '—'}
            </strong>
          </div>
          <div className="px-3.5 py-2.5 flex items-center justify-between gap-2">
            <span className="text-[#526658] dark:text-[#96AB9C]">Build & commit</span>
            <span className="font-mono tabular-nums text-[#425749] dark:text-[#B2C7B9]">
              #{versionInfo?.buildNumber || CLIENT_BUILD_NUMBER} ·{' '}
              {versionInfo?.commit || CLIENT_COMMIT}
            </span>
          </div>
          {versionInfo?.releaseDate && !isError && (
            <div className="px-3.5 py-2.5 flex items-center justify-between gap-2">
              <span className="text-[#526658] dark:text-[#96AB9C]">Release date</span>
              <span className="tabular-nums text-[#425749] dark:text-[#B2C7B9]">
                {versionInfo.releaseDate.slice(0, 10)}
              </span>
            </div>
          )}
        </div>

        {isChecking && (
          <p className="text-xs text-[#92400E] dark:text-[#FCD34D] font-medium">
            Checking for updates...
          </p>
        )}

        {isUpToDate && (
          <p className="text-xs text-[#0F764A] dark:text-[#44C783] font-medium">
            You are using the latest version.
          </p>
        )}

        {isError && (
          <div className="rounded-xl bg-[#FEF2F2] dark:bg-[#2A1212] border border-[#FECACA] dark:border-[#5B2121] p-3 text-xs text-[#B91C1C] dark:text-[#FCA5A5] flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{versionCheckError || 'Update check failed. Please try again.'}</span>
          </div>
        )}

        {hasUpdate && (
          <div className="rounded-xl bg-[#E8F6EE] dark:bg-[#13291D] border border-[#BFE4CE] dark:border-[#2A593F] p-3.5 space-y-2 text-xs">
            <p className="font-bold text-[#0F764A] dark:text-[#44C783]">
              New version available{versionInfo?.latestVersion ? ` (v${versionInfo.latestVersion})` : ''}.
            </p>
            {(versionInfo?.releaseNotesEn || versionInfo?.releaseNotesTe) && (
              <p className="text-[#425749] dark:text-[#B2C7B9] leading-relaxed">
                {lang === 'te' && versionInfo.releaseNotesTe
                  ? versionInfo.releaseNotesTe
                  : versionInfo.releaseNotesEn}
              </p>
            )}
            {isAndroidWebView && (
              <div className="rounded-lg bg-white/80 dark:bg-[#172B20] border border-[#CDE6D5] dark:border-[#284F39] p-2.5 text-[11px] text-[#425749] dark:text-[#B2C7B9] space-y-1">
                <p className="font-semibold text-[#17251E] dark:text-[#E7EFE9]">
                  Android APK Update Instructions:
                </p>
                {versionInfo?.apkDownloadUrl ? (
                  <ol className="list-decimal list-inside space-y-0.5">
                    <li>Tap Update Now below to download the new APK file.</li>
                    <li>Open the downloaded APK and allow installation if prompted.</li>
                    <li>Web updates refresh screens automatically; APK updates require reinstalling the APK.</li>
                  </ol>
                ) : (
                  <p>
                    Web improvements load automatically when refreshed. A new standalone APK file has not been published yet for direct download.
                  </p>
                )}
              </div>
            )}
          </div>
        )}

        <div className="flex flex-wrap gap-2 pt-0.5">
          <button
            type="button"
            disabled={isChecking || isUpdatingApp}
            onClick={() => void onCheckUpdates()}
            className="min-h-[42px] px-4 rounded-xl border border-[#BFE4CE] dark:border-[#2A593F] bg-[#F7FAF8] dark:bg-[#16251C] text-xs font-semibold text-[#0F764A] dark:text-[#44C783] inline-flex items-center justify-center gap-1.5 hover:bg-[#E8F6EE] dark:hover:bg-[#1B3325] transition-colors disabled:opacity-60 active:scale-[0.98]"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isChecking ? 'animate-spin' : ''}`} />
            <span>
              {isChecking
                ? 'Checking...'
                : isError
                ? 'Retry Update Check'
                : 'Check for Updates'}
            </span>
          </button>

          {effectiveUpdateAvailable && (!isAndroidWebView || Boolean(versionInfo?.apkDownloadUrl) || swNeedRefresh) && (
            isAndroidWebView && versionInfo?.apkDownloadUrl ? (
              <a
                href={versionInfo.apkDownloadUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => {
                  void reportAppDownload(getOrCreateDeviceId(), 'apk', CLIENT_APP_VERSION).catch(
                    () => {}
                  );
                }}
                className="min-h-[42px] px-4 rounded-xl bg-[#0F764A] hover:bg-[#0B5D3A] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 shadow-xs transition-colors active:scale-[0.98]"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Update Now (APK)</span>
              </a>
            ) : (
              <button
                type="button"
                disabled={isUpdatingApp}
                onClick={() => void onUpdateAppNow()}
                className="min-h-[42px] px-4 rounded-xl bg-[#0F764A] hover:bg-[#0B5D3A] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 shadow-xs transition-colors disabled:opacity-60 active:scale-[0.98]"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isUpdatingApp ? 'animate-spin' : ''}`} />
                <span>{isUpdatingApp ? 'Updating...' : 'Update Now'}</span>
              </button>
            )
          )}
        </div>
      </div>
    );
  };

  // =========================================================
  // RENDER 1: GUEST / LOGIN / REGISTER / FORGOT / RESET VIEW
  // =========================================================
  if (!user) {
    const regChecks = getPasswordChecks(regPassword);
    const resetChecks = getPasswordChecks(resetNewPw);

    return (
      <section className="max-w-lg mx-auto w-full flex flex-col gap-4 pb-6">
        <div className="rounded-2xl bg-white dark:bg-[#131F18] border border-slate-200/80 dark:border-[#23352A] shadow-[0_8px_28px_rgba(15,118,74,0.07)] overflow-hidden">
          {/* Compact Grocery Brand Header */}
          <div className="relative bg-gradient-to-br from-[#F3FAF6] via-[#E9F6EE] to-[#DCF1E4] dark:from-[#12241A] dark:via-[#162C20] dark:to-[#1B3728] px-5 pt-5 pb-7 overflow-hidden">
            <div
              className="absolute -right-8 -top-8 w-32 h-32 rounded-full bg-[#0F764A]/10 blur-2xl pointer-events-none"
              aria-hidden="true"
            />
            <div className="relative z-10 flex items-center justify-between gap-3">
              <div className="min-w-0 flex-1">
                <div className="inline-flex items-center gap-2.5">
                  <span className="w-9 h-9 rounded-xl bg-[#0F764A] text-white dark:bg-[#2EA066] dark:text-[#07160E] shadow-xs inline-flex items-center justify-center shrink-0">
                    <ShoppingBag className="w-4.5 h-4.5" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <h2 className="text-lg sm:text-xl font-extrabold tracking-tight text-[#0F764A] dark:text-[#44C783] leading-none">
                      Mana Grocery
                    </h2>
                    <p className="text-[11px] sm:text-xs font-medium text-[#3C5849] dark:text-[#A9C7B5] mt-1">
                      {lang === 'te'
                        ? 'తెలివిగా షాపింగ్ చేయండి · మన కిరాణా'
                        : 'Shop Smart. Live Better.'}
                    </p>
                  </div>
                </div>
                <p className="text-xs text-[#4B6657] dark:text-[#9BB8A6] mt-2.5 max-w-[225px] leading-relaxed">
                  {lang === 'te'
                    ? 'మీ నెలవారీ సరుకుల జాబితాలు & షాపింగ్ చరిత్రను సురక్షితంగా భద్రపరుచుకోండి.'
                    : 'Save your monthly grocery lists & shopping history privately across sessions.'}
                </p>
              </div>

              <div className="w-24 h-20 sm:w-32 sm:h-24 shrink-0 rounded-2xl overflow-hidden border border-white/80 dark:border-[#294A38] shadow-sm bg-white/80 dark:bg-[#182C21]">
                <img
                  src="/src/assets/images/login_grocery_bag_1796622971714.jpg"
                  alt="Fresh groceries overflowing from paper grocery bag"
                  className="w-full h-full object-cover"
                />
              </div>
            </div>
          </div>

          {/* Auth Form Sheet */}
          <div className="-mt-4 relative z-20 rounded-t-2xl bg-white dark:bg-[#131F18] px-5 sm:px-6 pt-5 pb-6 flex flex-col gap-4">
            {authMode !== 'reset' && (
              <div className="grid grid-cols-2 gap-1 bg-slate-100/90 dark:bg-[#15231B] border border-slate-200/80 dark:border-[#23352A] p-1 rounded-xl">
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode('login');
                    setErrorMsg(null);
                    setSuccessMsg(null);
                  }}
                  className={`min-h-[40px] rounded-lg text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 transition-all duration-200 ${
                    authMode === 'login' || authMode === 'forgot'
                      ? 'bg-white dark:bg-[#1E3628] text-[#0F764A] dark:text-[#44C783] shadow-xs ring-1 ring-slate-200/80 dark:ring-[#2C4B39]'
                      : 'text-[#526658] dark:text-[#9BB4A4] hover:text-[#17251E] dark:hover:text-white'
                  }`}
                >
                  <LogIn className="w-4 h-4" />
                  <span>{lang === 'te' ? 'లాగిన్ (Login)' : 'Login'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode('register');
                    setErrorMsg(null);
                    setSuccessMsg(null);
                  }}
                  className={`min-h-[40px] rounded-lg text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 transition-all duration-200 ${
                    authMode === 'register'
                      ? 'bg-white dark:bg-[#1E3628] text-[#0F764A] dark:text-[#44C783] shadow-xs ring-1 ring-slate-200/80 dark:ring-[#2C4B39]'
                      : 'text-[#526658] dark:text-[#9BB4A4] hover:text-[#17251E] dark:hover:text-white'
                  }`}
                >
                  <UserPlus className="w-4 h-4" />
                  <span>{lang === 'te' ? 'కొత్త ఖాతా' : 'Create Account'}</span>
                </button>
              </div>
            )}

            {errorMsg && (
              <div className="rounded-xl bg-[#FEF2F2] dark:bg-[#2A1212] border border-[#FECACA] dark:border-[#5B2121] p-3.5 text-xs sm:text-sm text-[#B91C1C] dark:text-[#FCA5A5]">
                {errorMsg}
              </div>
            )}
            {successMsg && (
              <div className="rounded-xl bg-[#E8F6EE] dark:bg-[#13291D] border border-[#BFE4CE] dark:border-[#2A593F] p-3.5 text-xs sm:text-sm text-[#0F764A] dark:text-[#44C783]">
                {successMsg}
              </div>
            )}

            {authMode === 'login' && (
              <form onSubmit={(e) => void handleLoginSubmit(e)} className="flex flex-col gap-4">
                <div>
                  <h3 className="text-lg sm:text-xl font-bold text-[#17251E] dark:text-[#E7EFE9] tracking-tight">
                    {lang === 'te' ? 'స్వాగతం! (Welcome Back)' : 'Welcome Back'}
                  </h3>
                  <p className="text-xs text-[#526658] dark:text-[#96AB9C] mt-0.5">
                    {lang === 'te'
                      ? 'మీ ఇమెయిల్ మరియు పాస్‌వర్డ్‌తో నేరుగా సైన్ ఇన్ చేయండి.'
                      : 'Sign in to continue your grocery journey.'}
                  </p>
                </div>

                <label className="flex flex-col gap-1.5">
                  <span className="text-xs font-semibold text-[#17251E] dark:text-[#E7EFE9]">
                    Email Address
                  </span>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-[#0F764A] dark:text-[#44C783] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="email"
                      required
                      value={loginEmail}
                      onChange={(e) => setLoginEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="w-full min-h-[46px] pl-10 pr-3.5 rounded-xl border border-slate-200 dark:border-[#253A2E] bg-[#F7FAF8] dark:bg-[#16241C] text-sm text-[#17251E] dark:text-[#E7EFE9] placeholder:text-[#7E9486] focus:outline-none focus:border-[#0F764A] focus:ring-3 focus:ring-[#0F764A]/15 dark:focus:border-[#34B373] dark:focus:ring-[#34B373]/20 transition-all"
                    />
                  </div>
                </label>

                <label className="flex flex-col gap-1.5">
                  <span className="text-xs font-semibold text-[#17251E] dark:text-[#E7EFE9]">
                    Password
                  </span>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-[#0F764A] dark:text-[#44C783] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type={showLoginPw ? 'text' : 'password'}
                      required
                      value={loginPassword}
                      onChange={(e) => setLoginPassword(e.target.value)}
                      placeholder="Enter your password"
                      className="w-full min-h-[46px] pl-10 pr-11 rounded-xl border border-slate-200 dark:border-[#253A2E] bg-[#F7FAF8] dark:bg-[#16241C] text-sm text-[#17251E] dark:text-[#E7EFE9] placeholder:text-[#7E9486] focus:outline-none focus:border-[#0F764A] focus:ring-3 focus:ring-[#0F764A]/15 dark:focus:border-[#34B373] dark:focus:ring-[#34B373]/20 transition-all"
                    />
                    <button
                      type="button"
                      aria-label={showLoginPw ? 'Hide password' : 'Show password'}
                      onClick={() => setShowLoginPw((v) => !v)}
                      className="absolute right-1.5 top-1/2 -translate-y-1/2 min-w-[38px] min-h-[38px] rounded-lg inline-flex items-center justify-center text-[#526658] hover:text-[#0F764A] dark:hover:text-[#44C783]"
                    >
                      {showLoginPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </label>

                <div className="flex items-center justify-between gap-2 text-xs">
                  <label className="inline-flex items-center gap-2 cursor-pointer text-[#425749] dark:text-[#B2C7B9] min-h-[32px]">
                    <input
                      type="checkbox"
                      checked={rememberMe}
                      onChange={(e) => setRememberMe(e.target.checked)}
                      className="w-4 h-4 accent-[#0F764A] rounded"
                    />
                    <span className="font-medium">Remember Me</span>
                  </label>

                  <button
                    type="button"
                    onClick={() => {
                      setAuthMode('forgot');
                      setForgotEmail(loginEmail);
                      setErrorMsg(null);
                      setSuccessMsg(null);
                      setForgotResult(null);
                    }}
                    className="font-semibold text-[#0F764A] dark:text-[#44C783] hover:underline min-h-[32px]"
                  >
                    Forgot Password?
                  </button>
                </div>

                <button
                  type="submit"
                  disabled={busy}
                  className="min-h-[48px] w-full rounded-xl bg-[#0F764A] hover:bg-[#0B5D3A] text-white dark:bg-[#2EA066] dark:hover:bg-[#38B274] dark:text-[#07160E] text-sm font-bold inline-flex items-center justify-center gap-2 shadow-[0_6px_18px_rgba(15,118,74,0.22)] transition-all disabled:opacity-60 active:scale-[0.99]"
                >
                  <LogIn className="w-4 h-4" />
                  <span>{busy ? 'Logging in...' : 'Login'}</span>
                </button>
              </form>
            )}

            {authMode === 'register' && (
              <form onSubmit={(e) => void handleRegisterSubmit(e)} className="flex flex-col gap-3.5">
                <div>
                  <h3 className="text-lg sm:text-xl font-bold text-[#17251E] dark:text-[#E7EFE9] tracking-tight">
                    {lang === 'te' ? 'కొత్త ఖాతా సృష్టించండి' : 'Create New Account'}
                  </h3>
                  <p className="text-xs text-[#526658] dark:text-[#96AB9C] mt-0.5">
                    Instant registration with email and password — no OTP verification needed.
                  </p>
                </div>

                <label className="flex flex-col gap-1.5">
                  <span className="text-xs font-semibold text-[#17251E] dark:text-[#E7EFE9]">
                    Full Name
                  </span>
                  <div className="relative">
                    <UserIcon className="w-4 h-4 text-[#0F764A] dark:text-[#44C783] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      required
                      minLength={2}
                      value={regName}
                      onChange={(e) => setRegName(e.target.value)}
                      placeholder="e.g. Lakshmi Narayana"
                      className="w-full min-h-[46px] pl-10 pr-3.5 rounded-xl border border-slate-200 dark:border-[#253A2E] bg-[#F7FAF8] dark:bg-[#16241C] text-sm text-[#17251E] dark:text-[#E7EFE9] placeholder:text-[#7E9486] focus:outline-none focus:border-[#0F764A] focus:ring-3 focus:ring-[#0F764A]/15 dark:focus:border-[#34B373] dark:focus:ring-[#34B373]/20 transition-all"
                    />
                  </div>
                </label>

                <label className="flex flex-col gap-1.5">
                  <span className="text-xs font-semibold text-[#17251E] dark:text-[#E7EFE9]">
                    Email Address
                  </span>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-[#0F764A] dark:text-[#44C783] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="email"
                      required
                      value={regEmail}
                      onChange={(e) => setRegEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="w-full min-h-[46px] pl-10 pr-3.5 rounded-xl border border-slate-200 dark:border-[#253A2E] bg-[#F7FAF8] dark:bg-[#16241C] text-sm text-[#17251E] dark:text-[#E7EFE9] placeholder:text-[#7E9486] focus:outline-none focus:border-[#0F764A] focus:ring-3 focus:ring-[#0F764A]/15 dark:focus:border-[#34B373] dark:focus:ring-[#34B373]/20 transition-all"
                    />
                  </div>
                </label>

                <label className="flex flex-col gap-1.5">
                  <span className="text-xs font-semibold text-[#17251E] dark:text-[#E7EFE9]">
                    Password
                  </span>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-[#0F764A] dark:text-[#44C783] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type={showRegPw ? 'text' : 'password'}
                      required
                      value={regPassword}
                      onChange={(e) => setRegPassword(e.target.value)}
                      placeholder="Create a strong password"
                      className="w-full min-h-[46px] pl-10 pr-11 rounded-xl border border-slate-200 dark:border-[#253A2E] bg-[#F7FAF8] dark:bg-[#16241C] text-sm text-[#17251E] dark:text-[#E7EFE9] placeholder:text-[#7E9486] focus:outline-none focus:border-[#0F764A] focus:ring-3 focus:ring-[#0F764A]/15 dark:focus:border-[#34B373] dark:focus:ring-[#34B373]/20 transition-all"
                    />
                    <button
                      type="button"
                      aria-label={showRegPw ? 'Hide password' : 'Show password'}
                      onClick={() => setShowRegPw((v) => !v)}
                      className="absolute right-1.5 top-1/2 -translate-y-1/2 min-w-[38px] min-h-[38px] rounded-lg inline-flex items-center justify-center text-[#526658] hover:text-[#0F764A] dark:hover:text-[#44C783]"
                    >
                      {showRegPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </label>

                {/* Password Strength Checklist */}
                <div className="rounded-xl bg-[#F4FAF6] dark:bg-[#15241C] border border-slate-200/80 dark:border-[#24372C] p-3 grid grid-cols-2 gap-1.5 text-[11px]">
                  {[
                    { ok: regChecks.minLen, label: '8+ characters' },
                    { ok: regChecks.upper, label: '1 uppercase (A-Z)' },
                    { ok: regChecks.lower, label: '1 lowercase (a-z)' },
                    { ok: regChecks.digit, label: '1 number (0-9)' },
                    { ok: regChecks.special, label: '1 special (!@#$%)' },
                  ].map((rule) => (
                    <span
                      key={rule.label}
                      className={`inline-flex items-center gap-1.5 ${
                        rule.ok
                          ? 'text-[#0F764A] dark:text-[#44C783] font-semibold'
                          : 'text-[#526658] dark:text-[#96AB9C]'
                      }`}
                    >
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                      <span>{rule.label}</span>
                    </span>
                  ))}
                </div>

                <label className="flex flex-col gap-1.5">
                  <span className="text-xs font-semibold text-[#17251E] dark:text-[#E7EFE9]">
                    Confirm Password
                  </span>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-[#0F764A] dark:text-[#44C783] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type={showRegPw ? 'text' : 'password'}
                      required
                      value={regConfirmPassword}
                      onChange={(e) => setRegConfirmPassword(e.target.value)}
                      placeholder="Re-enter password"
                      className="w-full min-h-[46px] pl-10 pr-3.5 rounded-xl border border-slate-200 dark:border-[#253A2E] bg-[#F7FAF8] dark:bg-[#16241C] text-sm text-[#17251E] dark:text-[#E7EFE9] placeholder:text-[#7E9486] focus:outline-none focus:border-[#0F764A] focus:ring-3 focus:ring-[#0F764A]/15 dark:focus:border-[#34B373] dark:focus:ring-[#34B373]/20 transition-all"
                    />
                  </div>
                </label>

                <button
                  type="submit"
                  disabled={busy}
                  className="min-h-[48px] w-full rounded-xl bg-[#0F764A] hover:bg-[#0B5D3A] text-white dark:bg-[#2EA066] dark:hover:bg-[#38B274] dark:text-[#07160E] text-sm font-bold inline-flex items-center justify-center gap-2 shadow-[0_6px_18px_rgba(15,118,74,0.22)] transition-all disabled:opacity-60 active:scale-[0.99]"
                >
                  <UserPlus className="w-4 h-4" />
                  <span>{busy ? 'Creating Account...' : 'Create Account'}</span>
                </button>
              </form>
            )}

            {authMode === 'forgot' && (
              <form onSubmit={(e) => void handleForgotSubmit(e)} className="flex flex-col gap-3.5">
                <div>
                  <h3 className="text-lg font-bold text-[#17251E] dark:text-[#E7EFE9]">
                    Reset Your Password
                  </h3>
                  <p className="text-xs text-[#526658] dark:text-[#96AB9C] mt-0.5">
                    Enter your registered email address to generate a secure single-use reset link.
                  </p>
                </div>

                <label className="flex flex-col gap-1.5">
                  <span className="text-xs font-semibold text-[#17251E] dark:text-[#E7EFE9]">
                    Registered Email Address
                  </span>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-[#0F764A] dark:text-[#44C783] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="email"
                      required
                      value={forgotEmail}
                      onChange={(e) => setForgotEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="w-full min-h-[46px] pl-10 pr-3.5 rounded-xl border border-slate-200 dark:border-[#253A2E] bg-[#F7FAF8] dark:bg-[#16241C] text-sm text-[#17251E] dark:text-[#E7EFE9] placeholder:text-[#7E9486] focus:outline-none focus:border-[#0F764A] focus:ring-3 focus:ring-[#0F764A]/15 dark:focus:border-[#34B373] dark:focus:ring-[#34B373]/20 transition-all"
                    />
                  </div>
                </label>

                <button
                  type="submit"
                  disabled={busy}
                  className="min-h-[48px] w-full rounded-xl bg-[#0F764A] hover:bg-[#0B5D3A] text-white dark:bg-[#2EA066] dark:text-[#07160E] text-sm font-bold shadow-[0_6px_18px_rgba(15,118,74,0.2)] transition-all active:scale-[0.99]"
                >
                  {busy ? 'Generating Reset Link...' : 'Send Password Reset Link'}
                </button>

                {forgotResult && (
                  <div className="rounded-xl bg-[#E8F6EE] dark:bg-[#13291D] border border-[#BFE4CE] dark:border-[#2A593F] p-3.5 text-xs text-[#0F764A] dark:text-[#44C783]">
                    <p>{forgotResult.message}</p>
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setAuthMode('login');
                    setErrorMsg(null);
                  }}
                  className="min-h-[38px] text-xs font-semibold text-[#526658] hover:text-[#0F764A] dark:hover:text-[#44C783] text-center"
                >
                  ← Back to Login
                </button>
              </form>
            )}

            {authMode === 'reset' && (
              <form
                onSubmit={(e) => void handleResetPasswordSubmit(e)}
                className="flex flex-col gap-3.5"
              >
                <div>
                  <h3 className="text-lg font-bold text-[#17251E] dark:text-[#E7EFE9]">
                    Set a New Password
                  </h3>
                  <p className="text-xs text-[#526658] dark:text-[#96AB9C] mt-0.5">
                    Choose a strong password to regain access to your Mana Grocery account.
                  </p>
                </div>

                <label className="flex flex-col gap-1.5">
                  <span className="text-xs font-semibold text-[#17251E] dark:text-[#E7EFE9]">
                    New Password
                  </span>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-[#0F764A] dark:text-[#44C783] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type={showResetPw ? 'text' : 'password'}
                      required
                      value={resetNewPw}
                      onChange={(e) => setResetNewPw(e.target.value)}
                      placeholder="Minimum 8 characters"
                      className="w-full min-h-[46px] pl-10 pr-11 rounded-xl border border-slate-200 dark:border-[#253A2E] bg-[#F7FAF8] dark:bg-[#16241C] text-sm text-[#17251E] dark:text-[#E7EFE9] placeholder:text-[#7E9486] focus:outline-none focus:border-[#0F764A] focus:ring-3 focus:ring-[#0F764A]/15 dark:focus:border-[#34B373] dark:focus:ring-[#34B373]/20 transition-all"
                    />
                    <button
                      type="button"
                      onClick={() => setShowResetPw((v) => !v)}
                      className="absolute right-1.5 top-1/2 -translate-y-1/2 min-w-[38px] min-h-[38px] inline-flex items-center justify-center text-[#526658]"
                    >
                      {showResetPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </label>

                <div className="rounded-xl bg-[#F4FAF6] dark:bg-[#15241C] border border-slate-200/80 dark:border-[#24372C] p-3 grid grid-cols-2 gap-1.5 text-[11px]">
                  {[
                    { ok: resetChecks.minLen, label: '8+ characters' },
                    { ok: resetChecks.upper, label: '1 uppercase' },
                    { ok: resetChecks.lower, label: '1 lowercase' },
                    { ok: resetChecks.digit, label: '1 number' },
                    { ok: resetChecks.special, label: '1 special char' },
                  ].map((rule) => (
                    <span
                      key={rule.label}
                      className={`inline-flex items-center gap-1.5 ${
                        rule.ok
                          ? 'text-[#0F764A] dark:text-[#44C783] font-semibold'
                          : 'text-[#526658] dark:text-[#96AB9C]'
                      }`}
                    >
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                      <span>{rule.label}</span>
                    </span>
                  ))}
                </div>

                <label className="flex flex-col gap-1.5">
                  <span className="text-xs font-semibold text-[#17251E] dark:text-[#E7EFE9]">
                    Confirm New Password
                  </span>
                  <input
                    type={showResetPw ? 'text' : 'password'}
                    required
                    value={resetConfirmPw}
                    onChange={(e) => setResetConfirmPw(e.target.value)}
                    placeholder="Confirm new password"
                    className="w-full min-h-[46px] px-3.5 rounded-xl border border-slate-200 dark:border-[#253A2E] bg-[#F7FAF8] dark:bg-[#16241C] text-sm text-[#17251E] dark:text-[#E7EFE9] placeholder:text-[#7E9486] focus:outline-none focus:border-[#0F764A] focus:ring-3 focus:ring-[#0F764A]/15 dark:focus:border-[#34B373] dark:focus:ring-[#34B373]/20 transition-all"
                  />
                </label>

                <button
                  type="submit"
                  disabled={busy}
                  className="min-h-[48px] w-full rounded-xl bg-[#0F764A] hover:bg-[#0B5D3A] text-white dark:bg-[#2EA066] dark:text-[#07160E] text-sm font-bold shadow-[0_6px_18px_rgba(15,118,74,0.2)] transition-all active:scale-[0.99]"
                >
                  {busy ? 'Resetting Password...' : 'Save New Password'}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    onClearResetToken();
                    setAuthMode('login');
                    setErrorMsg(null);
                  }}
                  className="text-xs font-semibold text-[#526658] hover:text-[#0F764A] dark:hover:text-[#44C783] text-center"
                >
                  Cancel & Return to Login
                </button>
              </form>
            )}
          </div>
        </div>

        {/* Single Application Updates Card for Guests */}
        {renderUpdatesCard()}

        {/* Profile Settings & Separated Admin Access Option */}
        <div className="rounded-2xl bg-white dark:bg-[#131F18] border border-slate-200/80 dark:border-[#23352A] p-4 sm:p-5 flex flex-col gap-3 text-xs shadow-[0_2px_12px_rgba(15,118,74,0.04)]">
          <p className="font-bold text-[#17251E] dark:text-[#E7EFE9]">
            {lang === 'te' ? 'యాప్ సెట్టింగులు (Settings)' : 'App Settings & Preferences'}
          </p>
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={onToggleLang}
              className="min-h-[42px] px-3 rounded-xl border border-slate-200/80 dark:border-[#24372C] bg-[#F7FAF8] dark:bg-[#16251C] flex items-center justify-between gap-2 hover:bg-[#E8F6EE] dark:hover:bg-[#193325] transition-colors"
            >
              <span className="inline-flex items-center gap-1.5 font-semibold">
                <Languages className="w-3.5 h-3.5 text-[#0F764A] dark:text-[#44C783]" />
                <span>Language</span>
              </span>
              <span className="text-[11px] font-bold text-[#0F764A] dark:text-[#44C783]">
                {lang === 'te' ? 'తెలుగు' : 'English'}
              </span>
            </button>
            <button
              type="button"
              onClick={onToggleDark}
              className="min-h-[42px] px-3 rounded-xl border border-slate-200/80 dark:border-[#24372C] bg-[#F7FAF8] dark:bg-[#16251C] flex items-center justify-between gap-2 hover:bg-[#E8F6EE] dark:hover:bg-[#193325] transition-colors"
            >
              <span className="inline-flex items-center gap-1.5 font-semibold">
                {isDark ? (
                  <Moon className="w-3.5 h-3.5 text-[#F0C24D]" />
                ) : (
                  <Sun className="w-3.5 h-3.5 text-[#0F764A]" />
                )}
                <span>Appearance</span>
              </span>
              <span className="text-[11px] font-bold text-[#0F764A] dark:text-[#44C783]">
                {isDark ? 'Dark' : 'Light'}
              </span>
            </button>
          </div>
          <div className="pt-2.5 border-t border-slate-200/70 dark:border-[#1E2E25] flex items-center justify-between gap-2">
            <span className="text-[11px] text-[#526658] dark:text-[#96AB9C]">
              Authorized System Administration
            </span>
            <button
              type="button"
              onClick={onOpenAdminAccess}
              className="min-h-[34px] px-3 rounded-xl border border-slate-200 dark:border-[#253A2E] text-[11px] font-semibold text-[#425749] dark:text-[#B2C7B9] hover:text-[#0F764A] hover:border-[#0F764A] inline-flex items-center gap-1.5 transition-colors"
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Admin Access</span>
            </button>
          </div>
        </div>
      </section>
    );
  }

  // =========================================================
  // RENDER 2: AUTHENTICATED USER PROFILE PAGE
  // =========================================================
  const changePwChecks = getPasswordChecks(newPw);
  const avatarInitials = user.name
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');

  return (
    <section className="max-w-xl mx-auto w-full flex flex-col gap-4 pb-6">
      {/* Compact User Profile Header Card (No User ID, No Account Created Date) */}
      <div className="rounded-2xl bg-gradient-to-r from-[#0F764A] to-[#15803D] text-white p-5 shadow-[0_8px_24px_rgba(15,118,74,0.18)] flex items-center justify-between gap-3.5">
        <div className="flex items-center gap-3.5 min-w-0">
          {user.avatarUrl ? (
            <img
              src={user.avatarUrl}
              alt={user.name}
              className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl object-cover border-2 border-white/50 bg-white/10 shrink-0 shadow-sm"
            />
          ) : (
            <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-white text-[#0F764A] font-extrabold text-xl inline-flex items-center justify-center shrink-0 shadow-sm">
              {avatarInitials || 'MG'}
            </div>
          )}

          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#D8F3E3]">
              {lang === 'te' ? 'నా ప్రొఫైల్' : 'My Profile'}
            </p>
            <h2 className="text-lg sm:text-xl font-bold truncate tracking-tight">{user.name}</h2>
            <p className="text-xs sm:text-sm text-[#D8F3E3] truncate">{user.email}</p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            setSubTab('edit');
            setErrorMsg(null);
            setSuccessMsg(null);
          }}
          className="min-h-[40px] px-3.5 rounded-xl bg-white/18 hover:bg-white/25 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 shrink-0 transition-colors"
        >
          <Camera className="w-3.5 h-3.5" />
          <span>{lang === 'te' ? 'మార్చండి' : 'Edit Profile'}</span>
        </button>
      </div>

      {/* Back to Profile bar when inside any sub-view */}
      {subTab !== 'overview' && (
        <button
          type="button"
          onClick={() => {
            setSubTab('overview');
            setErrorMsg(null);
            setSuccessMsg(null);
            setConfirmDeleteOpen(false);
          }}
          className="self-start min-h-[38px] px-3 rounded-xl bg-white dark:bg-[#131F18] border border-slate-200/80 dark:border-[#23352A] text-xs font-semibold text-[#0F764A] dark:text-[#44C783] inline-flex items-center gap-1.5 shadow-2xs"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>{lang === 'te' ? 'ప్రొఫైల్‌కు తిరిగి వెళ్ళండి' : 'Back to My Profile'}</span>
        </button>
      )}

      {errorMsg && (
        <div className="rounded-xl bg-[#FEF2F2] dark:bg-[#2A1212] border border-[#FECACA] dark:border-[#5B2121] p-3.5 text-xs sm:text-sm text-[#B91C1C] dark:text-[#FCA5A5]">
          {errorMsg}
        </div>
      )}
      {successMsg && (
        <div className="rounded-xl bg-[#E8F6EE] dark:bg-[#13291D] border border-[#BFE4CE] dark:border-[#2A593F] p-3.5 text-xs sm:text-sm text-[#0F764A] dark:text-[#44C783]">
          {successMsg}
        </div>
      )}

      {/* SUBTAB 1: SIMPLIFIED MOBILE-FIRST PROFILE OVERVIEW */}
      {subTab === 'overview' && (
        <div className="flex flex-col gap-4">
          {/* Account Section */}
          <div className="rounded-2xl bg-white dark:bg-[#131F18] border border-slate-200/80 dark:border-[#23352A] overflow-hidden shadow-[0_2px_12px_rgba(15,118,74,0.04)]">
            <div className="px-4 pt-4 pb-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#526658] dark:text-[#96AB9C]">
                {lang === 'te' ? 'ఖాతా (Account)' : 'Account'}
              </h3>
            </div>
            <div className="divide-y divide-slate-200/60 dark:divide-[#1E2E25]">
              {(
                [
                  {
                    id: 'lists',
                    label: lang === 'te' ? 'నా సరుకుల జాబితాలు' : 'My Grocery Lists',
                    Icon: ListChecks,
                  },
                  {
                    id: 'history',
                    label: lang === 'te' ? 'షాపింగ్ చరిత్ర' : 'Shopping History',
                    Icon: ShoppingBag,
                  },
                  {
                    id: 'password',
                    label: lang === 'te' ? 'పాస్‌వర్డ్ మార్చండి' : 'Change Password',
                    Icon: KeyRound,
                  },
                  {
                    id: 'privacy',
                    label: lang === 'te' ? 'గోప్యతా విధానం' : 'Privacy Policy',
                    Icon: Shield,
                  },
                  {
                    id: 'account_settings',
                    label: lang === 'te' ? 'ఖాతా నిర్వహణ (Account Settings)' : 'Account Settings',
                    Icon: Settings,
                  },
                ] as const
              ).map(({ id, label, Icon }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    setSubTab(id);
                    setErrorMsg(null);
                    setSuccessMsg(null);
                  }}
                  className="w-full min-h-[48px] px-4 flex items-center justify-between gap-3 text-left text-sm font-medium text-[#17251E] dark:text-[#E7EFE9] hover:bg-[#F5FAF6] dark:hover:bg-[#16261D] transition-colors"
                >
                  <span className="inline-flex items-center gap-3 min-w-0">
                    <span className="w-8 h-8 rounded-xl bg-[#E8F6EE] dark:bg-[#173022] text-[#0F764A] dark:text-[#44C783] inline-flex items-center justify-center shrink-0">
                      <Icon className="w-4 h-4" />
                    </span>
                    <span className="truncate">{label}</span>
                  </span>
                  <ChevronRight className="w-4 h-4 text-[#7E9486] shrink-0" />
                </button>
              ))}
            </div>
          </div>

          {/* Application Updates Section (Single Source of Truth) */}
          {renderUpdatesCard()}

          {/* Preferences Section (Notification Settings + Language & Appearance) */}
          <div className="rounded-2xl bg-white dark:bg-[#131F18] border border-slate-200/80 dark:border-[#23352A] p-4 sm:p-5 flex flex-col gap-3 shadow-[0_2px_12px_rgba(15,118,74,0.04)]">
            <h3 className="text-sm font-bold text-[#17251E] dark:text-[#E7EFE9] inline-flex items-center gap-2">
              <Bell className="w-4 h-4 text-[#0F764A] dark:text-[#44C783]" />
              <span>Preferences</span>
            </h3>

            <div className="flex flex-col gap-2.5 text-xs">
              <label className="rounded-xl border border-slate-200/80 dark:border-[#24372C] bg-[#F7FAF8] dark:bg-[#16251C] p-3.5 flex items-center justify-between gap-3 cursor-pointer">
                <div>
                  <p className="font-semibold text-[#17251E] dark:text-[#E7EFE9]">
                    Application Update Alerts
                  </p>
                  <p className="text-[11px] text-[#526658] dark:text-[#96AB9C]">
                    {notificationPrefs.updates ? 'Enabled' : 'Disabled'}
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={notificationPrefs.updates}
                  onChange={() => void handleTogglePref('updates')}
                  className="w-4 h-4 accent-[#0F764A]"
                />
              </label>

              <label className="rounded-xl border border-slate-200/80 dark:border-[#24372C] bg-[#F7FAF8] dark:bg-[#16251C] p-3.5 flex items-center justify-between gap-3 cursor-pointer">
                <div>
                  <p className="font-semibold text-[#17251E] dark:text-[#E7EFE9]">
                    Feature & Security Announcements
                  </p>
                  <p className="text-[11px] text-[#526658] dark:text-[#96AB9C]">
                    {notificationPrefs.announcements ? 'Enabled' : 'Disabled'}
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={notificationPrefs.announcements}
                  onChange={() => void handleTogglePref('announcements')}
                  className="w-4 h-4 accent-[#0F764A]"
                />
              </label>

              <label className="rounded-xl border border-slate-200/80 dark:border-[#24372C] bg-[#F7FAF8] dark:bg-[#16251C] p-3.5 flex items-center justify-between gap-3 cursor-pointer">
                <div>
                  <p className="font-semibold text-[#17251E] dark:text-[#E7EFE9]">
                    Browser Push Notifications
                  </p>
                  <p
                    className={`text-[11px] ${
                      pushActuallyActive
                        ? 'text-[#0F764A] dark:text-[#44C783] font-semibold'
                        : 'text-[#526658] dark:text-[#96AB9C]'
                    }`}
                  >
                    {pushPermState === 'unsupported'
                      ? 'Not supported on this device/WebView'
                      : pushPermState === 'denied'
                      ? 'Blocked in browser settings'
                      : pushActuallyActive
                      ? 'Enabled'
                      : 'Permission needed'}
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={pushActuallyActive}
                  disabled={pushPermState === 'unsupported'}
                  onChange={() => void handleTogglePref('pushEnabled')}
                  className="w-4 h-4 accent-[#0F764A] disabled:opacity-50"
                />
              </label>
            </div>

            <div className="grid grid-cols-2 gap-2.5 pt-1 text-xs">
              <button
                type="button"
                onClick={onToggleLang}
                className="min-h-[42px] px-3 rounded-xl border border-slate-200/80 dark:border-[#24372C] bg-[#F7FAF8] dark:bg-[#16251C] flex items-center justify-between gap-2 hover:bg-[#E8F6EE] dark:hover:bg-[#193325] transition-colors"
              >
                <span className="inline-flex items-center gap-1.5 font-semibold">
                  <Languages className="w-3.5 h-3.5 text-[#0F764A] dark:text-[#44C783]" />
                  <span>Language</span>
                </span>
                <span className="font-bold text-[#0F764A] dark:text-[#44C783]">
                  {lang === 'te' ? 'తెలుగు' : 'English'}
                </span>
              </button>
              <button
                type="button"
                onClick={onToggleDark}
                className="min-h-[42px] px-3 rounded-xl border border-slate-200/80 dark:border-[#24372C] bg-[#F7FAF8] dark:bg-[#16251C] flex items-center justify-between gap-2 hover:bg-[#E8F6EE] dark:hover:bg-[#193325] transition-colors"
              >
                <span className="inline-flex items-center gap-1.5 font-semibold">
                  {isDark ? (
                    <Moon className="w-3.5 h-3.5 text-[#F0C24D]" />
                  ) : (
                    <Sun className="w-3.5 h-3.5 text-[#0F764A]" />
                  )}
                  <span>Theme</span>
                </span>
                <span className="font-bold text-[#0F764A] dark:text-[#44C783]">
                  {isDark ? 'Dark' : 'Light'}
                </span>
              </button>
            </div>

            <div className="pt-2.5 border-t border-slate-200/70 dark:border-[#1E2E25] flex items-center justify-end">
              <button
                type="button"
                onClick={onOpenAdminAccess}
                className="min-h-[34px] px-3 rounded-xl border border-slate-200 dark:border-[#253A2E] text-[11px] font-semibold text-[#425749] dark:text-[#B2C7B9] hover:text-[#0F764A] hover:border-[#0F764A] inline-flex items-center gap-1.5 transition-colors"
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>Admin Access</span>
              </button>
            </div>
          </div>

          {/* Logout Button with Confirmation Dialog */}
          <button
            type="button"
            disabled={logoutBusy}
            onClick={() => {
              setLogoutError(null);
              setConfirmLogoutOpen(true);
            }}
            className="min-h-[48px] w-full rounded-2xl bg-white dark:bg-[#131F18] border border-[#FECACA] dark:border-[#5B2121] text-[#B91C1C] dark:text-[#FCA5A5] hover:bg-[#FEF2F2] dark:hover:bg-[#2A1212] text-sm font-bold inline-flex items-center justify-center gap-2 shadow-xs transition-colors"
          >
            <LogOut className="w-4 h-4" />
            <span>{lang === 'te' ? 'లాగ్ అవుట్ (Logout)' : 'Logout'}</span>
          </button>
        </div>
      )}

      {/* SUBTAB 2: MY GROCERY LISTS */}
      {subTab === 'lists' && (
        <div className="rounded-2xl bg-white dark:bg-[#131F18] border border-slate-200/80 dark:border-[#23352A] p-5 flex flex-col gap-3 shadow-[0_2px_12px_rgba(15,118,74,0.04)]">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-bold text-[#17251E] dark:text-[#E7EFE9]">
              {lang === 'te' ? 'నా నెలవారీ సరుకుల జాబితాలు' : 'My Saved Grocery Lists'}
            </h3>
            {loadingLists && <span className="text-xs text-[#526658]">Syncing...</span>}
          </div>

          {combinedMonthSummaries.length === 0 ? (
            <p className="text-sm text-[#526658] dark:text-[#96AB9C] py-6 text-center">
              {lang === 'te'
                ? 'ఇంకా ఏ నెల జాబితా సేవ్ చేయబడలేదు. హోమ్ లేదా నా జాబితాలో సరుకులు చేర్చండి.'
                : 'No monthly grocery lists saved to your account yet. Add items on Home or My List.'}
            </p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {combinedMonthSummaries.map((m) => (
                <div
                  key={m.monthKey}
                  className="rounded-2xl border border-slate-200/80 dark:border-[#24372C] p-4 flex flex-col gap-2 bg-[#F7FAF8] dark:bg-[#16251C]"
                >
                  <div className="flex items-center justify-between">
                    <strong className="text-sm text-[#17251E] dark:text-[#E7EFE9]">
                      {formatMonthLabel(m.monthKey, lang)}
                    </strong>
                    <span className="font-mono tabular-nums text-xs text-[#0F764A] dark:text-[#44C783] font-bold">
                      ₹{m.totalEstimatedCost.toLocaleString('en-IN')}
                    </span>
                  </div>
                  <p className="text-xs text-[#526658] dark:text-[#96AB9C]">
                    {m.purchasedCount} of {m.items.length} items purchased · Budget ₹
                    {m.monthlyBudget.toLocaleString('en-IN')}
                  </p>
                  <button
                    type="button"
                    onClick={() => onOpenMonthInList(m.monthKey)}
                    className="min-h-[38px] px-3.5 rounded-xl bg-[#0F764A] hover:bg-[#0B5D3A] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 self-start mt-1 transition-colors"
                  >
                    <span>Open List</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* SUBTAB 3: SHOPPING HISTORY */}
      {subTab === 'history' && (
        <div className="rounded-2xl bg-white dark:bg-[#131F18] border border-slate-200/80 dark:border-[#23352A] p-5 flex flex-col gap-4 shadow-[0_2px_12px_rgba(15,118,74,0.04)]">
          <h3 className="text-base font-bold text-[#17251E] dark:text-[#E7EFE9]">
            {lang === 'te' ? 'నా షాపింగ్ చరిత్ర (Shopping History)' : 'My Shopping History'}
          </h3>

          {shoppingHistoryMonths.length === 0 ? (
            <p className="text-sm text-[#526658] dark:text-[#96AB9C] py-6 text-center">
              {lang === 'te'
                ? 'కొనుగోలు పూర్తయిన సరుకులు ఇక్కడ కనిపిస్తాయి.'
                : 'Purchased grocery items will appear here as your shopping history.'}
            </p>
          ) : (
            shoppingHistoryMonths.map((m) => (
              <div
                key={m.monthKey}
                className="rounded-2xl border border-slate-200/80 dark:border-[#24372C] p-4 flex flex-col gap-2.5 bg-[#F7FAF8] dark:bg-[#16251C]"
              >
                <div className="flex items-center justify-between border-b border-slate-200/70 dark:border-[#213328] pb-2">
                  <strong className="text-sm text-[#0F764A] dark:text-[#44C783]">
                    {formatMonthLabel(m.monthKey, lang)}
                  </strong>
                  <span className="text-xs font-semibold text-[#526658] dark:text-[#96AB9C]">
                    {m.purchasedItems.length} purchased
                  </span>
                </div>
                <ul className="divide-y divide-slate-200/60 dark:divide-[#1E2F25] text-xs">
                  {m.purchasedItems.map((item) => (
                    <li
                      key={item.id}
                      className="py-2 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold text-[#17251E] dark:text-[#E7EFE9] truncate">
                          {lang === 'te' && item.te ? `${item.te} (${item.en})` : item.en || item.te}
                        </p>
                        <p className="text-[#526658] dark:text-[#96AB9C]">
                          {item.qty} · {item.cat}
                        </p>
                      </div>
                      <span className="font-mono tabular-nums font-bold text-[#0F764A] dark:text-[#44C783] shrink-0">
                        {item.price > 0 ? `₹${item.price}` : 'Done'}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            ))
          )}
        </div>
      )}

      {/* SUBTAB 4: EDIT PROFILE */}
      {subTab === 'edit' && (
        <form
          onSubmit={(e) => void handleSaveProfile(e)}
          className="rounded-2xl bg-white dark:bg-[#131F18] border border-slate-200/80 dark:border-[#23352A] p-5 flex flex-col gap-4 max-w-lg shadow-[0_2px_12px_rgba(15,118,74,0.04)]"
        >
          <h3 className="text-base font-bold text-[#17251E] dark:text-[#E7EFE9]">Edit Profile</h3>

          <div className="flex items-center gap-4">
            {editAvatarUrl ? (
              <img
                src={editAvatarUrl}
                alt="Preview"
                className="w-16 h-16 rounded-2xl object-cover border border-slate-200"
              />
            ) : (
              <div className="w-16 h-16 rounded-2xl bg-[#E8F6EE] text-[#0F764A] font-bold text-lg inline-flex items-center justify-center">
                {avatarInitials || 'MG'}
              </div>
            )}
            <div className="flex flex-wrap gap-2">
              <label className="min-h-[40px] px-3.5 rounded-xl bg-[#E8F6EE] dark:bg-[#173223] border border-[#BFE4CE] dark:border-[#2A593F] text-xs font-semibold text-[#0F764A] dark:text-[#44C783] inline-flex items-center gap-1.5 cursor-pointer">
                <Camera className="w-3.5 h-3.5" />
                <span>Upload Photo (Optional)</span>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handleAvatarFileChange}
                  className="hidden"
                />
              </label>
              {editAvatarUrl && (
                <button
                  type="button"
                  onClick={() => setEditAvatarUrl('')}
                  className="min-h-[40px] px-3 rounded-xl border border-slate-200 text-xs font-semibold text-[#526658]"
                >
                  Remove Photo
                </button>
              )}
            </div>
          </div>

          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-semibold">Full Name</span>
            <input
              type="text"
              required
              minLength={2}
              value={editName}
              onChange={(e) => setEditName(e.target.value)}
              className="w-full min-h-[46px] px-3.5 rounded-xl border border-slate-200 dark:border-[#253A2E] bg-[#F7FAF8] dark:bg-[#16241C] text-sm focus:outline-none focus:border-[#0F764A] focus:ring-3 focus:ring-[#0F764A]/15 dark:focus:border-[#34B373] dark:focus:ring-[#34B373]/20 transition-all"
            />
          </label>

          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-semibold text-[#526658]">
              Registered Email (Read-Only)
            </span>
            <input
              type="email"
              readOnly
              value={user.email}
              className="w-full min-h-[46px] px-3.5 rounded-xl border border-slate-200 dark:border-[#253A2E] bg-[#EEF3EF] dark:bg-[#152019] text-sm text-[#526658]"
            />
          </label>

          <button
            type="submit"
            disabled={busy}
            className="min-h-[46px] px-5 rounded-xl bg-[#0F764A] hover:bg-[#0B5D3A] text-white text-sm font-bold self-start shadow-xs transition-colors"
          >
            {busy ? 'Saving...' : 'Save Profile Changes'}
          </button>
        </form>
      )}

      {/* SUBTAB 5: CHANGE PASSWORD */}
      {subTab === 'password' && (
        <form
          onSubmit={(e) => void handleChangePassword(e)}
          className="rounded-2xl bg-white dark:bg-[#131F18] border border-slate-200/80 dark:border-[#23352A] p-5 flex flex-col gap-3.5 max-w-lg shadow-[0_2px_12px_rgba(15,118,74,0.04)]"
        >
          <h3 className="text-base font-bold text-[#17251E] dark:text-[#E7EFE9]">
            Change Password
          </h3>

          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-semibold">Current Password</span>
            <input
              type={showChangePw ? 'text' : 'password'}
              required
              value={curPw}
              onChange={(e) => setCurPw(e.target.value)}
              className="w-full min-h-[46px] px-3.5 rounded-xl border border-slate-200 dark:border-[#253A2E] bg-[#F7FAF8] dark:bg-[#16241C] text-sm focus:outline-none focus:border-[#0F764A] focus:ring-3 focus:ring-[#0F764A]/15 dark:focus:border-[#34B373] dark:focus:ring-[#34B373]/20 transition-all"
            />
          </label>

          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-semibold">New Password</span>
            <div className="relative">
              <input
                type={showChangePw ? 'text' : 'password'}
                required
                value={newPw}
                onChange={(e) => setNewPw(e.target.value)}
                className="w-full min-h-[46px] pl-3.5 pr-11 rounded-xl border border-slate-200 dark:border-[#253A2E] bg-[#F7FAF8] dark:bg-[#16241C] text-sm focus:outline-none focus:border-[#0F764A] focus:ring-3 focus:ring-[#0F764A]/15 dark:focus:border-[#34B373] dark:focus:ring-[#34B373]/20 transition-all"
              />
              <button
                type="button"
                onClick={() => setShowChangePw((v) => !v)}
                className="absolute right-2 top-1/2 -translate-y-1/2 min-w-[36px] min-h-[36px] inline-flex items-center justify-center text-[#526658]"
              >
                {showChangePw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </label>

          <div className="rounded-xl bg-[#F4FAF6] dark:bg-[#15241C] border border-slate-200/80 dark:border-[#24372C] p-3 grid grid-cols-2 gap-1.5 text-[11px]">
            {[
              { ok: changePwChecks.minLen, label: '8+ characters' },
              { ok: changePwChecks.upper, label: '1 uppercase' },
              { ok: changePwChecks.lower, label: '1 lowercase' },
              { ok: changePwChecks.digit, label: '1 number' },
              { ok: changePwChecks.special, label: '1 special char' },
            ].map((rule) => (
              <span
                key={rule.label}
                className={`inline-flex items-center gap-1.5 ${
                  rule.ok ? 'text-[#0F764A] dark:text-[#44C783] font-semibold' : 'text-[#526658]'
                }`}
              >
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                <span>{rule.label}</span>
              </span>
            ))}
          </div>

          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-semibold">Confirm New Password</span>
            <input
              type={showChangePw ? 'text' : 'password'}
              required
              value={confirmNewPw}
              onChange={(e) => setConfirmNewPw(e.target.value)}
              className="w-full min-h-[46px] px-3.5 rounded-xl border border-slate-200 dark:border-[#253A2E] bg-[#F7FAF8] dark:bg-[#16241C] text-sm focus:outline-none focus:border-[#0F764A] focus:ring-3 focus:ring-[#0F764A]/15 dark:focus:border-[#34B373] dark:focus:ring-[#34B373]/20 transition-all"
            />
          </label>

          <button
            type="submit"
            disabled={busy}
            className="min-h-[46px] px-5 rounded-xl bg-[#0F764A] hover:bg-[#0B5D3A] text-white text-sm font-bold self-start shadow-xs transition-colors"
          >
            {busy ? 'Updating...' : 'Update Password'}
          </button>
        </form>
      )}

      {/* SUBTAB 6: PRIVACY POLICY */}
      {subTab === 'privacy' && (
        <div className="rounded-2xl bg-white dark:bg-[#131F18] border border-slate-200/80 dark:border-[#23352A] p-5 flex flex-col gap-3 text-xs sm:text-sm text-[#425749] dark:text-[#B2C7B9] leading-relaxed shadow-[0_2px_12px_rgba(15,118,74,0.04)]">
          <h3 className="text-base font-bold text-[#17251E] dark:text-[#E7EFE9] inline-flex items-center gap-2">
            <FileText className="w-4 h-4 text-[#0F764A]" />
            <span>Mana Grocery Privacy Policy</span>
          </h3>
          <p>
            <strong>Private Grocery Lists:</strong> Your monthly grocery lists, prices, budgets,
            and purchased history are strictly isolated to your account ID and are never visible to
            other users or to administrators.
          </p>
          <p>
            <strong>Password & Session Security:</strong> Passwords are protected on the server
            using bcrypt hashing and are never stored in plain text or browser local storage.
            Authentication sessions use secure HttpOnly cookies and in-memory tokens.
          </p>
          <p>
            <strong>Device & Version Diagnostics:</strong> Mana Grocery records your installed app
            version and basic device/browser compatibility status strictly to deliver timely app
            updates and security fixes.
          </p>
          <p>
            <strong>Your Control:</strong> You can edit your profile or manage account deletion at
            any time from Account Settings.
          </p>
        </div>
      )}

      {/* SUBTAB 7: SEPARATE ACCOUNT SETTINGS FLOW (Account Deletion moved out of main Profile) */}
      {subTab === 'account_settings' && (
        <div className="rounded-2xl bg-white dark:bg-[#131F18] border border-slate-200/80 dark:border-[#23352A] p-5 flex flex-col gap-4 shadow-[0_2px_12px_rgba(15,118,74,0.04)]">
          <div>
            <h3 className="text-base font-bold text-[#17251E] dark:text-[#E7EFE9]">
              Account Settings
            </h3>
            <p className="text-xs text-[#526658] dark:text-[#96AB9C] mt-1">
              Manage permanent deletion of your Mana Grocery account. Logging out does not delete
              your saved grocery lists.
            </p>
          </div>

          <div className="rounded-2xl bg-[#FEF2F2] dark:bg-[#2A1212] border border-[#FECACA] dark:border-[#5B2121] p-4 flex flex-col gap-3">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-sm font-bold text-[#B91C1C] dark:text-[#FCA5A5]">
                  Delete Account Permanently
                </p>
                <p className="text-xs text-[#7F1D1D] dark:text-[#FECACA] mt-0.5">
                  This permanently erases your account profile and all saved monthly lists. This
                  action cannot be undone.
                </p>
              </div>
            </div>

            {!confirmDeleteOpen ? (
              <button
                type="button"
                onClick={() => setConfirmDeleteOpen(true)}
                className="min-h-[42px] px-4 rounded-xl border border-[#FCA5A5] bg-white dark:bg-[#1A1010] text-[#B91C1C] dark:text-[#FCA5A5] text-xs font-bold inline-flex items-center gap-1.5 self-start"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Delete My Account</span>
              </button>
            ) : (
              <form
                onSubmit={(e) => void handleDeleteAccountSubmit(e)}
                className="flex flex-col sm:flex-row gap-2.5 items-stretch sm:items-center"
              >
                <input
                  type="password"
                  required
                  value={deletePassword}
                  onChange={(e) => setDeletePassword(e.target.value)}
                  placeholder="Enter your current password to confirm"
                  className="flex-1 min-h-[42px] px-3.5 rounded-xl border border-[#FCA5A5] bg-white dark:bg-[#141F18] text-xs focus:outline-none focus:ring-2 focus:ring-[#DC2626]/20"
                />
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setConfirmDeleteOpen(false);
                      setDeletePassword('');
                    }}
                    className="min-h-[42px] px-3.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-[#425749]"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={busy}
                    className="min-h-[42px] px-4 rounded-xl bg-[#DC2626] text-white text-xs font-bold"
                  >
                    {busy ? 'Deleting...' : 'Confirm Delete'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Logout Confirmation Dialog */}
      {confirmLogoutOpen && (
        <div
          role="presentation"
          onClick={(e) => {
            if (e.target === e.currentTarget && !logoutBusy) {
              setConfirmLogoutOpen(false);
            }
          }}
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="logout-confirm-title"
            className="w-full max-w-sm rounded-3xl bg-white dark:bg-[#111D16] border border-[#DCE8E0] dark:border-[#223429] p-5 sm:p-6 shadow-2xl flex flex-col gap-4"
          >
            <div className="flex items-center gap-3">
              <span className="w-11 h-11 rounded-2xl bg-[#FEE2E2] text-[#B91C1C] dark:bg-[#421818] dark:text-[#FCA5A5] inline-flex items-center justify-center shrink-0">
                <LogOut className="w-5 h-5" />
              </span>
              <div>
                <h3
                  id="logout-confirm-title"
                  className="text-base font-bold text-[#17251E] dark:text-[#E7EFE9]"
                >
                  Confirm Logout
                </h3>
                <p className="text-xs text-[#526658] dark:text-[#96AB9C] mt-0.5">
                  Are you sure you want to logout?
                </p>
              </div>
            </div>

            {logoutError && (
              <div className="rounded-xl bg-[#FEF2F2] dark:bg-[#2A1212] border border-[#FECACA] dark:border-[#5B2121] p-3 text-xs text-[#B91C1C] dark:text-[#FCA5A5]">
                {logoutError}
              </div>
            )}

            <div className="flex items-center justify-end gap-2.5">
              <button
                type="button"
                disabled={logoutBusy}
                onClick={() => {
                  setConfirmLogoutOpen(false);
                  setLogoutError(null);
                }}
                className="min-h-[42px] px-4 rounded-xl border border-[#DCE8E0] dark:border-[#253A2E] text-xs font-semibold text-[#425749] dark:text-[#B2C7B9] disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={logoutBusy}
                onClick={() => void handleConfirmLogout()}
                className="min-h-[42px] px-4 rounded-xl bg-[#DC2626] hover:bg-[#B91C1C] text-white text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-60"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>{logoutBusy ? 'Logging out...' : logoutError ? 'Retry Logout' : 'Logout'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
