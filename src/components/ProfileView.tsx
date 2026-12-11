import { ChangeEvent, FormEvent, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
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
  NotificationPrefs,
  UserAccountProfile,
  VersionCheckResult,
  VersionCheckStatus,
} from '../types/appSecurity';
import { LanguageCode } from '../types/grocery';
import { detectClientDeviceDetails, getOrCreateDeviceId } from '../utils/deviceDetection';
import { appLogger } from '../utils/logger';
import { PWAInstallButton } from './PWAInstallButton';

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
  onToggleLang,
  onToggleDark,
  onOpenAdminAccess,
  onCheckUpdates,
  onUpdateAppNow,
  onNotify,
}: ProfileViewProps) {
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
  const [forgotResult, setForgotResult] = useState<{ message: string } | null>(null);

  const [activeResetToken, setActiveResetToken] = useState(resetToken || '');
  const [resetNewPw, setResetNewPw] = useState('');
  const [resetConfirmPw, setResetConfirmPw] = useState('');
  const [showResetPw, setShowResetPw] = useState(false);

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

  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [loginBannerImgFailed, setLoginBannerImgFailed] = useState(false);
  const [avatarImgFailed, setAvatarImgFailed] = useState(false);
  const [editAvatarImgFailed, setEditAvatarImgFailed] = useState(false);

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
      setAvatarImgFailed(false);
      setEditAvatarImgFailed(false);
    }
  }, [user]);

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
      setErrorMsg(
        err instanceof Error
          ? err.message
          : lang === 'te'
          ? 'లాగిన్ చేయడం సాధ్యం కాలేదు.'
          : 'Unable to log in.'
      );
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
      setErrorMsg(
        lang === 'te'
          ? 'పూర్తి పేరు కనీసం 2 అక్షరాలు ఉండాలి.'
          : 'Full name must be at least 2 characters.'
      );
      return;
    }
    if (!emailRegex.test(trimmedEmail)) {
      setErrorMsg(
        lang === 'te'
          ? 'చెల్లుబాటు అయ్యే ఇమెయిల్ చిరునామా నమోదు చేయండి.'
          : 'Please enter a valid email address.'
      );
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
        lang === 'te'
          ? 'బలమైన పాస్‌వర్డ్ నమోదు చేయండి (8+ అక్షరాలు, పెద్ద/చిన్న అక్షరం, సంఖ్య, ప్రత్యేక గుర్తు).'
          : 'Password must include 8+ characters, uppercase, lowercase, number, and special character.'
      );
      return;
    }
    if (regPassword !== regConfirmPassword) {
      setErrorMsg(lang === 'te' ? 'పాస్‌వర్డ్‌లు సరిపోలలేదు.' : 'Passwords do not match.');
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
        lang === 'te' ? 'ఖాతా విజయవంతంగా సృష్టించబడింది!' : 'Account created and signed in.'
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : lang === 'te'
          ? 'ఖాతా సృష్టించడం సాధ్యం కాలేదు.'
          : 'Unable to create account.'
      );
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
      setForgotResult({ message: res.message });
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : lang === 'te'
          ? 'రీసెట్ లింక్ పంపడం సాధ్యం కాలేదు.'
          : 'Unable to send reset link.'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleResetPasswordSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    if (resetNewPw !== resetConfirmPw) {
      setErrorMsg(
        lang === 'te' ? 'కొత్త పాస్‌వర్డ్‌లు సరిపోలలేదు.' : 'Passwords do not match.'
      );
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
      setErrorMsg(
        err instanceof Error
          ? err.message
          : lang === 'te'
          ? 'పాస్‌వర్డ్ రీసెట్ చేయడం సాధ్యం కాలేదు.'
          : 'Unable to reset password.'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleAvatarFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      setErrorMsg(
        lang === 'te'
          ? 'దయచేసి PNG, JPG లేదా WebP ఫోటో ఎంచుకోండి.'
          : 'Please select a PNG, JPG, or WebP photo.'
      );
      return;
    }
    if (file.size > 140 * 1024) {
      setErrorMsg(
        lang === 'te'
          ? '140 KB కంటే తక్కువ పరిమాణం ఉన్న ఫోటో ఎంచుకోండి.'
          : 'Please choose a profile photo under 140 KB.'
      );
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
      setErrorMsg(
        err instanceof Error
          ? err.message
          : lang === 'te'
          ? 'ప్రొఫైల్ నవీకరించడం సాధ్యం కాలేదు.'
          : 'Failed to update profile.'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleChangePassword = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    if (newPw !== confirmNewPw) {
      setErrorMsg(
        lang === 'te'
          ? 'కొత్త పాస్‌వర్డ్ మరియు నిర్ధారణ సరిపోలలేదు.'
          : 'New password and confirm password do not match.'
      );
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
      setErrorMsg(
        err instanceof Error
          ? err.message
          : lang === 'te'
          ? 'పాస్‌వర్డ్ మార్చడం సాధ్యం కాలేదు.'
          : 'Failed to change password.'
      );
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
          setErrorMsg(
            lang === 'te'
              ? 'ఈ డివైజ్‌లో పుష్ నోటిఫికేషన్లు అందుబాటులో లేవు.'
              : 'Browser push notifications are not supported on this device.'
          );
          return;
        }
        if (currentSupport === 'denied') {
          onPrefsChanged({ ...notificationPrefs, pushEnabled: false });
          setErrorMsg(
            lang === 'te'
              ? 'బ్రౌజర్ సెట్టింగ్‌లలో నోటిఫికేషన్‌లు బ్లాక్ చేయబడ్డాయి.'
              : 'Push notifications are blocked in your browser settings.'
          );
          return;
        }
        const perm = await requestBrowserNotificationPermission();
        setPushPermState(perm);
        if (perm !== 'granted') {
          onPrefsChanged({ ...notificationPrefs, pushEnabled: false });
          setErrorMsg(
            lang === 'te'
              ? 'నోటిఫికేషన్ అనుమతి ఇవ్వబడలేదు.'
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
        setErrorMsg(
          err instanceof Error
            ? err.message
            : lang === 'te'
            ? 'సెట్టింగ్ సేవ్ చేయడం సాధ్యం కాలేదు.'
            : 'Unable to save preference.'
        );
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
          : lang === 'te'
          ? 'లాగ్ అవుట్ విఫలమైంది. దయచేసి మళ్లీ ప్రయత్నించండి.'
          : 'Logout failed. Please try again.';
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
      onNotify(
        lang === 'te'
          ? 'మీ ఖాతా శాశ్వతంగా తొలగించబడింది.'
          : 'Your account was permanently deleted.'
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : lang === 'te'
          ? 'ఖాతా తొలగించడం సాధ్యం కాలేదు.'
          : 'Unable to delete account.'
      );
    } finally {
      setBusy(false);
    }
  };

  const deviceDetails = useMemo(() => detectClientDeviceDetails(), []);
  const isAndroidWebView = deviceDetails.installStatus === 'Android WebView';
  const effectiveUpdateAvailable = Boolean(versionInfo?.updateAvailable || swNeedRefresh);
  const pushActuallyActive = isPushNotificationActuallyActive(notificationPrefs.pushEnabled);

  const renderVersionCard = () => {
    const isChecking = versionCheckStatus === 'checking';
    const isError = versionCheckStatus === 'error';
    const hasUpdate = versionCheckStatus === 'update_available' || swNeedRefresh;

    return (
      <div className="rounded-2xl bg-white dark:bg-[#1D2922] border border-[#E5EAE6] dark:border-[#344239] p-4 sm:p-5 flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2.5">
          <div>
            <h3 className="text-sm font-bold text-[#202B24] dark:text-[#F4F7F4]">
              {lang === 'te' ? 'యాప్ వెర్షన్' : 'Application Version'}
            </h3>
            <p className="text-xs font-mono text-[#5E6B63] dark:text-[#AAB7AE] mt-0.5 tabular-nums">
              v{CLIENT_APP_VERSION}
              {hasUpdate && versionInfo?.latestVersion ? ` → v${versionInfo.latestVersion}` : ''}
            </p>
          </div>
          <span
            className={`px-2.5 py-1 rounded-lg text-[11px] font-bold ${
              hasUpdate
                ? 'bg-[#FF9F43]/20 text-[#202B24] dark:text-[#FF9F43]'
                : 'bg-[#E8F5EC] text-[#105C37] dark:bg-[#121A16] dark:text-[#42B875]'
            }`}
          >
            {isChecking
              ? lang === 'te'
                ? 'తనిఖీ...'
                : 'Checking...'
              : hasUpdate
              ? lang === 'te'
                ? 'అప్‌డేట్ సిద్ధం'
                : 'Update Ready'
              : lang === 'te'
              ? 'తాజా వెర్షన్'
              : 'Up to Date'}
          </span>
        </div>

        {isError && (
          <div className="rounded-xl bg-[#E54848]/10 border border-[#E54848]/30 p-3 text-xs text-[#E54848] flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{versionCheckError || 'Update check failed.'}</span>
          </div>
        )}

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={isChecking || isUpdatingApp}
            onClick={() => void onCheckUpdates()}
            className="min-h-[44px] px-4 rounded-xl border border-[#E5EAE6] dark:border-[#344239] bg-[#F7F9F7] dark:bg-[#121A16] text-xs font-semibold text-[#16834A] dark:text-[#42B875] inline-flex items-center justify-center gap-1.5 hover:bg-[#E8F5EC] dark:hover:bg-[#24342B] transition-colors disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isChecking ? 'animate-spin' : ''}`} />
            <span>{lang === 'te' ? 'అప్‌డేట్ తనిఖీ' : 'Check for Updates'}</span>
          </button>

          {effectiveUpdateAvailable &&
            (!isAndroidWebView || Boolean(versionInfo?.apkDownloadUrl) || swNeedRefresh) && (
              isAndroidWebView && versionInfo?.apkDownloadUrl ? (
                <a
                  href={versionInfo.apkDownloadUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => {
                    void reportAppDownload(getOrCreateDeviceId(), 'apk', CLIENT_APP_VERSION).catch(
                      (err) => {
                        appLogger.warn('Profile', 'Failed logging APK update click', {
                          error: err,
                        });
                      }
                    );
                  }}
                  className="min-h-[44px] px-4 rounded-xl bg-[#16834A] hover:bg-[#105C37] text-white dark:bg-[#42B875] dark:text-[#0C1B12] text-xs font-bold inline-flex items-center justify-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>{lang === 'te' ? 'అప్‌డేట్ చేయండి' : 'Update Now'}</span>
                </a>
              ) : (
                <button
                  type="button"
                  disabled={isUpdatingApp}
                  onClick={() => void onUpdateAppNow()}
                  className="min-h-[44px] px-4 rounded-xl bg-[#16834A] hover:bg-[#105C37] text-white dark:bg-[#42B875] dark:text-[#0C1B12] text-xs font-bold inline-flex items-center justify-center gap-1.5 disabled:opacity-60"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isUpdatingApp ? 'animate-spin' : ''}`} />
                  <span>
                    {isUpdatingApp
                      ? lang === 'te'
                        ? 'అప్‌డేట్...'
                        : 'Updating...'
                      : lang === 'te'
                      ? 'ఇప్పుడే అప్‌డేట్ చేయండి'
                      : 'Update Now'}
                  </span>
                </button>
              )
            )}

          <PWAInstallButton
            lang={lang}
            apkDownloadUrl={versionInfo?.apkDownloadUrl}
            apkSha256={versionInfo?.apkSha256}
            onNotify={onNotify}
          />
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
        <div className="rounded-2xl bg-white dark:bg-[#1D2922] border border-[#E5EAE6] dark:border-[#344239] overflow-hidden">
          <div className="bg-[#E8F5EC] dark:bg-[#121A16] px-5 pt-5 pb-6 flex items-center justify-between gap-3 border-b border-[#E5EAE6] dark:border-[#344239]">
            <div className="min-w-0 flex-1">
              <div className="inline-flex items-center gap-2.5">
                <span className="w-9 h-9 rounded-xl bg-[#16834A] text-white dark:bg-[#42B875] dark:text-[#0C1B12] inline-flex items-center justify-center shrink-0">
                  <ShoppingBag className="w-4.5 h-4.5" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <h2 className="text-lg font-bold tracking-tight text-[#105C37] dark:text-[#42B875] leading-none">
                    {lang === 'te' ? 'మన కిరాణా' : 'Mana Grocery'}
                  </h2>
                  <p className="text-[11px] font-medium text-[#5E6B63] dark:text-[#AAB7AE] mt-1">
                    {lang === 'te'
                      ? 'మీ రోజువారీ సరుకుల జాబితా, ఎంతో సులభం.'
                      : 'Your daily grocery list, made easy.'}
                  </p>
                </div>
              </div>
            </div>

            <div className="w-20 h-16 shrink-0 rounded-xl overflow-hidden border border-[#E5EAE6] dark:border-[#344239] bg-white dark:bg-[#1D2922] flex items-center justify-center">
              {!loginBannerImgFailed ? (
                <img
                  src="/src/assets/images/login_grocery_bag_1796622971714.jpg"
                  alt="Fresh groceries bag"
                  decoding="async"
                  referrerPolicy="no-referrer"
                  onError={() => setLoginBannerImgFailed(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <ShoppingBag className="w-7 h-7 text-[#16834A] dark:text-[#42B875]" aria-hidden="true" />
              )}
            </div>
          </div>

          <div className="p-5 sm:p-6 flex flex-col gap-4">
            {authMode !== 'reset' && (
              <div className="grid grid-cols-2 gap-1 bg-[#F7F9F7] dark:bg-[#121A16] border border-[#E5EAE6] dark:border-[#344239] p-1 rounded-xl">
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode('login');
                    setErrorMsg(null);
                    setSuccessMsg(null);
                  }}
                  className={`min-h-[40px] rounded-lg text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 transition-colors ${
                    authMode === 'login' || authMode === 'forgot'
                      ? 'bg-white dark:bg-[#1D2922] text-[#16834A] dark:text-[#42B875] border border-[#E5EAE6] dark:border-[#344239]'
                      : 'text-[#5E6B63] dark:text-[#AAB7AE]'
                  }`}
                >
                  <LogIn className="w-4 h-4" />
                  <span>{lang === 'te' ? 'లాగిన్' : 'Login'}</span>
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
                      ? 'bg-white dark:bg-[#1D2922] text-[#16834A] dark:text-[#42B875] border border-[#E5EAE6] dark:border-[#344239]'
                      : 'text-[#5E6B63] dark:text-[#AAB7AE]'
                  }`}
                >
                  <UserPlus className="w-4 h-4" />
                  <span>{lang === 'te' ? 'కొత్త ఖాతా' : 'Create Account'}</span>
                </button>
              </div>
            )}

            {errorMsg && (
              <div className="rounded-xl bg-[#E54848]/10 border border-[#E54848]/30 p-3.5 text-xs sm:text-sm text-[#E54848]">
                {errorMsg}
              </div>
            )}
            {successMsg && (
              <div className="rounded-xl bg-[#E8F5EC] dark:bg-[#121A16] border border-[#16834A]/25 dark:border-[#344239] p-3.5 text-xs sm:text-sm text-[#105C37] dark:text-[#42B875]">
                {successMsg}
              </div>
            )}

            {authMode === 'login' && (
              <form onSubmit={(e) => void handleLoginSubmit(e)} className="flex flex-col gap-4">
                <div>
                  <h3 className="text-lg font-bold text-[#202B24] dark:text-[#F4F7F4]">
                    {lang === 'te' ? 'లాగిన్ చేయండి' : 'Welcome Back'}
                  </h3>
                  <p className="text-xs text-[#5E6B63] dark:text-[#AAB7AE] mt-0.5">
                    {lang === 'te'
                      ? 'మీ ఇమెయిల్ మరియు పాస్‌వర్డ్‌తో సైన్ ఇన్ చేయండి.'
                      : 'Sign in to sync your grocery lists and history.'}
                  </p>
                </div>

                <label className="flex flex-col gap-1.5">
                  <span className="text-xs font-semibold text-[#202B24] dark:text-[#F4F7F4]">
                    {lang === 'te' ? 'ఇమెయిల్' : 'Email Address'}
                  </span>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-[#16834A] dark:text-[#42B875] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="email"
                      required
                      value={loginEmail}
                      onChange={(e) => setLoginEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="w-full min-h-[44px] pl-10 pr-3.5 rounded-xl border border-[#E5EAE6] dark:border-[#344239] bg-[#F7F9F7] dark:bg-[#121A16] text-sm text-[#202B24] dark:text-[#F4F7F4] placeholder:text-[#78847C] focus:outline-none focus:border-[#16834A]"
                    />
                  </div>
                </label>

                <label className="flex flex-col gap-1.5">
                  <span className="text-xs font-semibold text-[#202B24] dark:text-[#F4F7F4]">
                    {lang === 'te' ? 'పాస్‌వర్డ్' : 'Password'}
                  </span>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-[#16834A] dark:text-[#42B875] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type={showLoginPw ? 'text' : 'password'}
                      required
                      value={loginPassword}
                      onChange={(e) => setLoginPassword(e.target.value)}
                      placeholder={lang === 'te' ? 'పాస్‌వర్డ్ నమోదు చేయండి' : 'Enter your password'}
                      className="w-full min-h-[44px] pl-10 pr-11 rounded-xl border border-[#E5EAE6] dark:border-[#344239] bg-[#F7F9F7] dark:bg-[#121A16] text-sm text-[#202B24] dark:text-[#F4F7F4] placeholder:text-[#78847C] focus:outline-none focus:border-[#16834A]"
                    />
                    <button
                      type="button"
                      aria-label={showLoginPw ? 'Hide password' : 'Show password'}
                      onClick={() => setShowLoginPw((v) => !v)}
                      className="absolute right-1.5 top-1/2 -translate-y-1/2 min-w-[36px] min-h-[36px] rounded-lg inline-flex items-center justify-center text-[#5E6B63]"
                    >
                      {showLoginPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </label>

                <div className="flex items-center justify-between gap-2 text-xs">
                  <label className="inline-flex items-center gap-2 cursor-pointer text-[#5E6B63] dark:text-[#AAB7AE]">
                    <input
                      type="checkbox"
                      checked={rememberMe}
                      onChange={(e) => setRememberMe(e.target.checked)}
                      className="w-4 h-4 accent-[#16834A] rounded"
                    />
                    <span className="font-medium">
                      {lang === 'te' ? 'నన్ను గుర్తుంచుకో' : 'Remember Me'}
                    </span>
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
                    className="font-semibold text-[#16834A] dark:text-[#42B875] hover:underline"
                  >
                    {lang === 'te' ? 'పాస్‌వర్డ్ మర్చిపోయారా?' : 'Forgot Password?'}
                  </button>
                </div>

                <button
                  type="submit"
                  disabled={busy}
                  className="min-h-[46px] w-full rounded-xl bg-[#16834A] hover:bg-[#105C37] text-white dark:bg-[#42B875] dark:text-[#0C1B12] text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
                >
                  <LogIn className="w-4 h-4" />
                  <span>
                    {busy
                      ? lang === 'te'
                        ? 'లాగిన్ అవుతోంది...'
                        : 'Logging in...'
                      : lang === 'te'
                      ? 'లాగిన్'
                      : 'Login'}
                  </span>
                </button>
              </form>
            )}

            {authMode === 'register' && (
              <form onSubmit={(e) => void handleRegisterSubmit(e)} className="flex flex-col gap-3.5">
                <div>
                  <h3 className="text-lg font-bold text-[#202B24] dark:text-[#F4F7F4]">
                    {lang === 'te' ? 'కొత్త ఖాతా సృష్టించండి' : 'Create New Account'}
                  </h3>
                </div>

                <label className="flex flex-col gap-1.5">
                  <span className="text-xs font-semibold text-[#202B24] dark:text-[#F4F7F4]">
                    {lang === 'te' ? 'పూర్తి పేరు' : 'Full Name'}
                  </span>
                  <div className="relative">
                    <UserIcon className="w-4 h-4 text-[#16834A] dark:text-[#42B875] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      required
                      minLength={2}
                      value={regName}
                      onChange={(e) => setRegName(e.target.value)}
                      placeholder={lang === 'te' ? 'మీ పేరు' : 'e.g. Lakshmi Narayana'}
                      className="w-full min-h-[44px] pl-10 pr-3.5 rounded-xl border border-[#E5EAE6] dark:border-[#344239] bg-[#F7F9F7] dark:bg-[#121A16] text-sm text-[#202B24] dark:text-[#F4F7F4]"
                    />
                  </div>
                </label>

                <label className="flex flex-col gap-1.5">
                  <span className="text-xs font-semibold text-[#202B24] dark:text-[#F4F7F4]">
                    {lang === 'te' ? 'ఇమెయిల్' : 'Email Address'}
                  </span>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-[#16834A] dark:text-[#42B875] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="email"
                      required
                      value={regEmail}
                      onChange={(e) => setRegEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="w-full min-h-[44px] pl-10 pr-3.5 rounded-xl border border-[#E5EAE6] dark:border-[#344239] bg-[#F7F9F7] dark:bg-[#121A16] text-sm text-[#202B24] dark:text-[#F4F7F4]"
                    />
                  </div>
                </label>

                <label className="flex flex-col gap-1.5">
                  <span className="text-xs font-semibold text-[#202B24] dark:text-[#F4F7F4]">
                    {lang === 'te' ? 'పాస్‌వర్డ్' : 'Password'}
                  </span>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-[#16834A] dark:text-[#42B875] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type={showRegPw ? 'text' : 'password'}
                      required
                      value={regPassword}
                      onChange={(e) => setRegPassword(e.target.value)}
                      placeholder={lang === 'te' ? 'బలమైన పాస్‌వర్డ్' : 'Create a strong password'}
                      className="w-full min-h-[44px] pl-10 pr-11 rounded-xl border border-[#E5EAE6] dark:border-[#344239] bg-[#F7F9F7] dark:bg-[#121A16] text-sm text-[#202B24] dark:text-[#F4F7F4]"
                    />
                    <button
                      type="button"
                      aria-label={showRegPw ? 'Hide password' : 'Show password'}
                      onClick={() => setShowRegPw((v) => !v)}
                      className="absolute right-1.5 top-1/2 -translate-y-1/2 min-w-[36px] min-h-[36px] inline-flex items-center justify-center text-[#5E6B63]"
                    >
                      {showRegPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </label>

                <div className="rounded-xl bg-[#F7F9F7] dark:bg-[#121A16] border border-[#E5EAE6] dark:border-[#344239] p-3 grid grid-cols-2 gap-1.5 text-[11px]">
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
                          ? 'text-[#219653] dark:text-[#42B875] font-semibold'
                          : 'text-[#5E6B63] dark:text-[#AAB7AE]'
                      }`}
                    >
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                      <span>{rule.label}</span>
                    </span>
                  ))}
                </div>

                <label className="flex flex-col gap-1.5">
                  <span className="text-xs font-semibold text-[#202B24] dark:text-[#F4F7F4]">
                    {lang === 'te' ? 'పాస్‌వర్డ్ నిర్ధారించండి' : 'Confirm Password'}
                  </span>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-[#16834A] dark:text-[#42B875] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type={showRegPw ? 'text' : 'password'}
                      required
                      value={regConfirmPassword}
                      onChange={(e) => setRegConfirmPassword(e.target.value)}
                      placeholder={lang === 'te' ? 'పాస్‌వర్డ్ మళ్లీ నమోదు చేయండి' : 'Re-enter password'}
                      className="w-full min-h-[44px] pl-10 pr-3.5 rounded-xl border border-[#E5EAE6] dark:border-[#344239] bg-[#F7F9F7] dark:bg-[#121A16] text-sm text-[#202B24] dark:text-[#F4F7F4]"
                    />
                  </div>
                </label>

                <button
                  type="submit"
                  disabled={busy}
                  className="min-h-[46px] w-full rounded-xl bg-[#16834A] hover:bg-[#105C37] text-white dark:bg-[#42B875] dark:text-[#0C1B12] text-sm font-bold inline-flex items-center justify-center gap-2 disabled:opacity-60"
                >
                  <UserPlus className="w-4 h-4" />
                  <span>
                    {busy
                      ? lang === 'te'
                        ? 'ఖాతా సృష్టిస్తోంది...'
                        : 'Creating Account...'
                      : lang === 'te'
                      ? 'ఖాతా సృష్టించండి'
                      : 'Create Account'}
                  </span>
                </button>
              </form>
            )}

            {authMode === 'forgot' && (
              <form onSubmit={(e) => void handleForgotSubmit(e)} className="flex flex-col gap-3.5">
                <div>
                  <h3 className="text-lg font-bold text-[#202B24] dark:text-[#F4F7F4]">
                    {lang === 'te' ? 'పాస్‌వర్డ్ రీసెట్ చేయండి' : 'Reset Your Password'}
                  </h3>
                  <p className="text-xs text-[#5E6B63] dark:text-[#AAB7AE] mt-0.5">
                    {lang === 'te'
                      ? 'మీ నమోదిత ఇమెయిల్ చిరునామాను నమోదు చేయండి.'
                      : 'Enter your registered email address for a password reset link.'}
                  </p>
                </div>

                <label className="flex flex-col gap-1.5">
                  <span className="text-xs font-semibold text-[#202B24] dark:text-[#F4F7F4]">
                    {lang === 'te' ? 'నమోదిత ఇమెయిల్' : 'Registered Email Address'}
                  </span>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-[#16834A] dark:text-[#42B875] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="email"
                      required
                      value={forgotEmail}
                      onChange={(e) => setForgotEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="w-full min-h-[44px] pl-10 pr-3.5 rounded-xl border border-[#E5EAE6] dark:border-[#344239] bg-[#F7F9F7] dark:bg-[#121A16] text-sm text-[#202B24] dark:text-[#F4F7F4]"
                    />
                  </div>
                </label>

                <button
                  type="submit"
                  disabled={busy}
                  className="min-h-[46px] w-full rounded-xl bg-[#16834A] hover:bg-[#105C37] text-white dark:bg-[#42B875] dark:text-[#0C1B12] text-sm font-bold"
                >
                  {busy
                    ? lang === 'te'
                      ? 'పంపుతోంది...'
                      : 'Sending...'
                    : lang === 'te'
                    ? 'రీసెట్ లింక్ పంపండి'
                    : 'Send Password Reset Link'}
                </button>

                {forgotResult && (
                  <div className="rounded-xl bg-[#E8F5EC] dark:bg-[#121A16] border border-[#E5EAE6] dark:border-[#344239] p-3.5 text-xs text-[#105C37] dark:text-[#42B875]">
                    <p>{forgotResult.message}</p>
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setAuthMode('login');
                    setErrorMsg(null);
                  }}
                  className="min-h-[38px] text-xs font-semibold text-[#5E6B63] hover:text-[#16834A] dark:hover:text-[#42B875] text-center"
                >
                  {lang === 'te' ? '← లాగిన్‌కు తిరిగి వెళ్ళండి' : '← Back to Login'}
                </button>
              </form>
            )}

            {authMode === 'reset' && (
              <form
                onSubmit={(e) => void handleResetPasswordSubmit(e)}
                className="flex flex-col gap-3.5"
              >
                <div>
                  <h3 className="text-lg font-bold text-[#202B24] dark:text-[#F4F7F4]">
                    {lang === 'te' ? 'కొత్త పాస్‌వర్డ్ సెట్ చేయండి' : 'Set a New Password'}
                  </h3>
                </div>

                <label className="flex flex-col gap-1.5">
                  <span className="text-xs font-semibold text-[#202B24] dark:text-[#F4F7F4]">
                    {lang === 'te' ? 'కొత్త పాస్‌వర్డ్' : 'New Password'}
                  </span>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-[#16834A] dark:text-[#42B875] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type={showResetPw ? 'text' : 'password'}
                      required
                      value={resetNewPw}
                      onChange={(e) => setResetNewPw(e.target.value)}
                      placeholder="Minimum 8 characters"
                      className="w-full min-h-[44px] pl-10 pr-11 rounded-xl border border-[#E5EAE6] dark:border-[#344239] bg-[#F7F9F7] dark:bg-[#121A16] text-sm text-[#202B24] dark:text-[#F4F7F4]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowResetPw((v) => !v)}
                      className="absolute right-1.5 top-1/2 -translate-y-1/2 min-w-[36px] min-h-[36px] inline-flex items-center justify-center text-[#5E6B63]"
                    >
                      {showResetPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </label>

                <div className="rounded-xl bg-[#F7F9F7] dark:bg-[#121A16] border border-[#E5EAE6] dark:border-[#344239] p-3 grid grid-cols-2 gap-1.5 text-[11px]">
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
                          ? 'text-[#219653] dark:text-[#42B875] font-semibold'
                          : 'text-[#5E6B63] dark:text-[#AAB7AE]'
                      }`}
                    >
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                      <span>{rule.label}</span>
                    </span>
                  ))}
                </div>

                <label className="flex flex-col gap-1.5">
                  <span className="text-xs font-semibold text-[#202B24] dark:text-[#F4F7F4]">
                    {lang === 'te' ? 'కొత్త పాస్‌వర్డ్ నిర్ధారించండి' : 'Confirm New Password'}
                  </span>
                  <input
                    type={showResetPw ? 'text' : 'password'}
                    required
                    value={resetConfirmPw}
                    onChange={(e) => setResetConfirmPw(e.target.value)}
                    placeholder="Confirm new password"
                    className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#E5EAE6] dark:border-[#344239] bg-[#F7F9F7] dark:bg-[#121A16] text-sm text-[#202B24] dark:text-[#F4F7F4]"
                  />
                </label>

                <button
                  type="submit"
                  disabled={busy}
                  className="min-h-[46px] w-full rounded-xl bg-[#16834A] hover:bg-[#105C37] text-white dark:bg-[#42B875] dark:text-[#0C1B12] text-sm font-bold"
                >
                  {busy ? 'Saving...' : 'Save New Password'}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    onClearResetToken();
                    setAuthMode('login');
                    setErrorMsg(null);
                  }}
                  className="text-xs font-semibold text-[#5E6B63] hover:text-[#16834A] text-center"
                >
                  {lang === 'te' ? 'రద్దు చేసి లాగిన్‌కు వెళ్ళండి' : 'Cancel & Return to Login'}
                </button>
              </form>
            )}
          </div>
        </div>

        {/* Language, Theme & Admin Settings */}
        <div className="rounded-2xl bg-white dark:bg-[#1D2922] border border-[#E5EAE6] dark:border-[#344239] p-4 sm:p-5 flex flex-col gap-3 text-xs">
          <p className="font-bold text-[#202B24] dark:text-[#F4F7F4]">
            {lang === 'te' ? 'సెట్టింగులు' : 'Settings'}
          </p>
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={onToggleLang}
              className="min-h-[42px] px-3 rounded-xl border border-[#E5EAE6] dark:border-[#344239] bg-[#F7F9F7] dark:bg-[#121A16] flex items-center justify-between gap-2 hover:bg-[#E8F5EC] dark:hover:bg-[#24342B] transition-colors"
            >
              <span className="inline-flex items-center gap-1.5 font-semibold">
                <Languages className="w-3.5 h-3.5 text-[#16834A] dark:text-[#42B875]" />
                <span>{lang === 'te' ? 'భాష' : 'Language'}</span>
              </span>
              <span className="text-[11px] font-bold text-[#16834A] dark:text-[#42B875]">
                {lang === 'te' ? 'తెలుగు' : 'English'}
              </span>
            </button>
            <button
              type="button"
              onClick={onToggleDark}
              className="min-h-[42px] px-3 rounded-xl border border-[#E5EAE6] dark:border-[#344239] bg-[#F7F9F7] dark:bg-[#121A16] flex items-center justify-between gap-2 hover:bg-[#E8F5EC] dark:hover:bg-[#24342B] transition-colors"
            >
              <span className="inline-flex items-center gap-1.5 font-semibold">
                {isDark ? (
                  <Moon className="w-3.5 h-3.5 text-[#FF9F43]" />
                ) : (
                  <Sun className="w-3.5 h-3.5 text-[#16834A]" />
                )}
                <span>{lang === 'te' ? 'థీమ్' : 'Theme'}</span>
              </span>
              <span className="text-[11px] font-bold text-[#16834A] dark:text-[#42B875]">
                {isDark
                  ? lang === 'te'
                    ? 'డార్క్'
                    : 'Dark'
                  : lang === 'te'
                  ? 'లైట్'
                  : 'Light'}
              </span>
            </button>
          </div>
          <div className="pt-2.5 border-t border-[#E5EAE6] dark:border-[#344239] flex items-center justify-between gap-2">
            <span className="text-[11px] text-[#5E6B63] dark:text-[#AAB7AE]">
              {lang === 'te' ? 'అడ్మిన్ పోర్టల్' : 'System Administration'}
            </span>
            <button
              type="button"
              onClick={onOpenAdminAccess}
              className="min-h-[34px] px-3 rounded-xl border border-[#E5EAE6] dark:border-[#344239] text-[11px] font-semibold text-[#5E6B63] dark:text-[#AAB7AE] hover:text-[#16834A] hover:border-[#16834A] inline-flex items-center gap-1.5 transition-colors"
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Admin Access</span>
            </button>
          </div>
        </div>

        {renderVersionCard()}
      </section>
    );
  }

  // =========================================================
  // RENDER 2: SIMPLIFIED AUTHENTICATED PROFILE PAGE
  // =========================================================
  const changePwChecks = getPasswordChecks(newPw);
  const avatarInitials = user.name
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');

  return (
    <section className="max-w-xl mx-auto w-full flex flex-col gap-4 pb-6">
      {/* User Name & Registered Email Card */}
      <div className="rounded-2xl bg-[#16834A] dark:bg-[#1D2922] dark:border dark:border-[#344239] text-white dark:text-[#F4F7F4] p-5 flex items-center justify-between gap-3.5">
        <div className="flex items-center gap-3.5 min-w-0 flex-1">
          {user.avatarUrl && !avatarImgFailed ? (
            <img
              src={user.avatarUrl}
              alt={user.name}
              decoding="async"
              referrerPolicy="no-referrer"
              onError={() => setAvatarImgFailed(true)}
              className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl object-cover border-2 border-white/40 bg-white/10 shrink-0"
            />
          ) : (
            <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-white dark:bg-[#42B875] text-[#105C37] dark:text-[#0C1B12] font-extrabold text-xl inline-flex items-center justify-center shrink-0">
              {avatarInitials || 'MG'}
            </div>
          )}

          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-white/80 dark:text-[#42B875]">
              {lang === 'te' ? 'ప్రొఫైల్' : 'Profile'}
            </p>
            <h2 className="text-lg sm:text-xl font-bold break-words leading-snug tracking-tight">
              {user.name}
            </h2>
            <p className="text-xs sm:text-sm text-white/90 dark:text-[#AAB7AE] break-all">
              {user.email}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            setSubTab('edit');
            setErrorMsg(null);
            setSuccessMsg(null);
          }}
          className="min-h-[40px] px-3.5 rounded-xl bg-white/20 hover:bg-white/30 dark:bg-[#121A16] dark:border dark:border-[#344239] text-white dark:text-[#42B875] text-xs font-bold inline-flex items-center justify-center gap-1.5 shrink-0 transition-colors"
        >
          <Camera className="w-3.5 h-3.5" />
          <span>{lang === 'te' ? 'సవరించు' : 'Edit'}</span>
        </button>
      </div>

      {subTab !== 'overview' && (
        <button
          type="button"
          onClick={() => {
            setSubTab('overview');
            setErrorMsg(null);
            setSuccessMsg(null);
            setConfirmDeleteOpen(false);
          }}
          className="self-start min-h-[38px] px-3 rounded-xl bg-white dark:bg-[#1D2922] border border-[#E5EAE6] dark:border-[#344239] text-xs font-semibold text-[#16834A] dark:text-[#42B875] inline-flex items-center gap-1.5"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>{lang === 'te' ? 'ప్రొఫైల్‌కు తిరిగి వెళ్ళండి' : 'Back to Profile'}</span>
        </button>
      )}

      {errorMsg && (
        <div className="rounded-xl bg-[#E54848]/10 border border-[#E54848]/30 p-3.5 text-xs sm:text-sm text-[#E54848]">
          {errorMsg}
        </div>
      )}
      {successMsg && (
        <div className="rounded-xl bg-[#E8F5EC] dark:bg-[#1D2922] border border-[#16834A]/25 dark:border-[#344239] p-3.5 text-xs sm:text-sm text-[#105C37] dark:text-[#42B875]">
          {successMsg}
        </div>
      )}

      {/* SUBTAB 1: SIMPLIFIED PROFILE OVERVIEW */}
      {subTab === 'overview' && (
        <div className="flex flex-col gap-4">
          {/* Account Information Menu */}
          <div className="rounded-2xl bg-white dark:bg-[#1D2922] border border-[#E5EAE6] dark:border-[#344239] overflow-hidden">
            <div className="px-4 pt-4 pb-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#5E6B63] dark:text-[#AAB7AE]">
                {lang === 'te' ? 'ఖాతా సమాచారం' : 'Account Information'}
              </h3>
            </div>
            <div className="divide-y divide-[#E5EAE6] dark:divide-[#344239]">
              {(
                [
                  {
                    id: 'edit',
                    label: lang === 'te' ? 'ప్రొఫైల్ సమాచారం సవరించండి' : 'Edit Profile',
                    Icon: UserIcon,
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
                    label: lang === 'te' ? 'ఖాతా సెట్టింగులు' : 'Account Settings',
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
                  className="w-full min-h-[48px] px-4 flex items-center justify-between gap-3 text-left text-sm font-medium text-[#202B24] dark:text-[#F4F7F4] hover:bg-[#E8F5EC]/60 dark:hover:bg-[#121A16] transition-colors"
                >
                  <span className="inline-flex items-center gap-3 min-w-0 flex-1">
                    <span className="w-8 h-8 rounded-xl bg-[#E8F5EC] dark:bg-[#121A16] text-[#16834A] dark:text-[#42B875] inline-flex items-center justify-center shrink-0">
                      <Icon className="w-4 h-4" />
                    </span>
                    <span className="break-words leading-snug">{label}</span>
                  </span>
                  <ChevronRight className="w-4 h-4 text-[#78847C] dark:text-[#AAB7AE] shrink-0" />
                </button>
              ))}
            </div>
          </div>

          {/* Language & Theme Settings */}
          <div className="rounded-2xl bg-white dark:bg-[#1D2922] border border-[#E5EAE6] dark:border-[#344239] p-4 sm:p-5 flex flex-col gap-3">
            <h3 className="text-sm font-bold text-[#202B24] dark:text-[#F4F7F4]">
              {lang === 'te' ? 'భాష & థీమ్ సెట్టింగులు' : 'Language & Theme Settings'}
            </h3>
            <div className="grid grid-cols-2 gap-2.5 text-xs">
              <button
                type="button"
                onClick={onToggleLang}
                className="min-h-[42px] px-3 rounded-xl border border-[#E5EAE6] dark:border-[#344239] bg-[#F7F9F7] dark:bg-[#121A16] flex items-center justify-between gap-2 hover:bg-[#E8F5EC] dark:hover:bg-[#24342B] transition-colors"
              >
                <span className="inline-flex items-center gap-1.5 font-semibold text-[#202B24] dark:text-[#F4F7F4]">
                  <Languages className="w-3.5 h-3.5 text-[#16834A] dark:text-[#42B875]" />
                  <span>{lang === 'te' ? 'భాష' : 'Language'}</span>
                </span>
                <span className="font-bold text-[#16834A] dark:text-[#42B875]">
                  {lang === 'te' ? 'తెలుగు' : 'English'}
                </span>
              </button>
              <button
                type="button"
                onClick={onToggleDark}
                className="min-h-[42px] px-3 rounded-xl border border-[#E5EAE6] dark:border-[#344239] bg-[#F7F9F7] dark:bg-[#121A16] flex items-center justify-between gap-2 hover:bg-[#E8F5EC] dark:hover:bg-[#24342B] transition-colors"
              >
                <span className="inline-flex items-center gap-1.5 font-semibold text-[#202B24] dark:text-[#F4F7F4]">
                  {isDark ? (
                    <Moon className="w-3.5 h-3.5 text-[#FF9F43]" />
                  ) : (
                    <Sun className="w-3.5 h-3.5 text-[#16834A]" />
                  )}
                  <span>{lang === 'te' ? 'థీమ్' : 'Theme'}</span>
                </span>
                <span className="font-bold text-[#16834A] dark:text-[#42B875]">
                  {isDark
                    ? lang === 'te'
                      ? 'డార్క్'
                      : 'Dark'
                    : lang === 'te'
                    ? 'లైట్'
                    : 'Light'}
                </span>
              </button>
            </div>

            {/* Notifications Quick Toggles */}
            <div className="flex flex-col gap-2 pt-1 text-xs">
              <div className="flex items-center gap-1.5 font-semibold text-[#5E6B63] dark:text-[#AAB7AE] pt-1">
                <Bell className="w-3.5 h-3.5 text-[#16834A] dark:text-[#42B875]" />
                <span>{lang === 'te' ? 'నోటిఫికేషన్లు' : 'Notifications'}</span>
              </div>

              <label className="rounded-xl border border-[#E5EAE6] dark:border-[#344239] bg-[#F7F9F7] dark:bg-[#121A16] p-3 flex items-center justify-between gap-3 cursor-pointer">
                <span className="font-semibold text-[#202B24] dark:text-[#F4F7F4]">
                  {lang === 'te' ? 'యాప్ అప్‌డేట్ అలర్ట్‌లు' : 'App Update Alerts'}
                </span>
                <input
                  type="checkbox"
                  checked={notificationPrefs.updates}
                  onChange={() => void handleTogglePref('updates')}
                  className="w-4 h-4 accent-[#16834A]"
                />
              </label>

              <label className="rounded-xl border border-[#E5EAE6] dark:border-[#344239] bg-[#F7F9F7] dark:bg-[#121A16] p-3 flex items-center justify-between gap-3 cursor-pointer">
                <span className="font-semibold text-[#202B24] dark:text-[#F4F7F4]">
                  {lang === 'te' ? 'బ్రౌజర్ పుష్ నోటిఫికేషన్లు' : 'Browser Push Notifications'}
                </span>
                <input
                  type="checkbox"
                  checked={pushActuallyActive}
                  disabled={pushPermState === 'unsupported'}
                  onChange={() => void handleTogglePref('pushEnabled')}
                  className="w-4 h-4 accent-[#16834A] disabled:opacity-50"
                />
              </label>
            </div>

            <div className="pt-2 border-t border-[#E5EAE6] dark:border-[#344239] flex items-center justify-end">
              <button
                type="button"
                onClick={onOpenAdminAccess}
                className="min-h-[34px] px-3 rounded-xl border border-[#E5EAE6] dark:border-[#344239] text-[11px] font-semibold text-[#5E6B63] dark:text-[#AAB7AE] hover:text-[#16834A] hover:border-[#16834A] inline-flex items-center gap-1.5 transition-colors"
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>Admin Access</span>
              </button>
            </div>
          </div>

          {/* Clean Application Version Card */}
          {renderVersionCard()}

          {/* Logout Button */}
          <button
            type="button"
            disabled={logoutBusy}
            onClick={() => {
              setLogoutError(null);
              setConfirmLogoutOpen(true);
            }}
            className="min-h-[48px] w-full rounded-2xl bg-white dark:bg-[#1D2922] border border-[#E54848]/40 text-[#E54848] hover:bg-[#E54848]/10 text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors"
          >
            <LogOut className="w-4 h-4" />
            <span>{lang === 'te' ? 'లాగ్ అవుట్' : 'Logout'}</span>
          </button>
        </div>
      )}

      {/* SUBTAB 2: EDIT PROFILE */}
      {subTab === 'edit' && (
        <form
          onSubmit={(e) => void handleSaveProfile(e)}
          className="rounded-2xl bg-white dark:bg-[#1D2922] border border-[#E5EAE6] dark:border-[#344239] p-5 flex flex-col gap-4"
        >
          <h3 className="text-base font-bold text-[#202B24] dark:text-[#F4F7F4]">
            {lang === 'te' ? 'ప్రొఫైల్ సవరించు' : 'Edit Profile'}
          </h3>

          <div className="flex items-center gap-4">
            {editAvatarUrl && !editAvatarImgFailed ? (
              <img
                src={editAvatarUrl}
                alt="Preview"
                decoding="async"
                referrerPolicy="no-referrer"
                onError={() => setEditAvatarImgFailed(true)}
                className="w-16 h-16 rounded-2xl object-cover border border-[#E5EAE6]"
              />
            ) : (
              <div className="w-16 h-16 rounded-2xl bg-[#E8F5EC] text-[#16834A] font-bold text-lg inline-flex items-center justify-center">
                {avatarInitials || 'MG'}
              </div>
            )}
            <div className="flex flex-wrap gap-2">
              <label className="min-h-[40px] px-3.5 rounded-xl bg-[#E8F5EC] dark:bg-[#121A16] border border-[#E5EAE6] dark:border-[#344239] text-xs font-semibold text-[#16834A] dark:text-[#42B875] inline-flex items-center gap-1.5 cursor-pointer">
                <Camera className="w-3.5 h-3.5" />
                <span>{lang === 'te' ? 'ఫోటో అప్‌లోడ్' : 'Upload Photo'}</span>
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
                  className="min-h-[40px] px-3 rounded-xl border border-[#E5EAE6] dark:border-[#344239] text-xs font-semibold text-[#5E6B63]"
                >
                  {lang === 'te' ? 'తొలగించు' : 'Remove'}
                </button>
              )}
            </div>
          </div>

          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-semibold text-[#202B24] dark:text-[#F4F7F4]">
              {lang === 'te' ? 'పూర్తి పేరు' : 'Full Name'}
            </span>
            <input
              type="text"
              required
              minLength={2}
              value={editName}
              onChange={(e) => setEditName(e.target.value)}
              className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#E5EAE6] dark:border-[#344239] bg-[#F7F9F7] dark:bg-[#121A16] text-sm text-[#202B24] dark:text-[#F4F7F4] focus:outline-none focus:border-[#16834A]"
            />
          </label>

          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-semibold text-[#5E6B63] dark:text-[#AAB7AE]">
              {lang === 'te' ? 'నమోదిత ఇమెయిల్' : 'Registered Email'}
            </span>
            <input
              type="email"
              readOnly
              value={user.email}
              className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#E5EAE6] dark:border-[#344239] bg-[#F7F9F7] dark:bg-[#121A16] text-sm text-[#5E6B63] dark:text-[#AAB7AE]"
            />
          </label>

          <button
            type="submit"
            disabled={busy}
            className="min-h-[44px] px-5 rounded-xl bg-[#16834A] hover:bg-[#105C37] text-white dark:bg-[#42B875] dark:text-[#0C1B12] text-sm font-bold self-start transition-colors"
          >
            {busy
              ? lang === 'te'
                ? 'సేవ్ అవుతోంది...'
                : 'Saving...'
              : lang === 'te'
              ? 'మార్పులు సేవ్ చేయండి'
              : 'Save Changes'}
          </button>
        </form>
      )}

      {/* SUBTAB 3: CHANGE PASSWORD */}
      {subTab === 'password' && (
        <form
          onSubmit={(e) => void handleChangePassword(e)}
          className="rounded-2xl bg-white dark:bg-[#1D2922] border border-[#E5EAE6] dark:border-[#344239] p-5 flex flex-col gap-3.5"
        >
          <h3 className="text-base font-bold text-[#202B24] dark:text-[#F4F7F4]">
            {lang === 'te' ? 'పాస్‌వర్డ్ మార్చండి' : 'Change Password'}
          </h3>

          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-semibold">
              {lang === 'te' ? 'ప్రస్తుత పాస్‌వర్డ్' : 'Current Password'}
            </span>
            <input
              type={showChangePw ? 'text' : 'password'}
              required
              value={curPw}
              onChange={(e) => setCurPw(e.target.value)}
              className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#E5EAE6] dark:border-[#344239] bg-[#F7F9F7] dark:bg-[#121A16] text-sm"
            />
          </label>

          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-semibold">
              {lang === 'te' ? 'కొత్త పాస్‌వర్డ్' : 'New Password'}
            </span>
            <div className="relative">
              <input
                type={showChangePw ? 'text' : 'password'}
                required
                value={newPw}
                onChange={(e) => setNewPw(e.target.value)}
                className="w-full min-h-[44px] pl-3.5 pr-11 rounded-xl border border-[#E5EAE6] dark:border-[#344239] bg-[#F7F9F7] dark:bg-[#121A16] text-sm"
              />
              <button
                type="button"
                onClick={() => setShowChangePw((v) => !v)}
                className="absolute right-2 top-1/2 -translate-y-1/2 min-w-[36px] min-h-[36px] inline-flex items-center justify-center text-[#5E6B63]"
              >
                {showChangePw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </label>

          <div className="rounded-xl bg-[#F7F9F7] dark:bg-[#121A16] border border-[#E5EAE6] dark:border-[#344239] p-3 grid grid-cols-2 gap-1.5 text-[11px]">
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
                  rule.ok
                    ? 'text-[#219653] dark:text-[#42B875] font-semibold'
                    : 'text-[#5E6B63] dark:text-[#AAB7AE]'
                }`}
              >
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                <span>{rule.label}</span>
              </span>
            ))}
          </div>

          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-semibold">
              {lang === 'te' ? 'కొత్త పాస్‌వర్డ్ నిర్ధారించండి' : 'Confirm New Password'}
            </span>
            <input
              type={showChangePw ? 'text' : 'password'}
              required
              value={confirmNewPw}
              onChange={(e) => setConfirmNewPw(e.target.value)}
              className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#E5EAE6] dark:border-[#344239] bg-[#F7F9F7] dark:bg-[#121A16] text-sm"
            />
          </label>

          <button
            type="submit"
            disabled={busy}
            className="min-h-[44px] px-5 rounded-xl bg-[#16834A] hover:bg-[#105C37] text-white dark:bg-[#42B875] dark:text-[#0C1B12] text-sm font-bold self-start transition-colors"
          >
            {busy
              ? lang === 'te'
                ? 'మారుస్తోంది...'
                : 'Updating...'
              : lang === 'te'
              ? 'పాస్‌వర్డ్ మార్చండి'
              : 'Update Password'}
          </button>
        </form>
      )}

      {/* SUBTAB 4: PRIVACY POLICY */}
      {subTab === 'privacy' && (
        <div className="rounded-2xl bg-white dark:bg-[#1D2922] border border-[#E5EAE6] dark:border-[#344239] p-5 flex flex-col gap-3 text-xs sm:text-sm text-[#5E6B63] dark:text-[#AAB7AE] leading-relaxed">
          <h3 className="text-base font-bold text-[#202B24] dark:text-[#F4F7F4] inline-flex items-center gap-2">
            <FileText className="w-4 h-4 text-[#16834A] dark:text-[#42B875]" />
            <span>
              {lang === 'te' ? 'మన కిరాణా గోప్యతా విధానం' : 'Mana Grocery Privacy Policy'}
            </span>
          </h3>
          <p>
            <strong className="text-[#202B24] dark:text-[#F4F7F4]">
              {lang === 'te' ? 'వ్యక్తిగత జాబితాలు:' : 'Private Grocery Lists:'}
            </strong>{' '}
            {lang === 'te'
              ? 'మీ నెలవారీ సరుకుల జాబితాలు మరియు షాపింగ్ చరిత్ర కేవలం మీ ఖాతాకు మాత్రమే పరిమితం.'
              : 'Your monthly grocery lists, budgets, and shopping history are isolated to your account.'}
          </p>
          <p>
            <strong className="text-[#202B24] dark:text-[#F4F7F4]">
              {lang === 'te' ? 'భద్రత:' : 'Account & Session Security:'}
            </strong>{' '}
            {lang === 'te'
              ? 'మీ పాస్‌వర్డ్ సర్వర్‌లో ఎన్‌క్రిప్ట్ చేయబడి సురక్షితంగా భద్రపరచబడుతుంది.'
              : 'Passwords are encrypted on the server and never stored in plain text or browser storage.'}
          </p>
        </div>
      )}

      {/* SUBTAB 5: ACCOUNT SETTINGS */}
      {subTab === 'account_settings' && (
        <div className="rounded-2xl bg-white dark:bg-[#1D2922] border border-[#E5EAE6] dark:border-[#344239] p-5 flex flex-col gap-4">
          <div>
            <h3 className="text-base font-bold text-[#202B24] dark:text-[#F4F7F4]">
              {lang === 'te' ? 'ఖాతా సెట్టింగులు' : 'Account Settings'}
            </h3>
            <p className="text-xs text-[#5E6B63] dark:text-[#AAB7AE] mt-1">
              {lang === 'te'
                ? 'లాగ్ అవుట్ చేస్తే మీ జాబితాలు తొలగించబడవు. ఖాతా తొలగింపు శాశ్వతమైనది.'
                : 'Logging out keeps your saved lists safe. Account deletion is permanent.'}
            </p>
          </div>

          <div className="rounded-2xl bg-[#E54848]/10 border border-[#E54848]/30 p-4 flex flex-col gap-3">
            <div>
              <p className="text-sm font-bold text-[#E54848]">
                {lang === 'te' ? 'ఖాతాను శాశ్వతంగా తొలగించు' : 'Delete Account Permanently'}
              </p>
              <p className="text-xs text-[#5E6B63] dark:text-[#AAB7AE] mt-0.5">
                {lang === 'te'
                  ? 'ఇది మీ ప్రొఫైల్ మరియు సేవ్ చేసిన అన్ని జాబితాలను శాశ్వతంగా తొలగిస్తుంది.'
                  : 'This permanently erases your profile and all saved monthly lists.'}
              </p>
            </div>

            {!confirmDeleteOpen ? (
              <button
                type="button"
                onClick={() => setConfirmDeleteOpen(true)}
                className="min-h-[40px] px-4 rounded-xl border border-[#E54848]/40 bg-white dark:bg-[#121A16] text-[#E54848] text-xs font-bold inline-flex items-center gap-1.5 self-start"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{lang === 'te' ? 'నా ఖాతాను తొలగించు' : 'Delete My Account'}</span>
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
                  placeholder={lang === 'te' ? 'పాస్‌వర్డ్ నమోదు చేయండి' : 'Enter password to confirm'}
                  className="flex-1 min-h-[40px] px-3.5 rounded-xl border border-[#E54848]/40 bg-white dark:bg-[#121A16] text-xs"
                />
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setConfirmDeleteOpen(false);
                      setDeletePassword('');
                    }}
                    className="min-h-[40px] px-3.5 rounded-xl border border-[#E5EAE6] bg-white dark:bg-[#1D2922] text-xs font-semibold"
                  >
                    {lang === 'te' ? 'రద్దు' : 'Cancel'}
                  </button>
                  <button
                    type="submit"
                    disabled={busy}
                    className="min-h-[40px] px-4 rounded-xl bg-[#E54848] text-white text-xs font-bold"
                  >
                    {busy
                      ? lang === 'te'
                        ? 'తొలగిస్తోంది...'
                        : 'Deleting...'
                      : lang === 'te'
                      ? 'నిర్ధారించు'
                      : 'Confirm Delete'}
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
            className="w-full max-w-sm rounded-2xl bg-white dark:bg-[#1D2922] border border-[#E5EAE6] dark:border-[#344239] p-5 sm:p-6 shadow-xl flex flex-col gap-4"
          >
            <div className="flex items-center gap-3">
              <span className="w-11 h-11 rounded-2xl bg-[#E54848]/15 text-[#E54848] inline-flex items-center justify-center shrink-0">
                <LogOut className="w-5 h-5" />
              </span>
              <div>
                <h3
                  id="logout-confirm-title"
                  className="text-base font-bold text-[#202B24] dark:text-[#F4F7F4]"
                >
                  {lang === 'te' ? 'లాగ్ అవుట్ నిర్ధారించండి' : 'Confirm Logout'}
                </h3>
                <p className="text-xs text-[#5E6B63] dark:text-[#AAB7AE] mt-0.5">
                  {lang === 'te'
                    ? 'మీరు ఖచ్చితంగా లాగ్ అవుట్ చేయాలనుకుంటున్నారా?'
                    : 'Are you sure you want to logout?'}
                </p>
              </div>
            </div>

            {logoutError && (
              <div className="rounded-xl bg-[#E54848]/10 border border-[#E54848]/30 p-3 text-xs text-[#E54848]">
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
                className="min-h-[40px] px-4 rounded-xl border border-[#E5EAE6] dark:border-[#344239] text-xs font-semibold text-[#5E6B63] dark:text-[#AAB7AE] disabled:opacity-50"
              >
                {lang === 'te' ? 'రద్దు' : 'Cancel'}
              </button>
              <button
                type="button"
                disabled={logoutBusy}
                onClick={() => void handleConfirmLogout()}
                className="min-h-[40px] px-4 rounded-xl bg-[#E54848] text-white text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-60"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>
                  {logoutBusy
                    ? lang === 'te'
                      ? 'లాగ్ అవుట్...'
                      : 'Logging out...'
                    : logoutError
                    ? lang === 'te'
                      ? 'మళ్లీ ప్రయత్నించండి'
                      : 'Retry Logout'
                    : lang === 'te'
                    ? 'లాగ్ అవుట్'
                    : 'Logout'}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
