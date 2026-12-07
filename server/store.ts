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
  passwordHash: string;
  passwordSalt: string;
  role: 'user' | 'admin';
  verified: boolean;
  inactivityTimeoutMinutes: number;
  sessionVersion: number;
  notificationPrefs: NotificationPrefs;
  createdAt: string;
  lastLoginAt: string;
}

export interface OtpChallenge {
  id: string;
  identifier: string;
  channel: 'email' | 'phone';
  purpose: 'register' | 'login' | 'reset' | 'delete';
  otpHash: string;
  otpSalt: string;
  expiresAt: number;
  attempts: number;
  pendingName?: string;
  pendingEmail?: string;
  pendingPhone?: string;
  pendingPasswordHash?: string;
  pendingPasswordSalt?: string;
  userId?: string;
  createdAt: string;
}

export interface ServerSession {
  tokenHash: string;
  userId: string;
  sessionVersion: number;
  createdAt: number;
  lastActivityAt: number;
  expiresAt: number;
  deviceLabel: string;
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

export interface ReleaseNotificationEvent {
  id: string;
  type: 'optional_update' | 'mandatory_update' | 'announcement';
  version: string;
  title: string;
  body: string;
  createdAt: string;
}

export interface DatabaseState {
  users: ServerUser[];
  otpChallenges: OtpChallenge[];
  sessions: ServerSession[];
  userLists: Record<string, Record<string, MonthlyListRecord>>;
  releaseConfig: ReleaseConfig;
  versionReports: Record<string, DeviceVersionReport>;
  notificationsFeed: ReleaseNotificationEvent[];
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
    otpChallenges: [],
    sessions: [],
    userLists: {},
    releaseConfig: {
      currentVersion: CLIENT_APP_VERSION,
      minSupportedVersion: '2.0.0',
      isMandatory: false,
      mandatoryReason: '',
      releaseNotesEn:
        'PWA mobile install support, OTP-verified account security, offline caching, and real-time version updates.',
      releaseNotesTe:
        'ఆండ్రాయిడ్ మొబైల్ ఇన్‌స్టాల్, OTP భద్రత, ఆఫ్‌లైన్ సపోర్ట్ మరియు యాప్ అప్‌డేట్ నోటిఫికేషన్‌లు.',
      announcementTitle: '',
      announcementBody: '',
      apkDownloadUrl: '',
      apkSha256: '',
      publishedAt: now,
      publishedBy: 'system',
    },
    versionReports: {},
    notificationsFeed: [
      {
        id: 'init-2.1.0',
        type: 'optional_update',
        version: CLIENT_APP_VERSION,
        title: 'Mana Grocery v2.1.0 Ready',
        body: 'Installable PWA with enhanced account security and automatic version checks.',
        createdAt: now,
      },
    ],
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
        users: Array.isArray(parsed.users) ? parsed.users : [],
        otpChallenges: Array.isArray(parsed.otpChallenges) ? parsed.otpChallenges : [],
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
        notificationsFeed: Array.isArray(parsed.notificationsFeed)
          ? parsed.notificationsFeed
          : defaults.notificationsFeed,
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
  db.otpChallenges = db.otpChallenges.filter((c) => c.expiresAt > now);
  db.sessions = db.sessions.filter((s) => s.expiresAt > now);
}
