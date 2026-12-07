export const CLIENT_APP_VERSION = '2.1.0';

export interface NotificationPrefs {
  updates: boolean;
  announcements: boolean;
  pushEnabled: boolean;
}

export interface SecurityUser {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: 'user' | 'admin';
  verified: boolean;
  inactivityTimeoutMinutes: number;
  notificationPrefs: NotificationPrefs;
  createdAt: string;
  lastLoginAt: string;
}

export interface OtpChallengeResponse {
  challengeId: string;
  channel: 'email' | 'phone';
  destination: string;
  expiresInSeconds: number;
  deliveredExternally: boolean;
  previewOtpHint?: string;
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

export interface AdminReleasesResponse {
  releaseConfig: ReleaseConfigPayload;
  versionDistribution: Record<string, number>;
  platformCounts: Record<string, number>;
  totalTrackedDevices: number;
  registeredUsersCount: number;
  notificationsFeed: ReleaseNotificationEvent[];
}
