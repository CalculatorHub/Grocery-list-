import { FormEvent, useState } from 'react';
import {
  Bell,
  CheckCircle2,
  CloudUpload,
  KeyRound,
  LogOut,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import {
  deleteAccount,
  logoutAllDevices,
  logoutCurrentSession,
  requestForgotPasswordOtp,
  requestLoginOtp,
  requestRegisterOtp,
  resetPasswordWithOtp,
  updateUserSecuritySettings,
  verifyLoginOtp,
  verifyRegisterOtp,
} from '../services/apiClient';
import {
  dispatchAppNotification,
  getNotificationPermissionState,
  requestBrowserNotificationPermission,
} from '../services/pushNotifications';
import {
  CLIENT_APP_VERSION,
  NotificationPrefs,
  OtpChallengeResponse,
  SecurityUser,
  VersionCheckResult,
} from '../types/appSecurity';
import { LanguageCode } from '../types/grocery';
import { AdminReleasePanel } from './AdminReleasePanel';

interface SecurityAccountModalProps {
  isOpen: boolean;
  lang: LanguageCode;
  securityUser: SecurityUser | null;
  activeDevicesCount: number;
  notificationPrefs: NotificationPrefs;
  versionInfo: VersionCheckResult | null;
  onClose: () => void;
  onAuthSuccess: (user: SecurityUser) => void;
  onLoggedOut: () => void;
  onRefreshSession: () => Promise<void>;
  onUpdateLocalNotifyPrefs: (prefs: NotificationPrefs) => void;
  onSyncListToCloud: () => Promise<void>;
  onCheckUpdatesNow: () => Promise<void>;
  onNotify: (msg: string) => void;
}

type ModalSection = 'account' | 'notifications' | 'admin';
type AuthFlowMode = 'login' | 'register' | 'forgot';

export function SecurityAccountModal({
  isOpen,
  lang,
  securityUser,
  activeDevicesCount,
  notificationPrefs,
  versionInfo,
  onClose,
  onAuthSuccess,
  onLoggedOut,
  onRefreshSession,
  onUpdateLocalNotifyPrefs,
  onSyncListToCloud,
  onCheckUpdatesNow,
  onNotify,
}: SecurityAccountModalProps) {
  const [section, setSection] = useState<ModalSection>('account');
  const [authMode, setAuthMode] = useState<AuthFlowMode>('login');

  // Form states
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [channel, setChannel] = useState<'email' | 'phone'>('email');
  const [otpInput, setOtpInput] = useState('');
  const [challenge, setChallenge] = useState<OtpChallengeResponse | null>(null);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState('');

  // Account management states
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [deletePassword, setDeletePassword] = useState('');
  const [permissionState, setPermissionState] = useState<NotificationPermission | 'unsupported'>(() =>
    getNotificationPermissionState()
  );

  if (!isOpen) return null;

  const resetAuthForm = (mode: AuthFlowMode) => {
    setAuthMode(mode);
    setChallenge(null);
    setOtpInput('');
    setAuthError('');
  };

  const handleRequestOtp = async (e: FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setAuthBusy(true);
    try {
      if (authMode === 'register') {
        const res = await requestRegisterOtp({ name, email, phone, password, channel });
        setChallenge(res);
      } else if (authMode === 'login') {
        const res = await requestLoginOtp({ identifier, password });
        setChallenge(res);
      } else {
        const res = await requestForgotPasswordOtp(identifier);
        setChallenge(res);
      }
      onNotify(lang === 'te' ? 'OTP పంపబడింది!' : 'Verification OTP sent!');
    } catch (error) {
      setAuthError(error instanceof Error ? error.message : 'Unable to send OTP.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleVerifyOtp = async (e: FormEvent) => {
    e.preventDefault();
    if (!challenge) return;
    setAuthError('');
    setAuthBusy(true);
    try {
      if (authMode === 'register') {
        const res = await verifyRegisterOtp({ challengeId: challenge.challengeId, otp: otpInput });
        onAuthSuccess(res.user);
        setChallenge(null);
        setPassword('');
        setOtpInput('');
        onNotify(lang === 'te' ? 'ఖాతా సురక్షితంగా సృష్టించబడింది!' : 'Account verified and created!');
      } else if (authMode === 'login') {
        const res = await verifyLoginOtp({ challengeId: challenge.challengeId, otp: otpInput });
        onAuthSuccess(res.user);
        setChallenge(null);
        setPassword('');
        setOtpInput('');
        onNotify(lang === 'te' ? 'సురక్షిత లాగిన్ పూర్తయింది!' : 'Logged in securely!');
      } else {
        const res = await resetPasswordWithOtp({
          challengeId: challenge.challengeId,
          otp: otpInput,
          newPassword,
        });
        onNotify(res.message || 'Password reset! Please log in.');
        resetAuthForm('login');
        setNewPassword('');
      }
    } catch (error) {
      setAuthError(error instanceof Error ? error.message : 'OTP verification failed.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleTimeoutChange = async (mins: number) => {
    try {
      const res = await updateUserSecuritySettings({ inactivityTimeoutMinutes: mins });
      onAuthSuccess(res.user);
      onNotify(`Auto-logout timeout set to ${mins} minutes.`);
    } catch (error) {
      onNotify(error instanceof Error ? error.message : 'Unable to update timeout.');
    }
  };

  const handleToggleNotificationPref = async (key: keyof NotificationPrefs, val: boolean) => {
    const next = { ...notificationPrefs, [key]: val };
    onUpdateLocalNotifyPrefs(next);
    if (securityUser) {
      try {
        const res = await updateUserSecuritySettings({ notificationPrefs: next });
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
        'Mana Grocery Notifications Active',
        'You will be notified about app updates, security patches, and announcements.'
      );
      onNotify('Push notifications enabled!');
    } else if (perm === 'denied') {
      onNotify('Notifications are blocked in browser settings.');
    } else {
      onNotify('Notifications are not supported in this browser context.');
    }
  };

  const handleDeleteAccountSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setAuthBusy(true);
    try {
      await deleteAccount(deletePassword);
      setConfirmDeleteOpen(false);
      setDeletePassword('');
      onLoggedOut();
      onNotify('Your account and server grocery data were permanently deleted.');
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
        aria-labelledby="security-modal-title"
        className="w-full sm:max-w-lg max-h-[92vh] overflow-y-auto bg-white dark:bg-[#101c16] rounded-t-3xl sm:rounded-2xl border border-[#dce5dd] dark:border-[#23352a] p-5 sm:p-6 flex flex-col gap-5 shadow-2xl"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="w-10 h-10 rounded-xl bg-[#dcfce7] dark:bg-[#193827] text-[#146c43] dark:text-[#44c783] inline-flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5" aria-hidden="true" />
            </span>
            <div>
              <h2
                id="security-modal-title"
                className="text-lg font-bold text-[#142018] dark:text-[#e7efe9]"
              >
                {lang === 'te' ? 'భద్రత, అప్‌డేట్లు & ఖాతా' : 'Security, Updates & Account'}
              </h2>
              <p className="text-xs text-[#526658] dark:text-[#96ab9c] font-mono">
                Mana Grocery v{CLIENT_APP_VERSION}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="min-w-[40px] min-h-[40px] rounded-xl flex items-center justify-center text-[#526658] hover:bg-[#f2f6f3] dark:hover:bg-[#1a2b22]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Section Tabs */}
        <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-[#f4f7f4] dark:bg-[#16241c] border border-[#dce5dd] dark:border-[#24372c]">
          {(
            [
              { id: 'account', en: 'Security Auth', te: 'భద్రతా ఖాతా' },
              { id: 'notifications', en: 'Updates & Push', te: 'అప్‌డేట్లు' },
              { id: 'admin', en: 'Admin Releases', te: 'అడ్మిన్' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setSection(t.id)}
              className={`min-h-[38px] px-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                section === t.id
                  ? 'bg-white dark:bg-[#24392c] text-[#146c43] dark:text-[#44c783] shadow-xs'
                  : 'text-[#4b5e51] dark:text-[#96ab9c]'
              }`}
            >
              {lang === 'te' ? t.te : t.en}
            </button>
          ))}
        </div>

        {/* ===================================================== */}
        {/* SECTION 1: SECURE ACCOUNT, OTP, SESSION & DELETION    */}
        {/* ===================================================== */}
        {section === 'account' && (
          <div className="flex flex-col gap-4">
            {!securityUser ? (
              <>
                <div className="flex gap-2 text-xs font-semibold">
                  {(
                    [
                      { id: 'login', label: lang === 'te' ? 'లాగిన్ (OTP)' : 'Login + OTP' },
                      { id: 'register', label: lang === 'te' ? 'నమోదు (Register)' : 'Register + OTP' },
                      { id: 'forgot', label: lang === 'te' ? 'పాస్‌వర్డ్ రీసెట్' : 'Forgot Password' },
                    ] as const
                  ).map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => resetAuthForm(m.id)}
                      className={`flex-1 min-h-[38px] rounded-xl border transition-colors ${
                        authMode === m.id
                          ? 'bg-[#dcfce7] text-[#146c43] border-[#bbf7d0] dark:bg-[#193827] dark:text-[#44c783] dark:border-[#2a593f]'
                          : 'bg-[#f8faf8] dark:bg-[#14221a] border-[#dce5dd] dark:border-[#24372c] text-[#526658] dark:text-[#96ab9c]'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>

                {!challenge ? (
                  <form onSubmit={(e) => void handleRequestOtp(e)} className="flex flex-col gap-3">
                    {authMode === 'register' ? (
                      <>
                        <label className="flex flex-col gap-1 text-xs font-semibold text-[#425749] dark:text-[#b2c7b9]">
                          <span>Full Name</span>
                          <input
                            type="text"
                            required
                            value={name}
                            onChange={(e) => setName(e.target.value)}
                            placeholder="Ramesh Kumar"
                            className="min-h-[42px] rounded-xl bg-[#f4f7f4] dark:bg-[#1a2a21] border border-[#d6e0d8] dark:border-[#2a4033] px-3 text-sm text-[#142018] dark:text-[#e7efe9]"
                          />
                        </label>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <label className="flex flex-col gap-1 text-xs font-semibold text-[#425749] dark:text-[#b2c7b9]">
                            <span>Email Address</span>
                            <input
                              type="email"
                              value={email}
                              onChange={(e) => setEmail(e.target.value)}
                              placeholder="name@example.com"
                              className="min-h-[42px] rounded-xl bg-[#f4f7f4] dark:bg-[#1a2a21] border border-[#d6e0d8] dark:border-[#2a4033] px-3 text-sm text-[#142018] dark:text-[#e7efe9]"
                            />
                          </label>
                          <label className="flex flex-col gap-1 text-xs font-semibold text-[#425749] dark:text-[#b2c7b9]">
                            <span>Mobile Number</span>
                            <input
                              type="tel"
                              value={phone}
                              onChange={(e) => setPhone(e.target.value)}
                              placeholder="9876543210 or +91..."
                              className="min-h-[42px] rounded-xl bg-[#f4f7f4] dark:bg-[#1a2a21] border border-[#d6e0d8] dark:border-[#2a4033] px-3 text-sm text-[#142018] dark:text-[#e7efe9]"
                            />
                          </label>
                        </div>
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="font-semibold text-[#425749] dark:text-[#b2c7b9]">
                            Verify OTP via:
                          </span>
                          <div className="flex gap-2">
                            <button
                              type="button"
                              onClick={() => setChannel('email')}
                              className={`px-3 py-1.5 rounded-lg font-semibold ${
                                channel === 'email'
                                  ? 'bg-[#146c43] text-white'
                                  : 'bg-[#f4f7f4] dark:bg-[#1a2a21] text-[#526658]'
                              }`}
                            >
                              Email OTP
                            </button>
                            <button
                              type="button"
                              onClick={() => setChannel('phone')}
                              className={`px-3 py-1.5 rounded-lg font-semibold ${
                                channel === 'phone'
                                  ? 'bg-[#146c43] text-white'
                                  : 'bg-[#f4f7f4] dark:bg-[#1a2a21] text-[#526658]'
                              }`}
                            >
                              Mobile SMS OTP
                            </button>
                          </div>
                        </div>
                        <label className="flex flex-col gap-1 text-xs font-semibold text-[#425749] dark:text-[#b2c7b9]">
                          <span>Password (min 8 chars, letters + numbers)</span>
                          <input
                            type="password"
                            required
                            minLength={8}
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            placeholder="Create strong password"
                            className="min-h-[42px] rounded-xl bg-[#f4f7f4] dark:bg-[#1a2a21] border border-[#d6e0d8] dark:border-[#2a4033] px-3 text-sm text-[#142018] dark:text-[#e7efe9]"
                          />
                        </label>
                      </>
                    ) : (
                      <>
                        <label className="flex flex-col gap-1 text-xs font-semibold text-[#425749] dark:text-[#b2c7b9]">
                          <span>Email or Mobile Number</span>
                          <input
                            type="text"
                            required
                            value={identifier}
                            onChange={(e) => setIdentifier(e.target.value)}
                            placeholder="name@example.com or 9876543210"
                            className="min-h-[42px] rounded-xl bg-[#f4f7f4] dark:bg-[#1a2a21] border border-[#d6e0d8] dark:border-[#2a4033] px-3 text-sm text-[#142018] dark:text-[#e7efe9]"
                          />
                        </label>
                        {authMode === 'login' && (
                          <label className="flex flex-col gap-1 text-xs font-semibold text-[#425749] dark:text-[#b2c7b9]">
                            <span>Password</span>
                            <input
                              type="password"
                              required
                              value={password}
                              onChange={(e) => setPassword(e.target.value)}
                              placeholder="Enter your password"
                              className="min-h-[42px] rounded-xl bg-[#f4f7f4] dark:bg-[#1a2a21] border border-[#d6e0d8] dark:border-[#2a4033] px-3 text-sm text-[#142018] dark:text-[#e7efe9]"
                            />
                          </label>
                        )}
                      </>
                    )}

                    {authError && (
                      <p className="text-xs font-semibold text-[#b42318] dark:text-[#fca5a5]">
                        {authError}
                      </p>
                    )}

                    <button
                      type="submit"
                      disabled={authBusy}
                      className="min-h-[46px] px-4 rounded-xl bg-[#146c43] text-white dark:bg-[#2ea066] dark:text-[#07160e] text-sm font-bold hover:opacity-95 disabled:opacity-60"
                    >
                      {authBusy ? 'Sending OTP...' : 'Send 6-Digit Verification OTP'}
                    </button>
                  </form>
                ) : (
                  <form onSubmit={(e) => void handleVerifyOtp(e)} className="flex flex-col gap-3">
                    <div className="rounded-xl bg-[#ecfdf3] dark:bg-[#14281d] border border-[#b9d9c6] dark:border-[#2a593f] p-3.5 text-xs text-[#146c43] dark:text-[#44c783]">
                      <p className="font-semibold">
                        OTP sent via {challenge.channel.toUpperCase()} to{' '}
                        <span className="font-mono">{challenge.destination}</span>
                      </p>
                      {challenge.previewOtpHint && (
                        <p className="mt-1 font-mono font-bold text-[#142018] dark:text-[#e7efe9]">
                          Preview Verification Code (configure SMTP/SMS webhook in .env for live delivery):{' '}
                          <span className="px-2 py-0.5 rounded bg-white dark:bg-[#101c16] border border-[#b9d9c6]">
                            {challenge.previewOtpHint}
                          </span>
                        </p>
                      )}
                    </div>

                    <label className="flex flex-col gap-1 text-xs font-semibold text-[#425749] dark:text-[#b2c7b9]">
                      <span>Enter 6-Digit OTP</span>
                      <input
                        type="text"
                        inputMode="numeric"
                        pattern="\d{6}"
                        maxLength={6}
                        required
                        value={otpInput}
                        onChange={(e) => setOtpInput(e.target.value.replace(/\D/g, '').slice(0, 6))}
                        placeholder="123456"
                        className="min-h-[44px] rounded-xl bg-[#f4f7f4] dark:bg-[#1a2a21] border border-[#d6e0d8] dark:border-[#2a4033] px-3.5 font-mono text-base tracking-[0.3em] text-center text-[#142018] dark:text-[#e7efe9]"
                      />
                    </label>

                    {authMode === 'forgot' && (
                      <label className="flex flex-col gap-1 text-xs font-semibold text-[#425749] dark:text-[#b2c7b9]">
                        <span>New Password (min 8 chars, letters + numbers)</span>
                        <input
                          type="password"
                          required
                          minLength={8}
                          value={newPassword}
                          onChange={(e) => setNewPassword(e.target.value)}
                          placeholder="Enter new password"
                          className="min-h-[42px] rounded-xl bg-[#f4f7f4] dark:bg-[#1a2a21] border border-[#d6e0d8] dark:border-[#2a4033] px-3 text-sm text-[#142018] dark:text-[#e7efe9]"
                        />
                      </label>
                    )}

                    {authError && (
                      <p className="text-xs font-semibold text-[#b42318] dark:text-[#fca5a5]">
                        {authError}
                      </p>
                    )}

                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => setChallenge(null)}
                        className="min-h-[44px] px-4 rounded-xl border border-[#dce5dd] dark:border-[#24372c] text-xs font-semibold text-[#526658] dark:text-[#96ab9c]"
                      >
                        Back
                      </button>
                      <button
                        type="submit"
                        disabled={authBusy || otpInput.length !== 6}
                        className="flex-1 min-h-[44px] px-4 rounded-xl bg-[#146c43] text-white dark:bg-[#2ea066] dark:text-[#07160e] text-sm font-bold disabled:opacity-50"
                      >
                        {authBusy
                          ? 'Verifying...'
                          : authMode === 'forgot'
                          ? 'Reset Password'
                          : 'Verify OTP & Continue'}
                      </button>
                    </div>
                  </form>
                )}

                <p className="text-[11px] text-[#526658] dark:text-[#96ab9c] leading-relaxed border-t border-[#e5ebe6] dark:border-[#203027] pt-3">
                  Passwords are hashed with per-user salted <code className="font-mono">scrypt</code> on
                  the backend. No passwords, OTPs, or session tokens are stored in browser{' '}
                  <code className="font-mono">localStorage</code>.
                </p>
              </>
            ) : (
              /* SIGNED-IN ACCOUNT SECURITY CONTROLS */
              <div className="flex flex-col gap-4">
                <div className="rounded-2xl bg-[#f4fbf6] dark:bg-[#13251b] border border-[#cde6d5] dark:border-[#244432] p-4 flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <UserCheck className="w-4 h-4 text-[#146c43] dark:text-[#44c783]" />
                      <strong className="text-sm font-bold text-[#142018] dark:text-[#e7efe9] truncate">
                        {securityUser.name}
                      </strong>
                      {securityUser.role === 'admin' && (
                        <span className="px-2 py-0.5 rounded-md bg-[#146c43] text-white text-[10px] font-bold">
                          ADMIN
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-[#526658] dark:text-[#96ab9c] mt-1 font-mono truncate">
                      {securityUser.email || securityUser.phone}
                    </p>
                    <p className="text-[11px] text-[#146c43] dark:text-[#44c783] mt-0.5">
                      Verified Session · Active Devices: {activeDevicesCount}
                    </p>
                  </div>
                </div>

                {/* Protected Cloud Grocery List Sync */}
                <button
                  type="button"
                  onClick={() => void onSyncListToCloud()}
                  className="min-h-[44px] px-4 rounded-xl bg-[#e8f6ee] dark:bg-[#183324] border border-[#b9d9c6] dark:border-[#2a593f] text-[#146c43] dark:text-[#44c783] text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2"
                >
                  <CloudUpload className="w-4 h-4" aria-hidden="true" />
                  <span>
                    {lang === 'te'
                      ? 'ప్రస్తుత నెల జాబితాను సురక్షిత ఖాతాలో సేవ్ చేయండి'
                      : 'Backup & Sync Current Month to Account'}
                  </span>
                </button>

                {/* Auto-Logout Inactivity Timer */}
                <label className="flex items-center justify-between gap-3 rounded-xl bg-[#f8faf8] dark:bg-[#15241c] border border-[#dce5dd] dark:border-[#24372c] px-3.5 py-2.5 text-xs font-semibold text-[#142018] dark:text-[#e7efe9]">
                  <span>Auto-Logout Inactivity Timer:</span>
                  <select
                    value={securityUser.inactivityTimeoutMinutes}
                    onChange={(e) => void handleTimeoutChange(Number(e.target.value))}
                    className="min-h-[36px] rounded-lg bg-white dark:bg-[#101c16] border border-[#d6e0d8] dark:border-[#2a4033] px-2.5 font-mono text-xs"
                  >
                    <option value={5}>5 Minutes</option>
                    <option value={15}>15 Minutes</option>
                    <option value={30}>30 Minutes</option>
                    <option value={60}>60 Minutes</option>
                  </select>
                </label>

                {/* Logout & Logout All Devices */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      void logoutCurrentSession().then(() => {
                        onLoggedOut();
                        onNotify('Logged out of this device.');
                      });
                    }}
                    className="min-h-[42px] px-3.5 rounded-xl border border-[#dce5dd] dark:border-[#24372c] text-xs font-semibold text-[#142018] dark:text-[#e7efe9] inline-flex items-center justify-center gap-1.5 hover:bg-[#f4f7f4]"
                  >
                    <LogOut className="w-4 h-4" aria-hidden="true" />
                    <span>Logout This Device</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      void logoutAllDevices().then(() => {
                        onLoggedOut();
                        onNotify('Logged out from all devices.');
                      });
                    }}
                    className="min-h-[42px] px-3.5 rounded-xl bg-[#142018] text-white dark:bg-[#24392c] text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                  >
                    <KeyRound className="w-4 h-4" aria-hidden="true" />
                    <span>Logout All Devices</span>
                  </button>
                </div>

                {/* Account Deletion */}
                {!confirmDeleteOpen ? (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteOpen(true)}
                    className="min-h-[40px] px-3 rounded-xl text-xs font-semibold text-[#b42318] dark:text-[#fca5a5] hover:bg-[#fef2f2] dark:hover:bg-[#2b1414] inline-flex items-center justify-center gap-1.5"
                  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Delete Account & Server Data</span>
                  </button>
                ) : (
                  <form
                    onSubmit={(e) => void handleDeleteAccountSubmit(e)}
                    className="rounded-xl bg-[#fef2f2] dark:bg-[#2a1414] border border-[#fecaca] dark:border-[#5b2121] p-3.5 flex flex-col gap-2.5"
                  >
                    <p className="text-xs font-semibold text-[#991b1b] dark:text-[#fca5a5]">
                      Confirm your password to permanently delete your account and cloud-saved lists.
                      (Your local device lists stay untouched.)
                    </p>
                    <input
                      type="password"
                      required
                      value={deletePassword}
                      onChange={(e) => setDeletePassword(e.target.value)}
                      placeholder="Enter current password"
                      className="min-h-[38px] rounded-lg bg-white dark:bg-[#101c16] border border-[#fecaca] px-3 text-xs"
                    />
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setConfirmDeleteOpen(false);
                          setDeletePassword('');
                        }}
                        className="min-h-[36px] px-3 rounded-lg bg-white text-xs font-semibold text-[#425749]"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={authBusy}
                        className="flex-1 min-h-[36px] px-3 rounded-lg bg-[#b91c1c] text-white text-xs font-bold"
                      >
                        {authBusy ? 'Deleting...' : 'Permanently Delete'}
                      </button>
                    </div>
                  </form>
                )}
              </div>
            )}
          </div>
        )}

        {/* ===================================================== */}
        {/* SECTION 2: VERSION CHECKS & PUSH NOTIFICATION SETTINGS */}
        {/* ===================================================== */}
        {section === 'notifications' && (
          <div className="flex flex-col gap-4">
            {/* Version Check Card */}
            <div className="rounded-2xl bg-[#f5faf6] dark:bg-[#14231b] border border-[#cde6d5] dark:border-[#244432] p-4 flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="text-xs text-[#526658] dark:text-[#96ab9c]">Installed Version</p>
                  <p className="text-base font-mono font-bold text-[#142018] dark:text-[#e7efe9]">
                    v{CLIENT_APP_VERSION}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-xs text-[#526658] dark:text-[#96ab9c]">Latest Server Version</p>
                  <p className="text-base font-mono font-bold text-[#146c43] dark:text-[#44c783]">
                    v{versionInfo?.latestVersion || CLIENT_APP_VERSION}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => void onCheckUpdatesNow()}
                className="min-h-[42px] px-4 rounded-xl bg-[#146c43] text-white dark:bg-[#2ea066] dark:text-[#07160e] text-xs font-semibold inline-flex items-center justify-center gap-2"
              >
                <RefreshCw className="w-4 h-4" aria-hidden="true" />
                <span>Check for App Updates</span>
              </button>
            </div>

            {/* Push Notification Permission & Toggles */}
            <div className="rounded-2xl border border-[#dce5dd] dark:border-[#24372c] p-4 flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Bell className="w-4 h-4 text-[#146c43] dark:text-[#44c783]" aria-hidden="true" />
                  <h3 className="text-sm font-bold text-[#142018] dark:text-[#e7efe9]">
                    Notification Preferences
                  </h3>
                </div>
                <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-[#f4f7f4] dark:bg-[#1a2a21] text-[#526658] dark:text-[#96ab9c]">
                  {permissionState}
                </span>
              </div>

              {permissionState !== 'granted' ? (
                <button
                  type="button"
                  onClick={() => void handleEnablePush()}
                  className="min-h-[42px] px-4 rounded-xl bg-[#e8f6ee] dark:bg-[#183324] border border-[#b9d9c6] dark:border-[#2a593f] text-[#146c43] dark:text-[#44c783] text-xs font-bold inline-flex items-center justify-center gap-2"
                >
                  <Smartphone className="w-4 h-4" aria-hidden="true" />
                  <span>Enable Browser / Device Notifications</span>
                </button>
              ) : (
                <div className="flex items-center gap-2 text-xs font-semibold text-[#146c43] dark:text-[#44c783]">
                  <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                  <span>Push notifications authorized on this device</span>
                </div>
              )}

              <label className="flex items-center justify-between text-xs font-medium text-[#142018] dark:text-[#e7efe9] py-1">
                <span>New Application Version Alerts</span>
                <input
                  type="checkbox"
                  checked={notificationPrefs.updates}
                  onChange={(e) => void handleToggleNotificationPref('updates', e.target.checked)}
                  className="w-4 h-4 accent-[#146c43]"
                />
              </label>

              <label className="flex items-center justify-between text-xs font-medium text-[#142018] dark:text-[#e7efe9] py-1">
                <span>Important Announcements</span>
                <input
                  type="checkbox"
                  checked={notificationPrefs.announcements}
                  onChange={(e) =>
                    void handleToggleNotificationPref('announcements', e.target.checked)
                  }
                  className="w-4 h-4 accent-[#146c43]"
                />
              </label>

              <div className="flex items-center justify-between text-xs font-medium text-[#526658] dark:text-[#96ab9c] py-1">
                <span>Mandatory Security Updates</span>
                <span className="font-mono text-[11px] font-bold text-[#146c43] dark:text-[#44c783]">
                  ALWAYS ON
                </span>
              </div>
            </div>

            {/* Recent Release & Announcement Feed */}
            {versionInfo?.notificationsFeed && versionInfo.notificationsFeed.length > 0 && (
              <div className="flex flex-col gap-2">
                <p className="text-xs font-bold text-[#526658] dark:text-[#96ab9c]">
                  Recent Updates & Announcements
                </p>
                {versionInfo.notificationsFeed.slice(0, 4).map((ev) => (
                  <div
                    key={ev.id}
                    className="rounded-xl bg-[#f8faf8] dark:bg-[#15241c] border border-[#dce5dd] dark:border-[#24372c] p-3 text-xs"
                  >
                    <p className="font-bold text-[#142018] dark:text-[#e7efe9]">{ev.title}</p>
                    <p className="text-[#526658] dark:text-[#96ab9c] mt-0.5">{ev.body}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ===================================================== */}
        {/* SECTION 3: ADMIN VERSION MANAGEMENT DASHBOARD         */}
        {/* ===================================================== */}
        {section === 'admin' && (
          <AdminReleasePanel
            lang={lang}
            isLoggedIn={Boolean(securityUser)}
            isAdminUser={securityUser?.role === 'admin'}
            onAdminElevated={onRefreshSession}
            onReleasePublished={onCheckUpdatesNow}
            onNotify={onNotify}
          />
        )}
      </div>
    </div>
  );
}
