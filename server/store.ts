import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { isKvConfigured, kvGetJson, kvSetJson } from './kv.ts';

export interface NotificationPrefs {
  updates: boolean;
  announcements: boolean;
  pushEnabled: boolean;
}

export type DeviceTypeLabel = 'Android' | 'iOS' | 'Desktop';
export type InstallStatusLabel = 'PWA Installed' | 'Android WebView' | 'Browser Visit';
export type UserAccountStatus = 'active' | 'inactive' | 'suspended';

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

export interface UserAppDetails {
  installedVersion: string;
  lastVersionDetectedAt: string;
  lastActivityAt: string;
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

export interface ServerUser {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
  avatarUrl: string;
  role: 'user' | 'admin';
  status: UserAccountStatus;
  statusReason?: string;
  emailVerified: boolean;
  inactivityTimeoutMinutes: number;
  sessionVersion: number;
  notificationPrefs: NotificationPrefs;
  createdAt: string;
  lastLoginAt: string;
  lastLogoutAt?: string;
  lastActiveAt: string;
  lastSyncedAt: string;
  loginMethod?: string;
  loginCount: number;
  failedLoginCount: number;
  deviceDetails: UserDeviceDetails;
  appDetails: UserAppDetails;
  versionHistory: UserVersionHistoryEntry[];
}

export interface PasswordResetChallenge {
  id: string;
  tokenHash: string;
  userId: string;
  email: string;
  expiresAt: number;
  used: boolean;
  createdAt: string;
}

export interface AdminPinChallenge {
  id: string;
  challengeHash: string;
  adminEmail: string;
  ipMasked: string;
  attempts: number;
  maxAttempts: number;
  backupPinHash?: string;
  backupPinSalt?: string;
  expiresAt: number;
  used: boolean;
  createdAt: string;
}

export interface AdminLockoutState {
  failedAttempts: number;
  windowStartAt: number;
  lockedUntil: number;
}

export interface AdminCredentialConfig {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
  passkeyHash: string;
  passkeySalt: string;
  mfaEnabled: boolean;
  sessionVersion: number;
  createdAt: string;
  lastLoginAt: string;
}

export interface ServerSession {
  tokenHash: string;
  jti?: string;
  userId: string;
  role: 'user' | 'admin';
  sessionVersion: number;
  rememberMe: boolean;
  createdAt: number;
  lastActivityAt: number;
  expiresAt: number;
  deviceType: DeviceTypeLabel;
  browserInfo: string;
  deviceLabel: string;
  ipMasked: string;
}

export interface LoginActivityEntry {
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

export interface SecurityEventEntry {
  id: string;
  severity: 'info' | 'warning' | 'critical';
  category: 'auth' | 'admin' | 'csrf' | 'rate_limit' | 'account' | 'secrets';
  message: string;
  actor: string;
  ipMasked: string;
  timestamp: string;
}

export interface AdminAuditEntry {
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

export interface ManagedVaultSecret {
  id: string;
  name: string;
  description: string;
  maskedPreview: string;
  configured: boolean;
  lastRotatedAt: string;
  lastAccessedAt: string;
  rotationCount: number;
  encryptedCipher?: string;
  iv?: string;
  authTag?: string;
}

export interface StoredGroceryItem {
  id: string;
  te: string;
  en: string;
  qty: string;
  price: number;
  purchased: boolean;
  cat: string;
  createdAt?: string;
}

export interface MonthlyListRecord {
  items: StoredGroceryItem[];
  monthlyBudget: number;
  updatedAt: string;
}

export interface ReleaseConfig {
  currentVersion: string;
  previousVersion: string;
  androidApkVersion: string;
  buildNumber: number;
  commit: string;
  deploymentStatus: 'deployed' | 'pending' | 'custom_release';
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
  publishedAt: string;
  publishedBy: string;
}

export interface DeviceCheckinReport {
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
}

export interface AppInstallationRecord {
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

export interface DownloadStats {
  totalDownloads: number;
  pwaInstalls: number;
  apkDownloads: number;
  records: Record<string, AppInstallationRecord>;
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

export interface SystemSettings {
  userSessionTimeoutMinutes: number;
  adminSessionTimeoutMinutes: number;
  rateLimitMaxPerWindow: number;
  enforceHttpsInProd: boolean;
  enableUsageTelemetry: boolean;
}

export interface DatabaseState {
  users: ServerUser[];
  adminAccount: AdminCredentialConfig | null;
  resetChallenges: PasswordResetChallenge[];
  adminResetChallenges: PasswordResetChallenge[];
  adminPinChallenges: AdminPinChallenge[];
  usedAdminChallengeJtis: Array<{ jti: string; expiresAt: number }>;
  revokedAdminTokenHashes: Array<{ hash: string; expiresAt: number }>;
  revokedUserTokenHashes: Array<{ hash: string; expiresAt: number }>;
  revokedUserVersions: Record<string, number>;
  adminLockout: AdminLockoutState;
  sessions: ServerSession[];
  userLists: Record<string, Record<string, MonthlyListRecord>>;
  releaseConfig: ReleaseConfig;
  deviceReports: Record<string, DeviceCheckinReport>;
  downloadStats: DownloadStats;
  notificationsFeed: ReleaseNotificationEvent[];
  loginActivity: LoginActivityEntry[];
  userActivities: UserActivityEntry[];
  securityEvents: SecurityEventEntry[];
  adminAuditLogs: AdminAuditEntry[];
  vaultSecrets: ManagedVaultSecret[];
  systemSettings: SystemSettings;
}

const LOCAL_DATA_DIR = path.resolve(process.cwd(), '.data');
const SERVERLESS_TMP_DIR = path.join(os.tmpdir(), 'managrocery-data');
const IS_SERVERLESS_RUNTIME = Boolean(process.env.VERCEL || process.env.VERCEL_ENV || process.env.AWS_LAMBDA_FUNCTION_NAME);
const KV_DB_KEY = 'managrocery:db:v1';
const KV_SYNC_TTL_MS = 2000;

let activeDataDir = IS_SERVERLESS_RUNTIME ? SERVERLESS_TMP_DIR : LOCAL_DATA_DIR;

function getDbFilePath(): string {
  return path.join(activeDataDir, 'managrocery-db.json');
}

export function getDbStorageMode(): 'vercel-kv' | 'local-disk' | 'serverless-tmp' {
  if (isKvConfigured()) return 'vercel-kv';
  return activeDataDir === SERVERLESS_TMP_DIR ? 'serverless-tmp' : 'local-disk';
}

function readPackageVersion(): string {
  try {
    const pkgPath = path.resolve(process.cwd(), 'package.json');
    const raw = fs.readFileSync(pkgPath, 'utf8');
    const parsed = JSON.parse(raw) as { version?: unknown };
    if (typeof parsed.version === 'string' && /^\d+\.\d+\.\d+$/.test(parsed.version.trim())) {
      return parsed.version.trim();
    }
  } catch {
    // fallback if bundled without package.json in cwd
  }
  return '2.1.0';
}

export interface AuthoritativeVersionMeta {
  version: string;
  previousVersion: string;
  minimumSupportedVersion: string;
  androidApkVersion: string;
  buildNumber: number;
  commit: string;
  releaseDate: string;
  deploymentStatus: 'deployed' | 'pending' | 'custom_release';
  releaseNotes: string;
  releaseNotesTe: string;
  apkDownloadUrl: string;
  updateMessage: string;
}

export function readAuthoritativeVersionMeta(): AuthoritativeVersionMeta {
  const pkgVer = readPackageVersion();
  const fallbackDate = new Date().toISOString();
  const candidatePaths = [
    path.resolve(process.cwd(), 'public', 'version.json'),
    path.resolve(process.cwd(), 'dist', 'version.json'),
  ];
  for (const vp of candidatePaths) {
    try {
      if (!fs.existsSync(vp)) continue;
      const parsed = JSON.parse(fs.readFileSync(vp, 'utf8')) as Record<string, unknown>;
      const rawVer =
        typeof parsed.version === 'string' && /^\d+\.\d+\.\d+$/.test(parsed.version.trim())
          ? parsed.version.trim()
          : typeof parsed.latestVersion === 'string' &&
            /^\d+\.\d+\.\d+$/.test(parsed.latestVersion.trim())
          ? parsed.latestVersion.trim()
          : pkgVer;
      return {
        version: rawVer,
        previousVersion:
          typeof parsed.previousVersion === 'string' &&
          /^\d+\.\d+\.\d+$/.test(parsed.previousVersion.trim())
            ? parsed.previousVersion.trim()
            : '2.0.0',
        minimumSupportedVersion:
          typeof parsed.minimumSupportedVersion === 'string' &&
          /^\d+\.\d+\.\d+$/.test(parsed.minimumSupportedVersion.trim())
            ? parsed.minimumSupportedVersion.trim()
            : '2.0.0',
        androidApkVersion:
          typeof parsed.androidApkVersion === 'string' &&
          /^\d+\.\d+\.\d+$/.test(parsed.androidApkVersion.trim())
            ? parsed.androidApkVersion.trim()
            : '2.0.1',
        buildNumber: Number.isFinite(Number(parsed.buildNumber)) ? Math.max(1, Number(parsed.buildNumber)) : 1,
        commit: typeof parsed.commit === 'string' && parsed.commit.trim() ? parsed.commit.trim() : 'initial',
        releaseDate:
          typeof parsed.releaseDate === 'string' && parsed.releaseDate.trim()
            ? parsed.releaseDate.trim()
            : fallbackDate,
        deploymentStatus:
          parsed.deploymentStatus === 'pending' || parsed.deploymentStatus === 'custom_release'
            ? parsed.deploymentStatus
            : 'deployed',
        releaseNotes: typeof parsed.releaseNotes === 'string' ? parsed.releaseNotes.trim() : '',
        releaseNotesTe: typeof parsed.releaseNotesTe === 'string' ? parsed.releaseNotesTe.trim() : '',
        apkDownloadUrl: typeof parsed.apkDownloadUrl === 'string' ? parsed.apkDownloadUrl.trim() : '',
        updateMessage: typeof parsed.updateMessage === 'string' ? parsed.updateMessage.trim() : '',
      };
    } catch {
      // try next path
    }
  }
  return {
    version: pkgVer,
    previousVersion: '2.0.0',
    minimumSupportedVersion: '2.0.0',
    androidApkVersion: '2.0.1',
    buildNumber: 1,
    commit: 'initial',
    releaseDate: fallbackDate,
    deploymentStatus: 'deployed',
    releaseNotes:
      'User Profile management, email/password authentication without OTP, real-time version tracking, and PWA installability.',
    releaseNotesTe:
      'యూజర్ ప్రొఫైల్, పాస్‌వర్డ్ ఖాతా, వెర్షన్ ట్రాకింగ్ మరియు ఆఫ్‌లైన్ సపోర్ట్.',
    apkDownloadUrl: '',
    updateMessage: 'You are using the latest version of Mana Grocery.',
  };
}

export const CLIENT_APP_VERSION = readAuthoritativeVersionMeta().version;

function createDefaultState(): DatabaseState {
  const meta = readAuthoritativeVersionMeta();
  const now = meta.releaseDate || new Date().toISOString();
  return {
    users: [],
    adminAccount: null,
    resetChallenges: [],
    adminResetChallenges: [],
    adminPinChallenges: [],
    usedAdminChallengeJtis: [],
    revokedAdminTokenHashes: [],
    revokedUserTokenHashes: [],
    revokedUserVersions: {},
    adminLockout: {
      failedAttempts: 0,
      windowStartAt: 0,
      lockedUntil: 0,
    },
    sessions: [],
    userLists: {},
    releaseConfig: {
      currentVersion: meta.version,
      previousVersion: meta.previousVersion,
      androidApkVersion: meta.androidApkVersion,
      buildNumber: meta.buildNumber,
      commit: meta.commit,
      deploymentStatus: meta.deploymentStatus,
      minSupportedVersion: meta.minimumSupportedVersion,
      isMandatory: false,
      mandatoryReason: '',
      releaseNotesEn: meta.releaseNotes,
      releaseNotesTe: meta.releaseNotesTe,
      announcementTitle: '',
      announcementBody: '',
      apkDownloadUrl: meta.apkDownloadUrl,
      apkSha256: '',
      iosStoreUrl: '',
      publishedAt: now,
      publishedBy: 'system',
    },
    deviceReports: {},
    downloadStats: {
      totalDownloads: 0,
      pwaInstalls: 0,
      apkDownloads: 0,
      records: {},
    },
    notificationsFeed: [
      {
        id: 'init-2.1.0',
        type: 'optional_update',
        version: CLIENT_APP_VERSION,
        title: 'Mana Grocery v2.1.0 Released',
        body: 'Includes Profile management, isolated monthly grocery storage, and live update notifications.',
        createdAt: now,
      },
    ],
    loginActivity: [],
    userActivities: [],
    securityEvents: [],
    adminAuditLogs: [],
    vaultSecrets: [
      {
        id: 'backup-export-key',
        name: 'ARCHIVE_EXPORT_SIGNING_KEY',
        description: 'HMAC key for verifying exported admin compliance bundles.',
        maskedPreview: 'Not Configured',
        configured: false,
        lastRotatedAt: '',
        lastAccessedAt: '',
        rotationCount: 0,
      },
    ],
    systemSettings: {
      userSessionTimeoutMinutes: 60,
      adminSessionTimeoutMinutes: 15,
      rateLimitMaxPerWindow: 25,
      enforceHttpsInProd: true,
      enableUsageTelemetry: true,
    },
  };
}

let cachedState: DatabaseState | null = null;
let lastKvHydratedAt = 0;
let pendingKvSave: Promise<void> = Promise.resolve();

function normalizeDbState(parsed: Partial<DatabaseState>): DatabaseState {
  const defaults = createDefaultState();
  return {
    ...defaults,
    ...parsed,
    users: Array.isArray(parsed.users) ? parsed.users : [],
    adminAccount: parsed.adminAccount || null,
    resetChallenges: Array.isArray(parsed.resetChallenges) ? parsed.resetChallenges : [],
    adminResetChallenges: Array.isArray(parsed.adminResetChallenges)
      ? parsed.adminResetChallenges
      : [],
    adminPinChallenges: Array.isArray(parsed.adminPinChallenges)
      ? parsed.adminPinChallenges
      : [],
    usedAdminChallengeJtis: Array.isArray(parsed.usedAdminChallengeJtis)
      ? parsed.usedAdminChallengeJtis
      : [],
    revokedAdminTokenHashes: Array.isArray(parsed.revokedAdminTokenHashes)
      ? parsed.revokedAdminTokenHashes
      : [],
    revokedUserTokenHashes: Array.isArray(parsed.revokedUserTokenHashes)
      ? parsed.revokedUserTokenHashes
      : [],
    revokedUserVersions:
      parsed.revokedUserVersions && typeof parsed.revokedUserVersions === 'object'
        ? parsed.revokedUserVersions
        : {},
    adminLockout: parsed.adminLockout
      ? {
          failedAttempts: Number(parsed.adminLockout.failedAttempts) || 0,
          windowStartAt: Number(parsed.adminLockout.windowStartAt) || 0,
          lockedUntil: Number(parsed.adminLockout.lockedUntil) || 0,
        }
      : defaults.adminLockout,
    sessions: Array.isArray(parsed.sessions) ? parsed.sessions : [],
    userLists:
      parsed.userLists && typeof parsed.userLists === 'object' ? parsed.userLists : {},
    releaseConfig: parsed.releaseConfig
      ? { ...defaults.releaseConfig, ...parsed.releaseConfig }
      : defaults.releaseConfig,
    deviceReports:
      parsed.deviceReports && typeof parsed.deviceReports === 'object'
        ? parsed.deviceReports
        : {},
    downloadStats: parsed.downloadStats
      ? {
          totalDownloads: parsed.downloadStats.totalDownloads || 0,
          pwaInstalls: parsed.downloadStats.pwaInstalls || 0,
          apkDownloads: parsed.downloadStats.apkDownloads || 0,
          records: parsed.downloadStats.records || {},
        }
      : defaults.downloadStats,
    notificationsFeed: Array.isArray(parsed.notificationsFeed)
      ? parsed.notificationsFeed
      : defaults.notificationsFeed,
    loginActivity: Array.isArray(parsed.loginActivity) ? parsed.loginActivity : [],
    userActivities: Array.isArray(parsed.userActivities) ? parsed.userActivities : [],
    securityEvents: Array.isArray(parsed.securityEvents) ? parsed.securityEvents : [],
    adminAuditLogs: Array.isArray(parsed.adminAuditLogs) ? parsed.adminAuditLogs : [],
    vaultSecrets:
      Array.isArray(parsed.vaultSecrets) && parsed.vaultSecrets.length > 0
        ? parsed.vaultSecrets.filter((s) => !(s.id === 'push-webhook-key' && !s.configured))
        : defaults.vaultSecrets,
    systemSettings: parsed.systemSettings
      ? { ...defaults.systemSettings, ...parsed.systemSettings }
      : defaults.systemSettings,
  };
}

export async function ensureDbLoaded(): Promise<DatabaseState> {
  if (isKvConfigured()) {
    const now = Date.now();
    if (!cachedState || now - lastKvHydratedAt > KV_SYNC_TTL_MS) {
      try {
        await pendingKvSave;
        const remote = await kvGetJson<Partial<DatabaseState>>(KV_DB_KEY);
        if (remote) {
          cachedState = normalizeDbState(remote);
        } else if (!cachedState) {
          cachedState = loadDb();
          await kvSetJson(KV_DB_KEY, cachedState);
        }
        lastKvHydratedAt = Date.now();
        return cachedState;
      } catch (error) {
        console.error('Failed to hydrate DB from KV, using local cache/disk:', error);
      }
    }
  }
  return loadDb();
}

export async function flushPendingDbSave(): Promise<void> {
  try {
    await pendingKvSave;
  } catch (error) {
    console.error('Failed to flush pending KV save:', error);
  }
}

export function loadDb(): DatabaseState {
  if (cachedState) return cachedState;
  try {
    const dbFile = getDbFilePath();
    if (fs.existsSync(dbFile)) {
      const raw = fs.readFileSync(dbFile, 'utf8');
      const parsed = JSON.parse(raw) as Partial<DatabaseState>;
      cachedState = normalizeDbState(parsed);
      return cachedState;
    }
  } catch (error) {
    console.error('Failed to load DB file, starting fresh:', error);
  }
  cachedState = createDefaultState();
  saveDb(cachedState);
  return cachedState;
}

export function saveDb(state: DatabaseState): void {
  cachedState = state;
  if (isKvConfigured()) {
    lastKvHydratedAt = Date.now();
    pendingKvSave = pendingKvSave
      .then(() => kvSetJson(KV_DB_KEY, state))
      .catch((error) => {
        console.error('Failed to persist DB state to KV:', error);
      });
    if (IS_SERVERLESS_RUNTIME) {
      return;
    }
  }
  const writeToDir = (dir: string) => {
    fs.mkdirSync(dir, { recursive: true });
    const dbFile = path.join(dir, 'managrocery-db.json');
    const tmpFile = `${dbFile}.tmp`;
    fs.writeFileSync(tmpFile, JSON.stringify(state, null, 2), 'utf8');
    fs.renameSync(tmpFile, dbFile);
  };
  try {
    writeToDir(activeDataDir);
  } catch (error) {
    if (activeDataDir !== SERVERLESS_TMP_DIR) {
      try {
        activeDataDir = SERVERLESS_TMP_DIR;
        writeToDir(activeDataDir);
        return;
      } catch (fallbackErr) {
        console.error('Failed to persist DB file to tmp fallback:', fallbackErr);
      }
    }
    console.error('Failed to persist DB file:', error);
  }
}

export function pruneExpiredState(db: DatabaseState): void {
  const now = Date.now();
  db.sessions = db.sessions.filter((s) => s.expiresAt > now);
  db.resetChallenges = db.resetChallenges.filter((c) => !c.used && c.expiresAt > now);
  db.adminResetChallenges = db.adminResetChallenges.filter((c) => !c.used && c.expiresAt > now);
  db.adminPinChallenges = db.adminPinChallenges.filter((c) => !c.used && c.expiresAt > now);
  db.usedAdminChallengeJtis = (db.usedAdminChallengeJtis || [])
    .filter((c) => c.expiresAt > now)
    .slice(-100);
  db.revokedAdminTokenHashes = (db.revokedAdminTokenHashes || [])
    .filter((r) => r.expiresAt > now)
    .slice(-200);
  db.revokedUserTokenHashes = (db.revokedUserTokenHashes || [])
    .filter((r) => r.expiresAt > now)
    .slice(-400);
  if (db.adminLockout.lockedUntil > 0 && db.adminLockout.lockedUntil <= now) {
    db.adminLockout.lockedUntil = 0;
    db.adminLockout.failedAttempts = 0;
    db.adminLockout.windowStartAt = 0;
  }
}

export function appendLoginActivity(db: DatabaseState, entry: LoginActivityEntry): void {
  db.loginActivity.unshift(entry);
  db.loginActivity = db.loginActivity.slice(0, 300);
}

export function appendSecurityEvent(db: DatabaseState, entry: SecurityEventEntry): void {
  db.securityEvents.unshift(entry);
  db.securityEvents = db.securityEvents.slice(0, 300);
}

export function appendAdminAudit(db: DatabaseState, entry: AdminAuditEntry): void {
  db.adminAuditLogs.unshift(entry);
  db.adminAuditLogs = db.adminAuditLogs.slice(0, 300);
}

export function appendUserActivity(db: DatabaseState, entry: UserActivityEntry): void {
  if (!Array.isArray(db.userActivities)) {
    db.userActivities = [];
  }
  const frozenEntry: UserActivityEntry = Object.freeze({ ...entry });
  db.userActivities.unshift(frozenEntry);
  // Retain up to 250 events per user while bounding global store size to 3000
  const perUserCounts: Record<string, number> = {};
  const retained: UserActivityEntry[] = [];
  for (const item of db.userActivities) {
    const count = (perUserCounts[item.userId] || 0) + 1;
    if (count <= 250 && retained.length < 3000) {
      perUserCounts[item.userId] = count;
      retained.push(item);
    }
  }
  db.userActivities = retained;
}
