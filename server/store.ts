import fs from 'node:fs';
import path from 'node:path';

export interface NotificationPrefs {
  updates: boolean;
  announcements: boolean;
  pushEnabled: boolean;
}

export interface ServerUser {
  id: string;
  name: string;
  email: string;
  phone: string;
  authMethod: 'quick' | 'google' | 'admin-key';
  firebaseUid?: string;
  role: 'user' | 'admin';
  status: 'active' | 'blocked';
  blockedReason?: string;
  inactivityTimeoutMinutes: number;
  sessionVersion: number;
  notificationPrefs: NotificationPrefs;
  createdAt: string;
  lastLoginAt: string;
  lastDeviceLabel: string;
  loginCount: number;
}

export interface ServerSession {
  tokenHash: string;
  userId: string;
  role: 'user' | 'admin';
  sessionVersion: number;
  createdAt: number;
  lastActivityAt: number;
  expiresAt: number;
  deviceLabel: string;
  ipMasked: string;
}

export interface LoginActivityEntry {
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
  actorEmail: string;
  actorName: string;
  action: string;
  target: string;
  details: string;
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
  minSupportedVersion: string;
  isMandatory: boolean;
  mandatoryReason: string;
  releaseNotesEn: string;
  releaseNotesTe: string;
  announcementTitle: string;
  announcementBody: string;
  apkDownloadUrl: string;
  apkSha256: string;
  publishedAt: string;
  publishedBy: string;
}

export interface DeviceVersionReport {
  version: string;
  platform: string;
  lastSeenAt: string;
}

export interface DownloadStats {
  totalDownloads: number;
  pwaInstalls: number;
  apkDownloads: number;
  byDevice: Record<string, { channel: 'pwa' | 'apk'; version: string; timestamp: string }>;
}

export interface ReleaseNotificationEvent {
  id: string;
  type: 'optional_update' | 'mandatory_update' | 'announcement';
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
  sessions: ServerSession[];
  userLists: Record<string, Record<string, MonthlyListRecord>>;
  releaseConfig: ReleaseConfig;
  versionReports: Record<string, DeviceVersionReport>;
  downloadStats: DownloadStats;
  notificationsFeed: ReleaseNotificationEvent[];
  loginActivity: LoginActivityEntry[];
  securityEvents: SecurityEventEntry[];
  adminAuditLogs: AdminAuditEntry[];
  vaultSecrets: ManagedVaultSecret[];
  systemSettings: SystemSettings;
  adminBootstrapHash?: string;
  adminBootstrapSalt?: string;
}

const DATA_DIR = path.resolve(process.cwd(), '.data');
const DB_FILE = path.join(DATA_DIR, 'managrocery-db.json');

export const CLIENT_APP_VERSION = '2.1.0';

function createDefaultState(): DatabaseState {
  const now = new Date().toISOString();
  return {
    users: [],
    sessions: [],
    userLists: {},
    releaseConfig: {
      currentVersion: CLIENT_APP_VERSION,
      minSupportedVersion: '2.0.0',
      isMandatory: false,
      mandatoryReason: '',
      releaseNotesEn:
        'Simplified one-tap sign-in, PWA mobile install support, offline caching, and real-time update notifications.',
      releaseNotesTe:
        'సులభమైన లాగిన్, ఆండ్రాయిడ్ మొబైల్ ఇన్‌స్టాల్, ఆఫ్‌లైన్ సపోర్ట్ మరియు యాప్ అప్‌డేట్ నోటిఫికేషన్‌లు.',
      announcementTitle: '',
      announcementBody: '',
      apkDownloadUrl: '',
      apkSha256: '',
      publishedAt: now,
      publishedBy: 'system',
    },
    versionReports: {},
    downloadStats: {
      totalDownloads: 0,
      pwaInstalls: 0,
      apkDownloads: 0,
      byDevice: {},
    },
    notificationsFeed: [
      {
        id: 'init-2.1.0',
        type: 'optional_update',
        version: CLIENT_APP_VERSION,
        title: 'Mana Grocery v2.1.0 Ready',
        body: 'Installable PWA with simple sign-in and automatic version checks.',
        createdAt: now,
      },
    ],
    loginActivity: [],
    securityEvents: [],
    adminAuditLogs: [],
    vaultSecrets: [
      {
        id: 'push-webhook-key',
        name: 'PUSH_GATEWAY_SECRET',
        description: 'Backend signing key for external push relay webhooks.',
        maskedPreview: 'Not Configured',
        configured: false,
        lastRotatedAt: '',
        lastAccessedAt: '',
        rotationCount: 0,
      },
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

export function loadDb(): DatabaseState {
  if (cachedState) return cachedState;
  try {
    if (fs.existsSync(DB_FILE)) {
      const raw = fs.readFileSync(DB_FILE, 'utf8');
      const parsed = JSON.parse(raw) as Partial<DatabaseState>;
      const defaults = createDefaultState();
      cachedState = {
        ...defaults,
        ...parsed,
        users: Array.isArray(parsed.users)
          ? parsed.users.map((u) => ({
              ...u,
              status: u.status === 'blocked' ? 'blocked' : 'active',
              authMethod: u.authMethod || 'quick',
              lastDeviceLabel: u.lastDeviceLabel || 'Web / Mobile Browser',
              loginCount: typeof u.loginCount === 'number' ? u.loginCount : 1,
            }))
          : [],
        sessions: Array.isArray(parsed.sessions) ? parsed.sessions : [],
        userLists:
          parsed.userLists && typeof parsed.userLists === 'object' ? parsed.userLists : {},
        releaseConfig: parsed.releaseConfig
          ? { ...defaults.releaseConfig, ...parsed.releaseConfig }
          : defaults.releaseConfig,
        versionReports:
          parsed.versionReports && typeof parsed.versionReports === 'object'
            ? parsed.versionReports
            : {},
        downloadStats: parsed.downloadStats
          ? {
              totalDownloads: parsed.downloadStats.totalDownloads || 0,
              pwaInstalls: parsed.downloadStats.pwaInstalls || 0,
              apkDownloads: parsed.downloadStats.apkDownloads || 0,
              byDevice: parsed.downloadStats.byDevice || {},
            }
          : defaults.downloadStats,
        notificationsFeed: Array.isArray(parsed.notificationsFeed)
          ? parsed.notificationsFeed
          : defaults.notificationsFeed,
        loginActivity: Array.isArray(parsed.loginActivity) ? parsed.loginActivity : [],
        securityEvents: Array.isArray(parsed.securityEvents) ? parsed.securityEvents : [],
        adminAuditLogs: Array.isArray(parsed.adminAuditLogs) ? parsed.adminAuditLogs : [],
        vaultSecrets:
          Array.isArray(parsed.vaultSecrets) && parsed.vaultSecrets.length > 0
            ? parsed.vaultSecrets
            : defaults.vaultSecrets,
        systemSettings: parsed.systemSettings
          ? { ...defaults.systemSettings, ...parsed.systemSettings }
          : defaults.systemSettings,
      };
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
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    const tmpFile = `${DB_FILE}.tmp`;
    fs.writeFileSync(tmpFile, JSON.stringify(state, null, 2), 'utf8');
    fs.renameSync(tmpFile, DB_FILE);
  } catch (error) {
    console.error('Failed to persist DB file:', error);
  }
}

export function pruneExpiredState(db: DatabaseState): void {
  const now = Date.now();
  db.sessions = db.sessions.filter((s) => s.expiresAt > now);
}

export function appendLoginActivity(db: DatabaseState, entry: LoginActivityEntry): void {
  db.loginActivity.unshift(entry);
  db.loginActivity = db.loginActivity.slice(0, 200);
}

export function appendSecurityEvent(db: DatabaseState, entry: SecurityEventEntry): void {
  db.securityEvents.unshift(entry);
  db.securityEvents = db.securityEvents.slice(0, 200);
}

export function appendAdminAudit(db: DatabaseState, entry: AdminAuditEntry): void {
  db.adminAuditLogs.unshift(entry);
  db.adminAuditLogs = db.adminAuditLogs.slice(0, 250);
}
