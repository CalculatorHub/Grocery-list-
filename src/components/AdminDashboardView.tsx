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
  Smartphone,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
  UserX,
  X,
} from 'lucide-react';
import { BrandLogo } from './BrandLogo';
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
  fetchAdminUserActivity,
  fetchAdminUserDetail,
  fetchAdminUsers,
  isTransientConnectivityError,
  publishAdminRelease,
  registerAdminInvalidationHandler,
  revokeUserSessionsAdmin,
  rotateAdminVaultSecret,
  terminateSessionAdmin,
  updateAdminSystemSettings,
  updateAdminUser,
} from '../services/apiClient';
import { AppFooter } from './AppFooter';
import {
  AdminAuthStatus,
  AdminDashboardData,
  AdminLoginActivity,
  AdminManagedUser,
  AdminUserActivityResponse,
  AdminUsersListResponse,
  BroadcastNotificationType,
  CLIENT_ANDROID_APK_VERSION,
  CLIENT_APP_VERSION,
  CLIENT_BUILD_NUMBER,
  CLIENT_COMMIT,
  CLIENT_PREVIOUS_VERSION,
  ReleaseConfigPayload,
  SecurityIndicatorStatus,
  UserAccountStatus,
  UserActivityType,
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
      ? 'ios-badge-success'
      : status === 'warning'
      ? 'ios-badge-warning'
      : status === 'critical'
      ? 'ios-badge-danger'
      : 'ios-badge-neutral';
  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-lg text-xs font-bold border ${styles}`}>
      {label}
    </span>
  );
}

function formatUserStatusLabel(status: UserAccountStatus): string {
  if (status === 'suspended') return 'Blocked';
  if (status === 'inactive') return 'Inactive';
  return 'Active';
}

const ACTIVITY_TYPE_LABELS: Record<UserActivityType, string> = {
  account_created: 'Account Created',
  login_success: 'Successful Login',
  login_failed: 'Failed Login',
  logout: 'Logout',
  item_added: 'Item Added',
  item_edited: 'Item Edited',
  item_deleted: 'Item Deleted',
  item_purchased: 'Marked Purchased',
  list_created: 'List Created',
  list_deleted: 'List Deleted',
  list_shared: 'List Shared',
  pdf_exported: 'PDF Exported',
  language_changed: 'Language Changed',
  version_updated: 'App Version Updated',
  status_changed: 'Status Changed',
  password_changed: 'Password Changed',
  password_reset: 'Password Reset',
};

function getActivityTypeTone(type: UserActivityType): SecurityIndicatorStatus {
  if (type === 'login_failed' || type === 'item_deleted' || type === 'list_deleted') {
    return 'critical';
  }
  if (type === 'status_changed' || type === 'password_changed' || type === 'password_reset') {
    return 'warning';
  }
  if (
    type === 'account_created' ||
    type === 'login_success' ||
    type === 'item_purchased' ||
    type === 'version_updated'
  ) {
    return 'secure';
  }
  return 'not_configured';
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
  const [adminOfflinePending, setAdminOfflinePending] = useState(false);
  const [forgotEmailInput, setForgotEmailInput] = useState('');
  const [resetNewPwInput, setResetNewPwInput] = useState('');
  const [resetConfirmPwInput, setResetConfirmPwInput] = useState('');
  const [actionBanner, setActionBanner] = useState<string | null>(null);
  const pinInputRef = useRef<HTMLInputElement | null>(null);
  const authStatusRef = useRef<AdminAuthStatus | null>(null);
  const dashboardRef = useRef<AdminDashboardData | null>(null);
  authStatusRef.current = authStatus;
  dashboardRef.current = dashboard;

  // User Management paginated directory & detail/activity state
  const [userSearch, setUserSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | UserAccountStatus>('all');
  const [deviceFilter, setDeviceFilter] = useState<'all' | 'Android' | 'iOS' | 'Desktop'>('all');
  const [updateFilter, setUpdateFilter] = useState<
    'all' | 'up_to_date' | 'update_available' | 'update_required'
  >('all');
  const [versionFilter, setVersionFilter] = useState<string>('all');
  const [regWindowFilter, setRegWindowFilter] = useState<'all' | '7d' | '30d'>('all');
  const [usersPage, setUsersPage] = useState<number>(1);
  const [usersPageSize, setUsersPageSize] = useState<number>(12);
  const [usersDirectory, setUsersDirectory] = useState<AdminUsersListResponse | null>(null);
  const [loadingUsersDir, setLoadingUsersDir] = useState<boolean>(false);

  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
  const [selectedUserDetail, setSelectedUserDetail] = useState<AdminManagedUser | null>(null);
  const [selectedUserLoginRows, setSelectedUserLoginRows] = useState<AdminLoginActivity[]>([]);
  const [passwordSecurityNotice, setPasswordSecurityNotice] = useState<string>(
    'Password protected – not accessible to administrators.'
  );
  const [loadingUserDetail, setLoadingUserDetail] = useState<boolean>(false);
  const [userProfileTab, setUserProfileTab] = useState<'account' | 'activity'>('account');
  const [activityTypeFilter, setActivityTypeFilter] = useState<'all' | UserActivityType>('all');
  const [activityPage, setActivityPage] = useState<number>(1);
  const [activityData, setActivityData] = useState<AdminUserActivityResponse | null>(null);
  const [loadingActivity, setLoadingActivity] = useState<boolean>(false);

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

  const loadUsersDirectory = useCallback(async () => {
    setLoadingUsersDir(true);
    try {
      const data = await fetchAdminUsers({
        search: userSearch,
        status: statusFilter,
        regWindow: regWindowFilter,
        version: versionFilter,
        device: deviceFilter,
        updateStatus: updateFilter,
        page: usersPage,
        pageSize: usersPageSize,
      });
      setUsersDirectory(data);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Unable to load users directory.');
    } finally {
      setLoadingUsersDir(false);
    }
  }, [
    deviceFilter,
    regWindowFilter,
    statusFilter,
    updateFilter,
    userSearch,
    usersPage,
    usersPageSize,
    versionFilter,
  ]);

  const loadSelectedUserDetail = useCallback(async (userId: string) => {
    setLoadingUserDetail(true);
    try {
      const res = await fetchAdminUserDetail(userId);
      setSelectedUserDetail(res.user);
      setSelectedUserLoginRows(res.loginHistory || []);
      setPasswordSecurityNotice(
        res.passwordSecurityNotice || 'Password protected – not accessible to administrators.'
      );
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Unable to load user profile.');
    } finally {
      setLoadingUserDetail(false);
    }
  }, []);

  const loadSelectedUserActivity = useCallback(
    async (userId: string, type: 'all' | UserActivityType, page: number) => {
      setLoadingActivity(true);
      try {
        const res = await fetchAdminUserActivity(userId, { type, page, pageSize: 15 });
        setActivityData(res);
      } catch (err) {
        setAuthError(err instanceof Error ? err.message : 'Unable to load user activity history.');
      } finally {
        setLoadingActivity(false);
      }
    },
    []
  );

  const loadDashboardData = useCallback(async () => {
    setLoadingDash(true);
    try {
      const data = await fetchAdminDashboard();
      setDashboard(data);
      setAdminOfflinePending(false);
      setReleaseForm((prev) => ({
        ...data.releaseConfig,
        publishNotification: prev.publishNotification,
      }));
      setSettingsForm((prev) => ({
        ...data.systemSettings,
        newMfaPasskey: prev.newMfaPasskey,
      }));
    } catch (err) {
      if (isTransientConnectivityError(err) && dashboardRef.current) {
        setAdminOfflinePending(true);
      } else {
        setAuthError(err instanceof Error ? err.message : 'Unable to load Admin Dashboard.');
      }
    } finally {
      setLoadingDash(false);
    }
  }, []);

  useEffect(() => {
    if (!authStatus?.authenticated || section !== 'users') return;
    const timer = setTimeout(() => {
      void loadUsersDirectory();
    }, 120);
    return () => clearTimeout(timer);
  }, [authStatus?.authenticated, loadUsersDirectory, section]);

  useEffect(() => {
    if (!authStatus?.authenticated || !selectedUserId) {
      setSelectedUserDetail(null);
      setSelectedUserLoginRows([]);
      setActivityData(null);
      return;
    }
    setUserProfileTab('account');
    setActivityTypeFilter('all');
    setActivityPage(1);
    void loadSelectedUserDetail(selectedUserId);
  }, [authStatus?.authenticated, loadSelectedUserDetail, selectedUserId]);

  useEffect(() => {
    if (!authStatus?.authenticated || !selectedUserId || userProfileTab !== 'activity') return;
    void loadSelectedUserActivity(selectedUserId, activityTypeFilter, activityPage);
  }, [
    activityPage,
    activityTypeFilter,
    authStatus?.authenticated,
    loadSelectedUserActivity,
    selectedUserId,
    userProfileTab,
  ]);

  const refreshStatus = useCallback(
    async (options?: { background?: boolean }) => {
      if (!options?.background) {
        setLoadingAuth(true);
      }
      try {
        const status = await fetchAdminAuthStatus();
        setAuthStatus(status);
        setAdminOfflinePending(false);
        if (status.authenticated) {
          setAuthError(null);
          await loadDashboardData();
        } else {
          setDashboard(null);
        }
      } catch (err) {
        if (isTransientConnectivityError(err)) {
          setAdminOfflinePending(true);
          if (!authStatusRef.current?.authenticated) {
            setAuthError(err instanceof Error ? err.message : 'Unable to reach admin server.');
          }
        } else {
          setAuthError(err instanceof Error ? err.message : 'Unable to check admin session.');
        }
      } finally {
        if (!options?.background) {
          setLoadingAuth(false);
        }
      }
    },
    [loadDashboardData]
  );

  useEffect(() => {
    registerAdminInvalidationHandler((reason) => {
      setDashboard(null);
      setAuthStatus((prev) => (prev ? { ...prev, authenticated: false, adminEmail: null } : null));
      setAdminPinInput('');
      setPinChallengeToken('');
      setAdminGateStep('login');
      setAuthError(reason || 'Administrator session expired or invalidated.');
    });
    return () => {
      registerAdminInvalidationHandler(() => {});
    };
  }, []);

  useEffect(() => {
    void refreshStatus();
  }, [refreshStatus]);

  useEffect(() => {
    const handleReconnectOrReturn = () => {
      if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
      if (adminOfflinePending || !authStatusRef.current || authStatusRef.current.authenticated) {
        void refreshStatus({ background: Boolean(authStatusRef.current?.authenticated && dashboardRef.current) });
      }
    };
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        handleReconnectOrReturn();
      }
    };
    window.addEventListener('online', handleReconnectOrReturn);
    window.addEventListener('focus', handleReconnectOrReturn);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.removeEventListener('online', handleReconnectOrReturn);
      window.removeEventListener('focus', handleReconnectOrReturn);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [adminOfflinePending, refreshStatus]);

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
    if (selectedUserDetail && selectedUserDetail.id === selectedUserId) {
      return selectedUserDetail;
    }
    if (!selectedUserId) return null;
    const fromDir = usersDirectory?.users.find((u) => u.id === selectedUserId);
    if (fromDir) return fromDir;
    return dashboard?.users.find((u) => u.id === selectedUserId) || null;
  }, [dashboard, selectedUserDetail, selectedUserId, usersDirectory]);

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
    if (usersDirectory?.summary?.availableVersions?.length) {
      return usersDirectory.summary.availableVersions;
    }
    if (!dashboard) return [];
    const set = new Set<string>();
    dashboard.users.forEach((u) => {
      if (u.installedVersion) set.add(u.installedVersion);
    });
    return Array.from(set).sort().reverse();
  }, [dashboard, usersDirectory]);

  const usersNotUpdated = useMemo(() => {
    if (!dashboard) return [];
    return dashboard.users.filter((u) => u.updateStatus !== 'up_to_date');
  }, [dashboard]);

  const selectedUserLoginHistory = useMemo(() => {
    if (selectedUserLoginRows.length > 0) return selectedUserLoginRows;
    if (!dashboard || !selectedUser) return [];
    return dashboard.loginActivity.filter(
      (l) => l.userId === selectedUser.id || l.email === selectedUser.email
    );
  }, [dashboard, selectedUser, selectedUserLoginRows]);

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
      await Promise.all([loadDashboardData(), loadUsersDirectory()]);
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
      await Promise.all([
        loadDashboardData(),
        loadUsersDirectory(),
        loadSelectedUserDetail(selectedUser.id),
      ]);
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
      await Promise.all([
        loadDashboardData(),
        loadUsersDirectory(),
        ...(selectedUserId === userId ? [loadSelectedUserDetail(userId)] : []),
        ...(selectedUserId === userId && userProfileTab === 'activity'
          ? [loadSelectedUserActivity(userId, activityTypeFilter, activityPage)]
          : []),
      ]);
      notifyAction(`User status set to "${formatUserStatusLabel(status)}".`);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Failed to change user status.');
    }
  };

  const handleInitiateReset = async (userId: string) => {
    try {
      const res = await adminInitiateUserPasswordReset(userId);
      setAdminGeneratedResetLink(res.resetLink);
      await Promise.all([
        loadDashboardData(),
        ...(selectedUserId === userId && userProfileTab === 'activity'
          ? [loadSelectedUserActivity(userId, activityTypeFilter, activityPage)]
          : []),
      ]);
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
      setSelectedUserDetail(null);
      setConfirmDeleteUserId(null);
      await Promise.all([loadDashboardData(), loadUsersDirectory()]);
      notifyAction('User account permanently deleted.');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Unable to delete user.');
    }
  };

  // =========================================================
  // RENDER 1: TWO-STEP ADMIN LOGIN & 6-DIGIT PIN SCREEN (/admin)
  // =========================================================
  if (loadingAuth && (!authStatus || (authStatus.authenticated && !dashboard))) {
    return (
      <div className="min-h-screen ios-ambient-bg text-[#0E1525] dark:text-[#F6F8FC] flex flex-col">
        <div className="flex-1 flex items-center justify-center p-6">
          <p className="text-sm font-medium ios-glass rounded-full px-5 py-3">Verifying administrator session...</p>
        </div>
        <AppFooter />
      </div>
    );
  }

  if (!authStatus?.authenticated || !dashboard) {
    return (
      <div className="min-h-screen ios-ambient-bg text-[#0E1525] dark:text-[#F6F8FC] flex flex-col">
        <div className="flex-1 flex flex-col justify-center items-center p-4">
          <div className="w-full max-w-md rounded-[30px] ios-glass-strong overflow-hidden">
          {/* Header with Mana Grocery Logo */}
          <div className="bg-gradient-to-br from-[#16A34A] via-[#28C75E] to-[#0D9488] text-white px-6 py-5 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <BrandLogo size="lg" />
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-white/85">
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
              className="text-xs font-semibold text-white/95 hover:text-white bg-white/18 hover:bg-white/28 backdrop-blur-md border border-white/25 px-3.5 py-2 rounded-full inline-flex items-center gap-1 transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>App</span>
            </button>
          </div>

          <div className="p-6 sm:p-7 flex flex-col gap-4">
            {authError && (
              <div
                role="alert"
                className="rounded-xl bg-[#FF3B30]/12 dark:bg-[#FF453A]/18 border border-[#FF3B30]/30 dark:border-[#FF453A]/35 backdrop-blur-md p-3.5 text-xs text-[#B80F1E] dark:text-[#FF8A82] font-medium flex items-center justify-between gap-3"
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
                className="rounded-xl bg-[#FF9500]/14 dark:bg-[#FF9F0A]/18 border border-[#FF9500]/34 dark:border-[#FF9F0A]/36 backdrop-blur-md p-3.5 text-xs text-[#8E4400] dark:text-[#FFD07A] flex flex-col gap-2"
              >
                <p className="font-bold">
                  Server Environment Secrets Not Yet Active ({authStatus.diagnostics.runtime}
                  {authStatus.diagnostics.vercelEnv ? ` · ${authStatus.diagnostics.vercelEnv}` : ''})
                </p>
                <div className="grid grid-cols-2 gap-1.5 text-xs">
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
                <p className="text-xs opacity-90">
                  If you recently added these variables in Vercel Project Settings, trigger a new
                  Deployment (Redeploy) so the server function reads the updated environment.
                </p>
              </div>
            )}

            {authNotice && (
              <div
                role="status"
                className="rounded-xl bg-[#34C759]/12 dark:bg-[#30D158]/18 border border-[#34C759]/30 dark:border-[#30D158]/35 p-3.5 text-xs text-[#166A2D] dark:text-[#6EE792] font-medium"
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
                <p className="text-xs text-[#465066] dark:text-[#B4BDD0] leading-relaxed">
                  Authorized administrators only. Enter your admin credentials to proceed to 6-digit
                  PIN verification.
                </p>

                <label className="flex flex-col gap-1.5">
                  <span className="text-xs font-semibold text-[#0E1525] dark:text-[#F6F8FC]">
                    Admin Email
                  </span>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-[#157A33] dark:text-[#5CE087] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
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
                      className="w-full min-h-[46px] pl-10 pr-3.5 rounded-[14px] ios-glass-input text-sm text-[#0E1525] dark:text-[#F6F8FC] focus:outline-none"
                    />
                  </div>
                </label>

                <label className="flex flex-col gap-1.5">
                  <span className="text-xs font-semibold text-[#0E1525] dark:text-[#F6F8FC]">
                    Admin Password
                  </span>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-[#157A33] dark:text-[#5CE087] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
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
                      className="w-full min-h-[46px] pl-10 pr-12 rounded-[14px] ios-glass-input text-sm text-[#0E1525] dark:text-[#F6F8FC] focus:outline-none"
                    />
                    <button
                      type="button"
                      aria-label={showAdminPw ? 'Hide password' : 'Show password'}
                      onClick={() => setShowAdminPw((v) => !v)}
                      className="absolute right-1 top-1/2 -translate-y-1/2 min-w-[44px] min-h-[44px] rounded-full inline-flex items-center justify-center text-[#465066] dark:text-[#B4BDD0] hover:text-[#157A33]"
                    >
                      {showAdminPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                  {adminPasswordInput.length > 0 &&
                    adminPasswordInput !== adminPasswordInput.trim() && (
                      <div className="flex items-center justify-between gap-2 text-xs text-[#8E4400] dark:text-[#FFD07A] mt-0.5">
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
                    className="text-xs font-semibold text-[#157A33] dark:text-[#5CE087] hover:underline"
                  >
                    Forgot Password?
                  </button>
                </div>

                <button
                  type="submit"
                  disabled={authBusy}
                  className="min-h-[48px] rounded-full ios-btn-primary text-white text-sm font-bold inline-flex items-center justify-center gap-2 transition-all disabled:opacity-60"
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
                  <p className="text-sm font-bold text-[#0E1525] dark:text-[#F6F8FC]">
                    Enter 6-Digit Authentication PIN
                  </p>
                  <p className="text-xs text-[#465066] dark:text-[#B4BDD0]">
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
                        className={`w-11 h-12 rounded-[14px] border-2 flex items-center justify-center transition-all ${
                          filled
                            ? 'border-[#16A34A] bg-[#16A34A]/12 dark:bg-[#28C75E]/20 dark:border-[#28C75E]'
                            : active
                            ? 'border-[#16A34A]/70 bg-white/80 dark:bg-white/10'
                            : 'border-black/10 dark:border-white/15 ios-glass-input'
                        }`}
                      >
                        {filled ? (
                          <span className="w-3 h-3 rounded-full bg-[#16A34A] dark:bg-[#4ADE80]" />
                        ) : (
                          <span className="w-2 h-0.5 rounded-full bg-black/20 dark:bg-white/25" />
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
                      className="min-h-[48px] rounded-full ios-btn-glass text-base font-bold text-[#0E1525] dark:text-[#F6F8FC] active:scale-[0.97] transition-all"
                    >
                      {digit}
                    </button>
                  ))}
                  <button
                    type="button"
                    disabled={authBusy}
                    onClick={handleKeypadClear}
                    className="min-h-[48px] rounded-full ios-btn-glass text-xs font-bold text-[#465066] dark:text-[#B4BDD0]"
                  >
                    Clear
                  </button>
                  <button
                    type="button"
                    disabled={authBusy}
                    onClick={() => handleKeypadDigit('0')}
                    className="min-h-[48px] rounded-full ios-btn-glass text-base font-bold text-[#0E1525] dark:text-[#F6F8FC] active:scale-[0.97] transition-all"
                  >
                    0
                  </button>
                  <button
                    type="button"
                    disabled={authBusy}
                    aria-label="Backspace"
                    onClick={handleKeypadBackspace}
                    className="min-h-[48px] rounded-full ios-btn-glass text-[#465066] dark:text-[#B4BDD0] hover:text-[#B80F1E] inline-flex items-center justify-center"
                  >
                    <Delete className="w-5 h-5" />
                  </button>
                </div>

                <button
                  type="submit"
                  disabled={authBusy || adminPinInput.length < 6}
                  className="min-h-[48px] rounded-full ios-btn-primary text-white text-sm font-bold inline-flex items-center justify-center gap-2 disabled:opacity-55"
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
                    className="font-semibold text-[#465066] dark:text-[#B4BDD0] hover:text-[#157A33]"
                  >
                    ← Back to Admin Login
                  </button>
                  <button
                    type="button"
                    disabled={authBusy}
                    onClick={() => void handlePinRecovery()}
                    className="font-semibold text-[#157A33] dark:text-[#5CE087] hover:underline"
                  >
                    Backup PIN Recovery
                  </button>
                </div>
              </form>
            )}

            {/* FORGOT ADMIN PASSWORD RECOVERY SCREEN */}
            {adminGateStep === 'forgot' && (
              <form onSubmit={(e) => void handleForgotPasswordSubmit(e)} className="flex flex-col gap-4">
                <p className="text-xs text-[#465066] dark:text-[#B4BDD0] leading-relaxed">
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
                    className="min-h-[46px] px-3.5 rounded-[14px] ios-glass-input text-sm"
                  />
                </label>

                <button
                  type="submit"
                  disabled={authBusy}
                  className="min-h-[48px] rounded-full ios-btn-primary text-white text-sm font-bold disabled:opacity-60"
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
                  className="text-xs font-semibold text-[#465066] dark:text-[#B4BDD0] hover:text-[#157A33] text-center"
                >
                  ← Back to Admin Login
                </button>
              </form>
            )}

            {/* TOKENIZED ADMIN PASSWORD RESET SCREEN */}
            {adminGateStep === 'reset' && (
              <form onSubmit={(e) => void handleConfirmAdminReset(e)} className="flex flex-col gap-4">
                <p className="text-xs text-[#465066] dark:text-[#B4BDD0]">
                  Set a strong new administrator password (8+ chars with upper, lower, digit, and symbol).
                </p>

                <label className="flex flex-col gap-1.5">
                  <span className="text-xs font-semibold">New Admin Password</span>
                  <input
                    type="password"
                    required
                    value={resetNewPwInput}
                    onChange={(e) => setResetNewPwInput(e.target.value)}
                    className="min-h-[46px] px-3.5 rounded-[14px] ios-glass-input text-sm"
                  />
                </label>

                <label className="flex flex-col gap-1.5">
                  <span className="text-xs font-semibold">Confirm New Password</span>
                  <input
                    type="password"
                    required
                    value={resetConfirmPwInput}
                    onChange={(e) => setResetConfirmPwInput(e.target.value)}
                    className="min-h-[46px] px-3.5 rounded-[14px] ios-glass-input text-sm"
                  />
                </label>

                <button
                  type="submit"
                  disabled={authBusy}
                  className="min-h-[48px] rounded-full ios-btn-primary text-white text-sm font-bold disabled:opacity-60"
                >
                  {authBusy ? 'Saving...' : 'Update Admin Password'}
                </button>
              </form>
            )}
          </div>
        </div>
        </div>
        <AppFooter />
      </div>
    );
  }

  // =========================================================
  // RENDER 2: DEDICATED ADMIN DASHBOARD CONSOLE
  // =========================================================
  const navItems: Array<{ id: AdminSection; label: string; Icon: typeof LayoutDashboard }> = [
    { id: 'overview', label: 'Dashboard', Icon: LayoutDashboard },
    { id: 'users', label: 'User Management', Icon: Users },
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
    <div className="min-h-screen ios-ambient-bg text-[#0E1525] dark:text-[#F6F8FC] flex flex-col md:flex-row">
      {/* Left Sidebar Navigation */}
      <aside className="w-full md:w-64 ios-glass-strong md:rounded-none border-b md:border-b-0 md:border-r border-black/[0.06] dark:border-white/[0.1] p-4 flex flex-col gap-4 shrink-0">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <BrandLogo size="md" />
            <div className="min-w-0">
              <h1 className="text-sm font-bold truncate">Mana Grocery Admin</h1>
              <p className="text-xs text-[#465066] dark:text-[#B4BDD0] truncate">
                {authStatus.adminProfile?.email}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => void loadDashboardData()}
              aria-label="Refresh Dashboard"
              className="p-2 rounded-full ios-btn-glass text-[#465066] dark:text-[#B4BDD0]"
            >
              <RefreshCw className={`w-4 h-4 ${loadingDash ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={() => void handleLogoutAdmin()}
              aria-label="Admin Logout"
              className="md:hidden px-3 py-1.5 rounded-full bg-[#FF3B30]/14 text-[#B80F1E] dark:text-[#FF8A82] text-xs font-bold inline-flex items-center gap-1"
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
                className={`min-h-[42px] px-3.5 rounded-full text-xs font-semibold inline-flex items-center gap-2.5 whitespace-nowrap transition-all ${
                  active
                    ? 'bg-[#189942]/14 dark:bg-[#24B856]/24 text-[#157A33] dark:text-[#86EFAC] shadow-[inset_0_1px_0_rgba(255,255,255,0.6)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.16)]'
                    : 'text-[#465066] dark:text-[#B4BDD0] hover:bg-black/[0.04] dark:hover:bg-white/[0.06]'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{label}</span>
              </button>
            );
          })}
        </nav>

        <div className="flex md:flex-col gap-2 md:mt-auto pt-3 md:pt-4 border-t border-black/[0.06] dark:border-white/[0.08]">
          <button
            type="button"
            onClick={() => {
              if (onExitAdmin) {
                onExitAdmin();
              } else {
                window.location.href = '/';
              }
            }}
            className="flex-1 md:flex-initial min-h-[40px] px-3.5 rounded-full ios-btn-glass text-xs font-semibold inline-flex items-center justify-center gap-1.5"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Open User App</span>
          </button>
          <button
            type="button"
            onClick={() => void handleLogoutAdmin()}
            className="flex-1 md:flex-initial min-h-[38px] px-3 rounded-xl bg-[#FF3B30]/14 dark:bg-[#FF453A]/20 text-[#B80F1E] dark:text-[#FF8A82] text-xs font-bold inline-flex items-center justify-center gap-1.5"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Logout</span>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <main className="flex-1 p-4 sm:p-6 lg:p-8 flex flex-col gap-6 max-w-6xl w-full">
        {actionBanner && (
          <div className="rounded-xl bg-[#34C759]/14 dark:bg-[#30D158]/20 border border-[#34C759]/35 dark:border-[#30D158]/35 px-4 py-3 text-xs sm:text-sm font-semibold text-[#166A2D] dark:text-[#6EE792]">
            {actionBanner}
          </div>
        )}
        {authError && (
          <div className="rounded-xl bg-[#FF3B30]/12 dark:bg-[#FF453A]/18 border border-[#FF3B30]/30 dark:border-[#FF453A]/35 backdrop-blur-md px-4 py-3 text-xs sm:text-sm text-[#B80F1E] dark:text-[#FF8A82] flex items-center justify-between">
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
                <p className="text-xs text-[#465066] dark:text-[#B4BDD0]">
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
                  className="rounded-2xl ios-glass p-4 flex flex-col gap-1"
                >
                  <span className="text-xs font-medium text-[#465066] dark:text-[#B4BDD0]">
                    {kpi.label}
                  </span>
                  <strong className="text-xl font-extrabold text-[#0E1525] dark:text-[#F6F8FC] tabular-nums">
                    {kpi.val}
                  </strong>
                </div>
              ))}
            </div>

            {/* Deployment & Release Versioning Metadata Card */}
            <div className="rounded-2xl ios-glass p-5 flex flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-bold inline-flex items-center gap-2">
                  <Rocket className="w-4 h-4 text-[#157A33] dark:text-[#5CE087]" />
                  <span>Release & Deployment Versioning</span>
                </h3>
                <SecurityBadge
                  status={ov.deploymentStatus === 'pending' ? 'warning' : 'secure'}
                  label={`Status: ${(ov.deploymentStatus || 'deployed').replace(/_/g, ' ').toUpperCase()}`}
                />
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div className="rounded-xl bg-white/55 dark:bg-white/[0.05] border border-black/[0.06] dark:border-white/[0.10] p-3">
                  <span className="block text-[#465066] dark:text-[#B4BDD0]">Web App Version</span>
                  <strong className="font-mono text-sm text-[#157A33] dark:text-[#5CE087]">
                    v{ov.currentApplicationVersion}
                  </strong>
                </div>
                <div className="rounded-xl bg-white/55 dark:bg-white/[0.05] border border-black/[0.06] dark:border-white/[0.10] p-3">
                  <span className="block text-[#465066] dark:text-[#B4BDD0]">Android APK Version</span>
                  <strong className="font-mono text-sm">
                    v{ov.androidApkVersion || CLIENT_ANDROID_APK_VERSION}
                  </strong>
                </div>
                <div className="rounded-xl bg-white/55 dark:bg-white/[0.05] border border-black/[0.06] dark:border-white/[0.10] p-3">
                  <span className="block text-[#465066] dark:text-[#B4BDD0]">Previous Version</span>
                  <strong className="font-mono text-sm">
                    v{ov.previousApplicationVersion || CLIENT_PREVIOUS_VERSION}
                  </strong>
                </div>
                <div className="rounded-xl bg-white/55 dark:bg-white/[0.05] border border-black/[0.06] dark:border-white/[0.10] p-3">
                  <span className="block text-[#465066] dark:text-[#B4BDD0]">Build & Commit</span>
                  <strong className="font-mono text-sm">
                    #{ov.buildNumber || CLIENT_BUILD_NUMBER} · {ov.commit || CLIENT_COMMIT}
                  </strong>
                </div>
              </div>
              <p className="text-xs text-[#465066] dark:text-[#B4BDD0]">
                Deployment Date & Time: <strong>{formatDateTime(ov.lastUpdateDate)}</strong>
              </p>
            </div>

            {/* Version, Platform & Install Channel Distribution (PWA / Android WebView / Browser) */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="rounded-2xl ios-glass p-5">
                <h3 className="text-sm font-bold mb-3">Detected Client Versions</h3>
                {Object.keys(dashboard.tracker.versionDistribution).length === 0 ? (
                  <p className="text-xs text-[#465066] dark:text-[#B4BDD0]">No device telemetry recorded yet.</p>
                ) : (
                  <div className="space-y-2 text-xs">
                    {Object.entries(dashboard.tracker.versionDistribution).map(([ver, count]) => (
                      <div key={ver} className="flex items-center justify-between">
                        <span className="font-mono font-semibold">v{ver}</span>
                        <span className="px-2 py-0.5 rounded-md bg-[#189942]/12 dark:bg-[#24B856]/20 text-[#157A33] dark:text-[#5CE087] font-bold">
                          {count} device(s)
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="rounded-2xl ios-glass p-5">
                <h3 className="text-sm font-bold mb-3">Device Platforms</h3>
                {Object.keys(dashboard.tracker.platformCounts).length === 0 ? (
                  <p className="text-xs text-[#465066] dark:text-[#B4BDD0]">No platform telemetry recorded yet.</p>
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

              <div className="rounded-2xl ios-glass p-5">
                <h3 className="text-sm font-bold mb-3">App Access Channels</h3>
                {Object.keys(installChannelCounts).length === 0 ? (
                  <p className="text-xs text-[#465066] dark:text-[#B4BDD0]">No client check-ins recorded yet.</p>
                ) : (
                  <div className="space-y-2 text-xs">
                    {Object.entries(installChannelCounts).map(([channel, count]) => (
                      <div key={channel} className="flex items-center justify-between">
                        <span className="font-semibold">{channel}</span>
                        <span className="px-2 py-0.5 rounded-md bg-[#189942]/12 dark:bg-[#24B856]/20 text-[#157A33] dark:text-[#5CE087] font-mono font-bold">
                          {count}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Application Installations & Tracked Check-Ins */}
            <div className="rounded-2xl ios-glass p-5 overflow-x-auto">
              <h3 className="text-sm font-bold mb-3 inline-flex items-center gap-2">
                <Smartphone className="w-4 h-4 text-[#157A33] dark:text-[#5CE087]" />
                <span>Application Tracker — Tracked Devices ({dashboard.tracker.trackedDevices.length})</span>
              </h3>
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-black/[0.07] dark:border-white/[0.12] text-[#465066] dark:text-[#B4BDD0]">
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
                      <td colSpan={6} className="py-4 text-center text-[#465066] dark:text-[#B4BDD0]">
                        No tracked device check-ins yet.
                      </td>
                    </tr>
                  ) : (
                    dashboard.tracker.trackedDevices.map((d) => (
                      <tr key={d.deviceHash} className="border-b border-[#EEF1F6] dark:border-[#1E2433]">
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
        {/* 3. USER MANAGEMENT (KPI, PAGINATED TABLE, 2-TAB VIEW) */}
        {/* ===================================================== */}
        {section === 'users' && (
          <div className="flex flex-col gap-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-xl font-bold tracking-tight">User Management & Activity Monitoring</h2>
                <p className="text-xs text-[#465066] dark:text-[#B4BDD0]">
                  Monitor registered accounts, device platforms, app versions, and immutable user
                  activity timelines. Passwords and tokens are never accessible.
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => void loadUsersDirectory()}
                  className="min-h-[40px] px-3 rounded-xl border border-black/[0.07] dark:border-white/[0.12] bg-white dark:bg-[#141720] text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loadingUsersDir ? 'animate-spin' : ''}`} />
                  <span>Refresh</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowCreateUserModal(true)}
                  className="min-h-[40px] px-4 rounded-xl ios-btn-primary text-white text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <UserPlus className="w-4 h-4" />
                  <span>Create User</span>
                </button>
              </div>
            </div>

            {/* Summary Metrics Strip */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="rounded-xl ios-glass p-4">
                <span className="text-xs font-medium text-[#465066] dark:text-[#B4BDD0]">
                  Total Registered Users
                </span>
                <p className="text-xl font-extrabold mt-0.5 tabular-nums">
                  {usersDirectory?.summary?.totalUsers ?? ov.totalUsers}
                </p>
              </div>
              <div className="rounded-xl ios-glass p-4">
                <span className="text-xs font-medium text-[#465066] dark:text-[#B4BDD0]">
                  Active Users
                </span>
                <p className="text-xl font-extrabold mt-0.5 text-[#166A2D] dark:text-[#6EE792] tabular-nums">
                  {usersDirectory?.summary?.activeUsers ?? ov.activeUsers}
                </p>
              </div>
              <div className="rounded-xl ios-glass p-4">
                <span className="text-xs font-medium text-[#465066] dark:text-[#B4BDD0]">
                  New Registrations (7d)
                </span>
                <p className="text-xl font-extrabold mt-0.5 tabular-nums">
                  {usersDirectory?.summary?.newRegistrations7d ?? ov.newRegistrations7d}
                </p>
              </div>
              <div className="rounded-xl ios-glass p-4">
                <span className="text-xs font-medium text-[#465066] dark:text-[#B4BDD0]">
                  Blocked Users
                </span>
                <p className="text-xl font-extrabold mt-0.5 text-[#B80F1E] dark:text-[#FF8A82] tabular-nums">
                  {usersDirectory?.summary?.blockedUsers ?? ov.suspendedUsers}
                </p>
              </div>
            </div>

            {/* Users Currently Using Each App Version */}
            <div className="rounded-xl ios-glass px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-[#465066] dark:text-[#B4BDD0]">
                Users by App Version:
              </span>
              <div className="flex flex-wrap items-center gap-3 tabular-nums">
                {Object.entries(usersDirectory?.summary?.versionCounts || {}).length === 0 ? (
                  <span className="text-[#465066] dark:text-[#B4BDD0]">No user versions recorded yet.</span>
                ) : (
                  Object.entries(usersDirectory?.summary?.versionCounts || {})
                    .sort(([a], [b]) => b.localeCompare(a))
                    .map(([ver, count]) => (
                      <button
                        key={ver}
                        type="button"
                        onClick={() => {
                          setVersionFilter(versionFilter === ver ? 'all' : ver);
                          setUsersPage(1);
                          setSelectedUserId(null);
                        }}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs transition-colors ${
                          versionFilter === ver
                            ? 'border-[#157A33] bg-[#189942]/12 dark:bg-[#24B856]/20 text-[#157A33] dark:text-[#5CE087] font-bold'
                            : 'border-black/[0.07] dark:border-white/[0.12] hover:bg-[#F5F6FA] dark:hover:bg-[#191E29]'
                        }`}
                      >
                        <span className="font-mono font-bold">v{ver}</span>
                        <span className="text-[#465066] dark:text-[#B4BDD0]">· {count} user{count === 1 ? '' : 's'}</span>
                      </button>
                    ))
                )}
              </div>
            </div>

            {/* Search & Filter Controls (shown on table view) */}
            {!selectedUser && (
              <div className="rounded-xl ios-glass p-3.5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5 text-xs">
                <div className="relative lg:col-span-2">
                  <Search className="w-4 h-4 text-[#465066] dark:text-[#B4BDD0] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={userSearch}
                    onChange={(e) => {
                      setUserSearch(e.target.value);
                      setUsersPage(1);
                    }}
                    placeholder="Search Name, Email, or User ID..."
                    className="w-full min-h-[38px] pl-9 pr-3 rounded-lg border border-black/[0.07] dark:border-white/[0.12] bg-[#F5F6FA] dark:bg-[#191E29]"
                  />
                </div>

                <select
                  value={statusFilter}
                  onChange={(e) => {
                    setStatusFilter(e.target.value as 'all' | UserAccountStatus);
                    setUsersPage(1);
                  }}
                  aria-label="Filter by account status"
                  className="min-h-[38px] px-2.5 rounded-lg border border-black/[0.07] dark:border-white/[0.12] bg-[#F5F6FA] dark:bg-[#191E29]"
                >
                  <option value="all">Status: All</option>
                  <option value="active">Active</option>
                  <option value="inactive">Inactive</option>
                  <option value="suspended">Blocked</option>
                </select>

                <select
                  value={regWindowFilter}
                  onChange={(e) => {
                    setRegWindowFilter(e.target.value as 'all' | '7d' | '30d');
                    setUsersPage(1);
                  }}
                  aria-label="Filter by registration date"
                  className="min-h-[38px] px-2.5 rounded-lg border border-black/[0.07] dark:border-white/[0.12] bg-[#F5F6FA] dark:bg-[#191E29]"
                >
                  <option value="all">Registered: All</option>
                  <option value="7d">Last 7 Days</option>
                  <option value="30d">Last 30 Days</option>
                </select>

                <select
                  value={versionFilter}
                  onChange={(e) => {
                    setVersionFilter(e.target.value);
                    setUsersPage(1);
                  }}
                  aria-label="Filter by app version"
                  className="min-h-[38px] px-2.5 rounded-lg border border-black/[0.07] dark:border-white/[0.12] bg-[#F5F6FA] dark:bg-[#191E29]"
                >
                  <option value="all">Version: All</option>
                  {detectedVersionsList.map((v) => (
                    <option key={v} value={v}>
                      v{v}
                    </option>
                  ))}
                </select>

                <div className="flex gap-2">
                  <select
                    value={deviceFilter}
                    onChange={(e) => {
                      setDeviceFilter(e.target.value as 'all' | 'Android' | 'iOS' | 'Desktop');
                      setUsersPage(1);
                    }}
                    aria-label="Filter by device type"
                    className="flex-1 min-h-[38px] px-2 rounded-lg border border-black/[0.07] dark:border-white/[0.12] bg-[#F5F6FA] dark:bg-[#191E29]"
                  >
                    <option value="all">Device: All</option>
                    <option value="Android">Android</option>
                    <option value="iOS">iOS</option>
                    <option value="Desktop">Desktop</option>
                  </select>
                  <select
                    value={updateFilter}
                    onChange={(e) => {
                      setUpdateFilter(
                        e.target.value as 'all' | 'up_to_date' | 'update_available' | 'update_required'
                      );
                      setUsersPage(1);
                    }}
                    aria-label="Filter by update status"
                    className="flex-1 min-h-[38px] px-2 rounded-lg border border-black/[0.07] dark:border-white/[0.12] bg-[#F5F6FA] dark:bg-[#191E29]"
                  >
                    <option value="all">Updates: All</option>
                    <option value="up_to_date">Up to date</option>
                    <option value="update_available">Available</option>
                    <option value="update_required">Required</option>
                  </select>
                </div>
              </div>
            )}

            {/* User Detail Profile (2 Tabs: Account Details & Activity History) OR Paginated Table */}
            {selectedUser ? (
              <div className="rounded-xl ios-glass p-5 flex flex-col gap-5">
                {/* Profile Header */}
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EDF0F5] dark:border-[#242B3C] pb-4">
                  <div className="flex items-center gap-3 min-w-0">
                    <button
                      type="button"
                      onClick={() => setSelectedUserId(null)}
                      className="min-h-[36px] px-3 rounded-lg border border-[#DCE2EC] dark:border-[#2A3347] text-xs font-semibold inline-flex items-center gap-1 whitespace-nowrap shrink-0"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      <span>All Users</span>
                    </button>
                    <div className="min-w-0">
                      <h3 className="text-base font-bold truncate">{selectedUser.name}</h3>
                      <p className="text-xs text-[#465066] dark:text-[#B4BDD0] truncate font-mono">
                        {selectedUser.email} · {selectedUser.id}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {loadingUserDetail && (
                      <span className="text-xs text-[#465066] dark:text-[#B4BDD0]">Refreshing...</span>
                    )}
                    <SecurityBadge
                      status={
                        selectedUser.status === 'active'
                          ? 'secure'
                          : selectedUser.status === 'inactive'
                          ? 'warning'
                          : 'critical'
                      }
                      label={formatUserStatusLabel(selectedUser.status).toUpperCase()}
                    />
                  </div>
                </div>

                {/* Two Profile Tabs: Account Details & Activity History */}
                <div className="flex items-center gap-2 border-b border-[#EDF0F5] dark:border-[#242B3C] pb-3">
                  <button
                    type="button"
                    onClick={() => setUserProfileTab('account')}
                    className={`min-h-[38px] px-4 rounded-lg text-xs font-bold inline-flex items-center gap-2 whitespace-nowrap transition-colors ${
                      userProfileTab === 'account'
                        ? 'ios-btn-primary text-white'
                        : 'border border-[#DCE2EC] dark:border-[#2A3347] text-[#4A5262] dark:text-[#B5BCC9] hover:bg-[#F2F4F8] dark:hover:bg-[#1A1F2B]'
                    }`}
                  >
                    <ShieldCheck className="w-4 h-4" />
                    <span>Account Details</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setUserProfileTab('activity');
                      setActivityPage(1);
                    }}
                    className={`min-h-[38px] px-4 rounded-lg text-xs font-bold inline-flex items-center gap-2 whitespace-nowrap transition-colors ${
                      userProfileTab === 'activity'
                        ? 'ios-btn-primary text-white'
                        : 'border border-[#DCE2EC] dark:border-[#2A3347] text-[#4A5262] dark:text-[#B5BCC9] hover:bg-[#F2F4F8] dark:hover:bg-[#1A1F2B]'
                    }`}
                  >
                    <Activity className="w-4 h-4" />
                    <span>
                      Activity History
                      {typeof selectedUser.activityCount === 'number'
                        ? ` (${selectedUser.activityCount})`
                        : ''}
                    </span>
                  </button>
                </div>

                {/* TAB 1: ACCOUNT DETAILS */}
                {userProfileTab === 'account' && (
                  <div className="flex flex-col gap-5">
                    {/* Structured Registration, Session, Device & Version Metadata */}
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs">
                      <div className="rounded-xl border border-black/[0.07] dark:border-white/[0.12] p-4">
                        <h4 className="font-bold text-sm text-[#16A34A] dark:text-[#5CE087] mb-3">
                          Registration & Session Identity
                        </h4>
                        <dl className="divide-y divide-[#EDF0F5] dark:divide-[#212736]">
                          {[
                            ['User Name', selectedUser.name],
                            ['Registered Email', selectedUser.email],
                            ['User ID', selectedUser.id, true],
                            ['Account Created', formatDateTime(selectedUser.createdAt), true],
                            [
                              'Account Status',
                              `${formatUserStatusLabel(selectedUser.status)}${
                                selectedUser.statusReason ? ` — ${selectedUser.statusReason}` : ''
                              }`,
                            ],
                            ['Login Method', selectedUser.loginMethod || 'Email'],
                            ['Last Login', formatDateTime(selectedUser.lastLoginAt), true],
                            ['Last Logout', formatDateTime(selectedUser.lastLogoutAt), true],
                          ].map(([label, value, isMono]) => (
                            <div
                              key={String(label)}
                              className="py-2 flex items-center justify-between gap-4"
                            >
                              <dt className="text-[#465066] dark:text-[#B4BDD0] shrink-0">
                                {label}
                              </dt>
                              <dd
                                className={`font-semibold text-right truncate ${
                                  isMono ? 'font-mono tabular-nums' : ''
                                }`}
                              >
                                {value}
                              </dd>
                            </div>
                          ))}
                        </dl>
                      </div>

                      <div className="rounded-xl border border-black/[0.07] dark:border-white/[0.12] p-4 flex flex-col justify-between gap-4">
                        <div>
                          <h4 className="font-bold text-sm text-[#16A34A] dark:text-[#5CE087] mb-3">
                            App Version, Device & Security Metrics
                          </h4>
                          <dl className="divide-y divide-[#EDF0F5] dark:divide-[#212736]">
                            {[
                              ['App Version Used', `v${selectedUser.installedVersion}`, true],
                              [
                                'Update Compliance',
                                selectedUser.updateStatus.replace(/_/g, ' ').toUpperCase(),
                              ],
                              [
                                'Device Type & OS',
                                `${selectedUser.deviceDetails?.deviceType || 'Desktop'} · ${
                                  selectedUser.deviceDetails?.osInfo || 'Unknown OS'
                                }`,
                              ],
                              [
                                'Browser / Channel',
                                `${selectedUser.deviceDetails?.browserInfo || 'Web'} (${
                                  selectedUser.deviceDetails?.installStatus || 'Browser Visit'
                                })`,
                              ],
                              [
                                'Logins / Failed Attempts',
                                `${selectedUser.loginCount} / ${selectedUser.failedLoginCount}`,
                                true,
                              ],
                              ['Active Sessions', String(selectedUser.activeSessionsCount), true],
                              ['Saved Grocery Months', `${selectedUser.savedMonthsCount} (private)`],
                            ].map(([label, value, isMono]) => (
                              <div
                                key={String(label)}
                                className="py-2 flex items-center justify-between gap-4"
                              >
                                <dt className="text-[#465066] dark:text-[#B4BDD0] shrink-0">
                                  {label}
                                </dt>
                                <dd
                                  className={`font-semibold text-right truncate ${
                                    isMono ? 'font-mono tabular-nums' : ''
                                  }`}
                                >
                                  {value}
                                </dd>
                              </div>
                            ))}
                          </dl>
                        </div>

                        {/* Explicit Password Security Notice */}
                        <div className="rounded-lg border border-[#34C759]/30 dark:border-[#30D158]/35 bg-[#34C759]/10 dark:bg-[#30D158]/16 p-3 flex items-start gap-2.5">
                          <Lock className="w-4 h-4 text-[#166A2D] dark:text-[#6EE792] shrink-0 mt-0.5" />
                          <div className="text-xs">
                            <p className="font-bold text-[#166A2D] dark:text-[#6EE792]">
                              {passwordSecurityNotice}
                            </p>
                            <p className="text-xs text-[#465066] dark:text-[#B4BDD0] mt-0.5">
                              Readable passwords, password hashes, and session tokens are strictly
                              inaccessible. Use secure tokenized password reset below if needed.
                            </p>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Edit User Profile & Account Access Controls */}
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                      <form
                        onSubmit={(e) => void handleSaveUserEdit(e)}
                        className="rounded-xl border border-black/[0.07] dark:border-white/[0.12] p-4 flex flex-col gap-3"
                      >
                        <h4 className="text-sm font-bold inline-flex items-center gap-1.5">
                          <Edit3 className="w-4 h-4 text-[#157A33] dark:text-[#5CE087]" />
                          <span>Edit User Details</span>
                        </h4>
                        <input
                          type="text"
                          required
                          value={editUserName}
                          onChange={(e) => setEditUserName(e.target.value)}
                          placeholder="Full Name"
                          className="min-h-[38px] px-3 rounded-lg border border-[#DCE2EC] dark:border-[#2A3347] bg-[#F5F6FA] dark:bg-[#191E29] text-xs"
                        />
                        <input
                          type="email"
                          required
                          value={editUserEmail}
                          onChange={(e) => setEditUserEmail(e.target.value)}
                          placeholder="Email"
                          className="min-h-[38px] px-3 rounded-lg border border-[#DCE2EC] dark:border-[#2A3347] bg-[#F5F6FA] dark:bg-[#191E29] text-xs"
                        />
                        <button
                          type="submit"
                          className="min-h-[38px] px-4 rounded-lg ios-btn-primary text-white text-xs font-bold self-start"
                        >
                          Save Changes
                        </button>
                      </form>

                      <div className="rounded-xl border border-black/[0.07] dark:border-white/[0.12] p-4 flex flex-col gap-3">
                        <h4 className="text-sm font-bold">Account Controls & Recovery</h4>
                        <input
                          type="text"
                          value={suspendReasonInput}
                          onChange={(e) => setSuspendReasonInput(e.target.value)}
                          placeholder="Optional status / block reason note"
                          className="min-h-[36px] px-3 rounded-lg border border-[#DCE2EC] dark:border-[#2A3347] bg-[#F5F6FA] dark:bg-[#191E29] text-xs"
                        />
                        <div className="flex flex-wrap gap-2">
                          {selectedUser.status !== 'active' && (
                            <button
                              type="button"
                              onClick={() => void handleSetUserStatus(selectedUser.id, 'active')}
                              className="min-h-[36px] px-3 rounded-lg ios-btn-primary text-white text-xs font-semibold inline-flex items-center gap-1"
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
                                  suspendReasonInput || 'Marked inactive by admin'
                                )
                              }
                              className="min-h-[36px] px-3 rounded-lg bg-[#FF9500]/16 dark:bg-[#FF9F0A]/20 text-[#8E4400] dark:text-[#FFD07A] text-xs font-semibold"
                            >
                              Set Inactive
                            </button>
                          )}
                          {selectedUser.status !== 'suspended' && (
                            <button
                              type="button"
                              onClick={() =>
                                void handleSetUserStatus(
                                  selectedUser.id,
                                  'suspended',
                                  suspendReasonInput || 'Blocked by admin'
                                )
                              }
                              className="min-h-[36px] px-3 rounded-lg bg-[#FF3B30]/14 dark:bg-[#FF453A]/20 text-[#B80F1E] dark:text-[#FF8A82] text-xs font-semibold inline-flex items-center gap-1"
                            >
                              <UserX className="w-3.5 h-3.5" />
                              <span>Block User</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => void handleInitiateReset(selectedUser.id)}
                            className="min-h-[36px] px-3 rounded-lg border border-[#DCE2EC] dark:border-[#2A3347] text-xs font-semibold"
                          >
                            Initiate Password Reset
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              await revokeUserSessionsAdmin(selectedUser.id);
                              await Promise.all([
                                loadDashboardData(),
                                loadSelectedUserDetail(selectedUser.id),
                              ]);
                              notifyAction('Revoked all active sessions for user.');
                            }}
                            className="min-h-[36px] px-3 rounded-lg border border-[#DCE2EC] dark:border-[#2A3347] text-xs font-semibold"
                          >
                            Revoke Sessions
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteUserId(selectedUser.id)}
                            className="min-h-[36px] px-3 rounded-lg border border-[#FF3B30]/34 dark:border-[#FF453A]/38 text-[#B80F1E] dark:text-[#FF8A82] hover:bg-[#FF3B30]/10 dark:hover:bg-[#FF453A]/15 text-xs font-semibold inline-flex items-center gap-1"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Delete User</span>
                          </button>
                        </div>

                        {adminGeneratedResetLink && (
                          <div className="rounded-lg bg-[#34C759]/12 dark:bg-[#30D158]/18 border border-[#34C759]/30 dark:border-[#30D158]/35 p-2.5 text-xs text-[#166A2D] dark:text-[#6EE792] break-all">
                            <strong>Generated Single-Use Reset Link:</strong> {adminGeneratedResetLink}
                          </div>
                        )}

                        {confirmDeleteUserId === selectedUser.id && (
                          <div className="rounded-lg bg-[#FF3B30]/12 dark:bg-[#FF453A]/18 border border-[#FF3B30]/30 dark:border-[#FF453A]/35 p-3 flex items-center justify-between gap-2 text-xs">
                            <span className="text-[#B80F1E] dark:text-[#FF8A82] font-semibold">
                              Permanently delete {selectedUser.email} and their data?
                            </span>
                            <div className="flex gap-2">
                              <button
                                type="button"
                                onClick={() => void handleDeleteUser(selectedUser.id)}
                                className="px-3 py-1.5 rounded-lg bg-[#D70015] hover:bg-[#B80F1E] dark:bg-[#FF453A] dark:hover:bg-[#FF5E55] text-white font-bold"
                              >
                                Confirm Delete
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteUserId(null)}
                                className="px-2.5 py-1.5 rounded-lg border text-[#465066] dark:text-[#B4BDD0]"
                              >
                                Cancel
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* App Version History & Recent Authentication Summary */}
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                      <div className="rounded-xl border border-black/[0.07] dark:border-white/[0.12] p-4">
                        <h4 className="text-sm font-bold mb-3 inline-flex items-center gap-2">
                          <History className="w-4 h-4 text-[#157A33] dark:text-[#5CE087]" />
                          <span>App Version History</span>
                        </h4>
                        {selectedUser.versionHistory.length === 0 ? (
                          <p className="text-xs text-[#465066] dark:text-[#B4BDD0]">No version history entries yet.</p>
                        ) : (
                          <ul className="space-y-2 text-xs">
                            {selectedUser.versionHistory.map((vh, idx) => (
                              <li
                                key={`${vh.version}-${idx}`}
                                className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EEF1F6] dark:border-[#1E2433] pb-2"
                              >
                                <div>
                                  <span className="font-mono font-bold text-[#16A34A] dark:text-[#5CE087]">
                                    v{vh.version}
                                  </span>
                                  <span className="ml-2 text-[#4A5262] dark:text-[#B5BCC9]">
                                    {vh.note}
                                  </span>
                                </div>
                                <span className="font-mono tabular-nums text-xs text-[#465066] dark:text-[#B4BDD0]">
                                  {formatDateTime(vh.detectedAt)}
                                </span>
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>

                      <div className="rounded-xl border border-black/[0.07] dark:border-white/[0.12] p-4 overflow-x-auto">
                        <h4 className="text-sm font-bold mb-2">Recent Authentication Events</h4>
                        <table className="w-full text-left text-xs">
                          <thead>
                            <tr className="border-b border-[#EDF0F5] dark:border-[#212736] text-[#465066] dark:text-[#B4BDD0]">
                              <th className="py-1.5 pr-3">Timestamp</th>
                              <th className="py-1.5 pr-3">Outcome</th>
                              <th className="py-1.5 pr-3">Device / IP</th>
                            </tr>
                          </thead>
                          <tbody>
                            {selectedUserLoginHistory.length === 0 ? (
                              <tr>
                                <td colSpan={3} className="py-3 text-[#465066] dark:text-[#B4BDD0]">
                                  No login history recorded for this user.
                                </td>
                              </tr>
                            ) : (
                              selectedUserLoginHistory.slice(0, 10).map((entry) => (
                                <tr
                                  key={entry.id}
                                  className="border-b border-[#F5F6FA] dark:border-[#1D2230]"
                                >
                                  <td className="py-1.5 pr-3 font-mono tabular-nums text-xs">
                                    {formatDateTime(entry.timestamp)}
                                  </td>
                                  <td className="py-1.5 pr-3 font-semibold uppercase">
                                    {entry.outcome === 'suspended' ? 'Blocked' : entry.outcome}
                                  </td>
                                  <td className="py-1.5 pr-3">
                                    {entry.deviceType} · <span className="font-mono">{entry.ipMasked}</span>
                                  </td>
                                </tr>
                              ))
                            )}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  </div>
                )}

                {/* TAB 2: IMMUTABLE USER ACTIVITY HISTORY */}
                {userProfileTab === 'activity' && (
                  <div className="flex flex-col gap-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="text-xs text-[#465066] dark:text-[#B4BDD0] inline-flex items-center gap-2">
                        <ShieldCheck className="w-4 h-4 text-[#166A2D] dark:text-[#6EE792] shrink-0" />
                        <span>
                          Immutable Audit Trail — Activity records are append-only and protected
                          against unauthorized editing or deletion.
                        </span>
                      </div>

                      <div className="flex items-center gap-2 text-xs">
                        <select
                          value={activityTypeFilter}
                          onChange={(e) => {
                            setActivityTypeFilter(e.target.value as 'all' | UserActivityType);
                            setActivityPage(1);
                          }}
                          aria-label="Filter user activity by event type"
                          className="min-h-[36px] px-2.5 rounded-lg border border-black/[0.07] dark:border-white/[0.12] bg-[#F5F6FA] dark:bg-[#191E29]"
                        >
                          <option value="all">All Activity Types</option>
                          {(Object.keys(ACTIVITY_TYPE_LABELS) as UserActivityType[]).map((t) => (
                            <option key={t} value={t}>
                              {ACTIVITY_TYPE_LABELS[t]}
                              {activityData?.typeCounts?.[t]
                                ? ` (${activityData.typeCounts[t]})`
                                : ''}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          onClick={() =>
                            void loadSelectedUserActivity(
                              selectedUser.id,
                              activityTypeFilter,
                              activityPage
                            )
                          }
                          className="min-h-[36px] px-3 rounded-lg border border-black/[0.07] dark:border-white/[0.12] font-semibold inline-flex items-center gap-1"
                        >
                          <RefreshCw
                            className={`w-3.5 h-3.5 ${loadingActivity ? 'animate-spin' : ''}`}
                          />
                          <span>Refresh</span>
                        </button>
                      </div>
                    </div>

                    <div className="rounded-xl border border-black/[0.07] dark:border-white/[0.12] overflow-x-auto">
                      <table className="w-full text-left text-xs border-collapse">
                        <thead>
                          <tr className="border-b border-black/[0.07] dark:border-white/[0.12] bg-[#F5F6FA] dark:bg-[#181C27] text-[#465066] dark:text-[#B4BDD0]">
                            <th className="py-2.5 px-3">Timestamp</th>
                            <th className="py-2.5 px-3">Activity</th>
                            <th className="py-2.5 px-3">Details</th>
                            <th className="py-2.5 px-3">Version / Device</th>
                            <th className="py-2.5 px-3">IP (Masked)</th>
                          </tr>
                        </thead>
                        <tbody>
                          {loadingActivity && !activityData ? (
                            <tr>
                              <td colSpan={5} className="py-6 text-center text-[#465066] dark:text-[#B4BDD0]">
                                Loading user activity history...
                              </td>
                            </tr>
                          ) : !activityData || activityData.activities.length === 0 ? (
                            <tr>
                              <td colSpan={5} className="py-6 text-center text-[#465066] dark:text-[#B4BDD0]">
                                No activity events match the selected filter.
                              </td>
                            </tr>
                          ) : (
                            activityData.activities.map((ev) => (
                              <tr
                                key={ev.id}
                                className="border-b border-[#EEF1F6] dark:border-[#1E2433] hover:bg-[#F7F8FC] dark:hover:bg-[#161A24]"
                              >
                                <td className="py-2.5 px-3 font-mono tabular-nums whitespace-nowrap text-xs">
                                  {formatDateTime(ev.timestamp)}
                                </td>
                                <td className="py-2.5 px-3 whitespace-nowrap">
                                  <SecurityBadge
                                    status={getActivityTypeTone(ev.type)}
                                    label={ACTIVITY_TYPE_LABELS[ev.type] || ev.action}
                                  />
                                </td>
                                <td className="py-2.5 px-3 max-w-md">{ev.details}</td>
                                <td className="py-2.5 px-3 whitespace-nowrap">
                                  <span className="font-mono font-semibold">
                                    v{ev.appVersion || selectedUser.installedVersion}
                                  </span>{' '}
                                  · {ev.deviceType || 'Desktop'}
                                  {ev.osInfo ? ` (${ev.osInfo})` : ''}
                                </td>
                                <td className="py-2.5 px-3 font-mono text-xs">
                                  {ev.ipMasked || '—'}
                                </td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    </div>

                    {/* Activity History Pagination Controls */}
                    {activityData && activityData.total > 0 && (
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#465066] dark:text-[#B4BDD0]">
                        <span className="tabular-nums">
                          Showing {(activityData.page - 1) * activityData.pageSize + 1}–
                          {Math.min(
                            activityData.page * activityData.pageSize,
                            activityData.total
                          )}{' '}
                          of {activityData.total} activity records
                        </span>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={activityPage <= 1 || loadingActivity}
                            onClick={() => setActivityPage((p) => Math.max(1, p - 1))}
                            className="min-h-[32px] px-3 rounded-lg border border-black/[0.07] dark:border-white/[0.12] font-semibold disabled:opacity-45"
                          >
                            Previous
                          </button>
                          <span className="px-2 font-mono tabular-nums">
                            Page {activityData.page} / {activityData.totalPages}
                          </span>
                          <button
                            type="button"
                            disabled={
                              activityPage >= activityData.totalPages || loadingActivity
                            }
                            onClick={() =>
                              setActivityPage((p) => Math.min(activityData.totalPages, p + 1))
                            }
                            className="min-h-[32px] px-3 rounded-lg border border-black/[0.07] dark:border-white/[0.12] font-semibold disabled:opacity-45"
                          >
                            Next
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            ) : (
              <div className="rounded-xl ios-glass p-4 flex flex-col gap-4">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="border-b border-black/[0.07] dark:border-white/[0.12] text-[#465066] dark:text-[#B4BDD0]">
                        <th className="py-2.5 pr-3">User ID</th>
                        <th className="py-2.5 pr-3">Name</th>
                        <th className="py-2.5 pr-3">Email Address</th>
                        <th className="py-2.5 pr-3">Created</th>
                        <th className="py-2.5 pr-3">Last Login / Logout</th>
                        <th className="py-2.5 pr-3">Method</th>
                        <th className="py-2.5 pr-3">Status</th>
                        <th className="py-2.5 pr-3">App Version & Device</th>
                        <th className="py-2.5 pr-3 text-right">Profile</th>
                      </tr>
                    </thead>
                    <tbody>
                      {loadingUsersDir && !usersDirectory ? (
                        <tr>
                          <td colSpan={9} className="py-8 text-center text-[#465066] dark:text-[#B4BDD0]">
                            Loading registered users...
                          </td>
                        </tr>
                      ) : (usersDirectory?.users || []).length === 0 ? (
                        <tr>
                          <td colSpan={9} className="py-8 text-center text-[#465066] dark:text-[#B4BDD0]">
                            <p>No users match your search or filter criteria.</p>
                            {(userSearch ||
                              statusFilter !== 'all' ||
                              regWindowFilter !== 'all' ||
                              versionFilter !== 'all' ||
                              deviceFilter !== 'all' ||
                              updateFilter !== 'all') && (
                              <button
                                type="button"
                                onClick={() => {
                                  setUserSearch('');
                                  setStatusFilter('all');
                                  setRegWindowFilter('all');
                                  setVersionFilter('all');
                                  setDeviceFilter('all');
                                  setUpdateFilter('all');
                                  setUsersPage(1);
                                }}
                                className="mt-2 px-3 py-1.5 rounded-lg border border-black/[0.08] dark:border-white/[0.12] text-xs font-semibold text-[#157A33] dark:text-[#5CE087]"
                              >
                                Reset Filters
                              </button>
                            )}
                          </td>
                        </tr>
                      ) : (
                        (usersDirectory?.users || []).map((u) => (
                          <tr
                            key={u.id}
                            className="border-b border-[#EEF1F6] dark:border-[#1E2433] hover:bg-[#F7F8FC] dark:hover:bg-[#161A24]"
                          >
                            <td className="py-2.5 pr-3 font-mono text-xs whitespace-nowrap">
                              {u.id}
                            </td>
                            <td className="py-2.5 pr-3 font-bold whitespace-nowrap">{u.name}</td>
                            <td className="py-2.5 pr-3">{u.email}</td>
                            <td className="py-2.5 pr-3 font-mono tabular-nums text-xs whitespace-nowrap">
                              {formatDateTime(u.createdAt)}
                            </td>
                            <td className="py-2.5 pr-3 font-mono tabular-nums text-xs whitespace-nowrap">
                              <div>In: {formatDateTime(u.lastLoginAt)}</div>
                              <div className="text-[#465066] dark:text-[#B4BDD0]">
                                Out: {formatDateTime(u.lastLogoutAt)}
                              </div>
                            </td>
                            <td className="py-2.5 pr-3 whitespace-nowrap">
                              {u.loginMethod || 'Email'}
                            </td>
                            <td className="py-2.5 pr-3 whitespace-nowrap">
                              <SecurityBadge
                                status={
                                  u.status === 'active'
                                    ? 'secure'
                                    : u.status === 'inactive'
                                    ? 'warning'
                                    : 'critical'
                                }
                                label={formatUserStatusLabel(u.status)}
                              />
                            </td>
                            <td className="py-2.5 pr-3 whitespace-nowrap">
                              <span className="font-mono font-bold">v{u.installedVersion}</span>
                              <p className="text-xs text-[#465066] dark:text-[#B4BDD0]">
                                {u.deviceDetails?.deviceType || 'Desktop'} ·{' '}
                                {u.deviceDetails?.osInfo || 'Unknown'}
                              </p>
                            </td>
                            <td className="py-2.5 pr-3 text-right whitespace-nowrap">
                              <button
                                type="button"
                                onClick={() => setSelectedUserId(u.id)}
                                className="min-h-[32px] px-3 rounded-lg bg-[#189942]/12 dark:bg-[#24B856]/20 text-[#157A33] dark:text-[#5CE087] font-semibold"
                              >
                                View Profile
                              </button>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>

                {/* Server-Backed Pagination Footer */}
                {usersDirectory && usersDirectory.total > 0 && (
                  <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#EDF0F5] dark:border-[#212736] text-xs text-[#465066] dark:text-[#B4BDD0]">
                    <div className="flex items-center gap-3">
                      <span className="tabular-nums">
                        Showing {(usersDirectory.page - 1) * usersDirectory.pageSize + 1}–
                        {Math.min(
                          usersDirectory.page * usersDirectory.pageSize,
                          usersDirectory.total
                        )}{' '}
                        of {usersDirectory.total} users
                      </span>
                      <select
                        value={usersPageSize}
                        onChange={(e) => {
                          setUsersPageSize(Number(e.target.value));
                          setUsersPage(1);
                        }}
                        aria-label="Users per page"
                        className="min-h-[30px] px-2 rounded-lg border border-black/[0.07] dark:border-white/[0.12] bg-[#F5F6FA] dark:bg-[#191E29]"
                      >
                        <option value={12}>12 / page</option>
                        <option value={25}>25 / page</option>
                        <option value={50}>50 / page</option>
                      </select>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={usersPage <= 1 || loadingUsersDir}
                        onClick={() => setUsersPage((p) => Math.max(1, p - 1))}
                        className="min-h-[32px] px-3 rounded-lg border border-black/[0.07] dark:border-white/[0.12] font-semibold disabled:opacity-45"
                      >
                        Previous
                      </button>
                      <span className="px-2 font-mono tabular-nums">
                        Page {usersDirectory.page} / {usersDirectory.totalPages}
                      </span>
                      <button
                        type="button"
                        disabled={usersPage >= usersDirectory.totalPages || loadingUsersDir}
                        onClick={() =>
                          setUsersPage((p) => Math.min(usersDirectory.totalPages, p + 1))
                        }
                        className="min-h-[32px] px-3 rounded-lg border border-black/[0.07] dark:border-white/[0.12] font-semibold disabled:opacity-45"
                      >
                        Next
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* Create User Modal */}
        {showCreateUserModal && (
          <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
            <form
              onSubmit={(e) => void handleCreateUserSubmit(e)}
              className="w-full max-w-md rounded-2xl bg-white dark:bg-[#141720] border border-black/[0.07] dark:border-white/[0.12] p-5 flex flex-col gap-3 shadow-2xl"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-base font-bold">Create Normal User Account</h3>
                <button
                  type="button"
                  onClick={() => setShowCreateUserModal(false)}
                  className="p-1 text-[#465066] dark:text-[#B4BDD0]"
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
                className="min-h-[42px] px-3 rounded-xl border border-[#DCE2EC] dark:border-[#2A3347] bg-[#F5F6FA] dark:bg-[#191E29] text-sm"
              />
              <input
                type="email"
                required
                placeholder="Email Address"
                value={newUserEmail}
                onChange={(e) => setNewUserEmail(e.target.value)}
                className="min-h-[42px] px-3 rounded-xl border border-[#DCE2EC] dark:border-[#2A3347] bg-[#F5F6FA] dark:bg-[#191E29] text-sm"
              />
              <input
                type="password"
                required
                placeholder="Strong Password (8+ chars, A-Z, a-z, 0-9, !@#)"
                value={newUserPassword}
                onChange={(e) => setNewUserPassword(e.target.value)}
                className="min-h-[42px] px-3 rounded-xl border border-[#DCE2EC] dark:border-[#2A3347] bg-[#F5F6FA] dark:bg-[#191E29] text-sm"
              />
              <select
                value={newUserStatus}
                onChange={(e) => setNewUserStatus(e.target.value as UserAccountStatus)}
                className="min-h-[42px] px-3 rounded-xl border border-[#DCE2EC] dark:border-[#2A3347] bg-[#F5F6FA] dark:bg-[#191E29] text-sm"
              >
                <option value="active">Status: Active</option>
                <option value="inactive">Status: Inactive</option>
                <option value="suspended">Status: Blocked</option>
              </select>
              <button
                type="submit"
                className="min-h-[44px] rounded-xl ios-btn-primary text-white text-sm font-bold"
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
              className="rounded-2xl ios-glass p-5 grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs"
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
                  className="min-h-[40px] px-3 rounded-xl border border-black/[0.07] dark:border-white/[0.12] bg-[#F5F6FA] dark:bg-[#191E29] font-mono"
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
                  className="min-h-[40px] px-3 rounded-xl border border-black/[0.07] dark:border-white/[0.12] bg-[#F5F6FA] dark:bg-[#191E29] font-mono"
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
                  className="min-h-[40px] px-3 rounded-xl border border-black/[0.07] dark:border-white/[0.12] bg-[#F5F6FA] dark:bg-[#191E29] font-mono"
                />
              </label>

              <div className="rounded-xl bg-[#F5F6FA] dark:bg-[#181C27] border border-black/[0.07] dark:border-white/[0.12] p-3 flex flex-col justify-center">
                <span className="text-xs text-[#465066] dark:text-[#B4BDD0]">Build / Commit / Previous</span>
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
                  className="p-3 rounded-xl border border-black/[0.07] dark:border-white/[0.12] bg-[#F5F6FA] dark:bg-[#191E29]"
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
                  className="p-3 rounded-xl border border-black/[0.07] dark:border-white/[0.12] bg-[#F5F6FA] dark:bg-[#191E29]"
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
                  className="min-h-[40px] px-3 rounded-xl border border-black/[0.07] dark:border-white/[0.12] bg-[#F5F6FA] dark:bg-[#191E29]"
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
                  className="min-h-[40px] px-3 rounded-xl border border-black/[0.07] dark:border-white/[0.12] bg-[#F5F6FA] dark:bg-[#191E29]"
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
                    className="w-4 h-4 accent-[#D70015]"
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
                    className="w-4 h-4 accent-[#16A34A]"
                  />
                  <span>Broadcast Update Notification</span>
                </label>
              </div>

              {releaseForm.isMandatory && (
                <label className="flex flex-col gap-1 sm:col-span-2">
                  <span className="font-semibold text-[#B80F1E] dark:text-[#FF8A82]">Mandatory Security Reason</span>
                  <input
                    type="text"
                    value={releaseForm.mandatoryReason}
                    onChange={(e) =>
                      setReleaseForm((p) => ({ ...p, mandatoryReason: e.target.value }))
                    }
                    placeholder="Reason displayed to users on mandatory update screen"
                    className="min-h-[40px] px-3 rounded-xl border border-[#FF3B30]/34 dark:border-[#FF453A]/38 bg-[#FF3B30]/10 dark:bg-[#FF453A]/16 text-[#8F0A16] dark:text-[#FFB3AD]"
                  />
                </label>
              )}

              <div className="sm:col-span-2">
                <button
                  type="submit"
                  className="min-h-[42px] px-5 rounded-xl ios-btn-primary text-white font-bold"
                >
                  Save & Publish Release
                </button>
              </div>
            </form>

            {/* Users Who Have Not Updated */}
            <div className="rounded-2xl ios-glass p-5 overflow-x-auto">
              <h3 className="text-sm font-bold mb-3">
                Users Who Have Not Updated ({usersNotUpdated.length})
              </h3>
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-black/[0.08] dark:border-white/[0.12] text-[#465066] dark:text-[#B4BDD0]">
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
                      <td colSpan={5} className="py-5 text-center text-[#157A33] dark:text-[#5CE087] font-semibold">
                        All registered users are running the latest version!
                      </td>
                    </tr>
                  ) : (
                    usersNotUpdated.map((u) => (
                      <tr key={u.id} className="border-b border-[#EEF1F6] dark:border-[#1E2433]">
                        <td className="py-2 pr-3">
                          <button
                            type="button"
                            onClick={() => {
                              setSection('users');
                              setSelectedUserId(u.id);
                            }}
                            className="font-semibold text-[#157A33] dark:text-[#5CE087] hover:underline text-left"
                          >
                            {u.name} ({u.email})
                          </button>
                        </td>
                        <td className="py-2 pr-3 font-mono font-bold text-[#B80F1E] dark:text-[#FF8A82]">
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
                  className="rounded-2xl ios-glass p-4 flex flex-col gap-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <strong className="text-sm">{chk.label}</strong>
                    <SecurityBadge status={chk.status} label={chk.statusText} />
                  </div>
                  <p className="text-xs text-[#465066] dark:text-[#B4BDD0]">{chk.detail}</p>
                </div>
              ))}
            </div>

            {/* Active Sessions Monitoring */}
            <div className="rounded-2xl ios-glass p-5 overflow-x-auto">
              <h3 className="text-sm font-bold mb-3">
                Active Sessions Monitoring ({dashboard.activeSessions.length})
              </h3>
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-black/[0.08] dark:border-white/[0.12] text-[#465066] dark:text-[#B4BDD0]">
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
                      <td colSpan={6} className="py-4 text-center text-[#465066] dark:text-[#B4BDD0]">
                        No active sessions.
                      </td>
                    </tr>
                  ) : (
                    dashboard.activeSessions.map((s) => (
                      <tr key={s.sessionPrefix} className="border-b border-[#EEF1F6] dark:border-[#1E2433]">
                        <td className="py-2 pr-3">
                          <p className="font-semibold">{s.userName}</p>
                          <p className="text-xs text-[#465066] dark:text-[#B4BDD0]">{s.email}</p>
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
                            className="px-2.5 py-1 rounded-lg bg-[#FF3B30]/14 dark:bg-[#FF453A]/20 text-[#B80F1E] dark:text-[#FF8A82] font-semibold"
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
            <div className="rounded-2xl ios-glass p-5 overflow-x-auto">
              <h3 className="text-sm font-bold mb-3">Login History, Failed Attempts & Suspicious Activity</h3>
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-black/[0.08] dark:border-white/[0.12] text-[#465066] dark:text-[#B4BDD0]">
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
                      <td colSpan={6} className="py-4 text-center text-[#465066] dark:text-[#B4BDD0]">
                        No login events recorded yet.
                      </td>
                    </tr>
                  ) : (
                    dashboard.loginActivity.map((l) => (
                      <tr
                        key={l.id}
                        className={`border-b border-[#EEF1F6] dark:border-[#1E2433] ${
                          l.suspicious ? 'bg-[#FF3B30]/10 dark:bg-[#FF453A]/14' : ''
                        }`}
                      >
                        <td className="py-2 pr-3">{formatDateTime(l.timestamp)}</td>
                        <td className="py-2 pr-3">
                          <p className="font-semibold">{l.userName}</p>
                          <p className="text-xs text-[#465066] dark:text-[#B4BDD0]">{l.email}</p>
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
                              className="ml-2 px-2 py-0.5 rounded bg-[#D70015] hover:bg-[#B80F1E] dark:bg-[#FF453A] dark:hover:bg-[#FF5E55] text-white text-xs font-bold"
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

            <div className="rounded-2xl ios-glass p-5 overflow-x-auto">
              <h3 className="text-sm font-bold mb-3">
                Security Event Logs & Unauthorized Access Attempts
              </h3>
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-black/[0.08] dark:border-white/[0.12] text-[#465066] dark:text-[#B4BDD0]">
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
                      <td colSpan={5} className="py-5 text-center text-[#465066] dark:text-[#B4BDD0]">
                        No security alerts recorded yet.
                      </td>
                    </tr>
                  ) : (
                    dashboard.securityEvents.map((ev) => (
                      <tr key={ev.id} className="border-b border-[#EEF1F6] dark:border-[#1E2433]">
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
              <p className="text-xs text-[#465066] dark:text-[#B4BDD0]">
                Public administrator registration is disabled. Administrator identity and RBAC
                checks are enforced strictly on the server.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5 text-xs">
              <div className="rounded-2xl ios-glass p-4 space-y-1">
                <span className="text-[#465066] dark:text-[#B4BDD0]">Authorized Administrator</span>
                <p className="text-sm font-bold">{authStatus.adminProfile?.name}</p>
                <p className="font-mono text-[#157A33] dark:text-[#5CE087]">
                  {authStatus.adminProfile?.email}
                </p>
              </div>
              <div className="rounded-2xl ios-glass p-4 space-y-1">
                <span className="text-[#465066] dark:text-[#B4BDD0]">Role & 2FA PIN Status</span>
                <p className="text-sm font-bold">Server-Verified Administrator</p>
                <SecurityBadge
                  status={authStatus.pinRequired ? 'secure' : 'warning'}
                  label={authStatus.pinRequired ? '2FA PIN Enforced' : 'PIN Recommended'}
                />
              </div>
              <div className="rounded-2xl ios-glass p-4 space-y-1">
                <span className="text-[#465066] dark:text-[#B4BDD0]">Public Admin Sign-Up</span>
                <p className="text-sm font-bold">Disabled (Closed Gate)</p>
                <span className="text-xs text-[#465066] dark:text-[#B4BDD0]">
                  Only server-authorized email can access /admin.
                </span>
              </div>
            </div>

            <div className="rounded-2xl ios-glass p-5 overflow-x-auto">
              <h3 className="text-sm font-bold mb-3">Server Secrets & API Key Inventory (Masked)</h3>
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-black/[0.08] dark:border-white/[0.12] text-[#465066] dark:text-[#B4BDD0]">
                    <th className="py-2 pr-3">Secret Name</th>
                    <th className="py-2 pr-3">Scope</th>
                    <th className="py-2 pr-3">Masked Value</th>
                    <th className="py-2 pr-3">Last Rotated</th>
                    <th className="py-2 pr-3">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {dashboard.secrets.map((sec) => (
                    <tr key={sec.id} className="border-b border-[#EEF1F6] dark:border-[#1E2433]">
                      <td className="py-2.5 pr-3">
                        <p className="font-mono font-bold">{sec.name}</p>
                        <p className="text-xs text-[#465066] dark:text-[#B4BDD0]">{sec.description}</p>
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
                                className="px-2.5 py-1 rounded ios-btn-primary text-white font-semibold"
                              >
                                Rotate
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setSecretInputId(sec.id)}
                              className="px-2.5 py-1 rounded-lg border border-[#189942]/30 dark:border-[#5CE087]/35 text-[#157A33] dark:text-[#5CE087] font-semibold"
                            >
                              Rotate Key
                            </button>
                          )
                        ) : (
                          <span className="text-xs text-[#465066] dark:text-[#B4BDD0]">Env Managed</span>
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
              className="rounded-2xl ios-glass p-5 flex flex-col gap-3 text-xs"
            >
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <select
                  value={notifyType}
                  onChange={(e) => setNotifyType(e.target.value as BroadcastNotificationType)}
                  className="min-h-[40px] px-3 rounded-xl border border-black/[0.07] dark:border-white/[0.12] bg-[#F5F6FA] dark:bg-[#191E29]"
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
                  className="sm:col-span-2 min-h-[40px] px-3 rounded-xl border border-black/[0.07] dark:border-white/[0.12] bg-[#F5F6FA] dark:bg-[#191E29]"
                />
              </div>
              <textarea
                rows={2}
                required
                value={notifyBody}
                onChange={(e) => setNotifyBody(e.target.value)}
                placeholder="Write message shown to users..."
                className="p-3 rounded-xl border border-black/[0.07] dark:border-white/[0.12] bg-[#F5F6FA] dark:bg-[#191E29]"
              />
              <button
                type="submit"
                className="min-h-[40px] px-5 rounded-xl ios-btn-primary text-white font-bold self-start"
              >
                Send Broadcast Notification
              </button>
            </form>

            <div className="rounded-2xl ios-glass p-5 space-y-2.5">
              <h3 className="text-sm font-bold">Recent Broadcasts</h3>
              {dashboard.notificationsFeed.map((ev) => (
                <div
                  key={ev.id}
                  className="rounded-xl border border-black/[0.07] dark:border-white/[0.12] p-3 flex items-start justify-between gap-3 text-xs"
                >
                  <div>
                    <span className="font-mono uppercase text-xs px-2 py-0.5 rounded bg-[#E8F8EE] text-[#157A33] dark:text-[#5CE087] font-bold">
                      {ev.type.replace(/_/g, ' ')}
                    </span>
                    <p className="font-bold mt-1">{ev.title}</p>
                    <p className="text-[#465066] dark:text-[#B4BDD0] mt-0.5">{ev.body}</p>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      await deleteAdminNotification(ev.id);
                      await loadDashboardData();
                    }}
                    className="p-1.5 text-[#B80F1E] dark:text-[#FF8A82]"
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
            <div className="rounded-2xl ios-glass p-5 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-black/[0.08] dark:border-white/[0.12] text-[#465066] dark:text-[#B4BDD0]">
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
                    <tr key={log.id} className="border-b border-[#EEF1F6] dark:border-[#1E2433]">
                      <td className="py-2 pr-3">{formatDateTime(log.timestamp)}</td>
                      <td className="py-2 pr-3">
                        <p className="font-semibold">{log.actorName}</p>
                        <p className="text-xs font-mono text-[#465066] dark:text-[#B4BDD0]">{log.adminId}</p>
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
              className="rounded-2xl ios-glass p-5 flex flex-col gap-4 text-xs"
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
                    className="min-h-[40px] px-3 rounded-xl border border-black/[0.07] dark:border-white/[0.12] bg-[#F5F6FA] dark:bg-[#191E29]"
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
                    className="min-h-[40px] px-3 rounded-xl border border-black/[0.07] dark:border-white/[0.12] bg-[#F5F6FA] dark:bg-[#191E29]"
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
                    className="min-h-[40px] px-3 rounded-xl border border-black/[0.07] dark:border-white/[0.12] bg-[#F5F6FA] dark:bg-[#191E29]"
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
                    className="min-h-[40px] px-3 rounded-xl border border-black/[0.07] dark:border-white/[0.12] bg-[#F5F6FA] dark:bg-[#191E29] font-mono"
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
                  className="w-4 h-4 accent-[#16A34A]"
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
                  className="w-4 h-4 accent-[#16A34A]"
                />
                <span>Collect Anonymous App Version & Device Compatibility Telemetry</span>
              </label>

              <button
                type="submit"
                className="min-h-[42px] px-5 rounded-xl ios-btn-primary text-white font-bold self-start"
              >
                Save Security Settings
              </button>
            </form>
          </div>
        )}
        <AppFooter className="mt-auto pt-4" />
      </main>
    </div>
  );
}
