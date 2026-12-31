import { ChangeEvent, FormEvent, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Bell,
  Camera,
  Check,
  CheckCircle2,
  ChevronRight,
  Download,
  Eye,
  EyeOff,
  FileText,
  Globe,
  Info,
  KeyRound,
  Lock,
  LogOut,
  Mail,
  Moon,
  RefreshCw,
  Settings,
  Shield,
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
  onOpenAdminAccess?: () => void;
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
  const [rememberMe, setRememberMe] = useState(false);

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

  const renderPreferencesCard = (showNotifications = false) => (
    <div className="rounded-[26px] ios-glass p-4 sm:p-5 flex flex-col gap-1">
      <h3 className="text-base font-bold tracking-tight text-[#0E1525] dark:text-[#F6F8FC] pb-1">
        {lang === 'te' ? 'ప్రాధాన్యతలు' : 'Preferences'}
      </h3>

      <div className="divide-y divide-black/[0.06] dark:divide-white/[0.08]">
        <button
          type="button"
          onClick={onToggleLang}
          aria-label={lang === 'te' ? 'భాష మార్చండి' : 'Switch language'}
          className="w-full min-h-[54px] py-2 flex items-center justify-between gap-3 text-left hover:opacity-85 transition-opacity focus:outline-none focus-visible:ring-2 focus-visible:ring-[#189942] dark:focus-visible:ring-[#5CE087] rounded-[14px]"
        >
          <span className="inline-flex items-center gap-3 min-w-0">
            <span className="w-8 h-8 rounded-[10px] bg-[#16A34A] text-white inline-flex items-center justify-center shadow-xs shrink-0">
              <Globe className="w-[18px] h-[18px]" aria-hidden="true" />
            </span>
            <span className="text-sm font-medium text-[#0E1525] dark:text-[#F6F8FC] break-words">
              {lang === 'te' ? 'భాష: తెలుగు' : 'Language: English'}
            </span>
          </span>
          <ChevronRight className="w-4 h-4 text-[#465066]/70 dark:text-[#B4BDD0] shrink-0" aria-hidden="true" />
        </button>

        <button
          type="button"
          role="switch"
          aria-checked={isDark}
          onClick={onToggleDark}
          className="w-full min-h-[54px] py-2 flex items-center justify-between gap-3 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[#189942] dark:focus-visible:ring-[#5CE087] rounded-[14px]"
        >
          <span className="inline-flex items-center gap-3 min-w-0">
            {isDark ? (
              <span className="w-8 h-8 rounded-[10px] bg-[#FF9500] text-white inline-flex items-center justify-center shadow-xs shrink-0">
                <Sun className="w-[18px] h-[18px]" aria-hidden="true" />
              </span>
            ) : (
              <span className="w-8 h-8 rounded-[10px] bg-[#0D9488] text-white inline-flex items-center justify-center shadow-xs shrink-0">
                <Moon className="w-[18px] h-[18px]" aria-hidden="true" />
              </span>
            )}
            <span className="text-sm font-medium text-[#0E1525] dark:text-[#F6F8FC] break-words">
              {isDark
                ? lang === 'te'
                  ? 'థీమ్: డార్క్'
                  : 'Theme: Dark'
                : lang === 'te'
                ? 'థీమ్: లైట్'
                : 'Theme: Light'}
            </span>
          </span>

          <span
            aria-hidden="true"
            className={`w-[51px] h-[31px] rounded-full p-[2px] transition-colors flex items-center shrink-0 ${
              isDark
                ? 'bg-[#30D158] justify-end'
                : 'bg-[#8E8E93]/45 justify-start'
            }`}
          >
            <span className="w-[27px] h-[27px] rounded-full bg-white shadow-[0_2px_6px_rgba(0,0,0,0.25)] transition-transform" />
          </span>
        </button>
      </div>

      {showNotifications && (
        <div className="flex flex-col gap-2 pt-3 mt-1 border-t border-black/[0.06] dark:border-white/[0.08] text-xs">
          <div className="flex items-center gap-1.5 font-semibold text-[#465066] dark:text-[#B4BDD0]">
            <Bell className="w-3.5 h-3.5 text-[#157A33] dark:text-[#5CE087]" aria-hidden="true" />
            <span>{lang === 'te' ? 'నోటిఫికేషన్లు' : 'Notifications'}</span>
          </div>

          <label className="rounded-[16px] ios-glass-input px-3.5 py-2.5 min-h-[44px] flex items-center justify-between gap-3 cursor-pointer">
            <span className="font-semibold text-[#0E1525] dark:text-[#F6F8FC]">
              {lang === 'te' ? 'యాప్ అప్‌డేట్ అలర్ట్‌లు' : 'App Update Alerts'}
            </span>
            <input
              type="checkbox"
              checked={notificationPrefs.updates}
              onChange={() => void handleTogglePref('updates')}
              className="w-4 h-4 accent-[#16A34A]"
            />
          </label>

          <label className="rounded-[16px] ios-glass-input px-3.5 py-2.5 min-h-[44px] flex items-center justify-between gap-3 cursor-pointer">
            <span className="font-semibold text-[#0E1525] dark:text-[#F6F8FC]">
              {lang === 'te' ? 'బ్రౌజర్ పుష్ నోటిఫికేషన్లు' : 'Browser Push Notifications'}
            </span>
            <input
              type="checkbox"
              checked={pushActuallyActive}
              disabled={pushPermState === 'unsupported'}
              onChange={() => void handleTogglePref('pushEnabled')}
              className="w-4 h-4 accent-[#16A34A] disabled:opacity-50"
            />
          </label>
        </div>
      )}
    </div>
  );

  const renderVersionCard = () => {
    const isChecking = versionCheckStatus === 'checking';
    const isError = versionCheckStatus === 'error';
    const hasUpdate = versionCheckStatus === 'update_available' || swNeedRefresh;

    return (
      <div className="rounded-[26px] ios-glass p-4 sm:p-5 flex flex-col gap-3">
        <h3 className="text-base font-bold tracking-tight text-[#0E1525] dark:text-[#F6F8FC]">
          {lang === 'te' ? 'యాప్' : 'App'}
        </h3>

        <div className="flex items-center justify-between gap-3 min-h-[44px]">
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-8 h-8 rounded-[10px] bg-[#16A34A]/14 dark:bg-[#28C75E]/22 text-[#157A33] dark:text-[#5CE087] inline-flex items-center justify-center shrink-0">
              <Info className="w-[18px] h-[18px]" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="text-sm font-medium text-[#0E1525] dark:text-[#F6F8FC] tabular-nums">
                {lang === 'te' ? `వెర్షన్ ${CLIENT_APP_VERSION}` : `Version ${CLIENT_APP_VERSION}`}
                {hasUpdate && versionInfo?.latestVersion ? ` → ${versionInfo.latestVersion}` : ''}
              </p>
              <p
                className={`text-xs font-medium mt-0.5 inline-flex items-center gap-1 ${
                  hasUpdate
                    ? 'text-[#9A4800] dark:text-[#FFD07A]'
                    : 'text-[#166A2D] dark:text-[#6EE792]'
                }`}
              >
                {isChecking ? (
                  <span>{lang === 'te' ? 'తనిఖీ చేస్తోంది...' : 'Checking for updates...'}</span>
                ) : hasUpdate ? (
                  <span>{lang === 'te' ? 'అప్‌డేట్ సిద్ధంగా ఉంది' : 'Update ready'}</span>
                ) : (
                  <>
                    <Check className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>{lang === 'te' ? 'తాజా వెర్షన్' : 'Up to date'}</span>
                  </>
                )}
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={isChecking || isUpdatingApp}
            onClick={() => void onCheckUpdates()}
            className="min-h-[44px] px-3 rounded-full text-xs sm:text-sm font-semibold text-[#157A33] dark:text-[#5CE087] hover:bg-[#16A34A]/10 inline-flex items-center gap-1.5 transition-colors disabled:opacity-60 whitespace-nowrap shrink-0"
          >
            {isChecking && <RefreshCw className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />}
            <span>{lang === 'te' ? 'అప్‌డేట్ తనిఖీ' : 'Check for updates'}</span>
          </button>
        </div>

        {isError && (
          <div className="rounded-[16px] bg-[#FF3B30]/12 border border-[#FF3B30]/28 p-3 text-xs text-[#B80F1E] dark:text-[#FF6961] flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{versionCheckError || 'Update check failed.'}</span>
          </div>
        )}

        {(effectiveUpdateAvailable || swNeedRefresh) &&
          (!isAndroidWebView || Boolean(versionInfo?.apkDownloadUrl) || swNeedRefresh) && (
            <div className="flex flex-wrap gap-2 pt-1">
              {isAndroidWebView && versionInfo?.apkDownloadUrl ? (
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
                  className="min-h-[44px] px-4 rounded-full ios-btn-primary text-white text-xs font-bold inline-flex items-center justify-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{lang === 'te' ? 'అప్‌డేట్ చేయండి' : 'Update Now'}</span>
                </a>
              ) : (
                <button
                  type="button"
                  disabled={isUpdatingApp}
                  onClick={() => void onUpdateAppNow()}
                  className="min-h-[44px] px-4 rounded-full ios-btn-primary text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 disabled:opacity-60"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isUpdatingApp ? 'animate-spin' : ''}`} aria-hidden="true" />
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
              )}
            </div>
          )}

        <PWAInstallButton
          lang={lang}
          apkDownloadUrl={versionInfo?.apkDownloadUrl}
          apkSha256={versionInfo?.apkSha256}
          onNotify={onNotify}
        />
      </div>
    );
  };

  const renderAdminAccessCard = () => {
    if (!onOpenAdminAccess) return null;
    return (
      <div className="rounded-[22px] ios-glass px-4 py-3 sm:px-5 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="w-7 h-7 rounded-[9px] bg-[#8E8E93]/18 text-[#465066] dark:text-[#B4BDD0] inline-flex items-center justify-center shrink-0">
            <Shield className="w-4 h-4" aria-hidden="true" />
          </span>
          <span className="text-xs font-semibold text-[#465066] dark:text-[#B4BDD0] truncate">
            {lang === 'te' ? 'సిస్టమ్ అడ్మినిస్ట్రేషన్' : 'System Administration'}
          </span>
        </div>

        <button
          type="button"
          onClick={onOpenAdminAccess}
          className="min-h-[44px] px-4 rounded-full ios-btn-glass text-xs font-semibold text-[#0E1525] dark:text-[#F6F8FC] hover:text-[#157A33] dark:hover:text-[#4ADE80] inline-flex items-center gap-1.5 transition-colors shrink-0 whitespace-nowrap focus:outline-none focus-visible:ring-2 focus-visible:ring-[#189942] dark:focus-visible:ring-[#5CE087]"
        >
          <span>{lang === 'te' ? 'అడ్మిన్ యాక్సెస్' : 'Admin Access'}</span>
          <ChevronRight className="w-3.5 h-3.5 text-[#465066] dark:text-[#B4BDD0]" aria-hidden="true" />
        </button>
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
        <header className="px-0.5">
          <h1 className="text-[28px] font-bold tracking-tight text-[#0E1525] dark:text-[#F6F8FC] leading-tight">
            {lang === 'te' ? 'ప్రొఫైల్' : 'Profile'}
          </h1>
          <p className="text-sm text-[#465066] dark:text-[#B4BDD0] mt-1 leading-relaxed">
            {lang === 'te'
              ? 'అన్ని డివైజులలో మీ జాబితాలను సింక్ చేయడానికి సైన్ ఇన్ చేయండి'
              : 'Sign in to sync your lists across devices'}
          </p>
        </header>

        <div className="rounded-[26px] ios-glass overflow-hidden">
          {authMode !== 'reset' && (
            <div
              role="tablist"
              aria-label={lang === 'te' ? 'ఖాతా ఎంపికలు' : 'Account options'}
              className="grid grid-cols-2 border-b border-black/[0.06] dark:border-white/[0.08]"
            >
              <button
                type="button"
                role="tab"
                aria-selected={authMode === 'login' || authMode === 'forgot'}
                onClick={() => {
                  setAuthMode('login');
                  setErrorMsg(null);
                  setSuccessMsg(null);
                }}
                className={`min-h-[48px] px-3 text-sm font-semibold border-b-2 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#189942] dark:focus-visible:ring-[#5CE087] ${
                  authMode === 'login' || authMode === 'forgot'
                    ? 'border-[#16A34A] dark:border-[#28C75E] text-[#157A33] dark:text-[#5CE087]'
                    : 'border-transparent text-[#465066] dark:text-[#B4BDD0] hover:text-[#0E1525] dark:hover:text-[#F5F5F7]'
                }`}
              >
                {lang === 'te' ? 'సైన్ ఇన్' : 'Sign In'}
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={authMode === 'register'}
                onClick={() => {
                  setAuthMode('register');
                  setErrorMsg(null);
                  setSuccessMsg(null);
                }}
                className={`min-h-[48px] px-3 text-sm font-semibold border-b-2 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#189942] dark:focus-visible:ring-[#5CE087] ${
                  authMode === 'register'
                    ? 'border-[#16A34A] dark:border-[#28C75E] text-[#157A33] dark:text-[#5CE087]'
                    : 'border-transparent text-[#465066] dark:text-[#B4BDD0] hover:text-[#0E1525] dark:hover:text-[#F5F5F7]'
                }`}
              >
                {lang === 'te' ? 'కొత్త ఖాతా' : 'Create Account'}
              </button>
            </div>
          )}

          <div className="p-5 sm:p-6 flex flex-col gap-4">
            {errorMsg && (
              <div
                role="alert"
                className="rounded-[16px] bg-[#FF3B30]/12 border border-[#FF3B30]/28 p-3.5 text-xs sm:text-sm text-[#B80F1E] dark:text-[#FF6961]"
              >
                {errorMsg}
              </div>
            )}
            {successMsg && (
              <div
                role="status"
                className="rounded-[16px] bg-[#34C759]/12 border border-[#34C759]/28 p-3.5 text-xs sm:text-sm text-[#166A2D] dark:text-[#6EE792]"
              >
                {successMsg}
              </div>
            )}

            {authMode === 'login' && (
              <form onSubmit={(e) => void handleLoginSubmit(e)} className="flex flex-col gap-4">
                <label className="flex flex-col gap-1.5">
                  <span className="text-xs sm:text-sm font-semibold text-[#0E1525] dark:text-[#F6F8FC]">
                    {lang === 'te' ? 'ఇమెయిల్' : 'Email'}
                  </span>
                  <input
                    type="email"
                    required
                    autoComplete="email"
                    inputMode="email"
                    value={loginEmail}
                    onChange={(e) => setLoginEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full min-h-[46px] px-3.5 rounded-[14px] ios-glass-input text-sm text-[#0E1525] dark:text-[#F6F8FC] placeholder:text-[#465066]/65 dark:placeholder:text-[#A1A7B5]/65 focus:outline-none"
                  />
                </label>

                <label className="flex flex-col gap-1.5">
                  <span className="text-xs sm:text-sm font-semibold text-[#0E1525] dark:text-[#F6F8FC]">
                    {lang === 'te' ? 'పాస్‌వర్డ్' : 'Password'}
                  </span>
                  <div className="relative">
                    <input
                      type={showLoginPw ? 'text' : 'password'}
                      required
                      autoComplete="current-password"
                      value={loginPassword}
                      onChange={(e) => setLoginPassword(e.target.value)}
                      placeholder={lang === 'te' ? 'పాస్‌వర్డ్ నమోదు చేయండి' : 'Enter your password'}
                      className="w-full min-h-[46px] pl-3.5 pr-12 rounded-[14px] ios-glass-input text-sm text-[#0E1525] dark:text-[#F6F8FC] placeholder:text-[#465066]/65 dark:placeholder:text-[#A1A7B5]/65 focus:outline-none"
                    />
                    <button
                      type="button"
                      aria-label={showLoginPw ? 'Hide password' : 'Show password'}
                      aria-pressed={showLoginPw}
                      onClick={() => setShowLoginPw((v) => !v)}
                      className="absolute right-1 top-1/2 -translate-y-1/2 min-w-[44px] min-h-[44px] rounded-full inline-flex items-center justify-center text-[#465066] dark:text-[#B4BDD0] hover:text-[#0E1525] dark:hover:text-white"
                    >
                      {showLoginPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </label>

                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <label className="min-h-[44px] inline-flex items-center gap-2 cursor-pointer text-[#0E1525] dark:text-[#F6F8FC]">
                    <input
                      type="checkbox"
                      checked={rememberMe}
                      onChange={(e) => setRememberMe(e.target.checked)}
                      className="w-4 h-4 accent-[#16A34A] rounded"
                    />
                    <span className="font-medium">
                      {lang === 'te' ? 'ఈ డివైజ్‌లో నన్ను గుర్తుంచుకో' : 'Remember me on this device'}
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
                    className="min-h-[44px] px-1 font-semibold text-[#157A33] dark:text-[#5CE087] hover:underline"
                  >
                    {lang === 'te' ? 'పాస్‌వర్డ్ మర్చిపోయారా?' : 'Forgot password?'}
                  </button>
                </div>

                <button
                  type="submit"
                  disabled={busy}
                  className="min-h-[48px] w-full rounded-full ios-btn-primary text-white text-sm font-bold inline-flex items-center justify-center gap-2 transition-all disabled:opacity-60"
                >
                  <span>
                    {busy
                      ? lang === 'te'
                        ? 'సైన్ ఇన్ అవుతోంది...'
                        : 'Signing in...'
                      : lang === 'te'
                      ? 'సైన్ ఇన్'
                      : 'Sign In'}
                  </span>
                </button>
              </form>
            )}

            {authMode === 'register' && (
              <form onSubmit={(e) => void handleRegisterSubmit(e)} className="flex flex-col gap-3.5">
                <div>
                  <h3 className="text-lg font-bold tracking-tight text-[#0E1525] dark:text-[#F6F8FC]">
                    {lang === 'te' ? 'కొత్త ఖాతా సృష్టించండి' : 'Create New Account'}
                  </h3>
                </div>

                <label className="flex flex-col gap-1.5">
                  <span className="text-xs font-semibold text-[#0E1525] dark:text-[#F6F8FC]">
                    {lang === 'te' ? 'పూర్తి పేరు' : 'Full Name'}
                  </span>
                  <div className="relative">
                    <UserIcon className="w-4 h-4 text-[#157A33] dark:text-[#5CE087] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      required
                      minLength={2}
                      value={regName}
                      onChange={(e) => setRegName(e.target.value)}
                      placeholder={lang === 'te' ? 'మీ పేరు' : 'e.g. Lakshmi Narayana'}
                      className="w-full min-h-[46px] pl-10 pr-3.5 rounded-[14px] ios-glass-input text-sm text-[#0E1525] dark:text-[#F6F8FC]"
                    />
                  </div>
                </label>

                <label className="flex flex-col gap-1.5">
                  <span className="text-xs font-semibold text-[#0E1525] dark:text-[#F6F8FC]">
                    {lang === 'te' ? 'ఇమెయిల్' : 'Email Address'}
                  </span>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-[#157A33] dark:text-[#5CE087] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="email"
                      required
                      value={regEmail}
                      onChange={(e) => setRegEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="w-full min-h-[46px] pl-10 pr-3.5 rounded-[14px] ios-glass-input text-sm text-[#0E1525] dark:text-[#F6F8FC]"
                    />
                  </div>
                </label>

                <label className="flex flex-col gap-1.5">
                  <span className="text-xs font-semibold text-[#0E1525] dark:text-[#F6F8FC]">
                    {lang === 'te' ? 'పాస్‌వర్డ్' : 'Password'}
                  </span>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-[#157A33] dark:text-[#5CE087] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type={showRegPw ? 'text' : 'password'}
                      required
                      value={regPassword}
                      onChange={(e) => setRegPassword(e.target.value)}
                      placeholder={lang === 'te' ? 'బలమైన పాస్‌వర్డ్' : 'Create a strong password'}
                      className="w-full min-h-[46px] pl-10 pr-12 rounded-[14px] ios-glass-input text-sm text-[#0E1525] dark:text-[#F6F8FC]"
                    />
                    <button
                      type="button"
                      aria-label={showRegPw ? 'Hide password' : 'Show password'}
                      aria-pressed={showRegPw}
                      onClick={() => setShowRegPw((v) => !v)}
                      className="absolute right-1 top-1/2 -translate-y-1/2 min-w-[44px] min-h-[44px] rounded-full inline-flex items-center justify-center text-[#465066] dark:text-[#B4BDD0]"
                    >
                      {showRegPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </label>

                <div className="rounded-[16px] ios-glass-input p-3 grid grid-cols-2 gap-1.5 text-xs">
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
                          ? 'text-[#166A2D] dark:text-[#6EE792] font-semibold'
                          : 'text-[#465066] dark:text-[#B4BDD0]'
                      }`}
                    >
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                      <span>{rule.label}</span>
                    </span>
                  ))}
                </div>

                <label className="flex flex-col gap-1.5">
                  <span className="text-xs font-semibold text-[#0E1525] dark:text-[#F6F8FC]">
                    {lang === 'te' ? 'పాస్‌వర్డ్ నిర్ధారించండి' : 'Confirm Password'}
                  </span>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-[#157A33] dark:text-[#5CE087] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type={showRegPw ? 'text' : 'password'}
                      required
                      value={regConfirmPassword}
                      onChange={(e) => setRegConfirmPassword(e.target.value)}
                      placeholder={lang === 'te' ? 'పాస్‌వర్డ్ మళ్లీ నమోదు చేయండి' : 'Re-enter password'}
                      className="w-full min-h-[46px] pl-10 pr-3.5 rounded-[14px] ios-glass-input text-sm text-[#0E1525] dark:text-[#F6F8FC]"
                    />
                  </div>
                </label>

                <button
                  type="submit"
                  disabled={busy}
                  className="min-h-[48px] w-full rounded-full ios-btn-primary text-white text-sm font-bold inline-flex items-center justify-center gap-2 disabled:opacity-60"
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
                  <h3 className="text-lg font-bold tracking-tight text-[#0E1525] dark:text-[#F6F8FC]">
                    {lang === 'te' ? 'పాస్‌వర్డ్ రీసెట్ చేయండి' : 'Reset Your Password'}
                  </h3>
                  <p className="text-xs text-[#465066] dark:text-[#B4BDD0] mt-0.5">
                    {lang === 'te'
                      ? 'మీ నమోదిత ఇమెయిల్ చిరునామాను నమోదు చేయండి.'
                      : 'Enter your registered email address for a password reset link.'}
                  </p>
                </div>

                <label className="flex flex-col gap-1.5">
                  <span className="text-xs font-semibold text-[#0E1525] dark:text-[#F6F8FC]">
                    {lang === 'te' ? 'నమోదిత ఇమెయిల్' : 'Registered Email Address'}
                  </span>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-[#157A33] dark:text-[#5CE087] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="email"
                      required
                      value={forgotEmail}
                      onChange={(e) => setForgotEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="w-full min-h-[46px] pl-10 pr-3.5 rounded-[14px] ios-glass-input text-sm text-[#0E1525] dark:text-[#F6F8FC]"
                    />
                  </div>
                </label>

                <button
                  type="submit"
                  disabled={busy}
                  className="min-h-[48px] w-full rounded-full ios-btn-primary text-white text-sm font-bold"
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
                  <div className="rounded-[16px] ios-glass-tint p-3.5 text-xs text-[#157A33] dark:text-[#5CE087]">
                    <p>{forgotResult.message}</p>
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setAuthMode('login');
                    setErrorMsg(null);
                  }}
                  className="min-h-[44px] text-xs font-semibold text-[#465066] dark:text-[#B4BDD0] hover:text-[#157A33] dark:hover:text-[#4ADE80] text-center"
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
                  <h3 className="text-lg font-bold tracking-tight text-[#0E1525] dark:text-[#F6F8FC]">
                    {lang === 'te' ? 'కొత్త పాస్‌వర్డ్ సెట్ చేయండి' : 'Set a New Password'}
                  </h3>
                </div>

                <label className="flex flex-col gap-1.5">
                  <span className="text-xs font-semibold text-[#0E1525] dark:text-[#F6F8FC]">
                    {lang === 'te' ? 'కొత్త పాస్‌వర్డ్' : 'New Password'}
                  </span>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-[#157A33] dark:text-[#5CE087] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type={showResetPw ? 'text' : 'password'}
                      required
                      value={resetNewPw}
                      onChange={(e) => setResetNewPw(e.target.value)}
                      placeholder="Minimum 8 characters"
                      className="w-full min-h-[46px] pl-10 pr-12 rounded-[14px] ios-glass-input text-sm text-[#0E1525] dark:text-[#F6F8FC]"
                    />
                    <button
                      type="button"
                      aria-label={showResetPw ? 'Hide password' : 'Show password'}
                      aria-pressed={showResetPw}
                      onClick={() => setShowResetPw((v) => !v)}
                      className="absolute right-1 top-1/2 -translate-y-1/2 min-w-[44px] min-h-[44px] rounded-full inline-flex items-center justify-center text-[#465066] dark:text-[#B4BDD0]"
                    >
                      {showResetPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </label>

                <div className="rounded-[16px] ios-glass-input p-3 grid grid-cols-2 gap-1.5 text-xs">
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
                          ? 'text-[#166A2D] dark:text-[#6EE792] font-semibold'
                          : 'text-[#465066] dark:text-[#B4BDD0]'
                      }`}
                    >
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                      <span>{rule.label}</span>
                    </span>
                  ))}
                </div>

                <label className="flex flex-col gap-1.5">
                  <span className="text-xs font-semibold text-[#0E1525] dark:text-[#F6F8FC]">
                    {lang === 'te' ? 'కొత్త పాస్‌వర్డ్ నిర్ధారించండి' : 'Confirm New Password'}
                  </span>
                  <input
                    type={showResetPw ? 'text' : 'password'}
                    required
                    value={resetConfirmPw}
                    onChange={(e) => setResetConfirmPw(e.target.value)}
                    placeholder="Confirm new password"
                    className="w-full min-h-[46px] px-3.5 rounded-[14px] ios-glass-input text-sm text-[#0E1525] dark:text-[#F6F8FC]"
                  />
                </label>

                <button
                  type="submit"
                  disabled={busy}
                  className="min-h-[48px] w-full rounded-full ios-btn-primary text-white text-sm font-bold"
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
                  className="min-h-[44px] text-xs font-semibold text-[#465066] dark:text-[#B4BDD0] hover:text-[#157A33] text-center"
                >
                  {lang === 'te' ? 'రద్దు చేసి లాగిన్‌కు వెళ్ళండి' : 'Cancel & Return to Login'}
                </button>
              </form>
            )}
          </div>
        </div>

        {/* Preferences Card */}
        {renderPreferencesCard(false)}

        {/* App Version Card */}
        {renderVersionCard()}

        {/* Subtle System Administration Card */}
        {renderAdminAccessCard()}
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
      <div className="rounded-[28px] bg-gradient-to-br from-[#16A34A] via-[#28C75E] to-[#0D9488] dark:from-[#28C75E]/35 dark:via-[#14B8A6]/28 dark:to-[#1C1C2E]/85 dark:border dark:border-white/15 dark:backdrop-blur-2xl text-white p-5 flex items-center justify-between gap-3.5 shadow-[0_12px_32px_rgba(22,163,74,0.22)]">
        <div className="flex items-center gap-3.5 min-w-0 flex-1">
          {user.avatarUrl && !avatarImgFailed ? (
            <img
              src={user.avatarUrl}
              alt={user.name}
              decoding="async"
              referrerPolicy="no-referrer"
              onError={() => setAvatarImgFailed(true)}
              className="w-14 h-14 sm:w-16 sm:h-16 rounded-[20px] object-cover border-2 border-white/45 bg-white/15 shrink-0"
            />
          ) : (
            <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-[20px] bg-white/95 dark:bg-[#28C75E] text-[#157A33] dark:text-white font-extrabold text-xl inline-flex items-center justify-center shrink-0 shadow-sm">
              {avatarInitials || 'MG'}
            </div>
          )}

          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold tracking-wide text-white/90">
              {lang === 'te' ? 'ప్రొఫైల్' : 'Profile'}
            </p>
            <h2 className="text-lg sm:text-xl font-bold break-words leading-snug tracking-tight">
              {user.name}
            </h2>
            <p className="text-xs sm:text-sm text-white/85 break-all">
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
          className="min-h-[42px] px-4 rounded-full bg-white/22 hover:bg-white/32 backdrop-blur-md border border-white/30 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 shrink-0 transition-colors"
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
          className="self-start min-h-[40px] px-4 rounded-full ios-btn-glass text-xs font-semibold text-[#157A33] dark:text-[#5CE087] inline-flex items-center gap-1.5"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>{lang === 'te' ? 'ప్రొఫైల్‌కు తిరిగి వెళ్ళండి' : 'Back to Profile'}</span>
        </button>
      )}

      {errorMsg && (
        <div className="rounded-[16px] bg-[#FF3B30]/12 border border-[#FF3B30]/28 p-3.5 text-xs sm:text-sm text-[#B80F1E] dark:text-[#FF6961]">
          {errorMsg}
        </div>
      )}
      {successMsg && (
        <div className="rounded-[16px] bg-[#34C759]/12 border border-[#34C759]/28 p-3.5 text-xs sm:text-sm text-[#166A2D] dark:text-[#6EE792]">
          {successMsg}
        </div>
      )}

      {/* SUBTAB 1: SIMPLIFIED PROFILE OVERVIEW */}
      {subTab === 'overview' && (
        <div className="flex flex-col gap-4">
          {/* Account Information Menu */}
          <div className="rounded-[26px] ios-glass overflow-hidden">
            <div className="px-4 sm:px-5 pt-4 pb-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#465066] dark:text-[#B4BDD0]">
                {lang === 'te' ? 'ఖాతా సమాచారం' : 'Account Information'}
              </h3>
            </div>
            <div className="divide-y divide-black/[0.06] dark:divide-white/[0.08]">
              {(
                [
                  {
                    id: 'edit',
                    label: lang === 'te' ? 'ప్రొఫైల్ సమాచారం సవరించండి' : 'Edit Profile',
                    Icon: UserIcon,
                    tint: 'bg-[#16A34A]',
                  },
                  {
                    id: 'password',
                    label: lang === 'te' ? 'పాస్‌వర్డ్ మార్చండి' : 'Change Password',
                    Icon: KeyRound,
                    tint: 'bg-[#0D9488]',
                  },
                  {
                    id: 'privacy',
                    label: lang === 'te' ? 'గోప్యతా విధానం' : 'Privacy Policy',
                    Icon: Shield,
                    tint: 'bg-[#34C759]',
                  },
                  {
                    id: 'account_settings',
                    label: lang === 'te' ? 'ఖాతా సెట్టింగులు' : 'Account Settings',
                    Icon: Settings,
                    tint: 'bg-[#8E8E93]',
                  },
                ] as const
              ).map(({ id, label, Icon, tint }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    setSubTab(id);
                    setErrorMsg(null);
                    setSuccessMsg(null);
                  }}
                  className="w-full min-h-[54px] px-4 sm:px-5 flex items-center justify-between gap-3 text-left text-sm font-medium text-[#0E1525] dark:text-[#F6F8FC] hover:bg-black/[0.03] dark:hover:bg-white/[0.05] transition-colors"
                >
                  <span className="inline-flex items-center gap-3 min-w-0 flex-1">
                    <span className={`w-8 h-8 rounded-[10px] ${tint} text-white inline-flex items-center justify-center shadow-xs shrink-0`}>
                      <Icon className="w-[17px] h-[17px]" />
                    </span>
                    <span className="break-words leading-snug">{label}</span>
                  </span>
                  <ChevronRight className="w-4 h-4 text-[#465066]/70 dark:text-[#B4BDD0] shrink-0" />
                </button>
              ))}
            </div>
          </div>

          {/* Preferences & Notifications Card */}
          {renderPreferencesCard(true)}

          {/* Clean App Version Card */}
          {renderVersionCard()}

          {/* Subtle System Administration Card */}
          {renderAdminAccessCard()}

          {/* Logout Button */}
          <button
            type="button"
            disabled={logoutBusy}
            onClick={() => {
              setLogoutError(null);
              setConfirmLogoutOpen(true);
            }}
            className="min-h-[48px] w-full rounded-full ios-btn-glass border border-[#FF3B30]/35 text-[#B80F1E] dark:text-[#FF8A82] hover:bg-[#FF3B30]/10 text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors"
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
          className="rounded-[26px] ios-glass p-5 flex flex-col gap-4"
        >
          <h3 className="text-base font-bold tracking-tight text-[#0E1525] dark:text-[#F6F8FC]">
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
                className="w-16 h-16 rounded-[20px] object-cover border border-white/40"
              />
            ) : (
              <div className="w-16 h-16 rounded-[20px] bg-[#16A34A]/14 text-[#157A33] dark:text-[#5CE087] font-bold text-lg inline-flex items-center justify-center">
                {avatarInitials || 'MG'}
              </div>
            )}
            <div className="flex flex-wrap gap-2">
              <label className="min-h-[42px] px-4 rounded-full ios-btn-glass text-xs font-semibold text-[#157A33] dark:text-[#5CE087] inline-flex items-center gap-1.5 cursor-pointer">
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
                  className="min-h-[42px] px-4 rounded-full ios-btn-glass text-xs font-semibold text-[#465066] dark:text-[#B4BDD0]"
                >
                  {lang === 'te' ? 'తొలగించు' : 'Remove'}
                </button>
              )}
            </div>
          </div>

          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-semibold text-[#0E1525] dark:text-[#F6F8FC]">
              {lang === 'te' ? 'పూర్తి పేరు' : 'Full Name'}
            </span>
            <input
              type="text"
              required
              minLength={2}
              value={editName}
              onChange={(e) => setEditName(e.target.value)}
              className="w-full min-h-[46px] px-3.5 rounded-[14px] ios-glass-input text-sm text-[#0E1525] dark:text-[#F6F8FC] focus:outline-none"
            />
          </label>

          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-semibold text-[#465066] dark:text-[#B4BDD0]">
              {lang === 'te' ? 'నమోదిత ఇమెయిల్' : 'Registered Email'}
            </span>
            <input
              type="email"
              readOnly
              value={user.email}
              className="w-full min-h-[46px] px-3.5 rounded-[14px] ios-glass-input text-sm text-[#465066] dark:text-[#B4BDD0]"
            />
          </label>

          <button
            type="submit"
            disabled={busy}
            className="min-h-[46px] px-6 rounded-full ios-btn-primary text-white text-sm font-bold self-start transition-all"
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
          className="rounded-[26px] ios-glass p-5 flex flex-col gap-3.5"
        >
          <h3 className="text-base font-bold tracking-tight text-[#0E1525] dark:text-[#F6F8FC]">
            {lang === 'te' ? 'పాస్‌వర్డ్ మార్చండి' : 'Change Password'}
          </h3>

          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-semibold text-[#0E1525] dark:text-[#F6F8FC]">
              {lang === 'te' ? 'ప్రస్తుత పాస్‌వర్డ్' : 'Current Password'}
            </span>
            <input
              type={showChangePw ? 'text' : 'password'}
              required
              value={curPw}
              onChange={(e) => setCurPw(e.target.value)}
              className="w-full min-h-[46px] px-3.5 rounded-[14px] ios-glass-input text-sm text-[#0E1525] dark:text-[#F6F8FC]"
            />
          </label>

          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-semibold text-[#0E1525] dark:text-[#F6F8FC]">
              {lang === 'te' ? 'కొత్త పాస్‌వర్డ్' : 'New Password'}
            </span>
            <div className="relative">
              <input
                type={showChangePw ? 'text' : 'password'}
                required
                value={newPw}
                onChange={(e) => setNewPw(e.target.value)}
                className="w-full min-h-[46px] pl-3.5 pr-12 rounded-[14px] ios-glass-input text-sm text-[#0E1525] dark:text-[#F6F8FC]"
              />
              <button
                type="button"
                onClick={() => setShowChangePw((v) => !v)}
                className="absolute right-1 top-1/2 -translate-y-1/2 min-w-[44px] min-h-[44px] inline-flex items-center justify-center text-[#465066] dark:text-[#B4BDD0]"
              >
                {showChangePw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </label>

          <div className="rounded-[16px] ios-glass-input p-3 grid grid-cols-2 gap-1.5 text-xs">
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
                    ? 'text-[#166A2D] dark:text-[#6EE792] font-semibold'
                    : 'text-[#465066] dark:text-[#B4BDD0]'
                }`}
              >
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                <span>{rule.label}</span>
              </span>
            ))}
          </div>

          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-semibold text-[#0E1525] dark:text-[#F6F8FC]">
              {lang === 'te' ? 'కొత్త పాస్‌వర్డ్ నిర్ధారించండి' : 'Confirm New Password'}
            </span>
            <input
              type={showChangePw ? 'text' : 'password'}
              required
              value={confirmNewPw}
              onChange={(e) => setConfirmNewPw(e.target.value)}
              className="w-full min-h-[46px] px-3.5 rounded-[14px] ios-glass-input text-sm text-[#0E1525] dark:text-[#F6F8FC]"
            />
          </label>

          <button
            type="submit"
            disabled={busy}
            className="min-h-[46px] px-6 rounded-full ios-btn-primary text-white text-sm font-bold self-start transition-all"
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
        <div className="rounded-[26px] ios-glass p-5 flex flex-col gap-3 text-xs sm:text-sm text-[#465066] dark:text-[#B4BDD0] leading-relaxed">
          <h3 className="text-base font-bold text-[#0E1525] dark:text-[#F6F8FC] inline-flex items-center gap-2">
            <FileText className="w-4 h-4 text-[#157A33] dark:text-[#5CE087]" />
            <span>
              {lang === 'te' ? 'మన కిరాణా గోప్యతా విధానం' : 'Mana Grocery Privacy Policy'}
            </span>
          </h3>
          <p>
            <strong className="text-[#0E1525] dark:text-[#F6F8FC]">
              {lang === 'te' ? 'వ్యక్తిగత జాబితాలు:' : 'Private Grocery Lists:'}
            </strong>{' '}
            {lang === 'te'
              ? 'మీ నెలవారీ సరుకుల జాబితాలు మరియు షాపింగ్ చరిత్ర కేవలం మీ ఖాతాకు మాత్రమే పరిమితం.'
              : 'Your monthly grocery lists, budgets, and shopping history are isolated to your account.'}
          </p>
          <p>
            <strong className="text-[#0E1525] dark:text-[#F6F8FC]">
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
        <div className="rounded-[26px] ios-glass p-5 flex flex-col gap-4">
          <div>
            <h3 className="text-base font-bold text-[#0E1525] dark:text-[#F6F8FC]">
              {lang === 'te' ? 'ఖాతా సెట్టింగులు' : 'Account Settings'}
            </h3>
            <p className="text-xs text-[#465066] dark:text-[#B4BDD0] mt-1">
              {lang === 'te'
                ? 'లాగ్ అవుట్ చేస్తే మీ జాబితాలు తొలగించబడవు. ఖాతా తొలగింపు శాశ్వతమైనది.'
                : 'Logging out keeps your saved lists safe. Account deletion is permanent.'}
            </p>
          </div>

          <div className="rounded-[20px] bg-[#FF3B30]/10 border border-[#FF3B30]/28 p-4 flex flex-col gap-3">
            <div>
              <p className="text-sm font-bold text-[#B80F1E] dark:text-[#FF8A82]">
                {lang === 'te' ? 'ఖాతాను శాశ్వతంగా తొలగించు' : 'Delete Account Permanently'}
              </p>
              <p className="text-xs text-[#465066] dark:text-[#B4BDD0] mt-0.5">
                {lang === 'te'
                  ? 'ఇది మీ ప్రొఫైల్ మరియు సేవ్ చేసిన అన్ని జాబితాలను శాశ్వతంగా తొలగిస్తుంది.'
                  : 'This permanently erases your profile and all saved monthly lists.'}
              </p>
            </div>

            {!confirmDeleteOpen ? (
              <button
                type="button"
                onClick={() => setConfirmDeleteOpen(true)}
                className="min-h-[44px] px-4 rounded-full ios-btn-glass border border-[#FF3B30]/35 text-[#B80F1E] dark:text-[#FF8A82] text-xs font-bold inline-flex items-center gap-1.5 self-start"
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
                  className="flex-1 min-h-[44px] px-3.5 rounded-[14px] ios-glass-input text-xs text-[#0E1525] dark:text-[#F6F8FC]"
                />
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setConfirmDeleteOpen(false);
                      setDeletePassword('');
                    }}
                    className="min-h-[44px] px-4 rounded-full ios-btn-glass text-xs font-semibold text-[#0E1525] dark:text-[#F6F8FC]"
                  >
                    {lang === 'te' ? 'రద్దు' : 'Cancel'}
                  </button>
                  <button
                    type="submit"
                    disabled={busy}
                    className="min-h-[44px] px-4 rounded-full bg-[#FF3B30] hover:bg-[#D70015] text-white text-xs font-bold"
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
          className="fixed inset-0 z-50 bg-black/45 backdrop-blur-md flex items-center justify-center p-4"
        >
          <div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="logout-confirm-title"
            className="w-full max-w-sm animate-glass-sheet rounded-[28px] ios-glass-strong p-5 sm:p-6 flex flex-col gap-4"
          >
            <div className="flex items-center gap-3">
              <span className="w-11 h-11 rounded-[16px] bg-[#FF3B30]/14 text-[#B80F1E] dark:text-[#FF8A82] inline-flex items-center justify-center shrink-0">
                <LogOut className="w-5 h-5" />
              </span>
              <div>
                <h3
                  id="logout-confirm-title"
                  className="text-base font-bold text-[#0E1525] dark:text-[#F6F8FC]"
                >
                  {lang === 'te' ? 'లాగ్ అవుట్ నిర్ధారించండి' : 'Confirm Logout'}
                </h3>
                <p className="text-xs text-[#465066] dark:text-[#B4BDD0] mt-0.5">
                  {lang === 'te'
                    ? 'మీరు ఖచ్చితంగా లాగ్ అవుట్ చేయాలనుకుంటున్నారా?'
                    : 'Are you sure you want to logout?'}
                </p>
              </div>
            </div>

            {logoutError && (
              <div className="rounded-[14px] bg-[#FF3B30]/12 border border-[#FF3B30]/28 p-3 text-xs text-[#B80F1E] dark:text-[#FF6961]">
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
                className="min-h-[44px] px-4 rounded-full ios-btn-glass text-xs font-semibold text-[#0E1525] dark:text-[#F6F8FC] disabled:opacity-50"
              >
                {lang === 'te' ? 'రద్దు' : 'Cancel'}
              </button>
              <button
                type="button"
                disabled={logoutBusy}
                onClick={() => void handleConfirmLogout()}
                className="min-h-[44px] px-4 rounded-full bg-[#FF3B30] hover:bg-[#D70015] text-white text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-60"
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
