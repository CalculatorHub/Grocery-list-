import { ChangeEvent, FormEvent, useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Bell,
  Calendar,
  Camera,
  CheckCircle2,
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
  MonitorSmartphone,
  Moon,
  RefreshCw,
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
  logoutAllDevices,
  logoutCurrentSession,
  registerUser,
  requestPasswordReset,
  updateUserProfile,
} from '../services/apiClient';
import { requestBrowserNotificationPermission } from '../services/pushNotifications';
import {
  CLIENT_APP_VERSION,
  NotificationPrefs,
  UserAccountProfile,
  VersionCheckResult,
} from '../types/appSecurity';
import { GroceryItem, LanguageCode } from '../types/grocery';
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
  notificationPrefs: NotificationPrefs;
  resetToken: string | null;
  onClearResetToken: () => void;
  onUserChanged: (user: UserAccountProfile | null) => void;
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
type ProfileSubTab = 'overview' | 'lists' | 'history' | 'edit' | 'password' | 'privacy';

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
  notificationPrefs,
  resetToken,
  onClearResetToken,
  onUserChanged,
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
    previewResetLink?: string;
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

  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [deletePassword, setDeletePassword] = useState('');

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
        previewResetLink: res.previewResetLink,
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
    const nextPrefs = { ...notificationPrefs, [key]: !notificationPrefs[key] };
    if (key === 'pushEnabled' && nextPrefs.pushEnabled) {
      const perm = await requestBrowserNotificationPermission();
      if (perm !== 'granted') {
        onNotify('Browser notification permission was not granted.');
        return;
      }
    }
    onPrefsChanged(nextPrefs);
    if (user) {
      void updateUserProfile({ notificationPrefs: nextPrefs })
        .then((res) => onUserChanged(res.user))
        .catch(() => {});
    }
  };

  const handleLogout = async () => {
    setBusy(true);
    try {
      await logoutCurrentSession();
      onUserChanged(null);
      onNotify(lang === 'te' ? 'లాగ్ అవుట్ పూర్తయింది' : 'Logged out');
    } finally {
      setBusy(false);
    }
  };

  const handleLogoutAll = async () => {
    setBusy(true);
    try {
      await logoutAllDevices();
      onUserChanged(null);
      onNotify('Logged out from all active devices');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteAccountSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setBusy(true);
    try {
      await deleteAccount(deletePassword);
      onUserChanged(null);
      setConfirmDeleteOpen(false);
      setDeletePassword('');
      onNotify('Your account and personal lists were permanently deleted.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to delete account.');
    } finally {
      setBusy(false);
    }
  };

  // =========================================================
  // RENDER 1: GUEST / LOGIN / REGISTER / FORGOT / RESET VIEW
  // =========================================================
  if (!user) {
    const regChecks = getPasswordChecks(regPassword);
    const resetChecks = getPasswordChecks(resetNewPw);

    return (
      <section className="max-w-lg mx-auto w-full flex flex-col gap-4 pb-6">
        <div className="rounded-3xl bg-white dark:bg-[#111D16] border border-[#DCE8E0] dark:border-[#223429] shadow-[0_12px_36px_rgba(8,120,73,0.10)] overflow-hidden">
          {/* Top Illustrated Grocery Brand Hero */}
          <div className="relative bg-gradient-to-br from-[#F4FAF6] via-[#E9F6EE] to-[#D8F0E2] dark:from-[#12241A] dark:via-[#162C20] dark:to-[#1C3829] px-5 pt-6 pb-9 overflow-hidden">
            {/* Subtle decorative green glow & leaves */}
            <div
              className="absolute -right-8 -top-8 w-36 h-36 rounded-full bg-[#087849]/10 blur-2xl pointer-events-none"
              aria-hidden="true"
            />
            <div className="relative z-10 flex items-center justify-between gap-3">
              <div className="min-w-0 flex-1">
                <div className="inline-flex items-center gap-2.5">
                  <span className="w-10 h-10 rounded-2xl bg-[#087849] text-white dark:bg-[#2EA066] dark:text-[#07160E] shadow-sm inline-flex items-center justify-center shrink-0">
                    <ShoppingBag className="w-5 h-5" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight text-[#087849] dark:text-[#44C783] leading-none">
                      Mana Grocery
                    </h2>
                    <p className="text-[11px] sm:text-xs font-medium text-[#3C5849] dark:text-[#A9C7B5] mt-1">
                      {lang === 'te'
                        ? 'తెలివిగా షాపింగ్ చేయండి · మన కిరాణా'
                        : 'Shop Smart. Live Better.'}
                    </p>
                  </div>
                </div>
                <p className="text-xs text-[#4B6657] dark:text-[#9BB8A6] mt-3 max-w-[215px] leading-relaxed">
                  {lang === 'te'
                    ? 'మీ నెలవారీ సరుకుల జాబితాలు & షాపింగ్ చరిత్రను సురక్షితంగా భద్రపరుచుకోండి.'
                    : 'Save your monthly grocery lists & shopping history privately across sessions.'}
                </p>
              </div>

              <div className="w-28 h-24 sm:w-36 sm:h-28 shrink-0 rounded-2xl overflow-hidden border border-white/80 dark:border-[#294A38] shadow-md bg-white/80 dark:bg-[#182C21]">
                <img
                  src="/src/assets/images/login_grocery_bag_1796622971714.jpg"
                  alt="Fresh groceries overflowing from paper grocery bag"
                  className="w-full h-full object-cover"
                />
              </div>
            </div>
          </div>

          {/* Overlapping Rounded-Top Auth Sheet */}
          <div className="-mt-5 relative z-20 rounded-t-3xl bg-white dark:bg-[#111D16] px-5 sm:px-7 pt-6 pb-6 flex flex-col gap-4">
            {authMode !== 'reset' && (
              <div className="grid grid-cols-2 gap-1.5 bg-[#F2F7F4] dark:bg-[#17261E] border border-[#E0ECE4] dark:border-[#24392D] p-1 rounded-2xl">
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode('login');
                    setErrorMsg(null);
                    setSuccessMsg(null);
                  }}
                  className={`min-h-[42px] rounded-xl text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 transition-all ${
                    authMode === 'login' || authMode === 'forgot'
                      ? 'bg-[#087849] text-white dark:bg-[#2EA066] dark:text-[#07160E] shadow-xs'
                      : 'text-[#4B6254] dark:text-[#9BB4A4] hover:text-[#17251E]'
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
                  className={`min-h-[42px] rounded-xl text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 transition-all ${
                    authMode === 'register'
                      ? 'bg-[#087849] text-white dark:bg-[#2EA066] dark:text-[#07160E] shadow-xs'
                      : 'text-[#4B6254] dark:text-[#9BB4A4] hover:text-[#17251E]'
                  }`}
                >
                  <UserPlus className="w-4 h-4" />
                  <span>{lang === 'te' ? 'కొత్త ఖాతా' : 'Create Account'}</span>
                </button>
              </div>
            )}

            {errorMsg && (
              <div className="rounded-2xl bg-[#FEF2F2] dark:bg-[#2A1212] border border-[#FECACA] dark:border-[#5B2121] p-3.5 text-xs sm:text-sm text-[#B91C1C] dark:text-[#FCA5A5]">
                {errorMsg}
              </div>
            )}
            {successMsg && (
              <div className="rounded-2xl bg-[#E6F7ED] dark:bg-[#13291D] border border-[#B7E7CA] dark:border-[#2A593F] p-3.5 text-xs sm:text-sm text-[#087849] dark:text-[#44C783]">
                {successMsg}
              </div>
            )}

            {authMode === 'login' && (
              <form onSubmit={(e) => void handleLoginSubmit(e)} className="flex flex-col gap-4">
                <div>
                  <h3 className="text-xl font-bold text-[#17251E] dark:text-[#E7EFE9] tracking-tight">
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
                    <Mail className="w-4 h-4 text-[#087849] dark:text-[#44C783] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="email"
                      required
                      value={loginEmail}
                      onChange={(e) => setLoginEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="w-full min-h-[46px] pl-10 pr-3.5 rounded-xl border border-[#DCE8E0] dark:border-[#253A2E] bg-[#F7FAF8] dark:bg-[#16241C] text-sm text-[#17251E] dark:text-[#E7EFE9] placeholder:text-[#7E9486] focus:outline-none focus:border-[#087849] focus:ring-2 focus:ring-[#087849]/15 transition-colors"
                    />
                  </div>
                </label>

                <label className="flex flex-col gap-1.5">
                  <span className="text-xs font-semibold text-[#17251E] dark:text-[#E7EFE9]">
                    Password
                  </span>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-[#087849] dark:text-[#44C783] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type={showLoginPw ? 'text' : 'password'}
                      required
                      value={loginPassword}
                      onChange={(e) => setLoginPassword(e.target.value)}
                      placeholder="Enter your password"
                      className="w-full min-h-[46px] pl-10 pr-11 rounded-xl border border-[#DCE8E0] dark:border-[#253A2E] bg-[#F7FAF8] dark:bg-[#16241C] text-sm text-[#17251E] dark:text-[#E7EFE9] placeholder:text-[#7E9486] focus:outline-none focus:border-[#087849] focus:ring-2 focus:ring-[#087849]/15 transition-colors"
                    />
                    <button
                      type="button"
                      aria-label={showLoginPw ? 'Hide password' : 'Show password'}
                      onClick={() => setShowLoginPw((v) => !v)}
                      className="absolute right-1.5 top-1/2 -translate-y-1/2 min-w-[38px] min-h-[38px] rounded-lg inline-flex items-center justify-center text-[#526658] hover:text-[#087849] dark:hover:text-[#44C783]"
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
                      className="w-4 h-4 accent-[#087849] rounded"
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
                    className="font-semibold text-[#087849] dark:text-[#44C783] hover:underline min-h-[32px]"
                  >
                    Forgot Password?
                  </button>
                </div>

                <button
                  type="submit"
                  disabled={busy}
                  className="min-h-[48px] w-full rounded-2xl bg-[#087849] hover:bg-[#06623B] text-white dark:bg-[#2EA066] dark:text-[#07160E] text-sm font-bold inline-flex items-center justify-center gap-2 shadow-[0_6px_18px_rgba(8,120,73,0.25)] transition-all disabled:opacity-60 active:scale-[0.99]"
                >
                  <LogIn className="w-4 h-4" />
                  <span>{busy ? 'Logging in...' : 'Login'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setAuthMode('register');
                    setErrorMsg(null);
                    setSuccessMsg(null);
                  }}
                  className="w-full min-h-[46px] px-4 rounded-2xl bg-[#F7FAF8] dark:bg-[#16241C] border border-[#DCE8E0] dark:border-[#24392D] hover:bg-[#E6F7ED] dark:hover:bg-[#1B3325] flex items-center justify-between gap-2 text-xs transition-colors"
                >
                  <span className="text-[#526658] dark:text-[#96AB9C]">
                    New to Mana Grocery?
                  </span>
                  <span className="font-bold text-[#087849] dark:text-[#44C783] inline-flex items-center gap-1">
                    <span>Create New Account</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </span>
                </button>
              </form>
            )}

            {authMode === 'register' && (
              <form onSubmit={(e) => void handleRegisterSubmit(e)} className="flex flex-col gap-3.5">
                <div>
                  <h3 className="text-xl font-bold text-[#17251E] dark:text-[#E7EFE9] tracking-tight">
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
                    <UserIcon className="w-4 h-4 text-[#087849] dark:text-[#44C783] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      required
                      minLength={2}
                      value={regName}
                      onChange={(e) => setRegName(e.target.value)}
                      placeholder="e.g. Lakshmi Narayana"
                      className="w-full min-h-[46px] pl-10 pr-3.5 rounded-xl border border-[#DCE8E0] dark:border-[#253A2E] bg-[#F7FAF8] dark:bg-[#16241C] text-sm focus:outline-none focus:border-[#087849] focus:ring-2 focus:ring-[#087849]/15"
                    />
                  </div>
                </label>

                <label className="flex flex-col gap-1.5">
                  <span className="text-xs font-semibold text-[#17251E] dark:text-[#E7EFE9]">
                    Email Address
                  </span>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-[#087849] dark:text-[#44C783] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="email"
                      required
                      value={regEmail}
                      onChange={(e) => setRegEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="w-full min-h-[46px] pl-10 pr-3.5 rounded-xl border border-[#DCE8E0] dark:border-[#253A2E] bg-[#F7FAF8] dark:bg-[#16241C] text-sm focus:outline-none focus:border-[#087849] focus:ring-2 focus:ring-[#087849]/15"
                    />
                  </div>
                </label>

                <label className="flex flex-col gap-1.5">
                  <span className="text-xs font-semibold text-[#17251E] dark:text-[#E7EFE9]">
                    Password
                  </span>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-[#087849] dark:text-[#44C783] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type={showRegPw ? 'text' : 'password'}
                      required
                      value={regPassword}
                      onChange={(e) => setRegPassword(e.target.value)}
                      placeholder="Create a strong password"
                      className="w-full min-h-[46px] pl-10 pr-11 rounded-xl border border-[#DCE8E0] dark:border-[#253A2E] bg-[#F7FAF8] dark:bg-[#16241C] text-sm focus:outline-none focus:border-[#087849] focus:ring-2 focus:ring-[#087849]/15"
                    />
                    <button
                      type="button"
                      aria-label={showRegPw ? 'Hide password' : 'Show password'}
                      onClick={() => setShowRegPw((v) => !v)}
                      className="absolute right-1.5 top-1/2 -translate-y-1/2 min-w-[38px] min-h-[38px] inline-flex items-center justify-center text-[#526658]"
                    >
                      {showRegPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </label>

                {/* Password Strength Checklist */}
                <div className="rounded-2xl bg-[#F4FAF6] dark:bg-[#15241C] border border-[#DCE8E0] dark:border-[#24372C] p-3 grid grid-cols-2 gap-1.5 text-[11px]">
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
                          ? 'text-[#087849] dark:text-[#44C783] font-semibold'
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
                    <Lock className="w-4 h-4 text-[#087849] dark:text-[#44C783] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type={showRegPw ? 'text' : 'password'}
                      required
                      value={regConfirmPassword}
                      onChange={(e) => setRegConfirmPassword(e.target.value)}
                      placeholder="Re-enter password"
                      className="w-full min-h-[46px] pl-10 pr-3.5 rounded-xl border border-[#DCE8E0] dark:border-[#253A2E] bg-[#F7FAF8] dark:bg-[#16241C] text-sm focus:outline-none focus:border-[#087849] focus:ring-2 focus:ring-[#087849]/15"
                    />
                  </div>
                </label>

                <button
                  type="submit"
                  disabled={busy}
                  className="min-h-[48px] w-full rounded-2xl bg-[#087849] hover:bg-[#06623B] text-white dark:bg-[#2EA066] dark:text-[#07160E] text-sm font-bold inline-flex items-center justify-center gap-2 shadow-[0_6px_18px_rgba(8,120,73,0.25)] transition-all disabled:opacity-60"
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
                    <Mail className="w-4 h-4 text-[#087849] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="email"
                      required
                      value={forgotEmail}
                      onChange={(e) => setForgotEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="w-full min-h-[46px] pl-10 pr-3.5 rounded-xl border border-[#DCE8E0] dark:border-[#253A2E] bg-[#F7FAF8] dark:bg-[#16241C] text-sm"
                    />
                  </div>
                </label>

                <button
                  type="submit"
                  disabled={busy}
                  className="min-h-[48px] w-full rounded-2xl bg-[#087849] hover:bg-[#06623B] text-white dark:bg-[#2EA066] dark:text-[#07160E] text-sm font-bold shadow-[0_6px_18px_rgba(8,120,73,0.22)]"
                >
                  {busy ? 'Generating Reset Link...' : 'Send Password Reset Link'}
                </button>

                {forgotResult && (
                  <div className="rounded-2xl bg-[#E6F7ED] dark:bg-[#13291D] border border-[#B7E7CA] dark:border-[#2A593F] p-3.5 space-y-2 text-xs text-[#087849] dark:text-[#44C783]">
                    <p>{forgotResult.message}</p>
                    {forgotResult.previewResetLink && (
                      <button
                        type="button"
                        onClick={() => {
                          try {
                            const parsed = new URL(forgotResult.previewResetLink!);
                            const tok = parsed.searchParams.get('resetToken') || '';
                            setActiveResetToken(tok);
                            setAuthMode('reset');
                            setErrorMsg(null);
                          } catch {
                            // ignore
                          }
                        }}
                        className="min-h-[40px] px-3.5 rounded-xl bg-[#087849] text-white font-semibold inline-flex items-center gap-1.5"
                      >
                        <KeyRound className="w-3.5 h-3.5" />
                        <span>Open Secure Password Reset Form</span>
                      </button>
                    )}
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setAuthMode('login');
                    setErrorMsg(null);
                  }}
                  className="min-h-[38px] text-xs font-semibold text-[#526658] hover:text-[#087849] text-center"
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
                    <Lock className="w-4 h-4 text-[#087849] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type={showResetPw ? 'text' : 'password'}
                      required
                      value={resetNewPw}
                      onChange={(e) => setResetNewPw(e.target.value)}
                      placeholder="Minimum 8 characters"
                      className="w-full min-h-[46px] pl-10 pr-11 rounded-xl border border-[#DCE8E0] dark:border-[#253A2E] bg-[#F7FAF8] dark:bg-[#16241C] text-sm"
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

                <div className="rounded-2xl bg-[#F4FAF6] dark:bg-[#15241C] border border-[#DCE8E0] dark:border-[#24372C] p-3 grid grid-cols-2 gap-1.5 text-[11px]">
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
                          ? 'text-[#087849] dark:text-[#44C783] font-semibold'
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
                    className="w-full min-h-[46px] px-3.5 rounded-xl border border-[#DCE8E0] dark:border-[#253A2E] bg-[#F7FAF8] dark:bg-[#16241C] text-sm"
                  />
                </label>

                <button
                  type="submit"
                  disabled={busy}
                  className="min-h-[48px] w-full rounded-2xl bg-[#087849] text-white dark:bg-[#2EA066] dark:text-[#07160E] text-sm font-bold shadow-[0_6px_18px_rgba(8,120,73,0.22)]"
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
                  className="text-xs font-semibold text-[#526658] hover:text-[#087849] text-center"
                >
                  Cancel & Return to Login
                </button>
              </form>
            )}
          </div>

          {/* Signature Emerald Wave Brand Footer */}
          <div className="bg-[#087849] dark:bg-[#123D28] text-white px-6 py-4 flex items-center justify-between gap-3">
            <div className="inline-flex items-center gap-2.5">
              <span className="w-8 h-8 rounded-xl bg-white/15 inline-flex items-center justify-center">
                <ShoppingBag className="w-4 h-4 text-white" aria-hidden="true" />
              </span>
              <span className="text-xs sm:text-sm font-semibold tracking-tight">
                {lang === 'te' ? 'తాజా సరుకులు · ఆనందమైన ఇల్లు' : 'Fresh Groceries · Happy Home'}
              </span>
            </div>
            <span className="font-mono text-[11px] bg-white/15 px-2.5 py-1 rounded-lg">
              v{CLIENT_APP_VERSION}
            </span>
          </div>
        </div>

        {/* App Version & Check Updates Card for Guests */}
        <div className="rounded-2xl bg-white dark:bg-[#111D16] border border-[#DCE8E0] dark:border-[#223429] p-4 flex items-center justify-between gap-3 text-xs shadow-xs">
          <div>
            <p className="font-semibold text-[#17251E] dark:text-[#E7EFE9]">
              Mana Grocery Application Version
            </p>
            <p className="text-[#526658] dark:text-[#96AB9C] mt-0.5 font-mono">
              Installed: v{CLIENT_APP_VERSION} · Latest: v
              {versionInfo?.latestVersion || CLIENT_APP_VERSION}
            </p>
          </div>
          <button
            type="button"
            onClick={() => void onCheckUpdates()}
            className="min-h-[40px] px-3.5 rounded-xl border border-[#B7E7CA] dark:border-[#2A593F] bg-[#E6F7ED] dark:bg-[#17281E] text-[#087849] dark:text-[#44C783] font-semibold inline-flex items-center gap-1.5 hover:opacity-95"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Check Updates</span>
          </button>
        </div>

        {/* Profile Settings & Separated Admin Access Option */}
        <div className="rounded-2xl bg-white dark:bg-[#111D16] border border-[#DCE8E0] dark:border-[#223429] p-4 flex flex-col gap-3 text-xs shadow-xs">
          <p className="font-semibold text-[#17251E] dark:text-[#E7EFE9]">
            {lang === 'te' ? 'యాప్ సెట్టింగులు (Settings)' : 'App Settings & Preferences'}
          </p>
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={onToggleLang}
              className="min-h-[40px] px-3 rounded-xl border border-[#DCE8E0] dark:border-[#24372C] bg-[#F7FAF8] dark:bg-[#15241C] flex items-center justify-between gap-2 hover:bg-[#E6F7ED] dark:hover:bg-[#193325]"
            >
              <span className="inline-flex items-center gap-1.5 font-semibold">
                <Languages className="w-3.5 h-3.5 text-[#087849] dark:text-[#44C783]" />
                <span>Language</span>
              </span>
              <span className="text-[11px] font-bold text-[#087849] dark:text-[#44C783]">
                {lang === 'te' ? 'తెలుగు' : 'English'}
              </span>
            </button>
            <button
              type="button"
              onClick={onToggleDark}
              className="min-h-[40px] px-3 rounded-xl border border-[#DCE8E0] dark:border-[#24372C] bg-[#F7FAF8] dark:bg-[#15241C] flex items-center justify-between gap-2 hover:bg-[#E6F7ED] dark:hover:bg-[#193325]"
            >
              <span className="inline-flex items-center gap-1.5 font-semibold">
                {isDark ? (
                  <Moon className="w-3.5 h-3.5 text-[#F0C24D]" />
                ) : (
                  <Sun className="w-3.5 h-3.5 text-[#087849]" />
                )}
                <span>Appearance</span>
              </span>
              <span className="text-[11px] font-bold text-[#087849] dark:text-[#44C783]">
                {isDark ? 'Dark' : 'Light'}
              </span>
            </button>
          </div>
          <div className="pt-2 border-t border-[#EEF3EF] dark:border-[#1E2E25] flex items-center justify-between gap-2">
            <span className="text-[11px] text-[#526658] dark:text-[#96AB9C]">
              Authorized System Administration
            </span>
            <button
              type="button"
              onClick={onOpenAdminAccess}
              className="min-h-[34px] px-3 rounded-lg border border-[#DCE8E0] dark:border-[#253A2E] text-[11px] font-semibold text-[#425749] dark:text-[#B2C7B9] hover:text-[#087849] hover:border-[#087849] inline-flex items-center gap-1.5 transition-colors"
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
    <section className="flex flex-col gap-5 pb-6">
      {/* Top Profile Header Card */}
      <div className="rounded-3xl bg-gradient-to-r from-[#087849] to-[#0E945B] text-white p-5 sm:p-6 shadow-[0_10px_28px_rgba(8,120,73,0.18)] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          {user.avatarUrl ? (
            <img
              src={user.avatarUrl}
              alt={user.name}
              className="w-16 h-16 rounded-2xl object-cover border-2 border-white/50 bg-white/10 shrink-0 shadow-sm"
            />
          ) : (
            <div className="w-16 h-16 rounded-2xl bg-white text-[#087849] font-extrabold text-xl inline-flex items-center justify-center shrink-0 shadow-sm">
              {avatarInitials || 'MG'}
            </div>
          )}

          <div className="min-w-0">
            <h2 className="text-xl font-bold truncate tracking-tight">{user.name}</h2>
            <p className="text-xs sm:text-sm text-[#D8F3E3] truncate">{user.email}</p>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-2 text-[11px] text-[#E6F7ED]">
              <span className="font-mono bg-black/20 px-2.5 py-0.5 rounded-lg">
                ID: {user.id}
              </span>
              <span className="inline-flex items-center gap-1">
                <Calendar className="w-3 h-3" />
                Joined {new Date(user.createdAt).toLocaleDateString()}
              </span>
            </div>
          </div>
        </div>

        <button
          type="button"
          disabled={busy}
          onClick={() => void handleLogout()}
          className="min-h-[44px] px-4 rounded-xl bg-white/18 hover:bg-white/25 text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 shrink-0 transition-colors"
        >
          <LogOut className="w-4 h-4" />
          <span>{lang === 'te' ? 'లాగ్ అవుట్ (Logout)' : 'Logout'}</span>
        </button>
      </div>

      {/* Sub-navigation Tabs */}
      <div className="flex flex-wrap gap-2">
        {(
          [
            { id: 'overview', label: lang === 'te' ? 'ప్రొఫైల్ (Profile)' : 'Profile', Icon: UserIcon },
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
            { id: 'edit', label: lang === 'te' ? 'ప్రొఫైల్ మార్చండి' : 'Edit Profile', Icon: Camera },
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
          ] as const
        ).map(({ id, label, Icon }) => {
          const active = subTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => {
                setSubTab(id);
                setErrorMsg(null);
                setSuccessMsg(null);
              }}
              className={`min-h-[42px] px-3.5 rounded-2xl text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 border transition-all ${
                active
                  ? 'bg-[#E6F7ED] border-[#96DFB5] text-[#087849] dark:bg-[#193827] dark:border-[#2A593F] dark:text-[#44C783] shadow-xs'
                  : 'bg-white dark:bg-[#111D16] border-[#DCE8E0] dark:border-[#223429] text-[#425749] dark:text-[#B2C7B9] hover:bg-[#F2F7F4]'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span>{label}</span>
            </button>
          );
        })}
      </div>

      {errorMsg && (
        <div className="rounded-2xl bg-[#FEF2F2] dark:bg-[#2A1212] border border-[#FECACA] dark:border-[#5B2121] p-3.5 text-xs sm:text-sm text-[#B91C1C] dark:text-[#FCA5A5]">
          {errorMsg}
        </div>
      )}
      {successMsg && (
        <div className="rounded-2xl bg-[#E6F7ED] dark:bg-[#13291D] border border-[#B7E7CA] dark:border-[#2A593F] p-3.5 text-xs sm:text-sm text-[#087849] dark:text-[#44C783]">
          {successMsg}
        </div>
      )}

      {/* SUBTAB 1: PROFILE OVERVIEW */}
      {subTab === 'overview' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="rounded-2xl bg-white dark:bg-[#111D16] border border-[#DCE8E0] dark:border-[#223429] p-5 flex flex-col gap-3 shadow-xs">
            <h3 className="text-sm font-bold text-[#17251E] dark:text-[#E7EFE9]">
              Account Information
            </h3>
            <dl className="grid grid-cols-2 gap-y-2.5 text-xs">
              <dt className="text-[#526658] dark:text-[#96AB9C]">Full Name</dt>
              <dd className="font-semibold text-right text-[#17251E] dark:text-[#E7EFE9]">
                {user.name}
              </dd>
              <dt className="text-[#526658] dark:text-[#96AB9C]">Registered Email</dt>
              <dd className="font-semibold text-right break-all">{user.email}</dd>
              <dt className="text-[#526658] dark:text-[#96AB9C]">User ID</dt>
              <dd className="font-mono font-semibold text-right">{user.id}</dd>
              <dt className="text-[#526658] dark:text-[#96AB9C]">Account Created</dt>
              <dd className="text-right">{new Date(user.createdAt).toLocaleString()}</dd>
              <dt className="text-[#526658] dark:text-[#96AB9C]">Saved Monthly Lists</dt>
              <dd className="font-bold text-[#087849] dark:text-[#44C783] text-right">
                {combinedMonthSummaries.length}
              </dd>
            </dl>
          </div>

          <div className="rounded-2xl bg-white dark:bg-[#111D16] border border-[#DCE8E0] dark:border-[#223429] p-5 flex flex-col gap-3 shadow-xs">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-[#17251E] dark:text-[#E7EFE9] inline-flex items-center gap-2">
                <MonitorSmartphone className="w-4 h-4 text-[#087849] dark:text-[#44C783]" />
                <span>Application Version & Updates</span>
              </h3>
              <span className="font-mono text-xs px-2.5 py-0.5 rounded-lg bg-[#E6F7ED] dark:bg-[#193827] text-[#087849] dark:text-[#44C783] font-bold">
                v{CLIENT_APP_VERSION}
              </span>
            </div>

            <div className="text-xs text-[#425749] dark:text-[#B2C7B9] space-y-1.5">
              <p>
                Latest Version: <strong>v{versionInfo?.latestVersion || CLIENT_APP_VERSION}</strong>
              </p>
              <p>
                Device: <strong>{user.deviceDetails?.deviceInfo || 'Web / Mobile'}</strong>
              </p>
              <p>
                Status:{' '}
                {versionInfo?.updateAvailable ? (
                  <span className="text-[#B45309] dark:text-[#FCD34D] font-bold">
                    Update Available (v{versionInfo.latestVersion})
                  </span>
                ) : (
                  <span className="text-[#087849] dark:text-[#44C783] font-bold">Up to date</span>
                )}
              </p>
            </div>

            <div className="flex flex-wrap gap-2 mt-auto pt-1">
              <button
                type="button"
                onClick={() => void onCheckUpdates()}
                className="min-h-[40px] px-3.5 rounded-xl border border-[#B7E7CA] dark:border-[#2A593F] bg-[#F7FAF8] dark:bg-[#15241C] text-xs font-semibold text-[#087849] dark:text-[#44C783] inline-flex items-center gap-1.5"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Check for Updates</span>
              </button>
              {versionInfo?.updateAvailable && (
                <button
                  type="button"
                  onClick={() => void onUpdateAppNow()}
                  className="min-h-[40px] px-3.5 rounded-xl bg-[#087849] text-white text-xs font-semibold"
                >
                  Update Now
                </button>
              )}
            </div>
          </div>

          {/* Notifications Preferences */}
          <div className="md:col-span-2 rounded-2xl bg-white dark:bg-[#111D16] border border-[#DCE8E0] dark:border-[#223429] p-5 flex flex-col gap-3 shadow-xs">
            <h3 className="text-sm font-bold text-[#17251E] dark:text-[#E7EFE9] inline-flex items-center gap-2">
              <Bell className="w-4 h-4 text-[#087849] dark:text-[#44C783]" />
              <span>Notification Settings</span>
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              {(
                [
                  { key: 'updates', label: 'Application Update Alerts' },
                  { key: 'announcements', label: 'Feature & Security Announcements' },
                  { key: 'pushEnabled', label: 'Browser Push Notifications' },
                ] as const
              ).map(({ key, label }) => (
                <label
                  key={key}
                  className="rounded-xl border border-[#DCE8E0] dark:border-[#24372C] bg-[#F7FAF8] dark:bg-[#15231B] p-3.5 flex items-center justify-between gap-2 cursor-pointer"
                >
                  <span className="font-medium">{label}</span>
                  <input
                    type="checkbox"
                    checked={notificationPrefs[key]}
                    onChange={() => void handleTogglePref(key)}
                    className="w-4 h-4 accent-[#087849]"
                  />
                </label>
              ))}
            </div>
          </div>

          {/* Session & Account Deletion Actions */}
          <div className="md:col-span-2 rounded-2xl bg-white dark:bg-[#111D16] border border-[#DCE8E0] dark:border-[#223429] p-5 flex flex-col gap-3 shadow-xs">
            <h3 className="text-sm font-bold text-[#17251E] dark:text-[#E7EFE9]">
              Account Security Controls
            </h3>
            <div className="flex flex-wrap gap-2.5">
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleLogoutAll()}
                className="min-h-[42px] px-4 rounded-xl border border-[#DCE8E0] dark:border-[#2A593F] text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-[#F2F7F4] dark:hover:bg-[#182B20]"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Logout All Devices</span>
              </button>

              <button
                type="button"
                onClick={() => setConfirmDeleteOpen((v) => !v)}
                className="min-h-[42px] px-4 rounded-xl border border-[#FECACA] dark:border-[#5B2121] text-[#B91C1C] dark:text-[#FCA5A5] text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-[#FEF2F2] dark:hover:bg-[#2A1212]"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Delete My Account</span>
              </button>
            </div>

            {confirmDeleteOpen && (
              <form
                onSubmit={(e) => void handleDeleteAccountSubmit(e)}
                className="mt-2 rounded-2xl bg-[#FEF2F2] dark:bg-[#2A1212] border border-[#FECACA] dark:border-[#5B2121] p-4 flex flex-col sm:flex-row gap-2.5 items-stretch sm:items-center"
              >
                <input
                  type="password"
                  required
                  value={deletePassword}
                  onChange={(e) => setDeletePassword(e.target.value)}
                  placeholder="Enter your current password to confirm deletion"
                  className="flex-1 min-h-[42px] px-3.5 rounded-xl border border-[#FCA5A5] bg-white dark:bg-[#141F18] text-xs"
                />
                <button
                  type="submit"
                  disabled={busy}
                  className="min-h-[42px] px-4 rounded-xl bg-[#DC2626] text-white text-xs font-bold"
                >
                  Permanently Delete
                </button>
              </form>
            )}
          </div>

          {/* Language, Appearance & Separated Admin Access Settings */}
          <div className="md:col-span-2 rounded-2xl bg-white dark:bg-[#111D16] border border-[#DCE8E0] dark:border-[#223429] p-5 flex flex-col gap-3 shadow-xs text-xs">
            <h3 className="text-sm font-bold text-[#17251E] dark:text-[#E7EFE9]">
              {lang === 'te'
                ? 'భాష, థీమ్ & సిస్టమ్ సెట్టింగులు'
                : 'Language, Appearance & System Settings'}
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={onToggleLang}
                className="min-h-[42px] px-3.5 rounded-xl border border-[#DCE8E0] dark:border-[#24372C] bg-[#F7FAF8] dark:bg-[#15241C] flex items-center justify-between gap-2 hover:bg-[#E6F7ED] dark:hover:bg-[#193325]"
              >
                <span className="inline-flex items-center gap-2 font-semibold">
                  <Languages className="w-4 h-4 text-[#087849] dark:text-[#44C783]" />
                  <span>Language Settings</span>
                </span>
                <span className="font-bold text-[#087849] dark:text-[#44C783]">
                  {lang === 'te' ? 'తెలుగు / EN' : 'EN / తెలుగు'}
                </span>
              </button>
              <button
                type="button"
                onClick={onToggleDark}
                className="min-h-[42px] px-3.5 rounded-xl border border-[#DCE8E0] dark:border-[#24372C] bg-[#F7FAF8] dark:bg-[#15241C] flex items-center justify-between gap-2 hover:bg-[#E6F7ED] dark:hover:bg-[#193325]"
              >
                <span className="inline-flex items-center gap-2 font-semibold">
                  {isDark ? (
                    <Moon className="w-4 h-4 text-[#F0C24D]" />
                  ) : (
                    <Sun className="w-4 h-4 text-[#087849]" />
                  )}
                  <span>Appearance Settings</span>
                </span>
                <span className="font-bold text-[#087849] dark:text-[#44C783]">
                  {isDark ? 'Dark Mode' : 'Light Mode'}
                </span>
              </button>
            </div>
            <div className="pt-2 border-t border-[#EEF3EF] dark:border-[#1E2E25] flex items-center justify-between gap-2">
              <span className="text-[11px] text-[#526658] dark:text-[#96AB9C]">
                Application Version: v{CLIENT_APP_VERSION} · Authorized Staff Only
              </span>
              <button
                type="button"
                onClick={onOpenAdminAccess}
                className="min-h-[34px] px-3 rounded-lg border border-[#DCE8E0] dark:border-[#253A2E] text-[11px] font-semibold text-[#425749] dark:text-[#B2C7B9] hover:text-[#087849] hover:border-[#087849] inline-flex items-center gap-1.5 transition-colors"
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>Admin Access</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* SUBTAB 2: MY GROCERY LISTS */}
      {subTab === 'lists' && (
        <div className="rounded-2xl bg-white dark:bg-[#111D16] border border-[#DCE8E0] dark:border-[#223429] p-5 flex flex-col gap-3 shadow-xs">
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
                  className="rounded-2xl border border-[#DCE8E0] dark:border-[#24372C] p-4 flex flex-col gap-2 bg-[#F7FAF8] dark:bg-[#15241C]"
                >
                  <div className="flex items-center justify-between">
                    <strong className="text-sm text-[#17251E] dark:text-[#E7EFE9]">
                      {formatMonthLabel(m.monthKey, lang)}
                    </strong>
                    <span className="font-mono text-xs text-[#087849] dark:text-[#44C783] font-bold">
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
                    className="min-h-[38px] px-3.5 rounded-xl bg-[#087849] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 self-start mt-1"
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
        <div className="rounded-2xl bg-white dark:bg-[#111D16] border border-[#DCE8E0] dark:border-[#223429] p-5 flex flex-col gap-4 shadow-xs">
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
                className="rounded-2xl border border-[#DCE8E0] dark:border-[#24372C] p-4 flex flex-col gap-2.5 bg-[#F7FAF8] dark:bg-[#15241C]"
              >
                <div className="flex items-center justify-between border-b border-[#E3EDE7] dark:border-[#213328] pb-2">
                  <strong className="text-sm text-[#087849] dark:text-[#44C783]">
                    {formatMonthLabel(m.monthKey, lang)}
                  </strong>
                  <span className="text-xs font-semibold text-[#526658] dark:text-[#96AB9C]">
                    {m.purchasedItems.length} purchased
                  </span>
                </div>
                <ul className="divide-y divide-[#E7EFEA] dark:divide-[#1E2F25] text-xs">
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
                      <span className="font-mono font-bold text-[#087849] dark:text-[#44C783] shrink-0">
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
          className="rounded-2xl bg-white dark:bg-[#111D16] border border-[#DCE8E0] dark:border-[#223429] p-5 flex flex-col gap-4 max-w-lg shadow-xs"
        >
          <h3 className="text-base font-bold text-[#17251E] dark:text-[#E7EFE9]">Edit Profile</h3>

          <div className="flex items-center gap-4">
            {editAvatarUrl ? (
              <img
                src={editAvatarUrl}
                alt="Preview"
                className="w-16 h-16 rounded-2xl object-cover border border-[#DCE8E0]"
              />
            ) : (
              <div className="w-16 h-16 rounded-2xl bg-[#E6F7ED] text-[#087849] font-bold text-lg inline-flex items-center justify-center">
                {avatarInitials || 'MG'}
              </div>
            )}
            <div className="flex flex-wrap gap-2">
              <label className="min-h-[40px] px-3.5 rounded-xl bg-[#E6F7ED] dark:bg-[#173223] border border-[#B7E7CA] dark:border-[#2A593F] text-xs font-semibold text-[#087849] dark:text-[#44C783] inline-flex items-center gap-1.5 cursor-pointer">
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
                  className="min-h-[40px] px-3 rounded-xl border border-[#DCE8E0] text-xs font-semibold text-[#526658]"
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
              className="w-full min-h-[46px] px-3.5 rounded-xl border border-[#DCE8E0] dark:border-[#253A2E] bg-[#F7FAF8] dark:bg-[#16241C] text-sm"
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
              className="w-full min-h-[46px] px-3.5 rounded-xl border border-[#DCE8E0] dark:border-[#253A2E] bg-[#EEF3EF] dark:bg-[#152019] text-sm text-[#526658]"
            />
          </label>

          <button
            type="submit"
            disabled={busy}
            className="min-h-[46px] px-5 rounded-xl bg-[#087849] text-white text-sm font-bold self-start shadow-xs"
          >
            {busy ? 'Saving...' : 'Save Profile Changes'}
          </button>
        </form>
      )}

      {/* SUBTAB 5: CHANGE PASSWORD */}
      {subTab === 'password' && (
        <form
          onSubmit={(e) => void handleChangePassword(e)}
          className="rounded-2xl bg-white dark:bg-[#111D16] border border-[#DCE8E0] dark:border-[#223429] p-5 flex flex-col gap-3.5 max-w-lg shadow-xs"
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
              className="w-full min-h-[46px] px-3.5 rounded-xl border border-[#DCE8E0] dark:border-[#253A2E] bg-[#F7FAF8] dark:bg-[#16241C] text-sm"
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
                className="w-full min-h-[46px] pl-3.5 pr-11 rounded-xl border border-[#DCE8E0] dark:border-[#253A2E] bg-[#F7FAF8] dark:bg-[#16241C] text-sm"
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

          <div className="rounded-2xl bg-[#F4FAF6] dark:bg-[#15241C] border border-[#DCE8E0] dark:border-[#24372C] p-3 grid grid-cols-2 gap-1.5 text-[11px]">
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
                  rule.ok ? 'text-[#087849] font-semibold' : 'text-[#526658]'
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
              className="w-full min-h-[46px] px-3.5 rounded-xl border border-[#DCE8E0] dark:border-[#253A2E] bg-[#F7FAF8] dark:bg-[#16241C] text-sm"
            />
          </label>

          <button
            type="submit"
            disabled={busy}
            className="min-h-[46px] px-5 rounded-xl bg-[#087849] text-white text-sm font-bold self-start shadow-xs"
          >
            {busy ? 'Updating...' : 'Update Password'}
          </button>
        </form>
      )}

      {/* SUBTAB 6: PRIVACY POLICY */}
      {subTab === 'privacy' && (
        <div className="rounded-2xl bg-white dark:bg-[#111D16] border border-[#DCE8E0] dark:border-[#223429] p-5 flex flex-col gap-3 text-xs sm:text-sm text-[#425749] dark:text-[#B2C7B9] leading-relaxed shadow-xs">
          <h3 className="text-base font-bold text-[#17251E] dark:text-[#E7EFE9] inline-flex items-center gap-2">
            <FileText className="w-4 h-4 text-[#087849]" />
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
            <strong>Your Control:</strong> You can edit your profile, log out from all devices, or
            permanently delete your account and all saved lists at any time from your Profile page.
          </p>
        </div>
      )}
    </section>
  );
}
