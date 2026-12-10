import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  Bell,
  CheckCircle2,
  ClipboardList,
  Delete,
  Download,
  Edit3,
  Eye,
  EyeOff,
  History,
  KeyRound,
  LayoutDashboard,
  Lock,
  LogOut,
  Mail,
  MonitorSmartphone,
  RefreshCw,
  Rocket,
  Search,
  Server,
  Settings,
  ShieldAlert,
  ShieldCheck,
  ShoppingBag,
  Smartphone,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
  UserX,
  X,
} from 'lucide-react';
import {
  adminConfirmPasswordReset,
  adminInitiateUserPasswordReset,
  adminLoginStep1,
  adminLogout,
  adminRequestPasswordReset,
  adminRequestPinRecovery,
  adminVerifyPin,
  broadcastAdminNotification,
  createAdminUser,
  deleteAdminNotification,
  deleteAdminUser,
  fetchAdminAuthStatus,
  fetchAdminDashboard,
  publishAdminRelease,
  revokeUserSessionsAdmin,
  rotateAdminVaultSecret,
  terminateSessionAdmin,
  updateAdminSystemSettings,
  updateAdminUser,
} from '../services/apiClient';
import {
  AdminAuthStatus,
  AdminDashboardData,
  AdminManagedUser,
  BroadcastNotificationType,
  CLIENT_ANDROID_APK_VERSION,
  CLIENT_APP_VERSION,
  CLIENT_BUILD_NUMBER,
  CLIENT_COMMIT,
  CLIENT_PREVIOUS_VERSION,
  ReleaseConfigPayload,
  SecurityIndicatorStatus,
  UserAccountStatus,
} from '../types/appSecurity';

type AdminSection =
  | 'overview'
  | 'users'
  | 'security'
  | 'versions'
  | 'notifications'
  | 'admin_mgmt'
  | 'audit'
  | 'settings';

function formatDateTime(iso: string | undefined): string {
  if (!iso) return 'Never';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString();
}

function SecurityBadge({ status, label }: { status: SecurityIndicatorStatus; label: string }) {
  const styles =
    status === 'secure'
      ? 'bg-[#dcfce7] text-[#087849] border-[#bbf7d0]'
      : status === 'warning'
      ? 'bg-[#fef3c7] text-[#92400e] border-[#fde68a]'
      : status === 'critical'
      ? 'bg-[#fee2e2] text-[#b91c1c] border-[#fecaca]'
      : 'bg-[#f1f5f9] text-[#475569] border-[#cbd5e1]';
  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-lg text-xs font-bold border ${styles}`}>
      {label}
    </span>
  );
}

interface AdminDashboardViewProps {
  onExitAdmin?: () => void;
}

export function AdminDashboardView({ onExitAdmin }: AdminDashboardViewProps = {}) {
  const [authStatus, setAuthStatus] = useState<AdminAuthStatus | null>(null);
  const [loadingAuth, setLoadingAuth] = useState(true);
  const [dashboard, setDashboard] = useState<AdminDashboardData | null>(null);
  const [loadingDash, setLoadingDash] = useState(false);
  const [section, setSection] = useState<AdminSection>('overview');

  // Two-step Admin Login state (Step 1: Email+Password -> Step 2: 6-digit PIN)
  const [adminGateStep, setAdminGateStep] = useState<'login' | 'pin' | 'forgot' | 'reset'>(() => {
    try {
      const p = new URLSearchParams(window.location.search);
      if (p.get('adminResetToken')) return 'reset';
    } catch {
      // ignore
    }
    return 'login';
  });
  const [adminResetToken, setAdminResetToken] = useState<string>(() => {
    try {
      return new URLSearchParams(window.location.search).get('adminResetToken') || '';
    } catch {
      return '';
    }
  });
  const [adminEmailInput, setAdminEmailInput] = useState('');
  const [adminPasswordInput, setAdminPasswordInput] = useState('');
  const [pwFieldUnlocked, setPwFieldUnlocked] = useState(false);
  const [adminPinInput, setAdminPinInput] = useState('');
  const [pinChallengeToken, setPinChallengeToken] = useState('');
  const [showAdminPw, setShowAdminPw] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authNotice, setAuthNotice] = useState<string | null>(null);
  const [forgotEmailInput, setForgotEmailInput] = useState('');
  const [resetNewPwInput, setResetNewPwInput] = useState('');
  const [resetConfirmPwInput, setResetConfirmPwInput] = useState('');
  const [actionBanner, setActionBanner] = useState<string | null>(null);
  const pinInputRef = useRef<HTMLInputElement | null>(null);

  // User Management filters & actions
  const [userSearch, setUserSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | UserAccountStatus>('all');
  const [deviceFilter, setDeviceFilter] = useState<'all' | 'Android' | 'iOS' | 'Desktop'>('all');
  const [updateFilter, setUpdateFilter] = useState<
    'all' | 'up_to_date' | 'update_available' | 'update_required'
  >('all');
  const [versionFilter, setVersionFilter] = useState<string>('all');
  const [regWindowFilter, setRegWindowFilter] = useState<'all' | '7d' | '30d'>('all');

  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
  const [showCreateUserModal, setShowCreateUserModal] = useState(false);
  const [newUserName, setNewUserName] = useState('');
  const [newUserEmail, setNewUserEmail] = useState('');
  const [newUserPassword, setNewUserPassword] = useState('');
  const [newUserStatus, setNewUserStatus] = useState<UserAccountStatus>('active');

  const [editUserName, setEditUserName] = useState('');
  const [editUserEmail, setEditUserEmail] = useState('');
  const [suspendReasonInput, setSuspendReasonInput] = useState('');
  const [confirmDeleteUserId, setConfirmDeleteUserId] = useState<string | null>(null);
  const [adminGeneratedResetLink, setAdminGeneratedResetLink] = useState<string | null>(null);

  // Release form state
  const [releaseForm, setReleaseForm] = useState<
    ReleaseConfigPayload & { publishNotification: boolean }
  >({
    currentVersion: CLIENT_APP_VERSION,
    androidApkVersion: CLIENT_ANDROID_APK_VERSION,
    minSupportedVersion: '2.0.0',
    isMandatory: false,
    mandatoryReason: '',
    releaseNotesEn: '',
    releaseNotesTe: '',
    announcementTitle: '',
    announcementBody: '',
    apkDownloadUrl: '',
    apkSha256: '',
    iosStoreUrl: '',
    publishNotification: true,
  });

  // Notification Composer state
  const [notifyType, setNotifyType] = useState<BroadcastNotificationType>('announcement');
  const [notifyTitle, setNotifyTitle] = useState('');
  const [notifyBody, setNotifyBody] = useState('');

  // Settings form state
  const [settingsForm, setSettingsForm] = useState({
    userSessionTimeoutMinutes: 60,
    adminSessionTimeoutMinutes: 15,
    rateLimitMaxPerWindow: 25,
    enforceHttpsInProd: true,
    enableUsageTelemetry: true,
    newMfaPasskey: '',
  });

  // Secret custom value
  const [secretInputId, setSecretInputId] = useState<string | null>(null);
  const [secretCustomValue, setSecretCustomValue] = useState('');

  const loadDashboardData = useCallback(async () => {
    setLoadingDash(true);
    try {
      const data = await fetchAdminDashboard();
      setDashboard(data);
      setReleaseForm((prev) => ({
        ...data.releaseConfig,
        publishNotification: prev.publishNotification,
      }));
      setSettingsForm((prev) => ({
        ...data.systemSettings,
        newMfaPasskey: prev.newMfaPasskey,
      }));
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Unable to load Admin Dashboard.');
    } finally {
      setLoadingDash(false);
    }
  }, []);

  const refreshStatus = useCallback(async () => {
    setLoadingAuth(true);
    try {
      const status = await fetchAdminAuthStatus();
      setAuthStatus(status);
      if (status.authenticated) {
        await loadDashboardData();
      }
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Unable to check admin session.');
    } finally {
      setLoadingAuth(false);
    }
  }, [loadDashboardData]);

  useEffect(() => {
    void refreshStatus();
  }, [refreshStatus]);

  const notifyAction = (msg: string) => {
    setActionBanner(msg);
    setTimeout(() => setActionBanner(null), 4000);
  };

  const handleAdminStep1Login = async (e: FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthNotice(null);
    setAuthBusy(true);
    try {
      const res = await adminLoginStep1({
        email: adminEmailInput.trim(),
        password: adminPasswordInput,
      });
      setAdminPasswordInput('');
      setAdminPinInput('');
      setPinChallengeToken(res.challengeToken);
      setAdminGateStep('pin');
      setTimeout(() => pinInputRef.current?.focus(), 60);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Administrator authentication failed.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleVerifyPin = async (e?: FormEvent) => {
    if (e) e.preventDefault();
    if (!adminPinInput || authBusy) return;
    setAuthError(null);
    setAuthNotice(null);
    setAuthBusy(true);
    try {
      await adminVerifyPin({
        pin: adminPinInput,
        challengeToken: pinChallengeToken,
      });
      setAdminPinInput('');
      setPinChallengeToken('');
      setAdminGateStep('login');
      await refreshStatus();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'PIN verification failed.';
      setAuthError(msg);
      setAdminPinInput('');
      if (msg.toLowerCase().includes('expired') || msg.toLowerCase().includes('locked')) {
        if (msg.toLowerCase().includes('expired')) {
          setPinChallengeToken('');
          setAdminGateStep('login');
        }
      }
    } finally {
      setAuthBusy(false);
    }
  };

  const handlePinRecovery = async () => {
    setAuthError(null);
    setAuthNotice(null);
    setAuthBusy(true);
    try {
      const res = await adminRequestPinRecovery(pinChallengeToken);
      setAuthNotice(res.message);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Unable to request PIN recovery.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleForgotPasswordSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthNotice(null);
    setAuthBusy(true);
    try {
      const res = await adminRequestPasswordReset(forgotEmailInput.trim());
      setAuthNotice(res.message);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Unable to process recovery request.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleConfirmAdminReset = async (e: FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthNotice(null);
    setAuthBusy(true);
    try {
      const res = await adminConfirmPasswordReset({
        token: adminResetToken,
        newPassword: resetNewPwInput,
        confirmPassword: resetConfirmPwInput,
      });
      setAdminResetToken('');
      setResetNewPwInput('');
      setResetConfirmPwInput('');
      window.history.replaceState({}, '', '/admin');
      setAdminGateStep('login');
      setAuthNotice(res.message);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Password reset failed.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleKeypadDigit = (digit: string) => {
    if (authBusy) return;
    setAuthError(null);
    setAdminPinInput((prev) => (prev.length >= 6 ? prev : `${prev}${digit}`));
  };

  const handleKeypadBackspace = () => {
    if (authBusy) return;
    setAdminPinInput((prev) => prev.slice(0, -1));
  };

  const handleKeypadClear = () => {
    if (authBusy) return;
    setAdminPinInput('');
  };

  const handleLogoutAdmin = async () => {
    await adminLogout();
    setDashboard(null);
    setAdminPinInput('');
    setAdminPasswordInput('');
    setPwFieldUnlocked(false);
    setPinChallengeToken('');
    setAdminGateStep('login');
    await refreshStatus();
  };

  const selectedUser: AdminManagedUser | null = useMemo(() => {
    if (!dashboard || !selectedUserId) return null;
    return dashboard.users.find((u) => u.id === selectedUserId) || null;
  }, [dashboard, selectedUserId]);

  useEffect(() => {
    if (selectedUser) {
      setEditUserName(selectedUser.name);
      setEditUserEmail(selectedUser.email);
      setSuspendReasonInput(selectedUser.statusReason || '');
      setConfirmDeleteUserId(null);
      setAdminGeneratedResetLink(null);
    }
  }, [selectedUser]);

  const detectedVersionsList = useMemo(() => {
    if (!dashboard) return [];
    const set = new Set<string>();
    dashboard.users.forEach((u) => {
      if (u.installedVersion) set.add(u.installedVersion);
    });
    return Array.from(set).sort().reverse();
  }, [dashboard]);

  const filteredUsers = useMemo(() => {
    if (!dashboard) return [];
    const q = userSearch.trim().toLowerCase();
    const now = Date.now();
    return dashboard.users.filter((u) => {
      if (statusFilter !== 'all' && u.status !== statusFilter) return false;
      if (deviceFilter !== 'all' && u.deviceDetails?.deviceType !== deviceFilter) return false;
      if (updateFilter !== 'all' && u.updateStatus !== updateFilter) return false;
      if (versionFilter !== 'all' && u.installedVersion !== versionFilter) return false;
      if (regWindowFilter !== 'all') {
        const days = regWindowFilter === '7d' ? 7 : 30;
        const createdMs = Date.parse(u.createdAt) || 0;
        if (now - createdMs > days * 24 * 60 * 60 * 1000) return false;
      }
      if (!q) return true;
      return (
        u.name.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.id.toLowerCase().includes(q)
      );
    });
  }, [dashboard, deviceFilter, regWindowFilter, statusFilter, updateFilter, userSearch, versionFilter]);

  const usersNotUpdated = useMemo(() => {
    if (!dashboard) return [];
    return dashboard.users.filter((u) => u.updateStatus !== 'up_to_date');
  }, [dashboard]);

  const selectedUserLoginHistory = useMemo(() => {
    if (!dashboard || !selectedUser) return [];
    return dashboard.loginActivity.filter(
      (l) => l.userId === selectedUser.id || l.email === selectedUser.email
    );
  }, [dashboard, selectedUser]);

  const handleCreateUserSubmit = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await createAdminUser({
        name: newUserName.trim(),
        email: newUserEmail.trim(),
        password: newUserPassword,
        status: newUserStatus,
      });
      setShowCreateUserModal(false);
      setNewUserName('');
      setNewUserEmail('');
      setNewUserPassword('');
      await loadDashboardData();
      notifyAction('New user account created.');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Unable to create user.');
    }
  };

  const handleSaveUserEdit = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedUser) return;
    try {
      await updateAdminUser(selectedUser.id, {
        name: editUserName.trim(),
        email: editUserEmail.trim(),
      });
      await loadDashboardData();
      notifyAction(`Updated profile details for ${editUserName.trim()}.`);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Unable to update user.');
    }
  };

  const handleSetUserStatus = async (
    userId: string,
    status: UserAccountStatus,
    reason?: string
  ) => {
    try {
      await updateAdminUser(userId, { status, statusReason: reason });
      await loadDashboardData();
      notifyAction(`User status set to "${status}".`);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Failed to change user status.');
    }
  };

  const handleInitiateReset = async (userId: string) => {
    try {
      const res = await adminInitiateUserPasswordReset(userId);
      setAdminGeneratedResetLink(res.resetLink);
      await loadDashboardData();
      notifyAction(
        res.emailSent
          ? 'Password reset email dispatched to user.'
          : 'Single-use password reset link generated.'
      );
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Failed to initiate reset.');
    }
  };

  const handleDeleteUser = async (userId: string) => {
    try {
      await deleteAdminUser(userId);
      setSelectedUserId(null);
      setConfirmDeleteUserId(null);
      await loadDashboardData();
      notifyAction('User account permanently deleted.');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Unable to delete user.');
    }
  };

  // =========================================================
  // RENDER 1: TWO-STEP ADMIN LOGIN & 6-DIGIT PIN SCREEN (/admin)
  // =========================================================
  if (loadingAuth && !authStatus) {
    return (
      <div className="min-h-screen bg-[#f5f8f6] dark:bg-[#0b130f] text-[#142018] dark:text-[#e7efe9] flex items-center justify-center p-6">
        <p className="text-sm font-medium">Verifying administrator session...</p>
      </div>
    );
  }

  if (!authStatus?.authenticated || !dashboard) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-[#f1f8f4] via-[#ffffff] to-[#e6f4ec] dark:from-[#0a130e] dark:via-[#0d1912] dark:to-[#112219] text-[#142018] dark:text-[#e7efe9] flex flex-col justify-center items-center p-4">
        <div className="w-full max-w-md rounded-3xl bg-white dark:bg-[#111d16] border border-[#d6e7dc] dark:border-[#23362a] shadow-[0_18px_45px_rgba(8,120,73,0.12)] overflow-hidden">
          {/* Header with Mana Grocery Logo */}
          <div className="bg-gradient-to-r from-[#087849] to-[#146c43] text-white px-6 py-5 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <span className="w-11 h-11 rounded-2xl bg-white/15 backdrop-blur-xs text-white inline-flex items-center justify-center shrink-0 border border-white/25">
                <ShoppingBag className="w-5 h-5" aria-hidden="true" />
              </span>
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-white/85">
                  Mana Grocery
                </p>
                <h1 className="text-lg font-extrabold leading-tight">
                  {adminGateStep === 'pin'
                    ? 'Two-Factor Authentication'
                    : adminGateStep === 'forgot'
                    ? 'Admin Password Recovery'
                    : adminGateStep === 'reset'
                    ? 'Reset Admin Password'
                    : 'Admin Login'}
                </h1>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                if (onExitAdmin) {
                  onExitAdmin();
                } else {
                  window.location.href = '/';
                }
              }}
              className="text-xs font-semibold text-white/90 hover:text-white bg-white/10 hover:bg-white/20 px-3 py-1.5 rounded-xl inline-flex items-center gap-1 transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>App</span>
            </button>
          </div>

          <div className="p-6 sm:p-7 flex flex-col gap-4">
            {authError && (
              <div
                role="alert"
                className="rounded-xl bg-[#fef2f2] dark:bg-[#2a1212] border border-[#fecaca] dark:border-[#5b2121] p-3.5 text-xs text-[#b91c1c] dark:text-[#fca5a5] font-medium flex items-center justify-between gap-3"
              >
                <span>{authError}</span>
                {!authStatus && (
                  <button
                    type="button"
                    onClick={() => {
                      setAuthError(null);
                      void refreshStatus();
                    }}
                    className="shrink-0 underline font-bold hover:opacity-80"
                  >
                    Retry
                  </button>
                )}
              </div>
            )}

            {authStatus?.diagnostics && !authStatus.diagnostics.allAdminSecretsConfigured && (
              <div
                role="status"
                className="rounded-xl bg-[#fffbeb] dark:bg-[#2a2210] border border-[#fde68a] dark:border-[#684d15] p-3.5 text-xs text-[#92400e] dark:text-[#fcd34d] flex flex-col gap-2"
              >
                <p className="font-bold">
                  Server Environment Secrets Not Yet Active ({authStatus.diagnostics.runtime}
                  {authStatus.diagnostics.vercelEnv ? ` · ${authStatus.diagnostics.vercelEnv}` : ''})
                </p>
                <div className="grid grid-cols-2 gap-1.5 text-[11px]">
                  <span>
                    ADMIN_EMAIL:{' '}
                    <strong>
                      {authStatus.diagnostics.adminEmailConfigured ? 'Configured' : 'Missing'}
                    </strong>
                  </span>
                  <span>
                    ADMIN_PASSWORD:{' '}
                    <strong>
                      {authStatus.diagnostics.adminPasswordConfigured ? 'Configured' : 'Missing'}
                    </strong>
                  </span>
                  <span>
                    ADMIN_PIN:{' '}
                    <strong>
                      {authStatus.diagnostics.adminPinConfigured ? 'Configured' : 'Missing'}
                    </strong>
                  </span>
                  <span>
                    SESSION_SECRET:{' '}
                    <strong>
                      {authStatus.diagnostics.sessionSecretConfigured ? 'Configured' : 'Derived'}
                    </strong>
                  </span>
                </div>
                <p className="text-[11px] opacity-90">
                  If you recently added these variables in Vercel Project Settings, trigger a new
                  Deployment (Redeploy) so the server function reads the updated environment.
                </p>
              </div>
            )}

            {authNotice && (
              <div
                role="status"
                className="rounded-xl bg-[#ecfdf3] dark:bg-[#13291d] border border-[#b7e7ca] dark:border-[#2a593f] p-3.5 text-xs text-[#087849] dark:text-[#44c783] font-medium"
              >
                {authNotice}
              </div>
            )}

            {/* STEP 1: ADMIN EMAIL & PASSWORD LOGIN */}
            {adminGateStep === 'login' && (
              <form
                onSubmit={(e) => void handleAdminStep1Login(e)}
                autoComplete="off"
                className="flex flex-col gap-4"
              >
                <p className="text-xs text-[#526658] dark:text-[#96ab9c] leading-relaxed">
                  Authorized administrators only. Enter your admin credentials to proceed to 6-digit
                  PIN verification.
                </p>

                <label className="flex flex-col gap-1.5">
                  <span className="text-xs font-semibold text-[#142018] dark:text-[#e7efe9]">
                    Admin Email
                  </span>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-[#087849] dark:text-[#44c783] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="email"
                      name="mg_admin_email"
                      required
                      autoComplete="off"
                      data-lpignore="true"
                      data-1p-ignore="true"
                      value={adminEmailInput}
                      onChange={(e) => {
                        setAuthError(null);
                        setAdminEmailInput(e.target.value);
                      }}
                      placeholder="admin@example.com"
                      className="w-full min-h-[46px] pl-10 pr-3.5 rounded-xl border border-[#dce5dd] dark:border-[#253a2e] bg-[#f8faf8] dark:bg-[#16241c] text-sm focus:outline-none focus:border-[#087849] focus:ring-2 focus:ring-[#087849]/15"
                    />
                  </div>
                </label>

                <label className="flex flex-col gap-1.5">
                  <span className="text-xs font-semibold text-[#142018] dark:text-[#e7efe9]">
                    Admin Password
                  </span>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-[#087849] dark:text-[#44c783] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type={showAdminPw ? 'text' : 'password'}
                      name="mg_admin_secret"
                      required
                      readOnly={!pwFieldUnlocked}
                      autoComplete="new-password"
                      data-lpignore="true"
                      data-1p-ignore="true"
                      onFocus={() => setPwFieldUnlocked(true)}
                      onPointerDown={() => setPwFieldUnlocked(true)}
                      value={adminPasswordInput}
                      onChange={(e) => {
                        setAuthError(null);
                        setPwFieldUnlocked(true);
                        setAdminPasswordInput(e.target.value);
                      }}
                      placeholder="Enter administrator password"
                      className="w-full min-h-[46px] pl-10 pr-11 rounded-xl border border-[#dce5dd] dark:border-[#253a2e] bg-[#f8faf8] dark:bg-[#16241c] text-sm focus:outline-none focus:border-[#087849] focus:ring-2 focus:ring-[#087849]/15"
                    />
                    <button
                      type="button"
                      aria-label={showAdminPw ? 'Hide password' : 'Show password'}
                      onClick={() => setShowAdminPw((v) => !v)}
                      className="absolute right-1.5 top-1/2 -translate-y-1/2 min-w-[38px] min-h-[38px] inline-flex items-center justify-center text-[#526658] hover:text-[#087849]"
                    >
                      {showAdminPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                  {adminPasswordInput.length > 0 &&
                    adminPasswordInput !== adminPasswordInput.trim() && (
                      <div className="flex items-center justify-between gap-2 text-[11px] text-[#b45309] dark:text-[#fbbf24] mt-0.5">
                        <span>Extra leading/trailing space detected in password.</span>
                        <button
                          type="button"
                          onClick={() => setAdminPasswordInput((v) => v.trim())}
                          className="font-bold underline shrink-0"
                        >
                          Remove spaces
                        </button>
                      </div>
                    )}
                </label>

                <div className="flex items-center justify-end">
                  <button
                    type="button"
                    onClick={() => {
                      setAuthError(null);
                      setAuthNotice(null);
                      setForgotEmailInput(adminEmailInput);
                      setAdminGateStep('forgot');
                    }}
                    className="text-xs font-semibold text-[#087849] dark:text-[#44c783] hover:underline"
                  >
                    Forgot Password?
                  </button>
                </div>

                <button
                  type="submit"
                  disabled={authBusy}
                  className="min-h-[48px] rounded-2xl bg-[#087849] hover:bg-[#06623B] text-white text-sm font-bold inline-flex items-center justify-center gap-2 shadow-[0_6px_18px_rgba(8,120,73,0.22)] transition-all disabled:opacity-60"
                >
                  <ShieldCheck className="w-4 h-4" />
                  <span>{authBusy ? 'Verifying...' : 'Login'}</span>
                </button>
              </form>
            )}

            {/* STEP 2: SEPARATE 6-DIGIT AUTHENTICATION PIN SCREEN WITH SECURE KEYPAD */}
            {adminGateStep === 'pin' && (
              <form onSubmit={(e) => void handleVerifyPin(e)} className="flex flex-col gap-4">
                <div className="text-center space-y-1">
                  <p className="text-sm font-bold text-[#142018] dark:text-[#e7efe9]">
                    Enter 6-Digit Authentication PIN
                  </p>
                  <p className="text-xs text-[#526658] dark:text-[#96ab9c]">
                    All PIN digits are masked. Use the secure keypad or type digits below.
                  </p>
                </div>

                {/* Masked 6-digit visual PIN boxes + hidden/direct keyboard capture */}
                <div
                  onClick={() => pinInputRef.current?.focus()}
                  className="relative flex items-center justify-center gap-2 sm:gap-2.5 py-2 cursor-text"
                >
                  <input
                    ref={pinInputRef}
                    type="password"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    maxLength={6}
                    autoComplete="one-time-code"
                    aria-label="6-Digit Authentication PIN"
                    value={adminPinInput}
                    onChange={(e) => {
                      const digits = e.target.value.replace(/\D/g, '').slice(0, 6);
                      setAuthError(null);
                      setAdminPinInput(digits);
                    }}
                    className="sr-only"
                  />
                  {[0, 1, 2, 3, 4, 5].map((idx) => {
                    const filled = idx < adminPinInput.length;
                    const active = idx === adminPinInput.length;
                    return (
                      <div
                        key={idx}
                        aria-hidden="true"
                        className={`w-11 h-12 rounded-xl border-2 flex items-center justify-center transition-all ${
                          filled
                            ? 'border-[#087849] bg-[#ecfdf3] dark:bg-[#173624] dark:border-[#44c783]'
                            : active
                            ? 'border-[#087849]/70 bg-white dark:bg-[#16241c]'
                            : 'border-[#dce5dd] dark:border-[#24372c] bg-[#f8faf8] dark:bg-[#142119]'
                        }`}
                      >
                        {filled ? (
                          <span className="w-3 h-3 rounded-full bg-[#087849] dark:bg-[#44c783]" />
                        ) : (
                          <span className="w-2 h-0.5 rounded-full bg-[#b6c9bc] dark:bg-[#365241]" />
                        )}
                      </div>
                    );
                  })}
                </div>

                {/* Interactive Secure Numeric Keypad */}
                <div className="grid grid-cols-3 gap-2">
                  {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((digit) => (
                    <button
                      key={digit}
                      type="button"
                      disabled={authBusy}
                      onClick={() => handleKeypadDigit(digit)}
                      className="min-h-[48px] rounded-xl border border-[#dce5dd] dark:border-[#253a2e] bg-[#f8faf8] dark:bg-[#16241c] hover:bg-[#e6f7ed] dark:hover:bg-[#1c3325] text-base font-bold text-[#142018] dark:text-[#e7efe9] active:scale-[0.97] transition-all"
                    >
                      {digit}
                    </button>
                  ))}
                  <button
                    type="button"
                    disabled={authBusy}
                    onClick={handleKeypadClear}
                    className="min-h-[48px] rounded-xl border border-[#dce5dd] dark:border-[#253a2e] bg-[#f5f7f5] dark:bg-[#14211a] text-xs font-bold text-[#526658] dark:text-[#96ab9c] hover:text-[#142018]"
                  >
                    Clear
                  </button>
                  <button
                    type="button"
                    disabled={authBusy}
                    onClick={() => handleKeypadDigit('0')}
                    className="min-h-[48px] rounded-xl border border-[#dce5dd] dark:border-[#253a2e] bg-[#f8faf8] dark:bg-[#16241c] hover:bg-[#e6f7ed] dark:hover:bg-[#1c3325] text-base font-bold text-[#142018] dark:text-[#e7efe9] active:scale-[0.97] transition-all"
                  >
                    0
                  </button>
                  <button
                    type="button"
                    disabled={authBusy}
                    aria-label="Backspace"
                    onClick={handleKeypadBackspace}
                    className="min-h-[48px] rounded-xl border border-[#dce5dd] dark:border-[#253a2e] bg-[#f5f7f5] dark:bg-[#14211a] text-[#526658] dark:text-[#96ab9c] hover:text-[#b91c1c] inline-flex items-center justify-center"
                  >
                    <Delete className="w-5 h-5" />
                  </button>
                </div>

                <button
                  type="submit"
                  disabled={authBusy || adminPinInput.length < 6}
                  className="min-h-[48px] rounded-2xl bg-[#087849] hover:bg-[#06623B] text-white text-sm font-bold inline-flex items-center justify-center gap-2 shadow-[0_6px_18px_rgba(8,120,73,0.22)] disabled:opacity-55"
                >
                  <KeyRound className="w-4 h-4" />
                  <span>{authBusy ? 'Verifying PIN...' : 'Verify'}</span>
                </button>

                <div className="flex items-center justify-between gap-2 pt-1 text-xs">
                  <button
                    type="button"
                    disabled={authBusy}
                    onClick={() => {
                      setAuthError(null);
                      setAuthNotice(null);
                      setAdminPinInput('');
                      setPinChallengeToken('');
                      setAdminGateStep('login');
                    }}
                    className="font-semibold text-[#526658] hover:text-[#087849]"
                  >
                    ← Back to Admin Login
                  </button>
                  <button
                    type="button"
                    disabled={authBusy}
                    onClick={() => void handlePinRecovery()}
                    className="font-semibold text-[#087849] dark:text-[#44c783] hover:underline"
                  >
                    Backup PIN Recovery
                  </button>
                </div>
              </form>
            )}

            {/* FORGOT ADMIN PASSWORD RECOVERY SCREEN */}
            {adminGateStep === 'forgot' && (
              <form onSubmit={(e) => void handleForgotPasswordSubmit(e)} className="flex flex-col gap-4">
                <p className="text-xs text-[#526658] dark:text-[#96ab9c] leading-relaxed">
                  Enter your authorized administrator email to initiate secure password recovery.
                </p>

                <label className="flex flex-col gap-1.5">
                  <span className="text-xs font-semibold">Admin Email</span>
                  <input
                    type="email"
                    required
                    value={forgotEmailInput}
                    onChange={(e) => setForgotEmailInput(e.target.value)}
                    placeholder="admin@example.com"
                    className="min-h-[44px] px-3.5 rounded-xl border border-[#dce5dd] dark:border-[#253a2e] bg-[#f8faf8] dark:bg-[#16241c] text-sm"
                  />
                </label>

                <button
                  type="submit"
                  disabled={authBusy}
                  className="min-h-[46px] rounded-2xl bg-[#087849] text-white text-sm font-bold disabled:opacity-60"
                >
                  {authBusy ? 'Sending Request...' : 'Request Recovery Instructions'}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setAuthError(null);
                    setAuthNotice(null);
                    setAdminGateStep('login');
                  }}
                  className="text-xs font-semibold text-[#526658] hover:text-[#087849] text-center"
                >
                  ← Back to Admin Login
                </button>
              </form>
            )}

            {/* TOKENIZED ADMIN PASSWORD RESET SCREEN */}
            {adminGateStep === 'reset' && (
              <form onSubmit={(e) => void handleConfirmAdminReset(e)} className="flex flex-col gap-4">
                <p className="text-xs text-[#526658] dark:text-[#96ab9c]">
                  Set a strong new administrator password (8+ chars with upper, lower, digit, and symbol).
                </p>

                <label className="flex flex-col gap-1.5">
                  <span className="text-xs font-semibold">New Admin Password</span>
                  <input
                    type="password"
                    required
                    value={resetNewPwInput}
                    onChange={(e) => setResetNewPwInput(e.target.value)}
                    className="min-h-[44px] px-3.5 rounded-xl border border-[#dce5dd] dark:border-[#253a2e] bg-[#f8faf8] dark:bg-[#16241c] text-sm"
                  />
                </label>

                <label className="flex flex-col gap-1.5">
                  <span className="text-xs font-semibold">Confirm New Password</span>
                  <input
                    type="password"
                    required
                    value={resetConfirmPwInput}
                    onChange={(e) => setResetConfirmPwInput(e.target.value)}
                    className="min-h-[44px] px-3.5 rounded-xl border border-[#dce5dd] dark:border-[#253a2e] bg-[#f8faf8] dark:bg-[#16241c] text-sm"
                  />
                </label>

                <button
                  type="submit"
                  disabled={authBusy}
                  className="min-h-[46px] rounded-2xl bg-[#087849] text-white text-sm font-bold disabled:opacity-60"
                >
                  {authBusy ? 'Saving...' : 'Update Admin Password'}
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    );
  }

  // =========================================================
  // RENDER 2: DEDICATED ADMIN DASHBOARD CONSOLE
  // =========================================================
  const navItems: Array<{ id: AdminSection; label: string; Icon: typeof LayoutDashboard }> = [
    { id: 'overview', label: 'Dashboard', Icon: LayoutDashboard },
    { id: 'users', label: 'Users', Icon: Users },
    { id: 'security', label: 'Security', Icon: ShieldAlert },
    { id: 'versions', label: 'App Updates', Icon: Rocket },
    { id: 'notifications', label: 'Notifications', Icon: Bell },
    { id: 'admin_mgmt', label: 'Admin Management', Icon: KeyRound },
    { id: 'audit', label: 'Audit Logs', Icon: ClipboardList },
    { id: 'settings', label: 'Settings', Icon: Settings },
  ];

  const ov = dashboard.overview;
  const installChannelCounts = dashboard.tracker.trackedDevices.reduce(
    (acc, dev) => {
      acc[dev.installStatus] = (acc[dev.installStatus] || 0) + 1;
      return acc;
    },
    {} as Record<string, number>
  );

  return (
    <div className="min-h-screen bg-[#f4f7f5] dark:bg-[#0b120e] text-[#142018] dark:text-[#e7efe9] flex flex-col md:flex-row">
      {/* Left Sidebar Navigation */}
      <aside className="w-full md:w-64 bg-white dark:bg-[#101c16] border-b md:border-b-0 md:border-r border-[#dce5dd] dark:border-[#223429] p-4 flex flex-col gap-4 shrink-0">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-9 h-9 rounded-xl bg-[#087849] text-white inline-flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </span>
            <div className="min-w-0">
              <h1 className="text-sm font-bold truncate">Mana Grocery Admin</h1>
              <p className="text-[11px] text-[#526658] dark:text-[#96ab9c] truncate">
                {authStatus.adminProfile?.email}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => void loadDashboardData()}
              aria-label="Refresh Dashboard"
              className="p-2 rounded-lg text-[#526658] hover:bg-[#f2f6f3] dark:hover:bg-[#1a2b22]"
            >
              <RefreshCw className={`w-4 h-4 ${loadingDash ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={() => void handleLogoutAdmin()}
              aria-label="Admin Logout"
              className="md:hidden px-2.5 py-1.5 rounded-lg bg-[#fee2e2] dark:bg-[#3a1616] text-[#b91c1c] dark:text-[#fca5a5] text-[11px] font-bold inline-flex items-center gap-1"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Logout</span>
            </button>
          </div>
        </div>

        <nav className="flex md:flex-col gap-1 overflow-x-auto md:overflow-visible pb-1 md:pb-0">
          {navItems.map(({ id, label, Icon }) => {
            const active = section === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setSection(id);
                  setSelectedUserId(null);
                }}
                className={`min-h-[40px] px-3 rounded-xl text-xs font-semibold inline-flex items-center gap-2.5 whitespace-nowrap transition-colors ${
                  active
                    ? 'bg-[#dcfce7] text-[#087849] dark:bg-[#193827] dark:text-[#44c783]'
                    : 'text-[#425749] dark:text-[#b2c7b9] hover:bg-[#f4f8f5] dark:hover:bg-[#17261e]'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{label}</span>
              </button>
            );
          })}
        </nav>

        <div className="flex md:flex-col gap-2 md:mt-auto pt-3 md:pt-4 border-t border-[#eef2ee] dark:border-[#213328]">
          <button
            type="button"
            onClick={() => {
              if (onExitAdmin) {
                onExitAdmin();
              } else {
                window.location.href = '/';
              }
            }}
            className="flex-1 md:flex-initial min-h-[38px] px-3 rounded-xl border border-[#dce5dd] dark:border-[#253a2e] text-xs font-semibold inline-flex items-center justify-center gap-1.5 hover:bg-[#f4f8f5] dark:hover:bg-[#17261e]"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Open User App</span>
          </button>
          <button
            type="button"
            onClick={() => void handleLogoutAdmin()}
            className="flex-1 md:flex-initial min-h-[38px] px-3 rounded-xl bg-[#fee2e2] dark:bg-[#3a1616] text-[#b91c1c] dark:text-[#fca5a5] text-xs font-bold inline-flex items-center justify-center gap-1.5"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Logout</span>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <main className="flex-1 p-4 sm:p-6 lg:p-8 flex flex-col gap-6 max-w-6xl w-full">
        {actionBanner && (
          <div className="rounded-xl bg-[#dcfce7] dark:bg-[#173624] border border-[#86efac] dark:border-[#2a593f] px-4 py-3 text-xs sm:text-sm font-semibold text-[#146c43] dark:text-[#44c783]">
            {actionBanner}
          </div>
        )}
        {authError && (
          <div className="rounded-xl bg-[#fef2f2] dark:bg-[#2a1212] border border-[#fecaca] dark:border-[#5b2121] px-4 py-3 text-xs sm:text-sm text-[#b91c1c] dark:text-[#fca5a5] flex items-center justify-between">
            <span>{authError}</span>
            <button type="button" onClick={() => setAuthError(null)} className="text-xs underline">
              Dismiss
            </button>
          </div>
        )}

        {/* ===================================================== */}
        {/* 1. DASHBOARD OVERVIEW (12 KPI METRICS + INDICATORS)   */}
        {/* ===================================================== */}
        {section === 'overview' && (
          <div className="flex flex-col gap-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-xl font-bold">Dashboard Overview</h2>
                <p className="text-xs text-[#526658] dark:text-[#96ab9c]">
                  Real-time telemetry across registered accounts, app versions, downloads, and
                  security controls.
                </p>
              </div>
              <SecurityBadge status={ov.overallSecurityStatus} label={ov.overallSecurityLabel} />
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3.5">
              {[
                { label: 'Total Registered Users', val: ov.totalUsers },
                { label: 'Active Users (7d)', val: ov.activeUsers },
                { label: 'Inactive / Dormant', val: ov.inactiveUsers },
                { label: 'New Registrations (7d)', val: ov.newRegistrations7d },
                { label: 'Total Active Sessions', val: ov.totalActiveSessions },
                {
                  label: 'Total App Installs / APK',
                  val: `${ov.totalDownloads} (${ov.pwaInstalls} PWA / ${ov.apkDownloads} APK)`,
                },
                { label: 'Users on Latest Version', val: ov.usersOnLatestVersion },
                { label: 'Users Requiring Updates', val: ov.usersRequiringUpdates },
                { label: 'Unsupported Versions', val: ov.usersOnUnsupportedVersion },
                { label: 'Latest App Version', val: `v${ov.latestAvailableVersion}` },
                { label: 'Failed Login Attempts', val: ov.failedLoginsCount },
                { label: 'Critical Security Alerts', val: ov.criticalSecurityAlertsCount },
              ].map((kpi) => (
                <div
                  key={kpi.label}
                  className="rounded-2xl bg-white dark:bg-[#111d16] border border-[#dce5dd] dark:border-[#223429] p-4 flex flex-col gap-1"
                >
                  <span className="text-[11px] font-medium text-[#526658] dark:text-[#96ab9c]">
                    {kpi.label}
                  </span>
                  <strong className="text-xl font-extrabold text-[#142018] dark:text-[#e7efe9] tabular-nums">
                    {kpi.val}
                  </strong>
                </div>
              ))}
            </div>

            {/* Deployment & Release Versioning Metadata Card */}
            <div className="rounded-2xl bg-white dark:bg-[#111d16] border border-[#dce5dd] dark:border-[#223429] p-5 flex flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-bold inline-flex items-center gap-2">
                  <Rocket className="w-4 h-4 text-[#087849] dark:text-[#44c783]" />
                  <span>Release & Deployment Versioning</span>
                </h3>
                <SecurityBadge
                  status={ov.deploymentStatus === 'pending' ? 'warning' : 'secure'}
                  label={`Status: ${(ov.deploymentStatus || 'deployed').replace(/_/g, ' ').toUpperCase()}`}
                />
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div className="rounded-xl bg-[#f8faf8] dark:bg-[#15241c] border border-[#e3ede7] dark:border-[#23372b] p-3">
                  <span className="block text-[#526658] dark:text-[#96ab9c]">Web App Version</span>
                  <strong className="font-mono text-sm text-[#087849] dark:text-[#44c783]">
                    v{ov.currentApplicationVersion}
                  </strong>
                </div>
                <div className="rounded-xl bg-[#f8faf8] dark:bg-[#15241c] border border-[#e3ede7] dark:border-[#23372b] p-3">
                  <span className="block text-[#526658] dark:text-[#96ab9c]">Android APK Version</span>
                  <strong className="font-mono text-sm">
                    v{ov.androidApkVersion || CLIENT_ANDROID_APK_VERSION}
                  </strong>
                </div>
                <div className="rounded-xl bg-[#f8faf8] dark:bg-[#15241c] border border-[#e3ede7] dark:border-[#23372b] p-3">
                  <span className="block text-[#526658] dark:text-[#96ab9c]">Previous Version</span>
                  <strong className="font-mono text-sm">
                    v{ov.previousApplicationVersion || CLIENT_PREVIOUS_VERSION}
                  </strong>
                </div>
                <div className="rounded-xl bg-[#f8faf8] dark:bg-[#15241c] border border-[#e3ede7] dark:border-[#23372b] p-3">
                  <span className="block text-[#526658] dark:text-[#96ab9c]">Build & Commit</span>
                  <strong className="font-mono text-sm">
                    #{ov.buildNumber || CLIENT_BUILD_NUMBER} · {ov.commit || CLIENT_COMMIT}
                  </strong>
                </div>
              </div>
              <p className="text-[11px] text-[#526658] dark:text-[#96ab9c]">
                Deployment Date & Time: <strong>{formatDateTime(ov.lastUpdateDate)}</strong>
              </p>
            </div>

            {/* Version, Platform & Install Channel Distribution (PWA / Android WebView / Browser) */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="rounded-2xl bg-white dark:bg-[#111d16] border border-[#dce5dd] dark:border-[#223429] p-5">
                <h3 className="text-sm font-bold mb-3">Detected Client Versions</h3>
                {Object.keys(dashboard.tracker.versionDistribution).length === 0 ? (
                  <p className="text-xs text-[#526658]">No device telemetry recorded yet.</p>
                ) : (
                  <div className="space-y-2 text-xs">
                    {Object.entries(dashboard.tracker.versionDistribution).map(([ver, count]) => (
                      <div key={ver} className="flex items-center justify-between">
                        <span className="font-mono font-semibold">v{ver}</span>
                        <span className="px-2 py-0.5 rounded-md bg-[#ecfdf3] dark:bg-[#193827] text-[#087849] dark:text-[#44c783] font-bold">
                          {count} device(s)
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="rounded-2xl bg-white dark:bg-[#111d16] border border-[#dce5dd] dark:border-[#223429] p-5">
                <h3 className="text-sm font-bold mb-3">Device Platforms</h3>
                {Object.keys(dashboard.tracker.platformCounts).length === 0 ? (
                  <p className="text-xs text-[#526658]">No platform telemetry recorded yet.</p>
                ) : (
                  <div className="space-y-2 text-xs">
                    {Object.entries(dashboard.tracker.platformCounts).map(([plat, count]) => (
                      <div key={plat} className="flex items-center justify-between">
                        <span className="font-semibold">{plat}</span>
                        <span className="font-mono font-bold">{count}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="rounded-2xl bg-white dark:bg-[#111d16] border border-[#dce5dd] dark:border-[#223429] p-5">
                <h3 className="text-sm font-bold mb-3">App Access Channels</h3>
                {Object.keys(installChannelCounts).length === 0 ? (
                  <p className="text-xs text-[#526658]">No client check-ins recorded yet.</p>
                ) : (
                  <div className="space-y-2 text-xs">
                    {Object.entries(installChannelCounts).map(([channel, count]) => (
                      <div key={channel} className="flex items-center justify-between">
                        <span className="font-semibold">{channel}</span>
                        <span className="px-2 py-0.5 rounded-md bg-[#ecfdf3] dark:bg-[#193827] text-[#087849] dark:text-[#44c783] font-mono font-bold">
                          {count}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Application Installations & Tracked Check-Ins */}
            <div className="rounded-2xl bg-white dark:bg-[#111d16] border border-[#dce5dd] dark:border-[#223429] p-5 overflow-x-auto">
              <h3 className="text-sm font-bold mb-3 inline-flex items-center gap-2">
                <Smartphone className="w-4 h-4 text-[#087849]" />
                <span>Application Tracker — Tracked Devices ({dashboard.tracker.trackedDevices.length})</span>
              </h3>
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-[#dce5dd] dark:border-[#24372c] text-[#526658]">
                    <th className="py-2 pr-3">User / Visitor</th>
                    <th className="py-2 pr-3">Device / OS</th>
                    <th className="py-2 pr-3">Browser / App</th>
                    <th className="py-2 pr-3">Install Channel</th>
                    <th className="py-2 pr-3">Version</th>
                    <th className="py-2 pr-3">Last Seen</th>
                  </tr>
                </thead>
                <tbody>
                  {dashboard.tracker.trackedDevices.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-4 text-center text-[#526658]">
                        No tracked device check-ins yet.
                      </td>
                    </tr>
                  ) : (
                    dashboard.tracker.trackedDevices.map((d) => (
                      <tr key={d.deviceHash} className="border-b border-[#f0f4f1] dark:border-[#1c2b22]">
                        <td className="py-2 pr-3 font-semibold">{d.userName}</td>
                        <td className="py-2 pr-3">
                          {d.deviceType} · {d.osInfo}
                        </td>
                        <td className="py-2 pr-3">{d.browserInfo}</td>
                        <td className="py-2 pr-3">{d.installStatus}</td>
                        <td className="py-2 pr-3 font-mono font-bold">v{d.version}</td>
                        <td className="py-2 pr-3">{formatDateTime(d.lastSeenAt)}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* ===================================================== */}
        {/* 3. USER MANAGEMENT (FILTERS, CRUD, DETAIL, TIMELINE)  */}
        {/* ===================================================== */}
        {section === 'users' && (
          <div className="flex flex-col gap-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-xl font-bold">User Management</h2>
                <p className="text-xs text-[#526658] dark:text-[#96ab9c]">
                  Manage registered accounts, device metadata, version compliance, and access
                  controls. Private grocery lists & passwords are never visible.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowCreateUserModal(true)}
                className="min-h-[40px] px-4 rounded-xl bg-[#146c43] text-white text-xs font-bold inline-flex items-center gap-1.5"
              >
                <UserPlus className="w-4 h-4" />
                <span>Create User</span>
              </button>
            </div>

            {/* Search & 5 Filter Controls */}
            <div className="rounded-2xl bg-white dark:bg-[#111d16] border border-[#dce5dd] dark:border-[#223429] p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5 text-xs">
              <div className="relative lg:col-span-2">
                <Search className="w-4 h-4 text-[#526658] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={userSearch}
                  onChange={(e) => setUserSearch(e.target.value)}
                  placeholder="Search Name, Email, or User ID..."
                  className="w-full min-h-[38px] pl-9 pr-3 rounded-xl border border-[#dce5dd] dark:border-[#24372c] bg-[#f8faf8] dark:bg-[#16241c]"
                />
              </div>

              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as 'all' | UserAccountStatus)}
                aria-label="Filter by account status"
                className="min-h-[38px] px-2.5 rounded-xl border border-[#dce5dd] dark:border-[#24372c] bg-[#f8faf8] dark:bg-[#16241c]"
              >
                <option value="all">Status: All</option>
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
                <option value="suspended">Suspended</option>
              </select>

              <select
                value={deviceFilter}
                onChange={(e) =>
                  setDeviceFilter(e.target.value as 'all' | 'Android' | 'iOS' | 'Desktop')
                }
                aria-label="Filter by device type"
                className="min-h-[38px] px-2.5 rounded-xl border border-[#dce5dd] dark:border-[#24372c] bg-[#f8faf8] dark:bg-[#16241c]"
              >
                <option value="all">Device: All</option>
                <option value="Android">Android</option>
                <option value="iOS">iOS</option>
                <option value="Desktop">Desktop</option>
              </select>

              <select
                value={updateFilter}
                onChange={(e) =>
                  setUpdateFilter(
                    e.target.value as 'all' | 'up_to_date' | 'update_available' | 'update_required'
                  )
                }
                aria-label="Filter by update status"
                className="min-h-[38px] px-2.5 rounded-xl border border-[#dce5dd] dark:border-[#24372c] bg-[#f8faf8] dark:bg-[#16241c]"
              >
                <option value="all">Updates: All</option>
                <option value="up_to_date">Up to date</option>
                <option value="update_available">Update Available</option>
                <option value="update_required">Update Required</option>
              </select>

              <div className="flex gap-2">
                <select
                  value={versionFilter}
                  onChange={(e) => setVersionFilter(e.target.value)}
                  aria-label="Filter by app version"
                  className="flex-1 min-h-[38px] px-2 rounded-xl border border-[#dce5dd] dark:border-[#24372c] bg-[#f8faf8] dark:bg-[#16241c]"
                >
                  <option value="all">Ver: All</option>
                  {detectedVersionsList.map((v) => (
                    <option key={v} value={v}>
                      v{v}
                    </option>
                  ))}
                </select>
                <select
                  value={regWindowFilter}
                  onChange={(e) => setRegWindowFilter(e.target.value as 'all' | '7d' | '30d')}
                  aria-label="Filter by registration date"
                  className="flex-1 min-h-[38px] px-2 rounded-xl border border-[#dce5dd] dark:border-[#24372c] bg-[#f8faf8] dark:bg-[#16241c]"
                >
                  <option value="all">Reg: All</option>
                  <option value="7d">Last 7d</option>
                  <option value="30d">Last 30d</option>
                </select>
              </div>
            </div>

            {/* User Detail View OR Users Table */}
            {selectedUser ? (
              <div className="rounded-2xl bg-white dark:bg-[#111d16] border border-[#dce5dd] dark:border-[#223429] p-5 flex flex-col gap-5">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#eef2ee] dark:border-[#213328] pb-3">
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => setSelectedUserId(null)}
                      className="min-h-[36px] px-3 rounded-xl border border-[#dce5dd] dark:border-[#253a2e] text-xs font-semibold inline-flex items-center gap-1"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      <span>All Users</span>
                    </button>
                    <div>
                      <h3 className="text-base font-bold">{selectedUser.name}</h3>
                      <p className="text-xs text-[#526658]">
                        {selectedUser.email} · {selectedUser.id}
                      </p>
                    </div>
                  </div>

                  <SecurityBadge
                    status={
                      selectedUser.status === 'active'
                        ? 'secure'
                        : selectedUser.status === 'inactive'
                        ? 'warning'
                        : 'critical'
                    }
                    label={selectedUser.status.toUpperCase()}
                  />
                </div>

                {/* Section A, B, C Grid */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                  {/* Account Details */}
                  <div className="rounded-xl bg-[#f8faf8] dark:bg-[#15241c] border border-[#dce5dd] dark:border-[#24372c] p-4 space-y-2">
                    <h4 className="font-bold text-sm text-[#146c43] dark:text-[#44c783]">
                      Account Details
                    </h4>
                    <p>Name: <strong>{selectedUser.name}</strong></p>
                    <p>Email: <strong>{selectedUser.email}</strong></p>
                    <p>User ID: <strong className="font-mono">{selectedUser.id}</strong></p>
                    <p>Registered: <strong>{formatDateTime(selectedUser.createdAt)}</strong></p>
                    <p>Logins / Failed: <strong>{selectedUser.loginCount} / {selectedUser.failedLoginCount}</strong></p>
                    <p>Active Sessions: <strong>{selectedUser.activeSessionsCount}</strong></p>
                    <p>Saved Months: <strong>{selectedUser.savedMonthsCount}</strong> (items private)</p>
                  </div>

                  {/* Device Details */}
                  <div className="rounded-xl bg-[#f8faf8] dark:bg-[#15241c] border border-[#dce5dd] dark:border-[#24372c] p-4 space-y-2">
                    <h4 className="font-bold text-sm text-[#146c43] dark:text-[#44c783]">
                      Device Details
                    </h4>
                    <p>Device Type: <strong>{selectedUser.deviceDetails?.deviceType}</strong></p>
                    <p>OS / Platform: <strong>{selectedUser.deviceDetails?.osInfo}</strong></p>
                    <p>Browser / App: <strong>{selectedUser.deviceDetails?.browserInfo}</strong></p>
                    <p>Install Status: <strong>{selectedUser.deviceDetails?.installStatus}</strong></p>
                    <p>Last Login: <strong>{formatDateTime(selectedUser.lastLoginAt)}</strong></p>
                  </div>

                  {/* Application Details */}
                  <div className="rounded-xl bg-[#f8faf8] dark:bg-[#15241c] border border-[#dce5dd] dark:border-[#24372c] p-4 space-y-2">
                    <h4 className="font-bold text-sm text-[#146c43] dark:text-[#44c783]">
                      Application Details
                    </h4>
                    <p>
                      Installed App Version:{' '}
                      <strong className="font-mono">v{selectedUser.installedVersion}</strong>
                    </p>
                    <p>
                      Update Status:{' '}
                      <strong className="uppercase">{selectedUser.updateStatus.replace(/_/g, ' ')}</strong>
                    </p>
                    <p>
                      Version Detected:{' '}
                      <strong>{formatDateTime(selectedUser.lastVersionDetectedAt)}</strong>
                    </p>
                    <p>
                      Last Activity:{' '}
                      <strong>{formatDateTime(selectedUser.lastActivityAt)}</strong>
                    </p>
                  </div>
                </div>

                {/* Per-User Version History Timeline */}
                <div className="rounded-xl border border-[#dce5dd] dark:border-[#24372c] p-4">
                  <h4 className="text-sm font-bold mb-3 inline-flex items-center gap-2">
                    <History className="w-4 h-4 text-[#146c43]" />
                    <span>App Version History Timeline</span>
                  </h4>
                  {selectedUser.versionHistory.length === 0 ? (
                    <p className="text-xs text-[#526658]">No version history entries recorded yet.</p>
                  ) : (
                    <ul className="space-y-2 text-xs">
                      {selectedUser.versionHistory.map((vh, idx) => (
                        <li
                          key={`${vh.version}-${idx}`}
                          className="flex flex-wrap items-center justify-between gap-2 border-b border-[#f0f4f1] dark:border-[#1c2b22] pb-2"
                        >
                          <div>
                            <span className="font-mono font-bold text-[#146c43] dark:text-[#44c783]">
                              v{vh.version}
                            </span>
                            <span className="ml-2 text-[#425749] dark:text-[#b2c7b9]">{vh.note}</span>
                          </div>
                          <span className="text-[#526658]">{formatDateTime(vh.detectedAt)}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                {/* Edit User Profile & Access Actions */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  <form
                    onSubmit={(e) => void handleSaveUserEdit(e)}
                    className="rounded-xl border border-[#dce5dd] dark:border-[#24372c] p-4 flex flex-col gap-3"
                  >
                    <h4 className="text-sm font-bold inline-flex items-center gap-1.5">
                      <Edit3 className="w-4 h-4 text-[#146c43]" />
                      <span>Edit User Details</span>
                    </h4>
                    <input
                      type="text"
                      required
                      value={editUserName}
                      onChange={(e) => setEditUserName(e.target.value)}
                      placeholder="Full Name"
                      className="min-h-[38px] px-3 rounded-xl border border-[#dce5dd] dark:border-[#253a2e] bg-[#f8faf8] dark:bg-[#16241c] text-xs"
                    />
                    <input
                      type="email"
                      required
                      value={editUserEmail}
                      onChange={(e) => setEditUserEmail(e.target.value)}
                      placeholder="Email"
                      className="min-h-[38px] px-3 rounded-xl border border-[#dce5dd] dark:border-[#253a2e] bg-[#f8faf8] dark:bg-[#16241c] text-xs"
                    />
                    <button
                      type="submit"
                      className="min-h-[38px] px-4 rounded-xl bg-[#146c43] text-white text-xs font-bold self-start"
                    >
                      Save Changes
                    </button>
                  </form>

                  <div className="rounded-xl border border-[#dce5dd] dark:border-[#24372c] p-4 flex flex-col gap-3">
                    <h4 className="text-sm font-bold">Account Controls & Security</h4>
                    <input
                      type="text"
                      value={suspendReasonInput}
                      onChange={(e) => setSuspendReasonInput(e.target.value)}
                      placeholder="Optional status / suspension note"
                      className="min-h-[36px] px-3 rounded-xl border border-[#dce5dd] dark:border-[#253a2e] bg-[#f8faf8] dark:bg-[#16241c] text-xs"
                    />
                    <div className="flex flex-wrap gap-2">
                      {selectedUser.status !== 'active' && (
                        <button
                          type="button"
                          onClick={() => void handleSetUserStatus(selectedUser.id, 'active')}
                          className="min-h-[36px] px-3 rounded-xl bg-[#146c43] text-white text-xs font-semibold inline-flex items-center gap-1"
                        >
                          <UserCheck className="w-3.5 h-3.5" />
                          <span>Activate</span>
                        </button>
                      )}
                      {selectedUser.status === 'active' && (
                        <button
                          type="button"
                          onClick={() =>
                            void handleSetUserStatus(
                              selectedUser.id,
                              'inactive',
                              suspendReasonInput || 'Deactivated by admin'
                            )
                          }
                          className="min-h-[36px] px-3 rounded-xl bg-[#fef3c7] text-[#92400e] text-xs font-semibold"
                        >
                          Deactivate
                        </button>
                      )}
                      {selectedUser.status !== 'suspended' && (
                        <button
                          type="button"
                          onClick={() =>
                            void handleSetUserStatus(
                              selectedUser.id,
                              'suspended',
                              suspendReasonInput || 'Suspended by admin'
                            )
                          }
                          className="min-h-[36px] px-3 rounded-xl bg-[#fee2e2] text-[#b91c1c] text-xs font-semibold inline-flex items-center gap-1"
                        >
                          <UserX className="w-3.5 h-3.5" />
                          <span>Suspend</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => void handleInitiateReset(selectedUser.id)}
                        className="min-h-[36px] px-3 rounded-xl border border-[#dce5dd] text-xs font-semibold"
                      >
                        Initiate Password Reset
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await revokeUserSessionsAdmin(selectedUser.id);
                          await loadDashboardData();
                          notifyAction('Revoked all active sessions for user.');
                        }}
                        className="min-h-[36px] px-3 rounded-xl border border-[#dce5dd] text-xs font-semibold"
                      >
                        Revoke Sessions
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteUserId(selectedUser.id)}
                        className="min-h-[36px] px-3 rounded-xl border border-[#fecaca] text-[#b91c1c] text-xs font-semibold inline-flex items-center gap-1"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Delete User</span>
                      </button>
                    </div>

                    {adminGeneratedResetLink && (
                      <div className="rounded-xl bg-[#ecfdf3] border border-[#bbf7d0] p-2.5 text-[11px] text-[#146c43] break-all">
                        <strong>Generated Single-Use Reset Link:</strong> {adminGeneratedResetLink}
                      </div>
                    )}

                    {confirmDeleteUserId === selectedUser.id && (
                      <div className="rounded-xl bg-[#fef2f2] border border-[#fecaca] p-3 flex items-center justify-between gap-2 text-xs">
                        <span className="text-[#b91c1c] font-semibold">
                          Permanently delete {selectedUser.email} and their data?
                        </span>
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => void handleDeleteUser(selectedUser.id)}
                            className="px-3 py-1.5 rounded-lg bg-[#dc2626] text-white font-bold"
                          >
                            Confirm Delete
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteUserId(null)}
                            className="px-2.5 py-1.5 rounded-lg border text-[#526658]"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {/* User's Personal Login History */}
                <div className="rounded-xl border border-[#dce5dd] dark:border-[#24372c] p-4 overflow-x-auto">
                  <h4 className="text-sm font-bold mb-2">User Login History</h4>
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-[#eef2ee] text-[#526658]">
                        <th className="py-1.5 pr-3">Timestamp</th>
                        <th className="py-1.5 pr-3">Outcome</th>
                        <th className="py-1.5 pr-3">Device / Browser</th>
                        <th className="py-1.5 pr-3">IP (Masked)</th>
                      </tr>
                    </thead>
                    <tbody>
                      {selectedUserLoginHistory.length === 0 ? (
                        <tr>
                          <td colSpan={4} className="py-3 text-[#526658]">
                            No login history recorded for this user.
                          </td>
                        </tr>
                      ) : (
                        selectedUserLoginHistory.slice(0, 20).map((entry) => (
                          <tr key={entry.id} className="border-b border-[#f5f8f6]">
                            <td className="py-1.5 pr-3">{formatDateTime(entry.timestamp)}</td>
                            <td className="py-1.5 pr-3 font-semibold uppercase">{entry.outcome}</td>
                            <td className="py-1.5 pr-3">{entry.deviceLabel}</td>
                            <td className="py-1.5 pr-3 font-mono">{entry.ipMasked}</td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            ) : (
              <div className="rounded-2xl bg-white dark:bg-[#111d16] border border-[#dce5dd] dark:border-[#223429] p-5 overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-[#dce5dd] dark:border-[#24372c] text-[#526658]">
                      <th className="py-2 pr-3">User ID</th>
                      <th className="py-2 pr-3">Full Name</th>
                      <th className="py-2 pr-3">Email Address</th>
                      <th className="py-2 pr-3">Registration Date</th>
                      <th className="py-2 pr-3">Last Login</th>
                      <th className="py-2 pr-3">Account Status</th>
                      <th className="py-2 pr-3">Installed App Version</th>
                      <th className="py-2 pr-3">Last Activity</th>
                      <th className="py-2 pr-3">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredUsers.length === 0 ? (
                      <tr>
                        <td colSpan={9} className="py-6 text-center text-[#526658]">
                          No users match your search or filter criteria.
                        </td>
                      </tr>
                    ) : (
                      filteredUsers.map((u) => (
                        <tr key={u.id} className="border-b border-[#f0f4f1] dark:border-[#1c2b22]">
                          <td className="py-2.5 pr-3 font-mono text-[11px]">{u.id}</td>
                          <td className="py-2.5 pr-3 font-bold">{u.name}</td>
                          <td className="py-2.5 pr-3">{u.email}</td>
                          <td className="py-2.5 pr-3">{formatDateTime(u.createdAt)}</td>
                          <td className="py-2.5 pr-3">{formatDateTime(u.lastLoginAt)}</td>
                          <td className="py-2.5 pr-3">
                            <SecurityBadge
                              status={
                                u.status === 'active'
                                  ? 'secure'
                                  : u.status === 'inactive'
                                  ? 'warning'
                                  : 'critical'
                              }
                              label={u.status}
                            />
                          </td>
                          <td className="py-2.5 pr-3">
                            <span className="font-mono font-bold">v{u.installedVersion}</span>
                            <p className="text-[11px] text-[#526658]">
                              {u.deviceDetails?.installStatus || 'Browser Visit'}
                            </p>
                          </td>
                          <td className="py-2.5 pr-3">{formatDateTime(u.lastActivityAt)}</td>
                          <td className="py-2.5 pr-3">
                            <button
                              type="button"
                              onClick={() => setSelectedUserId(u.id)}
                              className="min-h-[32px] px-3 rounded-lg bg-[#ecfdf3] dark:bg-[#193827] text-[#087849] dark:text-[#44c783] font-semibold"
                            >
                              Manage
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* Create User Modal */}
        {showCreateUserModal && (
          <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
            <form
              onSubmit={(e) => void handleCreateUserSubmit(e)}
              className="w-full max-w-md rounded-2xl bg-white dark:bg-[#111d16] border border-[#dce5dd] dark:border-[#24372c] p-5 flex flex-col gap-3 shadow-2xl"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-base font-bold">Create Normal User Account</h3>
                <button
                  type="button"
                  onClick={() => setShowCreateUserModal(false)}
                  className="p-1 text-[#526658]"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <input
                type="text"
                required
                placeholder="Full Name"
                value={newUserName}
                onChange={(e) => setNewUserName(e.target.value)}
                className="min-h-[42px] px-3 rounded-xl border border-[#dce5dd] dark:border-[#253a2e] bg-[#f8faf8] dark:bg-[#16241c] text-sm"
              />
              <input
                type="email"
                required
                placeholder="Email Address"
                value={newUserEmail}
                onChange={(e) => setNewUserEmail(e.target.value)}
                className="min-h-[42px] px-3 rounded-xl border border-[#dce5dd] dark:border-[#253a2e] bg-[#f8faf8] dark:bg-[#16241c] text-sm"
              />
              <input
                type="password"
                required
                placeholder="Strong Password (8+ chars, A-Z, a-z, 0-9, !@#)"
                value={newUserPassword}
                onChange={(e) => setNewUserPassword(e.target.value)}
                className="min-h-[42px] px-3 rounded-xl border border-[#dce5dd] dark:border-[#253a2e] bg-[#f8faf8] dark:bg-[#16241c] text-sm"
              />
              <select
                value={newUserStatus}
                onChange={(e) => setNewUserStatus(e.target.value as UserAccountStatus)}
                className="min-h-[42px] px-3 rounded-xl border border-[#dce5dd] dark:border-[#253a2e] bg-[#f8faf8] dark:bg-[#16241c] text-sm"
              >
                <option value="active">Status: Active</option>
                <option value="inactive">Status: Inactive</option>
              </select>
              <button
                type="submit"
                className="min-h-[44px] rounded-xl bg-[#146c43] text-white text-sm font-bold"
              >
                Create User
              </button>
            </form>
          </div>
        )}

        {/* ===================================================== */}
        {/* 3. APP UPDATES & VERSION MANAGEMENT                   */}
        {/* ===================================================== */}
        {section === 'versions' && (
          <div className="flex flex-col gap-5">
            <h2 className="text-xl font-bold">App Updates & Version Management</h2>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                try {
                  await publishAdminRelease(releaseForm);
                  await loadDashboardData();
                  notifyAction(`Published v${releaseForm.currentVersion} successfully.`);
                } catch (err) {
                  setAuthError(err instanceof Error ? err.message : 'Failed to publish release.');
                }
              }}
              className="rounded-2xl bg-white dark:bg-[#111d16] border border-[#dce5dd] dark:border-[#223429] p-5 grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs"
            >
              <label className="flex flex-col gap-1">
                <span className="font-semibold">Latest Web Version (SemVer)</span>
                <input
                  type="text"
                  required
                  value={releaseForm.currentVersion}
                  onChange={(e) =>
                    setReleaseForm((p) => ({ ...p, currentVersion: e.target.value }))
                  }
                  className="min-h-[40px] px-3 rounded-xl border border-[#dce5dd] dark:border-[#24372c] bg-[#f8faf8] dark:bg-[#16241c] font-mono"
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-semibold">Minimum Supported Version</span>
                <input
                  type="text"
                  required
                  value={releaseForm.minSupportedVersion}
                  onChange={(e) =>
                    setReleaseForm((p) => ({ ...p, minSupportedVersion: e.target.value }))
                  }
                  className="min-h-[40px] px-3 rounded-xl border border-[#dce5dd] dark:border-[#24372c] bg-[#f8faf8] dark:bg-[#16241c] font-mono"
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-semibold">Android APK Version (SemVer)</span>
                <input
                  type="text"
                  value={releaseForm.androidApkVersion || ''}
                  onChange={(e) =>
                    setReleaseForm((p) => ({ ...p, androidApkVersion: e.target.value }))
                  }
                  placeholder="2.0.1"
                  className="min-h-[40px] px-3 rounded-xl border border-[#dce5dd] dark:border-[#24372c] bg-[#f8faf8] dark:bg-[#16241c] font-mono"
                />
              </label>

              <div className="rounded-xl bg-[#f8faf8] dark:bg-[#15241c] border border-[#dce5dd] dark:border-[#24372c] p-3 flex flex-col justify-center">
                <span className="text-[11px] text-[#526658]">Build / Commit / Previous</span>
                <strong className="font-mono text-xs mt-0.5">
                  Build #{ov.buildNumber || CLIENT_BUILD_NUMBER} ({ov.commit || CLIENT_COMMIT}) · Prev v
                  {ov.previousApplicationVersion || CLIENT_PREVIOUS_VERSION}
                </strong>
              </div>

              <label className="flex flex-col gap-1 sm:col-span-2">
                <span className="font-semibold">Release Notes (English)</span>
                <textarea
                  rows={2}
                  value={releaseForm.releaseNotesEn}
                  onChange={(e) =>
                    setReleaseForm((p) => ({ ...p, releaseNotesEn: e.target.value }))
                  }
                  className="p-3 rounded-xl border border-[#dce5dd] dark:border-[#24372c] bg-[#f8faf8] dark:bg-[#16241c]"
                />
              </label>

              <label className="flex flex-col gap-1 sm:col-span-2">
                <span className="font-semibold">Release Notes (Telugu)</span>
                <textarea
                  rows={2}
                  value={releaseForm.releaseNotesTe}
                  onChange={(e) =>
                    setReleaseForm((p) => ({ ...p, releaseNotesTe: e.target.value }))
                  }
                  className="p-3 rounded-xl border border-[#dce5dd] dark:border-[#24372c] bg-[#f8faf8] dark:bg-[#16241c]"
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-semibold">Android APK / Play Store HTTPS URL</span>
                <input
                  type="url"
                  value={releaseForm.apkDownloadUrl}
                  onChange={(e) =>
                    setReleaseForm((p) => ({ ...p, apkDownloadUrl: e.target.value }))
                  }
                  placeholder="https://play.google.com/store/apps/..."
                  className="min-h-[40px] px-3 rounded-xl border border-[#dce5dd] dark:border-[#24372c] bg-[#f8faf8] dark:bg-[#16241c]"
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-semibold">iOS App Store HTTPS URL (Optional)</span>
                <input
                  type="url"
                  value={releaseForm.iosStoreUrl}
                  onChange={(e) =>
                    setReleaseForm((p) => ({ ...p, iosStoreUrl: e.target.value }))
                  }
                  placeholder="https://apps.apple.com/..."
                  className="min-h-[40px] px-3 rounded-xl border border-[#dce5dd] dark:border-[#24372c] bg-[#f8faf8] dark:bg-[#16241c]"
                />
              </label>

              <div className="sm:col-span-2 flex flex-wrap gap-4 items-center">
                <label className="inline-flex items-center gap-2 font-semibold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={releaseForm.isMandatory}
                    onChange={(e) =>
                      setReleaseForm((p) => ({ ...p, isMandatory: e.target.checked }))
                    }
                    className="w-4 h-4 accent-[#dc2626]"
                  />
                  <span>Mandatory Security Update (Force Update Screen)</span>
                </label>

                <label className="inline-flex items-center gap-2 font-semibold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={releaseForm.publishNotification}
                    onChange={(e) =>
                      setReleaseForm((p) => ({ ...p, publishNotification: e.target.checked }))
                    }
                    className="w-4 h-4 accent-[#146c43]"
                  />
                  <span>Broadcast Update Notification</span>
                </label>
              </div>

              {releaseForm.isMandatory && (
                <label className="flex flex-col gap-1 sm:col-span-2">
                  <span className="font-semibold text-[#b91c1c]">Mandatory Security Reason</span>
                  <input
                    type="text"
                    value={releaseForm.mandatoryReason}
                    onChange={(e) =>
                      setReleaseForm((p) => ({ ...p, mandatoryReason: e.target.value }))
                    }
                    placeholder="Reason displayed to users on mandatory update screen"
                    className="min-h-[40px] px-3 rounded-xl border border-[#fecaca] bg-[#fef2f2] text-[#7f1d1d]"
                  />
                </label>
              )}

              <div className="sm:col-span-2">
                <button
                  type="submit"
                  className="min-h-[42px] px-5 rounded-xl bg-[#146c43] text-white font-bold"
                >
                  Save & Publish Release
                </button>
              </div>
            </form>

            {/* Users Who Have Not Updated */}
            <div className="rounded-2xl bg-white dark:bg-[#111d16] border border-[#dce5dd] dark:border-[#223429] p-5 overflow-x-auto">
              <h3 className="text-sm font-bold mb-3">
                Users Who Have Not Updated ({usersNotUpdated.length})
              </h3>
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[#dce5dd] text-[#526658]">
                    <th className="py-2 pr-3">User</th>
                    <th className="py-2 pr-3">Installed Version</th>
                    <th className="py-2 pr-3">Required / Latest</th>
                    <th className="py-2 pr-3">Device</th>
                    <th className="py-2 pr-3">Last Activity</th>
                  </tr>
                </thead>
                <tbody>
                  {usersNotUpdated.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-5 text-center text-[#146c43] font-semibold">
                        All registered users are running the latest version!
                      </td>
                    </tr>
                  ) : (
                    usersNotUpdated.map((u) => (
                      <tr key={u.id} className="border-b border-[#f0f4f1] dark:border-[#1c2b22]">
                        <td className="py-2 pr-3">
                          <button
                            type="button"
                            onClick={() => {
                              setSection('users');
                              setSelectedUserId(u.id);
                            }}
                            className="font-semibold text-[#146c43] hover:underline text-left"
                          >
                            {u.name} ({u.email})
                          </button>
                        </td>
                        <td className="py-2 pr-3 font-mono font-bold text-[#b91c1c]">
                          v{u.installedVersion}
                        </td>
                        <td className="py-2 pr-3 font-mono">v{u.latestVersion}</td>
                        <td className="py-2 pr-3">{u.deviceDetails?.deviceType}</td>
                        <td className="py-2 pr-3">{formatDateTime(u.lastActivityAt)}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* ===================================================== */}
        {/* 4. SECURITY (CHECKS, SESSIONS, LOGINS, EVENTS)        */}
        {/* ===================================================== */}
        {section === 'security' && (
          <div className="flex flex-col gap-5">
            <h2 className="text-xl font-bold">Security Monitoring & Session Control</h2>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {dashboard.securityChecks.map((chk) => (
                <div
                  key={chk.id}
                  className="rounded-2xl bg-white dark:bg-[#111d16] border border-[#dce5dd] dark:border-[#223429] p-4 flex flex-col gap-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <strong className="text-sm">{chk.label}</strong>
                    <SecurityBadge status={chk.status} label={chk.statusText} />
                  </div>
                  <p className="text-xs text-[#526658] dark:text-[#96ab9c]">{chk.detail}</p>
                </div>
              ))}
            </div>

            {/* Active Sessions Monitoring */}
            <div className="rounded-2xl bg-white dark:bg-[#111d16] border border-[#dce5dd] dark:border-[#223429] p-5 overflow-x-auto">
              <h3 className="text-sm font-bold mb-3">
                Active Sessions Monitoring ({dashboard.activeSessions.length})
              </h3>
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[#dce5dd] text-[#526658]">
                    <th className="py-2 pr-3">User</th>
                    <th className="py-2 pr-3">Role</th>
                    <th className="py-2 pr-3">Device / Browser</th>
                    <th className="py-2 pr-3">IP (Masked)</th>
                    <th className="py-2 pr-3">Expires</th>
                    <th className="py-2 pr-3">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {dashboard.activeSessions.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-4 text-center text-[#526658]">
                        No active sessions.
                      </td>
                    </tr>
                  ) : (
                    dashboard.activeSessions.map((s) => (
                      <tr key={s.sessionPrefix} className="border-b border-[#f0f4f1] dark:border-[#1c2b22]">
                        <td className="py-2 pr-3">
                          <p className="font-semibold">{s.userName}</p>
                          <p className="text-[11px] text-[#526658]">{s.email}</p>
                        </td>
                        <td className="py-2 pr-3 uppercase font-mono">{s.role}</td>
                        <td className="py-2 pr-3">
                          {s.deviceType} · {s.browserInfo}
                        </td>
                        <td className="py-2 pr-3 font-mono">{s.ipMasked}</td>
                        <td className="py-2 pr-3">{formatDateTime(s.expiresAt)}</td>
                        <td className="py-2 pr-3">
                          <button
                            type="button"
                            onClick={async () => {
                              await terminateSessionAdmin(s.sessionPrefix);
                              await loadDashboardData();
                              notifyAction(`Session ${s.sessionPrefix} terminated.`);
                            }}
                            className="px-2.5 py-1 rounded-lg bg-[#fee2e2] text-[#b91c1c] font-semibold"
                          >
                            Revoke
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {/* Login History & Suspicious Attempts */}
            <div className="rounded-2xl bg-white dark:bg-[#111d16] border border-[#dce5dd] dark:border-[#223429] p-5 overflow-x-auto">
              <h3 className="text-sm font-bold mb-3">Login History, Failed Attempts & Suspicious Activity</h3>
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[#dce5dd] text-[#526658]">
                    <th className="py-2 pr-3">Time</th>
                    <th className="py-2 pr-3">User / Email</th>
                    <th className="py-2 pr-3">Outcome</th>
                    <th className="py-2 pr-3">Device / Browser</th>
                    <th className="py-2 pr-3">IP (Masked)</th>
                    <th className="py-2 pr-3">Reason / Action</th>
                  </tr>
                </thead>
                <tbody>
                  {dashboard.loginActivity.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-4 text-center text-[#526658]">
                        No login events recorded yet.
                      </td>
                    </tr>
                  ) : (
                    dashboard.loginActivity.map((l) => (
                      <tr
                        key={l.id}
                        className={`border-b border-[#f0f4f1] dark:border-[#1c2b22] ${
                          l.suspicious ? 'bg-[#fef2f2]/60 dark:bg-[#2a1212]/40' : ''
                        }`}
                      >
                        <td className="py-2 pr-3">{formatDateTime(l.timestamp)}</td>
                        <td className="py-2 pr-3">
                          <p className="font-semibold">{l.userName}</p>
                          <p className="text-[11px] text-[#526658]">{l.email}</p>
                        </td>
                        <td className="py-2 pr-3">
                          <SecurityBadge
                            status={
                              l.outcome === 'success'
                                ? 'secure'
                                : l.suspicious
                                ? 'critical'
                                : 'warning'
                            }
                            label={l.suspicious ? `${l.outcome} (SUSPICIOUS)` : l.outcome}
                          />
                        </td>
                        <td className="py-2 pr-3">{l.deviceLabel}</td>
                        <td className="py-2 pr-3 font-mono">{l.ipMasked}</td>
                        <td className="py-2 pr-3">
                          <span>{l.reason || '—'}</span>
                          {l.suspicious && l.userId && (
                            <button
                              type="button"
                              onClick={() =>
                                void handleSetUserStatus(
                                  l.userId!,
                                  'suspended',
                                  'Suspicious failed login activity'
                                )
                              }
                              className="ml-2 px-2 py-0.5 rounded bg-[#dc2626] text-white text-[10px] font-bold"
                            >
                              Suspend Account
                            </button>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            <div className="rounded-2xl bg-white dark:bg-[#111d16] border border-[#dce5dd] dark:border-[#223429] p-5 overflow-x-auto">
              <h3 className="text-sm font-bold mb-3">
                Security Event Logs & Unauthorized Access Attempts
              </h3>
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[#dce5dd] text-[#526658]">
                    <th className="py-2 pr-3">Time</th>
                    <th className="py-2 pr-3">Severity</th>
                    <th className="py-2 pr-3">Category</th>
                    <th className="py-2 pr-3">Event Message</th>
                    <th className="py-2 pr-3">Actor / IP</th>
                  </tr>
                </thead>
                <tbody>
                  {dashboard.securityEvents.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-5 text-center text-[#526658]">
                        No security alerts recorded yet.
                      </td>
                    </tr>
                  ) : (
                    dashboard.securityEvents.map((ev) => (
                      <tr key={ev.id} className="border-b border-[#f0f4f1] dark:border-[#1c2b22]">
                        <td className="py-2 pr-3">{formatDateTime(ev.timestamp)}</td>
                        <td className="py-2 pr-3">
                          <SecurityBadge
                            status={
                              ev.severity === 'critical'
                                ? 'critical'
                                : ev.severity === 'warning'
                                ? 'warning'
                                : 'secure'
                            }
                            label={ev.severity}
                          />
                        </td>
                        <td className="py-2 pr-3 font-mono">{ev.category}</td>
                        <td className="py-2 pr-3">{ev.message}</td>
                        <td className="py-2 pr-3 font-mono">
                          {ev.actor} ({ev.ipMasked})
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* ===================================================== */}
        {/* 5. ADMIN MANAGEMENT & API SECRET INVENTORY            */}
        {/* ===================================================== */}
        {section === 'admin_mgmt' && (
          <div className="flex flex-col gap-5">
            <div>
              <h2 className="text-xl font-bold">Admin Management & Credential Governance</h2>
              <p className="text-xs text-[#526658] dark:text-[#96ab9c]">
                Public administrator registration is disabled. Administrator identity and RBAC
                checks are enforced strictly on the server.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5 text-xs">
              <div className="rounded-2xl bg-white dark:bg-[#111d16] border border-[#dce5dd] dark:border-[#223429] p-4 space-y-1">
                <span className="text-[#526658]">Authorized Administrator</span>
                <p className="text-sm font-bold">{authStatus.adminProfile?.name}</p>
                <p className="font-mono text-[#087849] dark:text-[#44c783]">
                  {authStatus.adminProfile?.email}
                </p>
              </div>
              <div className="rounded-2xl bg-white dark:bg-[#111d16] border border-[#dce5dd] dark:border-[#223429] p-4 space-y-1">
                <span className="text-[#526658]">Role & 2FA PIN Status</span>
                <p className="text-sm font-bold">Server-Verified Administrator</p>
                <SecurityBadge
                  status={authStatus.pinRequired ? 'secure' : 'warning'}
                  label={authStatus.pinRequired ? '2FA PIN Enforced' : 'PIN Recommended'}
                />
              </div>
              <div className="rounded-2xl bg-white dark:bg-[#111d16] border border-[#dce5dd] dark:border-[#223429] p-4 space-y-1">
                <span className="text-[#526658]">Public Admin Sign-Up</span>
                <p className="text-sm font-bold">Disabled (Closed Gate)</p>
                <span className="text-[11px] text-[#526658]">
                  Only server-authorized email can access /admin.
                </span>
              </div>
            </div>

            <div className="rounded-2xl bg-white dark:bg-[#111d16] border border-[#dce5dd] dark:border-[#223429] p-5 overflow-x-auto">
              <h3 className="text-sm font-bold mb-3">Server Secrets & API Key Inventory (Masked)</h3>
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[#dce5dd] text-[#526658]">
                    <th className="py-2 pr-3">Secret Name</th>
                    <th className="py-2 pr-3">Scope</th>
                    <th className="py-2 pr-3">Masked Value</th>
                    <th className="py-2 pr-3">Last Rotated</th>
                    <th className="py-2 pr-3">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {dashboard.secrets.map((sec) => (
                    <tr key={sec.id} className="border-b border-[#f0f4f1] dark:border-[#1c2b22]">
                      <td className="py-2.5 pr-3">
                        <p className="font-mono font-bold">{sec.name}</p>
                        <p className="text-[11px] text-[#526658]">{sec.description}</p>
                      </td>
                      <td className="py-2.5 pr-3 uppercase font-mono">{sec.scope}</td>
                      <td className="py-2.5 pr-3 font-mono font-bold">{sec.maskedPreview}</td>
                      <td className="py-2.5 pr-3">
                        {sec.lastRotatedAt ? formatDateTime(sec.lastRotatedAt) : '—'}
                      </td>
                      <td className="py-2.5 pr-3">
                        {sec.scope === 'vault' ? (
                          secretInputId === sec.id ? (
                            <div className="flex gap-1.5 items-center">
                              <input
                                type="password"
                                placeholder="Optional new secret"
                                value={secretCustomValue}
                                onChange={(e) => setSecretCustomValue(e.target.value)}
                                className="min-h-[32px] px-2 rounded border text-xs w-36"
                              />
                              <button
                                type="button"
                                onClick={async () => {
                                  await rotateAdminVaultSecret(sec.id, secretCustomValue);
                                  setSecretInputId(null);
                                  setSecretCustomValue('');
                                  await loadDashboardData();
                                  notifyAction(`Rotated ${sec.name} securely.`);
                                }}
                                className="px-2.5 py-1 rounded bg-[#087849] text-white font-semibold"
                              >
                                Rotate
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setSecretInputId(sec.id)}
                              className="px-2.5 py-1 rounded-lg border border-[#b9d9c6] text-[#087849] font-semibold"
                            >
                              Rotate Key
                            </button>
                          )
                        ) : (
                          <span className="text-[11px] text-[#526658]">Env Managed</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* ===================================================== */}
        {/* 8. NOTIFICATIONS                                      */}
        {/* ===================================================== */}
        {section === 'notifications' && (
          <div className="flex flex-col gap-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-xl font-bold">Notifications & Broadcast Center</h2>
              <div className="flex flex-wrap gap-2 text-xs">
                <SecurityBadge status="secure" label="In-App Banner: Active" />
                <SecurityBadge
                  status={
                    dashboard.notificationChannelStatus.smtpEmailRelay ? 'secure' : 'not_configured'
                  }
                  label={
                    dashboard.notificationChannelStatus.smtpEmailRelay
                      ? 'SMTP Relay: Configured'
                      : 'SMTP Relay: Not Configured'
                  }
                />
              </div>
            </div>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await broadcastAdminNotification({
                  type: notifyType,
                  title: notifyTitle,
                  body: notifyBody,
                });
                setNotifyTitle('');
                setNotifyBody('');
                await loadDashboardData();
                notifyAction('Broadcast notification published.');
              }}
              className="rounded-2xl bg-white dark:bg-[#111d16] border border-[#dce5dd] dark:border-[#223429] p-5 flex flex-col gap-3 text-xs"
            >
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <select
                  value={notifyType}
                  onChange={(e) => setNotifyType(e.target.value as BroadcastNotificationType)}
                  className="min-h-[40px] px-3 rounded-xl border border-[#dce5dd] dark:border-[#24372c] bg-[#f8faf8] dark:bg-[#16241c]"
                >
                  <option value="optional_update">Update Notification</option>
                  <option value="mandatory_update">Critical Mandatory Update</option>
                  <option value="security_alert">Security Alert</option>
                  <option value="maintenance">Maintenance Notice</option>
                  <option value="announcement">General Announcement</option>
                  <option value="user_message">Important User Message</option>
                </select>
                <input
                  type="text"
                  required
                  value={notifyTitle}
                  onChange={(e) => setNotifyTitle(e.target.value)}
                  placeholder="Notification Title"
                  className="sm:col-span-2 min-h-[40px] px-3 rounded-xl border border-[#dce5dd] dark:border-[#24372c] bg-[#f8faf8] dark:bg-[#16241c]"
                />
              </div>
              <textarea
                rows={2}
                required
                value={notifyBody}
                onChange={(e) => setNotifyBody(e.target.value)}
                placeholder="Write message shown to users..."
                className="p-3 rounded-xl border border-[#dce5dd] dark:border-[#24372c] bg-[#f8faf8] dark:bg-[#16241c]"
              />
              <button
                type="submit"
                className="min-h-[40px] px-5 rounded-xl bg-[#146c43] text-white font-bold self-start"
              >
                Send Broadcast Notification
              </button>
            </form>

            <div className="rounded-2xl bg-white dark:bg-[#111d16] border border-[#dce5dd] dark:border-[#223429] p-5 space-y-2.5">
              <h3 className="text-sm font-bold">Recent Broadcasts</h3>
              {dashboard.notificationsFeed.map((ev) => (
                <div
                  key={ev.id}
                  className="rounded-xl border border-[#dce5dd] dark:border-[#24372c] p-3 flex items-start justify-between gap-3 text-xs"
                >
                  <div>
                    <span className="font-mono uppercase text-[10px] px-2 py-0.5 rounded bg-[#ecfdf3] text-[#146c43] font-bold">
                      {ev.type.replace(/_/g, ' ')}
                    </span>
                    <p className="font-bold mt-1">{ev.title}</p>
                    <p className="text-[#526658] mt-0.5">{ev.body}</p>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      await deleteAdminNotification(ev.id);
                      await loadDashboardData();
                    }}
                    className="p-1.5 text-[#b91c1c]"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ===================================================== */}
        {/* 9. ADMIN ACTIVITY LOGS                                */}
        {/* ===================================================== */}
        {section === 'audit' && (
          <div className="flex flex-col gap-5">
            <h2 className="text-xl font-bold">Admin Activity Logs</h2>
            <div className="rounded-2xl bg-white dark:bg-[#111d16] border border-[#dce5dd] dark:border-[#223429] p-5 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[#dce5dd] text-[#526658]">
                    <th className="py-2 pr-3">Timestamp</th>
                    <th className="py-2 pr-3">Admin</th>
                    <th className="py-2 pr-3">Action</th>
                    <th className="py-2 pr-3">Affected User / Target</th>
                    <th className="py-2 pr-3">Changes Made</th>
                    <th className="py-2 pr-3">Outcome</th>
                  </tr>
                </thead>
                <tbody>
                  {dashboard.adminAuditLogs.map((log) => (
                    <tr key={log.id} className="border-b border-[#f0f4f1] dark:border-[#1c2b22]">
                      <td className="py-2 pr-3">{formatDateTime(log.timestamp)}</td>
                      <td className="py-2 pr-3">
                        <p className="font-semibold">{log.actorName}</p>
                        <p className="text-[11px] font-mono text-[#526658]">{log.adminId}</p>
                      </td>
                      <td className="py-2 pr-3 font-mono font-bold">{log.action}</td>
                      <td className="py-2 pr-3">{log.affectedUser || 'System'}</td>
                      <td className="py-2 pr-3">{log.changesMade}</td>
                      <td className="py-2 pr-3">
                        <SecurityBadge
                          status={log.outcome === 'success' ? 'secure' : 'critical'}
                          label={log.outcome}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* ===================================================== */}
        {/* 10. SETTINGS                                          */}
        {/* ===================================================== */}
        {section === 'settings' && (
          <div className="flex flex-col gap-5 max-w-2xl">
            <h2 className="text-xl font-bold">System Security & Session Settings</h2>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await updateAdminSystemSettings(settingsForm);
                setSettingsForm((p) => ({ ...p, newMfaPasskey: '' }));
                await loadDashboardData();
                notifyAction('System security settings saved.');
              }}
              className="rounded-2xl bg-white dark:bg-[#111d16] border border-[#dce5dd] dark:border-[#223429] p-5 flex flex-col gap-4 text-xs"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <label className="flex flex-col gap-1">
                  <span className="font-semibold">User Session Inactivity Timeout (minutes)</span>
                  <input
                    type="number"
                    min={5}
                    max={1440}
                    value={settingsForm.userSessionTimeoutMinutes}
                    onChange={(e) =>
                      setSettingsForm((p) => ({
                        ...p,
                        userSessionTimeoutMinutes: Number(e.target.value),
                      }))
                    }
                    className="min-h-[40px] px-3 rounded-xl border border-[#dce5dd] dark:border-[#24372c] bg-[#f8faf8] dark:bg-[#16241c]"
                  />
                </label>

                <label className="flex flex-col gap-1">
                  <span className="font-semibold">Admin Session Inactivity Timeout (minutes)</span>
                  <input
                    type="number"
                    min={5}
                    max={120}
                    value={settingsForm.adminSessionTimeoutMinutes}
                    onChange={(e) =>
                      setSettingsForm((p) => ({
                        ...p,
                        adminSessionTimeoutMinutes: Number(e.target.value),
                      }))
                    }
                    className="min-h-[40px] px-3 rounded-xl border border-[#dce5dd] dark:border-[#24372c] bg-[#f8faf8] dark:bg-[#16241c]"
                  />
                </label>

                <label className="flex flex-col gap-1">
                  <span className="font-semibold">Rate Limit Max Requests (per 15 min)</span>
                  <input
                    type="number"
                    min={5}
                    max={200}
                    value={settingsForm.rateLimitMaxPerWindow}
                    onChange={(e) =>
                      setSettingsForm((p) => ({
                        ...p,
                        rateLimitMaxPerWindow: Number(e.target.value),
                      }))
                    }
                    className="min-h-[40px] px-3 rounded-xl border border-[#dce5dd] dark:border-[#24372c] bg-[#f8faf8] dark:bg-[#16241c]"
                  />
                </label>

                <label className="flex flex-col gap-1">
                  <span className="font-semibold">Rotate 6-Digit Authentication PIN</span>
                  <input
                    type="password"
                    inputMode="numeric"
                    maxLength={6}
                    pattern="\d{6}"
                    placeholder="Leave blank to keep current 6-digit PIN"
                    value={settingsForm.newMfaPasskey}
                    onChange={(e) => {
                      const digits = e.target.value.replace(/\D/g, '').slice(0, 6);
                      setSettingsForm((p) => ({ ...p, newMfaPasskey: digits }));
                    }}
                    className="min-h-[40px] px-3 rounded-xl border border-[#dce5dd] dark:border-[#24372c] bg-[#f8faf8] dark:bg-[#16241c] font-mono"
                  />
                </label>
              </div>

              <label className="inline-flex items-center gap-2 font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={settingsForm.enforceHttpsInProd}
                  onChange={(e) =>
                    setSettingsForm((p) => ({ ...p, enforceHttpsInProd: e.target.checked }))
                  }
                  className="w-4 h-4 accent-[#146c43]"
                />
                <span>Enforce HTTPS & HSTS Security Headers in Production</span>
              </label>

              <label className="inline-flex items-center gap-2 font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={settingsForm.enableUsageTelemetry}
                  onChange={(e) =>
                    setSettingsForm((p) => ({ ...p, enableUsageTelemetry: e.target.checked }))
                  }
                  className="w-4 h-4 accent-[#146c43]"
                />
                <span>Collect Anonymous App Version & Device Compatibility Telemetry</span>
              </label>

              <button
                type="submit"
                className="min-h-[42px] px-5 rounded-xl bg-[#146c43] text-white font-bold self-start"
              >
                Save Security Settings
              </button>
            </form>
          </div>
        )}
      </main>
    </div>
  );
}
