import { FormEvent, useState } from 'react';
import { signInWithPopup } from 'firebase/auth';
import {
  Bell,
  CheckCircle2,
  CloudUpload,
  LogOut,
  RefreshCw,
  Smartphone,
  Trash2,
  User,
  UserCheck,
  X,
} from 'lucide-react';
import { auth, googleProvider } from '../firebase';
import {
  deleteAccount,
  googleSignInUser,
  logoutAllDevices,
  logoutCurrentSession,
  quickSignInUser,
  updateUserNotificationPrefs,
} from '../services/apiClient';
import {
  dispatchAppNotification,
  getNotificationPermissionState,
  requestBrowserNotificationPermission,
} from '../services/pushNotifications';
import {
  CLIENT_APP_VERSION,
  NotificationPrefs,
  SimpleAccountUser,
  VersionCheckResult,
} from '../types/appSecurity';
import { LanguageCode } from '../types/grocery';

interface UserAccountModalProps {
  isOpen: boolean;
  lang: LanguageCode;
  accountUser: SimpleAccountUser | null;
  notificationPrefs: NotificationPrefs;
  versionInfo: VersionCheckResult | null;
  onClose: () => void;
  onAuthSuccess: (user: SimpleAccountUser) => void;
  onLoggedOut: () => void;
  onUpdateLocalNotifyPrefs: (prefs: NotificationPrefs) => void;
  onSyncListToCloud: () => Promise<void>;
  onCheckUpdatesNow: () => Promise<void>;
  onNotify: (msg: string) => void;
}

export function UserAccountModal({
  isOpen,
  lang,
  accountUser,
  notificationPrefs,
  versionInfo,
  onClose,
  onAuthSuccess,
  onLoggedOut,
  onUpdateLocalNotifyPrefs,
  onSyncListToCloud,
  onCheckUpdatesNow,
  onNotify,
}: UserAccountModalProps) {
  const [name, setName] = useState('');
  const [identifier, setIdentifier] = useState('');
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState('');
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [permissionState, setPermissionState] = useState<NotificationPermission | 'unsupported'>(() =>
    getNotificationPermissionState()
  );

  if (!isOpen) return null;

  const handleQuickLogin = async (e: FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setAuthBusy(true);
    try {
      const res = await quickSignInUser({ name, identifier });
      onAuthSuccess(res.user);
      setName('');
      setIdentifier('');
      onNotify(
        lang === 'te' ? `స్వాగతం, ${res.user.name}!` : `Welcome, ${res.user.name}!`
      );
    } catch (error) {
      setAuthError(error instanceof Error ? error.message : 'Unable to sign in.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setAuthError('');
    setAuthBusy(true);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      const idToken = await cred.user.getIdToken();
      const res = await googleSignInUser(idToken);
      onAuthSuccess(res.user);
      onNotify(
        lang === 'te' ? `స్వాగతం, ${res.user.name}!` : `Signed in as ${res.user.name}!`
      );
    } catch (error) {
      setAuthError(
        error instanceof Error ? error.message : 'Google sign-in failed or cancelled.'
      );
    } finally {
      setAuthBusy(false);
    }
  };

  const handleToggleNotificationPref = async (key: keyof NotificationPrefs, val: boolean) => {
    const next = { ...notificationPrefs, [key]: val };
    onUpdateLocalNotifyPrefs(next);
    if (accountUser) {
      try {
        const res = await updateUserNotificationPrefs(next);
        onAuthSuccess(res.user);
      } catch {
        // local preference already saved
      }
    }
  };

  const handleEnablePush = async () => {
    const perm = await requestBrowserNotificationPermission();
    setPermissionState(perm);
    if (perm === 'granted') {
      await handleToggleNotificationPref('pushEnabled', true);
      await dispatchAppNotification(
        'Mana Grocery Updates Enabled',
        'You will be notified whenever a new app update or announcement is published.'
      );
      onNotify('Notifications enabled!');
    } else if (perm === 'denied') {
      onNotify('Notifications are blocked in your browser settings.');
    } else {
      onNotify('Notifications are unavailable in this browser view.');
    }
  };

  const handleDeleteConfirmed = async () => {
    setAuthBusy(true);
    try {
      await deleteAccount();
      setConfirmDeleteOpen(false);
      onLoggedOut();
      onNotify(
        lang === 'te'
          ? 'మీ ఖాతా తొలగించబడింది.'
          : 'Your account and cloud-saved lists were deleted.'
      );
    } catch (error) {
      onNotify(error instanceof Error ? error.message : 'Unable to delete account.');
    } finally {
      setAuthBusy(false);
    }
  };

  return (
    <div
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="no-print fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="user-account-title"
        className="w-full sm:max-w-md max-h-[90vh] overflow-y-auto bg-white dark:bg-[#101c16] rounded-t-3xl sm:rounded-2xl border border-[#dce5dd] dark:border-[#23352a] p-5 sm:p-6 flex flex-col gap-5 shadow-2xl"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="w-10 h-10 rounded-xl bg-[#dcfce7] dark:bg-[#193827] text-[#146c43] dark:text-[#44c783] inline-flex items-center justify-center shrink-0">
              {accountUser ? (
                <UserCheck className="w-5 h-5" aria-hidden="true" />
              ) : (
                <User className="w-5 h-5" aria-hidden="true" />
              )}
            </span>
            <div>
              <h2
                id="user-account-title"
                className="text-lg font-bold text-[#142018] dark:text-[#e7efe9]"
              >
                {lang === 'te' ? 'నా ఖాతా & యాప్ అప్‌డేట్లు' : 'My Account & App Updates'}
              </h2>
              <p className="text-xs text-[#526658] dark:text-[#96ab9c]">
                {lang === 'te'
                  ? 'మీ నెలవారీ జాబితాను సేవ్ చేసి సింక్ చేయండి'
                  : 'Save and sync your monthly grocery lists'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="min-w-[40px] min-h-[40px] rounded-xl flex items-center justify-center text-[#526658] hover:bg-[#f2f6f3] dark:hover:bg-[#1a2b22]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Simple Passwordless Login OR Signed-in Profile */}
        {!accountUser ? (
          <div className="flex flex-col gap-3.5">
            <button
              type="button"
              disabled={authBusy}
              onClick={() => void handleGoogleSignIn()}
              className="min-h-[44px] w-full rounded-xl bg-white dark:bg-[#16241c] border border-[#dce5dd] dark:border-[#2a4033] text-sm font-semibold text-[#142018] dark:text-[#e7efe9] inline-flex items-center justify-center gap-2 hover:bg-[#f4f8f5] dark:hover:bg-[#1c2e24] transition-colors disabled:opacity-60"
            >
              <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#4285F4"
                  d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                />
                <path
                  fill="#34A853"
                  d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                />
                <path
                  fill="#EA4335"
                  d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                />
              </svg>
              <span>{lang === 'te' ? 'Google తో కొనసాగండి' : 'Continue with Google'}</span>
            </button>

            <div className="flex items-center gap-2 text-xs text-[#526658] dark:text-[#96ab9c]">
              <span className="flex-1 h-px bg-[#e5ebe6] dark:bg-[#23352a]" />
              <span>{lang === 'te' ? 'లేదా' : 'or quick sign-in'}</span>
              <span className="flex-1 h-px bg-[#e5ebe6] dark:bg-[#23352a]" />
            </div>

            <form onSubmit={(e) => void handleQuickLogin(e)} className="flex flex-col gap-3">
              <label className="flex flex-col gap-1 text-xs font-semibold text-[#425749] dark:text-[#b2c7b9]">
                <span>{lang === 'te' ? 'మీ పేరు' : 'Your Name'}</span>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={lang === 'te' ? 'ఉదా: రమేష్' : 'e.g. Ramesh Kumar'}
                  className="min-h-[42px] rounded-xl bg-[#f4f7f4] dark:bg-[#1a2a21] border border-[#d6e0d8] dark:border-[#2a4033] px-3 text-sm text-[#142018] dark:text-[#e7efe9]"
                />
              </label>

              <label className="flex flex-col gap-1 text-xs font-semibold text-[#425749] dark:text-[#b2c7b9]">
                <span>
                  {lang === 'te' ? 'మొబైల్ నంబర్ లేదా ఇమెయిల్' : 'Mobile Number or Email'}
                </span>
                <input
                  type="text"
                  required
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="9876543210 or name@example.com"
                  className="min-h-[42px] rounded-xl bg-[#f4f7f4] dark:bg-[#1a2a21] border border-[#d6e0d8] dark:border-[#2a4033] px-3 text-sm text-[#142018] dark:text-[#e7efe9]"
                />
              </label>

              {authError && (
                <p className="text-xs font-semibold text-[#b42318] dark:text-[#fca5a5]">
                  {authError}
                </p>
              )}

              <button
                type="submit"
                disabled={authBusy}
                className="min-h-[44px] px-4 rounded-xl bg-[#146c43] text-white dark:bg-[#2ea066] dark:text-[#07160e] text-sm font-bold hover:opacity-95 disabled:opacity-60"
              >
                {authBusy
                  ? lang === 'te'
                    ? 'ప్రవేశిస్తోంది...'
                    : 'Signing in...'
                  : lang === 'te'
                  ? 'సులభంగా కొనసాగండి'
                  : 'Continue'}
              </button>
            </form>
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            <div className="rounded-2xl bg-[#f4fbf6] dark:bg-[#13251b] border border-[#cde6d5] dark:border-[#244432] p-4 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm font-bold text-[#142018] dark:text-[#e7efe9] truncate">
                  {accountUser.name}
                </p>
                <p className="text-xs text-[#526658] dark:text-[#96ab9c] truncate">
                  {accountUser.email || accountUser.phone}
                </p>
              </div>
              <span className="text-xs font-semibold text-[#146c43] dark:text-[#44c783] shrink-0">
                {lang === 'te' ? 'సైన్ ఇన్ అయ్యారు' : 'Signed In'}
              </span>
            </div>

            <button
              type="button"
              onClick={() => void onSyncListToCloud()}
              className="min-h-[44px] px-4 rounded-xl bg-[#e8f6ee] dark:bg-[#183324] border border-[#b9d9c6] dark:border-[#2a593f] text-[#146c43] dark:text-[#44c783] text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2"
            >
              <CloudUpload className="w-4 h-4" aria-hidden="true" />
              <span>
                {lang === 'te'
                  ? 'ప్రస్తుత నెల జాబితాను క్లౌడ్‌లో సేవ్ చేయండి'
                  : 'Backup & Sync Current Month'}
              </span>
            </button>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  void logoutCurrentSession().then(() => {
                    onLoggedOut();
                    onNotify(lang === 'te' ? 'లాగ్ అవుట్ అయ్యారు' : 'Signed out');
                  });
                }}
                className="min-h-[40px] px-3 rounded-xl border border-[#dce5dd] dark:border-[#24372c] text-xs font-semibold text-[#142018] dark:text-[#e7efe9] inline-flex items-center justify-center gap-1.5"
              >
                <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{lang === 'te' ? 'లాగ్ అవుట్' : 'Sign Out'}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  void logoutAllDevices().then(() => {
                    onLoggedOut();
                    onNotify(
                      lang === 'te'
                        ? 'అన్ని పరికరాల నుండి లాగ్ అవుట్ అయ్యారు'
                        : 'Signed out from all devices'
                    );
                  });
                }}
                className="min-h-[40px] px-3 rounded-xl border border-[#dce5dd] dark:border-[#24372c] text-xs font-semibold text-[#142018] dark:text-[#e7efe9]"
              >
                {lang === 'te' ? 'అన్ని పరికరాల లాగ్ అవుట్' : 'Sign Out All Devices'}
              </button>
            </div>

            {!confirmDeleteOpen ? (
              <button
                type="button"
                onClick={() => setConfirmDeleteOpen(true)}
                className="min-h-[36px] text-xs font-semibold text-[#b42318] dark:text-[#fca5a5] inline-flex items-center justify-center gap-1.5 hover:underline"
              >
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{lang === 'te' ? 'ఖాతాను తొలగించండి' : 'Delete Account'}</span>
              </button>
            ) : (
              <div className="rounded-xl bg-[#fef2f2] dark:bg-[#2a1414] border border-[#fecaca] dark:border-[#5b2121] p-3 flex flex-col gap-2">
                <p className="text-xs font-semibold text-[#991b1b] dark:text-[#fca5a5]">
                  Delete your account and cloud-saved backup lists? Your local device lists stay safe.
                </p>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteOpen(false)}
                    className="min-h-[36px] px-3 rounded-lg bg-white text-xs font-semibold text-[#425749]"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={authBusy}
                    onClick={() => void handleDeleteConfirmed()}
                    className="flex-1 min-h-[36px] px-3 rounded-lg bg-[#b91c1c] text-white text-xs font-bold"
                  >
                    {authBusy ? 'Deleting...' : 'Confirm Delete'}
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* App Updates & Notifications */}
        <div className="border-t border-[#e5ebe6] dark:border-[#203027] pt-4 flex flex-col gap-3">
          <div className="flex items-center justify-between text-xs">
            <span className="text-[#526658] dark:text-[#96ab9c]">
              App Version: <strong className="font-mono">v{CLIENT_APP_VERSION}</strong>
            </span>
            <span className="text-[#146c43] dark:text-[#44c783] font-semibold">
              Latest: <span className="font-mono">v{versionInfo?.latestVersion || CLIENT_APP_VERSION}</span>
            </span>
          </div>

          <button
            type="button"
            onClick={() => void onCheckUpdatesNow()}
            className="min-h-[40px] px-3.5 rounded-xl bg-[#f4f7f4] dark:bg-[#16241c] border border-[#dce5dd] dark:border-[#24372c] text-xs font-semibold text-[#142018] dark:text-[#e7efe9] inline-flex items-center justify-center gap-2"
          >
            <RefreshCw className="w-3.5 h-3.5 text-[#146c43] dark:text-[#44c783]" aria-hidden="true" />
            <span>{lang === 'te' ? 'అప్‌డేట్‌లను తనిఖీ చేయండి' : 'Check for App Updates'}</span>
          </button>

          <div className="rounded-xl border border-[#dce5dd] dark:border-[#24372c] p-3.5 flex flex-col gap-2.5">
            <div className="flex items-center justify-between text-xs font-bold text-[#142018] dark:text-[#e7efe9]">
              <span className="inline-flex items-center gap-1.5">
                <Bell className="w-3.5 h-3.5 text-[#146c43] dark:text-[#44c783]" />
                <span>Update Notifications</span>
              </span>
              {permissionState === 'granted' && (
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#146c43] dark:text-[#44c783]">
                  <CheckCircle2 className="w-3.5 h-3.5" /> Enabled
                </span>
              )}
            </div>

            {permissionState !== 'granted' && (
              <button
                type="button"
                onClick={() => void handleEnablePush()}
                className="min-h-[38px] px-3 rounded-lg bg-[#e8f6ee] dark:bg-[#183324] text-[#146c43] dark:text-[#44c783] text-xs font-semibold inline-flex items-center justify-center gap-1.5"
              >
                <Smartphone className="w-3.5 h-3.5" />
                <span>Enable Push Notifications</span>
              </button>
            )}

            <label className="flex items-center justify-between text-xs text-[#425749] dark:text-[#b2c7b9]">
              <span>New Version Alerts</span>
              <input
                type="checkbox"
                checked={notificationPrefs.updates}
                onChange={(e) => void handleToggleNotificationPref('updates', e.target.checked)}
                className="w-4 h-4 accent-[#146c43]"
              />
            </label>

            <label className="flex items-center justify-between text-xs text-[#425749] dark:text-[#b2c7b9]">
              <span>App Announcements</span>
              <input
                type="checkbox"
                checked={notificationPrefs.announcements}
                onChange={(e) =>
                  void handleToggleNotificationPref('announcements', e.target.checked)
                }
                className="w-4 h-4 accent-[#146c43]"
              />
            </label>
          </div>
        </div>
      </div>
    </div>
  );
}
