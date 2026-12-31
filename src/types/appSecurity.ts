export const CLIENT_APP_VERSION: string =
  import.meta.env.VITE_APP_VERSION || '2.1.0';
export const CLIENT_PREVIOUS_VERSION: string =
  import.meta.env.VITE_APP_PREVIOUS_VERSION || '2.0.0';
export const CLIENT_ANDROID_APK_VERSION: string =
  import.meta.env.VITE_ANDROID_APK_VERSION || '2.0.1';
export const CLIENT_BUILD_NUMBER: string =
  import.meta.env.VITE_APP_BUILD_NUMBER || '1';
export const CLIENT_COMMIT: string =
  import.meta.env.VITE_APP_COMMIT || 'initial';
export const CLIENT_RELEASE_DATE: string =
  import.meta.env.VITE_APP_RELEASE_DATE || '';

export type VersionCheckStatus = 'idle' | 'checking' | 'up_to_date' | 'update_available' | 'error';

export interface NotificationPrefs {
  updates: boolean;
  announcements: boolean;
  pushEnabled: boolean;
}

export type DeviceTypeLabel = 'Android' | 'iOS' | 'Desktop';
export type InstallStatusLabel = 'PWA Installed' | 'Android WebView' | 'Browser Visit';
export type UserAccountStatus = 'active' | 'inactive' | 'suspended';
export type UserUpdateStatus = 'up_to_date' | 'update_available' | 'update_required';

export interface UserDeviceDetails {
  deviceType: DeviceTypeLabel;
  osInfo: string;
  browserInfo: string;
  deviceInfo: string;
  installStatus: InstallStatusLabel;
}

export interface UserVersionHistoryEntry {
  version: string;
  detectedAt: string;
  note: string;
}

export type UserActivityType =
  | 'account_created'
  | 'login_success'
  | 'login_failed'
  | 'logout'
  | 'item_added'
  | 'item_edited'
  | 'item_deleted'
  | 'item_purchased'
  | 'list_created'
  | 'list_deleted'
  | 'list_shared'
  | 'pdf_exported'
  | 'language_changed'
  | 'version_updated'
  | 'status_changed'
  | 'password_changed'
  | 'password_reset';

export interface UserActivityEntry {
  id: string;
  userId: string;
  type: UserActivityType;
  action: string;
  details: string;
  monthKey?: string;
  appVersion?: string;
  deviceType?: DeviceTypeLabel;
  osInfo?: string;
  ipMasked?: string;
  timestamp: string;
}

export interface UserAccountProfile {
  id: string;
  name: string;
  email: string;
  avatarUrl: string;
  emailVerified: boolean;
  status: UserAccountStatus;
  notificationPrefs: NotificationPrefs;
  createdAt: string;
  lastLoginAt: string;
  lastLogoutAt?: string;
  lastActiveAt: string;
  lastSyncedAt: string;
  loginMethod?: string;
  installedVersion: string;
  deviceDetails: UserDeviceDetails;
}

export type BroadcastNotificationType =
  | 'optional_update'
  | 'mandatory_update'
  | 'security_alert'
  | 'maintenance'
  | 'announcement'
  | 'user_message';

export interface ReleaseNotificationEvent {
  id: string;
  type: BroadcastNotificationType;
  version: string;
  title: string;
  body: string;
  createdAt: string;
}

export interface VersionCheckResult {
  installedVersion: string;
  version?: string;
  latestVersion: string;
  previousVersion?: string;
  androidApkVersion?: string;
  buildNumber?: number;
  commit?: string;
  deploymentStatus?: string;
  minSupportedVersion: string;
  updateAvailable: boolean;
  belowMinimum: boolean;
  isMandatory: boolean;
  mandatoryReason: string;
  releaseNotesEn: string;
  releaseNotesTe: string;
  updateMessage?: string;
  releaseDate?: string;
  announcementTitle: string;
  announcementBody: string;
  apkDownloadUrl: string;
  apkSha256: string;
  iosStoreUrl: string;
  publishedAt: string;
  notificationsFeed: ReleaseNotificationEvent[];
}

export interface ReleaseConfigPayload {
  currentVersion: string;
  previousVersion?: string;
  androidApkVersion?: string;
  buildNumber?: number;
  commit?: string;
  deploymentStatus?: 'deployed' | 'pending' | 'custom_release';
  minSupportedVersion: string;
  isMandatory: boolean;
  mandatoryReason: string;
  releaseNotesEn: string;
  releaseNotesTe: string;
  announcementTitle: string;
  announcementBody: string;
  apkDownloadUrl: string;
  apkSha256: string;
  iosStoreUrl: string;
  publishedAt?: string;
  publishedBy?: string;
}

export type SecurityIndicatorStatus = 'secure' | 'warning' | 'critical' | 'not_configured';

export interface AdminSecurityCheckItem {
  id: string;
  label: string;
  status: SecurityIndicatorStatus;
  statusText: string;
  detail: string;
}

export interface AdminManagedUser {
  id: string;
  name: string;
  email: string;
  avatarUrl: string;
  status: UserAccountStatus;
  statusReason: string;
  emailVerified: boolean;
  createdAt: string;
  lastLoginAt: string;
  lastLogoutAt?: string;
  lastActiveAt: string;
  lastSyncedAt: string;
  loginMethod?: string;
  loginCount: number;
  failedLoginCount: number;
  activeSessionsCount: number;
  deviceDetails: UserDeviceDetails;
  installedVersion: string;
  latestVersion: string;
  minSupportedVersion: string;
  lastVersionDetectedAt: string;
  lastActivityAt: string;
  updateStatus: UserUpdateStatus;
  versionHistory: UserVersionHistoryEntry[];
  savedMonthsCount: number;
  activityCount?: number;
  passwordSecurityNotice?: string;
}

export interface AdminUsersListResponse {
  users: AdminManagedUser[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
  summary: {
    totalUsers: number;
    activeUsers: number;
    inactiveUsers: number;
    blockedUsers: number;
    newRegistrations7d: number;
    versionCounts: Record<string, number>;
    availableVersions: string[];
  };
}

export interface AdminUserDetailResponse {
  user: AdminManagedUser;
  loginHistory: AdminLoginActivity[];
  passwordSecurityNotice: string;
}

export interface AdminUserActivityResponse {
  userId: string;
  activities: UserActivityEntry[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
  typeCounts: Record<string, number>;
}

export interface AdminLoginActivity {
  id: string;
  userId?: string;
  userName: string;
  email: string;
  role: 'user' | 'admin';
  outcome: 'success' | 'failed' | 'suspended';
  suspicious?: boolean;
  reason?: string;
  deviceType: DeviceTypeLabel;
  browserInfo: string;
  deviceLabel: string;
  ipMasked: string;
  timestamp: string;
}

export interface AdminActiveSession {
  sessionPrefix: string;
  userId: string;
  userName: string;
  email: string;
  role: 'user' | 'admin';
  rememberMe: boolean;
  deviceType: DeviceTypeLabel;
  browserInfo: string;
  ipMasked: string;
  createdAt: string;
  lastActivityAt: string;
  expiresAt: string;
}

export interface AdminSecurityEvent {
  id: string;
  severity: 'info' | 'warning' | 'critical';
  category: 'auth' | 'admin' | 'csrf' | 'rate_limit' | 'account' | 'secrets';
  message: string;
  actor: string;
  ipMasked: string;
  timestamp: string;
}

export interface AdminAuditLog {
  id: string;
  adminId: string;
  actorEmail: string;
  actorName: string;
  action: string;
  targetUserId?: string;
  affectedUser?: string;
  changesMade: string;
  outcome: 'success' | 'failure';
  ipMasked: string;
  timestamp: string;
}

export interface AdminMaskedSecret {
  id: string;
  name: string;
  description: string;
  scope: 'env' | 'vault';
  configured: boolean;
  maskedPreview: string;
  lastRotatedAt: string;
  lastAccessedAt: string;
  rotationCount: number;
}

export interface AdminInstallationRecord {
  key: string;
  userId: string | null;
  userName: string;
  deviceType: DeviceTypeLabel;
  channel: 'pwa' | 'apk';
  version: string;
  installedAt: string;
  lastActiveAt: string;
  lastVersionDetected: string;
}

export interface AdminSystemSettings {
  userSessionTimeoutMinutes: number;
  adminSessionTimeoutMinutes: number;
  rateLimitMaxPerWindow: number;
  enforceHttpsInProd: boolean;
  enableUsageTelemetry: boolean;
}

export interface AdminDashboardData {
  overview: {
    totalUsers: number;
    activeUsers: number;
    inactiveUsers: number;
    suspendedUsers: number;
    newRegistrations7d: number;
    totalActiveSessions: number;
    totalDownloads: number;
    pwaInstalls: number;
    apkDownloads: number;
    usersOnLatestVersion: number;
    usersRequiringUpdates: number;
    usersOnUnsupportedVersion: number;
    currentApplicationVersion: string;
    previousApplicationVersion?: string;
    latestAvailableVersion: string;
    androidApkVersion?: string;
    buildNumber?: number;
    commit?: string;
    deploymentStatus?: string;
    minSupportedVersion: string;
    overallSecurityStatus: SecurityIndicatorStatus;
    overallSecurityLabel: string;
    lastUpdateDate: string;
    failedLoginsCount: number;
    criticalSecurityAlertsCount: number;
  };
  tracker: {
    versionDistribution: Record<string, number>;
    platformCounts: Record<string, number>;
    totalTrackedDevices: number;
    installations: AdminInstallationRecord[];
    trackedDevices: Array<{
      deviceHash: string;
      userId: string | null;
      userName: string;
      deviceType: DeviceTypeLabel;
      osInfo: string;
      browserInfo: string;
      installStatus: InstallStatusLabel;
      version: string;
      firstSeenAt: string;
      lastSeenAt: string;
    }>;
  };
  users: AdminManagedUser[];
  loginActivity: AdminLoginActivity[];
  activeSessions: AdminActiveSession[];
  securityChecks: AdminSecurityCheckItem[];
  securityEvents: AdminSecurityEvent[];
  secrets: AdminMaskedSecret[];
  releaseConfig: ReleaseConfigPayload;
  notificationsFeed: ReleaseNotificationEvent[];
  notificationChannelStatus: {
    inAppBanner: boolean;
    smtpEmailRelay: boolean;
  };
  adminAuditLogs: AdminAuditLog[];
  systemSettings: AdminSystemSettings;
}

export interface AdminEnvDiagnostics {
  runtime: 'vercel-serverless' | 'node-server';
  vercelEnv: string | null;
  adminEmailConfigured: boolean;
  adminPasswordConfigured: boolean;
  adminPinConfigured: boolean;
  sessionSecretConfigured: boolean;
  allAdminSecretsConfigured: boolean;
}

export interface AdminAuthStatus {
  authenticated: boolean;
  adminProfile: { id: string; name: string; email: string; mfaEnabled: boolean } | null;
  pinRequired: boolean;
  smtpConfigured: boolean;
  diagnostics?: AdminEnvDiagnostics;
}
