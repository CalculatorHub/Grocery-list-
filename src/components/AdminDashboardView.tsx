import { FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import { signInWithPopup } from 'firebase/auth';
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  Bell,
  CheckCircle2,
  ClipboardList,
  KeyRound,
  LayoutDashboard,
  Lock,
  LogOut,
  Menu,
  RefreshCw,
  Rocket,
  Search,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserX,
  Users,
  X,
} from 'lucide-react';
import { auth, googleProvider } from '../firebase';
import {
  adminClaimFirstRunKey,
  adminLogout,
  adminSignInWithGoogle,
  adminSignInWithKey,
  broadcastAdminNotification,
  deleteAdminNotification,
  fetchAdminAuthStatus,
  fetchAdminDashboard,
  publishAdminRelease,
  revokeUserSessionsAdmin,
  rotateAdminVaultSecret,
  terminateSessionAdmin,
  updateAdminSystemSettings,
  updateAdminUserStatus,
} from '../services/apiClient';
import {
  AdminAuthStatus,
  AdminDashboardData,
  AdminSystemSettings,
  ReleaseConfigPayload,
  SecurityIndicatorStatus,
} from '../types/appSecurity';

type AdminSection =
  | 'overview'
  | 'tracker'
  | 'users'
  | 'logins'
  | 'security'
  | 'api'
  | 'updates'
  | 'notifications'
  | 'logs'
  | 'settings';

const NAV_ITEMS: Array<{ id: AdminSection; label: string; Icon: typeof LayoutDashboard }> = [
  { id: 'overview', label: 'Overview', Icon: LayoutDashboard },
  { id: 'tracker', label: 'Application Tracker', Icon: Activity },
  { id: 'users', label: 'User Management', Icon: Users },
  { id: 'logins', label: 'Login Activity', Icon: UserCheck },
  { id: 'security', label: 'Security Monitoring', Icon: ShieldCheck },
  { id: 'api', label: 'API Management', Icon: KeyRound },
  { id: 'updates', label: 'Application Updates', Icon: Rocket },
  { id: 'notifications', label: 'Notifications', Icon: Bell },
  { id: 'logs', label: 'Admin Activity Logs', Icon: ClipboardList },
  { id: 'settings', label: 'Settings', Icon: Settings },
];

function StatusBadge({
  status,
  label,
}: {
  status: SecurityIndicatorStatus;
  label: string;
}) {
  if (status === 'secure') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#16A34A] dark:text-[#4ade80]">
        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span>{label}</span>
      </span>
    );
  }
  if (status === 'critical') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#DC2626] dark:text-[#f87171]">
        <ShieldAlert className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span>{label}</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#D97706] dark:text-[#fbbf24]">
      <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
}

function formatTs(iso: string | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function AdminDashboardView() {
  const [authStatus, setAuthStatus] = useState<AdminAuthStatus | null>(null);
  const [loadingAuth, setLoadingAuth] = useState(true);
  const [accessKeyInput, setAccessKeyInput] = useState('');
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState('');

  const [section, setSection] = useState<AdminSection>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [data, setData] = useState<AdminDashboardData | null>(null);
  const [loadingData, setLoadingData] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  // Filters & Interactive Forms
  const [userSearch, setUserSearch] = useState('');
  const [userStatusFilter, setUserStatusFilter] = useState<'all' | 'active' | 'blocked'>('all');
  const [blockingUserId, setBlockingUserId] = useState<string | null>(null);
  const [blockReason, setBlockReason] = useState('');
  const [loginFilter, setLoginFilter] = useState<'all' | 'success' | 'failed'>('all');

  const [releaseForm, setReleaseForm] = useState<ReleaseConfigPayload>({
    currentVersion: '2.1.0',
    minSupportedVersion: '2.0.0',
    isMandatory: false,
    mandatoryReason: '',
    releaseNotesEn: '',
    releaseNotesTe: '',
    announcementTitle: '',
    announcementBody: '',
    apkDownloadUrl: '',
    apkSha256: '',
  });
  const [publishNotifyFlag, setPublishNotifyFlag] = useState(true);
  const [publishing, setPublishing] = useState(false);

  const [notifTitle, setNotifTitle] = useState('');
  const [notifBody, setNotifBody] = useState('');
  const [notifType, setNotifType] = useState<'announcement' | 'optional_update' | 'mandatory_update'>(
    'announcement'
  );
  const [sendingNotif, setSendingNotif] = useState(false);

  const [rotatingId, setRotatingId] = useState<string | null>(null);
  const [customSecretDrafts, setCustomSecretDrafts] = useState<Record<string, string>>({});

  const [settingsForm, setSettingsForm] = useState<AdminSystemSettings>({
    userSessionTimeoutMinutes: 60,
    adminSessionTimeoutMinutes: 15,
    rateLimitMaxPerWindow: 25,
    enforceHttpsInProd: true,
    enableUsageTelemetry: true,
  });
  const [savingSettings, setSavingSettings] = useState(false);

  const showNotice = useCallback((msg: string) => {
    setNotice(msg);
    setTimeout(() => {
      setNotice((prev) => (prev === msg ? null : prev));
    }, 3200);
  }, []);

  const loadDashboard = useCallback(async () => {
    setLoadingData(true);
    try {
      const payload = await fetchAdminDashboard();
      setData(payload);
      setReleaseForm({
        currentVersion: payload.releaseConfig.currentVersion,
        minSupportedVersion: payload.releaseConfig.minSupportedVersion,
        isMandatory: payload.releaseConfig.isMandatory,
        mandatoryReason: payload.releaseConfig.mandatoryReason || '',
        releaseNotesEn: payload.releaseConfig.releaseNotesEn || '',
        releaseNotesTe: payload.releaseConfig.releaseNotesTe || '',
        announcementTitle: payload.releaseConfig.announcementTitle || '',
        announcementBody: payload.releaseConfig.announcementBody || '',
        apkDownloadUrl: payload.releaseConfig.apkDownloadUrl || '',
        apkSha256: payload.releaseConfig.apkSha256 || '',
      });
      setSettingsForm(payload.systemSettings);
    } catch (error) {
      showNotice(error instanceof Error ? error.message : 'Unable to load dashboard data.');
    } finally {
      setLoadingData(false);
    }
  }, [showNotice]);

  const checkAdminSession = useCallback(async () => {
    setLoadingAuth(true);
    try {
      const status = await fetchAdminAuthStatus();
      setAuthStatus(status);
      if (status.authenticated) {
        await loadDashboard();
      }
    } catch {
      // ignore
    } finally {
      setLoadingAuth(false);
    }
  }, [loadDashboard]);

  useEffect(() => {
    void checkAdminSession();
  }, [checkAdminSession]);

  const handleGoogleAdminLogin = async () => {
    setAuthError('');
    setAuthBusy(true);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      const idToken = await cred.user.getIdToken();
      await adminSignInWithGoogle(idToken);
      await checkAdminSession();
      showNotice('Administrator authenticated via Google.');
    } catch (error) {
      setAuthError(
        error instanceof Error ? error.message : 'Google administrator verification failed.'
      );
    } finally {
      setAuthBusy(false);
    }
  };

  const handleAccessKeySubmit = async (e: FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setAuthBusy(true);
    try {
      if (authStatus?.needsFirstRunSetup) {
        await adminClaimFirstRunKey(accessKeyInput);
        showNotice('Admin access key saved and console unlocked.');
      } else {
        await adminSignInWithKey(accessKeyInput);
        showNotice('Administrator console unlocked.');
      }
      setAccessKeyInput('');
      await checkAdminSession();
    } catch (error) {
      setAuthError(error instanceof Error ? error.message : 'Authentication failed.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleAdminSignOut = async () => {
    await adminLogout();
    setData(null);
    await checkAdminSession();
    showNotice('Signed out from Admin Console.');
  };

  const handleToggleBlockUser = async (
    userId: string,
    targetStatus: 'active' | 'blocked',
    reason?: string
  ) => {
    try {
      await updateAdminUserStatus(userId, targetStatus, reason);
      setBlockingUserId(null);
      setBlockReason('');
      await loadDashboard();
      showNotice(
        targetStatus === 'blocked'
          ? 'User account suspended and active sessions terminated.'
          : 'User account reactivated.'
      );
    } catch (error) {
      showNotice(error instanceof Error ? error.message : 'Action failed.');
    }
  };

  const handleRevokeUserSessions = async (userId: string) => {
    try {
      const res = await revokeUserSessionsAdmin(userId);
      await loadDashboard();
      showNotice(`Terminated ${res.revokedCount} active session(s).`);
    } catch (error) {
      showNotice(error instanceof Error ? error.message : 'Unable to revoke sessions.');
    }
  };

  const handleTerminateSession = async (prefix: string) => {
    try {
      await terminateSessionAdmin(prefix);
      await loadDashboard();
      showNotice('Session terminated.');
    } catch (error) {
      showNotice(error instanceof Error ? error.message : 'Unable to terminate session.');
    }
  };

  const handlePublishRelease = async (e: FormEvent) => {
    e.preventDefault();
    setPublishing(true);
    try {
      await publishAdminRelease({
        ...releaseForm,
        publishNotification: publishNotifyFlag,
      });
      await loadDashboard();
      showNotice(`Release v${releaseForm.currentVersion} published to users.`);
    } catch (error) {
      showNotice(error instanceof Error ? error.message : 'Failed to publish release.');
    } finally {
      setPublishing(false);
    }
  };

  const handleSendNotification = async (e: FormEvent) => {
    e.preventDefault();
    setSendingNotif(true);
    try {
      await broadcastAdminNotification({
        title: notifTitle,
        body: notifBody,
        type: notifType,
      });
      setNotifTitle('');
      setNotifBody('');
      await loadDashboard();
      showNotice('Notification published to all users.');
    } catch (error) {
      showNotice(error instanceof Error ? error.message : 'Failed to send notification.');
    } finally {
      setSendingNotif(false);
    }
  };

  const handleDeleteNotification = async (id: string) => {
    try {
      await deleteAdminNotification(id);
      await loadDashboard();
      showNotice('Notification deleted.');
    } catch (error) {
      showNotice(error instanceof Error ? error.message : 'Unable to delete notification.');
    }
  };

  const handleRotateSecret = async (secretId: string) => {
    setRotatingId(secretId);
    try {
      const customVal = customSecretDrafts[secretId] || '';
      const res = await rotateAdminVaultSecret(secretId, customVal);
      setCustomSecretDrafts((prev) => ({ ...prev, [secretId]: '' }));
      await loadDashboard();
      showNotice(
        `Rotated ${res.secret.name} (masked preview: ${res.secret.maskedPreview}).`
      );
    } catch (error) {
      showNotice(error instanceof Error ? error.message : 'Failed to rotate secret.');
    } finally {
      setRotatingId(null);
    }
  };

  const handleSaveSettings = async (e: FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    try {
      await updateAdminSystemSettings(settingsForm);
      await loadDashboard();
      showNotice('System security & telemetry policies updated.');
    } catch (error) {
      showNotice(error instanceof Error ? error.message : 'Unable to save settings.');
    } finally {
      setSavingSettings(false);
    }
  };

  const filteredUsers = useMemo(() => {
    if (!data) return [];
    const q = userSearch.trim().toLowerCase();
    return data.users.filter((u) => {
      if (userStatusFilter !== 'all' && u.status !== userStatusFilter) return false;
      if (!q) return true;
      return (
        u.name.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.phone.toLowerCase().includes(q)
      );
    });
  }, [data, userSearch, userStatusFilter]);

  const filteredLogins = useMemo(() => {
    if (!data) return [];
    return data.loginActivity.filter((l) => {
      if (loginFilter === 'success') return l.outcome === 'success';
      if (loginFilter === 'failed') return l.outcome !== 'success';
      return true;
    });
  }, [data, loginFilter]);

  // =========================================================
  // RENDER: LOADING STATE
  // =========================================================
  if (loadingAuth) {
    return (
      <div className="min-h-screen bg-[#f8fafc] dark:bg-[#0b1117] flex items-center justify-center p-6 text-sm text-[#475569] dark:text-[#94a3b8]">
        Verifying administrator session...
      </div>
    );
  }

  // =========================================================
  // RENDER: DEDICATED ADMIN AUTHENTICATION GATE
  // =========================================================
  if (!authStatus?.authenticated) {
    return (
      <div className="min-h-screen bg-[#f8fafc] dark:bg-[#0b1117] text-[#0f172a] dark:text-[#f1f5f9] flex flex-col items-center justify-center p-4">
        <div className="w-full max-w-md bg-white dark:bg-[#111820] border border-[#e2e8f0] dark:border-[#1e293b] rounded-2xl p-6 sm:p-8 flex flex-col gap-5">
          <div className="flex items-center gap-3">
            <span className="w-11 h-11 rounded-xl bg-[#0f172a] text-white dark:bg-[#1e293b] inline-flex items-center justify-center shrink-0">
              <Lock className="w-5 h-5" aria-hidden="true" />
            </span>
            <div>
              <h1 className="text-lg font-bold tracking-tight">Mana Grocery Admin Console</h1>
              <p className="text-xs text-[#64748b] dark:text-[#94a3b8]">
                Restricted server-verified administrator access
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={authBusy}
            onClick={() => void handleGoogleAdminLogin()}
            className="min-h-[44px] w-full rounded-xl bg-white dark:bg-[#18222d] border border-[#cbd5e1] dark:border-[#334155] text-sm font-semibold inline-flex items-center justify-center gap-2 hover:bg-[#f1f5f9] dark:hover:bg-[#1e293b] transition-colors disabled:opacity-60"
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
            <span>Sign in with Authorized Google Account</span>
          </button>

          <p className="text-[11px] text-[#64748b] dark:text-[#94a3b8] text-center">
            Authorized identity:{' '}
            <span className="font-mono font-semibold">{authStatus?.authorizedEmailHint}</span>
          </p>

          <div className="flex items-center gap-2 text-xs text-[#64748b]">
            <span className="flex-1 h-px bg-[#e2e8f0] dark:bg-[#1e293b]" />
            <span>or server access key</span>
            <span className="flex-1 h-px bg-[#e2e8f0] dark:bg-[#1e293b]" />
          </div>

          <form onSubmit={(e) => void handleAccessKeySubmit(e)} className="flex flex-col gap-3">
            <label className="flex flex-col gap-1 text-xs font-semibold text-[#334155] dark:text-[#cbd5e1]">
              <span>
                {authStatus?.needsFirstRunSetup
                  ? 'Set Initial Admin Access Key (min 10 chars, letters + numbers)'
                  : 'Server Admin Access Key'}
              </span>
              <input
                type="password"
                required
                minLength={authStatus?.needsFirstRunSetup ? 10 : 4}
                value={accessKeyInput}
                onChange={(e) => setAccessKeyInput(e.target.value)}
                placeholder={
                  authStatus?.needsFirstRunSetup
                    ? 'Create strong admin access key...'
                    : 'Enter ADMIN_ACCESS_KEY...'
                }
                className="min-h-[42px] rounded-xl bg-[#f8fafc] dark:bg-[#0b1117] border border-[#cbd5e1] dark:border-[#334155] px-3 text-sm"
              />
            </label>

            {authError && (
              <p className="text-xs font-semibold text-[#DC2626] dark:text-[#f87171]">
                {authError}
              </p>
            )}

            <button
              type="submit"
              disabled={authBusy}
              className="min-h-[44px] w-full rounded-xl bg-[#0f172a] text-white dark:bg-[#16a34a] dark:text-white text-sm font-semibold hover:opacity-95 disabled:opacity-60"
            >
              {authBusy
                ? 'Verifying...'
                : authStatus?.needsFirstRunSetup
                ? 'Claim Key & Open Admin Dashboard'
                : 'Authenticate & Open Dashboard'}
            </button>
          </form>

          <div className="border-t border-[#e2e8f0] dark:border-[#1e293b] pt-3 flex items-center justify-between text-xs">
            <a
              href="/"
              className="inline-flex items-center gap-1.5 text-[#475569] dark:text-[#94a3b8] hover:underline"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Return to Mana Grocery App</span>
            </a>
          </div>
        </div>
      </div>
    );
  }

  const activeNav = NAV_ITEMS.find((n) => n.id === section) || NAV_ITEMS[0];
  const ov = data?.overview;

  return (
    <div className="min-h-screen bg-[#f8fafc] dark:bg-[#0b1117] text-[#0f172a] dark:text-[#f1f5f9] flex">
      {/* Desktop Sidebar (260px) */}
      <aside className="hidden lg:flex w-[260px] shrink-0 flex-col bg-white dark:bg-[#111820] border-r border-[#e2e8f0] dark:border-[#1e293b] sticky top-0 h-screen">
        <div className="h-16 px-5 border-b border-[#e2e8f0] dark:border-[#1e293b] flex items-center gap-2.5">
          <span className="w-8 h-8 rounded-lg bg-[#146c43] text-white inline-flex items-center justify-center shrink-0">
            <ShieldCheck className="w-4 h-4" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <p className="text-sm font-bold truncate">Mana Grocery Admin</p>
            <p className="text-[11px] text-[#64748b] dark:text-[#94a3b8] truncate">
              Control & Security
            </p>
          </div>
        </div>

        <nav className="flex-1 overflow-y-auto p-3 flex flex-col gap-1" aria-label="Admin sections">
          {NAV_ITEMS.map(({ id, label, Icon }) => {
            const active = section === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setSection(id)}
                className={`min-h-[40px] px-3 rounded-lg text-xs font-semibold flex items-center gap-2.5 text-left transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[#ecfdf3] text-[#146c43] dark:bg-[#143322] dark:text-[#4ade80]'
                    : 'text-[#475569] dark:text-[#94a3b8] hover:bg-[#f1f5f9] dark:hover:bg-[#18222d]'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span className="truncate">{label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-[#e2e8f0] dark:border-[#1e293b] flex flex-col gap-2">
          <div className="px-2 py-1 text-[11px] text-[#64748b] dark:text-[#94a3b8] truncate">
            Signed in: <strong className="text-[#0f172a] dark:text-[#f1f5f9]">{authStatus.adminProfile?.email}</strong>
          </div>
          <a
            href="/"
            className="min-h-[36px] px-3 rounded-lg border border-[#e2e8f0] dark:border-[#1e293b] text-xs font-semibold inline-flex items-center gap-2 text-[#475569] dark:text-[#cbd5e1] hover:bg-[#f1f5f9] dark:hover:bg-[#18222d]"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>View User App</span>
          </a>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div
          role="presentation"
          onClick={(e) => {
            if (e.target === e.currentTarget) setMobileMenuOpen(false);
          }}
          className="fixed inset-0 z-50 bg-black/50 lg:hidden flex"
        >
          <div className="w-64 bg-white dark:bg-[#111820] h-full p-4 flex flex-col gap-2 border-r border-[#e2e8f0] dark:border-[#1e293b]">
            <div className="flex items-center justify-between pb-3 border-b border-[#e2e8f0] dark:border-[#1e293b]">
              <span className="text-sm font-bold">Admin Navigation</span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="p-1.5 rounded-lg"
                aria-label="Close menu"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto flex flex-col gap-1">
              {NAV_ITEMS.map(({ id, label, Icon }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    setSection(id);
                    setMobileMenuOpen(false);
                  }}
                  className={`min-h-[40px] px-3 rounded-lg text-xs font-semibold flex items-center gap-2.5 text-left ${
                    section === id
                      ? 'bg-[#ecfdf3] text-[#146c43] dark:bg-[#143322] dark:text-[#4ade80]'
                      : 'text-[#475569] dark:text-[#94a3b8]'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{label}</span>
                </button>
              ))}
            </div>
            <a
              href="/"
              className="min-h-[38px] px-3 rounded-lg border border-[#e2e8f0] dark:border-[#1e293b] text-xs font-semibold inline-flex items-center gap-2"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>View User App</span>
            </a>
          </div>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar Contract: Breadcrumb Left, Max 2 Actions Right */}
        <header className="h-16 bg-white dark:bg-[#111820] border-b border-[#e2e8f0] dark:border-[#1e293b] px-4 sm:px-6 flex items-center justify-between gap-4 sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation"
              className="lg:hidden min-w-[40px] min-h-[40px] rounded-lg border border-[#e2e8f0] dark:border-[#1e293b] inline-flex items-center justify-center"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="text-xs sm:text-sm font-medium text-[#64748b] dark:text-[#94a3b8] truncate">
              <span>Mana Grocery</span>
              <span className="mx-1.5">/</span>
              <span>Admin</span>
              <span className="mx-1.5">/</span>
              <strong className="text-[#0f172a] dark:text-[#f1f5f9]">{activeNav.label}</strong>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void loadDashboard()}
              className="min-h-[38px] px-3 rounded-lg border border-[#e2e8f0] dark:border-[#334155] text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-[#f1f5f9] dark:hover:bg-[#18222d] whitespace-nowrap shrink-0"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingData ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
            <button
              type="button"
              onClick={() => void handleAdminSignOut()}
              className="min-h-[38px] px-3 rounded-lg bg-[#0f172a] text-white dark:bg-[#1e293b] text-xs font-semibold inline-flex items-center gap-1.5 hover:opacity-90 whitespace-nowrap shrink-0"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sign Out</span>
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 max-w-6xl w-full mx-auto flex flex-col gap-6">
          {notice && (
            <div
              role="status"
              className="rounded-xl bg-[#ecfdf3] dark:bg-[#143322] border border-[#bbf7d0] dark:border-[#24593a] px-4 py-2.5 text-xs font-semibold text-[#146c43] dark:text-[#4ade80]"
            >
              {notice}
            </div>
          )}

          {!data ? (
            <div className="py-12 text-center text-sm text-[#64748b]">Loading live telemetry...</div>
          ) : (
            <>
              {/* ================================================= */}
              {/* 1. OVERVIEW                                       */}
              {/* ================================================= */}
              {section === 'overview' && (
                <div className="flex flex-col gap-6">
                  <div>
                    <h2 className="text-xl font-bold tracking-tight">System Overview</h2>
                    <p className="text-xs text-[#64748b] dark:text-[#94a3b8] mt-0.5">
                      Live server metrics, user status, version state, and real security diagnostics
                    </p>
                  </div>

                  {/* 4-Column KPI Grid */}
                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                    <div className="bg-white dark:bg-[#111820] border border-[#e2e8f0] dark:border-[#1e293b] rounded-xl p-4">
                      <p className="text-xs text-[#64748b] dark:text-[#94a3b8]">Registered Users</p>
                      <p className="text-2xl font-bold font-mono tabular-nums mt-1">
                        {ov?.totalUsers ?? 0}
                      </p>
                      <p className="text-[11px] text-[#64748b] mt-1 tabular-nums">
                        {ov?.activeUsers ?? 0} active · {ov?.inactiveUsers ?? 0} inactive
                      </p>
                    </div>

                    <div className="bg-white dark:bg-[#111820] border border-[#e2e8f0] dark:border-[#1e293b] rounded-xl p-4">
                      <p className="text-xs text-[#64748b] dark:text-[#94a3b8]">App Downloads</p>
                      <p className="text-2xl font-bold font-mono tabular-nums mt-1">
                        {ov?.totalDownloads ?? 0}
                      </p>
                      <p className="text-[11px] text-[#64748b] mt-1 tabular-nums">
                        {ov?.pwaInstalls ?? 0} PWA · {ov?.apkDownloads ?? 0} APK
                      </p>
                    </div>

                    <div className="bg-white dark:bg-[#111820] border border-[#e2e8f0] dark:border-[#1e293b] rounded-xl p-4">
                      <p className="text-xs text-[#64748b] dark:text-[#94a3b8]">Latest Version</p>
                      <p className="text-2xl font-bold font-mono tabular-nums mt-1">
                        v{ov?.latestVersion}
                      </p>
                      <div className="mt-1">
                        <StatusBadge
                          status={
                            ov?.updateStatus === 'mandatory_enforced'
                              ? 'critical'
                              : ov?.updateStatus === 'update_available'
                              ? 'warning'
                              : 'secure'
                          }
                          label={
                            ov?.updateStatus === 'mandatory_enforced'
                              ? 'Mandatory Enforced'
                              : ov?.updateStatus === 'update_available'
                              ? 'Update Available'
                              : 'Up to Date'
                          }
                        />
                      </div>
                    </div>

                    <div className="bg-white dark:bg-[#111820] border border-[#e2e8f0] dark:border-[#1e293b] rounded-xl p-4">
                      <p className="text-xs text-[#64748b] dark:text-[#94a3b8]">Active Sessions</p>
                      <p className="text-2xl font-bold font-mono tabular-nums mt-1">
                        {ov?.activeSessionsCount ?? 0}
                      </p>
                      <p className="text-[11px] text-[#64748b] mt-1 tabular-nums">
                        {ov?.failedLoginsCount ?? 0} failed logins ·{' '}
                        {ov?.criticalSecurityAlertsCount ?? 0} critical alerts
                      </p>
                    </div>
                  </div>

                  {/* Real Security Health Summary */}
                  <div className="bg-white dark:bg-[#111820] border border-[#e2e8f0] dark:border-[#1e293b] rounded-xl p-5">
                    <h3 className="text-sm font-bold mb-3">Live Security & Configuration Status</h3>
                    <div className="divide-y divide-[#e2e8f0] dark:divide-[#1e293b]">
                      {data.securityChecks.map((chk) => (
                        <div
                          key={chk.id}
                          className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                        >
                          <div>
                            <p className="text-xs font-semibold">{chk.label}</p>
                            <p className="text-xs text-[#64748b] dark:text-[#94a3b8]">
                              {chk.detail}
                            </p>
                          </div>
                          <div className="shrink-0">
                            <StatusBadge status={chk.status} label={chk.statusText} />
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* ================================================= */}
              {/* 2. APPLICATION TRACKER                            */}
              {/* ================================================= */}
              {section === 'tracker' && (
                <div className="flex flex-col gap-5">
                  <div>
                    <h2 className="text-xl font-bold tracking-tight">Application Tracker</h2>
                    <p className="text-xs text-[#64748b] dark:text-[#94a3b8] mt-0.5">
                      Real user adoption, PWA/APK downloads, version rollout, and device activity
                    </p>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                    {[
                      { label: 'Total Users', value: ov?.totalUsers ?? 0 },
                      { label: 'Active Users', value: ov?.activeUsers ?? 0 },
                      { label: 'Inactive Users', value: ov?.inactiveUsers ?? 0 },
                      { label: 'Total Downloads', value: ov?.totalDownloads ?? 0 },
                      { label: 'Client Build', value: `v${ov?.installedAppVersion}` },
                      { label: 'Latest Release', value: `v${ov?.latestVersion}` },
                    ].map((stat) => (
                      <div
                        key={stat.label}
                        className="bg-white dark:bg-[#111820] border border-[#e2e8f0] dark:border-[#1e293b] rounded-xl p-3.5"
                      >
                        <p className="text-[11px] text-[#64748b] dark:text-[#94a3b8]">
                          {stat.label}
                        </p>
                        <p className="text-lg font-bold font-mono tabular-nums mt-1">
                          {stat.value}
                        </p>
                      </div>
                    ))}
                  </div>

                  <div className="bg-white dark:bg-[#111820] border border-[#e2e8f0] dark:border-[#1e293b] rounded-xl p-5 flex flex-col gap-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-bold">Release & Distribution Telemetry</h3>
                        <p className="text-xs text-[#64748b] dark:text-[#94a3b8]">
                          Last update published: {formatTs(ov?.lastUpdateDate)}
                        </p>
                      </div>
                      <StatusBadge
                        status={
                          ov?.updateStatus === 'mandatory_enforced'
                            ? 'critical'
                            : ov?.updateStatus === 'update_available'
                            ? 'warning'
                            : 'secure'
                        }
                        label={
                          ov?.updateStatus === 'mandatory_enforced'
                            ? 'Mandatory Update Active'
                            : ov?.updateStatus === 'update_available'
                            ? 'Update Available'
                            : 'All Clients Current'
                        }
                      />
                    </div>

                    {Object.keys(data.tracker.versionDistribution).length > 0 ? (
                      <div className="flex flex-col gap-2.5">
                        {Object.entries(data.tracker.versionDistribution).map(([ver, count]) => {
                          const total = Math.max(1, data.tracker.totalTrackedDevices);
                          const pct = Math.round((count / total) * 100);
                          return (
                            <div key={ver} className="text-xs">
                              <div className="flex justify-between font-mono tabular-nums mb-1">
                                <span className="font-semibold">v{ver}</span>
                                <span className="text-[#64748b]">
                                  {count} device(s) · {pct}%
                                </span>
                              </div>
                              <div className="w-full h-2 rounded-full bg-[#e2e8f0] dark:bg-[#1e293b] overflow-hidden">
                                <div
                                  className="h-full bg-[#146c43] dark:bg-[#22c55e]"
                                  style={{ width: `${pct}%` }}
                                />
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    ) : (
                      <p className="text-xs text-[#64748b]">
                        No devices have checked in yet. Telemetry populates as devices connect.
                      </p>
                    )}
                  </div>

                  <div className="bg-white dark:bg-[#111820] border border-[#e2e8f0] dark:border-[#1e293b] rounded-xl overflow-hidden">
                    <div className="px-5 py-3.5 border-b border-[#e2e8f0] dark:border-[#1e293b]">
                      <h3 className="text-sm font-bold">Tracked Devices</h3>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-[#f8fafc] dark:bg-[#161f29] text-[#64748b]">
                          <tr>
                            <th className="px-4 py-2.5 font-semibold">Device Hash</th>
                            <th className="px-4 py-2.5 font-semibold">Platform</th>
                            <th className="px-4 py-2.5 font-semibold">App Version</th>
                            <th className="px-4 py-2.5 font-semibold">Status</th>
                            <th className="px-4 py-2.5 font-semibold">Last Seen</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#e2e8f0] dark:divide-[#1e293b] font-mono tabular-nums">
                          {data.tracker.trackedDevices.length === 0 ? (
                            <tr>
                              <td colSpan={5} className="px-4 py-6 text-center text-[#64748b] font-sans">
                                No device check-ins recorded yet.
                              </td>
                            </tr>
                          ) : (
                            data.tracker.trackedDevices.map((d) => (
                              <tr key={d.deviceHash}>
                                <td className="px-4 py-2.5">{d.deviceHash}</td>
                                <td className="px-4 py-2.5 font-sans">{d.platform}</td>
                                <td className="px-4 py-2.5">v{d.version}</td>
                                <td className="px-4 py-2.5 font-sans">
                                  <StatusBadge
                                    status={d.active ? 'secure' : 'warning'}
                                    label={d.active ? 'Active' : 'Inactive'}
                                  />
                                </td>
                                <td className="px-4 py-2.5 font-sans">{formatTs(d.lastSeenAt)}</td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              )}

              {/* ================================================= */}
              {/* 3. USER MANAGEMENT                                */}
              {/* ================================================= */}
              {section === 'users' && (
                <div className="flex flex-col gap-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <h2 className="text-xl font-bold tracking-tight">User Management</h2>
                      <p className="text-xs text-[#64748b] mt-0.5">
                        View registered accounts, revoke active sessions, or suspend suspicious users
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <div className="relative">
                        <Search className="w-3.5 h-3.5 text-[#64748b] absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="search"
                          value={userSearch}
                          onChange={(e) => setUserSearch(e.target.value)}
                          placeholder="Search users..."
                          className="min-h-[36px] pl-8 pr-3 rounded-lg bg-white dark:bg-[#111820] border border-[#cbd5e1] dark:border-[#334155] text-xs"
                        />
                      </div>
                      <div className="flex rounded-lg bg-[#e2e8f0] dark:bg-[#1e293b] p-0.5 text-xs font-semibold">
                        {(['all', 'active', 'blocked'] as const).map((f) => (
                          <button
                            key={f}
                            type="button"
                            onClick={() => setUserStatusFilter(f)}
                            className={`px-2.5 py-1 rounded-md capitalize ${
                              userStatusFilter === f
                                ? 'bg-white dark:bg-[#0f172a] text-[#0f172a] dark:text-white'
                                : 'text-[#475569] dark:text-[#94a3b8]'
                            }`}
                          >
                            {f}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className="bg-white dark:bg-[#111820] border border-[#e2e8f0] dark:border-[#1e293b] rounded-xl overflow-hidden">
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-[#f8fafc] dark:bg-[#161f29] text-[#64748b]">
                          <tr>
                            <th className="px-4 py-2.5 font-semibold">User</th>
                            <th className="px-4 py-2.5 font-semibold">Method / Role</th>
                            <th className="px-4 py-2.5 font-semibold">Status</th>
                            <th className="px-4 py-2.5 font-semibold">Last Login & Device</th>
                            <th className="px-4 py-2.5 font-semibold text-right">Logins / Sessions</th>
                            <th className="px-4 py-2.5 font-semibold text-right">Actions</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#e2e8f0] dark:divide-[#1e293b]">
                          {filteredUsers.length === 0 ? (
                            <tr>
                              <td colSpan={6} className="px-4 py-8 text-center text-[#64748b]">
                                No matching registered users found.
                              </td>
                            </tr>
                          ) : (
                            filteredUsers.map((u) => (
                              <tr key={u.id}>
                                <td className="px-4 py-3">
                                  <p className="font-semibold">{u.name}</p>
                                  <p className="text-[#64748b] font-mono text-[11px]">
                                    {u.email || u.phone}
                                  </p>
                                </td>
                                <td className="px-4 py-3">
                                  <span className="capitalize">{u.authMethod}</span> ·{' '}
                                  <span className="font-semibold uppercase">{u.role}</span>
                                </td>
                                <td className="px-4 py-3">
                                  <StatusBadge
                                    status={u.status === 'blocked' ? 'critical' : 'secure'}
                                    label={u.status === 'blocked' ? 'Blocked' : 'Active'}
                                  />
                                  {u.blockedReason && (
                                    <p className="text-[11px] text-[#DC2626] mt-0.5">
                                      {u.blockedReason}
                                    </p>
                                  )}
                                </td>
                                <td className="px-4 py-3">
                                  <p className="tabular-nums">{formatTs(u.lastLoginAt)}</p>
                                  <p className="text-[11px] text-[#64748b] max-w-[220px] truncate">
                                    {u.lastDeviceLabel}
                                  </p>
                                </td>
                                <td className="px-4 py-3 text-right font-mono tabular-nums">
                                  {u.loginCount} / {u.activeSessionsCount}
                                </td>
                                <td className="px-4 py-3 text-right">
                                  <div className="inline-flex items-center gap-1.5">
                                    {u.activeSessionsCount > 0 && (
                                      <button
                                        type="button"
                                        onClick={() => void handleRevokeUserSessions(u.id)}
                                        className="px-2.5 py-1 rounded-md border border-[#cbd5e1] dark:border-[#334155] text-[11px] font-semibold hover:bg-[#f1f5f9] dark:hover:bg-[#1e293b]"
                                      >
                                        Revoke
                                      </button>
                                    )}
                                    {u.status === 'active' ? (
                                      blockingUserId === u.id ? (
                                        <div className="inline-flex items-center gap-1">
                                          <input
                                            type="text"
                                            value={blockReason}
                                            onChange={(e) => setBlockReason(e.target.value)}
                                            placeholder="Reason..."
                                            className="w-28 px-2 py-1 rounded border border-[#fca5a5] text-[11px]"
                                          />
                                          <button
                                            type="button"
                                            onClick={() =>
                                              void handleToggleBlockUser(u.id, 'blocked', blockReason)
                                            }
                                            className="px-2 py-1 rounded bg-[#DC2626] text-white text-[11px] font-semibold"
                                          >
                                            Confirm
                                          </button>
                                          <button
                                            type="button"
                                            onClick={() => setBlockingUserId(null)}
                                            className="px-1.5 py-1 text-[11px]"
                                          >
                                            Cancel
                                          </button>
                                        </div>
                                      ) : (
                                        <button
                                          type="button"
                                          onClick={() => setBlockingUserId(u.id)}
                                          className="px-2.5 py-1 rounded-md bg-[#fef2f2] text-[#DC2626] border border-[#fecaca] text-[11px] font-semibold inline-flex items-center gap-1"
                                        >
                                          <UserX className="w-3 h-3" />
                                          <span>Block</span>
                                        </button>
                                      )
                                    ) : (
                                      <button
                                        type="button"
                                        onClick={() => void handleToggleBlockUser(u.id, 'active')}
                                        className="px-2.5 py-1 rounded-md bg-[#ecfdf3] text-[#16A34A] border border-[#bbf7d0] text-[11px] font-semibold"
                                      >
                                        Unblock
                                      </button>
                                    )}
                                  </div>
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

              {/* ================================================= */}
              {/* 4. LOGIN ACTIVITY & SESSIONS                      */}
              {/* ================================================= */}
              {section === 'logins' && (
                <div className="flex flex-col gap-5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h2 className="text-xl font-bold tracking-tight">Login Activity & Sessions</h2>
                      <p className="text-xs text-[#64748b] mt-0.5">
                        Authentication history, failed attempts, device info, and live sessions
                      </p>
                    </div>
                    <div className="flex rounded-lg bg-[#e2e8f0] dark:bg-[#1e293b] p-0.5 text-xs font-semibold">
                      {(['all', 'success', 'failed'] as const).map((f) => (
                        <button
                          key={f}
                          type="button"
                          onClick={() => setLoginFilter(f)}
                          className={`px-3 py-1 rounded-md capitalize ${
                            loginFilter === f
                              ? 'bg-white dark:bg-[#0f172a]'
                              : 'text-[#475569] dark:text-[#94a3b8]'
                          }`}
                        >
                          {f === 'failed' ? 'Failed / Blocked' : f}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Active Sessions Table */}
                  <div className="bg-white dark:bg-[#111820] border border-[#e2e8f0] dark:border-[#1e293b] rounded-xl overflow-hidden">
                    <div className="px-5 py-3.5 border-b border-[#e2e8f0] dark:border-[#1e293b] flex items-center justify-between">
                      <h3 className="text-sm font-bold">
                        Active Sessions ({data.activeSessions.length})
                      </h3>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-[#f8fafc] dark:bg-[#161f29] text-[#64748b]">
                          <tr>
                            <th className="px-4 py-2.5 font-semibold">User</th>
                            <th className="px-4 py-2.5 font-semibold">Scope</th>
                            <th className="px-4 py-2.5 font-semibold">Device</th>
                            <th className="px-4 py-2.5 font-semibold">IP</th>
                            <th className="px-4 py-2.5 font-semibold">Last Activity</th>
                            <th className="px-4 py-2.5 font-semibold text-right">Action</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#e2e8f0] dark:divide-[#1e293b]">
                          {data.activeSessions.length === 0 ? (
                            <tr>
                              <td colSpan={6} className="px-4 py-6 text-center text-[#64748b]">
                                No active sessions.
                              </td>
                            </tr>
                          ) : (
                            data.activeSessions.map((s) => (
                              <tr key={s.sessionPrefix}>
                                <td className="px-4 py-2.5">
                                  <p className="font-semibold">{s.userName}</p>
                                  <p className="text-[11px] text-[#64748b] font-mono">
                                    {s.userContact}
                                  </p>
                                </td>
                                <td className="px-4 py-2.5 uppercase font-mono">{s.role}</td>
                                <td className="px-4 py-2.5 max-w-[220px] truncate">{s.deviceLabel}</td>
                                <td className="px-4 py-2.5 font-mono">{s.ipMasked}</td>
                                <td className="px-4 py-2.5 tabular-nums">{formatTs(s.lastActivityAt)}</td>
                                <td className="px-4 py-2.5 text-right">
                                  <button
                                    type="button"
                                    onClick={() => void handleTerminateSession(s.sessionPrefix)}
                                    className="px-2.5 py-1 rounded border border-[#fecaca] text-[#DC2626] text-[11px] font-semibold"
                                  >
                                    Terminate
                                  </button>
                                </td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* Login History Table */}
                  <div className="bg-white dark:bg-[#111820] border border-[#e2e8f0] dark:border-[#1e293b] rounded-xl overflow-hidden">
                    <div className="px-5 py-3.5 border-b border-[#e2e8f0] dark:border-[#1e293b]">
                      <h3 className="text-sm font-bold">Recent Login History</h3>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-[#f8fafc] dark:bg-[#161f29] text-[#64748b]">
                          <tr>
                            <th className="px-4 py-2.5 font-semibold">Timestamp</th>
                            <th className="px-4 py-2.5 font-semibold">Account</th>
                            <th className="px-4 py-2.5 font-semibold">Method</th>
                            <th className="px-4 py-2.5 font-semibold">Outcome</th>
                            <th className="px-4 py-2.5 font-semibold">Device & IP</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#e2e8f0] dark:divide-[#1e293b]">
                          {filteredLogins.length === 0 ? (
                            <tr>
                              <td colSpan={5} className="px-4 py-6 text-center text-[#64748b]">
                                No login activity recorded yet.
                              </td>
                            </tr>
                          ) : (
                            filteredLogins.map((l) => (
                              <tr key={l.id}>
                                <td className="px-4 py-2.5 tabular-nums">{formatTs(l.timestamp)}</td>
                                <td className="px-4 py-2.5">
                                  <p className="font-semibold">{l.userName}</p>
                                  <p className="text-[11px] text-[#64748b] font-mono">
                                    {l.identifier}
                                  </p>
                                </td>
                                <td className="px-4 py-2.5 capitalize">{l.method}</td>
                                <td className="px-4 py-2.5">
                                  <StatusBadge
                                    status={l.outcome === 'success' ? 'secure' : 'critical'}
                                    label={l.outcome}
                                  />
                                  {l.reason && (
                                    <p className="text-[11px] text-[#DC2626] mt-0.5">{l.reason}</p>
                                  )}
                                </td>
                                <td className="px-4 py-2.5">
                                  <p className="max-w-[220px] truncate">{l.deviceLabel}</p>
                                  <p className="text-[11px] text-[#64748b] font-mono">{l.ipMasked}</p>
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

              {/* ================================================= */}
              {/* 5. SECURITY MONITORING                            */}
              {/* ================================================= */}
              {section === 'security' && (
                <div className="flex flex-col gap-5">
                  <div>
                    <h2 className="text-xl font-bold tracking-tight">Security Monitoring</h2>
                    <p className="text-xs text-[#64748b] mt-0.5">
                      Real backend configuration diagnostics and security incident log
                    </p>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {data.securityChecks.map((chk) => (
                      <div
                        key={chk.id}
                        className="bg-white dark:bg-[#111820] border border-[#e2e8f0] dark:border-[#1e293b] rounded-xl p-4 flex flex-col justify-between gap-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <h3 className="text-sm font-bold">{chk.label}</h3>
                          <StatusBadge status={chk.status} label={chk.statusText} />
                        </div>
                        <p className="text-xs text-[#64748b] dark:text-[#94a3b8] leading-relaxed">
                          {chk.detail}
                        </p>
                      </div>
                    ))}
                  </div>

                  <div className="bg-white dark:bg-[#111820] border border-[#e2e8f0] dark:border-[#1e293b] rounded-xl overflow-hidden">
                    <div className="px-5 py-3.5 border-b border-[#e2e8f0] dark:border-[#1e293b]">
                      <h3 className="text-sm font-bold">
                        Security Event Log ({data.securityEvents.length})
                      </h3>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-[#f8fafc] dark:bg-[#161f29] text-[#64748b]">
                          <tr>
                            <th className="px-4 py-2.5 font-semibold">Timestamp</th>
                            <th className="px-4 py-2.5 font-semibold">Severity</th>
                            <th className="px-4 py-2.5 font-semibold">Category</th>
                            <th className="px-4 py-2.5 font-semibold">Event</th>
                            <th className="px-4 py-2.5 font-semibold">Actor / IP</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#e2e8f0] dark:divide-[#1e293b]">
                          {data.securityEvents.length === 0 ? (
                            <tr>
                              <td colSpan={5} className="px-4 py-6 text-center text-[#64748b]">
                                No suspicious events or unauthorized attempts recorded.
                              </td>
                            </tr>
                          ) : (
                            data.securityEvents.map((ev) => (
                              <tr key={ev.id}>
                                <td className="px-4 py-2.5 tabular-nums">{formatTs(ev.timestamp)}</td>
                                <td className="px-4 py-2.5">
                                  <StatusBadge
                                    status={
                                      ev.severity === 'critical'
                                        ? 'critical'
                                        : ev.severity === 'warning'
                                        ? 'warning'
                                        : 'secure'
                                    }
                                    label={ev.severity.toUpperCase()}
                                  />
                                </td>
                                <td className="px-4 py-2.5 font-mono uppercase">{ev.category}</td>
                                <td className="px-4 py-2.5">{ev.message}</td>
                                <td className="px-4 py-2.5 font-mono text-[11px]">
                                  {ev.actor} · {ev.ipMasked}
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

              {/* ================================================= */}
              {/* 6. API MANAGEMENT & MASKED SECRETS                */}
              {/* ================================================= */}
              {section === 'api' && (
                <div className="flex flex-col gap-5">
                  <div>
                    <h2 className="text-xl font-bold tracking-tight">
                      API & Secrets Management
                    </h2>
                    <p className="text-xs text-[#64748b] mt-0.5">
                      Environment credentials and AES-256-GCM encrypted vault keys. Complete key values are never exposed or displayed.
                    </p>
                  </div>

                  <div className="bg-white dark:bg-[#111820] border border-[#e2e8f0] dark:border-[#1e293b] rounded-xl overflow-hidden">
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-[#f8fafc] dark:bg-[#161f29] text-[#64748b]">
                          <tr>
                            <th className="px-4 py-2.5 font-semibold">Credential Name</th>
                            <th className="px-4 py-2.5 font-semibold">Storage</th>
                            <th className="px-4 py-2.5 font-semibold">Status</th>
                            <th className="px-4 py-2.5 font-semibold">Masked Preview</th>
                            <th className="px-4 py-2.5 font-semibold">Last Rotated</th>
                            <th className="px-4 py-2.5 font-semibold text-right">Key Rotation</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#e2e8f0] dark:divide-[#1e293b]">
                          {data.secrets.map((sec) => (
                            <tr key={sec.id}>
                              <td className="px-4 py-3">
                                <p className="font-mono font-bold">{sec.name}</p>
                                <p className="text-[11px] text-[#64748b]">{sec.description}</p>
                              </td>
                              <td className="px-4 py-3 uppercase font-mono">{sec.scope}</td>
                              <td className="px-4 py-3">
                                <StatusBadge
                                  status={sec.configured ? 'secure' : 'not_configured'}
                                  label={sec.configured ? 'Configured' : 'Not Configured'}
                                />
                              </td>
                              <td className="px-4 py-3 font-mono">{sec.maskedPreview}</td>
                              <td className="px-4 py-3 tabular-nums">
                                {sec.lastRotatedAt ? formatTs(sec.lastRotatedAt) : '—'}
                              </td>
                              <td className="px-4 py-3 text-right">
                                {sec.scope === 'vault' ? (
                                  <div className="inline-flex items-center gap-1.5">
                                    <input
                                      type="password"
                                      value={customSecretDrafts[sec.id] || ''}
                                      onChange={(e) =>
                                        setCustomSecretDrafts((prev) => ({
                                          ...prev,
                                          [sec.id]: e.target.value,
                                        }))
                                      }
                                      placeholder="Optional custom key..."
                                      className="w-36 px-2.5 py-1.5 rounded-lg border border-[#cbd5e1] dark:border-[#334155] bg-[#f8fafc] dark:bg-[#0b1117] text-[11px]"
                                    />
                                    <button
                                      type="button"
                                      disabled={rotatingId === sec.id}
                                      onClick={() => void handleRotateSecret(sec.id)}
                                      className="px-3 py-1.5 rounded-lg bg-[#0f172a] text-white dark:bg-[#16a34a] text-[11px] font-semibold whitespace-nowrap disabled:opacity-60"
                                    >
                                      {rotatingId === sec.id ? 'Rotating...' : 'Rotate Key'}
                                    </button>
                                  </div>
                                ) : (
                                  <span className="text-[11px] text-[#64748b]">
                                    Managed via Secrets Env
                                  </span>
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              )}

              {/* ================================================= */}
              {/* 7. APPLICATION UPDATES                            */}
              {/* ================================================= */}
              {section === 'updates' && (
                <div className="flex flex-col gap-5">
                  <div>
                    <h2 className="text-xl font-bold tracking-tight">Application Update Management</h2>
                    <p className="text-xs text-[#64748b] mt-0.5">
                      Publish new versions, manage release notes, and enforce mandatory security updates
                    </p>
                  </div>

                  <form
                    onSubmit={(e) => void handlePublishRelease(e)}
                    className="bg-white dark:bg-[#111820] border border-[#e2e8f0] dark:border-[#1e293b] rounded-xl p-5 flex flex-col gap-4"
                  >
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <label className="flex flex-col gap-1 text-xs font-semibold">
                        <span>Latest Application Version (SemVer)</span>
                        <input
                          type="text"
                          required
                          pattern="\d+\.\d+\.\d+"
                          value={releaseForm.currentVersion}
                          onChange={(e) =>
                            setReleaseForm((f) => ({ ...f, currentVersion: e.target.value }))
                          }
                          className="min-h-[40px] rounded-lg border border-[#cbd5e1] dark:border-[#334155] bg-[#f8fafc] dark:bg-[#0b1117] px-3 font-mono text-sm"
                        />
                      </label>
                      <label className="flex flex-col gap-1 text-xs font-semibold">
                        <span>Minimum Supported Version</span>
                        <input
                          type="text"
                          required
                          pattern="\d+\.\d+\.\d+"
                          value={releaseForm.minSupportedVersion}
                          onChange={(e) =>
                            setReleaseForm((f) => ({ ...f, minSupportedVersion: e.target.value }))
                          }
                          className="min-h-[40px] rounded-lg border border-[#cbd5e1] dark:border-[#334155] bg-[#f8fafc] dark:bg-[#0b1117] px-3 font-mono text-sm"
                        />
                      </label>
                    </div>

                    <label className="flex items-center justify-between gap-3 rounded-lg bg-[#fef2f2] dark:bg-[#2a1414] border border-[#fecaca] dark:border-[#5b2121] px-4 py-3 cursor-pointer">
                      <span className="text-xs font-bold text-[#991b1b] dark:text-[#fca5a5]">
                        Mandatory Security Update (Blocks older client versions until updated)
                      </span>
                      <input
                        type="checkbox"
                        checked={releaseForm.isMandatory}
                        onChange={(e) =>
                          setReleaseForm((f) => ({ ...f, isMandatory: e.target.checked }))
                        }
                        className="w-4 h-4 accent-[#DC2626]"
                      />
                    </label>

                    {releaseForm.isMandatory && (
                      <label className="flex flex-col gap-1 text-xs font-semibold">
                        <span>Mandatory Security Reason</span>
                        <input
                          type="text"
                          value={releaseForm.mandatoryReason}
                          onChange={(e) =>
                            setReleaseForm((f) => ({ ...f, mandatoryReason: e.target.value }))
                          }
                          placeholder="Critical security patch required for continued access."
                          className="min-h-[40px] rounded-lg border border-[#cbd5e1] dark:border-[#334155] bg-[#f8fafc] dark:bg-[#0b1117] px-3 text-xs"
                        />
                      </label>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <label className="flex flex-col gap-1 text-xs font-semibold">
                        <span>Release Notes (English)</span>
                        <textarea
                          rows={3}
                          value={releaseForm.releaseNotesEn}
                          onChange={(e) =>
                            setReleaseForm((f) => ({ ...f, releaseNotesEn: e.target.value }))
                          }
                          className="rounded-lg border border-[#cbd5e1] dark:border-[#334155] bg-[#f8fafc] dark:bg-[#0b1117] p-2.5 text-xs"
                        />
                      </label>
                      <label className="flex flex-col gap-1 text-xs font-semibold">
                        <span>Release Notes (Telugu / తెలుగు)</span>
                        <textarea
                          rows={3}
                          value={releaseForm.releaseNotesTe}
                          onChange={(e) =>
                            setReleaseForm((f) => ({ ...f, releaseNotesTe: e.target.value }))
                          }
                          className="rounded-lg border border-[#cbd5e1] dark:border-[#334155] bg-[#f8fafc] dark:bg-[#0b1117] p-2.5 text-xs"
                        />
                      </label>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <label className="flex flex-col gap-1 text-xs font-semibold">
                        <span>Android APK HTTPS Download Link</span>
                        <input
                          type="url"
                          value={releaseForm.apkDownloadUrl}
                          onChange={(e) =>
                            setReleaseForm((f) => ({ ...f, apkDownloadUrl: e.target.value }))
                          }
                          placeholder="https://releases.example.com/managrocery.apk"
                          className="min-h-[40px] rounded-lg border border-[#cbd5e1] dark:border-[#334155] bg-[#f8fafc] dark:bg-[#0b1117] px-3 text-xs"
                        />
                      </label>
                      <label className="flex flex-col gap-1 text-xs font-semibold">
                        <span>APK SHA-256 Checksum</span>
                        <input
                          type="text"
                          value={releaseForm.apkSha256}
                          onChange={(e) =>
                            setReleaseForm((f) => ({ ...f, apkSha256: e.target.value }))
                          }
                          placeholder="64 hex characters"
                          className="min-h-[40px] rounded-lg border border-[#cbd5e1] dark:border-[#334155] bg-[#f8fafc] dark:bg-[#0b1117] px-3 font-mono text-xs"
                        />
                      </label>
                    </div>

                    <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer">
                      <input
                        type="checkbox"
                        checked={publishNotifyFlag}
                        onChange={(e) => setPublishNotifyFlag(e.target.checked)}
                        className="w-4 h-4 accent-[#146c43]"
                      />
                      <span>Notify all users inside the app when this update is published</span>
                    </label>

                    <button
                      type="submit"
                      disabled={publishing}
                      className="min-h-[44px] px-5 rounded-lg bg-[#146c43] text-white text-sm font-bold self-start hover:opacity-95 disabled:opacity-60"
                    >
                      {publishing ? 'Publishing Update...' : 'Publish Application Update'}
                    </button>
                  </form>
                </div>
              )}

              {/* ================================================= */}
              {/* 8. NOTIFICATIONS                                  */}
              {/* ================================================= */}
              {section === 'notifications' && (
                <div className="flex flex-col gap-5">
                  <div>
                    <h2 className="text-xl font-bold tracking-tight">User Notifications</h2>
                    <p className="text-xs text-[#64748b] mt-0.5">
                      Broadcast announcements and update alerts to active Mana Grocery users
                    </p>
                  </div>

                  <form
                    onSubmit={(e) => void handleSendNotification(e)}
                    className="bg-white dark:bg-[#111820] border border-[#e2e8f0] dark:border-[#1e293b] rounded-xl p-5 flex flex-col gap-3"
                  >
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <label className="sm:col-span-2 flex flex-col gap-1 text-xs font-semibold">
                        <span>Title</span>
                        <input
                          type="text"
                          required
                          value={notifTitle}
                          onChange={(e) => setNotifTitle(e.target.value)}
                          placeholder="Important festival schedule or release notice..."
                          className="min-h-[40px] rounded-lg border border-[#cbd5e1] dark:border-[#334155] bg-[#f8fafc] dark:bg-[#0b1117] px-3 text-xs"
                        />
                      </label>
                      <label className="flex flex-col gap-1 text-xs font-semibold">
                        <span>Type</span>
                        <select
                          value={notifType}
                          onChange={(e) =>
                            setNotifType(
                              e.target.value as
                                | 'announcement'
                                | 'optional_update'
                                | 'mandatory_update'
                            )
                          }
                          className="min-h-[40px] rounded-lg border border-[#cbd5e1] dark:border-[#334155] bg-[#f8fafc] dark:bg-[#0b1117] px-3 text-xs"
                        >
                          <option value="announcement">Announcement</option>
                          <option value="optional_update">Update Alert</option>
                          <option value="mandatory_update">Security Notice</option>
                        </select>
                      </label>
                    </div>

                    <label className="flex flex-col gap-1 text-xs font-semibold">
                      <span>Message</span>
                      <textarea
                        rows={2}
                        required
                        value={notifBody}
                        onChange={(e) => setNotifBody(e.target.value)}
                        placeholder="Write clear user-facing details..."
                        className="rounded-lg border border-[#cbd5e1] dark:border-[#334155] bg-[#f8fafc] dark:bg-[#0b1117] p-2.5 text-xs"
                      />
                    </label>

                    <button
                      type="submit"
                      disabled={sendingNotif}
                      className="min-h-[40px] px-4 rounded-lg bg-[#146c43] text-white text-xs font-bold self-start disabled:opacity-60"
                    >
                      {sendingNotif ? 'Publishing...' : 'Send Broadcast Notification'}
                    </button>
                  </form>

                  <div className="bg-white dark:bg-[#111820] border border-[#e2e8f0] dark:border-[#1e293b] rounded-xl divide-y divide-[#e2e8f0] dark:divide-[#1e293b]">
                    {data.notificationsFeed.length === 0 ? (
                      <p className="p-6 text-center text-xs text-[#64748b]">
                        No notifications published yet.
                      </p>
                    ) : (
                      data.notificationsFeed.map((ev) => (
                        <div key={ev.id} className="p-4 flex items-start justify-between gap-3">
                          <div>
                            <p className="text-xs font-bold">{ev.title}</p>
                            <p className="text-xs text-[#64748b] mt-0.5">{ev.body}</p>
                            <p className="text-[11px] text-[#64748b] font-mono mt-1">
                              {ev.type} · v{ev.version} · {formatTs(ev.createdAt)}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => void handleDeleteNotification(ev.id)}
                            aria-label="Delete notification"
                            className="p-2 rounded-lg text-[#DC2626] hover:bg-[#fef2f2] dark:hover:bg-[#2a1414]"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}

              {/* ================================================= */}
              {/* 9. ADMIN ACTIVITY LOGS                            */}
              {/* ================================================= */}
              {section === 'logs' && (
                <div className="flex flex-col gap-4">
                  <div>
                    <h2 className="text-xl font-bold tracking-tight">Admin Activity Audit Logs</h2>
                    <p className="text-xs text-[#64748b] mt-0.5">
                      Server-recorded audit trail of administrator logins, user blocks, releases, and secret rotations
                    </p>
                  </div>

                  <div className="bg-white dark:bg-[#111820] border border-[#e2e8f0] dark:border-[#1e293b] rounded-xl overflow-hidden">
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-[#f8fafc] dark:bg-[#161f29] text-[#64748b]">
                          <tr>
                            <th className="px-4 py-2.5 font-semibold">Timestamp</th>
                            <th className="px-4 py-2.5 font-semibold">Admin</th>
                            <th className="px-4 py-2.5 font-semibold">Action</th>
                            <th className="px-4 py-2.5 font-semibold">Target</th>
                            <th className="px-4 py-2.5 font-semibold">Details</th>
                            <th className="px-4 py-2.5 font-semibold">IP</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#e2e8f0] dark:divide-[#1e293b]">
                          {data.adminAuditLogs.length === 0 ? (
                            <tr>
                              <td colSpan={6} className="px-4 py-6 text-center text-[#64748b]">
                                No admin actions logged yet.
                              </td>
                            </tr>
                          ) : (
                            data.adminAuditLogs.map((log) => (
                              <tr key={log.id}>
                                <td className="px-4 py-2.5 tabular-nums">{formatTs(log.timestamp)}</td>
                                <td className="px-4 py-2.5 font-mono text-[11px]">{log.actorEmail}</td>
                                <td className="px-4 py-2.5 font-mono font-semibold">{log.action}</td>
                                <td className="px-4 py-2.5">{log.target}</td>
                                <td className="px-4 py-2.5 text-[#475569] dark:text-[#94a3b8]">
                                  {log.details}
                                </td>
                                <td className="px-4 py-2.5 font-mono text-[11px]">{log.ipMasked}</td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              )}

              {/* ================================================= */}
              {/* 10. SETTINGS                                      */}
              {/* ================================================= */}
              {section === 'settings' && (
                <div className="flex flex-col gap-5">
                  <div>
                    <h2 className="text-xl font-bold tracking-tight">Backend Security Settings</h2>
                    <p className="text-xs text-[#64748b] mt-0.5">
                      Configure session timeouts, rate limiting, HTTPS enforcement, and telemetry collection
                    </p>
                  </div>

                  <form
                    onSubmit={(e) => void handleSaveSettings(e)}
                    className="bg-white dark:bg-[#111820] border border-[#e2e8f0] dark:border-[#1e293b] rounded-xl p-5 flex flex-col gap-4 max-w-2xl"
                  >
                    <label className="flex flex-col gap-1 text-xs font-semibold">
                      <span>Normal User Idle Session Timeout (Minutes, 5–1440)</span>
                      <input
                        type="number"
                        min={5}
                        max={1440}
                        value={settingsForm.userSessionTimeoutMinutes}
                        onChange={(e) =>
                          setSettingsForm((s) => ({
                            ...s,
                            userSessionTimeoutMinutes: Number(e.target.value),
                          }))
                        }
                        className="min-h-[40px] rounded-lg border border-[#cbd5e1] dark:border-[#334155] bg-[#f8fafc] dark:bg-[#0b1117] px-3 font-mono text-sm"
                      />
                    </label>

                    <label className="flex flex-col gap-1 text-xs font-semibold">
                      <span>Admin Console Idle Timeout (Minutes, 5–120)</span>
                      <input
                        type="number"
                        min={5}
                        max={120}
                        value={settingsForm.adminSessionTimeoutMinutes}
                        onChange={(e) =>
                          setSettingsForm((s) => ({
                            ...s,
                            adminSessionTimeoutMinutes: Number(e.target.value),
                          }))
                        }
                        className="min-h-[40px] rounded-lg border border-[#cbd5e1] dark:border-[#334155] bg-[#f8fafc] dark:bg-[#0b1117] px-3 font-mono text-sm"
                      />
                    </label>

                    <label className="flex flex-col gap-1 text-xs font-semibold">
                      <span>Auth Rate Limit (Requests per 15 minutes per IP, 5–200)</span>
                      <input
                        type="number"
                        min={5}
                        max={200}
                        value={settingsForm.rateLimitMaxPerWindow}
                        onChange={(e) =>
                          setSettingsForm((s) => ({
                            ...s,
                            rateLimitMaxPerWindow: Number(e.target.value),
                          }))
                        }
                        className="min-h-[40px] rounded-lg border border-[#cbd5e1] dark:border-[#334155] bg-[#f8fafc] dark:bg-[#0b1117] px-3 font-mono text-sm"
                      />
                    </label>

                    <label className="flex items-center justify-between text-xs font-semibold py-1">
                      <span>Enforce HTTPS Security Headers in Production</span>
                      <input
                        type="checkbox"
                        checked={settingsForm.enforceHttpsInProd}
                        onChange={(e) =>
                          setSettingsForm((s) => ({ ...s, enforceHttpsInProd: e.target.checked }))
                        }
                        className="w-4 h-4 accent-[#146c43]"
                      />
                    </label>

                    <label className="flex items-center justify-between text-xs font-semibold py-1">
                      <span>Collect Anonymous Version & Download Telemetry</span>
                      <input
                        type="checkbox"
                        checked={settingsForm.enableUsageTelemetry}
                        onChange={(e) =>
                          setSettingsForm((s) => ({ ...s, enableUsageTelemetry: e.target.checked }))
                        }
                        className="w-4 h-4 accent-[#146c43]"
                      />
                    </label>

                    <button
                      type="submit"
                      disabled={savingSettings}
                      className="min-h-[42px] px-5 rounded-lg bg-[#146c43] text-white text-xs font-bold self-start disabled:opacity-60"
                    >
                      {savingSettings ? 'Saving Policies...' : 'Save Security Settings'}
                    </button>
                  </form>
                </div>
              )}
            </>
          )}
        </main>
      </div>
    </div>
  );
}
