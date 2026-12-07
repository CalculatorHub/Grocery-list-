export const CLIENT_APP_VERSION = '2.1.0';

export interface NotificationPrefs {
  updates: boolean;
  announcements: boolean;
  pushEnabled: boolean;
}

export interface SimpleAccountUser {
  id: string;
  name: string;
  email: string;
  phone: string;
  authMethod: 'quick' | 'google' | 'admin-key';
  notificationPrefs: NotificationPrefs;
  createdAt: string;
  lastLoginAt: string;
}

export interface ReleaseNotificationEvent {
  id: string;
  type: 'optional_update' | 'mandatory_update' | 'announcement';
  version: string;
  title: string;
  body: string;
  createdAt: string;
}

export interface VersionCheckResult {
  installedVersion: string;
  latestVersion: string;
  minSupportedVersion: string;
  updateAvailable: boolean;
  belowMinimum: boolean;
  isMandatory: boolean;
  mandatoryReason: string;
  releaseNotesEn: string;
  releaseNotesTe: string;
  announcementTitle: string;
  announcementBody: string;
  apkDownloadUrl: string;
  apkSha256: string;
  publishedAt: string;
  notificationsFeed: ReleaseNotificationEvent[];
}

export interface ReleaseConfigPayload {
  currentVersion: string;
  minSupportedVersion: string;
  isMandatory: boolean;
  mandatoryReason: string;
  releaseNotesEn: string;
  releaseNotesTe: string;
  announcementTitle: string;
  announcementBody: string;
  apkDownloadUrl: string;
  apkSha256: string;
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
  phone: string;
  authMethod: 'quick' | 'google' | 'admin-key';
  role: 'user' | 'admin';
  status: 'active' | 'blocked';
  blockedReason: string;
  createdAt: string;
  lastLoginAt: string;
  lastDeviceLabel: string;
  loginCount: number;
  activeSessionsCount: number;
  isCurrentlyActive: boolean;
}

export interface AdminLoginActivity {
  id: string;
  userId?: string;
  identifier: string;
  userName: string;
  method: 'quick' | 'google' | 'admin-key';
  outcome: 'success' | 'failed' | 'blocked';
  reason?: string;
  deviceLabel: string;
  ipMasked: string;
  timestamp: string;
}

export interface AdminActiveSession {
  sessionPrefix: string;
  userId: string;
  userName: string;
  userContact: string;
  role: 'user' | 'admin';
  deviceLabel: string;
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
  actorEmail: string;
  actorName: string;
  action: string;
  target: string;
  details: string;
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
    blockedUsers: number;
    totalDownloads: number;
    pwaInstalls: number;
    apkDownloads: number;
    installedAppVersion: string;
    latestVersion: string;
    minSupportedVersion: string;
    updateStatus: 'up_to_date' | 'update_available' | 'mandatory_enforced';
    lastUpdateDate: string;
    criticalSecurityAlertsCount: number;
    failedLoginsCount: number;
    activeSessionsCount: number;
  };
  tracker: {
    versionDistribution: Record<string, number>;
    platformCounts: Record<string, number>;
    totalTrackedDevices: number;
    trackedDevices: Array<{
      deviceHash: string;
      version: string;
      platform: string;
      lastSeenAt: string;
      active: boolean;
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
  adminAuditLogs: AdminAuditLog[];
  systemSettings: AdminSystemSettings;
}

export interface AdminAuthStatus {
  authenticated: boolean;
  adminProfile: { name: string; email: string } | null;
  hasEnvAccessKey: boolean;
  needsFirstRunSetup: boolean;
  authorizedEmailHint: string;
}
