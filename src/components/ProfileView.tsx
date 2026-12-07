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
  ListChecks,
  Lock,
  LogIn,
  LogOut,
  Mail,
  MonitorSmartphone,
  RefreshCw,
  Shield,
  ShoppingBag,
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
  user: UserAccountProfile | null;
  versionInfo: VersionCheckResult | null;
  notificationPrefs: NotificationPrefs;
  resetToken: string | null;
  onClearResetToken: () => void;
  onUserChanged: (user: UserAccountProfile | null) => void;
  onPrefsChanged: (prefs: NotificationPrefs) => void;
  onOpenMonthInList: (monthKey: string) => void;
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
  user,
  versionInfo,
  notificationPrefs,
  resetToken,
  onClearResetToken,
  onUserChanged,
  onPrefsChanged,
  onOpenMonthInList,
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
    if (regPassword !== regConfirmPassword) {
      setErrorMsg('Password and Confirm Password do not match.');
      return;
    }
    setBusy(true);
    try {
      const res = await registerUser({
        name: regName.trim(),
        email: regEmail.trim(),
        password: regPassword,
        confirmPassword: regConfirmPassword,
      });
      onUserChanged(res.user);
      onPrefsChanged(res.user.notificationPrefs);
      setRegPassword('');
      setRegConfirmPassword('');
      onNotify(
        lang === 'te'
          ? 'ఖాతా విజయవంతంగా సృష్టించబడింది!'
          : 'Account created and signed in!'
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
      <section className="max-w-lg mx-auto w-full flex flex-col gap-5 pb-4">
        {/* Green Banner */}
        <div className="rounded-2xl bg-[#146c43] text-white p-5 sm:p-6 shadow-sm">
          <div className="flex items-center gap-3">
            <span className="w-11 h-11 rounded-2xl bg-white/15 inline-flex items-center justify-center shrink-0">
              <UserIcon className="w-6 h-6" aria-hidden="true" />
            </span>
            <div>
              <h2 className="text-lg sm:text-xl font-bold">
                {lang === 'te' ? 'నా ప్రొఫైల్ & ఖాతా' : 'Mana Grocery Profile'}
              </h2>
              <p className="text-xs sm:text-sm text-[#d8f3e3] mt-0.5">
                {lang === 'te'
                  ? 'మీ నెలవారీ సరుకుల జాబితాలు & షాపింగ్ చరిత్రను సురక్షితంగా భద్రపరుచుకోండి.'
                  : 'Save your monthly grocery lists and shopping history privately across sessions.'}
              </p>
            </div>
          </div>

          {authMode !== 'reset' && (
            <div className="mt-4 grid grid-cols-2 gap-2 bg-black/15 p-1 rounded-xl">
              <button
                type="button"
                onClick={() => {
                  setAuthMode('login');
                  setErrorMsg(null);
                  setSuccessMsg(null);
                }}
                className={`min-h-[40px] rounded-lg text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 transition-colors ${
                  authMode === 'login' || authMode === 'forgot'
                    ? 'bg-white text-[#146c43] shadow-xs'
                    : 'text-white/90 hover:bg-white/10'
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
                className={`min-h-[40px] rounded-lg text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 transition-colors ${
                  authMode === 'register'
                    ? 'bg-white text-[#146c43] shadow-xs'
                    : 'text-white/90 hover:bg-white/10'
                }`}
              >
                <UserPlus className="w-4 h-4" />
                <span>{lang === 'te' ? 'కొత్త ఖాతా (Register)' : 'Create Account'}</span>
              </button>
            </div>
          )}
        </div>

        {/* Auth Form Card */}
        <div className="rounded-2xl bg-white dark:bg-[#111d16] border border-[#dce5dd] dark:border-[#223429] p-5 sm:p-6 shadow-xs flex flex-col gap-4">
          {errorMsg && (
            <div className="rounded-xl bg-[#fef2f2] dark:bg-[#2a1212] border border-[#fecaca] dark:border-[#5b2121] p-3 text-xs sm:text-sm text-[#b91c1c] dark:text-[#fca5a5]">
              {errorMsg}
            </div>
          )}
          {successMsg && (
            <div className="rounded-xl bg-[#ecfdf3] dark:bg-[#13291d] border border-[#bbf7d0] dark:border-[#2a593f] p-3 text-xs sm:text-sm text-[#146c43] dark:text-[#44c783]">
              {successMsg}
            </div>
          )}

          {authMode === 'login' && (
            <form onSubmit={(e) => void handleLoginSubmit(e)} className="flex flex-col gap-3.5">
              <div>
                <h3 className="text-base font-bold text-[#142018] dark:text-[#e7efe9]">
                  {lang === 'te' ? 'మీ ఖాతాలోకి లాగిన్ అవ్వండి' : 'Sign In to Your Account'}
                </h3>
                <p className="text-xs text-[#526658] dark:text-[#96ab9c] mt-0.5">
                  No OTP required — sign in directly with your registered email and password.
                </p>
              </div>

              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-semibold text-[#142018] dark:text-[#e7efe9]">
                  Email Address
                </span>
                <div className="relative">
                  <Mail className="w-4 h-4 text-[#526658] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="email"
                    required
                    value={loginEmail}
                    onChange={(e) => setLoginEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full min-h-[44px] pl-10 pr-3.5 rounded-xl border border-[#dce5dd] dark:border-[#253a2e] bg-[#f8faf8] dark:bg-[#16241c] text-sm"
                  />
                </div>
              </label>

              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-semibold text-[#142018] dark:text-[#e7efe9]">
                  Password
                </span>
                <div className="relative">
                  <Lock className="w-4 h-4 text-[#526658] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type={showLoginPw ? 'text' : 'password'}
                    required
                    value={loginPassword}
                    onChange={(e) => setLoginPassword(e.target.value)}
                    placeholder="Enter your password"
                    className="w-full min-h-[44px] pl-10 pr-11 rounded-xl border border-[#dce5dd] dark:border-[#253a2e] bg-[#f8faf8] dark:bg-[#16241c] text-sm"
                  />
                  <button
                    type="button"
                    aria-label={showLoginPw ? 'Hide password' : 'Show password'}
                    onClick={() => setShowLoginPw((v) => !v)}
                    className="absolute right-2 top-1/2 -translate-y-1/2 min-w-[36px] min-h-[36px] inline-flex items-center justify-center text-[#526658] hover:text-[#146c43]"
                  >
                    {showLoginPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </label>

              <div className="flex items-center justify-between gap-2 text-xs">
                <label className="inline-flex items-center gap-2 cursor-pointer text-[#425749] dark:text-[#b2c7b9]">
                  <input
                    type="checkbox"
                    checked={rememberMe}
                    onChange={(e) => setRememberMe(e.target.checked)}
                    className="w-4 h-4 accent-[#146c43] rounded"
                  />
                  <span>Remember Me</span>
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
                  className="font-semibold text-[#146c43] dark:text-[#44c783] hover:underline"
                >
                  Forgot Password?
                </button>
              </div>

              <button
                type="submit"
                disabled={busy}
                className="min-h-[46px] w-full rounded-xl bg-[#146c43] text-white dark:bg-[#2ea066] dark:text-[#07160e] text-sm font-bold inline-flex items-center justify-center gap-2 hover:opacity-95 disabled:opacity-60"
              >
                <LogIn className="w-4 h-4" />
                <span>{busy ? 'Logging in...' : 'Login'}</span>
              </button>

              <p className="text-center text-xs text-[#526658] dark:text-[#96ab9c] pt-1">
                New to Mana Grocery?{' '}
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode('register');
                    setErrorMsg(null);
                    setSuccessMsg(null);
                  }}
                  className="font-bold text-[#146c43] dark:text-[#44c783] hover:underline"
                >
                  Create New Account
                </button>
              </p>
            </form>
          )}

          {authMode === 'register' && (
            <form onSubmit={(e) => void handleRegisterSubmit(e)} className="flex flex-col gap-3.5">
              <div>
                <h3 className="text-base font-bold text-[#142018] dark:text-[#e7efe9]">
                  {lang === 'te' ? 'కొత్త ఖాతా సృష్టించండి' : 'Create New Account'}
                </h3>
                <p className="text-xs text-[#526658] dark:text-[#96ab9c] mt-0.5">
                  Instant registration with email and password — no OTP verification needed.
                </p>
              </div>

              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-semibold text-[#142018] dark:text-[#e7efe9]">
                  Full Name
                </span>
                <input
                  type="text"
                  required
                  minLength={2}
                  value={regName}
                  onChange={(e) => setRegName(e.target.value)}
                  placeholder="e.g. Lakshmi Narayana"
                  className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#dce5dd] dark:border-[#253a2e] bg-[#f8faf8] dark:bg-[#16241c] text-sm"
                />
              </label>

              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-semibold text-[#142018] dark:text-[#e7efe9]">
                  Email Address
                </span>
                <input
                  type="email"
                  required
                  value={regEmail}
                  onChange={(e) => setRegEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#dce5dd] dark:border-[#253a2e] bg-[#f8faf8] dark:bg-[#16241c] text-sm"
                />
              </label>

              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-semibold text-[#142018] dark:text-[#e7efe9]">
                  Password
                </span>
                <div className="relative">
                  <input
                    type={showRegPw ? 'text' : 'password'}
                    required
                    value={regPassword}
                    onChange={(e) => setRegPassword(e.target.value)}
                    placeholder="Create a strong password"
                    className="w-full min-h-[44px] pl-3.5 pr-11 rounded-xl border border-[#dce5dd] dark:border-[#253a2e] bg-[#f8faf8] dark:bg-[#16241c] text-sm"
                  />
                  <button
                    type="button"
                    aria-label={showRegPw ? 'Hide password' : 'Show password'}
                    onClick={() => setShowRegPw((v) => !v)}
                    className="absolute right-2 top-1/2 -translate-y-1/2 min-w-[36px] min-h-[36px] inline-flex items-center justify-center text-[#526658]"
                  >
                    {showRegPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </label>

              {/* Password Strength Checklist */}
              <div className="rounded-xl bg-[#f5faf6] dark:bg-[#15241c] border border-[#dce5dd] dark:border-[#24372c] p-3 grid grid-cols-2 gap-1.5 text-[11px]">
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
                        ? 'text-[#146c43] dark:text-[#44c783] font-semibold'
                        : 'text-[#526658] dark:text-[#96ab9c]'
                    }`}
                  >
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                    <span>{rule.label}</span>
                  </span>
                ))}
              </div>

              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-semibold text-[#142018] dark:text-[#e7efe9]">
                  Confirm Password
                </span>
                <input
                  type={showRegPw ? 'text' : 'password'}
                  required
                  value={regConfirmPassword}
                  onChange={(e) => setRegConfirmPassword(e.target.value)}
                  placeholder="Re-enter password"
                  className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#dce5dd] dark:border-[#253a2e] bg-[#f8faf8] dark:bg-[#16241c] text-sm"
                />
              </label>

              <button
                type="submit"
                disabled={busy}
                className="min-h-[46px] w-full rounded-xl bg-[#146c43] text-white dark:bg-[#2ea066] dark:text-[#07160e] text-sm font-bold inline-flex items-center justify-center gap-2 hover:opacity-95 disabled:opacity-60"
              >
                <UserPlus className="w-4 h-4" />
                <span>{busy ? 'Creating Account...' : 'Create Account'}</span>
              </button>
            </form>
          )}

          {authMode === 'forgot' && (
            <form onSubmit={(e) => void handleForgotSubmit(e)} className="flex flex-col gap-3.5">
              <div>
                <h3 className="text-base font-bold text-[#142018] dark:text-[#e7efe9]">
                  Reset Your Password
                </h3>
                <p className="text-xs text-[#526658] dark:text-[#96ab9c] mt-0.5">
                  Enter your registered email address to generate a secure single-use reset link.
                </p>
              </div>

              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-semibold text-[#142018] dark:text-[#e7efe9]">
                  Registered Email Address
                </span>
                <input
                  type="email"
                  required
                  value={forgotEmail}
                  onChange={(e) => setForgotEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#dce5dd] dark:border-[#253a2e] bg-[#f8faf8] dark:bg-[#16241c] text-sm"
                />
              </label>

              <button
                type="submit"
                disabled={busy}
                className="min-h-[46px] w-full rounded-xl bg-[#146c43] text-white dark:bg-[#2ea066] dark:text-[#07160e] text-sm font-bold"
              >
                {busy ? 'Generating Reset Link...' : 'Send Password Reset Link'}
              </button>

              {forgotResult && (
                <div className="rounded-xl bg-[#ecfdf3] dark:bg-[#13291d] border border-[#bbf7d0] dark:border-[#2a593f] p-3.5 space-y-2 text-xs text-[#146c43] dark:text-[#44c783]">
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
                      className="min-h-[38px] px-3.5 rounded-lg bg-[#146c43] text-white font-semibold inline-flex items-center gap-1.5"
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
                className="text-xs font-semibold text-[#526658] hover:text-[#146c43] text-center"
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
                <h3 className="text-base font-bold text-[#142018] dark:text-[#e7efe9]">
                  Set a New Password
                </h3>
                <p className="text-xs text-[#526658] dark:text-[#96ab9c] mt-0.5">
                  Choose a strong password to regain access to your Mana Grocery account.
                </p>
              </div>

              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-semibold text-[#142018] dark:text-[#e7efe9]">
                  New Password
                </span>
                <div className="relative">
                  <input
                    type={showResetPw ? 'text' : 'password'}
                    required
                    value={resetNewPw}
                    onChange={(e) => setResetNewPw(e.target.value)}
                    placeholder="Minimum 8 characters"
                    className="w-full min-h-[44px] pl-3.5 pr-11 rounded-xl border border-[#dce5dd] dark:border-[#253a2e] bg-[#f8faf8] dark:bg-[#16241c] text-sm"
                  />
                  <button
                    type="button"
                    onClick={() => setShowResetPw((v) => !v)}
                    className="absolute right-2 top-1/2 -translate-y-1/2 min-w-[36px] min-h-[36px] inline-flex items-center justify-center text-[#526658]"
                  >
                    {showResetPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </label>

              <div className="rounded-xl bg-[#f5faf6] dark:bg-[#15241c] border border-[#dce5dd] dark:border-[#24372c] p-3 grid grid-cols-2 gap-1.5 text-[11px]">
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
                        ? 'text-[#146c43] dark:text-[#44c783] font-semibold'
                        : 'text-[#526658] dark:text-[#96ab9c]'
                    }`}
                  >
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                    <span>{rule.label}</span>
                  </span>
                ))}
              </div>

              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-semibold text-[#142018] dark:text-[#e7efe9]">
                  Confirm New Password
                </span>
                <input
                  type={showResetPw ? 'text' : 'password'}
                  required
                  value={resetConfirmPw}
                  onChange={(e) => setResetConfirmPw(e.target.value)}
                  placeholder="Confirm new password"
                  className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#dce5dd] dark:border-[#253a2e] bg-[#f8faf8] dark:bg-[#16241c] text-sm"
                />
              </label>

              <button
                type="submit"
                disabled={busy}
                className="min-h-[46px] w-full rounded-xl bg-[#146c43] text-white dark:bg-[#2ea066] dark:text-[#07160e] text-sm font-bold"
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
                className="text-xs font-semibold text-[#526658] hover:text-[#146c43] text-center"
              >
                Cancel & Return to Login
              </button>
            </form>
          )}
        </div>

        {/* App Version & Privacy Info for Guests */}
        <div className="rounded-2xl bg-[#f7faf8] dark:bg-[#111d16] border border-[#dce5dd] dark:border-[#223429] p-4 flex items-center justify-between gap-3 text-xs">
          <div>
            <p className="font-semibold text-[#142018] dark:text-[#e7efe9]">
              Mana Grocery Application Version
            </p>
            <p className="text-[#526658] dark:text-[#96ab9c] mt-0.5 font-mono">
              Installed: v{CLIENT_APP_VERSION} · Latest: v
              {versionInfo?.latestVersion || CLIENT_APP_VERSION}
            </p>
          </div>
          <button
            type="button"
            onClick={() => void onCheckUpdates()}
            className="min-h-[38px] px-3 rounded-xl border border-[#b9d9c6] dark:border-[#2a593f] bg-white dark:bg-[#17281e] text-[#146c43] dark:text-[#44c783] font-semibold inline-flex items-center gap-1.5"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Check Updates</span>
          </button>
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
    <section className="flex flex-col gap-5 pb-4">
      {/* Top Profile Header Card */}
      <div className="rounded-2xl bg-[#146c43] text-white p-5 sm:p-6 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          {user.avatarUrl ? (
            <img
              src={user.avatarUrl}
              alt={user.name}
              className="w-16 h-16 rounded-2xl object-cover border-2 border-white/40 bg-white/10 shrink-0"
            />
          ) : (
            <div className="w-16 h-16 rounded-2xl bg-white text-[#146c43] font-extrabold text-xl inline-flex items-center justify-center shrink-0">
              {avatarInitials || 'MG'}
            </div>
          )}

          <div className="min-w-0">
            <h2 className="text-xl font-bold truncate">{user.name}</h2>
            <p className="text-xs sm:text-sm text-[#d8f3e3] truncate">{user.email}</p>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-1.5 text-[11px] text-[#d8f3e3]">
              <span className="font-mono bg-black/20 px-2 py-0.5 rounded-md">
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
          className="min-h-[42px] px-4 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 shrink-0"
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
              className={`min-h-[40px] px-3.5 rounded-xl text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 border transition-colors ${
                active
                  ? 'bg-[#dcfce7] border-[#86efac] text-[#146c43] dark:bg-[#193827] dark:border-[#2a593f] dark:text-[#44c783]'
                  : 'bg-white dark:bg-[#111d16] border-[#dce5dd] dark:border-[#223429] text-[#425749] dark:text-[#b2c7b9] hover:bg-[#f4f8f5]'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span>{label}</span>
            </button>
          );
        })}
      </div>

      {errorMsg && (
        <div className="rounded-xl bg-[#fef2f2] dark:bg-[#2a1212] border border-[#fecaca] dark:border-[#5b2121] p-3 text-xs sm:text-sm text-[#b91c1c] dark:text-[#fca5a5]">
          {errorMsg}
        </div>
      )}
      {successMsg && (
        <div className="rounded-xl bg-[#ecfdf3] dark:bg-[#13291d] border border-[#bbf7d0] dark:border-[#2a593f] p-3 text-xs sm:text-sm text-[#146c43] dark:text-[#44c783]">
          {successMsg}
        </div>
      )}

      {/* SUBTAB 1: PROFILE OVERVIEW */}
      {subTab === 'overview' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="rounded-2xl bg-white dark:bg-[#111d16] border border-[#dce5dd] dark:border-[#223429] p-5 flex flex-col gap-3">
            <h3 className="text-sm font-bold text-[#142018] dark:text-[#e7efe9]">
              Account Information
            </h3>
            <dl className="grid grid-cols-2 gap-y-2.5 text-xs">
              <dt className="text-[#526658] dark:text-[#96ab9c]">Full Name</dt>
              <dd className="font-semibold text-right">{user.name}</dd>
              <dt className="text-[#526658] dark:text-[#96ab9c]">Registered Email</dt>
              <dd className="font-semibold text-right break-all">{user.email}</dd>
              <dt className="text-[#526658] dark:text-[#96ab9c]">User ID</dt>
              <dd className="font-mono font-semibold text-right">{user.id}</dd>
              <dt className="text-[#526658] dark:text-[#96ab9c]">Account Created</dt>
              <dd className="text-right">{new Date(user.createdAt).toLocaleString()}</dd>
              <dt className="text-[#526658] dark:text-[#96ab9c]">Saved Monthly Lists</dt>
              <dd className="font-bold text-[#146c43] dark:text-[#44c783] text-right">
                {combinedMonthSummaries.length}
              </dd>
            </dl>
          </div>

          <div className="rounded-2xl bg-white dark:bg-[#111d16] border border-[#dce5dd] dark:border-[#223429] p-5 flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-[#142018] dark:text-[#e7efe9] inline-flex items-center gap-2">
                <MonitorSmartphone className="w-4 h-4 text-[#146c43]" />
                <span>Application Version & Updates</span>
              </h3>
              <span className="font-mono text-xs px-2 py-0.5 rounded-lg bg-[#dcfce7] dark:bg-[#193827] text-[#146c43] dark:text-[#44c783] font-bold">
                v{CLIENT_APP_VERSION}
              </span>
            </div>

            <div className="text-xs text-[#425749] dark:text-[#b2c7b9] space-y-1.5">
              <p>
                Latest Version: <strong>v{versionInfo?.latestVersion || CLIENT_APP_VERSION}</strong>
              </p>
              <p>
                Device: <strong>{user.deviceDetails?.deviceInfo || 'Web / Mobile'}</strong>
              </p>
              <p>
                Status:{' '}
                {versionInfo?.updateAvailable ? (
                  <span className="text-[#b45309] dark:text-[#fcd34d] font-bold">
                    Update Available (v{versionInfo.latestVersion})
                  </span>
                ) : (
                  <span className="text-[#146c43] dark:text-[#44c783] font-bold">Up to date</span>
                )}
              </p>
            </div>

            <div className="flex flex-wrap gap-2 mt-auto pt-1">
              <button
                type="button"
                onClick={() => void onCheckUpdates()}
                className="min-h-[38px] px-3 rounded-xl border border-[#b9d9c6] dark:border-[#2a593f] text-xs font-semibold text-[#146c43] dark:text-[#44c783] inline-flex items-center gap-1.5"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Check for Updates</span>
              </button>
              {versionInfo?.updateAvailable && (
                <button
                  type="button"
                  onClick={() => void onUpdateAppNow()}
                  className="min-h-[38px] px-3 rounded-xl bg-[#146c43] text-white text-xs font-semibold"
                >
                  Update Now
                </button>
              )}
            </div>
          </div>

          {/* Notifications Preferences */}
          <div className="md:col-span-2 rounded-2xl bg-white dark:bg-[#111d16] border border-[#dce5dd] dark:border-[#223429] p-5 flex flex-col gap-3">
            <h3 className="text-sm font-bold text-[#142018] dark:text-[#e7efe9] inline-flex items-center gap-2">
              <Bell className="w-4 h-4 text-[#146c43]" />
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
                  className="rounded-xl border border-[#dce5dd] dark:border-[#24372c] p-3 flex items-center justify-between gap-2 cursor-pointer"
                >
                  <span className="font-medium">{label}</span>
                  <input
                    type="checkbox"
                    checked={notificationPrefs[key]}
                    onChange={() => void handleTogglePref(key)}
                    className="w-4 h-4 accent-[#146c43]"
                  />
                </label>
              ))}
            </div>
          </div>

          {/* Session & Account Deletion Actions */}
          <div className="md:col-span-2 rounded-2xl bg-white dark:bg-[#111d16] border border-[#dce5dd] dark:border-[#223429] p-5 flex flex-col gap-3">
            <h3 className="text-sm font-bold text-[#142018] dark:text-[#e7efe9]">
              Account Security Controls
            </h3>
            <div className="flex flex-wrap gap-2.5">
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleLogoutAll()}
                className="min-h-[40px] px-4 rounded-xl border border-[#dce5dd] dark:border-[#2a593f] text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-[#f4f8f5]"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Logout All Devices</span>
              </button>

              <button
                type="button"
                onClick={() => setConfirmDeleteOpen((v) => !v)}
                className="min-h-[40px] px-4 rounded-xl border border-[#fecaca] dark:border-[#5b2121] text-[#b91c1c] dark:text-[#fca5a5] text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Delete My Account</span>
              </button>
            </div>

            {confirmDeleteOpen && (
              <form
                onSubmit={(e) => void handleDeleteAccountSubmit(e)}
                className="mt-2 rounded-xl bg-[#fef2f2] dark:bg-[#2a1212] border border-[#fecaca] dark:border-[#5b2121] p-4 flex flex-col sm:flex-row gap-2.5 items-stretch sm:items-center"
              >
                <input
                  type="password"
                  required
                  value={deletePassword}
                  onChange={(e) => setDeletePassword(e.target.value)}
                  placeholder="Enter your current password to confirm deletion"
                  className="flex-1 min-h-[40px] px-3 rounded-xl border border-[#fca5a5] bg-white dark:bg-[#141f18] text-xs"
                />
                <button
                  type="submit"
                  disabled={busy}
                  className="min-h-[40px] px-4 rounded-xl bg-[#dc2626] text-white text-xs font-bold"
                >
                  Permanently Delete
                </button>
              </form>
            )}
          </div>
        </div>
      )}

      {/* SUBTAB 2: MY GROCERY LISTS */}
      {subTab === 'lists' && (
        <div className="rounded-2xl bg-white dark:bg-[#111d16] border border-[#dce5dd] dark:border-[#223429] p-5 flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-bold text-[#142018] dark:text-[#e7efe9]">
              {lang === 'te' ? 'నా నెలవారీ సరుకుల జాబితాలు' : 'My Saved Grocery Lists'}
            </h3>
            {loadingLists && <span className="text-xs text-[#526658]">Syncing...</span>}
          </div>

          {combinedMonthSummaries.length === 0 ? (
            <p className="text-sm text-[#526658] dark:text-[#96ab9c] py-6 text-center">
              {lang === 'te'
                ? 'ఇంకా ఏ నెల జాబితా సేవ్ చేయబడలేదు. హోమ్ లేదా నా జాబితాలో సరుకులు చేర్చండి.'
                : 'No monthly grocery lists saved to your account yet. Add items on Home or My List.'}
            </p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {combinedMonthSummaries.map((m) => (
                <div
                  key={m.monthKey}
                  className="rounded-xl border border-[#dce5dd] dark:border-[#24372c] p-4 flex flex-col gap-2 bg-[#f8faf8] dark:bg-[#15241c]"
                >
                  <div className="flex items-center justify-between">
                    <strong className="text-sm text-[#142018] dark:text-[#e7efe9]">
                      {formatMonthLabel(m.monthKey, lang)}
                    </strong>
                    <span className="font-mono text-xs text-[#146c43] dark:text-[#44c783] font-bold">
                      ₹{m.totalEstimatedCost.toLocaleString('en-IN')}
                    </span>
                  </div>
                  <p className="text-xs text-[#526658] dark:text-[#96ab9c]">
                    {m.purchasedCount} of {m.items.length} items purchased · Budget ₹
                    {m.monthlyBudget.toLocaleString('en-IN')}
                  </p>
                  <button
                    type="button"
                    onClick={() => onOpenMonthInList(m.monthKey)}
                    className="min-h-[36px] px-3 rounded-lg bg-[#146c43] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 self-start mt-1"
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
        <div className="rounded-2xl bg-white dark:bg-[#111d16] border border-[#dce5dd] dark:border-[#223429] p-5 flex flex-col gap-4">
          <h3 className="text-base font-bold text-[#142018] dark:text-[#e7efe9]">
            {lang === 'te' ? 'నా షాపింగ్ చరిత్ర (Shopping History)' : 'My Shopping History'}
          </h3>

          {shoppingHistoryMonths.length === 0 ? (
            <p className="text-sm text-[#526658] dark:text-[#96ab9c] py-6 text-center">
              {lang === 'te'
                ? 'కొనుగోలు పూర్తయిన సరుకులు ఇక్కడ కనిపిస్తాయి.'
                : 'Purchased grocery items will appear here as your shopping history.'}
            </p>
          ) : (
            shoppingHistoryMonths.map((m) => (
              <div
                key={m.monthKey}
                className="rounded-xl border border-[#dce5dd] dark:border-[#24372c] p-4 flex flex-col gap-2.5"
              >
                <div className="flex items-center justify-between border-b border-[#eef2ee] dark:border-[#213328] pb-2">
                  <strong className="text-sm text-[#146c43] dark:text-[#44c783]">
                    {formatMonthLabel(m.monthKey, lang)}
                  </strong>
                  <span className="text-xs font-semibold text-[#526658] dark:text-[#96ab9c]">
                    {m.purchasedItems.length} purchased
                  </span>
                </div>
                <ul className="divide-y divide-[#f0f4f1] dark:divide-[#1e2f25] text-xs">
                  {m.purchasedItems.map((item) => (
                    <li
                      key={item.id}
                      className="py-2 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold text-[#142018] dark:text-[#e7efe9] truncate">
                          {lang === 'te' && item.te ? `${item.te} (${item.en})` : item.en || item.te}
                        </p>
                        <p className="text-[#526658] dark:text-[#96ab9c]">
                          {item.qty} · {item.cat}
                        </p>
                      </div>
                      <span className="font-mono font-bold text-[#146c43] dark:text-[#44c783] shrink-0">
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
          className="rounded-2xl bg-white dark:bg-[#111d16] border border-[#dce5dd] dark:border-[#223429] p-5 flex flex-col gap-4 max-w-lg"
        >
          <h3 className="text-base font-bold text-[#142018] dark:text-[#e7efe9]">Edit Profile</h3>

          <div className="flex items-center gap-4">
            {editAvatarUrl ? (
              <img
                src={editAvatarUrl}
                alt="Preview"
                className="w-16 h-16 rounded-2xl object-cover border border-[#dce5dd]"
              />
            ) : (
              <div className="w-16 h-16 rounded-2xl bg-[#dcfce7] text-[#146c43] font-bold text-lg inline-flex items-center justify-center">
                {avatarInitials || 'MG'}
              </div>
            )}
            <div className="flex flex-wrap gap-2">
              <label className="min-h-[38px] px-3.5 rounded-xl bg-[#ecfdf3] dark:bg-[#173223] border border-[#b9d9c6] dark:border-[#2a593f] text-xs font-semibold text-[#146c43] dark:text-[#44c783] inline-flex items-center gap-1.5 cursor-pointer">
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
                  className="min-h-[38px] px-3 rounded-xl border border-[#dce5dd] text-xs font-semibold text-[#526658]"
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
              className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#dce5dd] dark:border-[#253a2e] bg-[#f8faf8] dark:bg-[#16241c] text-sm"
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
              className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#dce5dd] dark:border-[#253a2e] bg-[#eef3ef] dark:bg-[#152019] text-sm text-[#526658]"
            />
          </label>

          <button
            type="submit"
            disabled={busy}
            className="min-h-[44px] px-5 rounded-xl bg-[#146c43] text-white text-sm font-bold self-start"
          >
            {busy ? 'Saving...' : 'Save Profile Changes'}
          </button>
        </form>
      )}

      {/* SUBTAB 5: CHANGE PASSWORD */}
      {subTab === 'password' && (
        <form
          onSubmit={(e) => void handleChangePassword(e)}
          className="rounded-2xl bg-white dark:bg-[#111d16] border border-[#dce5dd] dark:border-[#223429] p-5 flex flex-col gap-3.5 max-w-lg"
        >
          <h3 className="text-base font-bold text-[#142018] dark:text-[#e7efe9]">
            Change Password
          </h3>

          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-semibold">Current Password</span>
            <input
              type={showChangePw ? 'text' : 'password'}
              required
              value={curPw}
              onChange={(e) => setCurPw(e.target.value)}
              className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#dce5dd] dark:border-[#253a2e] bg-[#f8faf8] dark:bg-[#16241c] text-sm"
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
                className="w-full min-h-[44px] pl-3.5 pr-11 rounded-xl border border-[#dce5dd] dark:border-[#253a2e] bg-[#f8faf8] dark:bg-[#16241c] text-sm"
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

          <div className="rounded-xl bg-[#f5faf6] dark:bg-[#15241c] border border-[#dce5dd] dark:border-[#24372c] p-3 grid grid-cols-2 gap-1.5 text-[11px]">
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
                  rule.ok ? 'text-[#146c43] font-semibold' : 'text-[#526658]'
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
              className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#dce5dd] dark:border-[#253a2e] bg-[#f8faf8] dark:bg-[#16241c] text-sm"
            />
          </label>

          <button
            type="submit"
            disabled={busy}
            className="min-h-[44px] px-5 rounded-xl bg-[#146c43] text-white text-sm font-bold self-start"
          >
            {busy ? 'Updating...' : 'Update Password'}
          </button>
        </form>
      )}

      {/* SUBTAB 6: PRIVACY POLICY */}
      {subTab === 'privacy' && (
        <div className="rounded-2xl bg-white dark:bg-[#111d16] border border-[#dce5dd] dark:border-[#223429] p-5 flex flex-col gap-3 text-xs sm:text-sm text-[#425749] dark:text-[#b2c7b9] leading-relaxed">
          <h3 className="text-base font-bold text-[#142018] dark:text-[#e7efe9] inline-flex items-center gap-2">
            <FileText className="w-4 h-4 text-[#146c43]" />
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
